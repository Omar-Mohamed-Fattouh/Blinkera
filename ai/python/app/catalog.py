"""Category catalog mirrored from @blinkera/domain for offline training/inference."""

from __future__ import annotations

CATEGORY_CATALOG: list[dict[str, str]] = [
    {"label": "Manufacturing", "slug": "manufacturing"},
    {"label": "Raw Materials", "slug": "raw-materials"},
    {"label": "Suppliers", "slug": "suppliers"},
    {"label": "Logistics", "slug": "logistics"},
    {"label": "Technology", "slug": "technology"},
    {"label": "Software Development", "slug": "software-development"},
    {"label": "Digital Marketing", "slug": "digital-marketing"},
    {"label": "Packaging and Printing", "slug": "packaging-and-printing"},
    {"label": "Construction", "slug": "construction"},
    {"label": "Engineering", "slug": "engineering"},
    {"label": "Accounting", "slug": "accounting"},
    {"label": "Legal Services", "slug": "legal-services"},
    {"label": "Consulting", "slug": "consulting"},
    {"label": "Recruitment", "slug": "recruitment"},
    {"label": "Equipment", "slug": "equipment"},
    {"label": "Maintenance", "slug": "maintenance"},
    {"label": "Professional Services", "slug": "professional-services"},
    {"label": "Other", "slug": "other"},
]

SLUG_TO_LABEL = {row["slug"]: row["label"] for row in CATEGORY_CATALOG}
VALID_SLUGS = set(SLUG_TO_LABEL)
