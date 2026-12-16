"""
Model evaluation on a held-out synthetic test set.

Generates a fresh split with a different seed from training so the
test set is independent. Reports precision, recall, FPR, F1.

SYNTHETIC DATA NOTE:
  All metrics computed on synthetically generated data only.
  Not representative of real supply-chain performance.
"""
import numpy as np
from app.model import get_pipeline, _rule_based_score, _if_score
from app.synthetic_data import generate_dataset

TEST_SEED  = 99
THRESHOLD  = 0.6


def run_evaluation(n_normal: int = 400, n_anomaly: int = 100) -> dict:
    """
    Evaluate on n_normal + n_anomaly synthetic test samples.
    Returns precision, recall, FPR, F1.  SYNTHETIC DATA.
    """
    X_test, y_true = generate_dataset(
        n_normal=n_normal,
        n_anomaly=n_anomaly,
        seed=TEST_SEED,
    )

    pipe = get_pipeline()

    # IF scores (calibrated)
    raw_decisions = pipe.decision_function(X_test)
    scores_if = np.array([_if_score(r) for r in raw_decisions])

    # Rule-based scores
    scores_rule = np.array([
        _rule_based_score(list(X_test[i]))
        for i in range(len(X_test))
    ])

    # Combined
    scores = np.maximum(scores_if, scores_rule)
    y_pred = (scores >= THRESHOLD).astype(int)

    tp = int(np.sum((y_pred == 1) & (y_true == 1)))
    fp = int(np.sum((y_pred == 1) & (y_true == 0)))
    fn = int(np.sum((y_pred == 0) & (y_true == 1)))
    tn = int(np.sum((y_pred == 0) & (y_true == 0)))

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall    = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    fpr       = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    f1        = (2 * precision * recall / (precision + recall)
                 if (precision + recall) > 0 else 0.0)

    return {
        "precision":       round(precision, 4),
        "recall":          round(recall, 4),
        "fpr":             round(fpr, 4),
        "f1":              round(f1, 4),
        "tp": tp, "fp": fp, "fn": fn, "tn": tn,
        "n_test":          len(y_true),
        "n_anomaly_test":  int(y_true.sum()),
        "threshold":       THRESHOLD,
        "data_source":     "synthetic",
        "note":            "SYNTHETIC DATA — metrics not from real supply-chain events",
    }
