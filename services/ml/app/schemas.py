"""Pydantic schemas for the ML service API."""
from pydantic import BaseModel, Field
from typing import Literal, Optional


class ScoreRequest(BaseModel):
    """Feature vector for a single supply-chain event."""
    harvest_mass_kg: float = Field(..., ge=0)
    moisture_pct: float = Field(..., ge=0, le=100)
    yield_ratio: float = Field(default=1.0, ge=0)
    purity_pct: float = Field(default=95.0, ge=0, le=100)
    heavy_metal_flag: float = Field(default=0.0, ge=0, le=1)
    inter_stage_gap_h: float = Field(default=0.0, ge=0)
    distance_from_zone_centroid_m: float = Field(default=0.0, ge=0)
    gps_accuracy_m: float = Field(default=0.0, ge=0)

    def to_feature_list(self) -> list[float]:
        return [
            self.harvest_mass_kg,
            self.moisture_pct,
            self.yield_ratio,
            self.purity_pct,
            self.heavy_metal_flag,
            self.inter_stage_gap_h,
            self.distance_from_zone_centroid_m,
            self.gps_accuracy_m,
        ]


class FeatureContribution(BaseModel):
    feature: str
    value: float
    contribution: float
    method: str = "perturbation"


class ScoreResponse(BaseModel):
    score_if: float
    score_rule: float
    score: float
    flagged: bool
    top_features: list[FeatureContribution]
    data_source: str = "synthetic"


class TrainResponse(BaseModel):
    status: str
    n_samples: int
    n_features: int
    feature_names: list[str]
    contamination: float
    data_source: str
    note: str


class EvalMetrics(BaseModel):
    precision: float
    recall: float
    fpr: float
    f1: float
    n_test: int
    n_anomaly_test: int
    threshold: float
    data_source: str
    note: str


class HealthResponse(BaseModel):
    ok: bool
    service: str
    model_trained: bool
    photo_model_ready: bool = False


class PhotoCheckResponse(BaseModel):
    status: Literal["PLANT", "NOT_PLANT", "UNCLEAR"]
    plant_score: float = Field(..., ge=0, le=1)
    label: str
    phash: str
    model: str
