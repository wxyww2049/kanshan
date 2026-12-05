"use strict";
const KANSHAN_PERSONALITIES = {
  lively: {
    name: "活泼型", tag: "好奇心搭子", icon: "comment",
    description: "爱接话、爱探索，陪你发现新鲜事。",
    still: false, interval: [20000, 40000], first: [6000, 10000], stroll: [14000, 26000], limit: 5,
    say: {
      general: ["好奇心上线！今天一起发现点什么？", "球接住啦，问题也接得住！", "有不懂的扔给我，我来接球！", "脑袋里冒出一个问号？快让我看看。", "看山在这儿，随时加入你的脑洞。", "读到有意思的，记得带上我呀。", "世界这么大，下一站看什么？", "今天的好奇心，还剩好多格！"],
      page: {
        home: ["今天榜上的题目有点意思，一起逛逛？", "这么多话题，你想先拆哪一个？"],
        question: ["这题你会怎么答？我也想听！", "一起看看知友们怎么接这道题。"],
        answer: ["这段有意思！要不要扔给我聊聊？", "看完啦？我陪你捋一遍！"],
        comments: ["评论区也有新视角，来找找！", "这条补充你怎么看？"],
        search: ["想找什么？也可以直接问我呀。", "换个关键词，说不定就有新发现！"],
        story: ["这段情节你怎么看？来聊聊！", "读到哪儿，我们就聊到哪儿。"],
      },
    },
  },
  quiet: {
    name: "安静型", tag: "默契阅读搭子", icon: "book",
    description: "少说一点、少些动作，留空间给阅读。",
    still: true, interval: [65000, 90000], first: [30000, 45000], stroll: [45000, 65000], limit: 2,
    say: {
      general: ["你慢慢看，我在。", "不急，这一页可以慢慢读。", "有疑问时，叫我就好。", "先把这一段读完吧。", "安静陪你，也是很好的时光。", "你的阅读节奏，我跟着。", "留一点空白，让想法自己长出来。", "想聊的时候，我就在这里。"],
      page: {
        home: ["挑一个想读的话题吧。", "不必赶上每一个热点。"],
        question: ["先想一想，再看大家的回答。", "这个问题可以多留一会儿。"],
        answer: ["需要时，我帮你简短梳理。", "这段可以慢慢读。"],
        comments: ["也听听其他人的想法。", "想讨论哪条，就叫我。"],
        search: ["慢慢找，不着急。", "也可以把问题直接交给我。"],
        story: ["我陪你读，不提前说后面的故事。", "停在喜欢的句子上，也很好。"],
      },
    },
  },
  rational: {
    name: "理性型", tag: "思路整理搭子", icon: "compass",
    description: "讲条理、看依据，帮你理清不同观点。",
    still: false, interval: [40000, 60000], first: [14000, 22000], stroll: [30000, 45000], limit: 3,
    say: {
      general: ["先看依据，再下结论。", "一个观点，也可以换个角度检验。", "把事实和推测分开，会更清楚。", "结论之外，也值得看看推理过程。", "不确定的地方，我们就保留疑问。", "想法有点乱？可以一起理一理。", "赞同之前，先问一句为什么。", "问题拆小一点，思路就清楚一点。"],
      page: {
        home: ["热度是一条线索，也可以继续找依据。", "同一话题，值得对照几种观点。"],
        question: ["先明确问题，再比较不同回答。", "这个问题的前提是什么？"],
        answer: ["可以一起看看这段的论据。", "哪些是事实，哪些是作者的判断？"],
        comments: ["这条评论补充了事实，还是另一种判断？", "不同经历可能带来不同结论。"],
        search: ["关键词再具体一点，目标会更清楚。", "先说说你最想弄清的那个问题。"],
        story: ["原文写了什么，解读又是什么？", "可以从已读情节里找人物动机的线索。"],
      },
    },
  },
  gentle: {
    name: "温柔型", tag: "耐心倾听搭子", icon: "heart",
    description: "耐心听你说，用温和的话一起想明白。",
    still: false, interval: [35000, 55000], first: [12000, 18000], stroll: [26000, 40000], limit: 3,
    say: {
      general: ["慢慢来，我们一起把问题想明白。", "有一点没看懂也没关系，我们一起看。", "你的疑问，值得被认真听见。", "读累了，歇一会儿也很好。", "愿这一页，带给你一点新的收获。", "想说什么都可以，我会认真听。", "不用急着得到答案，先说说你的想法。", "今天也留一点时间，给自己喜欢的内容。"],
      page: {
        home: ["找一篇你愿意停下来读的吧。", "这么多声音里，也听听自己的想法。"],
        question: ["疑问不用藏着，我们一起看看。", "你怎么看？我想听听你的想法。"],
        answer: ["哪一段让你停下来了？可以聊聊。", "没看明白的地方，我陪你再读一次。"],
        comments: ["不同的经历，也值得被好好听见。", "哪条评论让你有共鸣？"],
        search: ["你想了解什么？慢慢说就好。", "暂时没找到的话，我们可以换个方向。"],
        story: ["被一句话打动，可以多停留一会儿。", "读到这里，你有什么感受？"],
      },
    },
  },
};
const personalityKeys = Object.keys(KANSHAN_PERSONALITIES);
const previousQuiet = loadData("pref-quiet", false) === true;
const savedPersonality = loadData("pref-personality", null);
const prefs = {
  personality: personalityKeys.includes(savedPersonality) ? savedPersonality : previousQuiet ? "quiet" : "lively",
  quiet: previousQuiet,
  speak: loadData("pref-speak", true) !== false,
};
if (savedPersonality !== prefs.personality) saveData("pref-personality", prefs.personality);
const currentPersonality = () => KANSHAN_PERSONALITIES[prefs.personality];
const buddyIsStill = () => prefs.quiet || currentPersonality().still;
const personalityBags = new Map();
const personalityLastLines = new Map();
function personalityQuote(pageName = "") {
  const profile = currentPersonality();
  const scope = profile.say.page[pageName] ? pageName : "general";
  const list = scope === "general" ? profile.say.general : profile.say.page[scope];
  const key = prefs.personality + ":" + scope;
  let bag = personalityBags.get(key);
  if (!bag?.length) {
    bag = [...list];
    for (let index = bag.length - 1; index > 0; index--) {
      const randomIndex = Math.floor(Math.random() * (index + 1));
      [bag[index], bag[randomIndex]] = [bag[randomIndex], bag[index]];
    }
    if (bag[bag.length - 1] === personalityLastLines.get(key)) {
      [bag[0], bag[bag.length - 1]] = [bag[bag.length - 1], bag[0]];
    }
    personalityBags.set(key, bag);
  }
  const line = bag.pop();
  personalityLastLines.set(key, line);
  return line;
}
let personalityPreview = personalityQuote();
function personalitySettings() {
  const profile = currentPersonality();
  return `<section class="personality-settings" aria-labelledby="personality-title"><h2 id="personality-title">看山性格</h2><div class="personality-grid" role="group" aria-label="选择看山性格">${personalityKeys.map((key, index) => {
    const item = KANSHAN_PERSONALITIES[key], active = prefs.personality === key;
    return `<button type="button" class="personality-card" data-action="personality" data-v="${key}" aria-pressed="${active}" aria-label="${item.name}，${item.tag}"><span class="personality-card-head"><span class="personality-symbol ${key}" aria-hidden="true">${index + 1}</span><span class="personality-check" aria-hidden="true">${active ? "已选" : ""}</span></span><b>${item.name}</b><small>${item.tag}</small><span class="personality-sample">“${safe(item.say.general[0])}”</span></button>`;
  }).join("")}</div><div class="personality-preview"><div class="personality-preview-head"><b>${profile.name}的看山</b>${button("personality-preview", "", "换一句 " + icon("refresh", 13), "personality-refresh", "换一句看山语录")}</div><p id="personality-quote" role="status" aria-live="polite">${safe(personalityPreview)}</p><small>${profile.description}</small></div></section>`;
}
function selectPersonality(key) {
  if (!personalityKeys.includes(key) || prefs.personality === key) return false;
  prefs.personality = key;
  saveData("pref-personality", key);
  personalityPreview = personalityQuote();
  buddyStroll.stop();
  positionBuddy();
  chatter.reset();
  return true;
}
