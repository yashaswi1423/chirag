# services/ml — Risk Scoring and Plant-Photo Check

Python 3.11 + FastAPI. Implemented in Phase 2.

Features:
- Isolation Forest anomaly detection (scikit-learn)
- Features: harvest mass, moisture, yield ratio, purity, heavy-metal flag, inter-stage gap, distance-from-zone-centroid, GPS accuracy
- Combined risk score: s = max(s_IF, s_rule); flagged if s >= 0.6
- Explainability: top contributing features per flagged event
- Evaluation: 800 normal + 200 injected anomaly synthetic dataset
- Labelled SYNTHETIC throughout

## Plant-photo check: `POST /verify-image`

Body: raw image bytes (max 10 MB). Returns `status` (`PLANT`, `NOT_PLANT`, `UNCLEAR`), `plant_score`, `label`
(what the photo looks like) and `phash` (used by the API to spot reused photos).

- Model: CLIP ViT-B/32, quantised ONNX, about 0.1 s per photo on CPU. Photos are not sent to any outside service.
- Downloaded once (~89 MB, checksum verified) to `models/`.
- It does **not** identify the species. Fruit counts as plant material.
- Measured on 412 held-out photos: 223 of 224 plant photos accepted (leaves, roots, bark, seeds),
  184 of 188 non-plant photos blocked.
- To change what it recognises, edit `app/plant_prompts.py`, then run `scripts/build_prompt_embeddings.py`.
