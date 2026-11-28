"""First Xero Agent experiment: learn stretcher contact from rendered masks.

Run the self-contained experiment: py Xero_Contact_Prototype.py demo
Only the Python standard library is required. No model is downloaded.

To use project data, render a short segment during which the patient should
already be resting on the stretcher. Export one ASCII PGM (P2) mask per frame.
Use pixel values 0 for background, 1 for the supporting body region (torso
and hips), 2 for the top supporting surface, and 3 where they overlap.
Export these regions before occlusion using the same camera transform. Use a
side-view composition and a consistent mask resolution.

Training manifest example:
{
  "train": [{"folder":"aligned_01","label":"contact"}, ...],
  "test": [{"folder":"floating_new_scene","label":"floating"}, ...]
}
Use all three labels: contact, floating, intersecting. Clip folders contain
zero-padded .pgm filenames. Split by original scene, not by frame.

  py Xero_Contact_Prototype.py train dataset.json weights.json
  py Xero_Contact_Prototype.py inspect weights.json clip_folder
"""
import argparse
from collections import Counter
import json
import math
from pathlib import Path
import random
from statistics import median


LABELS = ("contact", "floating", "intersecting")


def read_mask(path):
    tokens = []
    for line in path.read_text(encoding="ascii").splitlines():
        tokens.extend(line.partition("#")[0].split())
    if len(tokens) < 5 or tokens[0] != "P2":
        raise ValueError(f"{path}: expected an ASCII PGM (P2) file")
    width, height, maximum = map(int, tokens[1:4])
    pixels = list(map(int, tokens[4:]))
    if width < 1 or height < 1 or maximum != 3 or len(pixels) != width * height:
        raise ValueError(f"{path}: invalid dimensions or maximum pixel value")
    if any(pixel < 0 or pixel > 3 for pixel in pixels):
        raise ValueError(f"{path}: mask pixels must be in 0–3")
    return width, height, pixels


def frame_gap(mask):
    width, height, pixels = mask
    body_bottom = [-1] * width
    surface_top = [height] * width
    for index, pixel in enumerate(pixels):
        if not pixel:
            continue
        y, x = divmod(index, width)
        if pixel & 1:
            body_bottom[x] = y
        if pixel & 2:
            surface_top[x] = min(surface_top[x], y)
    gaps = [
        top - bottom - 1
        for top, bottom in zip(surface_top, body_bottom)
        if bottom >= 0 and top < height
    ]
    if len(gaps) < 4:
        raise ValueError("Body and support need at least four shared columns")
    return median(gaps)


def sequence_gap(folder):
    frames = sorted(folder.glob("*.pgm"))
    if len(frames) < 2:
        raise ValueError(f"{folder}: provide at least two mask frames")
    masks = [read_mask(path) for path in frames]
    if len({mask[:2] for mask in masks}) != 1:
        raise ValueError(f"{folder}: all masks must have the same dimensions")
    return median(frame_gap(mask) for mask in masks)


def feature(gap):
    return (gap / 4.0, 1.0)


def probabilities(weights, gap):
    values = feature(gap)
    scores = [sum(w * x for w, x in zip(row, values)) for row in weights]
    largest = max(scores)
    numerator = [math.exp(score - largest) for score in scores]
    denominator = sum(numerator)
    return [value / denominator for value in numerator]


def train_weights(samples, seed=220):
    rng = random.Random(seed)
    batch = list(samples)
    weights = [[rng.uniform(-0.1, 0.1) for _ in range(2)] for _ in LABELS]
    for _ in range(65):
        rng.shuffle(batch)
        for gap, label in batch:
            values = feature(gap)
            for index, probability in enumerate(probabilities(weights, gap)):
                error = probability - (LABELS[index] == label)
                for column, value in enumerate(values):
                    weights[index][column] -= 0.045 * error * value
    return weights


def prediction(weights, gap):
    scores = probabilities(weights, gap)
    return LABELS[max(range(len(LABELS)), key=scores.__getitem__)]


def report(weights, samples):
    counts = Counter(label for _, label in samples)
    correct = Counter(
        label for gap, label in samples if prediction(weights, gap) == label
    )
    return {label: f"{correct[label]}/{counts[label]}" for label in LABELS}


def synthetic_mask(x, y, gap, body_width, body_height, width=40, height=32):
    pixels = [0] * (width * height)
    body_bottom = y - gap - 1
    for row in range(y, y + 2):
        for column in range(x, x + 23):
            pixels[row * width + column] |= 2
    for row in range(body_bottom - body_height + 1, body_bottom + 1):
        for column in range(x + 3, x + 3 + body_width):
            pixels[row * width + column] |= 1
    return width, height, pixels


def synthetic_clips(seed, per_label, body_widths, body_heights):
    rng = random.Random(seed)
    samples = []
    for label in LABELS:
        for _ in range(per_label):
            depth = rng.randint(2, 6)
            gap = {"contact": 0, "floating": depth, "intersecting": -depth}[label]
            width = rng.choice(body_widths)
            height = rng.choice(body_heights)
            samples.append((median(
                frame_gap(synthetic_mask(x, rng.randint(15, 23), gap, width, height))
                for x in rng.sample(range(2, 13), 5)
            ), label))
    return samples


def load_split(manifest_path):
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    folder_sets = {}
    splits = {}
    for split in ("train", "test"):
        folders = set()
        samples = []
        for item in manifest[split]:
            label = item["label"]
            if label not in LABELS:
                raise ValueError(f"Unknown label: {label}")
            folder = (manifest_path.parent / item["folder"]).resolve()
            if folder in folders:
                raise ValueError(f"{split}: duplicate clip folder {folder}")
            folders.add(folder)
            samples.append((sequence_gap(folder), label))
        if {label for _, label in samples} != set(LABELS):
            raise ValueError(f"{split}: include all three labels")
        folder_sets[split] = folders
        splits[split] = samples
    if folder_sets["train"] & folder_sets["test"]:
        raise ValueError("Train and test cannot share clip folders")
    return splits["train"], splits["test"]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("demo", help="Train and test on synthetic sequences")
    train = commands.add_parser("train", help="Train on a local mask manifest")
    train.add_argument("manifest", type=Path)
    train.add_argument("weights", type=Path)
    inspect = commands.add_parser("inspect", help="Classify a sequence of masks")
    inspect.add_argument("weights", type=Path)
    inspect.add_argument("clip", type=Path)
    args = parser.parse_args()
    if args.command == "demo":
        training = synthetic_clips(17, 60, (7, 8, 9), (4, 5))
        evaluation = synthetic_clips(84, 20, (10, 11), (6, 7))
        weights = train_weights(training)
        print("Synthetic holdout only:", report(weights, evaluation))
    elif args.command == "train":
        training, evaluation = load_split(args.manifest)
        weights = train_weights(training)
        args.weights.write_text(json.dumps(weights, indent=2) + "\n", encoding="utf-8")
        print("User-provided holdout:", report(weights, evaluation))
    else:
        weights = json.loads(args.weights.read_text(encoding="utf-8"))
        gap = sequence_gap(args.clip)
        label = prediction(weights, gap)
        print(json.dumps({
            "label": label,
            "median_gap_in_mask_pixels": gap,
            "suggested_body_y_offset_in_mask_pixels": 0 if label == "contact" else gap,
        }, indent=2))


if __name__ == "__main__":
    try:
        main()
    except (OSError, ValueError, KeyError) as error:
        raise SystemExit(f"Error: {error}") from error
