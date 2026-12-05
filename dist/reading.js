"use strict";
const readingMode = (() => {
  const tray = document.createElement("section");
  tray.id = "read-tools";
  tray.hidden = true;
  tray.setAttribute("aria-label", "看山：选取原文");
  tray.innerHTML = '<p role="status">点选正文，不用长按</p><div><button type="button" data-read="ask">问看山</button><button type="button" data-read="mark">划线</button><button type="button" data-read="note">记笔记</button><button type="button" data-read="extend" aria-pressed="false">跨段</button><button type="button" data-read="done">完成</button></div>';
  phone.append(tray);
  let active = false, chosen = null, extending = false, key = "", marks = [];
  const chosenRows = new Set();
  const paragraphs = () => [...page.querySelectorAll("p[data-selectable], [data-selectable] p")];
  const identity = () => window.kanshanUser?.id || window.kanshanUser?.name || model.name || "guest";
  const storageKey = () => "reading-marks:" + identity() + ":" + routeKey();
  const entryFor = (paragraph) => ({ paragraph: paragraphs().indexOf(paragraph), text: paragraph.textContent.trim(), quote: paragraph.textContent.trim() });
  function apply() {
    paragraphs().forEach((paragraph) => {
      const cloudMark = window.kanshanMemory?.match(entryFor(paragraph));
      const marked = Boolean(cloudMark) || marks.includes(paragraph.textContent.trim());
      paragraph.classList.toggle("reading-mark", marked);
      paragraph.classList.toggle("reading-chosen", active && chosenRows.has(paragraph));
      if (active) {
        paragraph.setAttribute("tabindex", "0");
        paragraph.setAttribute("role", "button");
        paragraph.setAttribute("aria-pressed", String(chosenRows.has(paragraph)));
      } else {
        paragraph.removeAttribute("tabindex");
        paragraph.removeAttribute("role");
        paragraph.removeAttribute("aria-pressed");
      }
      if (marked) paragraph.setAttribute("aria-description", cloudMark ? "已存入看山记忆" : "旧划线，仅此浏览器可见");
      else paragraph.removeAttribute("aria-description");
    });
  }
  function refresh() {
    const next = storageKey();
    if (key !== next) {
      if (key) clearSelection();
      key = next;
      marks = loadData(key, []);
      if (!Array.isArray(marks)) marks = [];
      active = false;
      chosen = null;
      chosenRows.clear();
      extending = false;
      tray.hidden = true;
      page.classList.remove("co-reading");
    }
    apply();
    if (active) updateTray();
  }
  function setActive(value) {
    if (value && !paragraphs().length) return;
    if (value) {
      clearSelection();
      window.kanshanEvidence?.dismiss();
    }
    active = value;
    page.classList.toggle("co-reading", active);
    tray.hidden = !active;
    if (!active) {
      chosen = null;
      chosenRows.clear();
      extending = false;
    }
    updateTray();
    apply();
    window.kanshanEvidence?.refresh();
  }
  function choose(paragraph) {
    const list = paragraphs(), first = extending && chosen ? chosen.paragraph : list.indexOf(paragraph), last = list.indexOf(paragraph);
    const rows = list.slice(Math.min(first, last), Math.max(first, last) + 1);
    const range = document.createRange();
    range.setStart(rows[0], 0);
    range.setEnd(rows[rows.length - 1], rows[rows.length - 1].childNodes.length);
    const result = captureSelection(range);
    if (result.error) return notify(result.error);
    chosen = result.entry;
    chosenRows.clear();
    rows.forEach((row) => chosenRows.add(row));
    extending = false;
    apply();
    updateTray();
  }
  function updateTray() {
    window.kanshanGuide?.refresh();
    const text = chosen?.quote || "";
    tray.querySelector("p").textContent = extending ? "再点选末段，两个段落之间的正文会一起选中。" : chosen ? (chosenRows.size > 1 ? `已选 ${chosenRows.size} 段：` : "已选：") + text.slice(0, 52) + (text.length > 52 ? "…" : "") : "点选正文即可划线；需要多段时，选好首段后点「跨段」，再点末段。";
    tray.querySelector('[data-read="extend"]').setAttribute("aria-pressed", String(extending));
    tray.querySelector('[data-read="mark"]').textContent = chosen && window.kanshanMemory?.match(chosen) ? "取消划线" : marks.includes(text) ? "存入记忆" : "划线";
    tray.querySelectorAll('[data-read]:not([data-read="done"])').forEach((control) => { control.disabled = !chosen || (extending && control.dataset.read !== "extend"); });
  }
  function captureSelection(range) {
    const list = paragraphs();
    const boundary = (node, offset, first) => {
      const element = node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement;
      const inside = element?.closest("p[data-selectable], [data-selectable] p");
      if (inside) return list.indexOf(inside);
      let child = node.childNodes[offset - (first ? 0 : 1)];
      while (child?.nodeType === Node.TEXT_NODE && !child.textContent.trim()) child = first ? child.nextSibling : child.previousSibling;
      return list.indexOf(child);
    };
    const start = boundary(range.startContainer, range.startOffset, true), end = boundary(range.endContainer, range.endOffset, false);
    const rows = list.slice(start, end + 1);
    if (start < 0 || end < start || rows.some((row, index) => index && rows[index - 1].nextElementSibling !== row)) return { key, error: "请选择同一篇正文内的连续文字，不含标题或操作按钮。" };
    const pieces = rows.map((row, index) => {
      const part = document.createRange();
      part.selectNodeContents(row);
      if (row.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset);
      if (row.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
      return { paragraph: start + index, text: row.textContent.trim(), quote: part.toString().trim() };
    });
    while (pieces.length && !pieces[0].quote) pieces.shift();
    while (pieces.length && !pieces[pieces.length - 1].quote) pieces.pop();
    if (!pieces.length) return { key, error: "没有找到对应原文，请重新选取。" };
    const text = pieces.map((part) => part.text).join("\n"), quote = pieces.map((part) => part.quote).join("\n");
    if (Array.from(text).length > 6000) return { key, error: "选区涉及的正文超过 6000 字，请分两次划线。" };
    if (text.indexOf(quote) < 0) return { key, error: "没有找到对应原文，请重新选取。" };
    if (text.indexOf(quote) !== text.lastIndexOf(quote)) return { key, error: "这几个字在原文中出现了多次，请多选几个字以确定划线位置。" };
    return { key, entry: { paragraph: pieces[0].paragraph, text, quote } };
  }
  function resolveAnchor(entry, list = paragraphs()) {
    const first = entry.paragraph, start = entry.text.indexOf(entry.quote), end = start + entry.quote.length;
    if (start < 0 || !list[first]) return [];
    const parts = [];
    let offset = 0;
    for (let index = first; index < list.length; index++) {
      const text = list[index].textContent.trim();
      if (index > first && list[index - 1].nextElementSibling !== list[index]) return [];
      if (!entry.text.startsWith(text, offset)) return [];
      const from = Math.max(0, start - offset), to = Math.min(text.length, end - offset);
      if (from < to) parts.push({ paragraph: index, text, quote: text.slice(from, to), offset: from });
      offset += text.length;
      if (offset === entry.text.length) return parts;
      if (entry.text[offset++] !== "\n") return [];
    }
    return [];
  }
  async function mark(entry, control) {
    if (control.disabled) return false;
    const existing = window.kanshanMemory?.match(entry), previousKey = key;
    if (existing?.note && !confirm("取消这条划线会同时删除它的笔记，确定吗？")) return false;
    control.disabled = true;
    const result = existing ? await window.kanshanMemory.remove(existing) : await window.kanshanMemory?.saveHighlight(entry);
    control.disabled = false;
    if (!result || key !== previousKey) return false;
    marks = marks.filter((item) => item !== entry.text);
    saveData(key, marks);
    apply();
    if (chosen) updateTray();
    return true;
  }
  async function annotateSelection(action, snapshot, control) {
    const source = snapshot?.reading;
    if (!source || source.key !== storageKey()) return notify("页面或账号已切换，请重新选择原文。");
    if (source.error) return notify(source.error);
    const entry = source.entry;
    if (!resolveAnchor(entry).length) return notify("原文已变化，请重新选择后保存。");
    if (action === "note") {
      clearSelection();
      window.kanshanMemory?.edit({ ...entry, kind: "note" }, true);
    } else if (action === "mark" && await mark(entry, control)) clearSelection();
  }
  page.addEventListener("click", (event) => {
    if (!active || event.target.closest("a,button,input,textarea")) return;
    const paragraph = event.target.closest("p[data-selectable], [data-selectable] p");
    if (!paragraph || !page.contains(paragraph)) return;
    event.preventDefault();
    choose(paragraph);
  }, true);
  page.addEventListener("keydown", (event) => {
    if (!active || !["Enter", " "].includes(event.key)) return;
    const paragraph = event.target.closest('p[role="button"]');
    if (!paragraph || !page.contains(paragraph)) return;
    event.preventDefault();
    choose(paragraph);
  });
  tray.addEventListener("click", async (event) => {
    const action = event.target.closest("[data-read]")?.dataset.read;
    if (!action) return;
    if (action === "done") return setActive(false);
    if (!chosen) return notify("先点选一段正文");
    if (!resolveAnchor(chosen).length) return notify("原文已变化，请重新选取");
    if (action === "extend") { extending = !extending; updateTray(); return; }
    const text = chosen.quote;
    if (action === "mark") {
      await mark(chosen, event.target.closest("button"));
    } else if (action === "note") {
      window.kanshanMemory?.edit({ ...chosen, kind: "note" }, true);
    } else if (action === "ask") {
      const quote = text.slice(0, 500);
      setActive(false);
      if (panel) closePanelInstant();
      quoteKind = "selection";
      openPanel("half", quote);
    }
  });
  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape" && active && !phone.classList.contains("memory-open")) {
      event.preventDefault();
      setActive(false);
      buddy.focus({ preventScroll: true });
    }
  });
  const observer = new MutationObserver(() => refresh());
  observer.observe(page, { childList: true, subtree: true });
  function forgetLocal(entry) {
    marks = marks.filter((text) => text !== entry.text);
    saveData(key, marks);
  }
  return { refresh, forgetLocal, captureSelection, resolveAnchor, annotateSelection, start: () => setActive(true), stop: () => setActive(false), toggle: () => setActive(!active) };
})();
window.kanshanReading = readingMode;
readingMode.refresh();
