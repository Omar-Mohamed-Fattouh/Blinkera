from __future__ import annotations

import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
if str(ROOT) not in sys.path:
    sys.path.insert(0, str(ROOT))

from app.model import analyze_project, select_requirement_ranks, train_and_save
from app.schemas import ProjectAnalysisRequest


def test_select_requirement_ranks_filters_physical_noise_for_digital_primary():
    ranked = [
        ("software-development", 0.22),
        ("construction", 0.18),
        ("manufacturing", 0.16),
        ("legal-services", 0.12),
        ("ui-ux-design", 0.11),
    ]
    selected = select_requirement_ranks(ranked)
    slugs = [slug for slug, _ in selected]
    assert slugs[0] == "software-development"
    assert "construction" not in slugs
    assert "manufacturing" not in slugs
    assert "legal-services" in slugs or "ui-ux-design" in slugs
    assert len(selected) <= 3


def test_train_and_analyze_apparel_brief(tmp_path):
    artifact = tmp_path / "category_model.joblib"
    train_meta = train_and_save(artifact)
    assert train_meta["train_accuracy"] >= 0.9

    # Reload through analyze_project by patching load path via direct payload
    import joblib

    payload = joblib.load(artifact)
    result = analyze_project(
        ProjectAnalysisRequest(
            name="Private label tees",
            objective=(
                "Business idea: Launch a clothing brand in Egypt.\n\n"
                "Product or service: Cotton T-shirts with custom print\n\n"
                "Quantity / scope: 5,000 units first run\n\n"
                "Preferred location: Manufacture in Egypt, deliver to Cairo\n\n"
                "Materials / specifications: 180 GSM cotton, sizes S-XL\n\n"
                "Quality / certifications: Need samples before mass production\n\n"
                "Additional requirements: Private label packaging and hang tags"
            ),
            budget="EGP 500,000",
            deadline="8 weeks",
        ),
        payload,
    )

    assert result.adapter == "python_nlp"
    assert result.suggested_category_slug == "manufacturing"
    assert result.completeness_score >= 80
    assert any(item.kind == "suggested" and "provider matching" in item.content for item in result.items)
    assert "5,000" in " ".join(result.entities.get("quantities", []))
    assert 1 <= len(result.suggested_requirements) <= 3
    pack_slugs = {row.category_slug for row in result.suggested_requirements}
    assert "construction" not in pack_slugs


def test_software_brief_pack_stays_digital_compatible(tmp_path):
    artifact = tmp_path / "category_model.joblib"
    train_and_save(artifact)
    import joblib

    payload = joblib.load(artifact)
    result = analyze_project(
        ProjectAnalysisRequest(
            name="Doctor booking SaaS",
            objective=(
                "Build a software platform for booking doctor appointments online. "
                "Need web app, patient scheduling, and provider dashboards. "
                "UI/UX for mobile and desktop. No physical product manufacturing."
            ),
            budget="EGP 200000",
            deadline="3 months",
        ),
        payload,
    )

    assert result.adapter == "python_nlp"
    assert len(result.suggested_requirements) <= 3
    noisy = {"construction", "manufacturing", "packaging-and-printing", "raw-materials"}
    pack_slugs = {row.category_slug for row in result.suggested_requirements}
    assert pack_slugs.isdisjoint(noisy)
    for row in result.suggested_requirements:
        assert 0 <= row.confidence <= 100
