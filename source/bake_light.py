"""Bake local CC0 Poly Haven 'modern_evening_street_1k.hdr' into compact 256x128 RGBE evening.js."""

import base64
from pathlib import Path
import gzip
import numpy as np

SRC = Path("../resources/modern_evening_street_1k.hdr")
OUT = Path("evening.js")
W, H = 256, 128
TARGET_MEAN_LUM = 0.23
SHOULDER_KNEE = 3.0
SHOULDER_CAP = 25.5


def luminance(rgb: np.ndarray) -> np.ndarray:
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


def soft_shoulder(rgb: np.ndarray, knee: float, cap: float) -> np.ndarray:
    """C1-continuous highlight rolloff preserving chromaticity and keeping midtones linear."""
    peak = np.max(rgb, axis=-1, keepdims=True)
    span = cap - knee
    excess = np.maximum(peak - knee, 0.0)
    mapped = np.where(peak > knee, knee + span * (excess / (excess + span)), peak)
    scale = np.where(peak > 1e-8, mapped / np.maximum(peak, 1e-8), 1.0)
    return rgb * scale


def encode_rgbe(rgb: np.ndarray) -> bytes:
    """Encode linear non-negative float32 RGB (H, W, 3) to packed Radiance RGBE bytes."""
    rgb = np.maximum(rgb.astype(np.float32), 0.0)
    peak = np.max(rgb, axis=-1)
    rgbe = np.zeros((*rgb.shape[:2], 4), dtype=np.uint8)
    nz = peak >= 1e-32
    if np.any(nz):
        m, e = np.frexp(peak[nz])
        scale = (m * 256.0) / peak[nz]
        scaled = rgb[nz] * scale[:, None]
        rgbe[nz, :3] = np.clip(np.floor(scaled + 0.5), 0.0, 255.0).astype(np.uint8)
        rgbe[nz, 3] = np.clip(e + 128, 1, 255).astype(np.uint8)
    return rgbe.tobytes()


def pack_rgbe(raw: bytes) -> str:
    # Store the difference from the previous pixel, separately per channel.
    delta = bytes((a - b) % 256 for a, b in zip(raw, bytes(4) + raw))
    return base64.b64encode(gzip.compress(delta, compresslevel=9, mtime=0)).decode("ascii")


def main() -> None:
    import cv2
    hdr_bgr = cv2.imread(str(SRC), cv2.IMREAD_ANYDEPTH | cv2.IMREAD_COLOR)
    if hdr_bgr is None:
        raise FileNotFoundError(f"Could not read {SRC}")

    # OpenCV loads linear HDR in BGR order; reverse to RGB and sanitize.
    rgb = hdr_bgr[..., ::-1].astype(np.float32)
    rgb = np.nan_to_num(rgb, nan=0.0, posinf=7264.0, neginf=0.0)
    rgb = np.maximum(rgb, 0.0)

    # Energy-preserving area downsample 1024x512 -> 256x128.
    rgb = cv2.resize(rgb, (W, H), interpolation=cv2.INTER_AREA)
    rgb = np.maximum(rgb, 0.0)

    # Coordinate grid (row 0 = top/zenith, row H-1 = bottom/nadir before flip).
    u = (np.arange(W, dtype=np.float32) + 0.5) / W
    v = (np.arange(H, dtype=np.float32) + 0.5) / H
    uu, vv = np.meshgrid(u, v)

    # Compress blue skylight while keeping cool fill and retaining warm windows/streetlights.
    r, g, b = rgb[..., 0], rgb[..., 1], rgb[..., 2]
    warmth = np.clip((r - b) / (r + b + 1e-4), -1.0, 1.0)
    cool_mask = np.clip(-warmth, 0.0, 1.0)
    warm_mask = np.clip(warmth, 0.0, 1.0)
    sky_zone = np.clip((0.56 - vv) / 0.36, 0.0, 1.0)
    sky_cool = cool_mask * (0.30 + 0.70 * sky_zone)

    rgb = rgb.copy()
    rgb[..., 0] *= 1.0 - 0.30 * sky_cool
    rgb[..., 1] *= 1.0 - 0.42 * sky_cool
    rgb[..., 2] *= 1.0 - 0.56 * sky_cool

    # Gently reinforce warm windows and streetlights so they read strongly in HDR.
    lum_pre = luminance(rgb)
    warm_boost = 1.0 + 0.25 * warm_mask * np.clip(lum_pre / 0.35, 0.0, 1.0)
    rgb *= warm_boost[..., None]

    # Add a few soft local golden-amber rim highlights for black leather & warm speculars,
    # while leaving the cool twilight sky fill intact.
    golden_rims = [
        (0.12, 0.36, 0.026, 0.028, 5.5),
        (0.36, 0.38, 0.024, 0.026, 4.8),
        (0.62, 0.35, 0.026, 0.028, 5.8),
        (0.86, 0.39, 0.024, 0.026, 4.6),
    ]
    tint = np.array([1.0, 0.62, 0.24], dtype=np.float32)
    for u0, v0, su, sv, strength in golden_rims:
        du = np.abs(uu - u0)
        du = np.minimum(du, 1.0 - du)
        dv = vv - v0
        blob = np.exp(-0.5 * ((du / su) ** 2 + (dv / sv) ** 2))
        rgb += (strength * blob)[..., None] * tint

    # Solve global exposure gain so soft-shouldered output hits mean linear luminance ~0.23
    # and max radiance near 25.
    lo, hi = 0.02, 5.0
    for _ in range(28):
        mid = 0.5 * (lo + hi)
        cand = soft_shoulder(rgb * mid, SHOULDER_KNEE, SHOULDER_CAP)
        if float(np.mean(luminance(cand))) < TARGET_MEAN_LUM:
            lo = mid
        else:
            hi = mid
    out = soft_shoulder(rgb * (0.5 * (lo + hi)), SHOULDER_KNEE, SHOULDER_CAP)

    # Three.js DataTexture uses flipY = false (row 0 = bottom), whereas OpenCV has row 0 = top.
    out_flipped = out[::-1, :, :].copy()
    raw_bytes = encode_rgbe(out_flipped)
    b64 = pack_rgbe(raw_bytes)

    comment = "// CC0 Poly Haven 'Modern Evening Street' (256x128 RGBE, delta + gzip, rows flipped for Three.js DataTexture)"
    OUT.write_text(f'{comment}\nexport default "{b64}"\n', encoding="utf-8")

    out_lum = luminance(out)
    print(
        f"Wrote {OUT} ({W}x{H} RGBE, {len(raw_bytes)} bytes raw, {len(b64)} chars b64) | "
        f"mean lum={float(np.mean(out_lum)):.4f}, max={float(np.max(out)):.2f}, "
        f"mean RGB=({float(np.mean(out[..., 0])):.3f}, {float(np.mean(out[..., 1])):.3f}, {float(np.mean(out[..., 2])):.3f})"
    )


if __name__ == "__main__":
    main()
