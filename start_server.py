# -*- coding: utf-8 -*-
"""本地静态服务：郑州 04-JuBu 数字孪生城市展示系统（仅监听 127.0.0.1）"""
import http.server
import socketserver
import threading
import webbrowser
import os

PORT = 8765
ROOT = os.path.dirname(os.path.abspath(__file__))


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=ROOT, **kwargs)

    def end_headers(self):
        # 允许 ES module + 本地 GLB 正常加载
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()


class Server(socketserver.ThreadingTCPServer):
    allow_reuse_address = True
    daemon_threads = True


if __name__ == "__main__":
    url = f"http://127.0.0.1:{PORT}/index.html"
    print("=" * 58)
    print("  郑州 · 04-JuBu 数字孪生城市展示系统")
    print(f"  访问地址: {url}")
    print("  按 Ctrl+C 停止服务")
    print("=" * 58)
    threading.Timer(0.8, lambda: webbrowser.open(url)).start()
    with Server(("127.0.0.1", PORT), Handler) as httpd:
        httpd.serve_forever()
