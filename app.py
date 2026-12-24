"""Python web application serving the 60 FPS HD particle-text 'Thư' bouquet."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

import uvicorn
from starlette.applications import Starlette
from starlette.middleware.gzip import GZipMiddleware
from starlette.requests import Request
from starlette.responses import HTMLResponse, JSONResponse, Response
from starlette.routing import Mount, Route
from starlette.staticfiles import StaticFiles
from starlette.templating import Jinja2Templates

from bouquet_engine import (
    MOODS,
    BouquetConfig,
    build_client_config,
    compile_bouquet_particles_bin,
    compile_butterfly_particles_bin,
    decode_gift_token,
    encode_gift_token,
)

BASE_DIR = Path(__file__).resolve().parent
templates = Jinja2Templates(directory=str(BASE_DIR / "templates"))


def _config_from_query(request: Request) -> BouquetConfig:
    qp = request.query_params
    token = qp.get("t") or qp.get("token")
    if token:
        return decode_gift_token(token)
    raw: dict[str, Any] = {}
    for key in ("name", "recipient", "subtitle", "signature", "letter", "mood", "palette"):
        if key in qp and qp.get(key):
            raw[key] = qp.get(key)
    return BouquetConfig.from_dict(raw)


def _render_page(request: Request, config: BouquetConfig, is_gift_link: bool) -> HTMLResponse:
    client_cfg = build_client_config(config)
    token = encode_gift_token(config)
    base_url = str(request.base_url).rstrip("/")
    share_url = f"{base_url}/g/{token}" if token != "thu" else f"{base_url}/"

    mood_choices = [
        {"id": m["id"], "name": m["name"], "swatches": m["swatches"]}
        for m in MOODS.values()
    ]

    return templates.TemplateResponse(
        request=request,
        name="index.html",
        context={
            "config_json": json.dumps(client_cfg, ensure_ascii=False),
            "moods_json": json.dumps(mood_choices, ensure_ascii=False),
            "config": config,
            "mood": client_cfg["mood"],
            "is_gift_link": is_gift_link,
            "share_url": share_url,
            "token": token,
            "og_title": f"{config.recipient} · Bó hoa kết từ tên {config.name}",
            "og_description": f"{config.subtitle} — Nhấn vào để ngắm bó hoa dệt từ hàng vạn chữ {config.name} cùng chú bướm xanh phát sáng.",
        },
    )


async def home(request: Request) -> HTMLResponse:
    config = _config_from_query(request)
    is_gift = bool(request.query_params.get("t") or request.query_params.get("token"))
    return _render_page(request, config, is_gift_link=is_gift)


async def gift_page(request: Request) -> HTMLResponse:
    token = request.path_params.get("token", "")
    config = decode_gift_token(token)
    return _render_page(request, config, is_gift_link=True)


async def api_particles(_request: Request) -> Response:
    blob, count = compile_bouquet_particles_bin()
    return Response(
        content=blob,
        media_type="application/octet-stream",
        headers={
            "Cache-Control": "public, max-age=3600",
            "X-Particle-Count": str(count),
        },
    )


async def api_butterfly(_request: Request) -> Response:
    blob, count = compile_butterfly_particles_bin()
    return Response(
        content=blob,
        media_type="application/octet-stream",
        headers={
            "Cache-Control": "public, max-age=3600",
            "X-Particle-Count": str(count),
        },
    )


async def api_share(request: Request) -> JSONResponse:
    try:
        payload = await request.json()
        if not isinstance(payload, dict):
            payload = {}
    except Exception:
        payload = {}

    config = BouquetConfig.from_dict(payload)
    token = encode_gift_token(config)
    client_cfg = build_client_config(config)
    base_url = str(request.base_url).rstrip("/")
    path = f"/g/{token}" if token != "thu" else "/"
    return JSONResponse(
        {
            "token": token,
            "path": path,
            "full_url": f"{base_url}{path}",
            "config": client_cfg,
        }
    )


async def health(_request: Request) -> JSONResponse:
    _, b_cnt = compile_bouquet_particles_bin()
    _, bf_cnt = compile_butterfly_particles_bin()
    return JSONResponse(
        {"status": "ok", "app": "bo-hoa-thu", "bouquet_particles": b_cnt, "butterfly_particles": bf_cnt}
    )


routes = [
    Route("/", home, methods=["GET"]),
    Route("/g/{token:str}", gift_page, methods=["GET"]),
    Route("/api/particles.bin", api_particles, methods=["GET"]),
    Route("/api/butterfly.bin", api_butterfly, methods=["GET"]),
    Route("/api/share", api_share, methods=["POST"]),
    Route("/health", health, methods=["GET"]),
    Mount("/static", app=StaticFiles(directory=str(BASE_DIR / "static")), name="static"),
]

app = Starlette(routes=routes)
app.add_middleware(GZipMiddleware, minimum_size=1024)


if __name__ == "__main__":
    _, n_bq = compile_bouquet_particles_bin()
    _, n_bf = compile_butterfly_particles_bin()
    host = os.environ.get("HOST", "0.0.0.0")
    port = int(os.environ.get("PORT", "8000"))
    print(f"\n  Bo hoa ten Thu HD san sang ({n_bq:,} hat hoa + {n_bf:,} hat buom xanh)")
    print(f"  Mo trinh duyet tai: http://127.0.0.1:{port}\n")
    uvicorn.run(app, host=host, port=port, log_level="info")
