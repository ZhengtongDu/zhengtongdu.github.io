import argparse
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright


def inspect_calculations(page, touch):
    def choose(button):
        if touch:
            button.tap()
        else:
            button.press("Enter")

    spire = page.locator('[data-alpha="spire"]')
    steps = spire.locator(".alpha-step")
    expect(steps).to_have_count(4)
    choose(steps.nth(1))
    expect(spire.locator(".alpha-value").nth(2)).to_have_text("0.989")
    choose(spire.locator(".alpha-hit").nth(2))
    expect(spire.locator(".alpha-say")).to_contain_text("0.989")
    choose(steps.last)
    expect(spire.locator(".alpha-value").first).to_have_text("0.923")
    expect(spire.locator(".alpha-small").first).to_contain_text("21")
    expect(spire.locator(".alpha-value").last).to_have_text("+1/7")
    balatro = page.locator('[data-alpha="balatro"]')
    steps = balatro.locator(".alpha-step")
    expect(steps).to_have_count(3)
    choose(steps.first)
    expect(balatro.locator(".alpha-score")).to_have_text("371,064")
    cards = balatro.locator(".alpha-hit")
    expect(cards).to_have_count(8)
    for i in [0, 1, 2, 3, 6]:
        choose(cards.nth(i))
    expect(balatro.locator(".alpha-card.alpha-up")).to_have_count(5)
    expect(balatro.locator(".alpha-score")).to_have_text("510,848")
    expect(balatro.locator(".alpha-change")).to_have_text("+139,784")
    choose(balatro.locator(".alpha-main"))
    expect(balatro.locator(".alpha-score")).to_have_text("371,064")


def check_site(browser, base, touch, js):
    context = browser.new_context(
        viewport={"width": 390, "height": 844} if touch else {"width": 1366, "height": 850},
        locale="zh-CN", reduced_motion="reduce", has_touch=touch, java_script_enabled=js,
    )
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda res: errors.append((res.status, res.url)) if res.status >= 400 else None)
    page.on("request", lambda req: errors.append(req.url) if urlsplit(req.url).netloc != urlsplit(base).netloc else None)
    page.set_default_timeout(10000)
    page.set_default_navigation_timeout(45000)
    page.goto(base)
    expect(page.locator("html")).to_have_attribute("lang", "en")
    page.locator('nav a[href="#projects"]').click()
    expect(page).to_have_url(urljoin(base, "#projects"))
    expect(page.locator("#projects")).to_be_in_viewport()
    if js:
        expect(page.locator("[data-alpha-ready]")).to_have_count(2)
        expect(page.locator(".motion")).to_have_attribute("aria-pressed", "true")
        inspect_calculations(page, touch)
        page.locator(".theme").click()
        expect(page.locator("html")).to_have_attribute("data-theme", "light")
        page.locator('nav a[href="#projects"]').click()
        page.locator(".language").click()
        expect(page).to_have_url(urljoin(base, "zh/#projects"))
        expect(page.locator("html")).to_have_attribute("data-theme", "light")
        inspect_calculations(page, touch)
    for prefix, lang, opposite in [("", "en", "zh/"), ("zh/", "zh-Hans", "")]:
        for project, rate in [("alphaspire", "20.02%"), ("alphabalatro", "0.10%")]:
            page.goto(urljoin(base, prefix + "#projects"))
            entry = page.locator("#" + project)
            expect(entry.locator(".project-rate strong")).to_have_text(rate)
            entry.locator("h3 a").click()
            page.wait_for_url(urljoin(base, prefix + project + "/"))
            expect(page.locator("html")).to_have_attribute("lang", lang)
            expect(page.locator(".win-rate")).to_have_text(rate)
            expect(page.locator(".boards a")).to_have_count(2)
            expect(page.locator("h1")).to_be_visible()
            expect(page.locator(".alpha-stage")).to_have_count(1 if js else 0)
            page.locator(".language").click()
            page.wait_for_url(urljoin(base, opposite + project + "/"))
            expect(page.locator(".win-rate")).to_have_text(rate)
            page.locator(".back").click()
            page.wait_for_url(urljoin(base, opposite + "#projects"))
            expect(page.locator("#projects")).to_be_in_viewport()
    context.close()
    assert not errors, errors
    print("OK", base, "touch" if touch else "desktop", "JS" if js else "HTML", flush=True)


def check_playback(browser, base):
    page = browser.new_page(viewport={"width": 1440, "height": 920}, reduced_motion="no-preference")
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    spire = page.locator("#alphaspire .alpha-main")
    balatro = page.locator("#alphabalatro .alpha-main")

    def open_section(path):
        page.goto(urljoin(base, path))
        page.evaluate("document.fonts.ready")
        page.wait_for_function("""() => {
            const target = document.querySelector(location.hash);
            const margin = parseFloat(getComputedStyle(target).scrollMarginTop);
            return Math.abs(target.getBoundingClientRect().top - margin) < 1;
        }""")
        # 连续测试两个锚点前，等待上一段滚动的最后一帧。
        page.evaluate("new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)))")

    for prefix, paused, running in [("", "Play", "Pause"), ("zh/", "播放", "暂停")]:
        open_section(prefix + "#projects")
        expect(spire).to_be_in_viewport(ratio=1)
        expect(balatro).to_be_in_viewport(ratio=1)
        expect(spire).to_have_attribute("title", running)
        expect(balatro).to_have_attribute("title", paused)
        if prefix:
            balatro.evaluate("el => el.scrollIntoView({block:'start', behavior:'instant'})")
            # 关闭 WebGL 的主页更短，滚至页尾时仍能看到图的下方。
            expect(page.locator("#alphabalatro .alpha-stage")).not_to_be_in_viewport(ratio=.5)
        balatro.click()
        expect(page.locator("#alphabalatro .alpha-stage")).to_be_in_viewport(ratio=.95)
        expect(spire).to_have_attribute("title", paused)
        expect(balatro).to_have_attribute("title", running)
    page.set_viewport_size({"width": 390, "height": 844})
    for project, active, other in [("alphaspire", spire, balatro), ("alphabalatro", balatro, spire)]:
        open_section("zh/#" + project)
        expect(active).to_be_in_viewport()
        expect(active).to_have_attribute("title", "暂停")
        expect(other).to_have_attribute("title", "播放")
    open_section("#example")
    expect(page.locator("#example .playbar")).to_be_in_viewport(ratio=1)
    assert page.locator("#example .playbar").bounding_box()["y"] >= page.locator(".mast").bounding_box()["height"]
    page.close()
    assert not errors, errors
    print("OK", base, "automatic playback and switching", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000/")
    parser.add_argument("--browser", choices=["chrome", "chromium", "webkit", "firefox"], default="chromium")
    parser.add_argument("--no-webgl", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as p:
        if args.browser in ("chrome", "chromium"):
            browser = p.chromium.launch(channel="chrome" if args.browser == "chrome" else None,
                                        args=["--disable-webgl"] if args.no_webgl else [])
        else:
            if args.no_webgl:
                parser.error("--no-webgl requires Chrome or Chromium")
            browser = getattr(p, args.browser).launch()
        base = args.base.rstrip("/") + "/"
        check_playback(browser, base)
        for touch, js in [(False, True), (True, True), (False, False)]:
            check_site(browser, base, touch, js)
        browser.close()


if __name__ == "__main__":
    main()
