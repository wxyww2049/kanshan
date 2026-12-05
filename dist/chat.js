"use strict";
/* 看山对话层：手势（点按 / 长按 / 拖动 / 拖放）、悬浮对话窗（弹簧 + 磁吸）、
   选中文字扔给看山、圈选提问、语音（可用时真实识别，不可用时如实标注演示）。 */
const buddy = $("#buddy"),
  buddyFigure = $("#buddy-figure", buddy),
  fox = $("kan-shan", buddyFigure),
  sheet = $("#chat"),
  log = $("#conversation"),
  input = $("#chat-input");
let panel = "",
  ctx = null,
  scrollTimer,
  animTimer,
  selected = null,
  stickySelected = null,
  quoteKind = "";
let anchor = Number(loadData("anchor", 1)),
  yOffset = Number(loadData("lift", 0));
const threads = new Map(),
  pending = new Set();
let memory;
let chatAccountEpoch = 0;
// Set by the idle-chatter block at the bottom; a no-op until then so early setState calls are safe.
let chatterHide = () => {};
const readPageLabel = () =>
  route.name === "home" ? channelNames[route.id || "hot"] || "热榜" : labels[route.name];
function contextNow(quote) {
  const t = TOPIC[route.id],
    name = route.name,
    key = routeKey();
  let ids = [],
    title = readPageLabel(),
    kind = "list",
    note = "",
    ideas = [];
  if (
    t &&
    [
      "answer",
      "question",
      "comments",
      "replies",
      "pin",
      "author",
      "topic",
      "video",
    ].includes(name)
  ) {
    ids = [t.id];
    title = {
      answer: t.title,
      question: t.title,
      comments: t.short + " · 评论",
      replies: t.short + " · 评论回复",
      pin: t.author + "的想法",
      author: (route.extra === "alt" ? t.altAuthor : t.author) + "的主页",
      topic: t.category + "话题",
      video: "24 秒看懂星轨如何形成",
    }[name];
    kind = name;
    ideas =
      ["comments", "replies"].includes(name)
        ? ["评论区在讨论什么？", "看看答主怎么说"]
        : name === "author"
          ? ["这位知友关注什么？", "介绍一下这篇回答"]
          : name === "video"
            ? ["这段视频讲了什么？", t.question]
            : name === "pin"
              ? ["这条想法讲了什么？", "相关回答怎么说？"]
              : [t.question, "知友有哪些不同观点？"];
  } else if (name === "home") {
    const area = page.getBoundingClientRect(),
      visible = [...page.querySelectorAll("[data-topic], .rank-row[data-v]")]
        .filter((e) => {
          const r = e.getBoundingClientRect();
          return r.bottom > area.top + 30 && r.top < area.bottom - 10;
        })
        .map((e) => e.dataset.topic || e.dataset.v.split("/")[1]);
    ids = [
      ...new Set(
        visible.length
          ? visible
          : (route.id || "hot") === "hot"
            ? hotOrder().slice(0, 3)
            : route.id === "follow"
              ? model.followed
              : [recommendHeroes()[heroIndex], ...feedOrder()].filter(Boolean),
      ),
    ];
    title = "首页 · " + readPageLabel();
    ideas = [
      "这页有哪些值得看的内容？",
      ...(TOPIC[ids[0]] ? [TOPIC[ids[0]].question] : []),
    ];
  } else if (name === "search") {
    ids = route.id ? searchResults(route.id) : [];
    title = route.id ? "搜索 · " + route.id : "搜索";
    note = route.id
      ? ids.length
        ? `「${route.id}」找到了 ${ids.length} 条相关内容。`
        : `这一页没有「${route.id}」的结果。可以换成森林、图书馆或星轨再搜一次。`
      : "可以搜索问题、话题或知友。试试「森林」或「读博」。";
    ideas = ["帮我看看搜索结果", "可以搜什么？"];
  } else if (name === "saved" || name === "history" || name === "following") {
    ids = (
      name === "saved"
        ? model.saved
        : name === "history"
          ? model.viewed
          : model.followed
    ).slice();
    note = `这里有 ${ids.length} ${name === "following" ? "位关注的知友" : "条内容"}。`;
    ideas = ["帮我整理这一页", "有哪些内容可以接着看？"];
  } else if (name === "me") {
    note = `你目前关注了 ${model.followed.length} 位知友，收藏了 ${model.saved.length} 篇内容，最近浏览过 ${model.viewed.length} 篇回答。`;
    ideas = ["我的收藏里有什么？", "我最近看过什么？"];
  } else if (name === "messages" || name === "notice" || name === "chatmail") {
    const m = notices.find((m) => m.id === route.id);
    ids =
      name === "chatmail" ? [] : m ? [m.topic] : notices.map((n) => n.topic);
    note =
      name === "chatmail"
        ? "你的私信收件箱目前是空的。"
        : m
          ? m.text + "。"
          : `这里有 ${notices.filter(notice => !model.read.includes(notice.id)).length} 类未读通知，可以查看赞同与喜欢、评论与回复。`;
    ideas = ["这里有哪些新消息？", "我可以从哪里看讨论？"];
  } else if (name === "write" || name === "mypost" || name === "posts") {
    const p = model.posts.find((x) => x.id === route.id);
    kind = "writing";
    title = p?.title || title;
    note =
      name === "write"
        ? $("#write-title")?.value.trim() || ""
        : p
          ? p.title + " " + p.body
          : model.posts.map((x) => x.title).join("、");
    ideas = ["帮我把问题问具体", "怎样补充问题背景？"];
  } else if (name === "discover" || name === "channels") {
    ids =
      name === "discover"
        ? discoverIds
        : FEED.slice();
    ideas = ["有哪些话题可以逛？", "推荐一个视频"];
  } else if (name === "account") {
    note = "这里可以修改昵称。发布提问和评论时使用这个名字。";
    ideas = ["昵称会用在哪里？"];
  }
  const fragment = quote || "";
  if (fragment) {
    ideas = ["这段话是什么意思？", "有没有不同的看法？"];
    if (!t) {
      const matched = TOPICS.find((x) =>
        [x.title, x.intro, x.alt, ...x.paragraphs, ...x.comments].filter(Boolean).some((s) =>
          s.includes(fragment),
        ),
      );
      if (matched) {
        ids = [matched.id];
        kind = "excerpt";
      }
    }
  }
  return {
    key: key + "|" + fragment,
    title,
    kind,
    ids: ids.filter((id) => TOPIC[id]),
    note,
    ideas,
    quote: fragment,
    page: name,
    alt: route.extra === "alt",
    pageId: route.id,
  };
}
function getThread(c) {
  if (!threads.has(c.key)) threads.set(c.key, []);
  return threads.get(c.key);
}
/* ---------- motion helpers ---------- */
const reduce = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const springCache = new Map();
// Damped spring sampled into a CSS linear() easing; overshoot gives the "magnetic" settle.
function spring(stiffness = 260, damping = 22) {
  const key = stiffness + "/" + damping;
  if (springCache.has(key)) return springCache.get(key);
  let result;
  if (!window.CSS?.supports?.("animation-timing-function", "linear(0, 1)")) {
    result = { duration: 460, easing: "cubic-bezier(.34,1.45,.64,1)" };
  } else {
    let x = 0, v = 0, t = 0;
    const dt = 1 / 240, pts = [0];
    while (t < 2.5) {
      v += (-stiffness * (x - 1) - damping * v) * dt;
      x += v * dt;
      t += dt;
      pts.push(x);
      if (t > 0.2 && Math.abs(x - 1) < 0.002 && Math.abs(v) < 0.02) break;
    }
    const n = 48, samples = [];
    for (let i = 0; i <= n; i++) samples.push(pts[Math.round((i / n) * (pts.length - 1))].toFixed(4));
    samples[n] = "1";
    result = { duration: Math.round(t * 1000), easing: `linear(${samples.join(",")})` };
  }
  springCache.set(key, result);
  return result;
}
function rectIn(el) {
  const p = phone.getBoundingClientRect(), r = el.getBoundingClientRect();
  return { left: r.left - p.left, top: r.top - p.top, width: r.width, height: r.height };
}
function boxTransform(box, layout) {
  return `translate(${box.left - layout.left}px,${box.top - layout.top}px) scale(${box.width / layout.width},${box.height / layout.height})`;
}
// FLIP: element is already at its final layout; animate it from the `from` box.
function morphFrom(el, from, { k = 240, d = 22, fade = false, radius } = {}) {
  if (reduce()) return Promise.resolve();
  const to = rectIn(el), s = spring(k, d);
  const fromT = boxTransform(from, to);
  const a = kanshanCompat.animate(el,
    [
      { transformOrigin: "0 0", transform: fromT, opacity: fade ? 0.2 : 1, ...(radius ? { borderRadius: radius[0] } : {}) },
      { transformOrigin: "0 0", transform: "none", opacity: 1, ...(radius ? { borderRadius: radius[1] } : {}) },
    ],
    { duration: s.duration, easing: s.easing },
  );
  return a.finished.catch(() => {});
}
function ballBox() {
  const b = fox.ballRect?.(), p = phone.getBoundingClientRect();
  if (!b) return { left: buddy.offsetLeft + 30, top: buddy.offsetTop + 40, width: 26, height: 26 };
  return { left: b.x - b.r - p.left, top: b.y - b.r - p.top, width: b.r * 2, height: b.r * 2 };
}

/* ---------- mascot state ---------- */
function setState(s = "idle", ms = 0) {
  clearTimeout(animTimer);
  fox.setAttribute("state", s);
  // 一旦进入任何动作就别再让气泡挂着说话。
  if (s !== "idle") chatterHide();
  // The header ball keeps its slow idle spin; a fast spin pulls the eye away from the answer.
  if (ms) animTimer = setTimeout(() => fox.setAttribute("state", "idle"), ms);
}
function setBuddyStowed(stowed) {
  phone.classList.toggle("buddy-stowed", stowed);
  window.kanshanGuide?.refresh();
  if (stowed) {
    chatterHide();
    $("#buddy-tip").hidden = true;
    buddyStroll.stop();
  }
}
function positionBuddy() {
  const atRight = anchor >= 0.5;
  phone.dataset.side = atRight ? "right" : "left";
  phone.style.setProperty("--buddy-x", atRight ? "calc(100% - 96px)" : "8px");
  phone.style.setProperty("--lift", `${Math.max(0, Math.min(maxLift(), yOffset))}px`);
  fox.setAttribute("facing", atRight ? "left" : "right");
  fox.toggleAttribute("quiet", buddyIsStill());
}
const buddyStroll = (() => {
  let animation = null, timer = null;
  const allowed = () => !reduce() && !buddyIsStill() && !phone.classList.contains("guiding") && !phone.classList.contains("buddy-stowed") && !panel && !press && !voiceOn && !selected &&
    !document.activeElement.closest('input,textarea,[contenteditable="true"]') &&
    crop.hidden && !document.hidden && !phone.classList.contains("app-locked") &&
    !phone.classList.contains("scrolling") && !page.classList.contains("co-reading") &&
    fox.clip === "idle" && fox.getAttribute("state") === "idle";
  function schedule() {
    clearTimeout(timer);
    const [min, max] = currentPersonality().stroll;
    timer = setTimeout(() => { if (!start()) schedule(); }, min + Math.random() * (max - min));
  }
  function stop() {
    clearTimeout(timer);
    if(fox.getAttribute("state")==="stroll")setState("idle");
    if (animation) {
      const running = animation;
      const transform = getComputedStyle(buddyFigure).transform;
      animation = null;
      kanshanCompat.cancelAnimations(buddyFigure);
      if (!reduce() && transform !== "none") kanshanCompat.animate(buddyFigure, [{transform}, {transform:"none"}], {duration:180,easing:"ease-out"});
      if (fox.getAttribute("state") === "walk") setState("idle");
      running.finished.catch(() => {});
    }
    schedule();
  }
  function start() {
    if (!allowed()) return false;
    if(fox.dataset.renderer==="3d"||fox.dataset.renderer==="canvas-model"){setState("stroll");schedule();return true;}
    const width = buddy.getBoundingClientRect().width;
    const available = anchor >= .5 ? buddy.offsetLeft - 8 : phone.clientWidth - buddy.offsetLeft - width - 8;
    const distance = Math.min(24, Math.max(0, available));
    if (distance < 8) return false;
    const direction = anchor >= .5 ? -1 : 1;
    setState("walk");
    animation = kanshanCompat.animate(buddyFigure,
      [{transform:"translateX(0)"}, {transform:`translateX(${direction * distance}px)`,offset:.45},
        {transform:`translateX(${direction * distance}px)`,offset:.55}, {transform:"translateX(0)"}],
      {duration:3600,easing:"ease-in-out"});
    animation.finished.then(() => {
      animation = null;
      if (fox.getAttribute("state") === "walk") setState("idle");
      schedule();
    }, () => {});
    return true;
  }
  phone.addEventListener("pointerdown", stop, {capture:true,passive:true});
  page.addEventListener("scroll", stop, {passive:true});
  document.addEventListener("visibilitychange", stop);
  document.addEventListener("keydown", stop, {passive:true});
  new MutationObserver(() => { if (panel || buddyIsStill() || phone.classList.contains("app-locked")) stop(); })
    .observe(phone, {attributes:true,attributeFilter:["class"]});
  schedule();
  return {start,stop};
})();
const maxLift = () => Math.max(0, phone.clientHeight * 0.55);

/* ---------- floating chat window ---------- */
const chatBackdrop = $("#chat-backdrop");
const pinchCloseHint = $("#pinch-close-hint");
const chatBackground = [$("#header"), page, $("#page-tools"), buddy, $("#selection")];
let closing = null, winDrag = null, pinch = null, wheelPinch = null, chatOpener = null;
let chatAnchor = null, chatAnchorBox = null;
function visibleChatBox(element) {
  if (!element?.isConnected) return null;
  const box = rectIn(element);
  return box.width > 0 && box.height > 0 ? box : null;
}
function chatMotionParts() {
  return [...sheet.querySelectorAll(".chat-grab,.chat-bar,#chat-context,#conversation,#chat-form"), chatBackdrop];
}
function animateChatContainer(opening) {
  const current = rectIn(sheet), alpha = getComputedStyle(sheet).opacity;
  const anchor = visibleChatBox(chatAnchor) || chatAnchorBox;
  if (!anchor || reduce()) return Promise.resolve();
  kanshanCompat.cancelAnimations(sheet);
  sheet.style.transform = "";
  const layout = rectIn(sheet), radius = getComputedStyle(sheet).borderRadius;
  const duration = opening ? 360 : 280;
  for (const part of chatMotionParts()) {
    const opacity = opening ? 0 : Number(getComputedStyle(part).opacity);
    kanshanCompat.cancelAnimations(part);
    if (part.hidden) continue;
    const shade = part === chatBackdrop;
    const frames = opening ? [{opacity:0},{opacity:1}] : [{opacity},{opacity:0}];
    kanshanCompat.animate(part, frames, {duration:shade ? duration : opening ? 155 : 95,
      delay:opening && !shade ? 120 : 0, easing:"ease-out", fill:opening ? "backwards" : "forwards"}).finished.catch(()=>{});
  }
  const small = {transformOrigin:"0 0",transform:boxTransform(anchor,layout),opacity:.10,borderRadius:"45%"};
  const large = {transformOrigin:"0 0",transform:opening ? "none" : boxTransform(current,layout),opacity:opening ? 1 : alpha,borderRadius:radius};
  return kanshanCompat.animate(sheet, opening ? [small,large] : [large,small], {
    duration, easing:opening ? "cubic-bezier(.2,0,0,1)" : "cubic-bezier(.4,0,.35,1)", fill:opening ? "none" : "forwards"
  }).finished;
}
function resetPanel() {
  window.kanshanGuide?.refresh();
  stopSpeaking();
  closing = null;
  panel = "";
  ctx = null;
  phone.classList.remove("chat-open", "chat-full", "chat-top", "chat-sized", "scrolling", "dragging");
  clearChatPinch();
  winDrag = wheelPinch = null;
  chatBackdrop.hidden = true;
  if (chatOpener) {
    renderNav();
    if (!phone.classList.contains("app-locked")) {
      chatBackground.forEach(el => el.removeAttribute("inert"));
      nav.removeAttribute("inert");
      if (chatOpener.isConnected && chatOpener !== document.body) chatOpener.focus({ preventScroll: true });
    }
    chatOpener = null;
  }
  sheet.hidden = true;
  kanshanCompat.cancelAnimations(sheet);
  chatMotionParts().forEach(part => kanshanCompat.cancelAnimations(part));
  chatAnchor = chatAnchorBox = null;
  sheet.style.transform = "";
  buddy.setAttribute("aria-expanded", "false");
  input.value = "";
  fox.removeAttribute("ball");
  hideCitePop();
  setState("idle");
  positionBuddy();
  selected = null;
  stickySelected = null;
}
function fitPanel(next, update = true, animate = true) {
  if (closing) return;
  const before = animate && panel && !sheet.hidden ? rectIn(sheet) : null;
  const full = next === "full";
  panel = next;
  sheet.hidden = false;
  chatBackdrop.hidden = full;
  sheet.setAttribute("role", full ? "main" : "dialog");
  if (full) sheet.removeAttribute("aria-modal");
  else sheet.setAttribute("aria-modal", "true");
  if (!phone.classList.contains("app-locked")) nav.toggleAttribute("inert", !full);
  renderNav(full);
  phone.classList.add("chat-open");
  phone.classList.toggle("chat-full", full);
  buddy.setAttribute("aria-expanded", "true");
  log.querySelectorAll("details.refs").forEach(d => (d.open = full));
  if (update && history.state?.panel !== next) history.replaceState({ ...history.state, panel: next }, "");
  if (before) morphFrom(sheet, before, { k: 300, d: 26, radius: full ? ["22px", "0px"] : ["0px", "22px"] });
}
function openPanel(mode = "half", quote = "", fromHistory = false, discussURL = "", origin = null, memoryIds = []) {
  if (page.classList.contains("co-reading")) window.kanshanReading?.stop();
  if (panel) {
    fitPanel(mode);
    return;
  }
  const snap = liveContext(contextNow(quote), discussURL);
  snap.documentRoute = discussURL ? ["source", discussURL, snap.title].map(encodeURIComponent).join("/") : routeKey();
  if (route.name === "memories") {
    if (fromHistory && !memoryIds.length) memoryIds = history.state?.memoryIds || [];
    snap.kind = "memory";
    snap.memoryIds = memoryIds;
    snap.title = memoryIds.length ? "这条看山记忆" : "我的看山记忆";
    snap.key += "|memory:" + memoryIds.join(",");
    snap.ideas = memoryIds.length ? ["帮我回顾这条记忆", "这条笔记有哪些值得继续思考的地方？"] : ["总结我最近记下的内容", "我的记忆里有哪些相近的想法？"];
  } else if (!discussURL) attachReading(snap);
  snap.quoteKind = quote ? quoteKind || "selection" : "";
  quoteKind = "";
  ctx = snap;
  memory = getThread(snap);
  if (!fromHistory) {
    history.replaceState({ ...history.state, y: page.scrollTop, tab: activeTab }, "");
    history.pushState({ ...history.state, depth: (history.state?.depth || 0) + 1, panel: mode, quote, discussURL, memoryIds }, "", "");
  }
  // Keep the window clear of the passage the user is asking about.
  const quoteLow = origin && origin.y > phone.clientHeight * 0.45;
  phone.classList.toggle("chat-top", Boolean(quoteLow) && mode !== "full");
  chatOpener = document.activeElement;
  const navIcon = nav.querySelector('[data-action="kanshan-entry"] .icon');
  chatAnchor = visibleChatBox(navIcon) ? navIcon : phone.classList.contains("buddy-stowed") ? phone.querySelector(".recall-buddy") : buddy;
  chatAnchorBox = visibleChatBox(chatAnchor);
  chatBackground.forEach(el => el.setAttribute("inert", ""));
  fitPanel(mode, !fromHistory);
  window.kanshanKnowledge?.opened(!fromHistory);
  sheet.focus({ preventScroll: true });
  $("#selection").hidden = true;
  renderChat();
  setState(pending.has(snap.key) ? "think" : "greet", pending.has(snap.key) ? 0 : 2600);
  requestAnimationFrame(() => (log.scrollTop = log.scrollHeight));
  if (!fromHistory && !reduce()) animateChatContainer(true).catch(()=>{});
}
function closePanel() {
  if (!panel || closing) return;
  input.blur();
  stopSpeaking();
  clearChatPinch();
  winDrag = null;
  const finish = () => {
    if (closing !== finish) return;
    sheet.hidden = true;
    kanshanCompat.cancelAnimations(sheet);
    if (history.state?.panel) history.back();
    else resetPanel();
  };
  closing = finish;
  if (reduce()) return finish();
  animateChatContainer(false).then(finish, finish);
}
// Close on the completed click. Keep the shield until history returns, including during the close animation.
chatBackdrop.addEventListener("click", event => {
  event.stopPropagation();
  closePanel();
});
document.addEventListener("click", event => {
  const inside = event.composedPath ? event.composedPath().includes(phone) : !event.target.isConnected || phone.contains(event.target);
  if (panel === "half" && !inside && !voiceOn && $("#memory-editor")?.hidden !== false) closePanel();
});

function pinchPoints(touches) {
  const first = touches[0], second = touches[1];
  return { x: (first.clientX + second.clientX) / 2, y: (first.clientY + second.clientY) / 2,
    distance: Math.hypot(first.clientX - second.clientX, first.clientY - second.clientY) };
}
const minChatWidth = 250, minChatHeight = 230;
function clearChatPinch() {
  pinch = null;
  pinchCloseHint.hidden = true;
}
function updatePinchClose(point) {
  const minDistance = pinch.distance * Math.min(1, minChatWidth / pinch.box.width, minChatHeight / pinch.box.height);
  if (pinch.armed) {
    pinch.closest = Math.min(pinch.closest, point.distance);
    if (point.distance - pinch.closest >= 7) {
      pinch.armed = false;
      pinch.rearmFrom = point.distance;
    }
  } else {
    pinch.rearmFrom = Math.max(pinch.rearmFrom ?? pinch.distance, point.distance);
    if (point.distance <= minDistance - Math.min(10, minDistance * .14) && pinch.rearmFrom - point.distance >= 7) {
      pinch.armed = true;
      pinch.closest = point.distance;
    }
  }
  pinchCloseHint.hidden = !pinch.armed;
}
function resizeFrom(start, point, scale) {
  if (Math.abs(scale - 1) > .03) window.kanshanGuide?.resize();
  const { frame, upper, lower, box } = start;
  const available = frame.height - upper - lower;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const w = clamp(box.width * scale, minChatWidth, frame.width);
  const h = clamp(box.height * scale, minChatHeight, available);
  // A little travel inwards releases a full-screen window without flickering at its edge.
  const edge = panel === "full" ? .94 : .985;
  if (w >= frame.width * edge && h >= (available - start.navHeight) * edge) {
    if (panel !== "full") fitPanel("full", true, false);
    return;
  }
  const left = clamp(point.x - frame.left - start.anchorX * w, 0, frame.width - w);
  const top = clamp(point.y - frame.top - upper - start.anchorY * h, 0, available - h);
  sheet.style.setProperty("--win-left", left / frame.width * 100 + "%");
  sheet.style.setProperty("--win-right", (frame.width - left - w) / frame.width * 100 + "%");
  sheet.style.setProperty("--win-top", top / frame.height * 100 + "%");
  sheet.style.setProperty("--win-bottom", (available - top - h) / frame.height * 100 + "%");
  phone.classList.add("chat-sized");
  if (panel === "full") fitPanel("half", true, false);
}
function resizeOrigin(point) {
  winDrag = null;
  kanshanCompat.cancelAnimations(sheet);
  sheet.style.transform = "";
  const box = sheet.getBoundingClientRect();
  return { box, frame: phone.getBoundingClientRect(), upper: $(".statusbar").offsetHeight,
    lower: $(".safe-area").offsetHeight, navHeight: parseFloat(getComputedStyle(phone).getPropertyValue("--bar")) || 0, anchorX: (point.x - box.left) / box.width,
    anchorY: (point.y - box.top) / box.height, distance: Math.max(1, point.distance) };
}
// Use native touch lists even when the legacy pointer shim only tracks one finger.
// Leave ordinary one-finger scrolling, selection and input to the browser.
sheet.addEventListener("touchstart", event => {
  const points = event.touches;
  if (pinch) { clearChatPinch(); return; }
  if (closing || phone.classList.contains("keyboard-open") || points.length !== 2 || !sheet.contains(points[0].target) || !sheet.contains(points[1].target)) return;
  if (event.cancelable) event.preventDefault();
  wheelPinch = null;
  pinch = resizeOrigin(pinchPoints(points));
}, { passive: false });
sheet.addEventListener("touchmove", event => {
  if (!pinch) return;
  if (event.cancelable) event.preventDefault();
  if (event.touches.length !== 2 || pinch.releasing) return;
  const point = pinchPoints(event.touches);
  resizeFrom(pinch, point, point.distance / pinch.distance);
  updatePinchClose(point);
}, { passive: false });
for (const type of ["touchend", "touchcancel"]) sheet.addEventListener(type, event => {
  if (!pinch) return;
  if (event.cancelable) event.preventDefault();
  if (type === "touchcancel") return clearChatPinch();
  if (event.touches.length === 1) { pinch.releasing = true; return; }
  if (event.touches.length === 0) {
    const shouldClose = pinch.armed;
    clearChatPinch();
    if (shouldClose) closePanel();
  }
}, { passive: false });
// Trackpads in Chromium/Firefox deliver a pinch as a modified wheel event.
sheet.addEventListener("wheel", event => {
  if (!event.ctrlKey || closing || phone.classList.contains("keyboard-open")) return;
  event.preventDefault();
  const point = { x: event.clientX, y: event.clientY, distance: 1 };
  const now = performance.now();
  if (!wheelPinch || now - wheelPinch.time > 200) wheelPinch = { start: resizeOrigin(point), scale: 1 };
  wheelPinch.time = now;
  wheelPinch.scale *= Math.exp(-event.deltaY * .012);
  resizeFrom(wheelPinch.start, point, wheelPinch.scale);
}, { passive: false });

// A one-finger (or mouse) header drag remains available to enter or leave full screen.
sheet.addEventListener("pointerdown", e => {
  if (closing || pinch || e.isPrimary === false || e.button !== 0 || !e.target.closest(".chat-grab,.chat-bar") || e.target.closest("button")) return;
  winDrag = { id: e.pointerId, y: e.clientY, x: e.clientX, t: performance.now(), vy: 0, dy: 0 };
  if (window.PointerEvent && sheet.setPointerCapture) sheet.setPointerCapture(e.pointerId);
  kanshanCompat.cancelAnimations(sheet);
});
sheet.addEventListener("pointermove", e => {
  if (winDrag?.id !== e.pointerId) return;
  const now = performance.now(), dy = e.clientY - winDrag.y, dx = e.clientX - winDrag.x;
  winDrag.vy = (dy - winDrag.dy) / Math.max(1, now - winDrag.t);
  winDrag.t = now;
  winDrag.dy = dy;
  const rubber = (v, lim) => lim * Math.tanh(v / lim);
  const y = panel === "full" ? Math.max(0, dy) : dy < 0 ? rubber(dy, 140) : dy;
  sheet.style.transform = `translate(${rubber(dx, 40)}px,${y}px)`;
});
sheet.addEventListener("pointercancel", e => {
  if (winDrag?.id === e.pointerId) { winDrag = null; sheet.style.transform = ""; }
});
sheet.addEventListener("pointerup", e => {
  if (winDrag?.id !== e.pointerId) return;
  const { dy, vy } = winDrag;
  winDrag = null;
  if (panel === "half" && (dy > 120 || vy > .7)) return closePanel();
  const full = panel === "full";
  const switchMode = full ? dy > 90 || vy > .6 : dy < -70 || vy < -.55;
  const current = rectIn(sheet);
  sheet.style.transform = "";
  if (switchMode) fitPanel(full ? "half" : "full", true, false);
  morphFrom(sheet, current);
});

/* ---------- rendering ---------- */
function suggestions(qs) {
  return `<div class="suggestions">${qs.map((q) => `<button data-q="${safe(q)}">${safe(q)}${icon("next", 14)}</button>`).join("")}</div>`;
}
function refCard(c) {
  const label = safe(c.label);
  const quote = c.quote ? `<small>${safe(c.quote.slice(0, 90))}</small>` : "";
  if (c.url && sourceURL(c.url))
    return `<button type="button" class="citation" data-ref="${safe(c.url)}"><span>${icon("book", 16)}</span><div><b>${label}</b>${quote}</div>${icon("next", 14)}</button>`;
  return `<button class="citation" data-ref="${safe(c.ref)}"><span>${icon(c.glyph || "book", 16)}</span><div><b>${label}</b>${quote}</div>${icon("next", 14)}</button>`;
}
// Bind only the marked sentence to its source(s), not the whole paragraph.
const MARK = /[\[【]\s*(?:编号|序号|资料|来源|参考)?\s*(\d+(?:\s*[,，、]\s*\d+)*)\s*[\]】]/g;
function inlineSources(row, refs, live) {
  let html = "", end = 0;
  const marker = /\[(\d+(?:,\d+)*)\]/g;
  let match;
  while ((match = marker.exec(row))) {
    const before = row.slice(end, match.index);
    // Marks may precede or follow the final punctuation, e.g. “甲。乙。[1]”.
    const sentence = before.match(/[^。！？；!?\n]+[。！？；!?]*[”」』）)]*\s*$/);
    const nums = [...new Set(match[1].split(",").map(Number))].filter(n => {
      const r = refs[n - 1];
      return live && r && (sourceURL(r.url) || r.ref);
    });
    if (sentence && sentence[0].trim() && nums.length) {
      const r = refs[nums[0] - 1], single = nums.length === 1;
      const href = single ? citationHash(sourceURL(r.url) ? r.url : r.ref) : "#cite-pop";
      html += safe(before.slice(0, sentence.index)) + '<a class="cited" href="' + safe(href) + '" data-cite="' + nums.join(",") + '"' +
        (single ? '' : ' aria-haspopup="true" aria-controls="cite-pop"') + '>' + safe(sentence[0]) + '</a>';
    } else html += safe(before);
    end = marker.lastIndex;
  }
  return html + safe(row.slice(end));
}
const VIEW_KINDS = { "共识": "agree", "分歧": "split", "其他观点": "open", "一句话结论": "lead" };
const LINE_BREAK = /[\r\n]+/;
function sectioned(text, refs, live, cards = false) {
  text = text.replace(/\[(?:原文|记忆)\d+\]/g, "").replace(/[\[【](?:(?:原文?|记忆?|编号?|序号?|资料?|来源?|参考?)?\d*[,，、\s\d]*)$/, "")
    .replace(MARK, (_, ids) => "[" + ids.replace(/\s/g, "").replace(/[，、]/g, ",") + "]")
    .replace(/(\d)\]\s*\[(?=\d)/g, "$1,");
  const inline = row => inlineSources(row, refs, live);
  if (text.startsWith("【直答】")) return '<p>' + inline(text.slice(4).trim()) + '</p>';
  const chunks = text.split(/【([^】]{2,10})】/);
  if (chunks.length < 3) {
    const blocks = cards ? text.split(LINE_BREAK).map(row => row.trim()).filter(Boolean) : [text];
    return blocks.map(row => {
      const content = '<p>' + inline(row) + '</p>';
      return cards ? '<section class="viewpoint">' + content + '</section>' : content;
    }).join("");
  }
  let html = chunks[0].trim() ? '<p>' + inline(chunks[0].trim()) + '</p>' : "";
  const parts = [];
  for (let i = 1; i < chunks.length; i += 2) {
    const heading = chunks[i].trim();
    const rows = (chunks[i + 1] || "").trim().split(LINE_BREAK).map(l => l.trim().replace(/^[·•\-]+/, "").trim())
      .filter(row => row && !(/^(共识|分歧|支持|反对|其他观点)$/.test(heading) && /^(?:无|暂无|没有)(?:明确的?)?(?:共识|分歧|支持|反对|其他)?(?:意见|观点|看法)?[。！.!]?$/.test(row)));
    if (rows.length) parts.push({ heading, rows });
  }
  const both = ["支持", "反对"].every(h => parts.some(p => p.heading === h));
  const sections = new Map();
  for (const {heading, rows} of parts) {
    const label = ["支持", "反对"].includes(heading) ? (both ? "分歧" : "其他观点") :
      ["亲历者说", "评论区补充", "知友怎么说"].includes(heading) ? "其他观点" : heading;
    if (!sections.has(label)) sections.set(label, []);
    sections.get(label).push(...(label === "分歧" ? rows.map(r => r.replace(/^(支持|反对)\s*[：:]\s*/, "")) : rows));
  }
  const order = ["共识", "分歧", "其他观点"];
  const labels = [...sections.keys()];
  if (labels.every(label => order.includes(label))) labels.sort((a, b) => order.indexOf(a) - order.indexOf(b));
  for (const label of labels) {
    const rows = sections.get(label);
    const content = rows.length > 1 ? '<ul>' + rows.map(l => '<li>' + inline(l) + '</li>').join("") + '</ul>' : '<p>' + inline(rows[0]) + '</p>';
    html += label === "尚无定论" ? content : '<section class="viewpoint v-' + (VIEW_KINDS[label] || "other") + '"><h3>' + safe(label) + '</h3>' + content + '</section>';
  }
  return html;
}
function canSaveConversation(message) {
  return message?.who === "bot" && !message.failed && !message.sample && message.question && message.parts?.some(part => part[1].trim());
}
function saveConversation(message) {
  if (!canSaveConversation(message) || !ctx || pending.has(ctx.key)) return;
  window.kanshanMemory?.edit({kind:"conversation", document:message.document, question:message.question, answer:replyText(message), quote:message.savedQuote || "", text:"", paragraph:-1});
}
function botMessage(m, index) {
  const live = Boolean(m.live);
  const body = m.parts.map(([h, t]) => `<div class="reply-part">${h ? `<strong>${safe(h)}</strong>` : ""}${sectioned(t, m.refs, live, m.layout === "cards")}</div>`).join("");
  const refs = !live && m.refs.length ? `<div class="ref-list">${m.refs.map(refCard).join("")}</div>` : "";
  // 逐字校验徽标：只在服务端给出校验结果时出现，不伪造（design_v1.md 3.3.1）。
  const verify = m.verify
    ? `<div class="verify-note" style="display:flex;align-items:center;gap:5px;margin:8px 0 0;font-size:12px;color:#6b7785">${icon("book", 13)}本次 ${m.verify.total} 条引用逐字核对：${m.verify.ok + m.verify.remapped}/${m.verify.total} 与原文一致${m.verify.failed ? `，${m.verify.failed} 条未通过已隐去` : ""}</div>`
    : "";
  const evidence = m.reading && !m.failed && !m.sample
    ? m.evidence?.length ? `<button type="button" data-evidence="${index}">${icon("book", 15)}看看原文依据</button>` : '<span class="evidence-unavailable">本次未提供可定位的原文依据</span>'
    : "";
  const remembered = m.memoryRefs?.length ? `<div class="memory-references"><span>本次引用的记忆</span>${m.memoryRefs.map((card) => `<button type="button" data-memory-ref="${safe(card.id)}">${icon("bookmark", 13)}${safe(card.title || "查看记忆")}</button>`).join("")}</div>` : "";
  const tools = m.parts.length && !pending.has(ctx.key) ? `<div class="msg-tools"><button data-speak="${index}" aria-label="朗读这条回答">${icon("speaker", 15)}朗读</button>${evidence}</div>` : "";
  return `<div class="bot-msg" data-msg="${index}"><b class="speaker"><i></i>看山</b>${body}${refs}${verify}${remembered}${tools}${m.choices ? suggestions(m.choices) : ""}</div>`;
}
function renderChat() {
  if (!ctx) return;
  window.kanshanGuide?.refresh();
  const label = ctx.quote ? (ctx.quoteKind === "crop" ? "圈选区域 · " : "选中原文 · ") + ctx.quote : ctx.title;
  $("#chat-context").innerHTML = icon(ctx.quote ? (ctx.quoteKind === "crop" ? "crop" : "pen") : "book", 15) + `<span>${safe(label)}</span>`;
  const greeting = ctx.quote
    ? ctx.quoteKind === "crop" ? "想问问圈出来的这块内容？" : "想聊聊选中的这段话？"
    : ctx.page === "home" ? "今天想从哪一条聊起？"
      : ctx.kind === "comments" ? "一起看看评论里聊了什么？"
        : ctx.ids.length ? "关于这一页，你想知道什么？" : "有什么想一起看看？";
  const quick = `<div class="quick-ways"><button data-way="crop">${icon("crop", 15)}圈选屏幕提问</button><button data-way="voice">${icon("mic", 15)}说给看山听</button></div>`;
  const scope = ctx.kind === "story" && ctx.reading?.limited ? '<p class="reading-scope">只讨论已浏览正文，不提前剧透；继续阅读后再问即可。</p>' : "";
  const memoryScope = ctx.kind === "memory" ? '<p class="reading-scope">只依据当前账号已保存的记忆；每次最多参考 8 条，历史 AI 回答不等于事实。</p>' : "";
  const canSaveLatest = !pending.has(ctx.key) && memory.some(canSaveConversation);
  const memoryButtons = `<span class="chat-memory-pair"><button type="button" data-way="memories">看山记忆</button><button type="button" data-way="save-latest" title="保存最近一轮已完成的问答"${canSaveLatest ? "" : " disabled"}>+看山记忆</button></span>`;
  const readerTools = `<div class="chat-memory-tools">${page.querySelector("p[data-selectable], [data-selectable] p") ? '<button type="button" data-way="annotate">选取原文</button>' : ""}${memoryButtons}${ctx.quote && ctx.reading ? '<button type="button" data-way="note">记下这段</button>' : ""}</div>`;
  log.innerHTML = scope + memoryScope + readerTools +
    (memory.length ? "" : `<div class="welcome"><h2>${greeting}</h2>${suggestions(ctx.ideas)}${ctx.quote ? "" : quick}</div>`) +
    memory.map((m, i) => (m.who === "user" ? `<div class="user-msg">${m.voice ? `<span class="voice-tag">${icon("mic", 12)}${m.voice === "demo" ? "语音示例" : "语音提问"}</span>` : safe(m.text)}</div>` : botMessage(m, i))).join("") +
    (pending.has(ctx.key) ? '<div class="thinking">看山正在翻阅资料<span>…</span></div>' : "");
  $("#chat-send").disabled = !input.value.trim() || pending.has(ctx.key);
}
function mockAnswer(context) {
  return {
    who: "bot",
    sample: true,
    parts: [["暂时无法连接看山", "你可以继续阅读帖子和精选评论，稍后再试。"]],
    refs: context.ids.slice(0, 3).map((id) => ({ label: TOPIC[id].title, ref: "answer/" + id })),
  };
}
async function sendMessage(text, voice = "") {
  const q = text.trim();
  if (!q || !ctx || pending.has(ctx.key)) return;
  const c = { ...ctx },
    thread = getThread(c);
  const accountEpoch = chatAccountEpoch;
  if (c.reading?.document === routeKey()) attachReading(c);
  thread.push({ who: "user", text: q, voice });
  pending.add(c.key);
  if (!voice) input.value = "";
  renderChat();
  log.scrollTop = log.scrollHeight;
  setState("think");
  let reply;
  let lastPaint = 0;
  const paint = (force = false) => {
    if (accountEpoch !== chatAccountEpoch || ctx?.key !== c.key || (!force && Date.now() - lastPaint < 90)) return;
    const pinned = log.scrollHeight - log.scrollTop - log.clientHeight < 75;
    lastPaint = Date.now();
    renderChat();
    if (pinned) log.scrollTop = log.scrollHeight;
  };
  try {
    if (!onlineService && c.kind === "memory") {
      reply = { who: "bot", sample: true, parts: [["离线模式", "你可以继续查看已保存的记忆。要向看山提问，请联网后登录。"]], refs: [] };
      thread.push(reply);
    } else if (!onlineService) {
      reply = mockAnswer(c, q, thread);
      thread.push(reply);
    } else {
      const history = thread
        .slice(0, -1)
        .filter((m) => !m.failed && !m.sample)
        .slice(-6)
        .map((m) => ({ role: m.who === "user" ? "user" : "assistant", text: (m.text || m.parts.map((p) => p[1]).join("\n")).slice(0, 500) }));
      reply = { who: "bot", parts: [], refs: [], live: true, reading: c.reading, evidence: [], question: q, savedQuote: c.quote, document: window.kanshanMemory?.documentInfo(c) };
      const part = ["", ""];
      await streamAgent({ question: q, personality: prefs.personality, title: c.title, quote: c.quote, excerpt: c.excerpt, search: c.search || q, url: c.url, materials: c.materials, contextType:c.kind, reading:c.reading, memoryIds:c.memoryIds, history }, (event) => {
        if (accountEpoch !== chatAccountEpoch) return;
        if (!thread.includes(reply)) thread.push(reply);
        if (event.type === "sources") {
          reply.layout = event.layout;
          rememberRows(event.items);
          reply.refs = event.items.map((r) => ({ url: r.url, label: `${r.author ? r.author + " · " : ""}${r.title}`, quote: r.text }));
        } else if (event.type === "knowledge") {
          window.kanshanKnowledge?.apply(event.progress);
        } else if (event.type === "delta") {
          if (event.standalone) reply.reading = null;
          if (!part[1]) reply.parts.unshift(part);
          part[1] += event.text;
        } else if (event.type === "notice") {
          reply.parts.push(["", event.text]);
        } else if (event.type === "evidence") {
          reply.evidence = window.kanshanEvidence?.validate(c.reading, event.items) || [];
        } else if (event.type === "memory_refs") {
          reply.memoryRefs = event.items;
        } else if (event.type === "verify") {
          // 服务端逐字校验的结果；没有这个事件就不显示徽标（见 design_v1.md 3.3.1）。
          reply.verify = { total: event.total, ok: event.ok, remapped: event.remapped || 0, failed: event.failed || 0 };
        }
        paint();
      });
    }
  } catch (e) {
    if (accountEpoch !== chatAccountEpoch) return;
    if (e.code === "unconfigured") {
      reply = mockAnswer(c, q, thread);
      reply.sample = true;
      thread.push(reply);
    } else {
      if (!reply || !thread.includes(reply)) {
        reply = { who: "bot", parts: [], refs: [] };
        thread.push(reply);
      }
      reply.failed = true;
      reply.parts.push(["直答暂未完成", e.message || "请稍后再试。"]);
    }
  } finally {
    if (accountEpoch !== chatAccountEpoch) return;
    pending.delete(c.key);
    if (ctx?.key === c.key) {
      paint(true);
      setState("answer", 4200);
      if (voice && prefs.speak && reply && !reply.failed && !closing) speak(replyText(reply));
    }
  }
}
function replyText(m) {
  return m.parts.map((p) => p[1]).join("。").replace(/\[(?:原文|记忆)\d+\]/g, "").replace(/\s*\[\d+(?:\s*[,，、]\s*\d+)*\]/g, "").replace(/\[\d*$/, "");
}
function attachReading(context) {
  if (context.kind === "memory") return;
  if (context.page !== route.name || context.pageId !== route.id) return;
  const reading = window.kanshanEvidence?.capture(context.quote);
  if (!reading) return;
  context.reading = reading;
  if (context.kind === "story") {
    context.excerpt = reading.paragraphs.map((row) => row.text).join("\n");
    if (reading.limited && !context.quote) context.ideas = ["聊聊已读部分", "人物的情绪有什么变化？", "哪些原句支持你的解读？"];
  }
}

let currentSpeech = null;
function speechChunks(text) {
  const parts = [];
  let part = "";
  for (const char of text.trim()) {
    part += char;
    if (part.length >= 395 || (part.length >= 130 && /[。！？；，,.!?\n]/.test(char))) {
      parts.push(part); part = "";
    }
  }
  if (part.trim()) parts.push(part);
  return parts;
}
function speak(text) {
  if (currentSpeech?.text === text && currentSpeech.blocked) {
    playSpeech(currentSpeech);
    return;
  }
  stopSpeaking();
  if (!text.trim()) return;
  if (!onlineService || window.kanshanUser?.kind === "offline") return notify("看山的专属声音需要联网使用。");
  const job = { text, chunks: speechChunks(text), audio: new Audio(), blocked: false };
  currentSpeech = job;
  phone.classList.add("speaking");
  setState("listen");
  job.audio.onended = () => nextSpeech(job);
  job.audio.onerror = () => { if (currentSpeech === job) { stopSpeaking(); notify("这段声音播放失败，请重试。"); } };
  nextSpeech(job);
}
async function nextSpeech(job) {
  if (job !== currentSpeech) return;
  if (!job.chunks.length) return stopSpeaking();
  try {
    const result = await liveRequest("tts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ text: job.chunks.shift() }) });
    const { url } = await result.json();
    if (job !== currentSpeech) return;
    if (typeof url !== "string" || !url.startsWith("https://")) throw new Error("没有收到可播放的声音。");
    job.audio.src = url;
    await playSpeech(job);
  } catch (error) { if (currentSpeech === job) { stopSpeaking(); notify(error.message || "暂时无法朗读。"); } }
}
async function playSpeech(job) {
  job.blocked = false;
  try { await job.audio.play(); }
  catch (error) {
    if (job !== currentSpeech) return;
    if (error.name === "NotAllowedError") { job.blocked = true; notify("声音已就绪，再点一次「朗读」即可播放。"); }
    else { stopSpeaking(); notify("当前无法播放看山的声音。"); }
  }
}
function stopSpeaking() {
  if (!currentSpeech) return;
  const audio = currentSpeech.audio;
  currentSpeech = null;
  audio.onended = audio.onerror = null;
  audio.pause(); audio.removeAttribute("src"); audio.load();
  phone.classList.remove("speaking");
  if (fox.getAttribute("state") === "listen") setState("idle");
}
function citationHash(ref) {
  const topic = snapshotTopic(ref);
  const [name, id, extra] = topic ? ["answer", topic.id] : sourceURL(ref) ? ["source", ref, findSource(ref)?.title || "知乎来源"] : ref.split("/");
  return Object.prototype.hasOwnProperty.call(labels, name) ? "#" + [name, id, extra].filter(Boolean).map(encodeURIComponent).join("/") : "";
}
function followCitation(ref) {
  const hash = citationHash(ref);
  if (!hash) return;
  history.replaceState(
    { ...history.state, panel, quote: ctx.quote, y: page.scrollTop },
    "",
  );
  history.pushState(
    { depth: (history.state?.depth || 0) + 1, tab: activeTab, y: 0 },
    "",
    hash,
  );
  renderScreen();
}
$("#chat-send").innerHTML = icon("send", 18);
$("#close-chat").innerHTML = icon("close", 19);
$("#crop-btn").innerHTML = icon("crop", 19);
$("#mic-btn").innerHTML = icon("mic", 19);
$("#close-chat").onclick = closePanel;
$("#crop-btn").onclick = startCrop;
$("#mic-btn").onclick = () => startVoice("button");
$("#chat-form").onsubmit = (e) => {
  e.preventDefault();
  sendMessage(input.value);
};
input.oninput = () => ($("#chat-send").disabled = !input.value.trim() || pending.has(ctx?.key));

/* ---------- citations: tap an underlined sentence to see where it came from ---------- */
const citePop = $("#cite-pop");
function hideCitePop() {
  citePop.hidden = true;
}
function showCitePop(span) {
  const msg = memory?.[Number(span.closest("[data-msg]")?.dataset.msg)];
  if (!msg) return;
  const nums = span.dataset.cite.split(",").map(Number);
  if (nums.length === 1) {
    hideCitePop();
    const ref = msg.refs[nums[0] - 1];
    return followCitation(sourceURL(ref.url) ? ref.url : ref.ref);
  }
  citePop.innerHTML = `<div class="cite-head">${icon("book", 14)}这句话的出处</div>` + nums.map((n) => refCard(msg.refs[n - 1])).join("");
  citePop.hidden = false;
  const s = rectIn(span), box = rectIn(sheet);
  const top = s.top + s.height + 6 - box.top;
  citePop.style.top = Math.max(0, Math.min(top, box.height - citePop.offsetHeight - 70)) + "px";
}
log.addEventListener("click", (e) => {
  const q = e.target.closest("[data-q]"),
    ref = e.target.closest("[data-ref]"),
    cited = e.target.closest(".cited"),
    sp = e.target.closest("[data-speak]"),
    evidence = e.target.closest("[data-evidence]"),
    memoryRef = e.target.closest("[data-memory-ref]"),
    way = e.target.closest("[data-way]");
  if (cited) { e.preventDefault(); return showCitePop(cited); }
  hideCitePop();
  if (q) sendMessage(q.dataset.q);
  else if (evidence) window.kanshanEvidence?.show(memory[Number(evidence.dataset.evidence)]);
  else if (memoryRef) navigate("memories", memoryRef.dataset.memoryRef);
  else if (ref) followCitation(ref.dataset.ref);
  else if (sp) {
    const m = memory[Number(sp.dataset.speak)];
    if (m && currentSpeech?.text === replyText(m) && !currentSpeech.blocked) stopSpeaking();
    else if (m) speak(replyText(m));
  } else if (way) {
    if (way.dataset.way === "memories") { closePanelInstant(); navigate("memories"); }
    else if (way.dataset.way === "save-latest") saveConversation(memory.slice().reverse().find(canSaveConversation));
    else if (way.dataset.way === "annotate") { closePanelInstant(); readingMode.start(); }
    else if (way.dataset.way === "note") {
      const row = ctx.reading.paragraphs.find((entry) => entry.text.includes(ctx.quote));
      if (row) window.kanshanMemory?.edit({ kind: "note", paragraph: row.id, text: row.text, quote: ctx.quote }, true);
    } else way.dataset.way === "crop" ? startCrop() : startVoice("button");
  }
});
citePop.addEventListener("click", (e) => {
  const ref = e.target.closest("[data-ref]");
  if (ref) followCitation(ref.dataset.ref);
  hideCitePop();
});

/* ---------- gestures on Kanshan ----------
   tap: open chat (or hand over the selected text) · long press: voice
   drag: carry Kanshan, fling to a side and it snaps with a spring · drop text onto Kanshan: ask about it */
let press = null, turning = null;
const stowHint = $("#buddy-stow-hint");
function stowEdge(gesture, clientX) {
  const frame = phone.getBoundingClientRect(), travel = clientX - gesture.x;
  if (travel <= -20 && clientX <= frame.left + 12) return "left";
  if (travel >= 20 && clientX >= frame.right - 12) return "right";
  return "";
}
function stowFromPage() {
  if (panel || phone.classList.contains("app-locked")) return;
  setBuddyStowed(true);
  const recall = nav.hidden ? phone.querySelector(".recall-buddy") : nav.querySelector('[data-action="kanshan-entry"]');
  recall?.focus({preventScroll:true});
}
buddy.addEventListener("pointerdown", (e) => {
  if (!press && !turning && fox.codeActor && !panel && !voiceOn &&
      e.pointerType === "mouse" && e.shiftKey && e.button === 0) {
    turning = {pointerId:e.pointerId, x:e.clientX, y:e.clientY};
    buddy.setPointerCapture(e.pointerId);
    buddy.classList.remove("pressed");
    e.preventDefault(); return;
  }
  if (turning) return;
  if (e.button !== 0 || e.isPrimary === false || press || voiceOn) return;
  stickySelected = selected;
  press = { pointerId: e.pointerId, x: e.clientX, y: e.clientY, startX: buddy.offsetLeft, lift: yOffset, moved: false, long: false, t: performance.now(), vx: 0, lastX: e.clientX, lastT: performance.now() };
  if (window.PointerEvent && buddy.setPointerCapture) buddy.setPointerCapture(e.pointerId);
  buddy.classList.add("pressed");
  press.timer = setTimeout(() => {
    if (!press || press.moved) return;
    press.long = true;
    buddy.classList.remove("pressed");
    navigator.vibrate?.(12);
    startVoice("press");
  }, 480);
});
buddy.addEventListener("pointermove", (e) => {
  if (turning) {
    if (turning.pointerId === e.pointerId) {
      fox.codeActor?.turn(e.clientX-turning.x,e.clientY-turning.y);
      turning.x=e.clientX; turning.y=e.clientY;
    }
    return;
  }
  if (!press || press.pointerId !== e.pointerId || panel === "full") return;
  const dx = e.clientX - press.x, dy = e.clientY - press.y;
  if (!press.moved && Math.hypot(dx, dy) < 7) return;
  if (press.long) return;
  if (!press.moved) {
    press.moved = true;
    clearTimeout(press.timer);
    buddy.classList.remove("pressed");
    phone.classList.add("dragging");
    setState("walk");
  }
  const now = performance.now();
  press.vx = (e.clientX - press.lastX) / Math.max(1, now - press.lastT);
  press.lastX = e.clientX;
  press.lastT = now;
  const edge = stowEdge(press, e.clientX), width = buddy.offsetWidth;
  press.stowEdge = edge;
  stowHint.hidden = !edge;
  const left = edge === "left" ? -width / 2 : edge === "right" ? phone.clientWidth - width / 2
    : Math.max(-6, Math.min(phone.clientWidth - width + 2, press.startX + dx));
  phone.dataset.side = left + buddy.offsetWidth / 2 < phone.clientWidth / 2 ? "left" : "right";
  phone.style.setProperty("--buddy-x", left + "px");
  yOffset = Math.max(0, Math.min(maxLift(), press.lift - dy));
  phone.style.setProperty("--lift", yOffset + "px");
  fox.setAttribute("facing", press.vx < -0.05 ? "left" : press.vx > 0.05 ? "right" : fox.getAttribute("facing"));
});
function endPress(e, cancelled = false) {
  if (turning) {
    if (turning.pointerId === e.pointerId) turning = null;
    return;
  }
  if (!press || press.pointerId !== e.pointerId) return;
  const p = press;
  press = null;
  clearTimeout(p.timer);
  buddy.classList.remove("pressed");
  stowHint.hidden = true;
  if (p.moved) {
    if (cancelled || (p.stowEdge && stowEdge(p, e.clientX) === p.stowEdge)) {
      yOffset = p.lift;
      positionBuddy();
      phone.classList.remove("dragging");
      setState("idle");
      if (!cancelled) stowFromPage();
      return;
    }
    // Fling: project where the throw would land, then let it snap to that edge.
    const x = e.clientX - phone.getBoundingClientRect().left + p.vx * 220;
    anchor = x < phone.clientWidth / 2 ? 0 : 1;
    saveData("anchor", anchor);
    saveData("lift", yOffset);
    const s = spring(170, 15);
    buddy.style.transition = `left ${s.duration}ms ${s.easing}, bottom ${s.duration}ms ${s.easing}`;
    phone.classList.remove("dragging");
    positionBuddy();
    setTimeout(() => (buddy.style.transition = ""), s.duration);
    setState("catch", 1300);
    return;
  }
  if (p.long) {
    if (!voiceJob?.held) return;
    if (voiceJob.stage === "request") detachVoiceHold(voiceJob);
    else if (voiceJob.stage === "error") return;
    else if (cancelled) stopVoice();
    else endVoiceHold();
    return;
  }
  if (cancelled) return;
  tapBuddy();
}
buddy.addEventListener("pointerup", (e) => endPress(e));
buddy.addEventListener("touchend", event => {
  if (event.cancelable) event.preventDefault();
}, { passive: false });
buddy.addEventListener("pointercancel", (e) => endPress(e, true));
buddy.addEventListener("lostpointercapture", (e) => endPress(e, true));
buddy.addEventListener("contextmenu", (e) => e.preventDefault());
buddy.addEventListener("keydown", (e) => {
  const turns = {ArrowLeft:[-16,0],ArrowRight:[16,0],ArrowUp:[0,-12],ArrowDown:[0,12]};
  if (turns[e.key] && fox.codeActor && !panel) {e.preventDefault();fox.codeActor.turn(...turns[e.key]);return;}
  if (e.key === "Delete" && !press) { e.preventDefault(); stowFromPage(); return; }
  if (e.key === "Enter" || e.key === " ") {
    e.preventDefault();
    tapBuddy();
  }
});
function tapBuddy() {
  if (voiceOn) return stopVoice();
  if (panel) return closePanel();
  const snap = selected || stickySelected;
  if (snap) return tossToKanshan(snap);
  openPanel("half");
}
// Desktop: drag selected text and drop it on Kanshan.
buddy.addEventListener("dragover", (e) => {
  e.preventDefault();
  phone.classList.add("drop-ready");
});
buddy.addEventListener("dragleave", () => phone.classList.remove("drop-ready"));
buddy.addEventListener("drop", (e) => {
  e.preventDefault();
  phone.classList.remove("drop-ready");
  const str = (e.dataTransfer.getData("text/plain") || "").trim();
  if (!str) return;
  window.getSelection()?.removeAllRanges();
  setState("catch", 1200);
  setTimeout(() => openPanel("half", str.slice(0, 500)), 380);
});

page.addEventListener(
  "scroll",
  () => {
    // 临时操作条跟随可见选区；滚出视口时收起，滚回来时恢复。
    if (selected) pick.hidden = !placePick();
    if (panel || press) return;
    phone.classList.add("scrolling");
    clearTimeout(scrollTimer);
    scrollTimer = setTimeout(() => phone.classList.remove("scrolling"), 420);
  },
  { passive: true },
);

/* ---------- select text → ask / underline / note ---------- */
const pick = $("#selection");
let pickRange = null, pickTimer = 0;
function clearSelection() {
  selected = null;
  stickySelected = null;
  pickRange = null;
  clearTimeout(pickTimer);
  pick.hidden = true;
  if (window.getSelection()?.rangeCount) window.getSelection().removeAllRanges();
}
function placePick() {
  if (!selected || !pickRange || phone.classList.contains("memory-open") || phone.classList.contains("app-locked")) return false;
  const r = pickRange.getBoundingClientRect(), p = phone.getBoundingClientRect(), viewport = page.getBoundingClientRect();
  if (!r.height || r.bottom <= viewport.top || r.top >= viewport.bottom) return false;
  selected.x = r.left + r.width / 2 - p.left;
  selected.y = r.top - p.top;
  selected.h = r.height;
  pick.hidden = false;
  const width = pick.offsetWidth, height = pick.offsetHeight;
  const minimum = Math.max(8, viewport.top - p.top + 8);
  const maximum = Math.min(phone.clientHeight, viewport.bottom - p.top) - height - 8;
  const coarse = matchMedia?.("(pointer: coarse)").matches;
  let top = selected.y - height - (coarse ? 28 : 10);
  if (top < minimum) top = r.bottom - p.top + 12;
  pick.style.left = Math.max(8, Math.min(phone.clientWidth - width - 8, selected.x - width / 2)) + "px";
  pick.style.top = Math.max(minimum, Math.min(maximum, top)) + "px";
  return true;
}
function pickSelection() {
  const sel = window.getSelection();
  if (!sel?.rangeCount || sel.isCollapsed || !page.contains(sel.anchorNode) || !page.contains(sel.focusNode) || page.classList.contains("co-reading") || phone.classList.contains("memory-open") || phone.classList.contains("app-locked")) {
    selected = null;
    stickySelected = null;
    pickRange = null;
    pick.hidden = true;
    clearTimeout(pickTimer);
    return;
  }
  const str = sel.toString().trim();
  if (!str) return clearSelection();
  pickRange = sel.getRangeAt(0).cloneRange();
  const r = pickRange.getBoundingClientRect(), p = phone.getBoundingClientRect();
  selected = { str: str.slice(0, 500), x: r.left + r.width / 2 - p.left, y: r.top - p.top, h: r.height, reading: window.kanshanReading?.captureSelection(pickRange) };
  const existing = selected.reading?.entry && window.kanshanMemory?.match(selected.reading.entry);
  pick.querySelector('[data-selection="mark"]').textContent = existing ? "取消划线" : "划线";
  fox.setAttribute("facing", selected.x < buddy.offsetLeft + 44 ? "left" : "right");
  clearTimeout(pickTimer);
  const delay = matchMedia?.("(pointer: coarse)").matches ? 180 : 0;
  pickTimer = setTimeout(() => { pick.hidden = !selected || !placePick(); }, delay);
}
document.addEventListener("selectionchange", pickSelection);
window.addEventListener("resize", () => { if (selected) pick.hidden = !placePick(); });
pick.onpointerdown = (event) => {
  event.preventDefault();
  stickySelected = selected;
};
pick.onclick = (event) => {
  const control = event.target.closest("[data-selection]");
  const snap = selected || stickySelected;
  if (!control || !snap || control.disabled) return;
  if (control.dataset.selection === "ask") tossToKanshan(snap);
  else window.kanshanReading?.annotateSelection(control.dataset.selection, snap, control);
};
function tossToKanshan(snap, source = "selection") {
  if (!snap) return;
  clearSelection();
  if (phone.classList.contains("buddy-stowed")) {
    if (panel) closePanelInstant();
    quoteKind = source;
    openPanel("half", snap.str, false, "", snap);
    return;
  }
  const note = $("#note"),
    b = ballBox();
  note.textContent = snap.str.length > 16 ? snap.str.slice(0, 16) + "…" : snap.str;
  note.hidden = false;
  const w = note.offsetWidth, h = note.offsetHeight;
  const x0 = Math.max(8, Math.min(phone.clientWidth - w - 8, snap.x - w / 2)), y0 = snap.y;
  const x1 = b.left + b.width / 2 - w / 2, y1 = b.top + b.height / 2 - h / 2;
  note.style.left = x0 + "px";
  note.style.top = y0 + "px";
  window.getSelection()?.removeAllRanges();
  const ms = reduce() ? 0 : 620;
  const dx = x1 - x0, dy = y1 - y0, peak = Math.min(dy, 0) - 70;
  const frames = Array.from({ length: 9 }, (_, i) => {
    const t = i / 8;
    return { transform: `translate(${dx * t}px,${dy * t + peak * 4 * t * (1 - t)}px) rotate(${t * 220}deg) scale(${1 - t * 0.72})`, opacity: t > 0.9 ? 0.4 : 1 };
  });
  setState("catch");
  kanshanCompat.animate(note, frames, { duration: ms, easing: "cubic-bezier(.3,.1,.5,1)", fill: "forwards" }).finished.then(() => {
    kanshanCompat.cancelAnimations(note);
    note.hidden = true;
    setTimeout(() => {
      // 面板已经开着时，选中新的一段文字＝换掉当前上下文，而不是被忽略。
      if (panel) closePanelInstant();
      quoteKind = source;
      openPanel("half", snap.str, false, "", snap);
    }, reduce() ? 0 : 260);
  });
}

/* ---------- circle a region of the screen (H5 stand-in for "ask about a screenshot") ---------- */
const crop = $("#crop");
let cropDrag = null;
function startCrop() {
  stopVoice();
  if (panel) {
    const keep = panel;
    closePanelInstant();
    crop.dataset.reopen = keep;
  }
  crop.hidden = false;
  phone.classList.add("cropping");
  $("#crop-box").hidden = true;
  setState("catch", 900);
}
function closePanelInstant() {
  if (history.state?.panel) history.replaceState({ ...history.state, panel: "" }, "");
  resetPanel();
}
function textInRect(rect) {
  const out = [];
  const walker = document.createTreeWalker(page, NodeFilter.SHOW_TEXT);
  const range = document.createRange();
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const s = n.textContent;
    if (!s.trim()) continue;
    range.selectNodeContents(n);
    const r = range.getBoundingClientRect();
    if (r.bottom < rect.top || r.top > rect.bottom || r.right < rect.left || r.left > rect.right) continue;
    // keep only the characters whose boxes fall inside the circled area
    let chunk = "";
    for (let i = 0; i < s.length; i++) {
      range.setStart(n, i);
      range.setEnd(n, i + 1);
      const c = range.getBoundingClientRect();
      const cx = c.left + c.width / 2, cy = c.top + c.height / 2;
      if (cx >= rect.left && cx <= rect.right && cy >= rect.top && cy <= rect.bottom) chunk += s[i];
    }
    if (chunk.trim()) out.push(chunk.trim());
    if (out.join("").length > 520) break;
  }
  return out.join(" ").replace(/\s+/g, " ").slice(0, 500);
}
crop.addEventListener("pointerdown", (e) => {
  if (e.target.closest("button")) return;
  const p = phone.getBoundingClientRect();
  cropDrag = { x: e.clientX - p.left, y: e.clientY - p.top };
  if (window.PointerEvent && crop.setPointerCapture) crop.setPointerCapture(e.pointerId);
  const box = $("#crop-box");
  box.hidden = false;
  Object.assign(box.style, { left: cropDrag.x + "px", top: cropDrag.y + "px", width: "0px", height: "0px" });
});
crop.addEventListener("pointermove", (e) => {
  if (!cropDrag) return;
  const p = phone.getBoundingClientRect(), x = e.clientX - p.left, y = e.clientY - p.top;
  Object.assign($("#crop-box").style, {
    left: Math.min(x, cropDrag.x) + "px",
    top: Math.min(y, cropDrag.y) + "px",
    width: Math.abs(x - cropDrag.x) + "px",
    height: Math.abs(y - cropDrag.y) + "px",
  });
});
crop.addEventListener("pointerup", () => {
  if (!cropDrag) return;
  cropDrag = null;
  const box = $("#crop-box"), r = box.getBoundingClientRect();
  if (r.width < 24 || r.height < 16) {
    box.hidden = true;
    return;
  }
  const text = textInRect(r);
  if (!text) {
    notify("这块区域没有可读取的文字，换个地方圈圈看");
    box.hidden = true;
    return;
  }
  const p = phone.getBoundingClientRect();
  box.classList.add("snap");
  setTimeout(() => {
    endCrop();
    tossToKanshan({ str: text, x: r.left + r.width / 2 - p.left, y: r.top - p.top }, "crop");
  }, reduce() ? 0 : 220);
});
function endCrop() {
  crop.hidden = true;
  $("#crop-box").classList.remove("snap");
  phone.classList.remove("cropping");
  delete crop.dataset.reopen;
}
$("#crop-cancel").onclick = () => {
  const reopen = crop.dataset.reopen;
  endCrop();
  if (reopen) openPanel(reopen);
};

const voice = $("#voice"), voiceStatus = $("#voice-status"), voiceAction = $("#voice-action"), voiceLevel = $("#voice-level");
let voiceOn = false, voiceJob = null;
function detachVoiceHold(job) {
  if (!job?.held || job.stage !== "request") return;
  job.held = false;
  if (press?.long) {
    clearTimeout(press.timer);
    press = null;
    buddy.classList.remove("pressed");
  }
  voiceStatus.textContent = "允许麦克风后直接说话，说完停顿即可发送。";
}
function voiceStage(job, stage, message, action = "") {
  if (voiceJob !== job) return;
  job.stage = stage;
  voice.dataset.stage = stage;
  if (stage === "recording") voice.style.setProperty("--level", "0");
  voiceStatus.textContent = message;
  voiceAction.textContent = action;
  voiceAction.hidden = !action;
  voiceLevel.hidden = stage !== "recording";
  const fallback = stage === "error" || stage === "unavailable";
  $("#voice-type").hidden = !fallback;
  $("#voice-system").hidden = !fallback || !window.isSecureContext || !(window.AudioContext || window.webkitAudioContext);
}
function releaseMic(job) {
  clearTimeout(job.timer);
  clearTimeout(job.promptTimer);
  job.finishForegroundWait?.();
  if (job.processor) job.processor.onaudioprocess = null;
  for (const node of [job.source, job.processor, job.mute]) { try { node?.disconnect(); } catch {} }
  job.stream?.getTracks().forEach(track => track.stop());
  if (job.audio && job.audio.state !== "closed") job.audio.close().catch(() => {});
  if (job.recognizer) {
    job.recognizer.onstart = job.recognizer.onspeechend = job.recognizer.onresult = job.recognizer.onerror = job.recognizer.onend = null;
    try { job.recognizer.abort(); } catch {}
  }
}
function voiceProblem(job, message) {
  if (voiceJob !== job) return;
  releaseMic(job);
  job.blocks = [];
  voiceStage(job, "error", message, "重试录音");
}
function stopVoice() {
  if (!voiceOn) return;
  const job = voiceJob;
  voiceJob = null;
  voiceOn = false;
  releaseMic(job);
  job.blocks = [];
  voice.hidden = true;
  phone.classList.remove("listening");
  setState("idle");
}
function startVoice(source) {
  if (voiceOn) return;
  if (pending.has(ctx?.key)) return notify("等看山答完这一句，再接着问吧。");
  window.kanshanGuide?.beforeRecording();
  hideCitePop(); stopSpeaking();
  voiceOn = true;
  voice.hidden = false;
  phone.classList.add("listening");
  setState("listen");
  const job = voiceJob = {};
  if (!window.isSecureContext) voiceStage(job, "unavailable", "当前不是安全连接，无法录音。请打开 HTTPS 页面或改用文字。");
  else if (!canCaptureVoice() && !(window.SpeechRecognition || window.webkitSpeechRecognition))
    voiceStage(job, "unavailable", "此浏览器无法录音，可以改用文字。");
  else beginVoice(source === "press");
}
function canCaptureVoice() { return !!(navigator.mediaDevices?.getUserMedia && (window.AudioContext || window.webkitAudioContext)); }
function submitVoice(job, transcript) {
  if (voiceJob !== job) return;
  const question = typeof transcript === "string" ? transcript.trim().slice(0, 500) : "";
  if (!question) return voiceProblem(job, "没听清这句话，请再说一次，或改用文字。");
  const quote = selected?.str || stickySelected?.str || "";
  stopVoice();
  if (!panel) openPanel("half", quote);
  if (pending.has(ctx?.key)) return notify("这条语音未发送。等看山答完，再试一次吧。");
  sendMessage(question, "real");
}
function packVoice(job) {
  const samples = new Float32Array(job.count);
  let offset = 0;
  for (const block of job.blocks) { samples.set(block, offset); offset += block.length; }
  const step = job.rate / 16000, length = Math.min(320000, Math.floor(samples.length / step));
  const buf = new ArrayBuffer(44 + length * 2), view = new DataView(buf);
  function label(pos, str) { for (let index=0; index<str.length; index++) view.setUint8(pos+index, str.charCodeAt(index)); }
  label(0,"RIFF"); view.setUint32(4,36+length*2,true); label(8,"WAVE"); label(12,"fmt "); view.setUint32(16,16,true);
  view.setUint16(20,1,true); view.setUint16(22,1,true); view.setUint32(24,16000,true); view.setUint32(28,32000,true);
  view.setUint16(32,2,true); view.setUint16(34,16,true); label(36,"data"); view.setUint32(40,length*2,true);
  for(let index=0; index<length; index++) {
    const first=Math.floor(index*step), last=Math.min(samples.length,Math.max(first+1,Math.floor((index+1)*step)));
    let sum=0; for(let pos=first;pos<last;pos++) sum+=samples[pos];
    view.setInt16(44+index*2,Math.round(Math.max(-1,Math.min(1,sum/(last-first)))*32767),true);
  }
  return buf;
}
async function endVoiceHold() {
  const job = voiceJob;
  if (!job) return;
  if (job.stage === "native-ended") return submitVoice(job, job.transcript);
  if (job.stage === "native") {
    voiceStage(job, "sending", "看山在想怎么回答…");
    try { job.recognizer.stop(); } catch { voiceProblem(job, "没听清这句话，请再说一次。"); }
    return;
  }
  if (job.stage !== "recording" && job.stage !== "decoded") return;
  releaseMic(job);
  if (!job.count || job.signal < job.rate * .06) return voiceProblem(job, "麦克风没有收到有效声音，未上传。请检查系统录音权限、蓝牙耳机，或用输入法麦克风。");
  if (job.stage === "recording" && !job.held && !job.heardSpeech) return voiceProblem(job, "没有听清你说的话，未上传。请靠近麦克风再试。");
  if (job.count < job.rate * .25) return voiceProblem(job, "录音太短，请说完一句再结束。");
  const audio = packVoice(job); job.blocks = [];
  voiceStage(job, "sending", "看山在想怎么回答…");
  try {
    const result = await (await liveRequest("asr", {method:"POST",headers:{"Content-Type":"audio/wav"},body:audio})).json();
    submitVoice(job, result.text);
  } catch (error) {
    const message = ["audio_silent", "audio_empty"].includes(error.code) ? "没听清这句话，请再说一次。"
      : error.code === "asr_config" ? "语音识别暂不可用，请改用文字提问。"
      : error.code === "asr_limit" ? "语音提问次数较多，请稍后再试或改用文字。" : "暂时收不到这条语音，请重试或改用文字。";
    voiceProblem(job, message);
  }
}
async function beginVoice(held = false) {
  const job = voiceJob = {held, count:0, signal:0, blocks:[], voicedRun:0, quietRun:0, heardSpeech:false, noiseFloor:.0005};
  const listening = () => voiceStage(job, job.recognizer ? "native" : "recording",
    job.held ? "看山在听，松手发送。" : "看山在听，说完停顿即可发送。");
  voiceStage(job, "request", held ? "请允许使用麦克风，不用重新长按。" : "请允许使用麦克风，随后直接说话。");
  if (held && canCaptureVoice() && navigator.permissions?.query) {
    try {
      navigator.permissions.query({name:"microphone"}).then(permission => {
        if (voiceJob === job && permission.state === "prompt") detachVoiceHold(job);
      }).catch(() => {});
    } catch {}
  }
  try {
    if (!canCaptureVoice()) {
      const Native = window.SpeechRecognition || window.webkitSpeechRecognition;
      const recognizer = job.recognizer = new Native(); let transcript = "";
      recognizer.lang = "zh-CN"; recognizer.interimResults = false;
      recognizer.onresult = event => { transcript = Array.from(event.results, row => row[0].transcript).join(""); };
      recognizer.onspeechend = () => { if (voiceJob === job && !job.held && job.stage === "native") endVoiceHold(); };
      recognizer.onerror = event => voiceProblem(job, event.error === "not-allowed" ? "没有获得麦克风权限。" : "浏览器未能识别人声，请重试或改用文字。");
      recognizer.onstart = () => {
        if (voiceJob !== job || job.stage !== "request") return;
        if (document.hidden) return voiceProblem(job, "请回到页面后再开始录音。");
        clearTimeout(job.timer); listening(); job.timer = setTimeout(endVoiceHold, 20000);
      };
      recognizer.onend = () => {
        if (voiceJob !== job) return;
        if (job.held && job.stage === "native") {
          job.transcript = transcript;
          voiceStage(job, "native-ended", "松手发送。");
        } else submitVoice(job, transcript);
      };
      recognizer.start(); return;
    }
    const Context = window.AudioContext || window.webkitAudioContext;
    const audio = job.audio = new Context();
    const resumed = audio.resume().then(() => true, () => false);
    const mic = navigator.mediaDevices.getUserMedia({audio:true}).then(stream => {
      if (voiceJob !== job || job.stage !== "request") { stream.getTracks().forEach(track => track.stop()); return; }
      job.stream = stream;
      if (document.hidden) stream.getTracks().forEach(track => { track.enabled = false; });
    });
    await mic;
    if (voiceJob !== job || job.stage !== "request") return;
    if (document.hidden) {
      await new Promise(resolve => {
        const onVisible = () => { if (!document.hidden) job.finishForegroundWait(); };
        job.finishForegroundWait = () => {
          clearTimeout(job.timer);
          document.removeEventListener("visibilitychange", onVisible);
          job.finishForegroundWait = null;
          resolve();
        };
        document.addEventListener("visibilitychange", onVisible);
        job.timer = setTimeout(() => voiceProblem(job, "请回到页面后再开始录音。"), 3000);
      });
    }
    if (voiceJob !== job || job.stage !== "request") return;
    job.stream.getTracks().forEach(track => { track.enabled = true; });
    const ready = await resumed;
    if (voiceJob !== job || job.stage !== "request") return;
    if (!ready) throw new Error("audio unavailable");
    if (document.hidden) return voiceProblem(job, "请回到页面后再开始录音。");
    job.rate = audio.sampleRate;
    job.source = audio.createMediaStreamSource(job.stream);
    job.processor = audio.createScriptProcessor(2048,1,1);
    job.mute = audio.createGain(); job.mute.gain.value = 0;
    job.processor.onaudioprocess = event => {
      if (voiceJob !== job || job.stage !== "recording") return;
      const frame = event.inputBuffer.getChannelData(0), data = frame.slice(0, Math.min(frame.length, job.rate*20-job.count));
      let power=0; for (const sample of data) power+=sample*sample;
      const rms = Math.sqrt(power/Math.max(1,data.length));
      voiceLevel.value = Math.min(1, rms*10);
      voice.style.setProperty("--level", String(Math.min(1, rms*18)));
      if (rms>.0007) {
        if (!job.signal) voiceStatus.textContent=job.held ? "看山在听，松手发送。" : "看山在听，说完停顿即可发送。";
        job.signal+=data.length;
      }
      job.blocks.push(data); job.count+=data.length;
      if (!job.held) {
        const active = rms > Math.max(.0014, job.noiseFloor * 2.5);
        if (active) {
          job.voicedRun += data.length;
          if (job.voicedRun >= job.rate * .16) job.heardSpeech = true;
          job.quietRun = 0;
        } else {
          job.noiseFloor += .08 * (rms - job.noiseFloor);
          job.voicedRun = 0;
          if (job.heardSpeech) job.quietRun += data.length;
        }
        if (job.quietRun >= job.rate * 1.4) return endVoiceHold();
      }
      if (job.count>=job.rate*20) endVoiceHold();
    };
    job.source.connect(job.processor); job.processor.connect(job.mute); job.mute.connect(audio.destination);
    clearTimeout(job.timer); voiceLevel.value=0;
    listening();
    job.promptTimer=setTimeout(() => {if(!job.signal && job.stage==="recording") voiceStatus.textContent="暂未收到声音，请检查麦克风或蓝牙输入。";},2000);
    job.timer=setTimeout(endVoiceHold,20000);
  } catch(error) {
    voiceProblem(job, error.name === "NotAllowedError" || error.name === "SecurityError" ? "网站未获得麦克风权限，请在浏览器的网站设置中允许录音。" : "无法打开音频输入，请检查麦克风是否被其他应用占用，或改用输入法麦克风。");
  }
}
$("#voice-system").onclick = () => { const file = $("#voice-file"); file.value=""; file.click(); };
$("#voice-file").onchange = async event => {
  const file = event.target.files[0];
  if (!file || !voiceOn) return;
  const job = voiceJob = { blocks: [], count: 0, signal: 0 };
  voiceStage(job, "decoding", "正在读取所选录音…");
  try {
    if (file.size > 4000000) throw Error("请选择 20 秒以内的短录音（文件不超过 4 MB）。");
    const Context = window.AudioContext || window.webkitAudioContext;
    const audio = job.audio = new Context();
    const bytes = await new Promise((resolve,reject) => { const reader=new FileReader(); reader.onload=()=>resolve(reader.result); reader.onerror=()=>reject(Error("无法读取录音文件。")); reader.readAsArrayBuffer(file); });
    if (voiceJob !== job) return;
    const decoded = await new Promise((resolve,reject) => audio.decodeAudioData(bytes,resolve,reject));
    if (voiceJob !== job) return;
    if (decoded.duration > 20.01) throw Error("请选择 20 秒以内的短录音。");
    job.rate=decoded.sampleRate; job.count=decoded.length;
    let bestSignal=-1;
    for (let channel=0; channel<decoded.numberOfChannels; channel++) {
      const data=decoded.getChannelData(channel); let signal=0;
      for (const sample of data) if(Math.abs(sample)>.0007) signal++;
      if(signal>bestSignal) { bestSignal=signal; job.signal=signal; job.blocks=[data]; }
    }
    if (job.signal < job.rate*.06) return voiceProblem(job,"所选录音没有有效声音，未上传。请检查系统录音机能否正常回放。");
    voiceStage(job,"decoded","用这段录音问看山吗？","发送这段录音");
  } catch (error) {voiceProblem(job, error.name === "Error" ? error.message : "当前浏览器无法读取该录音格式，请选择 WAV、MP3 或改用文字。");}
};
voiceAction.onclick = () => {
  const stage=voiceJob?.stage;
  if(stage==="error") return beginVoice();
  if(stage==="recording" || stage==="native" || stage==="decoded") return endVoiceHold();
};
$("#voice-cancel").onclick = () => stopVoice();
$("#voice-type").onclick = () => { stopVoice(); if(!panel) openPanel("half"); input.focus(); };
window.addEventListener("pagehide", () => stopVoice());
window.addEventListener("popstate", () => stopVoice());
window.addEventListener("blur", () => detachVoiceHold(voiceJob));
document.addEventListener("visibilitychange", () => {
  if (!document.hidden || !voiceOn) return;
  if (voiceJob.stage === "request") {
    detachVoiceHold(voiceJob);
    voiceJob.stream?.getTracks().forEach(track => { track.enabled = false; });
  } else if (["recording","native","native-ended"].includes(voiceJob.stage)) stopVoice();
});

window.addEventListener("keydown", (e) => {
  if (e.key !== "Escape") return;
  if (voiceOn) stopVoice();
  else if (!crop.hidden) $("#crop-cancel").click();
  else if (panel) closePanel();
  else if (!pick.hidden) window.getSelection().removeAllRanges();
});
function showHistory() {
  const st = history.state || {},
    mode = st.panel;
  // Opening or closing the panel only changes history state. Rebuilding the page for it
  // made the feed flash on every close, so render only when the route itself changed.
  const rerender = !page.firstElementChild || location.hash !== renderedHash;
  if (rerender) renderScreen();
  if (mode) openPanel(mode, st.quote || "", true, st.discussURL || "");
  else if (!rerender) resetPanel();
}
window.addEventListener("popstate", showHistory);
if (!history.state) history.replaceState({ depth: 0, y: 0, tab: "home" }, "");
if ("scrollRestoration" in history) history.scrollRestoration = "manual";
showHistory();

/* ---------- first visit: Kanshan hops up from behind the bottom bar ---------- */
function introKanshan() {
  const tip = () => {
    if (route.name !== "home" || panel || kanshanCompat.session.getItem("kanshan-tip")) return;
    kanshanCompat.session.setItem("kanshan-tip", "1");
    const t = $("#buddy-tip");
    t.hidden = false;
    setTimeout(() => (t.hidden = true), 5200);
  };
  if (nav.hidden || panel) return;
  if (kanshanCompat.session.getItem("kanshan-intro")) return tip();
  kanshanCompat.session.setItem("kanshan-intro", "1");
  if (reduce() || prefs.quiet) return tip();
  buddy.style.visibility = "hidden";
  setTimeout(() => {
    buddy.style.visibility = "";
    kanshanCompat.animate(buddy,
        [
          { transform: "translateY(12px)", opacity: 0 },
          { transform: "none", opacity: 1 },
        ],
        { duration: 450, easing: "ease-out" },
      )
      .finished.then(() => {
        if (!panel && !nav.hidden) setState("greet");
        tip();
      });
  }, 500);
}

/* ---------- idle chatter: Kanshan pipes up now and then while you browse ---------- */
const chatter = (() => {
  const el = document.createElement("div");
  el.id = "buddy-say";
  el.setAttribute("role", "status");
  el.setAttribute("aria-live", "polite");
  el.hidden = true;
  buddyFigure.append(el);
  const rand = (a, b) => a + Math.random() * (b - a);
  let timer, hideTimer, unanswered = 0, lastActive = performance.now();
  const hide = () => {
    clearTimeout(hideTimer);
    el.hidden = true;
  };
  chatterHide = hide;
  const busy = () =>
    phone.classList.contains("buddy-stowed") || panel || prefs.quiet || reduce() || document.hidden || press || voiceOn ||
    // 登录门还没走完时 #buddy 是藏着的，别让气泡悬在空中。
    !$("#gate").hidden ||
    phone.classList.contains("dragging") || !$("#buddy-tip").hidden ||
    (fox.getAttribute("state") || "idle") !== "idle" || fox.clip !== "idle" ||
    performance.now() - lastActive > 75000; // 该打瞌睡了，别说话
  const speak = () => {
    const line = personalityQuote(Math.random() < 0.25 ? route.name : "");
    el.textContent = line;
    el.hidden = false;
    unanswered++;
    clearTimeout(hideTimer);
    hideTimer = setTimeout(hide, Math.min(7000, Math.max(3000, 2400 + 120 * line.length)));
  };
  const schedule = (ms) => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (unanswered >= currentPersonality().limit) return;
      if (busy()) return schedule(rand(2500, 4500));
      speak();
      schedule(rand(...currentPersonality().interval));
    }, ms);
  };
  const poke = () => {
    lastActive = performance.now();
    hide();
    if (unanswered >= currentPersonality().limit) {
      unanswered = 0;
      schedule(rand(...currentPersonality().interval));
    } else unanswered = 0;
  };
  for (const type of ["pointerdown", "keydown", "wheel"]) addEventListener(type, poke, { passive: true, capture: true });
  page.addEventListener("scroll", poke, { passive: true });
  const reset = () => {
    hide();
    unanswered = 0;
    lastActive = performance.now();
    schedule(rand(...currentPersonality().first));
  };
  reset();
  return { hide, reset };
})();
