"""Build Dancy photo body-part sprites from generated full-body cutouts."""

from __future__ import annotations

import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFilter


ROOT = Path(__file__).resolve().parents[1] / "src" / "renderer" / "assets" / "photo"
RESAMPLE = 0.8


CHARACTERS = {
    "hana": {
        "nativeScale": 15.0,
        "origin": (505, 120, 48, 4),
        "parts": {
            "head": {
                "crop": (390, 100, 625, 490),
                "anchor": (505, 340),
                "polygon": [(448, 110), (560, 110), (590, 180), (610, 285), (605, 385),
                            (590, 470), (545, 480), (510, 405), (475, 460), (425, 460),
                            (405, 360), (415, 230)],
                "cleanup": "hana-head",
            },
            "torso": {
                "crop": (325, 320, 685, 980),
                "anchor": (505, 560),
                "polygon": [(377, 340), (640, 340), (625, 420), (610, 520), (600, 555),
                            (665, 940), (625, 970), (370, 970), (335, 940), (408, 555),
                            (395, 520), (380, 420)],
                "cleanup": "hana-torso",
            },
            "armL": {
                "crop": (315, 320, 425, 850),
                "anchor": (390, 350),
                "polygon": [(375, 330), (415, 340), (405, 430), (400, 540), (385, 700),
                            (382, 760), (376, 835), (340, 840), (326, 790), (337, 650),
                            (350, 500)],
            },
            "armR": {
                "crop": (590, 320, 690, 850),
                "anchor": (620, 350),
                "polygon": [(590, 335), (635, 340), (653, 450), (665, 600), (678, 680),
                            (672, 750), (668, 825), (625, 842), (610, 760), (605, 650),
                            (600, 540)],
            },
            "legL": {
                "crop": (350, 630, 510, 1420),
                "anchor": (455, 650),
                "polygon": [(370, 925), (505, 925), (475, 995), (475, 1275), (465, 1340),
                            (460, 1408), (395, 1408), (395, 1360), (420, 1300), (397, 1000)],
            },
            "legR": {
                "crop": (500, 630, 630, 1420),
                "anchor": (555, 650),
                "polygon": [(500, 925), (625, 925), (610, 1000), (620, 1300), (620, 1408),
                            (565, 1408), (560, 1340), (550, 1275), (548, 995)],
            },
        },
    },
    "jina": {
        "nativeScale": 15.8,
        "origin": (507, 70, 48, 4),
        "parts": {
            "head": {
                "crop": (410, 50, 600, 330),
                "anchor": (505, 300),
                "polygon": [(450, 65), (555, 65), (575, 120), (580, 225), (550, 295),
                            (540, 320), (470, 320), (460, 295), (425, 290), (420, 190)],
            },
            "torso": {
                "crop": (335, 275, 675, 710),
                "anchor": (505, 660),
                "polygon": [(405, 285), (610, 285), (665, 340), (625, 470), (615, 675),
                            (590, 700), (420, 700), (390, 680), (395, 500), (345, 340)],
            },
            "armL": {
                "crop": (290, 300, 410, 870),
                "anchor": (380, 330),
                "polygon": [(360, 310), (405, 335), (395, 470), (385, 620), (370, 750),
                            (360, 820), (345, 855), (315, 845), (300, 800), (315, 680),
                            (325, 520), (335, 380)],
            },
            "armR": {
                "crop": (605, 300, 720, 870),
                "anchor": (635, 330),
                "polygon": [(610, 320), (655, 310), (675, 380), (685, 520), (700, 680),
                            (710, 800), (690, 850), (660, 860), (645, 820), (635, 730),
                            (625, 600), (615, 470)],
            },
            "legL": {
                "crop": (315, 650, 510, 1440),
                "anchor": (455, 680),
                "polygon": [(360, 665), (505, 665), (500, 820), (490, 1000), (470, 1250),
                            (450, 1360), (410, 1435), (320, 1435), (360, 1360), (368, 1150),
                            (360, 900)],
            },
            "legR": {
                "crop": (500, 650, 700, 1440),
                "anchor": (555, 680),
                "polygon": [(500, 665), (645, 665), (650, 900), (660, 1150), (665, 1325),
                            (690, 1415), (650, 1435), (600, 1435), (580, 1360), (560, 1250),
                            (540, 1000), (520, 820)],
            },
        },
    },
}


def grid_point(config: dict, point: tuple[int, int]) -> tuple[float, float]:
    source_x, source_y, grid_x, grid_y = config["origin"]
    scale = config["nativeScale"]
    return grid_x + (point[0] - source_x) / scale, grid_y + (point[1] - source_y) / scale


def clean_mask(source: Image.Image, mask: Image.Image, cleanup: str | None) -> None:
    if cleanup is None:
        return
    rgb = source.convert("RGB")
    pixels = rgb.load()
    matte = mask.load()
    if cleanup == "hana-head":
        for y in range(325, 490):
            for x in range(390, 625):
                r, g, b = pixels[x, y]
                if min(r, g, b) > 165 and max(r, g, b) - min(r, g, b) < 50:
                    matte[x, y] = 0
    elif cleanup == "hana-torso":
        for y in range(320, 545):
            for x in range(325, 685):
                r, g, b = pixels[x, y]
                if 0.2126 * r + 0.7152 * g + 0.0722 * b < 105:
                    matte[x, y] = 0


def build_character(name: str, config: dict) -> None:
    directory = ROOT / name
    source = Image.open(directory / "source-alpha.png").convert("RGBA")
    source_alpha = source.getchannel("A")
    metadata = {
        "scale": round(config["nativeScale"] * RESAMPLE, 3),
        "sourceRoute": "one generated full-body chroma-key image, locally separated into parts",
    }

    for part_name, part in config["parts"].items():
        mask = Image.new("L", source.size, 0)
        ImageDraw.Draw(mask).polygon(part["polygon"], fill=255)
        clean_mask(source, mask, part.get("cleanup"))
        mask = mask.filter(ImageFilter.GaussianBlur(0.7))
        alpha = ImageChops.multiply(source_alpha, mask)
        isolated = source.copy()
        isolated.putalpha(alpha)

        left, top, right, bottom = part["crop"]
        output = isolated.crop(part["crop"])
        output = output.resize(
            (round(output.width * RESAMPLE), round(output.height * RESAMPLE)),
            Image.Resampling.LANCZOS,
        )
        output.save(directory / f"{part_name}.png", optimize=True)

        anchor_x, anchor_y = part["anchor"]
        gx, gy = grid_point(config, part["anchor"])
        entry = {
            "file": f"{part_name}.png",
            "anchorX": round((anchor_x - left) * RESAMPLE, 2),
            "anchorY": round((anchor_y - top) * RESAMPLE, 2),
            "gridX": round(gx, 3),
            "gridY": round(gy, 3),
            "pivotGridY": round(gy, 3),
        }
        if part_name.startswith("arm"):
            entry["shoulderGridX"] = entry["gridX"]
            entry["shoulderGridY"] = entry["gridY"]
        elif part_name.startswith("leg"):
            entry["hipGridX"] = entry["gridX"]
            entry["hipGridY"] = entry["gridY"]
            entry["lengthGrid"] = round(90 - gy, 3)
        metadata[part_name] = entry

    (directory / "meta.json").write_text(json.dumps(metadata, indent=2) + "\n", encoding="utf-8")


if __name__ == "__main__":
    for character_name, character_config in CHARACTERS.items():
        build_character(character_name, character_config)
