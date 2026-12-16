"""
Isolation Forest model training, scoring, and explainability.

SYNTHETIC DATA NOTE: Trained on synthetically generated data only.
Model performance figures are illustrative, not from real supply-chain data.

Scoring approach:
  - Isolation Forest anomaly score: mapped to [0, 1] where 1 = most anomalous
  - Rule-based score: hard thresholds on individual features
  - Combined: s = max(s_IF, s_rule)
  - Flagged if s >= 0.6

Explainability: perturbation method (not SHAP). Labelled as such.
"""
import numpy as np
from sklearn.ensemble import IsolationForest
from sklearn.preprocessing import RobustScaler
from sklearn.pipeline import Pipeline

from app.features import FEATURE_NAMES, N_FEATURES
from app.synthetic_data import generate_dataset

# Hyper-parameters tuned for synthetic dataset
IF_CONTAMINATION  = 0.20   # 20% anomaly rate in training data
IF_N_ESTIMATORS   = 300
IF_RANDOM_STATE   = 42

# Singleton state
_pipeline:    Pipeline | None    = None
_train_means: np.ndarray | None  = None
_score_min:   float              = -0.5   # for normalisation calibration
_score_max:   float              =  0.5


def _build_pipeline() -> Pipeline:
    return Pipeline([
        ("scaler",     RobustScaler()),
        ("iso_forest", IsolationForest(
            n_estimators=IF_N_ESTIMATORS,
            contamination=IF_CONTAMINATION,
            random_state=IF_RANDOM_STATE,
            n_jobs=-1,
        )),
    ])


def train_model(n_normal: int = 800, n_anomaly: int = 200) -> dict:
    """Train on synthetic data and cache the pipeline. SYNTHETIC DATA."""
    global _pipeline, _train_means, _score_min, _score_max

    X, _ = generate_dataset(n_normal=n_normal, n_anomaly=n_anomaly)
    _train_means = X.mean(axis=0)

    pipe = _build_pipeline()
    pipe.fit(X)

    # Calibrate normalisation range from training scores
    raw = pipe.decision_function(X)
    _score_min = float(np.percentile(raw, 1))
    _score_max = float(np.percentile(raw, 99))

    _pipeline = pipe

    return {
        "status":        "trained",
        "n_samples":     len(X),
        "n_features":    N_FEATURES,
        "feature_names": FEATURE_NAMES,
        "contamination": IF_CONTAMINATION,
        "data_source":   "synthetic",
        "note":          "SYNTHETIC DATA — not from real supply-chain measurements",
    }


def get_pipeline() -> Pipeline:
    if _pipeline is None:
        train_model()
    return _pipeline  # type: ignore[return-value]


def _if_score(raw_decision: float) -> float:
    """
    Map Isolation Forest decision_function value to [0, 1].
    Lower decision value → more anomalous → higher score.
    Uses percentile-calibrated range from training data.
    """
    # Linear interpolation: _score_max → 0.0,  _score_min → 1.0
    span = _score_max - _score_min
    if span < 1e-9:
        return 0.5
    mapped = (_score_max - raw_decision) / span
    return float(np.clip(mapped, 0.0, 1.0))


def score_sample(features: list[float]) -> dict:
    """
    Score a single feature vector.
    Returns combined risk score = max(score_if, score_rule), flagged if >= 0.6.
    """
    if len(features) != N_FEATURES:
        raise ValueError(f"Expected {N_FEATURES} features, got {len(features)}")

    pipe = get_pipeline()
    X = np.array(features, dtype=float).reshape(1, -1)

    raw_decision = pipe.decision_function(X)[0]
    score_if     = _if_score(raw_decision)
    score_rule   = _rule_based_score(features)
    score        = max(score_if, score_rule)
    flagged      = score >= 0.6

    top_features: list[dict] = []
    if flagged:
        top_features = _explain(features, score_if)

    return {
        "score_if":    round(score_if, 4),
        "score_rule":  round(score_rule, 4),
        "score":       round(score, 4),
        "flagged":     flagged,
        "top_features": top_features,
        "data_source": "synthetic",
    }


def _rule_based_score(features: list[float]) -> float:
    """
    Rule-based anomaly score (0–1) using calibrated per-feature thresholds.
    Each major violation alone reaches >= 0.6 so the combined score flags it.
    Runs independently of Isolation Forest.
    """
    score = 0.0
    (harvest_mass, moisture, yield_ratio, purity,
     heavy_metal, gap_h, dist_zone, gps_acc) = features

    # Harvest mass anomalies (Strategy A)
    if harvest_mass > 100:                         score += 0.65
    elif harvest_mass > 60:                        score += 0.30
    if harvest_mass < 1:                           score += 0.65
    elif harvest_mass < 2:                         score += 0.40

    # Moisture (Strategy B)
    if moisture > 30:                              score += 0.65
    elif moisture > 20:                            score += 0.30

    # Yield ratio (Strategy C)
    if yield_ratio < 0.40 or yield_ratio > 1.05:  score += 0.65
    elif yield_ratio < 0.55:                       score += 0.30

    # Purity (Strategy D) — heavy_metal combines additively
    if purity < 70:                                score += 0.45
    elif purity < 80:                              score += 0.20
    if heavy_metal > 0.5:                          score += 0.25

    # Inter-stage gap (Strategy E)
    if gap_h > 300:                                score += 0.65
    elif gap_h > 120:                              score += 0.25

    # Distance from zone (Strategy F)
    if dist_zone > 40_000:                         score += 0.65
    elif dist_zone > 15_000:                       score += 0.25

    # GPS accuracy (Strategy G)
    if gps_acc > 300:                              score += 0.65
    elif gps_acc > 100:                            score += 0.25

    return float(min(score, 1.0))


def _explain(features: list[float], base_score_if: float) -> list[dict]:
    """
    Perturbation-based feature contributions.
    Replace each feature with training-mean and measure change in IF score.
    Method: simple perturbation (not SHAP) — labelled as such.
    """
    global _train_means
    if _train_means is None:
        return []

    pipe = get_pipeline()
    contributions = []

    for i, name in enumerate(FEATURE_NAMES):
        perturbed = list(features)
        perturbed[i] = float(_train_means[i])
        X_p     = np.array(perturbed, dtype=float).reshape(1, -1)
        raw_p   = pipe.decision_function(X_p)[0]
        score_p = _if_score(raw_p)
        # Positive = this feature pushes anomaly score UP (bad direction)
        contribution = base_score_if - score_p
        contributions.append({
            "feature":      name,
            "value":        round(features[i], 4),
            "contribution": round(contribution, 4),
            "method":       "perturbation",
        })

    # Sort by absolute magnitude; return top 3
    contributions.sort(key=lambda x: abs(x["contribution"]), reverse=True)
    return contributions[:3]
