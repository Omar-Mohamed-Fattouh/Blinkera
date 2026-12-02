from __future__ import annotations

from pathlib import Path
from typing import Any

import joblib
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.pipeline import Pipeline

from .catalog import SLUG_TO_LABEL, VALID_SLUGS
from .nlp import detect_gaps, extract_entities, normalize_text, parse_brief
from .schemas import AnalysisItem, ProjectAnalysisRequest, ProjectAnalysisResponse, SuggestedRequirement
from .training_data import TRAINING_EXAMPLES

MODEL_VERSION = "blinkera-nlp-category-v2"

SOURCING_ROLES: dict[str, str] = {
    "manufacturing": "Manufactures or assembles the product",
    "raw-materials": "Supplies materials or ingredients",
    "suppliers": "Wholesales or distributes finished goods",
    "logistics": "Moves, stores, or fulfills shipments",
    "technology": "Provides hardware / IoT / technical systems",
    "software-development": "Builds software or digital platforms",
    "ui-ux-design": "Designs product UX/UI",
    "digital-marketing": "Runs acquisition and launch marketing",
    "packaging-and-printing": "Produces packaging and print",
    "construction": "Builds or fits out physical spaces",
    "engineering": "Engineers processes, tooling, or systems",
    "accounting": "Handles books, tax, or audit",
    "legal-services": "Provides legal / compliance counsel",
    "consulting": "Advises on strategy or operations",
    "recruitment": "Sources talent and staffing",
    "equipment": "Supplies machinery or equipment",
    "maintenance": "Maintains facilities or equipment",
    "professional-services": "Delivers managed professional services",
    "other": "Fulfills a specialized project need",
}
ARTIFACT_DIR = Path(__file__).resolve().parent.parent / "artifacts"
ARTIFACT_PATH = ARTIFACT_DIR / "category_model.joblib"

# Requirement-pack constraints (BL-005 / BL-023): never invent a full unrelated marketplace.
MAX_SUGGESTED_REQUIREMENTS = 3
MIN_ABS_CATEGORY_SCORE = 0.05
MIN_RELATIVE_TO_PRIMARY = 0.42

CATEGORY_FAMILY: dict[str, str] = {
    "software-development": "digital",
    "ui-ux-design": "digital",
    "digital-marketing": "digital",
    "technology": "digital",
    "manufacturing": "physical",
    "packaging-and-printing": "physical",
    "raw-materials": "physical",
    "suppliers": "physical",
    "logistics": "physical",
    "equipment": "physical",
    "maintenance": "physical",
    "construction": "built",
    "engineering": "built",
    "accounting": "professional",
    "legal-services": "professional",
    "consulting": "professional",
    "recruitment": "professional",
    "professional-services": "professional",
    "other": "other",
}

# Primary family → families allowed as additional pack needs (primary always kept).
FAMILY_COMPAT: dict[str, set[str]] = {
    "digital": {"digital", "professional", "other"},
    "physical": {"physical", "professional", "other"},
    "built": {"built", "physical", "professional", "other"},
    "professional": {"professional", "digital", "other"},
    "other": {"other", "professional", "digital", "physical", "built"},
}


def select_requirement_ranks(
    ranked: list[tuple[str, float]],
    *,
    max_items: int = MAX_SUGGESTED_REQUIREMENTS,
) -> list[tuple[str, float]]:
    """Keep primary + a few compatible, confident secondary categories."""
    if not ranked:
        return []
    primary_slug, primary_score = ranked[0]
    primary_family = CATEGORY_FAMILY.get(primary_slug, "other")
    allowed = FAMILY_COMPAT.get(primary_family, {"other", "professional"})
    selected: list[tuple[str, float]] = [(primary_slug, primary_score)]
    for slug, score in ranked[1:]:
        if len(selected) >= max_items:
            break
        if score < MIN_ABS_CATEGORY_SCORE:
            continue
        if primary_score > 0 and score < primary_score * MIN_RELATIVE_TO_PRIMARY:
            continue
        family = CATEGORY_FAMILY.get(slug, "other")
        if family not in allowed:
            continue
        selected.append((slug, score))
    return selected



def build_pipeline() -> Pipeline:
    return Pipeline(
        steps=[
            (
                "tfidf",
                TfidfVectorizer(
                    lowercase=True,
                    ngram_range=(1, 2),
                    min_df=1,
                    max_features=8000,
                    stop_words="english",
                ),
            ),
            (
                "clf",
                LogisticRegression(
                    max_iter=2000,
                    class_weight="balanced",
                    solver="lbfgs",
                ),
            ),
        ]
    )


def train_and_save(artifact_path: Path = ARTIFACT_PATH) -> dict[str, Any]:
    texts = [text for text, _ in TRAINING_EXAMPLES]
    labels = [label for _, label in TRAINING_EXAMPLES]
    pipeline = build_pipeline()
    pipeline.fit(texts, labels)
    artifact_path.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "model_version": MODEL_VERSION,
        "pipeline": pipeline,
        "labels": sorted(set(labels)),
        "example_count": len(TRAINING_EXAMPLES),
    }
    joblib.dump(payload, artifact_path)
    score = float(pipeline.score(texts, labels))
    return {
        "model_version": MODEL_VERSION,
        "artifact_path": str(artifact_path),
        "example_count": len(TRAINING_EXAMPLES),
        "train_accuracy": round(score, 4),
        "labels": sorted(set(labels)),
    }


def load_model(artifact_path: Path = ARTIFACT_PATH) -> dict[str, Any]:
    if not artifact_path.exists():
        train_and_save(artifact_path)
    payload = joblib.load(artifact_path)
    if "pipeline" not in payload:
        raise RuntimeError("Invalid NLP artifact: missing pipeline")
    return payload


def predict_category(pipeline: Pipeline, corpus: str) -> tuple[str | None, float | None]:
    ranked = rank_categories(pipeline, corpus, top_k=1)
    if not ranked:
        return None, None
    return ranked[0]


def rank_categories(pipeline: Pipeline, corpus: str, top_k: int = 5) -> list[tuple[str, float]]:
    text = normalize_text(corpus)
    if not text or not hasattr(pipeline, "predict_proba"):
        predicted, confidence = None, None
        if text:
            label = str(pipeline.predict([text])[0])
            if label in VALID_SLUGS:
                return [(label, 0.55)]
        return []
    proba = pipeline.predict_proba([text])[0]
    classes = list(pipeline.classes_)
    ranked = sorted(
        (
            (str(label), float(score))
            for label, score in zip(classes, proba, strict=False)
            if str(label) in VALID_SLUGS
        ),
        key=lambda item: item[1],
        reverse=True,
    )
    return ranked[:top_k]


def clip(value: str, max_len: int = 2000) -> str:
    text = normalize_text(value)
    if len(text) <= max_len:
        return text
    return text[: max_len - 1].rstrip() + "…"


def analyze_project(request: ProjectAnalysisRequest, model_payload: dict[str, Any]) -> ProjectAnalysisResponse:
    pipeline: Pipeline = model_payload["pipeline"]
    model_version = str(model_payload.get("model_version", MODEL_VERSION))

    brief = parse_brief(request.objective)
    corpus = "\n".join(
        [
            request.name,
            request.objective,
            request.budget,
            request.deadline,
            *request.attached_draft_objectives,
        ]
    )
    entities = extract_entities(corpus, brief)
    ranked = rank_categories(pipeline, corpus, top_k=5)
    category_slug = ranked[0][0] if ranked else None
    confidence = ranked[0][1] if ranked else None

    items: list[AnalysisItem] = [
        AnalysisItem(
            kind="confirmed",
            content=clip(f"Project title confirmed: {request.name}"),
            decision="accepted",
        )
    ]

    if brief.idea or brief.raw:
        items.append(
            AnalysisItem(
                kind="confirmed",
                content=clip(f"Buyer need captured: {brief.idea or brief.raw}"),
                decision="accepted",
            )
        )
    if brief.product:
        items.append(
            AnalysisItem(
                kind="confirmed",
                content=clip(f"Product / service to source: {brief.product}"),
                decision="accepted",
            )
        )
    if entities["quantities"]:
        items.append(
            AnalysisItem(
                kind="confirmed",
                content=clip(f"Quantity signals extracted: {', '.join(entities['quantities'][:4])}"),
                decision="accepted",
            )
        )
    if entities["locations"]:
        items.append(
            AnalysisItem(
                kind="confirmed",
                content=clip(f"Location signals extracted: {', '.join(entities['locations'][:4])}"),
                decision="accepted",
            )
        )
    if entities["materials"]:
        items.append(
            AnalysisItem(
                kind="confirmed",
                content=clip(f"Material / spec signals extracted: {', '.join(entities['materials'][:4])}"),
                decision="accepted",
            )
        )
    if request.budget.strip():
        items.append(
            AnalysisItem(
                kind="confirmed",
                content=clip(f"Budget note provided: {request.budget}"),
                decision="accepted",
            )
        )
    if request.deadline.strip():
        items.append(
            AnalysisItem(
                kind="confirmed",
                content=clip(f"Timeline note provided: {request.deadline}"),
                decision="accepted",
            )
        )

    for kind, content in detect_gaps(
        budget=request.budget,
        deadline=request.deadline,
        brief=brief,
        entities=entities,
    ):
        items.append(
            AnalysisItem(
                kind=kind,  # type: ignore[arg-type]
                content=clip(content),
                decision="pending",
            )
        )

    if category_slug:
        label = SLUG_TO_LABEL.get(category_slug, category_slug)
        confidence_text = f" model confidence={confidence:.2f}" if confidence is not None else ""
        items.append(
            AnalysisItem(
                kind="suggested",
                content=clip(
                    "Primary opportunity category for provider matching: "
                    f"{label} ({category_slug}).{confidence_text} "
                    "Ops should publish with this category so listed providers can propose."
                ),
                decision="pending",
            )
        )
    else:
        items.append(
            AnalysisItem(
                kind="question",
                content="Which industry category should Blinkera use so only relevant providers see this opportunity?",
                decision="pending",
            )
        )

    items.append(
        AnalysisItem(
            kind="suggested",
            content=clip(
                "Ops public brief should ask matched providers for: company profile, factory location, "
                "MOQ, unit pricing, lead time, capacity proof, and relevant certifications/samples."
            ),
            decision="pending",
        )
    )

    if not request.attached_draft_objectives:
        items.append(
            AnalysisItem(
                kind="risk",
                content=(
                    "No structured request draft attached. Category matching still runs from the project brief, "
                    "but ops may need to tighten the public opportunity text before publish."
                ),
                decision="pending",
            )
        )

    required_signals = [
        bool(brief.product or brief.idea or len(brief.raw) >= 40),
        bool(brief.quantity or entities["quantities"]),
        bool(brief.location or entities["locations"]),
        bool(brief.materials or entities["materials"] or brief.quality or entities["quality_signals"]),
        bool(request.budget.strip()),
        bool(request.deadline.strip()),
        bool(category_slug),
    ]
    completeness = round(100 * sum(1 for flag in required_signals if flag) / len(required_signals))

    focus = brief.product or brief.idea or request.name
    priorities = ["critical", "high", "medium", "low", "optional"]
    suggested_requirements: list[SuggestedRequirement] = []
    for index, (slug, score) in enumerate(select_requirement_ranks(ranked)):
        role = SOURCING_ROLES.get(slug, "Fulfills a specialized project need")
        label = SLUG_TO_LABEL.get(slug, slug)
        # Raw model probability × 100 — no artificial floor that overstates certainty.
        confidence_pct = max(0, min(100, int(round(score * 100))))
        suggested_requirements.append(
            SuggestedRequirement(
                title=clip(f"{label}: {role}", 160),
                description=clip(
                    f"For “{focus}”, open a separate opportunity so providers who {role.lower()} "
                    "compete without mixing other categories."
                ),
                category_slug=slug,
                priority=priorities[min(index, len(priorities) - 1)],  # type: ignore[arg-type]
                origin="ai_inferred",
                confidence=confidence_pct,
                reason=clip(
                    f"NLP ranked {label} at confidence {score:.2f} ({role}). "
                    "Ops should review, clarify if needed, then publish this need alone."
                ),
            )
        )

    for requirement in suggested_requirements[1:]:
        items.append(
            AnalysisItem(
                kind="suggested",
                content=clip(
                    f"Additional pack need: {requirement.title} "
                    f"({requirement.category_slug}, confidence={requirement.confidence}%)."
                ),
                decision="pending",
            )
        )

    summary = clip(
        "Python NLP/ML sourcing analysis "
        f"({model_version}). "
        "Used TF-IDF + logistic regression for multi-category ranking, entity extraction, "
        "and gap detection. Emits a project pack of separate requirements — not one mixed opportunity.",
        1000,
    )

    return ProjectAnalysisResponse(
        adapter="python_nlp",
        summary=summary,
        suggested_category_slug=category_slug,
        completeness_score=completeness,
        items=items[:40],
        suggested_requirements=suggested_requirements,
        model_version=model_version,
        category_confidence=confidence,
        entities=entities,
    )
