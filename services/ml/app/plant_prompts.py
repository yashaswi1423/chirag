"""
Descriptions the photo is compared against (zero-shot classification).

Each entry is (prompt given to CLIP, label shown to the farmer).
After editing, rebuild the stored embeddings:  python scripts/build_prompt_embeddings.py
"""

PLANT_PROMPTS: list[tuple[str, str]] = [
    ("a photo of a green plant", "green plant"),
    ("a photo of leaves", "leaves"),
    ("a close-up photo of a single leaf", "leaf"),
    ("a photo of a medicinal herb", "herb"),
    ("a photo of a tree with leaves", "tree"),
    ("a photo of a flower on a plant", "flowering plant"),
    ("a photo of dried roots", "dried roots"),
    ("a photo of freshly harvested roots", "roots"),
    ("a photo of dried leaves", "dried leaves"),
    ("a photo of tree bark pieces", "bark"),
    ("a photo of plant seeds", "seeds"),
    ("a photo of herbal powder", "herbal powder"),
    ("a photo of berries or fruit growing on a plant", "fruit on a plant"),
    ("a photo of a crop growing in a field", "crop"),
    ("a photo of a person holding a plant", "plant"),
    ("a photo of a potted plant", "potted plant"),
    ("a photo of a bundle of harvested herbs", "harvested herbs"),
]

NON_PLANT_PROMPTS: list[tuple[str, str]] = [
    ("a photo of a person", "a person"),
    ("a selfie of a face", "a person's face"),
    ("a photo of a hand", "a hand"),
    ("a photo of a dog", "a dog"),
    ("a photo of a cat", "a cat"),
    ("a photo of an animal", "an animal"),
    ("a photo of a bird", "a bird"),
    ("a photo of an insect", "an insect"),
    ("a photo of a cow", "a cow or farm animal"),
    ("a photo of a car", "a vehicle"),
    ("a photo of a motorcycle or bicycle", "a motorcycle or bicycle"),
    ("a photo of a tractor", "a vehicle"),
    ("a photo of an airplane or boat", "a vehicle"),
    ("a photo of a building", "a building"),
    ("a photo of a room interior", "a room"),
    ("a photo of furniture", "furniture"),
    ("a photo of an electronic device", "an electronic device"),
    ("a photo of a mobile phone", "a mobile phone"),
    ("a photo of a computer", "a computer"),
    ("a screenshot of an app or website", "a screenshot"),
    ("a photo of a document with text", "a document or text"),
    ("a logo or cartoon drawing", "a drawing or logo"),
    ("a photo of a plate of cooked food", "cooked food"),
    ("a photo of a dessert", "food"),
    ("a photo of a drink", "a drink"),
    ("a photo of shoes", "shoes"),
    ("a photo of clothing", "clothing"),
    ("a photo of a tool", "a tool"),
    ("a photo of a household object", "a household object"),
    ("a photo of a toy", "a toy"),
    ("a photo of a musical instrument", "a musical instrument"),
    ("a photo of sports equipment", "sports equipment"),
    ("a photo of a bottle", "a bottle"),
    ("a photo of rocks", "rocks"),
    ("a photo of bare soil", "bare soil"),
    ("a photo of the sky", "the sky"),
    ("a photo of water", "water"),
    ("a plain wall or blank surface", "a blank surface"),
    ("a photo of jewelry or a watch", "jewellery or a watch"),
    ("a photo of money", "money"),
]

ALL_PROMPTS = PLANT_PROMPTS + NON_PLANT_PROMPTS
