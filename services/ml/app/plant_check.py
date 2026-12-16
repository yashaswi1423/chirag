"""
Plant / not-a-plant photo check.

A real image model (CLIP ViT-B/32, quantised ONNX, runs locally on the CPU) compares
the photo with short descriptions of plant material and of everyday non-plant things.
plant_score is the share of probability that lands on the plant descriptions.

It answers only "is this plant material?". It does NOT identify the species:
the species stays declared by the farmer and is confirmed later by the QC lab.
"""
import hashlib
import io
import os
import threading
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageOps, UnidentifiedImageError
from scipy.fft import dctn

from app.plant_prompts import ALL_PROMPTS, PLANT_PROMPTS

MODEL_NAME = "clip-vit-base-patch32-q8"
# Pinned revision + checksum: the file can never change underneath us.
MODEL_URL = (
    "https://huggingface.co/Xenova/clip-vit-base-patch32/resolve/"
    "6b7c523703ae26e39be4b03774966f8571c7f523/onnx/vision_model_quantized.onnx"
)
MODEL_SHA256 = "583fd1110a514667812fee7d684952aaf82a99b959760c8d7dca7e0ab9839299"
MODEL_PATH = Path(__file__).parent.parent / "models" / "clip-vit-b32-vision-q8.onnx"
EMBEDDINGS_PATH = Path(__file__).parent / "plant_prompt_embeddings.npy"

PLANT_THRESHOLD = 0.5     # at or above: plant
UNCLEAR_THRESHOLD = 0.35  # between the two: ask for a better photo

MAX_PIXELS = 50_000_000
MIN_SIDE_PX = 64
MIN_CONTRAST = 6.0  # grey-level std-dev; below this the photo is blank, black or covered

_MEAN = np.array([0.48145466, 0.4578275, 0.40821073], dtype=np.float32)
_STD = np.array([0.26862954, 0.26130258, 0.27577711], dtype=np.float32)

_session = None
_prompts: np.ndarray | None = None
_load_lock = threading.Lock()


class ImageError(ValueError):
    """The upload is not a readable image."""


class ModelUnavailable(RuntimeError):
    """The model file is missing and could not be downloaded."""


def _sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def _ensure_model_file() -> None:
    if MODEL_PATH.exists() and _sha256_file(MODEL_PATH) == MODEL_SHA256:
        return
    MODEL_PATH.parent.mkdir(parents=True, exist_ok=True)
    tmp = MODEL_PATH.with_suffix(".part")
    try:
        with urllib.request.urlopen(MODEL_URL, timeout=60) as r, open(tmp, "wb") as f:
            while block := r.read(1 << 20):
                f.write(block)
        if _sha256_file(tmp) != MODEL_SHA256:
            raise ModelUnavailable("Downloaded plant model failed its checksum")
        os.replace(tmp, MODEL_PATH)
    except OSError as e:
        raise ModelUnavailable(f"Could not download the plant model: {e}") from e
    finally:
        tmp.unlink(missing_ok=True)


def load_model() -> None:
    """Load the model once (downloads ~89 MB the first time)."""
    global _session, _prompts
    with _load_lock:
        if _session is not None:
            return
        import onnxruntime as ort

        _ensure_model_file()
        prompts = np.load(EMBEDDINGS_PATH)
        if len(prompts) != len(ALL_PROMPTS):
            raise ModelUnavailable("Prompt embeddings are stale: run scripts/build_prompt_embeddings.py")
        _prompts = prompts
        _session = ort.InferenceSession(str(MODEL_PATH), providers=["CPUExecutionProvider"])


def is_loaded() -> bool:
    return _session is not None


def _open_image(data: bytes) -> Image.Image:
    try:
        img = Image.open(io.BytesIO(data))
        if img.width * img.height > MAX_PIXELS:
            raise ImageError("Photo is too large")
        return ImageOps.exif_transpose(img).convert("RGB")
    except (UnidentifiedImageError, Image.DecompressionBombError, OSError, SyntaxError) as e:
        raise ImageError("This file is not a readable photo (use JPG, PNG or WebP)") from e


def perceptual_hash(img: Image.Image) -> str:
    """64-bit DCT hash: survives resizing and re-compression, differs between photos."""
    grey = np.asarray(img.convert("L").resize((32, 32), Image.LANCZOS), dtype=np.float32)
    low = dctn(grey, norm="ortho")[:8, :8].flatten()
    bits = low > np.median(low[1:])
    return f"{int(''.join('1' if b else '0' for b in bits), 2):016x}"


def check_photo(data: bytes) -> dict:
    """Classify one photo. Raises ImageError for unreadable files."""
    img = _open_image(data)
    result = {
        "model": MODEL_NAME,
        "phash": perceptual_hash(img),
        "plant_score": 0.0,
        "label": "",
    }

    contrast = float(np.asarray(img.convert("L").resize((64, 64)), dtype=np.float32).std())
    if min(img.size) < MIN_SIDE_PX or contrast < MIN_CONTRAST:
        return {**result, "status": "UNCLEAR", "label": "a blank, dark or very small photo"}

    load_model()
    pixels = np.asarray(ImageOps.fit(img, (224, 224), Image.BICUBIC), dtype=np.float32) / 255
    pixels = ((pixels - _MEAN) / _STD).transpose(2, 0, 1)[None]
    emb = _session.run(["image_embeds"], {"pixel_values": pixels})[0][0]
    emb = emb / np.linalg.norm(emb)

    logits = 100.0 * (_prompts @ emb)
    probs = np.exp(logits - logits.max())
    probs /= probs.sum()
    n_plant = len(PLANT_PROMPTS)
    score = float(probs[:n_plant].sum())

    # Name the best match from the side that won, so label and verdict never disagree
    if score >= PLANT_THRESHOLD:
        status, best = "PLANT", int(probs[:n_plant].argmax())
    else:
        status = "UNCLEAR" if score >= UNCLEAR_THRESHOLD else "NOT_PLANT"
        best = n_plant + int(probs[n_plant:].argmax())

    return {**result, "status": status, "plant_score": round(score, 4), "label": ALL_PROMPTS[best][1]}
