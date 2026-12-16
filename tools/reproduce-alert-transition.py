"""Standalone navigation timing probe for #41. No store, plugins or remote requests."""
from argparse import ArgumentParser
from hashlib import sha256
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
from pathlib import Path
from threading import Thread
from time import sleep

from playwright.sync_api import sync_playwright

from browser_runtime import browser_metadata, launch_browser


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        if self.path != "/save":
            self.send_error(404)
            return
        self.send_response(302)
        self.send_header("Location", "/saved#settings")
        self.end_headers()

    def do_GET(self):
        if self.path == "/style.css":
            # The delay starts after navigation has committed. A slow POST
            # before the redirect does not exercise the same rendering window.
            sleep(self.server.delay)
            self.respond("text/css", "body { color: #112233; }")
        elif self.path in {"/form", "/saved"}:
            link = '<link rel="stylesheet" href="/style.css">' if self.path == "/saved" else ""
            css = "@view-transition { navigation: auto; }" if self.server.transitions else ""
            self.respond("text/html", f"""<!doctype html><meta charset="utf-8">
                <style>{css}</style>{link}<link rel="icon" href="data:,">
                <form method="post" action="/save"><button>Save</button></form>
                <div id="settings">{self.path[1:]}</div>""")
        else:
            self.send_error(404)

    def respond(self, kind, body):
        self.send_response(200)
        self.send_header("Content-Type", kind)
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(body.encode())


def observe(browser, output, delay, transitions):
    with ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as server:
        server.delay, server.transitions = delay, transitions
        thread = Thread(target=server.serve_forever, daemon=True)
        thread.start()
        base = f"http://127.0.0.1:{server.server_port}"
        context = browser.new_context()
        context.tracing.start(screenshots=True, snapshots=True)
        trace = output / f"transition-{int(transitions)}-{delay}.zip"
        events, errors = [], []
        try:
            page = context.new_page()
            page.on("pageerror", lambda error: errors.append(str(error)))
            page.on("console", lambda message: events.append(message.text))
            page.add_init_script("""
                for (const name of ['pageswap', 'pagereveal', 'load', 'pageshow']) {
                    addEventListener(name, e => console.log(JSON.stringify({
                        path: location.pathname, event: name,
                        transition: Boolean(e.viewTransition), ms: Math.round(performance.now())
                    })));
                }
            """)
            page.goto(base + "/form", wait_until="networkidle")
            page.get_by_role("button", name="Save").click()
            page.wait_for_url(base + "/saved#settings", wait_until="networkidle")
            assert page.locator("#settings").inner_text() == "saved"
        finally:
            try:
                context.tracing.stop(path=str(trace))
            finally:
                context.close()
                server.shutdown()
                thread.join()
        return {"delaySeconds": delay, "transitions": transitions, "events": events,
                "pageErrors": errors, "trace": trace.name, "sha256": sha256(trace.read_bytes()).hexdigest()}


def main():
    parser = ArgumentParser(description=__doc__)
    parser.add_argument("--output", type=Path, default=Path("output/transition-probe"))
    args = parser.parse_args()
    args.output.mkdir(parents=True, exist_ok=True)
    with sync_playwright() as pw:
        browser = launch_browser(pw)
        try:
            report = {**browser_metadata(browser), "cases": []}
            for delay, transitions in [(0, True), (3, True), (5.3, False), (5.3, True)]:
                row = observe(browser, args.output, delay, transitions)
                report["cases"].append(row)
                print(delay, transitions, row["pageErrors"], flush=True)
                (args.output / "report.json").write_text(json.dumps(report, indent=2) + "\n", encoding="utf-8")
        finally:
            browser.close()
    # Never treat a browser error as a passing workflow. A nonzero exit in this
    # isolated probe preserves all errors and the traces from both controls.
    return int(any(row["pageErrors"] for row in report["cases"]))


if __name__ == "__main__":
    raise SystemExit(main())
