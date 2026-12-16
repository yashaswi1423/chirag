"""Tests for the plant / not-a-plant photo check (uses scikit-learn's bundled sample photos)."""
import io

import numpy as np
import pytest
from fastapi.testclient import TestClient
from PIL import Image
from sklearn.datasets import load_sample_image

from app import plant_check
from app.main import app


def encode(img: Image.Image, fmt: str = "JPEG", **kw) -> bytes:
    buf = io.BytesIO()
    img.save(buf, fmt, **kw)
    return buf.getvalue()


@pytest.fixture(scope="module")
def client():
    with TestClient(app) as c:
        yield c


@pytest.fixture(scope="module")
def flower() -> Image.Image:
    return Image.fromarray(load_sample_image("flower.jpg"))


@pytest.fixture(scope="module")
def building() -> Image.Image:
    return Image.fromarray(load_sample_image("china.jpg"))


def test_plant_is_accepted(client, flower):
    r = client.post("/verify-image", content=encode(flower))
    assert r.status_code == 200
    assert r.json()["status"] == "PLANT"
    assert r.json()["plant_score"] >= plant_check.PLANT_THRESHOLD


def test_non_plant_is_rejected_and_named(client, building):
    body = client.post("/verify-image", content=encode(building)).json()
    assert body["status"] == "NOT_PLANT"
    assert body["label"] == "a building"


def test_blank_photo_is_unclear(client):
    body = client.post("/verify-image", content=encode(Image.new("RGB", (400, 300), "black"))).json()
    assert body["status"] == "UNCLEAR"


def test_non_image_and_empty_are_422(client):
    assert client.post("/verify-image", content=b"not an image").status_code == 422
    assert client.post("/verify-image", content=b"").status_code == 422


def test_truncated_image_is_422(client, flower):
    data = encode(flower)
    assert client.post("/verify-image", content=data[: len(data) // 3]).status_code == 422


def test_oversized_upload_is_413(client):
    assert client.post("/verify-image", content=b"x" * (10 * 1024 * 1024 + 1)).status_code == 413


def test_transparent_png_is_handled(client, flower):
    assert client.post("/verify-image", content=encode(flower.convert("RGBA"), "PNG")).json()["status"] == "PLANT"


def test_phash_survives_recompression_but_separates_photos(flower, building):
    h = plant_check.perceptual_hash

    def dist(a: str, b: str) -> int:
        return bin(int(a, 16) ^ int(b, 16)).count("1")

    copy = Image.open(io.BytesIO(encode(flower.resize((320, 213)), quality=50)))
    assert dist(h(flower), h(copy)) <= 4
    assert dist(h(flower), h(building)) > 10


def test_stored_embeddings_match_prompts():
    emb = np.load(plant_check.EMBEDDINGS_PATH)
    assert len(emb) == len(plant_check.ALL_PROMPTS)
