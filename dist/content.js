const TOPICS = [];
for (const group of COMMUNITY.groups.concat(COMMUNITY.followGroups, COMMUNITY.recommendGroups)) {
  for (const [index, row] of group.items.entries()) {
    const title = row.title.replace(/\s*[-–—]\s*知乎\s*$/, "");
    TOPICS.push({
      id: index === 0 ? group.id : group.id + "-" + (index + 1),
      group: group.id,
      category: group.category,
      image: group.image,
      title,
      short: title.length > 16 ? title.slice(0, 16) + "…" : title,
      author: row.author || "未提供署名",
      bio: row.bio || "知乎内容作者",
      votes: row.votes,
      count: row.count,
      intro: row.text.slice(0, 130),
      paragraphs: row.text.split(/\n+/).map((text) => text.trim()).filter(Boolean),
      comments: row.comments.map((comment) => comment.text),
      question: "这篇内容的主要观点是什么？",
      tags: [group.category, ...group.query.split(" ")],
      source: row,
      capturedAt: group.capturedAt,
      questionKey: row.questionId ? "question/" + row.questionId : row.identity.startsWith("https:") ? row.identity : "title/" + title,
    });
  }
}
const TOPIC = TOPICS.reduce((topics, item) => { topics[item.id] = item; return topics; }, {});
const FEED = [];
for (let index = 0; index < Math.max(...COMMUNITY.groups.map((group) => group.items.length)); index++) {
  for (const group of COMMUNITY.groups) {
    const topic = TOPIC[index === 0 ? group.id : group.id + "-" + (index + 1)];
    if (topic) FEED.push(topic.id);
  }
}
const PINS = [];
function distinctChannelPosts(ids, excluded) {
  const titles = new Set(), questions = new Set();
  function include(id) {
    const topic = TOPIC[id];
    if (!topic) return false;
    const title = topic.title.replace(/\s+/g, "").toLowerCase();
    const fresh = !titles.has(title) && !questions.has(topic.questionKey);
    titles.add(title);
    questions.add(topic.questionKey);
    return fresh;
  }
  excluded.forEach(include);
  return ids.filter(include);
}
function snapshotIdentity(value) {
  try {
    const url = new URL(value);
    if (url.protocol !== "https:" || url.username || url.password || url.port || !/(^|\.)zhihu\.com$/.test(url.hostname)) return "";
    const pathname = url.pathname.replace(/\/$/, "");
    const answer = /^(?:\/question\/\d+)?\/answer\/(\d+)$/.exec(pathname);
    if (["zhihu.com", "www.zhihu.com"].includes(url.hostname) && answer) return "answer/" + answer[1];
    return url.origin + pathname;
  } catch {
    return "";
  }
}
function snapshotTopic(value) {
  const identity = snapshotIdentity(value);
  return identity ? TOPICS.find((topic) => snapshotIdentity(topic.source.url) === identity) : undefined;
}
function questionTopics(topic) {
  return TOPICS.filter((candidate) => candidate.questionKey === topic.questionKey);
}
function relatedTopics(topic) {
  return TOPICS.filter((candidate) => candidate.id !== topic.id && candidate.source.identity !== topic.source.identity && candidate.group === topic.group).slice(0, 4);
}
function snapshotDate(topic) {
  return topic.capturedAt.slice(0, 10);
}
