"""Fast multi-threaded local + LAN dev server for Catchphrase: Egyptian Edition."""
import http.server
import socket
import sys
import webbrowser
from pathlib import Path

PORT = 8080
ROOT = Path(__file__).resolve().parent


class FastNoCacheHandler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def address_string(self):
        # Skip slow Windows reverse-DNS lookup on LAN/localhost requests
        return self.client_address[0]

    def end_headers(self):
        self.send_header("Cache-Control", "no-store, no-cache, must-revalidate, max-age=0")
        super().end_headers()


class ReusableThreadingServer(http.server.ThreadingHTTPServer):
    allow_reuse_address = True
    daemon_threads = True


def get_lan_ip() -> str:
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as s:
            s.connect(("8.8.8.8", 80))
            return s.getsockname()[0]
    except Exception:
        return "127.0.0.1"


def is_port_open(port: int) -> bool:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.settimeout(0.25)
        return s.connect_ex(("127.0.0.1", port)) == 0


if __name__ == "__main__":
    should_open = "--open" in sys.argv
    local_url = f"http://localhost:{PORT}"

    if is_port_open(PORT):
        print(f"Server is already running at {local_url}", flush=True)
        if should_open:
            webbrowser.open(local_url)
        sys.exit(0)

    with ReusableThreadingServer(("0.0.0.0", PORT), FastNoCacheHandler) as httpd:
        lan_ip = get_lan_ip()
        print("Catchphrase Egyptian Edition running (fast threaded server)!")
        print(f"  PC Browser : {local_url}")
        print(f"  Phone Wi-Fi: http://{lan_ip}:{PORT}")
        print("Press Ctrl+C to stop.", flush=True)

        if should_open:
            webbrowser.open(local_url)

        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            pass
