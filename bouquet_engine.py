"""High-definition Python NumPy + Pillow GPU particle-text bouquet compiler.

Transforms the studio botanical painting into ~78,000 silky fine-grain 3D
particles with stratified grid LOD (silky photorealistic velvet clarity at 1x,
clean evenly-spaced crystal-sharp "Thư" calligraphy on zoom) plus ~4,200
velvety Blue Morpho butterfly particles.
"""

from __future__ import annotations

import base64
import json
import math
import struct
import zlib
from dataclasses import dataclass
from functools import lru_cache
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image, ImageEnhance


BASE_DIR = Path(__file__).resolve().parent
MASTER_IMAGE_PATH = BASE_DIR / "assets" / "bouquet_master.png"

DEFAULT_NAME = "Thư"
DEFAULT_RECIPIENT = "Gửi người thương"
DEFAULT_SUBTITLE = "Mỗi cánh hoa được dệt từ từng nét chữ Thư"
DEFAULT_SIGNATURE = "Vẽ bởi tên Thư"
DEFAULT_LETTER = (
    "Giữa bầu trời đêm tĩnh lặng, anh gói ghém hàng vạn nét chữ mang tên thương nhớ "
    "để dệt nên một bó hoa không bao giờ tàn dành riêng cho em.\n\n"
    "Hãy thử phóng to vào từng cánh hoa ly hay từng đóa hồng nhỏ — em sẽ thấy mọi "
    "đường nét dịu dàng nhất đều được viết nên từ chính cái tên ấy, cùng chú bướm xanh "
    "mang theo thật nhiều bình yên và yêu thương gửi tới em."
)

BOW_HOTSPOT = {"x": 0.0, "y": -0.37, "r": 0.14}

MOODS: dict[str, dict[str, Any]] = {
    "original": {
        "id": "original",
        "name": "Ly Hồng & Bướm Xanh (Bản gốc)",
        "hue_shift": 0.0,
        "sat_scale": 1.12,
        "val_scale": 1.05,
        "butterfly_hue": 0.0,
        "accent": "#f7a8c4",
        "butterfly_accent": "#49d5ff",
        "swatches": ["#e83a84", "#f497b6", "#d8be98", "#35c8ff"],
    },
    "velvet_ruby": {
        "id": "velvet_ruby",
        "name": "Hồng Nhung & Bướm Vàng",
        "hue_shift": -0.045,
        "sat_scale": 1.18,
        "val_scale": 1.03,
        "butterfly_hue": -0.46,
        "accent": "#f2b885",
        "butterfly_accent": "#ffd36e",
        "swatches": ["#c92045", "#e86a7a", "#f2c38f", "#ffcf66"],
    },
    "moonlight_lilac": {
        "id": "moonlight_lilac",
        "name": "Oải Hương Ánh Trăng",
        "hue_shift": -0.16,
        "sat_scale": 0.98,
        "val_scale": 1.08,
        "butterfly_hue": 0.04,
        "accent": "#d3b8ff",
        "butterfly_accent": "#76e3ff",
        "swatches": ["#9a5be0", "#cfa8f7", "#e6d9f5", "#6be0ff"],
    },
    "sakura_dream": {
        "id": "sakura_dream",
        "name": "Anh Đào Sương Mai",
        "hue_shift": 0.02,
        "sat_scale": 0.90,
        "val_scale": 1.14,
        "butterfly_hue": 0.07,
        "accent": "#ffc6d9",
        "butterfly_accent": "#8ad8ff",
        "swatches": ["#f58db2", "#ffc4d8", "#f7e5d7", "#80d2ff"],
    },
}


def _sanitize_text(value: Any, fallback: str, max_len: int) -> str:
    if not isinstance(value, str):
        return fallback
    cleaned = value.strip()
    return cleaned[:max_len] if cleaned else fallback


@dataclass
class BouquetConfig:
    name: str = DEFAULT_NAME
    recipient: str = DEFAULT_RECIPIENT
    subtitle: str = DEFAULT_SUBTITLE
    signature: str = DEFAULT_SIGNATURE
    letter: str = DEFAULT_LETTER
    mood: str = "original"

    @classmethod
    def from_dict(cls, raw: dict[str, Any] | None) -> "BouquetConfig":
        data = raw or {}
        name = _sanitize_text(data.get("name"), DEFAULT_NAME, 20)
        mood = data.get("mood") or data.get("palette") or "original"
        if mood not in MOODS:
            mood = "original"

        default_sig = f"Vẽ bởi tên {name}"
        default_sub = f"Mỗi cánh hoa được dệt từ từng nét chữ {name}"
        return cls(
            name=name,
            recipient=_sanitize_text(data.get("recipient"), DEFAULT_RECIPIENT, 60),
            subtitle=_sanitize_text(data.get("subtitle"), default_sub, 120),
            signature=_sanitize_text(data.get("signature"), default_sig, 60),
            letter=_sanitize_text(data.get("letter"), DEFAULT_LETTER, 1200),
            mood=mood,
        )

    def to_compact_dict(self) -> dict[str, Any]:
        payload: dict[str, Any] = {}
        if self.name != DEFAULT_NAME:
            payload["n"] = self.name
        if self.recipient != DEFAULT_RECIPIENT:
            payload["r"] = self.recipient
        if self.subtitle != f"Mỗi cánh hoa được dệt từ từng nét chữ {self.name}":
            payload["st"] = self.subtitle
        if self.signature != f"Vẽ bởi tên {self.name}":
            payload["sg"] = self.signature
        if self.letter != DEFAULT_LETTER:
            payload["l"] = self.letter
        if self.mood != "original":
            payload["m"] = self.mood
        return payload

    @classmethod
    def from_compact_dict(cls, compact: dict[str, Any]) -> "BouquetConfig":
        return cls.from_dict(
            {
                "name": compact.get("n"),
                "recipient": compact.get("r"),
                "subtitle": compact.get("st"),
                "signature": compact.get("sg"),
                "letter": compact.get("l"),
                "mood": compact.get("m") or compact.get("p"),
            }
        )


def encode_gift_token(config: BouquetConfig) -> str:
    compact = config.to_compact_dict()
    if not compact:
        return "thu"
    raw = json.dumps(compact, ensure_ascii=False, separators=(",", ":")).encode("utf-8")
    compressed = zlib.compress(raw, level=9)
    return base64.urlsafe_b64encode(compressed).decode("ascii").rstrip("=")


def decode_gift_token(token: str) -> BouquetConfig:
    if not token or token == "thu":
        return BouquetConfig.from_dict({})
    try:
        padded = token + "=" * ((4 - len(token) % 4) % 4)
        compressed = base64.urlsafe_b64decode(padded.encode("ascii"))
        raw = zlib.decompress(compressed)
        data = json.loads(raw.decode("utf-8"))
        if isinstance(data, dict):
            return BouquetConfig.from_compact_dict(data)
    except Exception:
        pass
    return BouquetConfig.from_dict({})


def build_client_config(config: BouquetConfig) -> dict[str, Any]:
    return {
        "name": config.name,
        "recipient": config.recipient,
        "subtitle": config.subtitle,
        "signature": config.signature,
        "letter": config.letter,
        "mood": MOODS[config.mood],
        "bow": BOW_HOTSPOT,
    }


def _pack_particles_bin(
    xs: np.ndarray,
    ys: np.ndarray,
    zs: np.ndarray,
    rgb: np.ndarray,
    sizes: np.ndarray,
    delays: np.ndarray,
    lods: np.ndarray,
) -> bytes:
    """Pack N particles into a compact 12-byte little-endian binary buffer.

    Header: 4-byte uint32 count
    Record (12 bytes):
      uint16 x ([-1.0, 1.0] -> [0, 65535])
      uint16 y ([-1.0, 1.0] -> [0, 65535])
      uint16 z ([-0.5, 0.5] -> [0, 65535])
      uint8  r, g, b
      uint8  size  ([0.5, 2.0] -> [0, 255])
      uint8  delay ([0.0, 1.0] -> [0, 255])
      uint8  lod   ([0.0, 1.0] -> [0, 255]) - low values stay visible at high macro zoom as clean non-overlapping "Thư" words!
    """
    n = int(len(xs))
    rec_dtype = np.dtype(
        [
            ("x", "<u2"),
            ("y", "<u2"),
            ("z", "<u2"),
            ("r", "u1"),
            ("g", "u1"),
            ("b", "u1"),
            ("size", "u1"),
            ("delay", "u1"),
            ("lod", "u1"),
        ]
    )
    arr = np.empty(n, dtype=rec_dtype)
    arr["x"] = np.clip((xs + 1.0) * 0.5 * 65535.0, 0, 65535).astype(np.uint16)
    arr["y"] = np.clip((ys + 1.0) * 0.5 * 65535.0, 0, 65535).astype(np.uint16)
    arr["z"] = np.clip((zs + 0.5) * 65535.0, 0, 65535).astype(np.uint16)
    arr["r"] = np.clip(rgb[:, 0], 0, 255).astype(np.uint8)
    arr["g"] = np.clip(rgb[:, 1], 0, 255).astype(np.uint8)
    arr["b"] = np.clip(rgb[:, 2], 0, 255).astype(np.uint8)
    arr["size"] = np.clip((sizes - 0.5) / 1.5 * 255.0, 0, 255).astype(np.uint8)
    arr["delay"] = np.clip(delays * 255.0, 0, 255).astype(np.uint8)
    arr["lod"] = np.clip(lods * 255.0, 0, 255).astype(np.uint8)
    return struct.pack("<I", n) + arr.tobytes()


@lru_cache(maxsize=1)
def compile_bouquet_particles_bin() -> tuple[bytes, int]:
    """Compile master botanical bouquet into ~72,000 silky HD fine-grain particles.

    Uses stratified grid LOD:
      - At 1x full view: all ~72k ultra-fine silky crystalline particles form a
        velvety, lush, photo-crisp bouquet with glowing pearlescent petal edges.
      - At macro zoom ("Soi chữ"): particles with lod <= 0.16 (every 3rd x 2nd
        grid cell, cleanly spaced!) gracefully stay visible and morph into
        razor-sharp, non-overlapping calligraphic "Thư" words!
    """
    rng = np.random.default_rng(27)
    size = 864
    img = Image.open(MASTER_IMAGE_PATH).convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    # Gently enrich color brilliance & velvety contrast to shine on pure jet-black
    img = ImageEnhance.Color(img).enhance(1.18)
    img = ImageEnhance.Contrast(img).enhance(1.08)
    img = ImageEnhance.Brightness(img).enhance(1.04)
    rgb_full = np.asarray(img, dtype=np.float32)

    lum = 0.299 * rgb_full[:, :, 0] + 0.587 * rgb_full[:, :, 1] + 0.114 * rgb_full[:, :, 2]
    max_ch = rgb_full.max(axis=2)

    gx = np.abs(np.diff(lum, axis=1, prepend=lum[:, :1]))
    gy = np.abs(np.diff(lum, axis=0, prepend=lum[:1, :]))
    edge = np.hypot(gx, gy)

    fg = max_ch > 10.0

    ys_idx, xs_idx = np.nonzero(fg)
    y_min, y_max = int(ys_idx.min()), int(ys_idx.max())
    x_min, x_max = int(xs_idx.min()), int(xs_idx.max())
    cx_img = (x_min + x_max) * 0.5
    cy_img = (y_min + y_max) * 0.5
    span = max(x_max - x_min, y_max - y_min) * 0.535

    # Pass 1: Ultra-fine silky lattice (~62,000 smooth velvety micro-particles!)
    step_x = 1.92
    step_y = 1.72
    grid_y = np.arange(y_min, y_max, step_y)
    grid_x = np.arange(x_min, x_max, step_x)
    ny_g = len(grid_y)
    nx_g = len(grid_x)
    gx_mesh, gy_mesh = np.meshgrid(grid_x, grid_y)
    col_idx, row_idx = np.meshgrid(np.arange(nx_g), np.arange(ny_g))

    # Very subtle brick stagger & tiny micro-jitter (keeps smooth silk shading with ZERO static holes!)
    row_shift = (row_idx % 2) * (step_x * 0.5)
    px1 = gx_mesh + row_shift + rng.normal(0.0, 0.20, gx_mesh.shape)
    py1 = gy_mesh + rng.normal(0.0, 0.18, gy_mesh.shape)

    ix1 = np.clip(np.round(px1).astype(np.int32), 0, size - 1)
    iy1 = np.clip(np.round(py1).astype(np.int32), 0, size - 1)
    keep1 = fg[iy1, ix1]

    px1 = px1[keep1]
    py1 = py1[keep1]
    r_i = row_idx[keep1]
    c_i = col_idx[keep1]
    c1 = rgb_full[iy1[keep1], ix1[keep1]]
    e1 = edge[iy1[keep1], ix1[keep1]]
    l1 = lum[iy1[keep1], ix1[keep1]]

    # Stratified spatial LOD so zooming in smoothly reveals a crisp, evenly-spaced mosaic of "Thư" words!
    # Every 4th col x 2nd row => tier 0 (always stays sharp in macro zoom!)
    # Every 2nd col x 2nd row => tier 1 (mid zoom)
    # Remaining silky filler => tier 2 (fills smooth velvety petals at 1x, gently clears out on macro zoom)
    is_hero_word = ((c_i % 4) == 0) & ((r_i % 2) == 0)
    is_mid_word = ((c_i % 2) == 0) & ((r_i % 2) == 0) & (~is_hero_word)
    lod1 = np.where(
        is_hero_word,
        rng.uniform(0.01, 0.14, len(px1)),
        np.where(
            is_mid_word,
            rng.uniform(0.24, 0.44, len(px1)),
            rng.uniform(0.54, 0.99, len(px1)),
        ),
    )

    s1 = 0.88 + 0.24 * np.clip(l1 / 255.0, 0.0, 1.0) + 0.12 * np.clip(e1 / 48.0, 0.0, 1.0)

    # Pass 2: Crystalline luminous petal-rim & stamen sparkle accents (~10,000 crisp rim highlights)
    edge_score = np.where(fg, np.power(edge, 1.25) + np.maximum(0.0, lum - 175.0) * 0.42, 0.0)
    flat_w = edge_score.ravel()
    probs = flat_w / float(flat_w.sum())
    n_accent = 10000
    chosen = rng.choice(flat_w.size, size=n_accent, replace=True, p=probs)
    iy2 = chosen // size
    ix2 = chosen % size
    px2 = ix2.astype(np.float32) + rng.normal(0.0, 0.35, n_accent)
    py2 = iy2.astype(np.float32) + rng.normal(0.0, 0.35, n_accent)
    ix2c = np.clip(np.round(px2).astype(np.int32), 0, size - 1)
    iy2c = np.clip(np.round(py2).astype(np.int32), 0, size - 1)
    c2 = np.clip(rgb_full[iy2c, ix2c] * 1.15 + 16.0, 0.0, 255.0)
    s2 = 0.68 + rng.uniform(0.0, 0.26, n_accent)
    lod2 = rng.uniform(0.45, 0.98, n_accent)

    px = np.concatenate([px1, px2])
    py = np.concatenate([py1, py2])
    rgb = np.concatenate([c1, c2], axis=0)
    sizes = np.concatenate([s1, s2])
    lods = np.concatenate([lod1, lod2])

    nx = (px - cx_img) / span
    ny = -(py - cy_img) / span

    # Smooth 3D volumetric dome & conical wrap depth
    l_all = (0.299 * rgb[:, 0] + 0.587 * rgb[:, 1] + 0.114 * rgb[:, 2]) / 255.0
    is_dome = ny > -0.14
    dome_r2 = np.clip((nx / 0.74) ** 2 + ((ny - 0.24) / 0.58) ** 2, 0.0, 1.0)
    z_dome = 0.24 * np.sqrt(1.0 - dome_r2) + 0.07 * l_all
    cone_half_w = np.clip(0.24 + (ny + 0.85) * 0.52, 0.16, 0.68)
    cone_u = np.clip((nx / cone_half_w) ** 2, 0.0, 1.0)
    z_cone = 0.16 * np.sqrt(1.0 - cone_u) + 0.04 * l_all
    bow_bump = 0.10 * np.exp(-((nx / 0.24) ** 2 + ((ny + 0.37) / 0.12) ** 2))
    nz = np.where(is_dome, z_dome, z_cone) + bow_bump + rng.normal(0.0, 0.008, len(nx))
    nz = np.clip(nz, -0.45, 0.45)

    # Bottom-to-top swirling build timeline (cone + white bow first -> lush floral crown blooms!)
    y_norm = np.clip((ny - ny.min()) / max(1e-5, (ny.max() - ny.min())), 0.0, 1.0)
    radial = np.hypot(nx, ny - 0.18)
    delay = 0.03 + 0.74 * (y_norm ** 0.88) + 0.08 * np.clip(radial, 0.0, 1.0) + rng.uniform(-0.035, 0.045, len(nx))
    delay = np.clip(delay, 0.01, 0.96)

    # Depth-sort back-to-front for lush petal overlap
    order = np.argsort(nz)
    blob = _pack_particles_bin(
        nx[order],
        ny[order],
        nz[order],
        rgb[order],
        sizes[order],
        delay[order],
        lods[order],
    )
    return blob, int(len(nx))


@lru_cache(maxsize=1)
def compile_butterfly_particles_bin() -> tuple[bytes, int]:
    """Generate ~4,200 velvety Blue Morpho butterfly particles in Python.

    Anatomically graceful overlapping broad upper forewings + plush rounded
    lower hindwings (zero X-gap!), deep cobalt-sapphire borders with glowing
    electric-cyan wing interiors and delicate pearlescent edge flecks.
    """
    rng = np.random.default_rng(88)

    def sample_morpho_half(n_upper: int, n_lower: int) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
        # Broad graceful upper forewing sweeping outward & softly upward (overlapping waist cleanly!)
        ux_l, uy_l, ud_l = [], [], []
        while sum(len(a) for a in ux_l) < n_upper:
            batch = n_upper * 4
            u = rng.uniform(0.02, 0.96, batch)
            v = rng.uniform(-0.14, 0.78, batch)
            # Sweeping asymmetric teardrop/fan forewing anchored at body (0.04, 0.08)
            cx, cy = 0.46, 0.25
            dx = u - cx
            dy = v - cy
            # Gentle sleek tilt so wing spreads wide horizontally like a real Morpho
            ang = -0.18
            rx = dx * math.cos(ang) - dy * math.sin(ang)
            ry = dx * math.sin(ang) + dy * math.cos(ang)
            # Broader outer margin, gently tapered near body attachment
            rad_x = 0.46
            rad_y = 0.26 + 0.15 * np.clip(u, 0.0, 1.0)
            theta = np.arctan2(ry / rad_y, rx / rad_x)
            scallop = 1.0 + 0.035 * np.sin(theta * 8.0)
            dist = np.hypot(rx / rad_x, ry / rad_y) / scallop
            keep = (dist <= 1.0) & (u >= 0.025) & (v >= -0.10 - 0.12 * u)
            ux_l.append(u[keep])
            uy_l.append(v[keep])
            ud_l.append(dist[keep])

        # Plush rounded lower hindwing tucked seamlessly beneath forewing (ZERO waist gap!)
        lx_l, ly_l, ld_l = [], [], []
        while sum(len(a) for a in lx_l) < n_lower:
            batch = n_lower * 4
            u = rng.uniform(0.02, 0.72, batch)
            v = rng.uniform(-0.66, 0.12, batch)
            cx, cy = 0.34, -0.22
            dx = u - cx
            dy = v - cy
            ang = 0.24
            rx = dx * math.cos(ang) - dy * math.sin(ang)
            ry = dx * math.sin(ang) + dy * math.cos(ang)
            rad_x = 0.35
            rad_y = 0.31
            theta = np.arctan2(ry / rad_y, rx / rad_x)
            scallop = 1.0 + 0.045 * np.sin(theta * 7.0)
            dist = np.hypot(rx / rad_x, ry / rad_y) / scallop
            keep = (dist <= 1.0) & (u >= 0.025)
            lx_l.append(u[keep])
            ly_l.append(v[keep])
            ld_l.append(dist[keep])

        return (
            np.concatenate([np.concatenate(ux_l)[:n_upper], np.concatenate(lx_l)[:n_lower]]),
            np.concatenate([np.concatenate(uy_l)[:n_upper], np.concatenate(ly_l)[:n_lower]]),
            np.concatenate([np.concatenate(ud_l)[:n_upper], np.concatenate(ld_l)[:n_lower]]),
        )

    rx, ry, rd = sample_morpho_half(1250, 750)
    all_x = np.concatenate([rx, -rx])
    all_y = np.concatenate([ry, ry])
    all_d = np.concatenate([rd, rd])

    # Velvety slim body + graceful curved antennae
    body_n = 140
    by = np.linspace(-0.36, 0.34, body_n)
    bx = rng.normal(0.0, 0.022, body_n)
    bd = np.full(body_n, 0.08)

    ant_t = np.linspace(0.0, 1.0, 38)
    ax_r = 0.02 + 0.15 * (ant_t ** 1.35)
    ay_r = 0.32 + 0.24 * ant_t
    ax = np.concatenate([ax_r, -ax_r])
    ay = np.concatenate([ay_r, ay_r])
    ad = np.full(len(ax), 0.25)

    xs = np.concatenate([all_x, bx, ax])
    ys = np.concatenate([all_y, by, ay])
    ds = np.concatenate([all_d, bd, ad])

    # z encodes wing-hinge flex distance (0 at body spine -> 0.45 at outer wing tips)
    zs = np.clip(np.abs(xs) * 0.50, 0.0, 0.45)

    # Rich iridescent Blue Morpho palette matching TikTok butterfly:
    # luminous cyan inner -> vivid azure blue mid -> deep cobalt-sapphire edge with subtle pearl flecks
    ang_v = np.arctan2(ys, np.abs(xs) + 1e-4)
    vein = np.power(np.abs(np.sin(ang_v * 8.0)), 6.0)
    rim = np.clip((ds - 0.74) / 0.26, 0.0, 1.0)
    inner = 1.0 - np.clip(ds, 0.0, 1.0)
    pearl_fleck = (ds > 0.84) & (ds < 0.94) & (np.sin(ang_v * 14.0) > 0.82)

    r_col = 16.0 + 58.0 * inner + 75.0 * vein * (1.0 - rim * 0.6)
    g_col = 115.0 + 112.0 * inner + 48.0 * vein - 65.0 * rim
    b_col = 220.0 + 35.0 * (1.0 - rim * 0.35) + 18.0 * vein

    r_col = np.where(pearl_fleck, 185.0, r_col)
    g_col = np.where(pearl_fleck, 240.0, g_col)
    b_col = np.where(pearl_fleck, 255.0, b_col)

    is_body = np.abs(xs) < 0.04
    r_col = np.where(is_body, 22.0, r_col)
    g_col = np.where(is_body, 96.0, g_col)
    b_col = np.where(is_body, 196.0, b_col)

    rgb = np.clip(np.stack([r_col, g_col, b_col], axis=1), 0.0, 255.0)
    sizes = 0.72 + 0.30 * vein + rng.uniform(0.0, 0.22, len(xs))
    delays = np.zeros(len(xs), dtype=np.float32)
    lods = rng.uniform(0.0, 1.0, len(xs))

    blob = _pack_particles_bin(xs, ys, zs, rgb, sizes, delays, lods)
    return blob, int(len(xs))
