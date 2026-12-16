"""
Standalone evaluation report for the AyuVerify Isolation Forest model.

Prints precision, recall, FPR, F1 and a confusion matrix to stdout.
Run: python eval_report.py

SYNTHETIC DATA DISCLAIMER:
  All results are computed on synthetically generated data.
  They are illustrative for the academic prototype only.
  Not representative of real Ayurvedic supply-chain performance.
"""
from app.model import train_model
from app.evaluate import run_evaluation

print("=" * 60)
print("AyuVerify ML Risk Model — Evaluation Report")
print("SYNTHETIC DATA — not from real supply-chain measurements")
print("=" * 60)

print("\nTraining on 800 normal + 200 anomaly synthetic samples...")
meta = train_model(n_normal=800, n_anomaly=200)
print(f"  Model: Isolation Forest  n_estimators={300}  contamination={meta['contamination']}")
print(f"  Features ({meta['n_features']}): {', '.join(meta['feature_names'])}")

print("\nEvaluating on 400 normal + 100 anomaly held-out test set (seed=99)...")
m = run_evaluation(n_normal=400, n_anomaly=100)

print(f"\n{'Metric':<15} {'Value':>8}")
print("-" * 25)
print(f"{'Precision':<15} {m['precision']:>8.4f}")
print(f"{'Recall':<15} {m['recall']:>8.4f}")
print(f"{'FPR':<15} {m['fpr']:>8.4f}")
print(f"{'F1':<15} {m['f1']:>8.4f}")

print(f"\nConfusion matrix (threshold = {m['threshold']}):")
print(f"  TP={m['tp']}  FP={m['fp']}  FN={m['fn']}  TN={m['tn']}")
print(f"  Test set: {m['n_test']} total  ({m['n_anomaly_test']} anomalies)")

print(f"\nData source: {m['data_source'].upper()}")
print(f"Note: {m['note']}")
print("=" * 60)
