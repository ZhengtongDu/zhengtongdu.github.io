import argparse
from collections import Counter
from time import monotonic
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright


ENTRIES = {
    "alphaspire": ("spire", "AlphaSpire", ".art"),
    "alphabalatro": ("balatro", "AlphaBalatro", ".art"),
    "one-take-lab": ("take", "one-take lab", ".reel"),
}


def check(browser, args, zh):
    touch = zh
    viewport = {"width": 390, "height": 844} if touch else {"width": 1440, "height": 900}
    context = browser.new_context(viewport=viewport, reduced_motion="no-preference", has_touch=touch)
    page = context.new_page()
    page.set_default_navigation_timeout(75000)
    page.set_default_timeout(18000)
    root = urljoin(args.base, "zh/" if zh else "")
    errors, navs, requests = [], [], []
    page.on("pageerror", lambda e: errors.append(str(e)))
    page.on("console", lambda m: errors.append(m.text[:200])
            if m.type == "error" or m.text.startswith(("Entrance animation", "Cannot run the transition")) else None)
    page.on("response", lambda r: errors.append([r.url, r.status]) if r.status >= 400 else None)
    page.on("request", lambda r: navs.append(r.url) if r.is_navigation_request() else None)
    page.on("request", lambda r: requests.append(urlsplit(r.url).path) if "/one-take-lab/" in r.url else None)
    page.on("request", lambda r: errors.append(r.url) if r.url.startswith("http") and
            (urlsplit(r.url).netloc != urlsplit(args.base).netloc or
             (args.games_only and "/one-take-lab/" in r.url)) else None)
    overlay = page.locator("dialog.entrance")
    page.goto(root + "#interests")
    page.evaluate("document.fonts.ready")
    expect(page.locator(".mast .motion")).to_have_attribute("aria-pressed", "false")
    assert not requests, requests

    def choose(slug, mode):
        name, title, region = ENTRIES[slug]
        requests.clear()
        navs.clear()
        parallel = name == "take" and mode != "paused"
        item = page.locator("#" + slug)
        item.evaluate("el=>el.scrollIntoView({block:'center',behavior:'instant'})")
        page.wait_for_timeout(320)
        link = item.get_by_role("link", name=title, exact=True)
        destination = urljoin(args.base if name == "take" else root, slug + "/")
        assert link.evaluate("el=>el.href") == destination
        drawing = item.locator(region)
        box = drawing.bounding_box()
        x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
        assert link.evaluate("(a,[x,y])=>a.contains(document.elementFromPoint(x,y))", [x, y])
        page.mouse.move(x - 30, y)
        page.mouse.move(x + 30, y, steps=5)
        expect(overlay).to_have_count(0)
        assert not requests, requests
        before = page.url
        home_title = page.title()
        start = monotonic()
        if mode == "keyboard":
            link.focus()
            page.keyboard.press("Enter")
        elif touch:
            page.touchscreen.tap(x, y)
        else:
            page.mouse.click(x, y)
        if mode != "paused":
            scene = page.locator("dialog.entrance-" + name + "[open]")
            expect(scene).to_be_visible(timeout=1800)
            expect(scene.locator("canvas")).to_have_count(2)
            skip = scene.get_by_role("button", name="跳过" if zh else "Skip")
            expect(skip).to_be_in_viewport(ratio=1)
            if parallel:
                pending = scene.locator("iframe")
                expect(pending).to_have_count(1)
                assert pending.evaluate("el=>el.inert && getComputedStyle(el).opacity==='0'")
                player = pending.element_handle().content_frame()
                assert player != page.main_frame
            assert page.url == before
            page.wait_for_timeout(300)
            assert navs == ([destination] if parallel else []), navs
            assert page.evaluate("""() => {
                const box=document.querySelector('dialog[open]').getBoundingClientRect();
                return box.width>=innerWidth-1 && box.height>=innerHeight-1;
            }""")
            if mode == "full":
                page.wait_for_timeout(1400)
                expect(scene).to_be_visible()
                assert page.url == before
                if parallel:
                    assert len([p for p in requests if p.endswith(".bin")]) == 2, requests
                else:
                    assert not navs, navs
            elif mode == "keyboard":
                page.keyboard.press("Escape")
            elif mode == "skip":
                if touch:
                    skip.tap()
                else:
                    skip.click()
        page.wait_for_url(destination, wait_until="commit")
        seconds = monotonic() - start
        assert navs == [destination], navs
        if mode == "full":
            assert seconds >= 4.0, seconds
        elif urlsplit(root).hostname == "127.0.0.1":
            assert seconds < 3.5, seconds
        if name == "take":
            if parallel:
                visible = page.locator(".lab-player iframe.loaded")
                expect(visible).to_be_in_viewport(ratio=1)
                assert visible.element_handle().content_frame() == player
                assert visible.evaluate("el=>!el.inert && getComputedStyle(el).opacity==='1'")
                assert player.url == destination
            else:
                player = page.main_frame
                expect(page.locator("iframe")).to_have_count(0)
            expect(player.locator("#notice")).to_have_attribute("hidden", "", timeout=60000)
            expect(player.locator("button.sound")).to_have_attribute("data-track", "")
            expect(player.locator(".clock")).to_have_text("00:00.00")
            expect(player.locator("button.play")).to_be_in_viewport()
            assert page.title() == player.title()
            assert player.locator("a.home").evaluate("a=>a.href") == root + "#one-take-lab"
            for suffix, count in [(".bin", 2), (".mp3", 4)]:
                counts = Counter(path for path in requests if path.endswith(suffix))
                assert len(counts) == count and set(counts.values()) == {1}, counts
            if parallel:
                page.keyboard.press("t")
                expect(player.locator("body")).to_have_attribute("data-mode", "triptych")
                page.keyboard.press("Escape")
                expect(visible).to_be_visible()
        else:
            assert not requests, requests
            expect(page.locator(".pager .count")).to_have_text("1 / 5")
            expect(page.locator("#title .logo")).to_be_visible()
        print("OK", "zh" if zh else "en", slug, mode, round(seconds, 2), flush=True)
        page.go_back()
        expect(page).to_have_url(before)
        expect(overlay).to_have_count(0)
        expect(page.locator("html.entering")).to_have_count(0)
        expect(page.locator(".lab-player, iframe, head base")).to_have_count(0)
        expect(page).to_have_title(home_title)
        expect(page.locator('nav a[href="#interests"]')).to_be_visible()
        if parallel and mode == "full":
            page.go_forward(wait_until="commit")
            expect(page).to_have_url(destination)
            reopened = page.frame_locator(".lab-player iframe.loaded")
            expect(reopened.locator("#notice")).to_have_attribute("hidden", "", timeout=60000)
            expect(reopened.locator(".clock")).to_have_text("00:00.00")
            back = reopened.locator("a.home")
            expect(back).to_have_attribute("target", "_top")
            if touch:
                back.tap()
            else:
                back.click()
            page.wait_for_url(root + "#one-take-lab")
            expect(page.locator("#one-take-lab")).to_be_in_viewport()
            expect(page.locator("iframe, .entrance")).to_have_count(0)

    for slug in ENTRIES:
        if args.games_only and slug == "one-take-lab":
            continue
        choose(slug, "full")
    choose("alphaspire", "skip")
    choose("alphabalatro", "keyboard")
    if not args.games_only:
        choose("one-take-lab", "skip" if touch else "keyboard")
    for slug in ["alphaspire"] if args.games_only else ["alphaspire", "one-take-lab"]:
        motion = page.locator(".motion")
        if motion.get_attribute("aria-pressed") == "false":
            motion.click()
        expect(motion).to_have_attribute("aria-pressed", "true")
        choose(slug, "paused")
    context.close()
    assert not errors, errors


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--base", default="http://127.0.0.1:8000/")
    cli.add_argument("--browser", default="chrome", choices=["chrome", "webkit", "firefox"])
    cli.add_argument("--games-only", action="store_true", help="不访问播放器或获取媒体")
    cli.add_argument("--no-webgl", action="store_true")
    args = cli.parse_args()
    if args.no_webgl and (args.browser != "chrome" or not args.games_only):
        cli.error("--no-webgl requires --browser chrome --games-only")
    with sync_playwright() as pw:
        if args.browser == "chrome":
            flags = ["--mute-audio", "--disable-webgl" if args.no_webgl else "--enable-gpu"]
            browser = pw.chromium.launch(channel="chrome", args=flags)
        else:
            browser = getattr(pw, args.browser).launch()
        try:
            for zh in (False, True):
                check(browser, args, zh)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
