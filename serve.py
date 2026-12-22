"""Local server that stops browsers from keeping old copies of the game."""
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer

PORT = 8001


class NoCacheHandler(SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()


print(f"Echo Heist: http://localhost:{PORT} (Ctrl+C to stop)")
ThreadingHTTPServer(("", PORT), NoCacheHandler).serve_forever()
