"""Build a 100% self-contained single-file HTML version (dist/bo-hoa-thu.html).

Embeds the Python-compiled 32,214 bouquet particles, 2,654 butterfly particles,
CSS, and WebGL shader JS inside one clean standalone HTML file (~580 KB) so it
deploys effortlessly to any 24/7 static host with zero external asset paths.
"""

from __future__ import annotations

import base64
import json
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


def build_single_file() -> Path:
    DIST_DIR.mkdir(parents=True, exist_ok=True)

    bq_bin, bq_count = compile_bouquet_particles_bin()
    bf_bin, bf_count = compile_butterfly_particles_bin()

    bq_b64 = base64.b64encode(bq_bin).decode("ascii")
    bf_b64 = base64.b64encode(bf_bin).decode("ascii")

    css_text = (BASE_DIR / "static" / "styles.css").read_text(encoding="utf-8")
    js_text = (BASE_DIR / "static" / "bouquet.js").read_text(encoding="utf-8")

    # Patch fetch() in standalone mode to decode embedded base64 buffers directly (0ms load!)
    old_fetch_block = """    const particlesUrl = STATIC_MODE ? "./particles.bin" : "/api/particles.bin";
    const butterflyUrl = STATIC_MODE ? "./butterfly.bin" : "/api/butterfly.bin";

    const [bqRes, bfRes] = await Promise.all([
      fetch(particlesUrl),
      fetch(butterflyUrl),
    ]);
    const [bqArr, bfArr] = await Promise.all([
      bqRes.arrayBuffer(),
      bfRes.arrayBuffer(),
    ]);"""

    new_fetch_block = """    function decodeEmbeddedB64(b64) {
      const bin = atob(b64);
      const u8 = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
      return u8.buffer;
    }
    let bqArr, bfArr;
    if (window.__EMBEDDED_BOUQUET_B64__ && window.__EMBEDDED_BUTTERFLY_B64__) {
      bqArr = decodeEmbeddedB64(window.__EMBEDDED_BOUQUET_B64__);
      bfArr = decodeEmbeddedB64(window.__EMBEDDED_BUTTERFLY_B64__);
    } else {
      const particlesUrl = STATIC_MODE ? "./particles.bin" : "/api/particles.bin";
      const butterflyUrl = STATIC_MODE ? "./butterfly.bin" : "/api/butterfly.bin";
      const [bqRes, bfRes] = await Promise.all([fetch(particlesUrl), fetch(butterflyUrl)]);
      [bqArr, bfArr] = await Promise.all([bqRes.arrayBuffer(), bfRes.arrayBuffer()]);
    }"""

    assert old_fetch_block in js_text, "Could not locate fetch block in bouquet.js"
    js_inline = js_text.replace(old_fetch_block, new_fetch_block, 1)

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

    html = html.replace(
        '<link rel="stylesheet" href="/static/styles.css" />',
        f"<style>\n{css_text}\n</style>",
        1,
    )
    inject = (
        f"window.__STATIC_MODE__ = true;\n"
        f"    window.__MOOD_MAP__ = {json.dumps(MOODS, ensure_ascii=False)};\n"
        f"    window.__EMBEDDED_BOUQUET_B64__ = \"{bq_b64}\";\n"
        f"    window.__EMBEDDED_BUTTERFLY_B64__ = \"{bf_b64}\";\n"
        f"    window.__BOUQUET_CONFIG__ ="
    )
    html = html.replace("window.__BOUQUET_CONFIG__ =", inject, 1)
    html = html.replace(
        '<script src="/static/bouquet.js" defer></script>',
        f"<script>\n{js_inline}\n</script>",
        1,
    )

    out_path = DIST_DIR / "bo-hoa-thu.html"
    out_path.write_text(html, encoding="utf-8")
    print(f"Built single-file HTML: {out_path} ({out_path.stat().st_size / 1024:.1f} KB, {bq_count + bf_count:,} particles)")
    return out_path


if __name__ == "__main__":
    build_single_file()
