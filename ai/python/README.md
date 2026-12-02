# Blinkera Python NLP Analysis

Real ML/NLP analysis service for buyer project briefs.

## What it does

1. **Category classification** — TF-IDF + Logistic Regression trained on Blinkera category corpus
2. **Entity extraction** — quantity, location, materials, quality signals via NLP/regex
3. **Gap detection** — missing fields providers need before quoting
4. **Provider-matching guidance** — recommended opportunity category for ops publish

Architecture rule: this service analyzes only. Persistence stays in `database/` via the TypeScript analysis workflow.

## Local setup

```bash
cd ai/python
python -m venv .venv
# Windows
.venv\Scripts\activate
# macOS/Linux
# source .venv/bin/activate

pip install -r requirements.txt
python scripts/train_model.py
uvicorn app.main:app --reload --port 8100
```

Health check: `GET http://127.0.0.1:8100/health`

## Wire into Blinkera

In root `.env` / `frontend/.env`:

```env
BLINKERA_AI_PROVIDER=python_nlp
BLINKERA_NLP_URL=http://127.0.0.1:8100
```

Then submit a project for analysis from the buyer workspace.

## Tests

```bash
pytest
```

## Docker

```bash
docker compose up nlp
```
