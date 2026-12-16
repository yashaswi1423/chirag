"""
AyuVerify ML Risk Service — FastAPI

Endpoints:
  GET  /health              — liveness
  POST /train               — (re)train on synthetic data
  POST /score               — score a single feature vector
  GET  /evaluate            — run evaluation on held-out synthetic test set
  GET  /feature-names       — list feature names (for UI)
  POST /verify-image        — is this photo a plant? (raw image bytes as body)

SYNTHETIC DATA NOTE (risk model only; the photo check is a real pretrained model):
  Model is trained on synthetically generated data only.
  All risk scores are illustrative — clearly labelled in responses.
  Risk score NEVER overrides cryptographic authenticity status.
"""
import logging
import threading
from contextlib import asynccontextmanager
from fastapi import FastAPI, HTTPException, Request
from fastapi.concurrency import run_in_threadpool
from app.schemas import (
    ScoreRequest, ScoreResponse, TrainResponse,
    EvalMetrics, HealthResponse, FeatureContribution, PhotoCheckResponse,
)
from app.model import train_model, score_sample, get_pipeline
from app.evaluate import run_evaluation
from app.features import FEATURE_NAMES
from app import plant_check

log = logging.getLogger("uvicorn.error")
MAX_PHOTO_BYTES = 10 * 1024 * 1024


def _preload_photo_model() -> None:
    try:
        plant_check.load_model()
        log.info("Plant photo model ready")
    except Exception as e:  # retried on the next /verify-image call
        log.warning("Plant photo model not ready: %s", e)


@asynccontextmanager
async def lifespan(app: FastAPI):
    # Train on startup so first /score is fast
    train_model()
    # In the background: the first run downloads the model, and /score must not wait for it
    threading.Thread(target=_preload_photo_model, daemon=True).start()
    yield


app = FastAPI(
    title="AyuVerify ML Risk Service",
    description=(
        "Isolation Forest anomaly detection for Ayurvedic supply-chain events. "
        "SYNTHETIC DATA — scores are illustrative only. "
        "Risk score never overrides cryptographic authenticity."
    ),
    version="2.0.0",
    lifespan=lifespan,
)


@app.get("/health", response_model=HealthResponse)
def health():
    return HealthResponse(
        ok=True,
        service="ayuverify-ml",
        model_trained=get_pipeline() is not None,
        photo_model_ready=plant_check.is_loaded(),
    )


@app.post("/train", response_model=TrainResponse)
def train(n_normal: int = 800, n_anomaly: int = 200):
    """
    (Re)train the Isolation Forest on synthetic data.
    n_normal + n_anomaly total samples.
    SYNTHETIC DATA.
    """
    result = train_model(n_normal=n_normal, n_anomaly=n_anomaly)
    return TrainResponse(**result)


@app.post("/score", response_model=ScoreResponse)
def score(req: ScoreRequest):
    """
    Score a single supply-chain event feature vector.
    Returns combined risk score = max(score_if, score_rule).
    Flagged if score >= 0.6.
    SYNTHETIC MODEL.
    """
    try:
        result = score_sample(req.to_feature_list())
        return ScoreResponse(
            score_if=result["score_if"],
            score_rule=result["score_rule"],
            score=result["score"],
            flagged=result["flagged"],
            top_features=[FeatureContribution(**f) for f in result["top_features"]],
            data_source=result["data_source"],
        )
    except ValueError as e:
        raise HTTPException(status_code=422, detail=str(e))


@app.get("/evaluate", response_model=EvalMetrics)
def evaluate(n_normal: int = 400, n_anomaly: int = 100):
    """
    Evaluate on a held-out synthetic test set (different seed from training).
    Reports precision, recall, FPR, F1.
    SYNTHETIC DATA.
    """
    result = run_evaluation(n_normal=n_normal, n_anomaly=n_anomaly)
    return EvalMetrics(
        precision=result["precision"],
        recall=result["recall"],
        fpr=result["fpr"],
        f1=result["f1"],
        n_test=result["n_test"],
        n_anomaly_test=result["n_anomaly_test"],
        threshold=result["threshold"],
        data_source=result["data_source"],
        note=result["note"],
    )


@app.get("/feature-names")
def feature_names():
    return {
        "features": FEATURE_NAMES,
        "note": "SYNTHETIC features — illustrative only",
    }


@app.post("/verify-image", response_model=PhotoCheckResponse)
async def verify_image(request: Request):
    """
    Decide whether a photo shows plant material. Body: the raw image bytes.
    status is PLANT, NOT_PLANT or UNCLEAR. Does not identify the species.
    """
    data = bytearray()
    async for chunk in request.stream():
        data += chunk
        if len(data) > MAX_PHOTO_BYTES:
            raise HTTPException(status_code=413, detail="Photo is larger than 10 MB")
    if not data:
        raise HTTPException(status_code=422, detail="No photo received")
    try:
        return await run_in_threadpool(plant_check.check_photo, bytes(data))
    except plant_check.ImageError as e:
        raise HTTPException(status_code=422, detail=str(e))
    except plant_check.ModelUnavailable as e:
        raise HTTPException(status_code=503, detail=str(e))
