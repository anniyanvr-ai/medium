#!/usr/bin/env python3
"""Serve the synthetic Jira lab on http://127.0.0.1:8765."""

import argparse
import http.server
import os
import socketserver


class Handler(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header("Cache-Control", "no-store")
        super().end_headers()

    def log_message(self, fmt, *args):
        print(f"[lab] {self.address_string()} {fmt % args}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--port", type=int, default=8765)
    parser.add_argument("--host", default="127.0.0.1")
    args = parser.parse_args()

    os.chdir(os.path.dirname(os.path.abspath(__file__)))

    with socketserver.TCPServer((args.host, args.port), Handler) as httpd:
        print(f"Jira lab running at http://{args.host}:{args.port}/")
        print("Press Ctrl-C to stop.")
        try:
            httpd.serve_forever()
        except KeyboardInterrupt:
            print("\nStopped.")


if __name__ == "__main__":
    main()
