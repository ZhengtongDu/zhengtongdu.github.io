"use strict";

// 项目页的左右翻页。滑动和触控板使用浏览器原生滚动，按钮、页码、键盘和鼠标拖动由这里处理。
(() => {
  const deck = document.querySelector(".deck");
  const pager = document.querySelector(".pager");
  if (!deck || !pager) return;

  const root = document.documentElement;
  const zh = root.lang.startsWith("zh");
  const slides = [...deck.querySelectorAll(".slide")];
  const [prev, next] = [pager.querySelector(".prev"), pager.querySelector(".next")];
  const count = pager.querySelector(".count"), status = pager.querySelector("[role=status]");
  const language = document.querySelector(".language"), languageTarget = language.getAttribute("href");
  const names = slides.map(slide => slide.querySelector("h1 .sr-only, h2").textContent.trim());
  const last = slides.length - 1;
  const limit = i => Math.min(last, Math.max(0, i));

  const stops = slides.map((slide, i) => {
    const item = document.createElement("li"), link = document.createElement("a");
    link.href = "#" + slide.id;
    link.setAttribute("aria-label", zh ? `第 ${i + 1} 页，${names[i]}` : `Page ${i + 1}, ${names[i]}`);
    link.addEventListener("click", event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      event.preventDefault();
      go(i);
    });
    item.append(link);
    pager.querySelector(".stops").append(item);
    return link;
  });

  // index 是显示的页，goal 是要去的页，静止时两者相同。
  // trip 是按钮、键盘或尺寸变化触发的一次移动，期间由它负责核对位置。没有 trip 时，页码跟随手指和触控板。
  let width = deck.clientWidth, index = 0, goal = 0, settle = 0, spoken = 0, drag = null, trip = null, touch = null;
  const still = () => root.classList.contains("still");

  // 当前页下方还有内容时，页码上方显示渐隐提示。
  function more() {
    const slide = slides[index];
    pager.classList.toggle("more", slide.scrollTop + slide.clientHeight < slide.scrollHeight - 6);
  }
  function show() {
    // 焦点所在的页即将移出画面时，把焦点交给新的一页。
    const carry = slides.some((slide, i) => i !== index && slide.contains(document.activeElement));
    slides[index].inert = false;
    if (carry) slides[index].focus({ preventScroll: true });
    slides.forEach((slide, i) => { slide.inert = i !== index; });
    stops.forEach((link, i) => {
      if (i === index) link.setAttribute("aria-current", "page");
      else link.removeAttribute("aria-current");
    });
    prev.setAttribute("aria-disabled", String(index === 0));
    next.setAttribute("aria-disabled", String(index === last));
    count.textContent = `${index + 1} / ${slides.length}`;
    language.setAttribute("href", languageTarget + (index ? "#" + slides[index].id : ""));
    more();
  }
  function progress() {
    const range = Math.max(1, deck.scrollWidth - deck.clientWidth);
    root.style.setProperty("--progress", (deck.scrollLeft / range).toFixed(4));
  }
  const nearest = () => limit(Math.round(deck.scrollLeft / Math.max(1, deck.clientWidth)));
  // 第 i 页离就位还差多少像素。直接量元素，缩放后宽度带小数也准确。
  const gap = i => slides[i].getBoundingClientRect().left - deck.getBoundingClientRect().left;

  // 换页的唯一入口，页码、焦点和网址一起更新。
  function turn(i) {
    if (i === index) return;
    index = i;
    show();
    try {
      history.replaceState(history.state, "", index ? "#" + slides[index].id : location.pathname + location.search);
    } catch (error) {
      // Safari 限制短时间内改写网址的次数，翻页本身不受影响。
      console.warn(error);
    }
  }
  function follow() {
    if (stops.includes(document.activeElement)) stops[index].focus({ preventScroll: true });
  }
  // 滚动停稳后播报页码，其余各页回到开头。
  function finish() {
    clearTimeout(settle);
    if (trip || drag?.moved) return;
    if (deck.clientWidth === width) turn(nearest());
    goal = index;
    slides.forEach((slide, i) => { if (i !== index && slide.scrollTop) slide.scrollTop = 0; });
    follow();
    if (spoken === index) return;
    spoken = index;
    status.textContent = zh ? `第 ${index + 1} 页，共 ${slides.length} 页。${names[index]}` : `Page ${index + 1} of ${slides.length}. ${names[index]}`;
  }

  // 把目标页放到位。暂时关闭吸附，免得浏览器又吸回原来那一页。
  function place() {
    const off = gap(goal);
    if (Math.abs(off) < 1) return;
    deck.classList.add("free");
    deck.scrollLeft += off;
    progress();
    // 有的浏览器会漏发滚动事件，这里通知画布重画。
    deck.dispatchEvent(new Event("scroll"));
  }
  // 逐帧核对位置，连续几帧就位才算到达。新的移动会取代旧的，旧的核对随即作废。
  function watch(instant) {
    const mine = trip = { instant, calm: 0, returns: 0, snapped: false, start: 0, since: 0, at: deck.scrollLeft };
    clearTimeout(settle);
    function check(now) {
      if (trip !== mine) return;
      mine.start ||= now;
      mine.since ||= now;
      const at = deck.scrollLeft;
      if (Math.abs(gap(goal)) < 1.5) {
        mine.calm++;
        // 位置稳定后恢复吸附。如果恢复后又被拉走两次，就保持关闭，等下次手动滑动再开。
        if (mine.calm === 2 && mine.returns < 2) {
          deck.classList.remove("free");
          mine.snapped = true;
        }
        if (mine.calm > 8) { arrive(); return; }
      } else {
        mine.calm = 0;
        if (mine.snapped) { mine.snapped = false; mine.returns++; }
        if (instant) {
          // 纠正最多持续 1.2 秒，仍不成功就以实际位置为准。
          if (now - mine.start > 1200) { deck.classList.remove("free"); arrive(); return; }
          place();
        } else if (touch || Math.abs(at - mine.at) > .5) {
          mine.since = now;
        } else if (now - mine.since > 250) {
          // 平滑滚动中途停住，直接到位。
          land(goal);
          return;
        }
      }
      mine.at = at;
      requestAnimationFrame(check);
    }
    requestAnimationFrame(check);
  }
  function arrive() {
    trip = null;
    width = deck.clientWidth;
    progress();
    finish();
  }
  // 立即翻到第 i 页，不等滚动事件。
  function land(i) {
    goal = limit(i);
    width = deck.clientWidth;
    drag = null;
    deck.classList.remove("dragging");
    watch(true);
    turn(goal);
    follow();
    place();
  }
  function go(i) {
    // 暂停时，或窗口尺寸刚变化时，直接到位。
    if (still() || deck.clientWidth !== width) { land(i); return; }
    goal = limit(i);
    watch(false);
    deck.scrollTo({ left: deck.scrollLeft + gap(goal), behavior: "smooth" });
  }
  // 读者开始手动滑动，后面的位置由手势决定。
  function yieldToReader() {
    trip = null;
    deck.classList.remove("free");
    clearTimeout(settle);
    settle = setTimeout(finish, 160);
  }

  deck.addEventListener("scroll", () => {
    progress();
    // 直接到位时页码已经更新，途中的滚动位置不作数。
    if (trip?.instant) return;
    clearTimeout(settle);
    settle = setTimeout(finish, 160);
    // 尺寸刚变化时，旧的滚动位置不能用来判断页码。
    if (deck.clientWidth === width) turn(nearest());
  }, { passive: true });

  deck.addEventListener("touchstart", event => {
    const { clientX: x, clientY: y } = event.touches[0];
    touch = { x, y };
    if (!trip) deck.classList.remove("free");
  }, { passive: true });
  deck.addEventListener("touchmove", event => {
    if (!touch || !trip) return;
    // 轻点时的微小位移不算滑动。
    const dx = Math.abs(event.touches[0].clientX - touch.x), dy = Math.abs(event.touches[0].clientY - touch.y);
    if (dx > 8 && dx > dy) yieldToReader();
  }, { passive: true });
  for (const type of ["touchend", "touchcancel"]) {
    deck.addEventListener(type, event => { if (!event.touches.length) touch = null; }, { passive: true });
  }
  deck.addEventListener("wheel", event => {
    if (Math.abs(event.deltaX) <= Math.abs(event.deltaY)) return;
    // 按钮刚按下时到来的横滑，多半是上一次手势的惯性。
    if (trip ? trip.start && performance.now() - trip.start > 300 : deck.classList.contains("free") && !drag) yieldToReader();
  }, { passive: true });

  new ResizeObserver(() => {
    // 横竖屏切换后留在原来的页。移动还没结束时，去往目标页。
    if (deck.clientWidth !== width) land(base());
    more();
  }).observe(deck);
  addEventListener("motionchange", () => { if (trip && !trip.instant && still()) land(goal); });
  for (const slide of slides) {
    // 每页都能用 Tab 聚焦，再用上下键滚动。画面外的页由 inert 排除。
    slide.tabIndex = 0;
    slide.addEventListener("scroll", more, { passive: true });
  }

  // 连续点按从目标页接着算。手动滑动后从眼前这一页算起。
  const base = () => trip ? goal : index;
  prev.addEventListener("click", () => go(base() - 1));
  next.addEventListener("click", () => go(base() + 1));
  document.addEventListener("keydown", event => {
    if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return;
    if (event.target.closest?.("input, select, textarea")) return;
    const target = { ArrowLeft: base() - 1, ArrowRight: base() + 1, Home: 0, End: last }[event.key];
    if (target !== undefined) {
      event.preventDefault();
      go(target);
      return;
    }
    // 焦点不在当前页时，上下键也能滚动较长的内容。
    const slide = slides[index], step = { ArrowUp: -70, ArrowDown: 70, PageUp: -.85 * slide.clientHeight, PageDown: .85 * slide.clientHeight }[event.key];
    if (step && !slide.contains(event.target) && slide.scrollHeight > slide.clientHeight + 1) {
      event.preventDefault();
      slide.scrollTop += step;
    }
  });

  // 鼠标可以拖动画面，文字仍可选中。
  deck.addEventListener("pointerdown", event => {
    if (event.pointerType !== "mouse" || event.button || event.target.closest("a, button, p, h1, h2, li")) return;
    drag = { id: event.pointerId, x: event.clientX, left: deck.scrollLeft, from: index, moved: false };
  });
  deck.addEventListener("pointermove", event => {
    if (drag?.id !== event.pointerId) return;
    const dx = event.clientX - drag.x;
    if (!drag.moved) {
      if (Math.abs(dx) < 6) return;
      drag.moved = true;
      drag.left = deck.scrollLeft;
      trip = null;
      deck.classList.add("free", "dragging");
      deck.setPointerCapture(event.pointerId);
    }
    deck.scrollLeft = drag.left - dx;
  });
  function release(event) {
    if (drag?.id !== event.pointerId) return;
    const { x, from, moved } = drag, dx = event.clientX - x;
    drag = null;
    deck.classList.remove("dragging");
    if (!moved) return;
    const far = event.type === "pointerup" && Math.abs(dx) > Math.min(90, width * .12);
    go(from + (far ? -Math.sign(dx) : 0));
  }
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) deck.addEventListener(type, release);

  const wanted = () => slides.findIndex(slide => "#" + slide.id === location.hash);
  addEventListener("hashchange", () => { const i = wanted(); if (i >= 0) go(i); });
  spoken = index = Math.max(0, wanted());
  show();
  land(index);
  document.fonts?.ready.then(more);
})();
