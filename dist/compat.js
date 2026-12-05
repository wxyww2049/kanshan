"use strict";
const kanshanCompat = (() => {
  const memory = Object.create(null);
  const animations = new WeakMap();
  const session = {
    getItem(key) {
      try { return sessionStorage.getItem(key); } catch { return memory[key] || null; }
    },
    setItem(key, value) {
      memory[key] = String(value);
      try { sessionStorage.setItem(key, String(value)); } catch {}
    },
  };

  function animate(element, frames, options) {
    if (typeof element.animate !== "function") return { finished: Promise.resolve() };
    const animation = element.animate(frames, options);
    const tracked = animations.get(element) || new Set();
    animations.set(element, tracked);
    tracked.add(animation);
    const finished = animation.finished || new Promise((resolve) => {
      animation.addEventListener("finish", resolve, { once: true });
      animation.addEventListener("cancel", resolve, { once: true });
      setTimeout(resolve, (options.duration || 0) + (options.delay || 0) + 100);
    });
    finished.then(() => {
      if (options.fill !== "forwards" && options.fill !== "both") tracked.delete(animation);
    }, () => tracked.delete(animation));
    return { finished };
  }

  function cancelAnimations(element) {
    const tracked = animations.get(element);
    if (tracked) {
      tracked.forEach((animation) => animation.cancel());
      tracked.clear();
    }
    if (typeof element.getAnimations === "function") element.getAnimations().forEach((animation) => animation.cancel());
  }

  async function request(url, options = {}, timeout = 20000) {
    const controller = typeof AbortController === "function" ? new AbortController() : null;
    let timer;
    try {
      return await Promise.race([
        fetch(url, { credentials: "same-origin", ...options, ...(controller ? { signal: controller.signal } : {}) }),
        new Promise((resolve, reject) => { timer = setTimeout(() => {
          reject(new Error("请求超时，请检查网络后重试。"));
          if (controller) controller.abort();
        }, timeout); }),
      ]);
    } finally { clearTimeout(timer); }
  }

  let viewportFrame = 0;
  function updateViewport() {
    cancelAnimationFrame(viewportFrame);
    viewportFrame = requestAnimationFrame(() => {
      const viewport = window.visualViewport;
      const normalScale = !viewport || Math.abs(viewport.scale - 1) < 0.01;
      if (!normalScale) return;
      const height = viewport ? viewport.height : window.innerHeight;
      document.documentElement.style.setProperty("--app-height", height + "px");
      const container = document.getElementById("phone");
      const focused = /^(INPUT|TEXTAREA)$/.test(document.activeElement.tagName);
      const keyboard = focused && window.innerHeight - height > 120;
      document.documentElement.style.setProperty("--app-top", (keyboard && viewport ? viewport.offsetTop : 0) + "px");
      container.classList.toggle("keyboard-open", keyboard);
    });
  }
  updateViewport();
  window.addEventListener("resize", updateViewport);
  window.addEventListener("orientationchange", updateViewport);
  document.addEventListener("focusin", updateViewport);
  document.addEventListener("focusout", () => {
    updateViewport();
    setTimeout(updateViewport, 300);
  });
  if (window.visualViewport) {
    visualViewport.addEventListener("resize", updateViewport);
    visualViewport.addEventListener("scroll", updateViewport);
  }

  const flex = document.createElement("div");
  flex.style.cssText = "display:flex;flex-direction:column;row-gap:1px;position:absolute;visibility:hidden";
  flex.appendChild(document.createElement("div"));
  flex.appendChild(document.createElement("div"));
  document.body.appendChild(flex);
  document.documentElement.classList.toggle("no-flex-gap", flex.scrollHeight !== 1);
  flex.remove();

  if (!window.PointerEvent) {
    let active = null;
    let mouseTarget = null;
    function dispatch(type, point, target, pointerType) {
      const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX: point.clientX, clientY: point.clientY, button: 0 });
      Object.defineProperties(event, {
        pointerId: { value: 1 }, pointerType: { value: pointerType }, isPrimary: { value: true },
      });
      target.dispatchEvent(event);
    }
    document.addEventListener("touchstart", (event) => {
      if (event.touches.length !== 1) {
        if (active) dispatch("pointercancel", event.changedTouches[0], active.target, "touch");
        active = null;
        return;
      }
      const target = event.target;
      const handle = target.closest("#buddy,#crop,.chat-grab,.chat-bar");
      active = { target, id: event.changedTouches[0].identifier, prevent: Boolean(handle && (handle.id || !target.closest("button,input,a"))) };
      if (active.prevent && event.cancelable) event.preventDefault();
      dispatch("pointerdown", event.changedTouches[0], target, "touch");
    }, { passive: false });
    for (const [touchType, pointerType] of [["touchmove", "pointermove"], ["touchend", "pointerup"], ["touchcancel", "pointercancel"]]) {
      document.addEventListener(touchType, (event) => {
        if (!active) return;
        const point = Array.from(event.changedTouches).find((touch) => touch.identifier === active.id);
        if (!point) return;
        if (active.prevent && event.cancelable) event.preventDefault();
        dispatch(pointerType, point, active.target, "touch");
        if (touchType !== "touchmove") active = null;
      }, { passive: false });
    }
    for (const [mouseType, pointerType] of [["mousedown", "pointerdown"], ["mousemove", "pointermove"], ["mouseup", "pointerup"]]) {
      document.addEventListener(mouseType, (event) => {
        if (active || (event.sourceCapabilities && event.sourceCapabilities.firesTouchEvents)) return;
        if (mouseType === "mousedown") mouseTarget = event.target;
        dispatch(pointerType, event, mouseTarget || event.target, "mouse");
        if (mouseType === "mouseup") mouseTarget = null;
      });
    }
  }

  document.addEventListener("error", (event) => {
    const image = event.target;
    if (image.tagName === "IMG" && /\/photos\/[^/]+\.webp$/.test(image.src)) image.src = image.src.replace(/\.webp$/, ".jpg");
  }, true);

  return { animate, cancelAnimations, session, request };
})();
