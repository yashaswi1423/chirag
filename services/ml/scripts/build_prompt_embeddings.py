"""
Rebuild app/plant_prompt_embeddings.npy after editing app/plant_prompts.py.

Needs the CLIP text model, which the running service does not:
  pip install tokenizers
  download onnx/text_model_quantized.onnx and tokenizer.json from
  https://huggingface.co/Xenova/clip-vit-base-patch32
Run from services/ml:  python scripts/build_prompt_embeddings.py <folder with those two files>
"""
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
from tokenizers import Tokenizer

sys.path.insert(0, str(Path(__file__).parent.parent))
from app.plant_check import EMBEDDINGS_PATH  # noqa: E402
from app.plant_prompts import ALL_PROMPTS  # noqa: E402

if len(sys.argv) != 2:
    sys.exit(__doc__)
folder = Path(sys.argv[1])
tokenizer = Tokenizer.from_file(str(folder / "tokenizer.json"))
session = ort.InferenceSession(str(folder / "text_model_quantized.onnx"))

rows = []
for prompt, _label in ALL_PROMPTS:
    ids = np.array([tokenizer.encode(prompt).ids], dtype=np.int64)
    emb = session.run(["text_embeds"], {"input_ids": ids})[0][0]
    rows.append(emb / np.linalg.norm(emb))
np.save(EMBEDDINGS_PATH, np.array(rows, dtype=np.float32))
print(f"Saved {len(rows)} embeddings to {EMBEDDINGS_PATH}")
