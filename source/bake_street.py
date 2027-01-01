"""Regenerate the embedded street atlas with python3 bake_street.py.
ambientCG CC0 1.0, see ../resources/cc0-textures/LICENSES.md.
"""
from pathlib import Path
import numpy as np
from PIL import Image

root = Path(__file__).resolve().parent
sources = root.parent / "resources" / "cc0-textures"
# Row order matches STREET_LAYERS in surfaceMaps.js. Contrast compensates
# for downsampling, especially the fine-grained aggregate and plaster.
rows = [
    ("Asphalt033", 5.8, 4.0, 4.2),
    ("Concrete034", 3.5, 2.1, 1.0),
    ("Plaster001", 4.3, 2.4, 1.0),
    ("Wood051", 2.8, 2.3, 1.1),
    ("MetalPlates013", 1.45, 1.7, 1.0),
]
size = 256
atlas = Image.new("RGB", (size * 3, size * len(rows)))
for row, (name, contrast, gain, height_gain) in enumerate(rows):
    def read(kind):
        file = sources / name / f"{name}_1K-JPG_{kind}.jpg"
        with Image.open(file) as img:
            assert min(img.size) >= size
            # DataArrayTexture has v increasing from the first row, NormalGL is +Y.
            return np.asarray(img.convert("RGB").resize((size, size), Image.Resampling.LANCZOS),
                              dtype=np.float32)[::-1]

    color = read("Color")
    # Preserve the authored paint. A multiplier of one is 0.5 in linear RGB.
    color = 187.5 + contrast * (color - color.mean((0, 1)))
    n = read("NormalGL")
    xy = (n[:, :, :2] - n[:, :, :2].mean((0, 1))) * gain
    xy /= np.maximum(1, np.linalg.norm(xy, axis=2, keepdims=True) / 85)
    rough = read("Roughness")[:, :, 0]
    packed = np.dstack((127.5 + xy, rough.mean() + 1.4 * (rough - rough.mean())))
    height = read("Displacement")
    height = 128 + (height - height.mean()) * height_gain
    for col, pixels in enumerate([color, packed, height]):
        tile = Image.fromarray(np.clip(pixels.round(), 0, 255).astype(np.uint8))
        atlas.paste(tile, (size * col, size * row))

# Do not subsample chroma across the packed normal and roughness channels.
out = root / "streetScans.jpg"
atlas.save(out, quality=82, subsampling=0, optimize=True)
print(out.name, out.stat().st_size, "bytes")
