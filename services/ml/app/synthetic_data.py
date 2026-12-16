"""
Synthetic dataset generation for model training and evaluation.

SYNTHETIC DATA DISCLAIMER:
  All data is artificially generated for academic prototype purposes.
  Distributions are plausible but not derived from real supply-chain data.
  Label as SYNTHETIC in all reports and UI.

Dataset:
  - 800 normal samples (inliers)
  - 200 injected anomalies (outliers) with known labels

Normal ranges (illustrative):
  harvest_mass_kg:              5–50 kg
  moisture_pct:                 5–15 %
  yield_ratio:                  0.70–0.95
  purity_pct:                   88–99 %
  heavy_metal_flag:             0 (rarely 1 for normal)
  inter_stage_gap_h:            1–72 h
  distance_from_zone_centroid_m: 0–5000 m (in-zone)
  gps_accuracy_m:               2–30 m

Anomaly injection strategies:
  A. Extreme mass (>200 kg or <0.5 kg)
  B. High moisture (>35 %)
  C. Poor yield ratio (<0.3 or >1.1)
  D. Low purity (<70 %) + heavy metal
  E. Very long gap (>500 h)
  F. Far outside zone (>50 000 m)
  G. Terrible GPS accuracy (>500 m)
  H. Combined — multiple flags at once
"""
import numpy as np
from app.features import N_FEATURES, FEATURE_NAMES

RNG_SEED = 42


def generate_normal(n: int, rng: np.random.Generator) -> np.ndarray:
    """Generate n normal (inlier) samples."""
    harvest_mass      = rng.uniform(5, 50, n)
    moisture          = rng.uniform(5, 15, n)
    yield_ratio       = rng.uniform(0.70, 0.95, n)
    purity            = rng.uniform(88, 99, n)
    heavy_metal       = rng.choice([0.0, 1.0], n, p=[0.97, 0.03])
    gap_h             = rng.exponential(scale=12, size=n).clip(1, 72)
    dist_zone         = rng.exponential(scale=800, size=n).clip(0, 5000)
    gps_accuracy      = rng.uniform(2, 30, n)

    return np.column_stack([
        harvest_mass, moisture, yield_ratio, purity,
        heavy_metal, gap_h, dist_zone, gps_accuracy
    ])


def generate_anomalies(n: int, rng: np.random.Generator) -> np.ndarray:
    """Generate n anomaly (outlier) samples using 8 injection strategies."""
    per_strategy = max(1, n // 8)
    rows = []

    # Strategy A — extreme mass
    for _ in range(per_strategy):
        m = rng.choice([rng.uniform(200, 500), rng.uniform(0.1, 0.5)])
        rows.append([m, rng.uniform(5,15), 0.80, 95.0, 0.0, 10.0, 500.0, 10.0])

    # Strategy B — high moisture
    for _ in range(per_strategy):
        rows.append([20.0, rng.uniform(35,80), 0.80, 90.0, 0.0, 10.0, 500.0, 10.0])

    # Strategy C — bad yield ratio
    for _ in range(per_strategy):
        yr = rng.choice([rng.uniform(0.1, 0.25), rng.uniform(1.1, 1.5)])
        rows.append([20.0, 10.0, yr, 90.0, 0.0, 10.0, 500.0, 10.0])

    # Strategy D — low purity + heavy metal
    for _ in range(per_strategy):
        rows.append([20.0, 10.0, 0.80, rng.uniform(30,69), 1.0, 10.0, 500.0, 10.0])

    # Strategy E — very long gap
    for _ in range(per_strategy):
        rows.append([20.0, 10.0, 0.80, 95.0, 0.0, rng.uniform(500,2000), 500.0, 10.0])

    # Strategy F — far outside zone
    for _ in range(per_strategy):
        rows.append([20.0, 10.0, 0.80, 95.0, 0.0, 10.0, rng.uniform(60000, 200000), 10.0])

    # Strategy G — terrible GPS accuracy
    for _ in range(per_strategy):
        rows.append([20.0, 10.0, 0.80, 95.0, 0.0, 10.0, 1000.0, rng.uniform(500, 2000)])

    # Strategy H — combined
    remaining = n - per_strategy * 7
    for _ in range(remaining):
        rows.append([
            rng.uniform(200, 300),          # extreme mass
            rng.uniform(40, 70),            # high moisture
            rng.uniform(0.1, 0.3),          # bad yield
            rng.uniform(30, 60),            # low purity
            1.0,                            # heavy metal
            rng.uniform(600, 1500),         # long gap
            rng.uniform(80000, 150000),     # far from zone
            rng.uniform(600, 2000),         # bad GPS
        ])

    return np.array(rows[:n], dtype=float)


def generate_dataset(
    n_normal: int = 800,
    n_anomaly: int = 200,
    seed: int = RNG_SEED,
) -> tuple[np.ndarray, np.ndarray]:
    """
    Returns (X, y) where:
      X: float array of shape (n_normal + n_anomaly, 8)
      y: int array — 0 = normal, 1 = anomaly
    SYNTHETIC DATA — labelled for evaluation only.
    """
    rng = np.random.default_rng(seed)
    X_normal   = generate_normal(n_normal, rng)
    X_anomaly  = generate_anomalies(n_anomaly, rng)
    X = np.vstack([X_normal, X_anomaly])
    y = np.array([0] * n_normal + [1] * n_anomaly, dtype=int)
    # Shuffle
    idx = rng.permutation(len(y))
    return X[idx], y[idx]
