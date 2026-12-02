from __future__ import annotations

import re
from dataclasses import dataclass


SECTION_PATTERNS: list[tuple[str, re.Pattern[str]]] = [
    ("idea", re.compile(r"business idea:\s*(.*?)(?=\n\s*(?:product or service|quantity|preferred location|materials|quality|additional requirements):|$)", re.I | re.S)),
    ("product", re.compile(r"product or service:\s*(.*?)(?=\n\s*(?:quantity|preferred location|materials|quality|additional requirements):|$)", re.I | re.S)),
    ("quantity", re.compile(r"quantity\s*/\s*scope:\s*(.*?)(?=\n\s*(?:preferred location|materials|quality|additional requirements):|$)", re.I | re.S)),
    ("location", re.compile(r"preferred location:\s*(.*?)(?=\n\s*(?:materials|quality|additional requirements):|$)", re.I | re.S)),
    ("materials", re.compile(r"materials\s*/\s*specifications:\s*(.*?)(?=\n\s*(?:quality|additional requirements):|$)", re.I | re.S)),
    ("quality", re.compile(r"quality\s*/\s*certifications:\s*(.*?)(?=\n\s*(?:additional requirements):|$)", re.I | re.S)),
    ("extras", re.compile(r"additional requirements:\s*(.*)$", re.I | re.S)),
]

QUANTITY_RE = re.compile(
    r"\b(\d{1,3}(?:,\d{3})+|\d+)(?:\s*(?:units?|pcs|pieces|kg|tons?|meters?|pairs?))?\b",
    re.I,
)
LOCATION_RE = re.compile(
    r"\b(?:egypt|cairo|giza|alexandria|10th of ramadan|6th of october|dubai|uae|saudi|riyadh|jeddah|amman|morocco|tunisia)\b",
    re.I,
)
MATERIAL_RE = re.compile(
    r"\b(?:cotton|polyester|gsm|fabric|steel|aluminum|resin|plastic|leather|silk|denim|cardboard|corrugated|coffee beans|linen|turf|concrete|timber)\b",
    re.I,
)
QUALITY_RE = re.compile(
    r"\b(?:sample|samples|iso\s?\d+|certificat\w*|qc|quality control|factory visit|inspection|haccp|star rating|fifa approved)\b",
    re.I,
)
HOSPITALITY_RE = re.compile(
    r"\b(?:hotel|resort|cafe|café|restaurant|brand|franchise|stadium|arena|sports club|gym|academy|pitch|booking|pms|pos)\b",
    re.I,
)
SOFTWARE_RE = re.compile(
    r"\b(?:software|mobile app|web app|saas|erp|api|booking platform|ticketing|membership app|ecommerce)\b",
    re.I,
)


@dataclass
class ParsedBrief:
    idea: str = ""
    product: str = ""
    quantity: str = ""
    location: str = ""
    materials: str = ""
    quality: str = ""
    extras: str = ""
    raw: str = ""


def normalize_text(value: str) -> str:
    return re.sub(r"\s+", " ", value.strip())


def parse_brief(objective: str) -> ParsedBrief:
    raw = objective.strip()
    parsed = ParsedBrief(raw=raw)
    for key, pattern in SECTION_PATTERNS:
        match = pattern.search(raw)
        if match and match.group(1).strip():
            setattr(parsed, key, normalize_text(match.group(1)))
    return parsed


def extract_entities(corpus: str, brief: ParsedBrief) -> dict[str, list[str]]:
    quantities = []
    if brief.quantity:
        quantities.append(brief.quantity)
    quantities.extend(match.group(0) for match in QUANTITY_RE.finditer(corpus))

    locations = []
    if brief.location:
        locations.append(brief.location)
    locations.extend(match.group(0) for match in LOCATION_RE.finditer(corpus))

    materials = []
    if brief.materials:
        materials.append(brief.materials)
    materials.extend(match.group(0) for match in MATERIAL_RE.finditer(corpus))

    quality = []
    if brief.quality:
        quality.append(brief.quality)
    quality.extend(match.group(0) for match in QUALITY_RE.finditer(corpus))

    hospitality = [match.group(0) for match in HOSPITALITY_RE.finditer(corpus)]
    software = [match.group(0) for match in SOFTWARE_RE.finditer(corpus)]

    def unique(values: list[str]) -> list[str]:
        seen: set[str] = set()
        out: list[str] = []
        for value in values:
            key = value.lower()
            if key not in seen:
                seen.add(key)
                out.append(value)
        return out[:8]

    return {
        "quantities": unique(quantities),
        "locations": unique(locations),
        "materials": unique(materials),
        "quality_signals": unique(quality),
        "hospitality_signals": unique(hospitality),
        "software_signals": unique(software),
    }


def detect_gaps(
    *,
    budget: str,
    deadline: str,
    brief: ParsedBrief,
    entities: dict[str, list[str]],
) -> list[tuple[str, str]]:
    gaps: list[tuple[str, str]] = []

    if not brief.product and not brief.idea:
        gaps.append(("missing", "Core product or business need is unclear for provider matching."))
        gaps.append(("question", "What exact product or service should matched providers quote?"))

    if not brief.quantity and not entities["quantities"]:
        gaps.append(("missing", "Quantity / MOQ / volume target is missing."))
        gaps.append(("question", "What first-run volume should providers price and capacity-plan for?"))

    if not brief.location and not entities["locations"]:
        gaps.append(("missing", "Production or delivery location preference is missing."))
        gaps.append(("question", "Where should manufacturing happen and where should goods be delivered?"))

    if not brief.materials and not entities["materials"]:
        gaps.append(("missing", "Materials / technical specifications are thin or missing."))
        gaps.append(("question", "What materials, sizes, finishes, or specs are mandatory?"))

    if not brief.quality and not entities["quality_signals"]:
        gaps.append(("missing", "Quality controls, samples, or certifications are not specified."))
        gaps.append(("question", "Do you require samples, inspections, or certifications before mass production?"))

    if entities.get("hospitality_signals") and not entities.get("software_signals") and not brief.extras:
        gaps.append(("question", "For hospitality / venue projects: do you also need software (PMS/POS/booking), fit-out, suppliers, or staffing as separate requirements?"))

    if entities.get("software_signals") and not brief.quantity and not entities["quantities"]:
        gaps.append(("question", "For software needs: what modules, users, integrations, or go-live scope should providers quote?"))

    if not budget.strip():
        gaps.append(("missing", "Budget range is missing."))
        gaps.append(("question", "What budget range should providers use when preparing proposals?"))

    if not deadline.strip():
        gaps.append(("missing", "Timeline or deadline is missing."))
        gaps.append(("question", "When do you need samples, production start, or final delivery?"))

    return gaps
