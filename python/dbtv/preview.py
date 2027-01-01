"""Preview the packaged viewer and only its adjacent dbt artifacts."""

import os
import shutil
import webbrowser
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from .artifacts import Project, viewer


def preview_server(target: Path, host: str, port: int) -> ThreadingHTTPServer:
    target = target.resolve()
    Project.read(target)
    html = viewer()

    class Handler(BaseHTTPRequestHandler):
        def do_HEAD(self):
            self.do_GET()

        def do_GET(self):
            route = self.path.partition("?")[0]
            if route in ("/", "/index.html"):
                self.headers_for("text/html", len(html))
                if self.command != "HEAD":
                    self.wfile.write(html)
                return

            # Re-read on refresh. Never expose the project directory, logs,
            # compiled SQL files or a user's existing index.html.
            if route not in ("/manifest.json", "/catalog.json", "/metadata.json"):
                self.missing()
                return
            if route == "/metadata.json" and (target / "manifest.json").exists():
                self.missing()
                return
            path = target / route[1:]
            if path.is_symlink() or not path.is_file():
                self.missing()
                return
            try:
                file = path.open("rb")
            except OSError:
                self.missing()
                return
            with file:
                self.headers_for("application/json", os.fstat(file.fileno()).st_size)
                if self.command != "HEAD":
                    shutil.copyfileobj(file, self.wfile)

        def missing(self):
            # Absent optional artifacts are normal, not server errors.
            self.send_response(404)
            self.send_header("Cache-Control", "no-store")
            self.end_headers()

        def headers_for(self, content_type, size):
            self.send_response(200)
            self.send_header("Content-Type", content_type + "; charset=utf-8")
            self.send_header("Content-Length", str(size))
            self.send_header("Cache-Control", "no-store")
            self.send_header("X-Content-Type-Options", "nosniff")
            self.end_headers()

        def log_request(self, code="-", size="-"):
            pass

    return ThreadingHTTPServer((host, port), Handler)


def serve(target: Path, host: str, port: int, browser: bool) -> None:
    with preview_server(target, host, port) as server:
        url = f"http://{host}:{server.server_port}/"
        print(f"dbtv: serving {target} at {url} (Ctrl+C to stop)", flush=True)
        if browser:
            webbrowser.open_new_tab(url)
        server.serve_forever()
