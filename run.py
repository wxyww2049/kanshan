#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""看山看世界 · 一键启动脚本

用法：
    1. 修改 config.yaml，填入你的密钥
    2. python3 run.py
    3. 浏览器打开 http://localhost:8000

本脚本会：
    - 读取 config.yaml 并注入为环境变量
    - 复用 server/api.py 的全部后端逻辑（原样，不改动）
    - 同时托管 dist/ 前端静态文件，并把 /api/* 转发给后端逻辑
"""

import mimetypes
import os
import sys
from pathlib import Path
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"

MIME = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".json": "application/json; charset=utf-8",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".webp": "image/webp",
    ".mp3": "audio/mpeg",
    ".txt": "text/plain; charset=utf-8",
}


def load_config(path: Path) -> None:
    """读取扁平 config.yaml，写入环境变量（空值也写入，由后端自行降级）。"""
    if not path.exists():
        return
    for raw in path.read_text(encoding="utf-8").splitlines():
        line = raw.strip()
        if not line or line.startswith("#") or ":" not in line:
            continue
        key, _, rest = line.partition(":")
        key = key.strip()
        value = rest.strip()
        if not key:
            continue
        if value.startswith('"'):
            end = value.find('"', 1)
            value = value[1:end] if end != -1 else value[1:]
        elif value.startswith("'"):
            end = value.find("'", 1)
            value = value[1:end] if end != -1 else value[1:]
        else:
            value = value.split("#", 1)[0].rstrip() if "#" in value else value
        os.environ[key] = value


def main() -> None:
    load_config(ROOT / "config.yaml")

    # 必须先加载 config 再 import，确保环境变量就绪
    sys.path.insert(0, str(ROOT / "server"))
    import api  # noqa: E402

    class AppHandler(api.Handler):
        def _serve_static(self) -> None:
            path = urlsplit(self.path).path
            if path == "/":
                path = "/index.html"
            rel = path.lstrip("/")
            target = (DIST / rel).resolve()
            # 防止目录穿越：目标必须位于 dist/ 内
            dist_root = str(DIST.resolve())
            if target != DIST.resolve() and not str(target).startswith(dist_root + os.sep):
                self.send_error(404)
                return
            # 单页应用兜底：找不到文件时回退到 index.html
            if not target.is_file():
                target = (DIST / "index.html").resolve()
            data = target.read_bytes()
            self.send_response(200)
            self.send_header("Content-Type", MIME.get(target.suffix.lower(), "application/octet-stream"))
            self.send_header("Content-Length", str(len(data)))
            self.send_header("Cache-Control", "no-cache")
            self.end_headers()
            self.wfile.write(data)

        def do_GET(self) -> None:
            if self.path.startswith("/api/"):
                self.path = self.path[len("/api"):]  # /api/search -> /search
                return super().do_GET()
            if self.path == "/api":
                self.path = "/"
                return super().do_GET()
            return self._serve_static()

        def do_POST(self) -> None:
            if self.path.startswith("/api/"):
                self.path = self.path[len("/api"):]
                return super().do_POST()
            if self.path == "/api":
                self.path = "/"
                return super().do_POST()
            self.send_error(404)

    host = os.environ.get("KANSHAN_HOST", "127.0.0.1").strip() or "127.0.0.1"
    port = int(os.environ.get("KANSHAN_PORT", "8000") or 8000)

    from http.server import ThreadingHTTPServer

    print("=" * 56)
    print("看山看世界已启动")
    print(f"  地址：http://{host}:{port}")
    print("  请确认 config.yaml 已填写 ZHIHU_ACCESS_SECRET 与 DASHSCOPE_API_KEY。")
    print("  按 Ctrl+C 停止。")
    print("=" * 56)
    ThreadingHTTPServer((host, port), AppHandler).serve_forever()


if __name__ == "__main__":
    main()
