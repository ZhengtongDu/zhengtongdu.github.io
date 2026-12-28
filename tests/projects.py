import argparse
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright


PROJECTS = {
    "alphaspire": ("20.02%", ["tower", "paths", "shield", "windows", "camp"]),
    "alphabalatro": ("0.10%", ["fan", "board", "hand", "chips", "shuffle"]),
}


def open_section(page, url):
    page.goto(url)
    page.evaluate("document.fonts.ready")
    # 浏览器展开详情并滚动后，检查播放控件完整可用。无 WebGL 时研究简介会一同显示。
    expect(page.locator("#example.ready .playbar")).to_be_in_viewport(ratio=1)
    page.evaluate("""() => new Promise((resolve, reject) => {
        const deadline = performance.now() + 6000;
        let still = 0, previous = scrollY;
        function sample() {
            still = scrollY === previous ? still + 1 : 0;
            previous = scrollY;
            if (still >= 5) resolve();
            else if (performance.now() > deadline) reject(new Error("Scrolling did not finish"));
            else requestAnimationFrame(sample);
        }
        requestAnimationFrame(sample);
    })""")


def check_slide(page, index):
    # 同时检查页码、网址和滚动位置，避免翻页后画面仍停在前一页。
    slide = page.locator(".deck .slide").nth(index)
    dots = page.locator(".stops a")
    expect(dots.nth(index)).to_have_attribute("aria-current", "page")
    expect(page.locator(".pager .count")).to_have_text(f"{index + 1} / {dots.count()}")
    page.wait_for_function("""index => {
        const deck = document.querySelector('.deck');
        const slide = deck.querySelectorAll('.slide')[index];
        return Math.abs(deck.scrollLeft - index * deck.clientWidth) < 2 &&
               Math.abs(deck.getBoundingClientRect().left - slide.getBoundingClientRect().left) < 2;
    }""", arg=index, timeout=6000)
    if index:
        assert urlsplit(page.url).fragment == slide.get_attribute("id"), page.url
    else:
        assert not urlsplit(page.url).fragment
    expect(slide).to_be_in_viewport(ratio=.95)
    expect(page.locator(".slide:not([inert])")).to_have_count(1)
    expect(slide).to_have_attribute("tabindex", "0")
    assert not slide.evaluate("s => s.inert")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")


def check_project(page, base, prefix, slug, touch, js):
    rate, scenes = PROJECTS[slug]
    project = urljoin(base, prefix + slug + "/")
    page.wait_for_url(project)
    expect(page.locator("html")).to_have_attribute("lang", "zh-Hans" if prefix else "en")
    expect(page.locator("h1")).to_be_visible()
    expect(page.locator(".win-rate")).to_have_text(rate)
    expect(page.locator(".boards a")).to_have_count(2)
    expect(page.locator(".slide").first.locator(".logo")).to_be_visible()
    expect(page.locator(".slide").nth(3).locator("time")).to_have_attribute("datetime", "2026-12-27")
    if slug == "alphabalatro":
        check_card_logo(page)
        for number in ("371,064", "139,784", "510,848"):
            expect(page.locator("#last-hand")).to_contain_text(number)
    else:
        expect(page.locator("#summit")).to_contain_text("205")
    slides = page.locator(".deck .slide")
    expect(slides).to_have_count(len(scenes))
    assert page.locator("[data-art]").evaluate_all("els => els.map(e => e.dataset.art)") == scenes
    if not js:
        expect(page.locator(".pager")).to_be_hidden()
        expect(page.locator(".win-rate")).to_be_visible()
        expect(page.locator(".boards a").first).to_be_visible()
        assert slides.last.bounding_box()["y"] > slides.first.bounding_box()["y"]
        return

    expect(page.locator(".drawn > .game-field")).to_be_visible()
    expect(page.locator(".stops a")).to_have_count(len(scenes))
    check_slide(page, 0)
    expect(page.locator(".prev")).to_have_attribute("aria-disabled", "true")
    for i in range(1, len(scenes)):
        if touch:
            page.locator(".next").tap()
        else:
            page.keyboard.press("ArrowRight")
        check_slide(page, i)
        action = slides.nth(i).locator("button.act")
        if action.count():
            action.tap() if touch else action.click()
            check_slide(page, i)
    expect(page.locator(".next")).to_have_attribute("aria-disabled", "true")
    if touch:
        page.locator(".prev").tap()
    else:
        page.keyboard.press("ArrowLeft")
    check_slide(page, 3)
    expect(page.locator(".win-rate")).to_be_in_viewport()
    anchor = urlsplit(page.url).fragment
    page.locator(".language").click()
    other = "" if prefix else "zh/"
    page.wait_for_url(urljoin(base, other + slug + "/#" + anchor))
    check_slide(page, 3)
    expect(page.locator(".win-rate")).to_have_text(rate)
    expect(page.locator("html")).to_have_attribute("data-theme", "light")
    page.locator(".stops a").nth(1).click()
    check_slide(page, 1)
    page.keyboard.press("End")
    check_slide(page, 4)
    page.keyboard.press("Home")
    check_slide(page, 0)
    page.locator(".back").click()
    page.wait_for_url(urljoin(base, other + "#projects"))
    expect(page.locator("#projects")).to_be_in_viewport()


def exercise(browser, base, touch, js):
    viewport = {"width": 390, "height": 844} if touch else {"width": 1440, "height": 920}
    context = browser.new_context(viewport=viewport, locale="zh-CN", reduced_motion="reduce",
                                  has_touch=touch, java_script_enabled=js)
    page = context.new_page()
    errors = []
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("response", lambda res: errors.append((res.status, res.url)) if res.status >= 400 else None)
    page.on("request", lambda req: errors.append(req.url) if urlsplit(req.url).netloc != urlsplit(base).netloc else None)
    page.set_default_timeout(10000)
    page.set_default_navigation_timeout(45000)
    page.goto(base)
    expect(page.locator("html")).to_have_attribute("lang", "en")
    nav = page.locator(".mast nav")
    expect(nav.locator("a")).to_have_count(4)
    interests = nav.locator('a[href="#interests"]')
    expect(interests).to_have_text("Interests")
    expect(nav.locator('a[href="#projects"],a[href="#one-take-lab"]')).to_have_count(0)
    interests.click()
    expect(page).to_have_url(base + "#interests")
    expect(page.locator("#interests #projects")).to_have_count(1)
    expect(page.locator("#interests #one-take-lab")).to_have_count(1)
    expect(page.locator("#projects")).to_be_in_viewport()
    if js:
        expect(interests).to_have_attribute("aria-current", "true")
        expect(page.locator("#projects .game-field")).to_have_count(2)
        expect(page.locator(".motion")).to_have_attribute("aria-pressed", "true")
        page.locator(".theme").click()
        expect(page.locator("html")).to_have_attribute("data-theme", "light")
        page.goto(base + "#projects")
        page.locator(".language").click()
        page.wait_for_url(base + "zh/#projects")
        expect(interests).to_have_text("兴趣")
    for prefix in ["", "zh/"]:
        for slug, (rate, _) in PROJECTS.items():
            page.goto(base + prefix + "#projects")
            entry = page.locator("#" + slug)
            expect(entry.locator(".project-rate")).to_contain_text(rate)
            entry.scroll_into_view_if_needed()
            picture = entry.locator(".art").bounding_box()
            logo = entry.locator("h3 .logo").bounding_box()
            assert logo["y"] >= picture["y"] + picture["height"] - 1, (slug, picture, logo)
            if js:
                expect(entry.locator("canvas.game-field")).to_be_visible()
                expect(page.locator(f"#{slug}.drawn, #{slug} .drawn")).to_have_count(1)
            link = entry.locator("h3 a")
            if touch:
                link.tap()
            elif js:
                # 点击粒子画面本身，验证不同浏览器中的链接覆盖范围。
                area = entry.locator(".art")
                area.scroll_into_view_if_needed()
                box = area.bounding_box()
                page.mouse.click(box["x"] + box["width"]/2, box["y"] + box["height"]/2)
            else:
                link.click()
            check_project(page, base, prefix, slug, touch, js)
    if js:
        page.emulate_media(reduced_motion="no-preference")
        open_section(page, base + "#example")
        expect(page.locator("#example .playbar")).to_be_in_viewport(ratio=1)
        assert page.locator("#example .playbar").bounding_box()["y"] >= page.locator(".mast").bounding_box()["height"]
    context.close()
    assert not errors, errors
    print("OK", base, "touch" if touch else "desktop", "JS" if js else "HTML", flush=True)


def check_card_logo(page):
    picture = page.locator("#title .art").bounding_box()
    logo = page.locator("#title .logo").bounding_box()
    assert picture["height"] > 0 and logo["y"] >= picture["y"] + picture["height"] - 1, (picture, logo)
    assert abs((picture["x"] + picture["width"] / 2) - (logo["x"] + logo["width"] / 2)) < 2, (picture, logo)


def check_compact(browser, base):
    # 横屏与窄屏的封面应当完整，长页面可以用键盘读到底部。
    page = browser.new_page(reduced_motion="reduce", viewport={"width": 320, "height": 568})
    errors = []
    page.on("pageerror", lambda exc: errors.append(str(exc)))
    for slug in PROJECTS:
        page.goto(urljoin(base, slug + "/"))
        page.evaluate("document.fonts.ready")
        check_slide(page, 0)
        for width, height in [(320, 568), (568, 320), (667, 375), (844, 390), (1280, 720), (390, 844)]:
            page.set_viewport_size({"width": width, "height": height})
            expect(page.locator("#title .copy p.small")).to_be_in_viewport(ratio=.99)
            expect(page.locator("#title .logo")).to_be_in_viewport(ratio=.99)
            if slug == "alphabalatro":
                check_card_logo(page)
        page.set_viewport_size({"width": 568, "height": 320})
        page.locator("#title").focus()
        page.keyboard.press("End")
        check_slide(page, 4)
        last = page.locator(".slide").last
        expect(last).to_be_focused()
        for _ in range(4):
            page.keyboard.press("PageDown")
            page.wait_for_timeout(300)
            if last.evaluate("s => s.scrollHeight - s.scrollTop - s.clientHeight < 2"):
                break
        expect(last.locator(".onward a").first).to_be_in_viewport(ratio=.95)
        page.keyboard.press("ArrowLeft")
        check_slide(page, 3)
        expect(page.locator(".slide").nth(3)).to_be_focused()
        page.wait_for_function("() => document.querySelector('.slide:last-child').scrollTop < 1", timeout=3000)
        page.keyboard.press("ArrowRight")
        check_slide(page, 4)
        assert last.evaluate("s => s.scrollTop < 1")
    page.close()
    assert not errors, errors
    print("OK", base, "compact screens and keyboard", flush=True)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--base", default="http://127.0.0.1:8000/")
    parser.add_argument("--browser", choices=["chrome", "chromium", "webkit", "firefox"], default="chromium")
    parser.add_argument("--no-webgl", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as p:
        if args.browser in ("chrome", "chromium"):
            browser = p.chromium.launch(channel="chrome" if args.browser == "chrome" else None,
                                        args=["--mute-audio", "--disable-webgl" if args.no_webgl else "--enable-gpu"])
        else:
            if args.no_webgl:
                parser.error("--no-webgl requires Chrome or Chromium")
            browser = getattr(p, args.browser).launch()
        for touch, js in [(False, True), (True, True), (False, False)]:
            exercise(browser, args.base.rstrip("/") + "/", touch, js)
        check_compact(browser, args.base.rstrip("/") + "/")
        browser.close()


if __name__ == "__main__":
    main()
