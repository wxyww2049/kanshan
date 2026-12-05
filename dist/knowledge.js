import {blue, businessDay, dateLabel, fresh, record} from "../prototypes/kanshan-3d/knowledge-days.mjs";

const localKey = "kanshan-knowledge-offline-v1";
let user = null, state = null, failed = false, revision = 0, invited = false;
function valid(value) {
  return value && Number.isInteger(value.days) && value.days >= 0 && Number.isFinite(value.base)
    && (value.last === null || Number.isInteger(value.last)) && (value.firstFull === null || Number.isInteger(value.firstFull));
}
function draw() {
  const percent = state ? blue(state, businessDay()) : 0;
  document.querySelectorAll("#buddy kan-shan, #chat kan-planet").forEach(element=>{
    const value = String(percent);
    if (element.getAttribute("blue") !== value) element.setAttribute("blue", value);
  });
  const stats = document.querySelector("#knowledge-stats");
  if (!stats) return;
  stats.textContent = state ? `累计${state.days}个互动日` :
    failed ? "暂时无法同步进度，请稍后再试。" : "正在读取进度…";
  const medal = document.querySelector("#knowledge-medal");
  medal.hidden = state?.firstFull == null;
  if (!medal.hidden) medal.textContent = "我们一起读了 28 天 · 首次满蓝：" + dateLabel(state.firstFull);
}
function apply(value) {
  if (!user || !valid(value) || (state && value.days < state.days)) return;
  state = value; failed = false; draw();
}
async function refresh() {
  if (!user) return;
  const token = revision;
  try {
    let value;
    if (user.kind === "offline") value = JSON.parse(localStorage.getItem(localKey) || "null") || fresh();
    else value = await (await liveRequest("knowledge")).json();
    if (token !== revision) return;
    if (!valid(value)) throw new Error("invalid knowledge state");
    apply(value);
  } catch {
    if (token === revision) { failed = true; draw(); }
  }
}
function session(who) {
  revision++; user = who; state = null; failed = invited = false;
  document.querySelector("#knowledge-invite")?.remove();
  draw(); if (user) refresh();
}
function saved(value, event) {
  if (!user) return;
  if (user.kind !== "offline") { apply(value); return; }
  try {
    const stored = JSON.parse(localStorage.getItem(localKey) || "null");
    const next = record(valid(stored) ? stored : fresh(), businessDay(), event);
    localStorage.setItem(localKey, JSON.stringify(next)); apply(next);
  } catch { failed = true; draw(); }
}
function opened(active) {
  document.querySelector("#knowledge-invite")?.remove();
  if (!user || !active || invited) return;
  const key = "kanshan-knowledge-invite:" + user.kind + ":" + (user.id || "");
  invited = true;
  try { if (localStorage.getItem(key)) return; localStorage.setItem(key, "1"); } catch {}
  document.querySelector("#chat-context").insertAdjacentHTML("afterend", '<p id="knowledge-invite" class="pref-note">跟我一起探索知识星球吧！问个问题，划一句，或者记一笔，球就会蓝一点。</p>');
}
function body() {
  return `<section class="account-card"><h2>我的知识星球</h2><p id="knowledge-stats" role="status"></p><p id="knowledge-medal" hidden></p></section>
    <details class="account-card"><summary>球是怎么变蓝的？</summary>
      <p>按北京时间，每天收到回答、划线或保存记忆只记一次。累计 28 个互动日满蓝，之前不会褪色。</p>
      <p>满蓝后，前 7 个完整缺席日不变，之后每天减 2 个百分点，最低 60%；回来每个互动日加 10 个百分点，纪念卡一直保留。</p>
    </details>
    <section class="account-card knowledge-surprises"><h2>还会有活动小惊喜哦！</h2>
      <img src="photos/kanshan-winter-calendar.jpg" width="690" height="388" alt="看山十二月日历：看山拉着雪橇，抬头望向树上的小伙伴">
      <img src="photos/kanshan-ridge-court.jpg" width="1080" height="744" alt="看山 × RIDGE COURT「越网见山」蓝白联名排球">
    </section>`;
}
function visit() { draw(); refresh(); }
document.addEventListener("visibilitychange", ()=>{ if (!document.hidden) refresh(); });
window.addEventListener("storage", event=>{ if (user?.kind === "offline" && event.key === localKey) refresh(); });
setInterval(()=>{ if (state && !document.hidden) draw(); }, 60000);
window.kanshanKnowledge = {session, saved, apply, opened, body, visit};
