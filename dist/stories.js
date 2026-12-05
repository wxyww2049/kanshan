"use strict";
const STORIES = [
  {
    id: "last-light", title: "末班车的灯", genre: "治愈", motif: "灯", color: "night", words: "约 350 字",
    intro: "失业那晚，末班车司机问我，要不要再坐一站。",
    paragraphs: [
      "失业那晚，我在末班车上坐过了站。窗外下着雨，手机里是房东的催租消息。我把屏幕扣在膝上，假装终点站就是我要去的地方。",
      "司机没有催我。他关掉顶灯，只留下前门一盏黄灯：‘回去的车还得等十分钟。要不，先在这里避避雨。’我问他最后一个下车的人是不是都这么狼狈。他笑了：‘有时是买了蛋糕怕淋坏的爸爸，有时是刚拿到录取通知书的姑娘。你看不出来的。’",
      "我终于说，我今天没有工作了。他没有劝我想开一点，只从保温袋里递来一个仍有余温的包子。那一刻，比起一个解决办法，我更需要有人允许我暂时不必振作。",
      "半个月后拿到新工作的通知，我又上了那班车，带了一袋热包子。司机却说，那天已经是他的最后一个班次，今天只是回来取东西。",
      "原来有人自己也站在告别里，却先替陌生人留了一盏灯。我没有再问他下一站去哪儿，只把包子放在驾驶台旁边：‘路上吃，别凉了。’"
    ]
  },
  {
    id: "tomorrow-letter", title: "寄给明天的信", genre: "脑洞", motif: "信", color: "violet", words: "约 350 字",
    intro: "旧邮筒每天吐出一封未来的信，唯独最后一封没有落款。",
    paragraphs: [
      "搬到老街后，我发现巷口的绿邮筒会在每天早上七点吐出一封信。第一封写着，下午别忘了带伞。那天晴空万里，我还是带了，回家时果然下起暴雨。",
      "后来，信提醒我一场面试、一通迟来的电话，也提醒我不要在愤怒时说最后一句话。每次建议都正确，我渐渐不再自己做决定。直到某天，信封里只有一句：‘今天请你替我作一次选择。’",
      "写信的人说，他住在我的十年后。那些看似完美的选择让他避免了失望，却也错过许多不确定的快乐。他想知道，年轻的自己是否还愿意冒一点风险。",
      "我去了那家一直想报名却嫌自己画得差的画室。画了一下午，纸上只有一个歪歪扭扭的邮筒。老师没说像不像，只问我下周来不来。我点了头。",
      "第二天邮筒没有信。我终于明白，没有预告的生活并不是出了故障。我把那张画折成一封信投进去，收件人写着：一个愿意重新开始的人。"
    ]
  },
  {
    id: "spring-rooftop", title: "屋顶上的春天", genre: "现实情感", motif: "春", color: "green", words: "约 300 字",
    intro: "母亲说来城里住三天，第三天，她在楼顶种下了第一棵葱。",
    paragraphs: [
      "母亲第一次来我的出租屋，拎着一袋带土的小葱。她说住三天就走，我没有挽留。不是不想她留下，只是不知道该怎么告诉她，城里的生活远没有电话里说的体面。",
      "第三天，她发现楼顶有几只废弃的花盆。我下班回来时，她正往盆里填土。‘种点葱，下次来能吃。’她没有再问我的工资，也没有问为什么冰箱里只有速冻饺子。",
      "送她去车站时，我坦白最近常加班，却没有拿到承诺的补贴。母亲听了一路，最后说，你不用把每次见面都准备得像汇报成绩。我才发现，自己一直把思念写成一张不容出错的答卷。",
      "一个月后，小葱长出新叶。我拍照给她，她回了一条很长的语音，讲浇水，讲家里的雨。我第一次没有倍速听完。",
      "后来我邀请她再来，说这次住久一点。她问要带什么，我说，带你自己就好。屋顶地方不大，已经有了春天。"
    ]
  },
  {
    id: "empty-chair", title: "第七把椅子", genre: "悬疑", motif: "谜", color: "amber", words: "约 300 字",
    intro: "六个人的读书会，每次都要多摆一把椅子。",
    paragraphs: [
      "社区读书会只有六个人，主持人却坚持摆七把椅子。每次有人问，他都说，给迟到的人留着。我连续去了两个月，那把椅子始终空着。",
      "一天停电，大家靠手机照明读完最后一页。我在桌下捡到一本旧签到册，第七个名字每周都有签名，字迹却和主持人完全一样。我忽然有了一个并不愉快的猜想。",
      "散场后，我问他那个人是不是已经不在了。他愣了一下，随即笑起来：‘不，他在隔壁值夜班。’读书会最初是两个人办的，后来朋友调了班，再也赶不上，但每周都会借走同一本书。",
      "我问既然如此，为什么还要留椅子。他说，万一今天提前下班呢。话音刚落，门口传来钥匙碰撞的声音。一个穿工作服的人探进头，问大家还没走吧。",
      "那晚第七把椅子终于坐了人。我才明白，悬念未必通向失去，也可能只是有人认真地等待一次重逢。"
    ]
  }
];
function storyCover(story) {
  return `<span class="story-cover ${story.color}" aria-hidden="true"><i>${story.motif}</i><small>看山短篇</small></span>`;
}
function storiesBody() {
  return `<div class="stories-page"><div class="story-banner"><small>看山故事会</small><h2>一篇故事，一起读懂</h2><p>读情节，也读文字背后的心意</p></div><section class="story-shelf"><h2>推荐书单</h2><div class="story-ranking">${STORIES.map((story, index) => goBtn("story", story.id, `${storyCover(story)}<span><b>${index + 1}. ${safe(story.title)}</b><small>${safe(story.genre)} · ${story.words}</small></span>`, "story-rank")).join("")}</div></section><div class="story-shortcuts"><span>${icon("book", 20)}短篇书架</span><span>${icon("pen", 20)}原创短篇</span><span>${icon("comment", 20)}看山伴读</span></div><section class="story-picked"><h2>为你精选</h2>${STORIES.map((story) => goBtn("story", story.id, `${storyCover(story)}<span><b>${safe(story.title)}</b><small>${safe(story.genre)} · ${story.words}</small><p>${safe(story.intro)}</p></span>`, "story-card")).join("")}</section></div>`;
}
function storyBody(id) {
  const story = STORIES.find((entry) => entry.id === id);
  if (!story) return empty("暂时找不到这篇故事", "返回故事书架选择另一篇。");
  return `<article class="story-reading"><div class="story-reading-head">${storyCover(story)}<div><small>原创短篇</small><h1>${safe(story.title)}</h1><p>${safe(story.genre)} · ${story.words} · 无付费门槛</p></div></div><div class="article-body">${story.paragraphs.map((paragraph) => `<p data-selectable>${safe(paragraph)}</p>`).join("")}</div><p class="story-end">全文完 · 看山可以帮你梳理情节、分析人物，区分原文与推测。</p></article>`;
}
function storyNews() {
  return `<section class="story-news"><h2>盐言故事 · 公开书讯</h2><p>官方应用介绍列有《洗铅华》《未来商店》等作品及影视关联信息。</p></section>`;
}
