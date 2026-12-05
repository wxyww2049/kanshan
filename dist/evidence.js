"use strict";
window.kanshanEvidence = (() => {
  const tray = document.createElement("section");
  tray.id = "reading-evidence";
  tray.hidden = true;
  tray.setAttribute("aria-label", "原文依据");
  tray.innerHTML = '<div class="evidence-heading"><b>原文依据</b><button type="button" data-evidence-action="dismiss" aria-label="关闭原文依据">×</button></div><p role="status"></p><div class="evidence-actions"><button type="button" data-evidence-action="save">划线并记住</button><button type="button" data-evidence-action="note">写笔记</button><button type="button" data-evidence-action="next">下一处</button><button type="button" data-evidence-action="back">回到回答</button></div>';
  phone.append(tray);
  const progress = new Map(), painted = new WeakMap();
  let key = "", saved = [], preview = null, glow = null, timer = 0, frame = 0;
  const paragraphs = () => [...page.querySelectorAll("p[data-selectable], [data-selectable] p")];
  const identity = () => String(window.kanshanUser?.id || window.kanshanUser?.name || model.name || "guest");
  const storageKey = () => "reading-quotes:" + identity() + ":" + routeKey();
  const sameQuote = (first, second) => first.paragraph === second.paragraph && first.text === second.text && first.quote === second.quote;
  function allSaved(list) {
    const entries = [...saved];
    for (const card of window.kanshanMemory?.annotations() || []) {
      if (list[card.paragraph]?.textContent.trim() === card.text) {
        if (card.quote !== card.text) entries.unshift(card);
      } else if (card.text.includes("\n")) {
        for (const part of readingMode.resolveAnchor(card, list)) entries.push({ ...part, anchor: card });
      }
    }
    return entries;
  }
  function readProgress(list) {
    const stamp = list.map((paragraph) => paragraph.textContent.trim()).join("\n");
    const owner = identity() + ":" + routeKey();
    let record = progress.get(owner);
    if (!record || record.stamp !== stamp) {
      record = { stamp, through: -1 };
      progress.set(owner, record);
    }
    if (route.name !== "story" || panel || document.hidden || phone.classList.contains("app-locked")) return record;
    let bottom = Math.min(page.getBoundingClientRect().bottom, phone.getBoundingClientRect().bottom) - 8;
    for (const overlay of [$("#read-tools"), tray]) {
      if (overlay && !overlay.hidden && getComputedStyle(overlay).display !== "none") bottom = Math.min(bottom, overlay.getBoundingClientRect().top - 8);
    }
    list.forEach((paragraph, index) => {
      if (paragraph.getBoundingClientRect().bottom <= bottom) record.through = Math.max(record.through, index);
    });
    return record;
  }
  function capture(quote = "") {
    const list = paragraphs();
    if (!list.length && route.name !== "story") return null;
    const record = readProgress(list);
    if (quote) {
      const matches = list.map((paragraph, index) => ({ index, text: paragraph.textContent.trim() })).filter((row) => row.text.includes(quote));
      if (matches.length === 1) record.through = Math.max(record.through, matches[0].index);
    }
    let used = 0;
    const rows = [];
    list.forEach((paragraph, index) => {
      const text = paragraph.textContent.trim();
      if (route.name === "story" && index > record.through) return;
      if (!text || text.length > 1200 || rows.length >= 24 || used + text.length > 2400) return;
      rows.push({ id: index, text });
      used += text.length;
    });
    return { document: routeKey(), owner: identity(), paragraphs: rows, limited: rows.length < list.length };
  }
  function validate(source, items) {
    if (!source || !Array.isArray(source.paragraphs) || !Array.isArray(items)) return [];
    const valid = [];
    for (const item of items.slice(0, 12)) {
      if (!item || !Number.isInteger(item.paragraph) || typeof item.quote !== "string" || item.quote.length < 8 || item.quote.length > 320) continue;
      const row = source.paragraphs.find((entry) => entry.id === item.paragraph);
      if (!row || row.text.split(item.quote).length !== 2) continue;
      const entry = { paragraph: item.paragraph, text: row.text, quote: item.quote };
      if (!valid.some((candidate) => sameQuote(candidate, entry))) valid.push(entry);
      if (valid.length === 3) break;
    }
    return valid;
  }
  function paintParagraph(paragraph, index, entries) {
    const text = paragraph.textContent.trim();
    const quotes = entries.filter((entry) => entry.paragraph === index && entry.text === text);
    const transient = glow?.paragraph === index && glow.text === text ? glow : null;
    const selecting = page.classList.contains("co-reading");
    const stamp = JSON.stringify([text, quotes, transient, selecting]);
    if (painted.get(paragraph) === stamp) return;
    painted.set(paragraph, stamp);
    const old = [...paragraph.querySelectorAll("span[data-reading-ink]")];
    old.forEach((span) => span.replaceWith(...span.childNodes));
    if (!old.length && !quotes.length && !transient) return;
    paragraph.normalize();
    const content = paragraph.textContent;
    const ranges = [...quotes.map((entry) => ({ ...entry, saved: true })), ...(transient ? [{ ...transient, transient: true }] : [])]
      .filter((entry) => entry.offset !== undefined || content.split(entry.quote).length === 2)
      .map((entry) => {
        const start = entry.offset === undefined ? content.indexOf(entry.quote) : content.length - content.trimStart().length + entry.offset;
        return { ...entry, start, end: start + entry.quote.length };
      });
    const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT), nodes = [];
    let offset = 0;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      nodes.push({ node, start: offset, end: offset + node.textContent.length });
      offset += node.textContent.length;
    }
    for (const row of nodes) {
      const hits = ranges.filter((range) => range.start < row.end && range.end > row.start);
      if (!hits.length) continue;
      const boundaries = [...new Set([row.start, row.end, ...hits.flatMap((range) => [Math.max(row.start, range.start), Math.min(row.end, range.end)])])].sort((first, second) => first - second);
      const fragment = document.createDocumentFragment();
      for (let position = 0; position < boundaries.length - 1; position++) {
        const start = boundaries[position], end = boundaries[position + 1];
        const covers = hits.filter((range) => range.start <= start && range.end >= end);
        const piece = document.createTextNode(row.node.textContent.slice(start - row.start, end - row.start));
        if (!covers.length) fragment.append(piece);
        else {
          const span = document.createElement("span");
          span.dataset.readingInk = "true";
          span.classList.toggle("reading-saved-quote", covers.some((range) => range.saved));
          span.classList.toggle("reading-evidence-glow", covers.some((range) => range.transient));
          const savedRange = covers.find((range) => range.saved);
          if (savedRange) {
            span.dataset.readingQuote = savedRange.quote;
            if (savedRange.anchor) span.dataset.readingGroup = savedRange.anchor.id;
            if (!selecting && !row.node.parentElement.closest("a,button")) {
              span.tabIndex = 0;
              span.setAttribute("role", "button");
              span.setAttribute("aria-label", "管理这条划线");
            }
          }
          span.append(piece);
          fragment.append(span);
        }
      }
      row.node.replaceWith(fragment);
    }
  }
  function refresh() {
    const next = storageKey();
    if (key !== next) {
      dismiss();
      key = next;
      const data = loadData(key, []);
      saved = Array.isArray(data) ? data.filter((entry) => entry && Number.isInteger(entry.paragraph) && typeof entry.text === "string" && typeof entry.quote === "string" && entry.quote.length >= 8 && entry.quote.length <= 320).slice(-100) : [];
    }
    const list = paragraphs();
    readProgress(list);
    if (preview && (preview.source.document !== routeKey() || preview.source.owner !== identity())) dismiss();
    const entries = allSaved(list);
    list.forEach((row, index) => paintParagraph(row, index, entries));
  }
  function dismiss() {
    clearTimeout(timer);
    preview = null;
    glow = null;
    tray.hidden = true;
    phone.classList.remove("evidence-open");
  }
  function showItem(locate = true) {
    const entry = preview.items[preview.index];
    const anchor = entry.anchor || entry;
    const paragraph = paragraphs()[entry.paragraph];
    if (!paragraph || paragraph.textContent.trim() !== entry.text) {
      dismiss();
      refresh();
      return notify("原文已变化，无法准确定位这条依据");
    }
    glow = entry;
    clearTimeout(timer);
    tray.hidden = false;
    phone.classList.add("evidence-open");
    tray.querySelector("b").textContent = preview.resume ? `原文依据 ${preview.index + 1}/${preview.items.length} · 临时点亮，不会自动保存` : window.kanshanMemory?.match(anchor) ? "你保存的划线 · 看山记忆" : "旧划线 · 仅此浏览器可见";
    tray.querySelector("p").textContent = anchor.quote;
    tray.querySelector('[data-evidence-action="save"]').textContent = window.kanshanMemory?.match(anchor) ? "取消划线" : "划线并记住";
    tray.querySelector('[data-evidence-action="next"]').hidden = preview.items.length < 2;
    tray.querySelector('[data-evidence-action="back"]').textContent = preview.resume ? "回到回答" : "完成";
    refresh();
    const target = paragraph.querySelector(".reading-evidence-glow") || paragraph;
    const visible = page.getBoundingClientRect();
    const bottom = Math.min(visible.bottom, tray.getBoundingClientRect().top) - 16;
    if (locate) page.scrollTo({ top: Math.max(0, page.scrollTop + target.getBoundingClientRect().top - visible.top - Math.max(24, (bottom - visible.top) * 0.25)), behavior: reduce() ? "auto" : "smooth" });
    timer = setTimeout(() => { glow = null; refresh(); }, 5000);
  }
  function show(message) {
    const source = message?.reading;
    if (!source || source.document !== routeKey() || source.owner !== identity()) return notify("请回到提问时的原文再查看依据");
    const items = validate(source, message.evidence);
    if (!items.length) return notify("本次没有可准确定位的原句");
    if (items.some((entry) => paragraphs()[entry.paragraph]?.textContent.trim() !== entry.text)) return notify("原文已变化，无法准确定位这条依据");
    const resume = { mode: panel || "half", quote: ctx?.quote || "", quoteKind: ctx?.quoteKind || "" };
    if (page.classList.contains("co-reading")) readingMode.toggle();
    input.blur();
    stopSpeaking();
    if (panel) closePanelInstant();
    dismiss();
    preview = { source, items, index: 0, resume };
    showItem();
  }
  tray.addEventListener("click", async (event) => {
    const action = event.target.closest("[data-evidence-action]")?.dataset.evidenceAction;
    if (!action || !preview) return;
    if (action === "dismiss") { dismiss(); refresh(); return; }
    if (action === "next") { preview.index = (preview.index + 1) % preview.items.length; showItem(); return; }
    if (action === "back") {
      const resume = preview.resume;
      dismiss();
      refresh();
      if (!resume) return;
      quoteKind = resume.quoteKind;
      history.replaceState({ ...history.state, panel: resume.mode, quote: resume.quote }, "");
      openPanel(resume.mode, resume.quote, true);
      return;
    }
    const item = preview.items[preview.index], source = item.anchor || item;
    const entry = { paragraph: source.paragraph, text: source.text, quote: source.quote };
    if (!readingMode.resolveAnchor(entry).length) { dismiss(); refresh(); return notify("原文已变化，请重新选取"); }
    if (action === "note") window.kanshanMemory?.edit({ ...entry, kind: "note" }, true);
    if (action === "save") {
      const exists = window.kanshanMemory?.match(entry), previousKey = key;
      if (exists?.note && !confirm("取消这条划线会同时删除它的笔记，确定吗？")) return;
      const control = event.target.closest("button");
      if (control.disabled) return;
      control.disabled = true;
      const result = exists ? await window.kanshanMemory.remove(exists) : await window.kanshanMemory?.saveHighlight(entry);
      control.disabled = false;
      if (result && key === previousKey) {
        saved = saved.filter((candidate) => !sameQuote(candidate, entry));
        saveData(key, saved);
        tray.querySelector('[data-evidence-action="save"]').textContent = exists ? "划线并记住" : "取消划线";
      }
      refresh();
    }
  });
  function manageSaved(event) {
    if (panel || page.classList.contains("co-reading") || getSelection()?.toString()) return;
    if (event.target.closest("a,button,input,textarea")) return;
    const span = event.target.closest("[data-reading-quote]");
    if (!span) return;
    const paragraph = span.closest("p"), list = paragraphs(), index = list.indexOf(paragraph);
    const entry = allSaved(list).find((candidate) => candidate.paragraph === index && candidate.text === paragraph.textContent.trim() && candidate.quote === span.dataset.readingQuote && candidate.anchor?.id === span.dataset.readingGroup);
    if (!entry) return;
    event.preventDefault();
    dismiss();
    preview = { source: { document: routeKey(), owner: identity() }, items: [entry], index: 0, resume: null };
    showItem(false);
  }
  page.addEventListener("click", manageSaved);
  page.addEventListener("keydown", (event) => {
    if (["Enter", " "].includes(event.key)) manageSaved(event);
  });
  function schedule() {
    if (!frame) frame = requestAnimationFrame(() => { frame = 0; refresh(); });
  }
  page.addEventListener("scroll", schedule, { passive: true });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && preview && !panel) { dismiss(); refresh(); }
  });
  window.addEventListener("resize", schedule);
  const observer = new MutationObserver(schedule);
  observer.observe(page, { childList: true, subtree: true, characterData: true });
  schedule();
  function forgetLocal(entry) {
    saved = saved.filter((candidate) => !sameQuote(candidate, entry));
    saveData(key, saved);
  }
  return { capture, validate, show, refresh, forgetLocal, dismiss: () => { dismiss(); refresh(); } };
})();
