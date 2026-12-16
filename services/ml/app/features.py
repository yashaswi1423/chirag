"""
Feature definitions for the AyuVerify Isolation Forest risk model.

SYNTHETIC DATA NOTE: All training data is generated synthetically.
Features are illustrative; thresholds are not based on real agronomic research.

Feature vector (8 dimensions, all float):
  0. harvest_mass_kg         — raw harvest weight
  1. moisture_pct            — moisture percentage (0–100)
  2. yield_ratio             — output_mass / input_mass (processing stage, else 1.0)
  3. purity_pct              — purity from QC test (0–100, else 95.0 default)
  4. heavy_metal_flag        — 1.0 if heavy metal detected, else 0.0
  5. inter_stage_gap_h       — hours between consecutive events for this batch
  6. distance_from_zone_centroid_m — metres from nearest zone centroid (0 if in zone)
  7. gps_accuracy_m          — GPS accuracy in metres (COLLECTION only, else 0.0)
"""

FEATURE_NAMES = [
    "harvest_mass_kg",
    "moisture_pct",
    "yield_ratio",
    "purity_pct",
    "heavy_metal_flag",
    "inter_stage_gap_h",
    "distance_from_zone_centroid_m",
    "gps_accuracy_m",
]

N_FEATURES = len(FEATURE_NAMES)
