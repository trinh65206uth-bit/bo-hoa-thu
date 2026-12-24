"""Compile a standalone 24/7 zero-cold-start static bundle in dist/ using Python.

Runs bouquet_engine.py to bake the 32,000+ bouquet particles and 2,600+
butterfly particles into binary assets alongside index.html, styles.css, and
bouquet.js so the app can be hosted 24/7 for free on Vercel, Netlify,
Cloudflare Pages, or GitHub Pages with instant 0.2s load times.
"""

from __future__ import annotations

import json
import shutil
from pathlib import Path

from jinja2 import Environment, FileSystemLoader

from bouquet_engine import (
    MOODS,
    BouquetConfig,
    build_client_config,
    compile_bouquet_particles_bin,
    compile_butterfly_particles_bin,
)

BASE_DIR = Path(__file__).resolve().parent
DIST_DIR = BASE_DIR / "dist"


def build() -> None:
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    # 1. Compile binary particle clouds in Python (NumPy + Pillow)
    bq_bin, bq_count = compile_bouquet_particles_bin()
    bf_bin, bf_count = compile_butterfly_particles_bin()
    (DIST_DIR / "particles.bin").write_bytes(bq_bin)
    (DIST_DIR / "butterfly.bin").write_bytes(bf_bin)

    # 2. Copy CSS & JS into dist/static/
    static_out = DIST_DIR / "static"
    static_out.mkdir(parents=True, exist_ok=True)
    shutil.copy2(BASE_DIR / "static" / "styles.css", static_out / "styles.css")
    shutil.copy2(BASE_DIR / "static" / "bouquet.js", static_out / "bouquet.js")

    # 3. Render index.html via Jinja2 configured for standalone 24/7 static mode
    env = Environment(loader=FileSystemLoader(str(BASE_DIR / "templates")))
    template = env.get_template("index.html")

    config = BouquetConfig.from_dict({})
    client_cfg = build_client_config(config)
    mood_choices = [
        {"id": m["id"], "name": m["name"], "swatches": m["swatches"]}
        for m in MOODS.values()
    ]

    html = template.render(
        config_json=json.dumps(client_cfg, ensure_ascii=False),
        moods_json=json.dumps(mood_choices, ensure_ascii=False),
        config=config,
        mood=client_cfg["mood"],
        is_gift_link=False,
        share_url="",
        token="thu",
        og_title=f"{config.recipient} · Bó hoa kết từ tên {config.name}",
        og_description=f"{config.subtitle} — Nhấn vào để ngắm bó hoa dệt từ hàng vạn chữ {config.name} cùng chú bướm xanh phát sáng.",
    )

    # Rewrite asset paths to relative & enable static mode flag + full mood map
    html = html.replace('href="/static/styles.css"', 'href="./static/styles.css"')
    html = html.replace('src="/static/bouquet.js"', 'src="./static/bouquet.js"')
    inject = (
        f"window.__STATIC_MODE__ = true;\n"
        f"    window.__MOOD_MAP__ = {json.dumps(MOODS, ensure_ascii=False)};\n"
        f"    window.__BOUQUET_CONFIG__ ="
    )
    html = html.replace("window.__BOUQUET_CONFIG__ =", inject, 1)

    (DIST_DIR / "index.html").write_text(html, encoding="utf-8")
    print(f"Built 24/7 static bundle in: {DIST_DIR}")
    print(f"  particles.bin : {bq_count:,} particles ({len(bq_bin)/1024:.1f} KB)")
    print(f"  butterfly.bin : {bf_count:,} particles ({len(bf_bin)/1024:.1f} KB)")


if __name__ == "__main__":
    build()
