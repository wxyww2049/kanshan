"use strict";
window.kanshanMemory = (() => {
  let owner = "", generation = 0, version = 0, cards = null, loading = null, failure = "", query = "", editing = null, busy = false;
  let restoreFocus = null, inerted = [];
  const editor = document.createElement("section");
  editor.id = "memory-editor";
  editor.hidden = true;
  editor.setAttribute("role", "dialog");
  editor.setAttribute("aria-modal", "true");
  editor.setAttribute("aria-labelledby", "memory-editor-title");
  editor.innerHTML = '<form><div class="memory-editor-head"><h2 id="memory-editor-title">存入看山记忆</h2><button type="button" data-memory-close aria-label="关闭记忆编辑">×</button></div><blockquote></blockquote><label for="memory-note">我的笔记</label><textarea id="memory-note" maxlength="3000" rows="4" placeholder="记下你的想法，也可以只保存原文"></textarea><p class="memory-error" role="alert"></p><div class="memory-editor-actions"><button type="button" data-memory-close>取消</button><button type="submit">确认保存</button></div></form>';
  phone.append(editor);
  const identity = () => window.kanshanUser ? String(window.kanshanUser.id || window.kanshanUser.kind + ":" + window.kanshanUser.name) : "";
  const cloud = () => onlineService && window.kanshanUser?.kind !== "offline";
  const kindName = (kind) => ({ highlight: "划线", note: "笔记", conversation: "对话摘记" })[kind] || "记忆";
  const localKey = "kanshan-memories-offline-v1";
  function documentInfo(context = null) {
    const source = context || liveContext(contextNow(""));
    return { route: source.documentRoute || routeKey(), title: source.title || labels[route.name], url: source.url || "", revision: COMMUNITY.revision };
  }
  function closeEditor() {
    if (busy) return;
    editor.hidden = true;
    editing = null;
    phone.classList.remove("memory-open");
    inerted.forEach((element) => element.removeAttribute("inert"));
    inerted = [];
    if (restoreFocus?.isConnected && !phone.classList.contains("app-locked")) restoreFocus.focus({ preventScroll: true });
  }
  function reset() {
    generation++;
    version++;
    owner = identity();
    cards = null;
    loading = null;
    failure = "";
    query = "";
    busy = false;
    closeEditor();
    threads.clear();
    chatAccountEpoch++;
    pending.clear();
    stopSpeaking();
    stopVoice();
    if (panel) closePanelInstant();
    memory = [];
    log.textContent = "";
    clearSelection();
    window.kanshanReading?.refresh();
    window.kanshanEvidence?.refresh();
    paint();
  }
  function sync() {
    window.kanshanReading?.refresh();
    window.kanshanEvidence?.refresh();
    refresh();
  }
  async function load() {
    if (!window.kanshanUser) return [];
    if (owner !== identity()) reset();
    if (loading) return loading;
    if (cards) return cards;
    const token = generation, startVersion = version;
    const task = Promise.resolve().then(async () => {
      try {
        let result;
        if (cloud()) result = await (await liveRequest("memories")).json();
        else {
          let items = [];
          try { items = JSON.parse(localStorage.getItem(localKey) || "[]"); } catch {}
          result = { items: Array.isArray(items) ? items : [] };
        }
        if (token !== generation || owner !== identity()) return [];
        if (!Array.isArray(result.items)) throw new Error("记忆服务返回格式不正确，未确认同步。");
        if (startVersion === version) cards = result.items;
        failure = "";
        return cards || [];
      } catch (error) {
        if (token === generation) failure = error.message || "记忆暂时无法加载。";
        throw error;
      } finally {
        if (token === generation) { loading = null; sync(); }
      }
    });
    loading = task;
    return task;
  }
  async function mutate(data) {
    const token = generation, account = identity();
    await load();
    if (token !== generation || account !== identity() || !window.kanshanUser) throw new Error("账号已变化，请重新操作。");
    version++;
    let result;
    if (cloud()) result = await (await liveRequest("memories", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...data, confirmed: true }) })).json();
    else {
      const next = cards.slice();
      if (data.action === "clear") next.length = 0;
      else if (data.action === "delete") {
        const index = next.findIndex((card) => card.id === data.id);
        if (index < 0) throw new Error("记忆不存在。");
        next.splice(index, 1);
      }
      else if (data.action === "update") {
        const card = next.find((entry) => entry.id === data.id);
        if (!card) throw new Error("记忆不存在。");
        result = { item: { ...card, note: data.note, kind: card.kind === "conversation" ? "conversation" : data.note ? "note" : "highlight", updated_at: Date.now() } };
      } else {
        const existing = next.find((card) => card.document.route === data.document.route && (data.kind === "conversation"
          ? card.kind === "conversation" && card.question === data.question && card.answer === data.answer
          : card.kind !== "conversation" && card.paragraph === data.paragraph && card.quote === data.quote && card.text === data.text));
        if (!existing && next.length >= 300) throw new Error("记忆已达 300 条，请整理后再保存。");
        result = { item: { question: "", answer: "", note: "", ...data, id: existing?.id || "local-" + Date.now() + "-" + Math.random().toString(36).slice(2), created_at: existing?.created_at || Date.now(), updated_at: Date.now() } };
      }
      if (result?.item) { const index = next.findIndex((card) => card.id === result.item.id); if (index >= 0) next.splice(index, 1); next.unshift(result.item); }
      localStorage.setItem(localKey, JSON.stringify(next));
      result = { ...result, items: next, ok: true };
    }
    if (token !== generation || account !== identity()) throw new Error("账号已变化，本页不会显示上一账号的数据。");
    if (["delete", "clear"].includes(data.action)) {
      if (result.ok !== true) throw new Error("服务未确认删除，请重试。");
      cards = data.action === "clear" ? [] : cards.filter((card) => card.id !== data.id);
    } else {
      if (!result.item?.id) throw new Error("服务未确认保存，请重试。");
      if (data.action !== "update" || result.item.note)
        window.kanshanKnowledge?.saved(result.knowledge, result.item.kind === "highlight" ? "highlight" : "memory");
      cards = [result.item, ...cards.filter((card) => card.id !== result.item.id)];
    }
    version++;
    failure = "";
    if (result.item?.kind !== "conversation" && result.item?.document.route === routeKey()) {
      window.kanshanReading?.forgetLocal(result.item);
      window.kanshanEvidence?.forgetLocal(result.item);
    }
    sync();
    return result.item;
  }
  function annotations() {
    if (owner !== identity()) return [];
    return (cards || []).filter((card) => card.kind !== "conversation" && card.document.route === routeKey());
  }
  function match(entry) {
    return annotations().find((card) => card.paragraph === entry.paragraph && card.text === entry.text && card.quote === entry.quote);
  }
  async function saveHighlight(entry) {
    const document = documentInfo();
    try {
      const card = await mutate({ ...entry, kind: "highlight", document, note: "" });
      notify("已存入看山记忆");
      return card;
    } catch (error) { notify(error.message); return null; }
  }
  async function remove(card) {
    if (!card) return false;
    try { await mutate({ action: "delete", id: card.id }); notify("已删除这条记忆及对应划线"); return true; }
    catch (error) { notify(error.message); return false; }
  }
  function edit(data, requireNote = false) {
    if (!window.kanshanUser) return notify("请先登录后保存记忆");
    const existing = data.id ? data : data.kind === "conversation" ? cards?.find((card) => card.kind === "conversation" && card.document.route === data.document?.route && card.question === data.question && card.answer === data.answer) : match(data);
    editing = { ...data, ...(existing || {}), document: existing?.document || data.document || documentInfo(), requireNote, account: identity() };
    restoreFocus = document.activeElement;
    editor.querySelector("h2").textContent = existing ? "编辑看山记忆" : "存入看山记忆";
    editor.querySelector("blockquote").textContent = data.quote || data.question || data.answer || "";
    editor.querySelector("textarea").value = existing?.note || data.note || "";
    editor.querySelector("textarea").required = requireNote;
    editor.querySelector(".memory-error").textContent = "";
    editor.hidden = false;
    phone.classList.add("memory-open");
    inerted = [page, header, nav, buddy, sheet, $("#selection"), $("#read-tools"), $("#reading-evidence")].filter((element) => element && !element.hasAttribute("inert"));
    inerted.forEach((element) => element.setAttribute("inert", ""));
    editor.querySelector("textarea").focus({ preventScroll: true });
  }
  editor.addEventListener("click", (event) => { if (event.target.closest("[data-memory-close]")) closeEditor(); });
  editor.addEventListener("keydown", (event) => {
    if (event.key === "Escape") { event.stopPropagation(); event.preventDefault(); closeEditor(); }
    if (event.key === "Tab") {
      const elements = [...editor.querySelectorAll("button,textarea")].filter((element) => !element.disabled);
      const index = elements.indexOf(document.activeElement);
      if ((event.shiftKey && index <= 0) || (!event.shiftKey && index === elements.length - 1)) {
        event.preventDefault(); elements[event.shiftKey ? elements.length - 1 : 0].focus();
      }
    }
  });
  editor.querySelector("form").addEventListener("submit", async (event) => {
    event.preventDefault();
    if (!editing || busy) return;
    const target = editing, note = editor.querySelector("textarea").value.trim();
    if (target.requireNote && !note) return;
    if (target.account !== identity()) return closeEditor();
    busy = true;
    editor.querySelector('[type="submit"]').disabled = true;
    const token = generation;
    try {
      await mutate(target.id ? { action: "update", id: target.id, note } : { ...target, note, kind: note && target.kind !== "conversation" ? "note" : target.kind });
      if (token === generation) { busy = false; closeEditor(); window.kanshanGuide?.saved(target.quote); notify("已存入看山记忆"); }
    } catch (error) { if (token === generation) editor.querySelector(".memory-error").textContent = error.message; }
    finally { if (token === generation) busy = false; editor.querySelector('[type="submit"]').disabled = false; }
  });
  function body() {
    if (!cards) failure = "";
    if (route.id) return '<section class="memory-library memory-detail"><div id="memory-cards" aria-live="polite"></div></section>';
    return `<section class="memory-library"><div class="memory-toolbar"><p class="memory-count" role="status"></p><button data-memory="ask-all">问我的记忆</button><button data-memory="search" aria-label="搜索记忆" aria-controls="memory-search" aria-expanded="${Boolean(query)}">${icon("search", 18)}</button><details class="memory-more"><summary aria-label="更多操作">${icon("more", 20)}</summary><button data-memory="clear">清空记忆</button></details></div><form id="memory-search" ${query ? "" : "hidden"}><input id="memory-query" type="search" aria-label="搜索看山记忆" maxlength="160" placeholder="搜索原文、笔记或对话" value="${safe(query)}"></form><div id="memory-cards"></div></section>`;
  }
  function detail(card) {
    return `<article class="memory-card" data-memory-card="${safe(card.id)}"><div class="memory-card-meta"><span>${kindName(card.kind)}</span><time>${safe(new Date(card.updated_at).toLocaleDateString())}</time></div><h2>${safe(card.document.title || "阅读记忆")}</h2>${card.quote ? `<blockquote>${safe(card.quote)}</blockquote>` : ""}${card.question ? `<p class="memory-question">问：${safe(card.question)}</p><p class="memory-answer">${safe(card.answer)}</p>` : ""}${card.note ? `<p class="memory-note"><b>我的笔记</b>${safe(card.note)}</p>` : ""}<div class="memory-card-actions"><button data-memory="ask" data-id="${safe(card.id)}">问这条记忆</button><button data-memory="source" data-id="${safe(card.id)}">回到原文</button><button data-memory="edit" data-id="${safe(card.id)}">编辑笔记</button><button data-memory="delete" data-id="${safe(card.id)}">删除</button></div></article>`;
  }
  function row(card) {
    const preview = (card.note || card.question || card.quote || card.answer || "").slice(0, 120);
    return `<li><button class="memory-row" data-memory="open" data-id="${safe(card.id)}"><span class="memory-row-meta"><span>${kindName(card.kind)}</span><time>${safe(new Date(card.updated_at).toLocaleDateString())}</time></span><strong>${safe(card.document.title || "阅读记忆")}</strong><span class="memory-preview">${safe(preview)}</span></button></li>`;
  }
  function paint() {
    if (route?.name !== "memories" || !$("#memory-cards")) return;
    window.kanshanGuide?.refresh();
    if (route.id) {
      const card = cards?.find((item) => item.id === route.id);
      $("#memory-cards").innerHTML = card ? detail(card) : `<p class="memory-empty">${failure ? "暂时无法读取这条记忆。" : cards ? "这条记忆已不存在。" : "正在读取记忆…"}</p>`;
      return;
    }
    const filtered = (cards || []).filter((card) => [card.document.title, card.quote, card.note, card.question, card.answer].join("\n").toLowerCase().includes(query.toLowerCase()));
    $(".memory-count").textContent = failure || (cards ? `共 ${cards.length} 条记忆${query ? ` · 找到 ${filtered.length} 条` : ""}` : "正在读取记忆…");
    $("#memory-cards").innerHTML = filtered.length ? `<ul class="memory-list">${filtered.map(row).join("")}</ul>` : `<div class="memory-empty">${failure ? "暂时无法读取记忆，请稍后重新进入看山记忆。" : cards ? query ? "没有找到，试试原文或笔记中的关键词。" : "还没有记忆。<br>选中文字后点「划线」或「记笔记」；也可打开看山，点「选取原文」。看山回答也能主动存入记忆。" : "记忆正在路上…"}</div>`;
  }
  function refresh() {
    if (!window.kanshanUser) return;
    if (owner !== identity()) reset();
    paint();
    if (!cards && !loading && !failure) load().catch(() => {});
  }
  function ask(ids = []) {
    if (!cloud()) return notify("离线模式可以查看本机记忆，记忆问答需要登录在线账号。");
    if (panel) closePanelInstant();
    if (route.name !== "memories") return navigate("memories");
    openPanel("half", "", false, "", null, ids);
  }
  function returnTo(card) {
    const parts = card.document.route.split("/");
    const destination = parts.map((part) => { try { return decodeURIComponent(part); } catch { return ""; } });
    if (!Object.prototype.hasOwnProperty.call(labels, destination[0])) return notify("来源页面暂时无法打开");
    navigate(...destination);
    let attempts = 0;
    const locate = () => {
      if (routeKey() !== card.document.route && attempts++ < 8) return setTimeout(locate, 80);
      if (card.kind === "conversation") return;
      const paragraph = [...page.querySelectorAll("p[data-selectable], [data-selectable] p")][card.paragraph];
      if (routeKey() !== card.document.route || !paragraph || !readingMode.resolveAnchor(card).length) return notify("原文已变化，笔记仍保留，但无法恢复原位置");
      paragraph.scrollIntoView({ block: "center", behavior: "auto" });
    };
    setTimeout(locate, 80);
  }
  page.addEventListener("submit", (event) => {
    if (event.target.id !== "memory-search") return;
    event.preventDefault(); query = $("#memory-query").value.trim(); paint();
  });
  page.addEventListener("input", (event) => {
    if (event.target.id === "memory-query") { query = event.target.value.trim(); paint(); }
  });
  page.addEventListener("click", async (event) => {
    const control = event.target.closest("[data-memory]");
    if (!control) return;
    const action = control.dataset.memory, card = cards?.find((entry) => entry.id === control.dataset.id);
    if (action === "open" && card) {
      navigate("memories", card.id);
      history.replaceState({ ...history.state, memoryFromList: true }, "");
      return;
    }
    if (action === "search") {
      const form = $("#memory-search");
      form.hidden = !form.hidden;
      control.setAttribute("aria-expanded", String(!form.hidden));
      if (form.hidden) { query = ""; $("#memory-query").value = ""; paint(); }
      else $("#memory-query").focus();
      return;
    }
    if (action === "clear") control.closest("details").open = false;
    if (action === "ask-all") return ask();
    if (action === "ask" && card) return ask([card.id]);
    if (action === "source" && card) return returnTo(card);
    if (action === "edit" && card) return edit(card);
    control.disabled = true;
    try {
      if (action === "delete" && card && confirm("删除这条记忆及对应划线？已生成的历史聊天不会自动撤回。")) {
        if (await remove(card) && route.name === "memories" && route.id === card.id) {
          if (history.state?.memoryFromList) history.back();
          else { history.replaceState(history.state, "", "#memories"); renderScreen(); }
        }
      }
      if (action === "clear" && cards?.length && confirm("清空当前账号的全部看山记忆及对应划线？此操作不能撤销；已有聊天不会自动删除。")) { await mutate({ action: "clear" }); notify("看山记忆已清空"); }
    } catch (error) { notify(error.message); }
    finally { control.disabled = false; }
  });
  return { body, refresh, reset, annotations, match, saveHighlight, remove, edit, ask, documentInfo, load };
})();
