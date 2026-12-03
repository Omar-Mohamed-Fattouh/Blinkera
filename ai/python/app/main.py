from __future__ import annotations

from functools import lru_cache

from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware

from .model import MODEL_VERSION, analyze_project, load_model, train_and_save
from .schemas import ProjectAnalysisRequest, ProjectAnalysisResponse

app = FastAPI(
    title="Blinkera NLP Analysis",
    version=MODEL_VERSION,
    description="Python NLP/ML service for Blinkera project sourcing analysis.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://127.0.0.1:3000", "http://localhost:3000"],
    allow_methods=["*"],
    allow_headers=["*"],
)


@lru_cache(maxsize=1)
def get_model_payload() -> dict:
    return load_model()


@app.get("/health")
def health() -> dict[str, object]:
    payload = get_model_payload()
    return {
        "status": "ok",
        "service": "blinkera-nlp",
        "model_version": payload.get("model_version", MODEL_VERSION),
        "labels": payload.get("labels", []),
    }


@app.post("/v1/analyze/project", response_model=ProjectAnalysisResponse)
def analyze_project_endpoint(body: ProjectAnalysisRequest) -> ProjectAnalysisResponse:
    try:
        return analyze_project(body, get_model_payload())
    except Exception as exc:  # noqa: BLE001 - surface model failures clearly to caller
        raise HTTPException(status_code=500, detail=f"analysis_failed: {exc}") from exc


@app.post("/v1/admin/retrain")
def retrain() -> dict[str, object]:
    """Dev helper to rebuild artifacts. Not a public marketplace action."""
    result = train_and_save()
    get_model_payload.cache_clear()
    get_model_payload()
    return result
