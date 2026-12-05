"use strict";
const $ = (selector, parent = document) => parent.querySelector(selector);
const phone = $("#phone"),
  page = $("#page"),
  header = $("#header"),
  nav = $("#nav"),
  pageTools = $("#page-tools");
const safe = (str) =>
  String(str ?? "").replace(
    /[&<>"']/g,
    (c) =>
      ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[
        c
      ],
  );
const photo = (t) =>
  "photos/" + (t.image === "mountain" ? "mountains" : t.image) + ".webp";
const communityStoragePrefix = "kanshan-community-v1-" + COMMUNITY.revision + "-";
function loadData(key, def) {
  try {
    const s = localStorage.getItem(communityStoragePrefix + key);
    return s ? JSON.parse(s) : def;
  } catch {
    return def;
  }
}
function saveData(key, v) {
  try {
    localStorage.setItem(communityStoragePrefix + key, JSON.stringify(v));
  } catch {}
}
function initialFollowed() {
  const seeds = COMMUNITY.followGroups.map((group) => group.id);
  const followed = loadData("followed", seeds);
  const previous = loadData("followSeeds", seeds.filter((id) => !id.startsWith("follow-plus-")));
  const added = seeds.filter((id) => !previous.includes(id) && !followed.includes(id));
  if (added.length) saveData("followed", followed.concat(added));
  saveData("followSeeds", seeds);
  return followed.concat(added);
}
const model = {
  saved: loadData("saved", []),
  likes: loadData("likes", []),
  followed: initialFollowed(),
  viewed: loadData("viewed", []),
  comments: loadData("comments", {}),
  commentLikes: loadData("commentLikes", []),
  replies: loadData("replies", {}),
  posts: loadData("posts", []),
  searches: loadData("searches", []),
  read: loadData("read", []),
  name: loadData("name", ""),
  draft: loadData("draft", ""),
};
const ROOTS = ["home", "stories", "discover", "messages", "me"];
const labels = {
  source: "内容详情",
  home: "推荐",
  discover: "发现",
  stories: "故事",
  story: "故事正文",
  messages: "消息",
  me: "我的",
  search: "搜索",
  answer: "回答",
  question: "问题",
  comments: "评论",
  replies: "评论回复",
  author: "知友主页",
  topic: "话题",
  saved: "我的收藏",
  history: "浏览历史",
  following: "我的关注",
  posts: "我的提问",
  write: "提问",
  channels: "频道",
  chatmail: "私信",
  notice: "通知",
  video: "视频",
  pin: "想法",
  mypost: "我的提问",
  account: "账号设置",
  buddy: "看山设置",
  knowledge: "攒点新知",
  memories: "看山记忆",
};
const channelNames = {
  follow: "关注",
  recommend: "推荐",
  hot: "热榜",
};
const recommendIds = COMMUNITY.recommendGroups.map((group) => group.id);
const recommendRotationStep = 5;
const discoverIds = ["news", "debate", "history", "civic", "science", "culture"];
let heroIndex = 0,
  batch = 0,
  route,
  renderEpoch = 0,
  renderedHash = "",
  activeTab = "home",
  videoCleanup;
let toastTimer;
function notify(s) {
  const t = $("#toast");
  t.textContent = s;
  t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.classList.remove("show"), 1700);
}
function button(action, v, inner, cls = "", label = "") {
  return `<button type="button" class="${cls}" data-action="${action}" data-v="${safe(v)}"${label ? ' aria-label="' + safe(label) + '"' : ""}>${inner}</button>`;
}
function goBtn(name, id, inner, cls = "", label = "") {
  return button(
    "go",
    name + (id ? "/" + encodeURIComponent(id) : ""),
    inner,
    cls,
    label,
  );
}
function getRoute() {
  let parts;
  try {
    parts = location.hash.slice(1).split("/").map(decodeURIComponent);
  } catch {
    parts = [];
  }
  const name = Object.prototype.hasOwnProperty.call(labels, parts[0]) ? parts[0] : "home";
  return { name, id: parts[1] || "", extra: parts[2] || "" };
}
function routeKey(r = route) {
  return [r.name, r.id, r.extra].map(encodeURIComponent).join("/");
}
function navigate(name, id = "", extra = "") {
  const next = [name, id, extra];
  while (!next[next.length - 1] && next.length > 1) next.pop();
  const hash = "#" + next.map(encodeURIComponent).join("/");
  const fromPanel = Boolean(history.state?.panel);
  if (history.state?.panel === "full" && (hash === location.hash || (!location.hash && hash === "#home"))) {
    history.back();
    return;
  }
  if (hash === location.hash && !fromPanel) {
    if (page.scrollTo) page.scrollTo({ top: 0, behavior: "smooth" });
    else page.scrollTop = 0;
    return;
  }
  if (!fromPanel)
    history.replaceState(
      { ...history.state, y: page.scrollTop, tab: activeTab },
      "",
    );
  const st = {
    depth: (history.state?.depth || 0) + (fromPanel ? 0 : 1),
    tab: activeTab,
    y: 0,
  };
  history[fromPanel ? "replaceState" : "pushState"](st, "", hash);
  renderScreen();
}
function back() {
  if (history.state?.depth > 0) history.back();
  else if (route.name === "knowledge") navigate("me");
  else if (route.name === "memories" && route.id) navigate("memories");
  else navigate(activeTab);
}
function avatar(t, cls = "", alt = false) {
  return t?.image && !t.source
    ? `<img class="avatar ${cls}" src="${photo(t)}" alt="">`
    : `<span class="avatar letter ${cls}">${safe((alt ? t?.altAuthor : t?.author)?.slice(0, 1) || "知")}</span>`;
}
function hTitle(title, right = "") {
  return `<div class="subhead">${button("back", "", icon("back"), "icon-btn", "返回")}<h1>${safe(title)}</h1><div class="head-right">${right}</div></div>`;
}
function sectionTitle(title, action = "") {
  return `<div class="section-title"><h2>${safe(title)}</h2>${action}</div>`;
}
function empty(title, text = "", action = "") {
  return `<div class="empty">${icon("book", 34)}<h2>${safe(title)}</h2>${text ? `<p>${safe(text)}</p>` : ""}${action}</div>`;
}
function totals(t, a = false) {
  return (t.votes || 0) + Number(model.likes.includes(t.id));
}
function commentCount(t) {
  return t.count + (model.comments[t.id]?.length || 0);
}
function card(id) {
  const t = TOPIC[id];
  if (!t) return "";
  return `<article class="feed-card" data-topic="${id}">${goBtn("answer", id, `<div class="feed-copy"><h3>${safe(t.title)}</h3><p>${safe(t.intro)}</p></div>${t.image ? `<img class="thumb" src="${photo(t)}" loading="lazy" alt="">` : ""}`, "feed-link")}<div class="feed-meta">${goBtn("author", id, avatar(t) + safe(t.author), "author-link")}<span class="meta-sep"></span><span>${totals(t).toLocaleString()} 赞同</span>${goBtn("comments", id, commentCount(t) + " 评论", "meta-action")}</div></article>`;
}
function cards(ids) {
  return `<div class="card-list">${ids.map(card).join("")}</div>`;
}
function listRow(name, id, glyph, title, tail = "") {
  return goBtn(
    name,
    id,
    `${icon(glyph)}<b>${safe(title)}</b><small>${safe(tail)}</small>${icon("next", 15)}`,
    "list-row",
  );
}
function hotOrder() {
  return distinctChannelPosts(FEED, model.followed);
}
function recommendPool() {
  return distinctChannelPosts(recommendIds, model.followed);
}
function recommendHeroes() {
  return recommendPool().filter((id) => TOPIC[id].image).slice(0, 3);
}
function recommendCards() {
  const heroes = recommendHeroes();
  return recommendPool().filter((id) => !heroes.includes(id));
}
function feedOrder() {
  const ids = recommendCards();
  const start = (batch % Math.max(1, Math.ceil(ids.length / recommendRotationStep))) * recommendRotationStep;
  return ids.slice(start).concat(ids.slice(0, start));
}
function homeHeader() {
  const ch = Object.prototype.hasOwnProperty.call(channelNames, route.id) ? route.id : "hot";
  const stories = route.name === "stories";
  return `<div class="home-head">${goBtn("channels", "", icon("menu", 26), "icon-btn menu-btn", "全部频道")}${goBtn("search", "", `<span class="search-hint">看山看世界</span><i class="search-sep"></i><b>搜索</b>`, "search-pill outlined")}</div><div class="tabs"><div class="tab-links">${Object.keys(channelNames).map((x) => button("channel", x, channelNames[x], !stories && x === ch ? "active" : "")).join("")}${goBtn("stories", "", "故事", stories ? "active" : "")}</div></div>`;
}
function hero() {
  const heroIds = recommendHeroes();
  if (!heroIds.length) return "";
  heroIndex %= heroIds.length;
  const t = TOPIC[heroIds[heroIndex]];
  return `<section class="hero" aria-label="知乎内容精选" data-topic="${t.id}">${t.image ? `<img class="hero-photo" src="${photo(t)}" alt="主题配图">` : ""}<div class="hero-shade"></div>${goBtn("answer", t.id, `<div class="hero-top"><span class="daily">${icon("book", 17)} 看山陪读 · 精选</span><span class="hero-date">${snapshotDate(t).slice(5).replace("-", " / ")}</span></div><div class="hero-bottom"><span class="hero-category">${safe(t.category)}</span><h2>${safe(t.title)}</h2></div>`, "hero-link")}<div class="hero-dots">${heroIds.map((_, i) => button("hero", i, "<i></i>", i === heroIndex ? "active" : "", "切换到第 " + (i + 1) + " 篇")).join("")}</div></section>`;
}
function pinCard(p) {
  const t = TOPIC[p.id];
  return `<article class="pin-card" data-topic="${p.id}">${goBtn("author", t.id, avatar(t) + `<strong>${t.author}</strong>`, "author-line")}${goBtn("pin", t.id, `<p>${p.text}</p><img src="${photo(t)}" alt="${safe(t.category)}">`, "pin-content")}</article>`;
}
function hotTopics(ids = hotOrder()) {
  return `<div class="hot-topics">${ids.slice(0, 4).map((id) => {
    const t = TOPIC[id];
    return goBtn("topic", id, `<b>#${safe(t.short)}</b><small>${avatar(t)}${safe(t.category)}</small>`, "hot-topic");
  }).join("")}</div>`;
}
function rankBadge(i) {
  return `<em class="rank r${Math.min(i + 1, 4)}">${i + 1}</em>`;
}
function hotList() {
  const ids = hotOrder();
  if (!ids.length) return empty("这些热议都在关注里", "前往关注查看已关注的内容。");
  return (
    hotTopics(ids) +
    ids
      .map((id, i) => {
        const t = TOPIC[id];
        return goBtn("question", id, `${rankBadge(i)}<div><h3>${safe(t.title)}</h3><small>${safe(t.author)} · ${totals(t).toLocaleString()} 赞同 · ${commentCount(t)} 评论</small></div>${t.image ? `<img src="${photo(t)}" alt="主题配图">` : ""}`, "rank-row hot-row");
      })
      .join("")
  );
}
function homeBody() {
  switch (route.id || "hot") {
    case "hot":
      return hotList();
    case "follow":
      return (
        sectionTitle(
          "关注动态",
          goBtn("following", "", "我的关注", "muted-link"),
        ) +
        (model.followed.length
          ? cards(model.followed)
          : empty(
              "还没有关注的知友",
              "在回答页关注作者，已关注的内容会显示在这里。",
            ))
      );
    case "recommend":
    default:
      return (
        hero() +
        sectionTitle(
          "为你推荐",
          recommendCards().length > recommendRotationStep ? button("refresh", "", icon("refresh", 14) + "换一换", "muted-link") : "",
        ) +
        (recommendPool().length ? cards(feedOrder()) : empty("这些推荐都在关注里", "前往关注继续阅读。"))
      );
  }
}
function discover() {
  return (
    sectionTitle("浏览话题") +
    `<div class="topic-grid">${discoverIds
      .map((id) => {
        const t = TOPIC[id];
        return goBtn(
          "topic",
          id,
          `${t.image ? `<img src="${photo(t)}" alt="">` : ""}<b>${safe(t.category)}</b>`,
          "topic-tile",
        );
      })
      .join("")}</div>` +
    sectionTitle("视频精选") +
    goBtn(
      "video",
      "stars",
      `<div class="video-cover"><img src="${photo(TOPIC.stars)}" alt=""><span>${icon("play", 22)}</span><small>00:24</small></div><h3>24 秒看懂星轨如何形成</h3>`,
      "video-link",
    ) +
    sectionTitle("更多讨论") +
    cards(["education", "business", "sport"])
  );
}
function searchArea() {
  const q = route.id.trim();
  const result = searchResults(q);
  return !q
    ? `${sectionTitle("搜索历史", model.searches.length ? button("del-search", "", "清空", "muted-link") : "")}<div class="chips">${(model.searches.length ? model.searches : []).map((x) => goBtn("search", x, safe(x), "chip")).join("") || '<span class="muted">暂无搜索记录</span>'}</div>${sectionTitle("热门话题")}<div class="search-hot">${["邮票", "手机", "安西都护府", "加装电梯", "嫦娥六号", "博物馆"].map((x, i) => goBtn("search", x, `<em>${i + 1}</em>${x}`, "search-word")).join("")}</div>`
    : sectionTitle(
        "综合结果",
        `<span class="muted">${result.length} 条</span>`,
      ) +
        (result.length
          ? cards(result)
          : empty(
              "没有找到相关内容",
              "换个关键词试试，例如「安西都护府」或「博物馆」。",
            ));
}
function searchResults(q) {
  return TOPICS.filter((t) =>
    [t.title, t.intro, t.author, t.category, ...t.tags].join(" ").includes(q),
  ).map((t) => t.id);
}
function searchHeader() {
  return `<form class="search-head" id="search-form">${button("back", "", icon("back"), "icon-btn", "返回")}<label class="search-pill">${icon("search", 18)}<input id="search-input" maxlength="80" aria-label="搜索内容" placeholder="搜索问题、话题或知友" value="${safe(route.id)}"></label><button class="plain-blue">搜索</button></form>`;
}
function follow(t) {
  const f = model.followed.includes(t.id);
  return button(
    "follow",
    t.id,
    (f ? icon("check", 15) : icon("plus", 15)) + (f ? "已关注" : "关注"),
    `follow-btn ${f ? "following" : ""}`,
  );
}
function authorLine(topic) {
  return `<div class="author-bar">${button("person", topic.id, avatar(topic, "large") + `<span><b>${safe(topic.author)}</b><small>${safe(topic.bio)}</small></span>`, "author-summary")}${follow(topic)}</div>`;
}
function article(topic) {
  const alternatives = questionTopics(topic).filter((candidate) => candidate.id !== topic.id);
  const related = alternatives.length ? alternatives : relatedTopics(topic);
  return `<article class="article snapshot-article" data-topic="${topic.id}">${goBtn("topic", topic.id, icon("topic", 14) + safe(topic.category), "topic-link")}<h1>${goBtn("question", topic.id, safe(topic.title))}</h1>${authorLine(topic)}<div class="answer-read-meta"><span>${totals(topic).toLocaleString()} 人赞同了这篇内容</span><span>回答节选</span></div><div class="article-body">${topic.paragraphs.map((paragraph) => `<p data-selectable>${safe(paragraph)}</p>`).join("")}</div></article>${sectionTitle("评论", goBtn("comments", topic.id, `查看 ${commentCount(topic)} 条评论 ${icon("next", 13)}`, "muted-link"))}${topic.comments.length ? `<div class="comment-preview" data-selectable>${safe(topic.comments[0])}</div>` : '<p class="comment-preview">还没有评论，来聊聊你的看法吧。</p>'}${sectionTitle(alternatives.length ? "同一问题下的回答" : "相关内容")}${cards(related.map((candidate) => candidate.id))}`;
}
function questionPage(topic) {
  const answers = questionTopics(topic);
  return `<div class="question-intro"><h1>${safe(topic.title)}</h1><p>${safe(topic.category)}</p><div class="question-tags">${topic.tags.map((tag) => `<span>${safe(tag)}</span>`).join("")}</div></div>${sectionTitle("回答")}${answers.map((answer) => `<article class="question-answer-card">${authorLine(answer)}${goBtn("answer", answer.id, `<p>${safe(answer.intro)}</p><small>${totals(answer).toLocaleString()} 赞同 · ${commentCount(answer)} 评论</small>`, "answer-option")}</article>`).join("")}${sectionTitle("继续阅读")}${cards(relatedTopics(topic).map((candidate) => candidate.id))}`;
}
function discussionRows(topic) {
  return [
    ...(model.comments[topic.id] || []).map((row, index) => ({ ...row, key: "local-" + (row.id || index), local: true })),
    ...topic.comments.map((text, index) => ({ s: text, n: "精选评论 " + (index + 1), key: "source-" + index, local: false })),
  ];
}
function discussionItem(topic, row, index) {
  const key = topic.id + ":" + row.key;
  const liked = model.commentLikes.includes(key);
  const replies = model.replies[key] || [];
  return `<div class="comment-item" data-comment-key="${safe(row.key)}"><span class="comment-avatar c${index % 3}">${safe(row.n.slice(-1))}</span><div class="comment-main"><div class="comment-author"><b>${safe(row.n)}</b></div><p data-selectable>${safe(row.s)}</p><div class="comment-actions">${button("comment-replies", topic.id + "/" + row.key, "回复", "comment-reply")}${button("comment-like", key, icon("heart", 17) + (liked ? "1" : "赞同"), "comment-like" + (liked ? " is-on" : ""), "赞同这条评论")}</div>${replies.length ? button("comment-replies", topic.id + "/" + row.key, `查看 ${replies.length} 条回复 ${icon("next", 12)}`, "reply-count") : ""}</div></div>`;
}
function commentList(topic) {
  const rows = discussionRows(topic);
  return `<div class="discussion-context">${goBtn("answer", topic.id, safe(topic.title) + icon("next", 14), "discussion-title")}${authorLine(topic)}</div>${sectionTitle("评论 " + commentCount(topic))}<div class="comment-list">${rows.length ? rows.map((row, index) => discussionItem(topic, row, index)).join("") : empty("还没有评论", "写下你的第一条讨论，或问问看山。")}</div>`;
}
function commentReplies(topic, commentKey) {
  const row = discussionRows(topic).find((candidate) => candidate.key === commentKey);
  if (!row) return empty("这条评论暂时找不到", "", goBtn("comments", topic.id, "返回评论区", "plain-blue"));
  const replies = model.replies[topic.id + ":" + commentKey] || [];
  return `<div class="context-strip">${goBtn("comments", topic.id, "返回全部评论 " + icon("next", 14))}</div>${discussionItem(topic, row, 0)}${sectionTitle("回复 " + replies.length)}<div class="comment-list">${replies.map((reply, index) => `<div class="comment-item"><span class="comment-avatar c${index % 3}">${safe(reply.n.slice(-1))}</span><div><b>${safe(reply.n)}</b><p data-selectable>${safe(reply.s)}</p></div></div>`).join("") || '<p class="discussion-note">还没有回复，可以在下方参与讨论。</p>'}</div>`;
}
function articleTools(topic) {
  return `<div class="article-actions snapshot-actions">${button("person", topic.id, avatar(topic) + `<b>${safe(topic.author)}</b>`, "dock-author", "查看作者主页")}${button("like", topic.id, icon("vote", 21) + `<span>${totals(topic).toLocaleString()}</span>`, "vote-btn" + (model.likes.includes(topic.id) ? " is-on" : ""), "赞同这篇内容")}${button("save", topic.id, icon("bookmark", 21) + `<span>${model.saved.includes(topic.id) ? "已收藏" : "收藏"}</span>`, "tool-btn" + (model.saved.includes(topic.id) ? " is-on" : ""), "收藏这篇内容")}${goBtn("comments", topic.id, icon("comment", 21) + `<span>${commentCount(topic)}</span>`, "tool-btn", "查看评论")}</div>`;
}
function accountLabel() {
  const kind = window.kanshanUser?.kind;
  return kind === "zhihu" ? "知乎账号" : kind === "offline" ? "离线浏览" : kind === "test" ? "共享账号" : "账号设置";
}
function myPage() {
  return `<div class="profile-cover"><span class="self-avatar">${window.kanshanUser?.avatar ? `<img src="${safe(window.kanshanUser.avatar)}" alt="" referrerpolicy="no-referrer">` : icon("user", 35)}</span><div><h1>${safe(model.name || "知友")}</h1>${goBtn("account", "", accountLabel() + " " + icon("next", 13), "muted-link")}</div></div><div class="profile-scores">${[
    ["following", "关注", model.followed.length],
    ["saved", "收藏", model.saved.length],
    ["history", "最近浏览", model.viewed.length],
  ]
    .map(([n, l, v]) => goBtn(n, "", `<strong>${v}</strong><span>${l}</span>`))
    .join(
      "",
    )}</div>${sectionTitle("我的内容")}${listRow("saved", "", "bookmark", "我的收藏")}${listRow("history", "", "clock", "浏览历史")}${listRow("posts", "", "pen", "我的提问")}${listRow("following", "", "user", "我关注的知友")}${sectionTitle("看山")}${listRow("memories", "", "bookmark", "看山记忆", "划线、笔记与对话摘记")}${listRow("knowledge", "", "planet", "攒点新知", "互动日与球色进度")}${listRow("buddy", "", "kanshan", "看山设置", currentPersonality().name + " · 性格、语音与陪伴")}`;
}
const notices = [
  {
    name: "赞同与喜欢",
    id: "like",
    icon: "vote",
    tone: "blue",
    text: "浏览历史讨论，赞同或收藏喜欢的回答",
    topic: "history",
  },
  {
    name: "评论与回复",
    id: "reply",
    icon: "comment",
    tone: "green",
    text: "查看精选评论，参与讨论",
    topic: "debate",
  },
];
function msgRows() {
  return `<div class="msg-list">${notices.map((m) => goBtn("notice", m.id, `<span class="msg-icon ${m.tone}">${icon(m.icon, 23)}</span><div><b>${m.name}</b><p>${m.text}</p></div>${!model.read.includes(m.id) ? '<i class="unread"></i>' : ""}`, "msg-row")).join("")}</div>`;
}
function mainContents() {
  const official = sourceShell();
  if (official !== null) return official;
  const { name, id, extra } = route,
    t = TOPIC[id];
  if (
    [
      "answer",
      "question",
      "comments",
      "replies",
      "author",
      "topic",
      "pin",
      "video",
    ].includes(name) &&
    !t
  )
    return empty(
      "内容暂时找不到",
      "",
      goBtn("home", "", "返回首页", "primary"),
    );
  switch (name) {
    case "memories": return window.kanshanMemory?.body() || "";
    case "stories": return storiesBody() + storyNews();
    case "story": return storyBody(id);
    case "home":
      return homeBody();
    case "discover":
      return discover();
    case "search":
      return searchArea();
    case "answer":
      return article(t, extra === "alt");
    case "question":
      return questionPage(t);
    case "comments":
      return commentList(t);
    case "replies":
      return commentReplies(t, extra);
    case "author": {
      return (
        `<div class="author-profile">${avatar(t, "xl")}<h1>${safe(t.author)}</h1><p>${safe(t.bio)}</p>${follow(t)}</div>` +
        sectionTitle("发布的内容") +
        cards(TOPICS.filter((candidate) => candidate.author === t.author).map((candidate) => candidate.id))
      );
    }
    case "topic":
      return (
        `<div class="topic-cover" style="${t.image ? "background-image:linear-gradient(0deg,#122136c7,#13223655),url(" + photo(t) + ")" : ""}"><span>${icon("topic", 20)} 话题</span><h1>${t.category}</h1></div>` +
        sectionTitle("精选讨论") +
        cards(TOPICS.filter((x) => x.category === t.category).map((x) => x.id))
      );
    case "pin":
      return (
        authorLine(t) +
        `<div class="pin-detail"><p data-selectable>${safe(PINS.find((x) => x.id === id)?.text || t.intro)}</p><img src="${photo(t)}" alt=""><div>${goBtn("comments", id, icon("comment", 18) + " 讨论", "plain-blue")}</div></div>` +
        sectionTitle("相关问题") +
        cards([id])
      );
    case "video":
      return (
        `<div class="video-player"><canvas id="star-canvas" width="780" height="470" aria-label="围绕北天极旋转的星轨动画"></canvas><div class="player-controls">${button("play", "", icon("play", 22), "play-btn", "播放星轨动画")}<input type="range" id="seek" min="0" max="24" step=".1" value="0" aria-label="播放进度"><time id="elapsed">0:00 / 0:24</time></div></div><div class="video-heading"><h1>24 秒看懂星轨如何形成</h1><p data-selectable>拖动进度条，在示意动画中观察星点如何随时间形成轨迹。</p></div>` +
        sectionTitle("相关回答") +
        cards([id])
      );
    case "me":
      return myPage();
    case "knowledge":
      return window.kanshanKnowledge?.body() || "";
    case "messages":
      return msgRows() + listRow("chatmail", "", "mail", "私信");
    case "chatmail":
      return (
        `<div class="context-strip">私信收件箱</div>` +
        empty("暂时没有私信", "与知友的私信会出现在这里。")
      );
    case "notice": {
      const m = notices.find((n) => n.id === id) || notices[0];
      return `<div class="notice-box"><span>快捷入口</span><h2>${safe(m.text)}</h2>${goBtn(m.id === "reply" ? "comments" : "answer", m.topic, "查看相关内容 " + icon("next", 14), "plain-blue")}</div>`;
    }
    case "saved":
    case "history": {
      const ids = (name === "saved" ? model.saved : model.viewed).filter(
        (id) => TOPIC[id],
      );
      return ids.length
        ? cards(ids)
        : empty(
            name === "saved" ? "收藏夹还是空的" : "还没有浏览记录",
            name === "saved"
              ? "在回答下方点「收藏」，就能在这里找到。"
              : "打开一篇回答后，回来就能找到它。",
            goBtn("home", "", "去逛逛", "primary"),
          );
    }
    case "following":
      return model.followed.length
        ? model.followed.map((id) => authorLine(TOPIC[id])).join("")
        : empty("还没有关注知友");
    case "posts":
      return model.posts.length
        ? model.posts
            .map((p) =>
              goBtn(
                "mypost",
                p.id,
                `<h3>${safe(p.title)}</h3><p>${safe(p.body || "等待知友回答")}</p>`,
                "answer-option",
              ),
            )
            .join("")
        : empty(
            "你还没有提过问题",
            "",
            goBtn("write", "", "写下第一个问题", "primary"),
          );
    case "mypost": {
      const p = model.posts.find((x) => x.id === id);
      return p
        ? `<div class="question-intro"><h1>${safe(p.title)}</h1><p data-selectable>${safe(p.body)}</p></div>` +
            empty("等待第一个回答")
        : empty("未找到这个问题");
    }
    case "channels":
      return (
        sectionTitle("首页频道") +
        `<div class="chips">${Object.entries(channelNames)
          .map(([v, k]) => button("channel", v, k, "chip"))
          .join("")}</div>` +
        sectionTitle("精选话题") +
        TOPICS.map((t) => listRow("topic", t.id, "topic", t.category)).join("")
      );
    case "write":
      return `<form class="write-form" id="write-form"><label for="write-title">你的问题</label><textarea id="write-title" required maxlength="100" placeholder="写下你的问题，准确描述更容易获得回答">${safe(model.draft.title || "")}</textarea><label for="write-body">问题补充</label><textarea id="write-body" maxlength="1200" placeholder="添加背景或具体困惑（选填）">${safe(model.draft.body || "")}</textarea><button class="primary">发布提问</button></form>`;
    case "buddy": {
      const row = (action, v, title, desc, on, extra = "") => `<button type="button" data-action="${action}" data-v="${v}" class="pref-row"${action === "pref" ? ` role="switch" aria-checked="${on}"` : ""}><span><b>${title}${extra}</b>${desc ? `<small>${desc}</small>` : ""}</span><i class="switch ${on ? "on" : ""}" aria-hidden="true"></i></button>`;
      return personalitySettings() + `<div class="pref-list">${row("pref", "quiet", "勿扰模式", "暂停所有性格的主动说话、玩球和散步，仍可随时点看山提问。", prefs.quiet)}${row("pref", "speak", "语音提问后朗读回答", "联网时用看山的「顽皮小同桌」音色朗读，回答文字会交由百炼合成语音。", prefs.speak)}${row("wake", "", "语音唤醒「看山看山」", "", false, '<span class="soon">即将上线</span>')}</div><p class="pref-note">按住看山直接说，松手就发。点问答窗的麦克风也能直接说，说完停顿约 1.4 秒就会发送。录音最长 20 秒。网页录音会交由百炼处理，也可改用文字输入。</p>` + button("guide-replay", "", "重看操作指引", "list-row");
    }
    case "account":
      return `<form class="write-form" id="account-form"><label for="profile-name">昵称</label><input id="profile-name" maxlength="16" required placeholder="给自己起个名字" value="${safe(model.name)}"><button class="primary">保存昵称</button></form><div class="account-card"><p>当前登录：<b>${safe(window.kanshanUser?.name || model.name || "知友")}</b>（${accountLabel()}）${window.kanshanUser?.headline ? "<br><small>" + safe(window.kanshanUser.headline) + "</small>" : ""}</p>${button("logout", "", "退出登录", "logout-btn")}</div>`;
    default:
      return homeBody();
  }
}
function renderNav(fullChat = false) {
  const hasPageNav = ROOTS.includes(route.name);
  nav.hidden = !fullChat && !hasPageNav;
  nav.classList.toggle("chat-nav-overlay", fullChat && !hasPageNav);
  if (!nav.firstElementChild) nav.innerHTML = [
    ["home", "home", "首页"],
    ["kanshan", "kanshan", "看山"],
    ["write", "plus", "发布帖子"],
    ["messages", "chatbox", "消息"],
    ["me", "user", "我的"],
  ]
    .map(([n, i, l]) => n === "kanshan"
      ? button("kanshan-entry", n, icon(i, 24) + "<span>看山</span>", "nav-item", l)
      : goBtn(
        n,
        "",
        n === "write"
          ? `<span class="create-icon">${icon("plus", 22)}</span>`
          : icon(i, 24) + `<span>${l}</span>`,
        n === "write" ? "nav-create" : "nav-item",
        l,
      ),
    )
    .join("");
  const selectedTab = fullChat ? "kanshan" : activeTab;
  nav.querySelectorAll(".nav-item").forEach(item => {
    const selected = item.dataset.v === selectedTab;
    item.classList.toggle("active", selected);
    if (selected) item.setAttribute("aria-current", "page");
    else item.removeAttribute("aria-current");
    if (item.dataset.v === "home") {
      const glyph = selected ? "homefill" : "home";
      if (!item.firstElementChild.classList.contains("icon-" + glyph)) item.firstElementChild.outerHTML = icon(glyph, 24);
    }
  });
}
function renderScreen(keepY = null) {
  const epoch = ++renderEpoch;
  videoCleanup?.();
  videoCleanup = null;
  const prev = route;
  route = getRoute();
  if (route.name === "notice" && !notices.some(notice => notice.id === route.id)) {
    history.replaceState({ ...history.state, tab: "messages", y: 0 }, "", "#messages");
    route = getRoute();
  }
  if (route.name === "home" && route.id && !Object.prototype.hasOwnProperty.call(channelNames, route.id)) {
    history.replaceState({ ...history.state, y: 0 }, "", "#home");
    route = getRoute();
  }
  if (route.name === "source") {
    const topic = snapshotTopic(route.id);
    if (topic) {
      history.replaceState(history.state, "", "#answer/" + encodeURIComponent(topic.id));
      route = getRoute();
    }
  }
  if (route.name === "story" || route.name === "stories") activeTab = "home";
  else if (ROOTS.includes(route.name)) activeTab = route.name;
  else activeTab = history.state?.tab || "home";
  if (typeof resetPanel === "function") resetPanel();
  $("#selection").hidden = true;
  if (route.name !== "home") $("#buddy-tip").hidden = true;
  if (route.name === "answer" && TOPIC[route.id]) {
    model.viewed = [
      route.id,
      ...model.viewed.filter((x) => x !== route.id),
    ].slice(0, 50);
    saveData("viewed", model.viewed);
  }
  if (route.name === "notice" && !model.read.includes(route.id)) {
    model.read.push(route.id);
    saveData("read", model.read);
  }
  const subName =
    route.name === "notice"
      ? notices.find((m) => m.id === route.id)?.name || "通知"
      : route.name === "memories" && route.id ? "记忆详情" : labels[route.name];
  header.innerHTML =
    route.name === "home" || route.name === "stories"
      ? homeHeader()
      : route.name === "search"
        ? searchHeader()
        : ROOTS.includes(route.name)
          ? `<div class="root-head"><h1>${subName}</h1>${route.name === "discover" ? goBtn("search", "", icon("search"), "icon-btn", "搜索") : ""}</div>`
          : hTitle(route.name === "answer" && TOPIC[route.id] ? TOPIC[route.id].title : subName,
              route.name === "answer" ? `<details class="answer-more"><summary aria-label="更多">${icon("more", 21)}</summary><div>${button("ask-full", "", icon("kanshan", 22) + "问问看山")}${button("pick-passage", "", icon("pen", 18) + "选取原文")}</div></details>` : "");
  if (!ROOTS.includes(route.name) && route.name !== "answer") {
    const askHere = ["story", "source", "question", "comments", "replies", "pin", "video", "mypost"].includes(route.name) || (route.name === "memories" && route.id);
    (header.querySelector(".head-right") || header.firstElementChild).insertAdjacentHTML("beforeend",
      button(askHere ? "ask-here" : "recall-buddy", "", icon("kanshan", 24), "recall-buddy icon-btn", askHere ? "问看山" : "唤回看山"));
  }
  page.innerHTML = mainContents();
  if (route.name === "knowledge") window.kanshanKnowledge?.visit();
  if (window.kanshanReading) window.kanshanReading.refresh();
  window.kanshanMemory?.refresh();
  const restoreY = keepY ?? history.state?.y ?? 0;
  loadLiveView().then(() => {
    if (epoch === renderEpoch && restoreY > 0 && page.scrollTop < restoreY)
      page.scrollTop = restoreY;
  });
  renderNav();
  const hasNav = ROOTS.includes(route.name),
    t = TOPIC[route.id];
  pageTools.innerHTML =
    route.name === "answer" && t
      ? articleTools(t)
      : ["comments", "replies"].includes(route.name) && t
        ? `<form id="comment-form"><input aria-label="评论内容" required maxlength="500" placeholder="${route.name === "replies" ? "回复这条评论…" : "理性发言，友善互动"}" id="comment-input"><button class="plain-blue">发布</button></form>`
        : "";
  pageTools.hidden = !pageTools.innerHTML;
  if (route.name === "answer" && t) pageTools.firstElementChild.insertAdjacentHTML("beforeend",
    button("ask-here", "", icon("kanshan", 22) + "<span>看山</span>", "tool-btn recall-buddy", "问看山"));
  phone.dataset.dock = hasNav || pageTools.innerHTML ? "bar" : "plain";
  renderedHash = location.hash;
  window.kanshanGuide?.refresh();
  page.scrollTop = keepY ?? history.state?.y ?? 0;
  requestAnimationFrame(() => {
    if (epoch === renderEpoch) page.scrollTop = keepY ?? history.state?.y ?? 0;
  });
  if (route.name === "video" && t) mountVideo();
  if (
    route.name === "search" &&
    !route.id &&
    prev?.name !== "search" &&
    !history.state?.panel
  )
    setTimeout(() => {
      if (route.name === "search" && !route.id) $("#search-input")?.focus();
    }, 180);
}
function rerender() {
  renderScreen(page.scrollTop);
}
function onAction(action, v) {
  const [type, val] = v.split("/");
  switch (action) {
    case "official": {
      const record = findSource(v);
      const topic = snapshotTopic(v);
      if (topic) navigate("answer", topic.id);
      else if (sourceURL(v)) navigate("source", v, record?.title || "知乎内容");
      break;
    }
    case "read-original":
      history.replaceState({ ...history.state, y: page.scrollTop, tab: activeTab }, "");
      break;
    case "discuss-source": {
      if (findSource(v)) openPanel("half", "", false, v);
      break;
    }
    case "logout":
      kanshanAuth.logout();
      break;
    case "reload-official":
      loadLiveView();
      break;
    case "more-answers":
      if (liveView?.qid && liveView.next !== null) loadAnswers(liveView, liveView.next);
      break;
    case "go": {
      let id = "";
      try {
        id = decodeURIComponent(val || "");
      } catch {}
      if (type === "search" && id) recordSearch(id);
      navigate(type, id);
      break;
    }
    case "ask-full": {
      const more = header.querySelector(".answer-more");
      if (more) { more.open = false; more.querySelector("summary").focus({preventScroll:true}); }
      openPanel("full");
      break;
    }
    case "pick-passage":
      header.querySelector(".answer-more").open = false;
      readingMode.start();
      page.querySelector('p[data-selectable]')?.focus({preventScroll:true});
      break;
    case "kanshan-entry":
      if (panel === "full") break;
      if (phone.classList.contains("buddy-stowed")) setBuddyStowed(false);
      else openPanel("full");
      break;
    case "recall-buddy":
      setBuddyStowed(false);
      buddy.focus({preventScroll:true});
      break;
    case "ask-here":
      if (route.name === "memories") window.kanshanMemory?.ask([route.id]);
      else openPanel("half");
      if (panel) {
        setBuddyStowed(false);
        chatOpener = buddy;
      }
      break;
    case "guide-replay":
      window.kanshanGuide?.replay();
      break;
    case "back":
      back();
      break;
    case "channel":
      navigate("home", v === "hot" ? "" : v);
      break;
    case "personality":
      if (selectPersonality(v)) {
        rerender();
        $(`.personality-card[data-v="${prefs.personality}"]`)?.focus({ preventScroll: true });
        notify("已切换为" + currentPersonality().name + (prefs.quiet ? "，勿扰模式仍开启" : "的看山"));
      }
      break;
    case "personality-preview":
      personalityPreview = personalityQuote();
      $("#personality-quote").textContent = personalityPreview;
      break;
    case "pref": {
      const key = v;
      if (!["quiet", "speak"].includes(key)) break;
      prefs[key] = !prefs[key];
      saveData("pref-" + key, prefs[key]);
      if (key === "quiet") {
        buddyStroll.stop();
        positionBuddy();
        chatter.reset();
      }
      rerender();
      $(`.pref-row[data-v="${key}"]`)?.focus({ preventScroll: true });
      notify(key === "quiet" ? (prefs.quiet ? "已开启勿扰，随时可以找看山提问" : "已恢复" + currentPersonality().name + "的陪伴方式") : prefs.speak ? "语音提问后，看山会朗读回答" : "已关闭自动朗读");
      break;
    }
    case "wake":
      notify("语音唤醒即将上线");
      break;
    case "hero":
      heroIndex = Number(v);
      $(".hero").outerHTML = hero();
      break;
    case "refresh":
      batch = (batch + 1) % Math.max(1, Math.ceil(recommendCards().length / recommendRotationStep));
      rerender();
      break;
    case "person":
      navigate("author", type, val || "");
      break;
    case "answer-version":
      navigate("answer", type, val || "");
      break;
    case "comment-replies":
      navigate("replies", type, val);
      break;
    case "like":
    case "save":
    case "follow":
    case "comment-like": {
      const k = { like: "likes", save: "saved", follow: "followed", "comment-like": "commentLikes" }[action];
      model[k] = model[k].includes(v)
        ? model[k].filter((x) => x !== v)
        : [v, ...model[k]];
      saveData(k, model[k]);
      rerender();
      break;
    }
    case "del-search":
      model.searches = [];
      saveData("searches", []);
      rerender();
      break;
  }
}
function recordSearch(q) {
  model.searches = [q, ...model.searches.filter((x) => x !== q)].slice(0, 8);
  saveData("searches", model.searches);
}
phone.addEventListener("click", (event) => {
  const e = event.target.closest("[data-action]");
  if (e?.tagName === "A") {
    if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    if (e.dataset.action === "official") event.preventDefault();
  }
  if (e && !$("#chat").contains(e))
    onAction(e.dataset.action, e.dataset.v || "");
});
phone.addEventListener("submit", (event) => {
  const id = event.target.id;
  if (id === "chat-form") return;
  event.preventDefault();
  if (id === "search-form") {
    const q = $("#search-input").value.trim();
    if (q) recordSearch(q);
    navigate("search", q);
  }
  if (id === "comment-form") {
    const s = $("#comment-input").value.trim();
    if (!s) return;
    const entry = { id: Date.now().toString(36), n: model.name || "知友", s };
    if (route.name === "replies") {
      if (!discussionRows(TOPIC[route.id]).some((row) => row.key === route.extra)) return;
      const key = route.id + ":" + route.extra;
      model.replies[key] = [...(model.replies[key] || []), entry];
      saveData("replies", model.replies);
    } else {
      model.comments[route.id] = [entry, ...(model.comments[route.id] || [])];
      saveData("comments", model.comments);
    }
    rerender();
    notify("已添加");
  }
  if (id === "write-form") {
    const title = $("#write-title").value.trim(),
      body = $("#write-body").value.trim();
    if (!title) {
      notify("请写下你的问题");
      return;
    }
    const p = { id: String(Date.now()), title, body };
    model.posts.unshift(p);
    saveData("posts", model.posts);
    model.draft = "";
    saveData("draft", "");
    navigate("mypost", p.id);
    notify("问题已发布");
  }
  if (id === "account-form") {
    const n = $("#profile-name").value.trim();
    if (n) {
      model.name = n;
      saveData("name", n);
      navigate("me");
      notify("昵称已保存");
    }
  }
});
phone.addEventListener("input", (event) => {
  if (event.target.closest("#write-form")) {
    model.draft = {
      title: $("#write-title").value,
      body: $("#write-body").value,
    };
    saveData("draft", model.draft);
  }
});
function mountVideo() {
  const el = $("#star-canvas"),
    ctx = el.getContext("2d");
  if (!ctx) return;
  const slider = $("#seek"),
    control = $(".play-btn"),
    clock = $("#elapsed");
  let pos = 0,
    playing = false,
    frame = 0,
    last = 0;
  const stars = Array.from({ length: 115 }, (_, i) => ({
    r: 12 + ((i * 193) % 481),
    a: i * 2.39996,
    w: 0.8 + (i % 4) * 0.35,
  }));
  function draw() {
    const g = ctx.createLinearGradient(0, 0, 0, 470);
    g.addColorStop(0, "#07162c");
    g.addColorStop(1, "#2b4168");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 780, 470);
    ctx.lineCap = "round";
    for (const { r, a, w } of stars) {
      ctx.beginPath();
      ctx.strokeStyle = "rgba(192,220,255,.56)";
      ctx.lineWidth = w;
      ctx.arc(300, 160, r, a, a + 0.002 + pos * 0.047);
      ctx.stroke();
      ctx.fillStyle = "#e6f2ff";
      ctx.beginPath();
      ctx.arc(
        300 + r * Math.cos(a + pos * 0.047),
        160 + r * Math.sin(a + pos * 0.047),
        w,
        0,
        2 * Math.PI,
      );
      ctx.fill();
    }
    ctx.fillStyle = "#101b2b";
    ctx.beginPath();
    ctx.moveTo(0, 470);
    for (let x = 0; x <= 780; x += 5)
      ctx.lineTo(
        x,
        390 +
          32 * Math.sin(x / 67) +
          16 * Math.cos(x / 34) +
          6 * Math.sin(x / 9),
      );
    ctx.lineTo(780, 470);
    ctx.fill();
    slider.value = pos;
    clock.textContent =
      "0:" + String(Math.floor(pos)).padStart(2, "0") + " / 0:24";
  }
  function setPlay(p) {
    playing = p;
    control.innerHTML = icon(p ? "pause" : "play", 22);
    control.setAttribute("aria-label", p ? "暂停" : "播放星轨动画");
    last = 0;
    cancelAnimationFrame(frame);
    if (p) frame = requestAnimationFrame(tick);
  }
  function tick(ts) {
    if (last) pos = Math.min(24, pos + Math.min((ts - last) / 1000, 0.25));
    last = ts;
    draw();
    if (pos >= 24) setPlay(false);
    else frame = requestAnimationFrame(tick);
  }
  control.onclick = () => {
    if (pos >= 24) pos = 0;
    setPlay(!playing);
  };
  slider.oninput = () => {
    pos = Number(slider.value);
    draw();
  };
  draw();
  videoCleanup = () => cancelAnimationFrame(frame);
}
