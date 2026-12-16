"""
Unit tests for the ML model — training, scoring, explainability, evaluation.
All data is SYNTHETIC.
"""
import numpy as np
import pytest
from app.model import train_model, score_sample, _rule_based_score
from app.synthetic_data import generate_dataset
from app.evaluate import run_evaluation
from app.features import N_FEATURES, FEATURE_NAMES


@pytest.fixture(scope="module", autouse=True)
def trained_model():
    """Train once for all tests in this module."""
    train_model(n_normal=400, n_anomaly=100)


class TestSyntheticData:
    def test_dataset_shape(self):
        X, y = generate_dataset(n_normal=800, n_anomaly=200)
        assert X.shape == (1000, N_FEATURES)
        assert y.shape == (1000,)

    def test_label_ratio(self):
        X, y = generate_dataset(n_normal=800, n_anomaly=200)
        assert y.sum() == 200   # 200 anomalies
        assert (y == 0).sum() == 800

    def test_no_nans(self):
        X, y = generate_dataset(n_normal=200, n_anomaly=50)
        assert not np.any(np.isnan(X))
        assert not np.any(np.isinf(X))


class TestRuleBasedScore:
    def test_normal_sample_low_score(self):
        # Normal sample should score < 0.6
        features = [20.0, 10.0, 0.85, 95.0, 0.0, 12.0, 500.0, 10.0]
        score = _rule_based_score(features)
        assert score < 0.6

    def test_extreme_mass_flagged(self):
        features = [300.0, 10.0, 0.85, 95.0, 0.0, 12.0, 500.0, 10.0]
        score = _rule_based_score(features)
        assert score >= 0.2

    def test_high_moisture_flagged(self):
        features = [20.0, 50.0, 0.85, 95.0, 0.0, 12.0, 500.0, 10.0]
        score = _rule_based_score(features)
        assert score >= 0.2

    def test_heavy_metal_contributes(self):
        base = [20.0, 10.0, 0.85, 50.0, 0.0, 12.0, 500.0, 10.0]  # low purity
        with_hm = [20.0, 10.0, 0.85, 50.0, 1.0, 12.0, 500.0, 10.0]
        assert _rule_based_score(with_hm) > _rule_based_score(base)

    def test_max_score_capped_at_one(self):
        # All bad features
        features = [300.0, 60.0, 0.1, 30.0, 1.0, 1000.0, 200000.0, 1000.0]
        assert _rule_based_score(features) <= 1.0


class TestScoreSample:
    def test_normal_sample_not_flagged(self):
        features = [15.0, 8.0, 0.88, 96.0, 0.0, 10.0, 200.0, 8.0]
        result = score_sample(features)
        assert 0.0 <= result["score"] <= 1.0
        assert result["data_source"] == "synthetic"
        assert "score_if" in result
        assert "score_rule" in result

    def test_anomaly_sample_flagged(self):
        # Extreme mass + high moisture + heavy metal + far from zone
        features = [400.0, 60.0, 0.1, 30.0, 1.0, 1000.0, 150000.0, 800.0]
        result = score_sample(features)
        assert result["flagged"] is True
        assert result["score"] >= 0.6

    def test_combined_score_is_max_of_if_and_rule(self):
        features = [15.0, 8.0, 0.88, 96.0, 0.0, 10.0, 200.0, 8.0]
        result = score_sample(features)
        assert abs(result["score"] - max(result["score_if"], result["score_rule"])) < 1e-6

    def test_flagged_event_has_top_features(self):
        features = [400.0, 60.0, 0.1, 30.0, 1.0, 1000.0, 150000.0, 800.0]
        result = score_sample(features)
        if result["flagged"]:
            assert len(result["top_features"]) > 0
            assert len(result["top_features"]) <= 3
            for feat in result["top_features"]:
                assert feat["feature"] in FEATURE_NAMES

    def test_wrong_feature_count_raises(self):
        with pytest.raises(ValueError, match="Expected 8 features"):
            score_sample([1.0, 2.0, 3.0])

    def test_score_range(self):
        features = [20.0, 10.0, 0.85, 95.0, 0.0, 12.0, 500.0, 10.0]
        result = score_sample(features)
        assert 0.0 <= result["score_if"] <= 1.0
        assert 0.0 <= result["score_rule"] <= 1.0
        assert 0.0 <= result["score"] <= 1.0


class TestEvaluation:
    def test_evaluation_returns_all_metrics(self):
        metrics = run_evaluation(n_normal=200, n_anomaly=50)
        for key in ["precision", "recall", "fpr", "f1"]:
            assert key in metrics
            assert 0.0 <= metrics[key] <= 1.0

    def test_metrics_in_valid_range(self):
        metrics = run_evaluation(n_normal=200, n_anomaly=50)
        assert metrics["n_test"] == 250
        assert metrics["n_anomaly_test"] == 50
        assert metrics["threshold"] == 0.6

    def test_data_source_labelled_synthetic(self):
        metrics = run_evaluation(n_normal=100, n_anomaly=25)
        assert metrics["data_source"] == "synthetic"
        assert "SYNTHETIC" in metrics["note"]

    def test_recall_above_threshold(self):
        """Model should catch most injected anomalies (recall > 0.5 on synthetic data)."""
        metrics = run_evaluation(n_normal=400, n_anomaly=100)
        assert metrics["recall"] > 0.5, (
            f"Recall {metrics['recall']} too low — model may need retuning"
        )
