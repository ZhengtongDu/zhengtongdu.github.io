import argparse
import re
from collections import Counter
from urllib.parse import urljoin, urlsplit

from playwright.sync_api import expect, sync_playwright


def review(browser, base, mobile, muted_playback, home_only):
    viewport = {"width": 390, "height": 844} if mobile else {"width": 1440, "height": 900}
    context = browser.new_context(viewport=viewport, has_touch=mobile, reduced_motion="reduce")
    page = context.new_page()
    page.set_default_timeout(12000)
    page.set_default_navigation_timeout(90000)
    requests, errors = [], []
    # 在音源启动前将测试页面的输出接到零增益节点，不更改作品与设备的设置。
    page.add_init_script("""document.addEventListener('one-take-output', event => {
        const bus = event.detail;
        bus.disconnect();
        const quiet = new GainNode(bus.context, {gain: 0});
        window.speakerMonitor = bus.context.createAnalyser();
        bus.connect(quiet).connect(window.speakerMonitor).connect(bus.context.destination);
    }, {capture:true});""")
    page.on("pageerror", lambda err: errors.append(str(err)))
    page.on("request", lambda req: requests.append(req.url) if req.url.startswith("http") else None)
    page.on("requestfailed", lambda req: errors.append([req.url, req.failure]))
    page.on("response", lambda res: errors.append([res.status, res.url]) if res.status >= 400 else None)

    def choose(target):
        if mobile:
            target.tap()
        else:
            target.click()

    # 从另一种语言的同一节进入，检查返回入口能否保留来访语言。
    start, dest = ("", "zh/") if mobile else ("zh/", "")
    section = "#one-take-lab"
    home = urljoin(base, dest) + section
    page.goto(urljoin(base, start) + section)
    expect(page.locator(section)).to_be_in_viewport()
    # 等待邻近的游戏插图完成懒加载，避免跨页时浏览器取消进行中的请求。
    page.wait_for_load_state("networkidle")
    choose(page.locator("a.language"))
    page.wait_for_url(home)
    expect(page.locator(section)).to_be_in_viewport()
    page.wait_for_load_state("networkidle")
    assert not any("/one-take-lab/" in urlsplit(url).path for url in requests)
    lang = "zh" if mobile else "en"
    gallery = urljoin(base, "one-take-lab/")
    link = page.locator('#interests #one-take-lab a[href^="/one-take-lab/"]')
    expect(link).to_have_count(1)
    expect(link).to_have_accessible_name("one-take lab")
    umbrella = page.locator('.mast nav a[href="#interests"]')
    expect(umbrella).to_have_text("兴趣" if mobile else "Interests")
    expect(umbrella).to_have_attribute("aria-current", "true")
    if home_only:
        assert not errors, errors
        print("OK", home, viewport, "homepage", flush=True)
        context.close()
        return
    if mobile:
        choose(link)
    else:
        # 用图上的一点验证点击区域，键盘用户可以直接访问标题链接。
        drawing = page.locator(section + ' [data-figure="film"]')
        drawing.scroll_into_view_if_needed()
        box = drawing.bounding_box()
        page.mouse.click(box["x"] + box["width"] / 2, box["y"] + box["height"] / 2)
    page.wait_for_url(gallery + ("?lang=zh" if mobile else ""))
    expect(page.locator("html")).to_have_attribute("lang", "zh-CN" if mobile else "en")
    expect(page.locator(".gallery-title a")).to_have_count(3)
    assert not any(urlsplit(req).path.endswith((".mp3", ".bin")) for req in requests)

    def open_film(study, title):
        video = {"pocari": "0_7cHOdS-wg", "wall": "m86ae_e_ptU", "love": "gz9BRl7DVSM"}[study]
        source = "https://www.youtube.com/watch?v=" + video
        entry = page.locator('.gallery-title a[href*="/' + study + '/"]')
        expect(entry).to_have_text(title)
        choose(page.locator('[data-lab-credits="' + study + '"]'))
        details = page.locator("#lab-credits[open]")
        expect(details.locator("h3")).to_have_text(title)
        expect(details.locator('a[href^="mailto:zhengtongdu@zju.edu.cn"]')).to_have_count(1)
        assert details.locator('a[target="_blank"]').count() >= 3
        expect(details.locator(".lab-sources a").first).to_have_attribute("href", source)
        choose(details.locator("button"))
        choose(entry)
        page.wait_for_url(gallery + study + "/?lang=" + lang)
        page.wait_for_function("() => window.labClock && window.labLOD?.active > 0", timeout=60000)
        expect(page.locator(".lab-name h1")).to_have_text(title)
        compare = page.locator("header a#compare")
        expect(compare).to_be_visible()
        expect(compare).to_have_attribute("href", source)
        expect(compare).to_have_attribute("target", "_blank")
        expect(compare).to_have_accessible_name(re.compile("YouTube"))
        assert page.evaluate("() => !window.labClock().playing && window.labLOD.active <= window.labLOD.full")
        choose(page.locator({"pocari":"#drawer-open", "wall":"#config", "love":"#settings"}[study]))
        expect(page.locator(".lab-geometry b")).to_be_visible()
        assert page.locator(".lab-geometry span").inner_text().startswith("动态 LOD" if mobile else "Dynamic LOD")
        page.keyboard.press("Escape")
        expect(page.locator(".lab-geometry")).to_be_hidden()
        choose(page.locator("button[data-lab-credits]"))
        expect(details.locator("h3")).to_have_text(title)
        removal = details.locator(".lab-mail").get_attribute("href")
        assert removal.startswith("mailto:zhengtongdu@zju.edu.cn?subject=") and study + "%2F" in removal
        choose(details.locator("button"))
        initial = page.evaluate("window.labClock()")
        for language in (["en", "zh"] if mobile else ["zh", "en"]):
            choose(page.locator('[data-lab-language="' + language + '"]'))
            expect(page.locator("html")).to_have_attribute("lang", "zh-CN" if language == "zh" else "en")
            assert page.evaluate("window.labClock()") == initial

    def return_to_gallery():
        choose(page.locator(".lab-name a.lab-brand"))
        page.wait_for_url(gallery + "?lang=" + lang)
        expect(page.locator(".gallery-title a")).to_have_count(3)

    for slug, title in [("wall", "The Writing’s on the Wall"), ("love", "Love")]:
        open_film(slug, title)
        expect(page.locator("#lab-sound")).to_have_attribute("aria-pressed", "true")
        expect(page.locator(".lab-cue button")).to_be_visible()
        assert page.evaluate("() => document.getElementById('lab-audio').paused")
        page.keyboard.press("w")
        page.wait_for_function("() => (window.studio?.status.mode ?? window.study().view) === 'stage'")
        assert page.evaluate("() => !window.labClock().playing && document.getElementById('lab-audio').paused")
        return_to_gallery()

    open_film("pocari", "ポカリ青ダンス 魂の叫び")
    page.locator("#notice[hidden], #notice-retry:not([hidden])").first.wait_for(state="attached", timeout=120000)
    expect(page.locator("#notice")).to_be_hidden()
    assert page.evaluate("() => !window.labClock().loop")
    expect(page.locator('#watch option[value="student-b1"]')).to_have_count(1)

    sound = page.locator("button.sound")
    play = page.locator("button.play")
    cast = page.locator(".cast-items button")
    expect(sound).to_have_attribute("data-state", "on", timeout=60000)
    expect(sound).to_have_attribute("data-wanted", "mix")
    expect(sound).to_have_attribute("data-track", "")
    def selected_audio():
        return [urlsplit(req).path.rsplit("/", 1)[1].split("-")[0] for req in requests if urlsplit(req).path.endswith(".mp3")]

    assert selected_audio() == ["mix"], selected_audio()
    assert page.evaluate("""() => {
        const entries = performance.getEntriesByType('resource');
        const model = entries.filter(item => item.name.endsWith('.bin'));
        const mix = entries.find(item => item.name.includes('/audio/mix-'));
        return model.length === 2 && mix && model.every(item => item.responseEnd <= mix.startTime);
    }""")
    expect(cast).to_have_count(4)
    for item in [play, sound, *cast.all()]:
        expect(item).to_be_in_viewport(ratio=1)
    # Chrome 只在浏览器已启用静音输出时播放，其余浏览器全程暂停。
    if muted_playback:
        choose(play)
        expect(sound).to_have_attribute("data-track", "mix")
        page.wait_for_function("() => Number(document.querySelector('.lane').getAttribute('aria-valuenow')) > 0.3")

    def verify(track):
        expect(sound).to_have_attribute("data-wanted", track)
        expect(sound).to_have_attribute("data-state", "on", timeout=60000)
        expect(sound).to_have_attribute("data-track", track if muted_playback else "")

    for index, track in [(1, "A"), (2, "B"), (3, "C"), (0, "mix")]:
        choose(cast.nth(index))
        verify(track)
        assert selected_audio() == ["mix", "A", "B", "C"][:index + 1 if index else 4], selected_audio()
    page.keyboard.press("t")
    for index, track in enumerate("ABC"):
        choose(page.locator(".film:visible .gate").nth(index))
        verify(track)
    page.keyboard.press("1")
    verify("A")
    if muted_playback:
        choose(play)
    expect(sound).to_have_attribute("data-track", "")
    choose(cast.nth(2))
    expect(sound).to_have_attribute("data-wanted", "B")
    if muted_playback:
        choose(play)
    verify("B")
    choose(cast.first)
    verify("mix")
    if muted_playback:
        assert page.evaluate("""() => {
            const signal = new Float32Array(window.speakerMonitor.fftSize);
            window.speakerMonitor.getFloatTimeDomainData(signal);
            return signal.every(v => v === 0);
        }""")
        choose(play)
    else:
        expect(page.locator(".clock")).to_have_text("00:00.00")
    assert page.evaluate("document.querySelector('#canvas').getContext('webgl2').getError()") == 0
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1")

    # 每个模型和片段只下载一次，切换角色时播放位置由同一个音频时钟控制。
    files = Counter(urlsplit(req).path for req in requests)
    for ext, count in [(".mp3", 4), (".bin", 2)]:
        matching = {path: n for path, n in files.items() if path.endswith(ext)}
        assert len(matching) == count and set(matching.values()) == {1}, matching
    return_to_gallery()
    choose(page.locator("a.home"))
    page.wait_for_url(home)
    expect(page.locator(section)).to_be_in_viewport()
    assert all(urlsplit(url).netloc == urlsplit(base).netloc for url in requests)
    assert not errors, errors
    print("OK", home, viewport, flush=True)
    context.close()


def main():
    cli = argparse.ArgumentParser()
    cli.add_argument("--base", default="http://127.0.0.1:8000/")
    cli.add_argument("--browser", choices=["chrome", "webkit", "firefox"], default="chrome")
    cli.add_argument("--home-only", action="store_true", help="只检查兴趣板块和语言切换，不打开播放器")
    cli.add_argument("--play-muted", action="store_true", help="在静音的 Chrome 中验证播放和换轨")
    args = cli.parse_args()
    if args.play_muted and (args.browser != "chrome" or args.home_only):
        cli.error("--play-muted requires a full Chrome run")
    with sync_playwright() as pw:
        if args.browser == "chrome":
            browser = pw.chromium.launch(channel="chrome", args=["--enable-gpu", "--mute-audio"])
        else:
            browser = getattr(pw, args.browser).launch()
        try:
            for mobile in (False, True):
                review(browser, args.base, mobile, args.play_muted, args.home_only)
        finally:
            browser.close()


if __name__ == "__main__":
    main()
