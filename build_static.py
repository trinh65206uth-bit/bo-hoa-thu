"""Compile the standalone 24/7 static bundle in dist/ and docs/ using Python."""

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
DOCS_DIR = BASE_DIR / "docs"


def _write_bundle(out_dir: Path, bq_bin: bytes, bf_bin: bytes, html: str) -> None:
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / "particles.bin").write_bytes(bq_bin)
    (out_dir / "butterfly.bin").write_bytes(bf_bin)
    (out_dir / ".nojekyll").write_text("", encoding="utf-8")

    static_out = out_dir / "static"
    static_out.mkdir(parents=True, exist_ok=True)
    shutil.copy2(BASE_DIR / "static" / "styles.css", static_out / "styles.css")
    shutil.copy2(BASE_DIR / "static" / "bouquet.js", static_out / "bouquet.js")
    music_src = BASE_DIR / "static" / "music.m4a"
    if music_src.exists():
        shutil.copy2(music_src, static_out / "music.m4a")

    (out_dir / "index.html").write_text(html, encoding="utf-8")


def build() -> None:
    bq_bin, bq_count = compile_bouquet_particles_bin()
    bf_bin, bf_count = compile_butterfly_particles_bin()

    env = Environment(loader=FileSystemLoader(str(BASE_DIR / "templates")))
    template = env.get_template("index.html")

    config = BouquetConfig.from_dict({})
    client_cfg = build_client_config(config)

    html = template.render(
        config_json=json.dumps(client_cfg, ensure_ascii=False),
        config=config,
        mood=client_cfg["mood"],
        token="thu",
        og_title=f"Bó hoa vẽ bởi tên {config.name}",
        og_description=f"Nhấn vào để ngắm bó hoa dệt từ hàng vạn nét chữ {config.name} cùng chú bướm xanh phát sáng.",
    )

    html = html.replace('href="/static/styles.css"', 'href="./static/styles.css"')
    html = html.replace('src="/static/bouquet.js"', 'src="./static/bouquet.js"')
    html = html.replace('src="/static/music.m4a#t=13"', 'src="./static/music.m4a#t=13"')
    html = html.replace('src="/static/music.m4a"', 'src="./static/music.m4a"')
    inject = (
        f"window.__STATIC_MODE__ = true;\n"
        f"    window.__MOOD_MAP__ = {json.dumps(MOODS, ensure_ascii=False)};\n"
        f"    window.__BOUQUET_CONFIG__ ="
    )
    html = html.replace("window.__BOUQUET_CONFIG__ =", inject, 1)

    _write_bundle(DIST_DIR, bq_bin, bf_bin, html)
    _write_bundle(DOCS_DIR, bq_bin, bf_bin, html)
    print(f"Built 24/7 bundles in {DIST_DIR} and {DOCS_DIR}")
    print(f"  particles.bin : {bq_count:,} particles ({len(bq_bin)/1024:.1f} KB)")
    print(f"  butterfly.bin : {bf_count:,} particles ({len(bf_bin)/1024:.1f} KB)")


if __name__ == "__main__":
    build()
