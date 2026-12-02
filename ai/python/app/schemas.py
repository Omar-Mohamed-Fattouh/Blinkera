from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


ItemKind = Literal["confirmed", "suggested", "missing", "question", "risk"]
ItemDecision = Literal["pending", "accepted", "rejected"]


class ProjectAnalysisRequest(BaseModel):
    name: str = Field(min_length=1, max_length=200)
    objective: str = Field(min_length=1, max_length=20000)
    budget: str = ""
    deadline: str = ""
    attached_draft_objectives: list[str] = Field(default_factory=list)


class AnalysisItem(BaseModel):
    kind: ItemKind
    content: str = Field(min_length=1, max_length=2000)
    decision: ItemDecision


class SuggestedRequirement(BaseModel):
    title: str = Field(min_length=2, max_length=160)
    description: str = Field(default="", max_length=2000)
    category_slug: str | None = None
    priority: Literal["critical", "high", "medium", "low", "optional"] = "medium"
    origin: Literal["customer_provided", "ai_inferred", "ai_assumption", "ops_added"] = "ai_inferred"
    confidence: int = Field(default=50, ge=0, le=100)
    reason: str = Field(min_length=8, max_length=600)


class ProjectAnalysisResponse(BaseModel):
    adapter: Literal["python_nlp"] = "python_nlp"
    summary: str = Field(min_length=1, max_length=1000)
    suggested_category_slug: str | None
    completeness_score: int = Field(ge=0, le=100)
    items: list[AnalysisItem] = Field(min_length=1, max_length=40)
    suggested_requirements: list[SuggestedRequirement] = Field(default_factory=list, max_length=8)
    model_version: str
    category_confidence: float | None = None
    entities: dict[str, list[str]] = Field(default_factory=dict)
