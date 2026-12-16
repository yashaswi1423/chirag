"""
Integration tests for the FastAPI ML service endpoints.
All data is SYNTHETIC.
"""
import pytest
from fastapi.testclient import TestClient
from app.main import app
from app.model import train_model

@pytest.fixture(scope="module")
def client():
    train_model(n_normal=400, n_anomaly=100)
    with TestClient(app) as c:
        yield c


class TestHealth:
    def test_health_ok(self, client):
        resp = client.get("/health")
        assert resp.status_code == 200
        assert resp.json()["ok"] is True
        assert resp.json()["model_trained"] is True


class TestTrain:
    def test_train_returns_metadata(self, client):
        resp = client.post("/train?n_normal=200&n_anomaly=50")
        assert resp.status_code == 200
        body = resp.json()
        assert body["status"] == "trained"
        assert body["n_samples"] == 250
        assert body["data_source"] == "synthetic"
        assert "SYNTHETIC" in body["note"]


class TestScore:
    def test_normal_sample(self, client):
        resp = client.post("/score", json={
            "harvest_mass_kg": 15.0,
            "moisture_pct": 8.0,
            "yield_ratio": 0.88,
            "purity_pct": 96.0,
            "heavy_metal_flag": 0.0,
            "inter_stage_gap_h": 10.0,
            "distance_from_zone_centroid_m": 200.0,
            "gps_accuracy_m": 8.0,
        })
        assert resp.status_code == 200
        body = resp.json()
        assert 0.0 <= body["score"] <= 1.0
        assert body["data_source"] == "synthetic"

    def test_anomaly_sample_flagged(self, client):
        resp = client.post("/score", json={
            "harvest_mass_kg": 400.0,
            "moisture_pct": 60.0,
            "yield_ratio": 0.1,
            "purity_pct": 30.0,
            "heavy_metal_flag": 1.0,
            "inter_stage_gap_h": 1000.0,
            "distance_from_zone_centroid_m": 150000.0,
            "gps_accuracy_m": 800.0,
        })
        assert resp.status_code == 200
        body = resp.json()
        assert body["flagged"] is True
        assert body["score"] >= 0.6

    def test_flagged_has_top_features(self, client):
        resp = client.post("/score", json={
            "harvest_mass_kg": 400.0,
            "moisture_pct": 60.0,
            "yield_ratio": 0.1,
            "purity_pct": 30.0,
            "heavy_metal_flag": 1.0,
            "inter_stage_gap_h": 1000.0,
            "distance_from_zone_centroid_m": 150000.0,
            "gps_accuracy_m": 800.0,
        })
        body = resp.json()
        if body["flagged"]:
            assert len(body["top_features"]) > 0
            feat = body["top_features"][0]
            assert "feature" in feat
            assert "contribution" in feat
            assert feat["method"] == "perturbation"

    def test_missing_optional_fields_uses_defaults(self, client):
        # Only required fields
        resp = client.post("/score", json={
            "harvest_mass_kg": 10.0,
            "moisture_pct": 8.0,
        })
        assert resp.status_code == 200

    def test_invalid_moisture_rejected(self, client):
        resp = client.post("/score", json={
            "harvest_mass_kg": 10.0,
            "moisture_pct": 150.0,  # > 100
        })
        assert resp.status_code == 422


class TestEvaluate:
    def test_evaluate_returns_metrics(self, client):
        resp = client.get("/evaluate?n_normal=100&n_anomaly=25")
        assert resp.status_code == 200
        body = resp.json()
        for key in ["precision", "recall", "fpr", "f1"]:
            assert 0.0 <= body[key] <= 1.0
        assert body["data_source"] == "synthetic"
        assert "SYNTHETIC" in body["note"]


class TestFeatureNames:
    def test_returns_8_features(self, client):
        resp = client.get("/feature-names")
        assert resp.status_code == 200
        assert len(resp.json()["features"]) == 8
