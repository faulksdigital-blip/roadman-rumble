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
    page.wait_for_function("""() => {
        const {G} = __rr;
        return G.mode==='ends' && G.king && !G.auto && G.countdown <= 0 && G.time > .2
            && G.heroes.length === 6 && G.player.def.id === 'pullup';
    }""")
    page.wait_for_selector("#k-score")
    page.keyboard.down("Tab")
    page.wait_for_selector("#hud.plan-open", state="attached")
    page.keyboard.up("Tab")
    page.wait_for_selector("#hud.plan-open", state="detached")
    page.keyboard.press("c")
    page.wait_for_function("__rr.CAM.shoulder===-1")
    page.mouse.down(button="right")
    page.wait_for_function("__rr.IN.alt && __rr.CAM.zoomK>.65")
    page.mouse.up(button="right")
    page.keyboard.press("c")
    page.keyboard.press("p")
    page.wait_for_selector("#pause")
    paused_at = page.evaluate("__rr.G.time")
    page.evaluate("() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))")
    if not page.evaluate("t => __rr.G.paused && __rr.G.time === t", paused_at):
        raise AssertionError("Solo simulation continued while paused")
    page.click("#resume")
    page.wait_for_function("t => !__rr.G.paused && __rr.G.time > t + .1", arg=paused_at)
    check_routes(page)
    page.keyboard.press("p")
    page.click("#quit")
    page.wait_for_selector("#home")
    print("Ends solo selection, countdown, pause, resume and menu passed", flush=True)


def check_routes(page):
    # Use the real movement and collision routines on both ends of the street.
    # Only the initial placement changes between obstacles.
    page.evaluate("""() => {
        const {G,W,CAM,IN,stepGame}=__rr, u=G.player;
        if(!W.blocks.active) throw Error("No alternate frontages");
        for(const h of G.heroes) if(h!==u) {
            h.alive=false; h.respawnT=999; h.mesh.visible=false;
        }
        G.busT=999;
        const place=(x,z)=>Object.assign(u,{x,z,y:0,onGround:true,vx:0,vz:0,
            kbx:0,kbz:0,vy:0,dash:null,stunT:0,slowT:0});
        function walk(x,z){
            IN.keys.KeyW=true;
            for(let i=0;i<110;i++){
                CAM.yaw=Math.atan2(x-u.x,z-u.z);
                stepGame(1/40);
                if(Math.hypot(u.x-x,u.z-z)<.24)break;
            }
            IN.keys.KeyW=false;
            if(Math.hypot(u.x-x,u.z-z)>.3)throw Error("Route blocked at "+x+", "+z);
        }
        for(const s of [-1,1]){
            place(-12.15,15*s);
            const route=[[-12.15,20],[-12.15,26.74],[-14.6,26.74],[-14.6,32.85],[-7,32.85],[0,32.85]];
            for(const [x,z] of route)walk(x,z*s);
            for(const [x,z] of route.reverse())walk(x,z*s);
            walk(-12.15,15*s);
            place(0,13*s);
            CAM.yaw=s>0?Math.PI:0; CAM.pitch=-.11;
            IN.keys.KeyW=true;
            for(let i=0;i<32;i++)stepGame(.05);
            if(Math.abs(u.z*s-7-u.r)>.03 || !CAM.coverBlocked)throw Error("Trailer cover failed");
            // Push against the first step, jump and land, then climb to the deck.
            place(8.85,5.1*s);
            CAM.yaw=s>0?0:Math.PI;
            for(const height of [1.2,2.45]){
                IN.jumpBuffer=.14;
                for(let i=0;i<35;i++){
                    if(u.z*s>11.4)IN.keys.KeyW=false;
                    stepGame(1/40);
                }
                if(!u.onGround || Math.abs(u.y-height)>.045)
                    throw Error("High Walk landing "+height+" at "+u.x+", "+u.y+", "+u.z);
            }
            IN.keys.KeyW=false;
        }
    }""")
    print("Both markets, both trailer stops and both High Walk climbs passed", flush=True)


def private_room(browser, host, errors):
    host.click("#online")
    host.fill("#mp-name", "Boss")
    host.click("#mp-create")
    host.wait_for_selector("#lobby")
    expect(host.locator('#lb-mode [data-mode="ends"]')).to_have_attribute("aria-pressed", "true")
    code = host.inner_text("#lb-code")
    guest = open_game(browser, host.inner_text("#lb-link"), "guest", errors)
    expect(guest.locator("#mp-code")).to_have_value(code)
    guest.fill("#mp-name", "Dave")
    guest.click("#mp-join")
    guest.wait_for_selector("#lb-t1 li b")
    expect(guest.locator("#lb-t1 h3")).to_have_text("Your crew")
    expect(guest.locator("#lb-rules")).to_contain_text("Take the Ends")
    guest.click('#lb-heroes [data-hero="doris"]')
    expect(host.locator("#lb-t1")).to_contain_text("Dave as Nanna Doris", timeout=TIMEOUT)

    def start(mode):
        host.click("#lb-start")
        for page in (host, guest):
            page.wait_for_selector("#hud")
            page.wait_for_function("""mode => {
                const {G, NET} = __rr;
                return NET.inMatch && !G.over && G.mode === mode && G.king === (mode !== "war")
                    && G.countdown <= 0 && G.time > .2 && G.time < 60;
            }""", arg=mode)
            assert page.evaluate("""mode => {
                const {W}=__rr, ends=mode==='ends';
                return !!W.blocks.active===ends && W.blocks.facade.visible!==ends &&
                    W.colliders.some(o=>o.crossroads)===ends &&
                    new Set(W.colliders).size===W.colliders.length &&
                    Array.from(W.grid.values()).every(row=>new Set(row).size===row.length &&
                        row.every(c=>!c.crossroads || ends));
            }""", mode), "Wrong street or duplicate collision on " + mode
        guest.wait_for_function("__rr.G.player.team === 1 && __rr.G.player.def.id === 'doris'")
        z = guest.evaluate("__rr.G.player.z")
        guest.keyboard.down("w")
        try:
            guest.wait_for_function("z => __rr.G.player.z > z + 1", arg=z)
            host.wait_for_function("z => __rr.G.heroes.some(h => h.remote && h.z > z + 1)", arg=z)
        finally:
            guest.keyboard.up("w")

    def results():
        for page in (host, guest):
            page.wait_for_selector("#end")
        if {page.evaluate("__rr.G.won") for page in (host, guest)} != {True, False}:
            raise AssertionError("Expected a winner and a loser on opposite sides")

    def switch(mode):
        guest.click("#again")
        host.click("#again")
        host.click(f'#lb-mode [data-mode="{mode}"]')
        guest.wait_for_function("mode => __rr.NET.cfg.mode === mode", arg=mode)
        start(mode)

    start("ends")
    guest.keyboard.press("c")
    guest.mouse.down(button="right")
    host.wait_for_function("__rr.G.heroes.some(h=>h.remote && h.throwSide===-1 && h.focused)")
    guest.mouse.up(button="right")
    guest.keyboard.press("c")
    host.wait_for_function("__rr.G.heroes.some(h=>h.remote && h.throwSide===1 && !h.focused)")
    print("Ends map, cover, shoulder swap and guest focus replication passed", flush=True)
    guest.evaluate("""() => {
        for (let i=0;i<2;i++){
            window.dispatchEvent(new KeyboardEvent('keydown',{code:'KeyD'}));
            window.dispatchEvent(new KeyboardEvent('keyup',{code:'KeyD'}));
        }
    }""")
    host.wait_for_function("__rr.G.heroes.some(h => h.remote && h.dodgeCd > 0)")
    guest.wait_for_function("__rr.G.player.dodgeCd > 0")
    # Stage a win at the junction. Let both browsers see the moving objective.
    host.evaluate("""() => {
        const {G} = __rr;
        G.heroes.forEach((h,i) => {
            if(!h.remote) {h.x=i%3-1; h.z=h.team===0 ? 2 : -23;}
        });
        G.route.progress[0]=7.99;
    }""")
    guest.wait_for_function("__rr.G.route.phase==='shop' && __rr.G.zones[1].z===-34")
    host.evaluate("""() => {
        const {G}=__rr;
        for(const h of G.heroes) if(!h.remote) h.z=h.team===0 ? -34 : -4;
        G.route.progress[0]=4.99;
    }""")
    guest.wait_for_function("__rr.G.route.saved[0]===5")
    host.evaluate("__rr.G.route.until = __rr.G.time")
    guest.wait_for_function("__rr.G.route.phase==='mid' && __rr.G.zones[1].z===0")
    host.evaluate("""() => {
        const {G}=__rr;
        for(const h of G.heroes) if(!h.remote) h.z=h.team===0 ? 1 : -28;
        G.route.progress[0]=7.99;
    }""")
    guest.wait_for_function("__rr.G.route.phase==='shop' && __rr.G.route.progress[0]===5")
    host.evaluate("""() => {
        const {G}=__rr;
        for(const h of G.heroes) if(!h.remote) h.z=h.team===0 ? -34 : -5;
        G.route.progress[0]=9.99;
    }""")
    results()
    assert host.evaluate("__rr.G.won")
    print("Ends dodge, push, checkpoint, defence, second push and shop win passed",flush=True)

    switch("trolley")
    host.evaluate("""() => {
        const {G}=__rr;
        G.heroes.forEach((h,i)=>{if(!h.remote){h.x=i%3-1;h.z=h.team===0?0:-25;}});
    }""")
    guest.wait_for_function("__rr.G.route.cart<-.45 && __rr.G.zones[1].z<-.4")
    host.evaluate("""() => {
        const {G}=__rr;
        for (const h of G.heroes) if(!h.remote) h.z=h.team===1 ? 0 : 22;
    }""")
    guest.wait_for_function("__rr.G.route.cart>.05")
    host.evaluate("""() => {
        const {G}=__rr;
        G.route.cart=G.zones[1].z=33.96;
        for(const h of G.heroes) if(!h.remote) h.z=h.team===1 ? 33 : -12;
    }""")
    results()
    assert guest.evaluate("__rr.G.won && __rr.G.route.cart===34")
    print("Trolley direction, reversal, guest distance and delivery passed",flush=True)

    switch("crown")
    host.evaluate("""() => {
        const {G}=__rr;
        for (const h of G.heroes) if(!h.remote) h.z=h===G.player ? 0 : 20;
        G.player.x=0;
    }""")
    guest.wait_for_function("__rr.G.route.carrier===__rr.G.heroes[0].id")
    host.evaluate("__rr.G.player.alive=false; __rr.G.player.respawnT=3")
    guest.wait_for_function("__rr.G.route.carrier===-1 && __rr.G.route.returnAt>0")
    host.evaluate("""() => {
        const {G}=__rr;
        const runner=G.heroes.find(h=>h.team===1&&!h.remote);
        runner.x=runner.z=0;G.route.deliveries[1]=2;
    }""")
    guest.wait_for_function("__rr.G.route.carrier!==-1 && __rr.G.route.deliveries[1]===2")
    host.evaluate("""() => {
        const {G}=__rr;
        const h=G.heroes.find(u=>u.id===G.route.carrier);h.x=0;h.z=34;
    }""")
    results()
    assert guest.evaluate("__rr.G.won && __rr.G.route.deliveries[1]===3")
    print("Crown pickup, drop, steal, third delivery and guest victory passed",flush=True)

    switch("king")
    for page in (host, guest):
        assert page.evaluate("""[0,1].every(t => __rr.G.heroes.filter(h => h.team === t).length === 3)""")

    # Stage a numerical advantage using the host's fighters. Let live ticks
    # resolve occupancy and scoring and send both to the other browser.
    host.evaluate("""() => {
        const {G} = __rr;
        G.heroes.forEach((h,i) => {
            if (h.remote) return;
            h.x = (i % 3 - 1) * 3;
            h.z = h.team === 0 ? 2 : -24;
        });
        G.held = [14, 3];
    }""")
    guest.wait_for_function("""() => {
        const {G} = __rr, z = G.zones[1];
        return z.p0 > z.p1 && z.owner === 0 && G.held[0] > 14 && G.held[1] >= 3;
    }""")
    # The same leading crew must appear as "them" on the guest's HUD.
    guest.wait_for_function("""() => +document.querySelector('#k-them b').textContent >= 14
        && +document.querySelector('#k-us b').textContent < 14""")
    host.evaluate("__rr.G.time = 90.1")
    results()
    assert host.evaluate("__rr.G.won") and not guest.evaluate("__rr.G.won")
    print("King 3v3, guest movement, circle minority, score replication and result passed", flush=True)

    guest.click("#again")
    host.click("#again")
    host.click('#lb-mode [data-mode="war"]')
    expect(guest.locator("#lb-rules")).to_contain_text("Turf War", timeout=TIMEOUT)
    start("war")
    # Advance the clock. The simulation decides the result in overtime.
    host.evaluate("__rr.G.time = 360.1")
    guest.wait_for_function("__rr.G.time >= 360")
    host.evaluate("__rr.G.time = 420.1")
    results()
    guest.click("#again")
    host.click("#again")
    guest.wait_for_selector("#lobby")
    host.close()
    guest.wait_for_selector("#mp")
    expect(guest.locator("#mp-status")).to_contain_text("room has closed")
    print("Turf War rematch, guest movement, overtime, result and host disconnect passed", flush=True)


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
