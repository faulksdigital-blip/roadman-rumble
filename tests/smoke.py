"""Smoke-test the built game with real HTTP, WebSockets and two Chromium profiles.

After npm ci and npm run build, install Python Playwright and its Chromium
browser (python -m pip install playwright, python -m playwright install chromium).
Run with python tests/smoke.py.
"""

import os
import socket
import subprocess
import time
from contextlib import contextmanager
from pathlib import Path
from urllib.request import urlopen

from playwright.sync_api import expect, sync_playwright

ROOT = Path(__file__).resolve().parents[1]
TIMEOUT = 45_000


@contextmanager
def serve():
    with socket.socket() as sock:
        sock.bind(("127.0.0.1", 0))
        port = sock.getsockname()[1]
    url = f"http://127.0.0.1:{port}/"
    server = subprocess.Popen(["node", "server.js"], cwd=ROOT, env={**os.environ, "PORT": str(port)})
    try:
        deadline = time.monotonic() + 10
        while time.monotonic() < deadline:
            if server.poll() is not None:
                raise RuntimeError(f"Node server exited with code {server.returncode}")
            try:
                with urlopen(url + "healthz", timeout=1) as response:
                    if response.read() == b"ok":
                        break
            except OSError:
                time.sleep(0.1)
        else:
            raise TimeoutError(f"Server failed to start at {url}")
        yield url
    finally:
        server.terminate()
        try:
            server.wait(timeout=5)
        except subprocess.TimeoutExpired:
            server.kill()
            server.wait()


def open_game(browser, url, label, errors):
    page = browser.new_page(viewport={"width": 960, "height": 600})
    page.set_default_timeout(TIMEOUT)
    page.on("pageerror", lambda err: errors.append(f"{label}: {err.stack or err}"))
    page.on("crash", lambda _: errors.append(f"{label}: renderer crashed"))
    page.on("console", lambda msg: errors.append(f"{label}: {msg.text}") if msg.type == "error" else None)
    page.add_init_script("""
        localStorage.setItem('rr-settings', JSON.stringify({set:{voice:false, music:false, master:0}}));
    """)
    page.goto(url, wait_until="domcontentloaded")
    page.wait_for_function("window.__rr?.APP.state === 'menu'")
    return page


def solo(page):
    page.click("#solo")
    page.click('#heroes [data-h="pullup"]')
    page.click("#go")
    page.wait_for_function("__rr.G.time > .2 && !__rr.G.auto && __rr.G.player.def.id === 'pullup'")
    page.keyboard.press("p")
    page.wait_for_selector("#pause")
    paused_at = page.evaluate("__rr.G.time")
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    if not page.evaluate("t => __rr.G.paused && __rr.G.time === t", paused_at):
        raise AssertionError("Solo simulation continued while paused")
    page.click("#resume")
    page.wait_for_function("t => !__rr.G.paused && __rr.G.time > t + .1", arg=paused_at)
    page.keyboard.press("p")
    page.click("#quit")
    page.wait_for_selector("#home")
    print("Solo selection, pause, resume and menu passed", flush=True)


def private_room(browser, host, errors):
    host.click("#online")
    host.fill("#mp-name", "Boss")
    host.click("#mp-create")
    host.wait_for_selector("#lobby")
    code = host.inner_text("#lb-code")
    guest = open_game(browser, host.inner_text("#lb-link"), "guest", errors)
    expect(guest.locator("#mp-code")).to_have_value(code)
    guest.fill("#mp-name", "Dave")
    guest.click("#mp-join")
    guest.wait_for_selector("#lb-t1 li b")
    guest.click('#lb-heroes [data-hero="doris"]')
    expect(host.locator("#lb-t1")).to_contain_text("Dave as Nanna Doris", timeout=TIMEOUT)

    def start():
        host.click("#lb-start")
        for page in (host, guest):
            page.wait_for_selector("#hud")
            page.wait_for_function("__rr.NET.inMatch && !__rr.G.over && __rr.G.time > .2 && __rr.G.time < 60")

    start()
    z = guest.evaluate("__rr.G.player.z")
    guest.keyboard.down("w")
    try:
        host.wait_for_function("z => __rr.G.heroes.some(h => h.remote && h.z > z + 1)", arg=z)
    finally:
        guest.keyboard.up("w")
    print("Invite link, lobby, match start and guest movement passed", flush=True)

    # Skip elapsed time only. The game decides the result and sends it to the guest.
    host.evaluate("__rr.G.time = 360.1")
    guest.wait_for_function("__rr.G.time >= 360")
    host.evaluate("__rr.G.time = 420.1")
    for page in (host, guest):
        page.wait_for_selector("#end")
    if {page.evaluate("__rr.G.won") for page in (host, guest)} != {True, False}:
        raise AssertionError("Expected a winner and a loser on opposite sides")
    guest.click("#again")
    host.click("#again")
    host.click('#lb-mode [data-mode="rush"]')
    expect(guest.locator("#lb-rules")).to_contain_text("Junction Rush", timeout=TIMEOUT)
    start()
    for page in (host, guest):
        assert page.evaluate("__rr.G.rush && __rr.G.obj.every(i => i === 1)")
    host.evaluate("__rr.G.held[1]=14.2")
    guest.wait_for_function("__rr.G.held[1] >= 14.1")
    host.close()
    guest.wait_for_selector("#mp")
    expect(guest.locator("#mp-status")).to_contain_text("room has closed")
    print("Overtime, synced result, rematch and host disconnect passed", flush=True)


def main():
    errors = []
    with serve() as url, sync_playwright() as playwright:
        browser = playwright.chromium.launch(args=[
            "--mute-audio", "--enable-unsafe-swiftshader", "--disable-background-timer-throttling",
            "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
        ])
        try:
            host = open_game(browser, url, "host", errors)
            solo(host)
            private_room(browser, host, errors)
        finally:
            browser.close()
            if errors:
                raise AssertionError("\n".join(errors))


if __name__ == "__main__":
    main()
