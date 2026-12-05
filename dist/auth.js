"use strict";
// Launch splash + login gate. The demo has no guest access: the judges' test account
// or Zhihu OAuth (both checked by the gateway) opens the app underneath.
const kanshanAuth = (() => {
  const gate = $("#gate"),
    splash = $(".splash", gate),
    login = $(".login", gate),
    shout = $(".shout", gate),
    skip = $(".splash-skip", gate),
    actor = $(".splash-buddy kan-shan", gate),
    form = $("#login-form"),
    errorLine = $(".login-error", gate),
    offlineEnter = $(".offline-enter", gate);
  const online = /^https?:$/.test(location.protocol);
  const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
  const SEEN = "kanshan-splash-seen",
    OFFLINE = "kanshan-offline-user";
  const LOGIN_RESULTS = {
    failed: "知乎授权没有完成，请重试；在微信里打开时请改用手机浏览器。",
    expired: "授权等待超时了，请重新点一次「知乎账号登录」。",
    unconfigured: "知乎登录暂不可用，请使用账号密码登录。",
  };
  let user = null,
    skipNow = null;

  const api = (path, options) =>
    kanshanCompat.request(new URL("api/" + path, document.baseURI), { cache: "no-store", ...options });

  function lockApp(locked) {
    phone.classList.toggle("app-locked", locked);
    for (const el of phone.children) if (el !== gate && el.id !== "boot-message" && !el.classList.contains("statusbar")) el.inert = locked;
  }

  phone.addEventListener("focusin", (event) => {
    if (phone.classList.contains("app-locked") && !gate.contains(event.target)) gate.focus({ preventScroll: true });
  });

  // Welcome line: no bubble. Each character blurs into focus, then a light sweeps
  // across the headline (pattern from React Bits "BlurText" + Magic UI "Animated Shiny Text").
  function setShout({ hi, main }) {
    let i = 0;
    const chars = (t) => [...t].map((ch) => `<span style="--i:${i++}">${safe(ch)}</span>`).join("");
    shout.innerHTML = (hi ? `<small>${chars(hi)}</small>` : "") + `<strong data-text="${safe(main)}">${chars(main)}</strong>`;
    shout.style.setProperty("--n", i);
    shout.setAttribute("aria-label", (hi ? hi + " " : "") + main);
  }

  function shoutFor(who) {
    const main = "跟着看山，看世界";
    if (!who?.name) return { hi: "", main };
    const name = [...who.name].length > 8 ? [...who.name].slice(0, 7).join("") + "…" : who.name;
    return { hi: `欢迎你，${name}`, main };
  }

  // One run of the launch animation; resolves when it ends or the skip button is pressed.
  function playSplash(text) {
    setShout(text);
    login.hidden = true;
    splash.hidden = false;
    gate.hidden = false;
    $("#boot-message").hidden = true;
    gate.classList.remove("leaving", "play");
    void gate.offsetWidth; // restart CSS timelines
    gate.classList.add("play");
    const timers = [];
    skip.hidden = false;
    return new Promise((done) => {
      let finished = false;
      const completed = (event) => {
        if (event.detail.state === "welcome") timers.push(setTimeout(finish, 700));
      };
      const finish = () => {
        if (finished) return;
        finished = true;
        timers.forEach(clearTimeout);
        actor.removeEventListener("kanshan-complete", completed);
        skipNow = null;
        skip.hidden = true;
        actor.setAttribute("state", "idle");
        done();
      };
      skipNow = finish;
      actor.addEventListener("kanshan-complete", completed);
      actor.setAttribute("state", still() ? "idle" : "welcome");
      timers.push(setTimeout(finish, still() ? 1800 : 15000));
    });
  }

  function showLogin(message = "") {
    window.kanshanGuide.reset();
    gate.hidden = false;
    $("#boot-message").hidden = true;
    gate.classList.remove("leaving");
    lockApp(true);
    splash.hidden = true;
    login.hidden = false;
    $(".login-hero kan-shan", gate).setAttribute("state", still() ? "idle" : "greet");
    errorLine.textContent = message;
    form.hidden = !online;
    offlineEnter.hidden = online;
    $(".login-or", gate).hidden = !online;
    $(".login-zhihu", gate).hidden = !online;
    if (!online) $(".zhihu-off", gate).hidden = true;
    if (online && matchMedia("(hover: hover) and (pointer: fine)").matches && !$("#login-account").value)
      setTimeout(() => $("#login-account")?.focus({ preventScroll: true }), 60);
  }

  function applyMethods(methods) {
    if (!methods) return;
    const zhihu = $(".login-zhihu", gate);
    zhihu.classList.toggle("is-off", !methods.zhihu);
    zhihu.setAttribute("aria-disabled", String(!methods.zhihu));
    $(".zhihu-off", gate).hidden = Boolean(methods.zhihu);
  }

  function enter(who, resetRoute = false) {
    setBuddyStowed(false);
    $("#boot-message").hidden = true;
    user = who;
    window.kanshanUser = who;
    window.kanshanKnowledge?.session(who);
    window.kanshanMemory?.reset();
    if (who?.name) {
      model.name = who.name;
      saveData("name", who.name);
    }
    if (resetRoute) history.replaceState({ depth: 0, tab: "home", y: 0 }, "", "#home");
    lockApp(false);
    gate.classList.add("leaving");
    setTimeout(() => {
      if (user !== who) return;
      gate.hidden = true;
      gate.classList.remove("leaving", "play");
      window.kanshanGuide.enter(who).then((invited) => {
        if (user === who && !invited) introKanshan();
      });
    }, still() ? 0 : 420);
    renderScreen(resetRoute ? 0 : page.scrollTop);
    if (typeof setState === "function") setState("idle");
  }

  async function whoAmI() {
    if (!online) {
      try {
        return { user: JSON.parse(sessionStorage.getItem(OFFLINE) || "null") };
      } catch {
        return { user: null };
      }
    }
    try {
      const reply = await api("me");
      if (reply.ok) return await reply.json();
    } catch {}
    return { user: null, unreachable: true };
  }

  async function boot() {
    lockApp(true);
    const params = new URLSearchParams(location.search);
    const result = params.get("login");
    if (result) {
      params.delete("login");
      const rest = params.toString();
      history.replaceState(history.state, "", location.pathname + (rest ? "?" + rest : "") + location.hash);
    }
    const me = await Promise.race([whoAmI(), new Promise((r) => setTimeout(() => r({ user: null, unreachable: true }), 4000))]);
    applyMethods(me.methods);
    // The launch animation only plays once the visitor is signed in:
    // not signed in → straight to the login card; signed in → splash once per session.
    if (me.user) {
      let seen = false;
      try {
        seen = sessionStorage.getItem(SEEN) === "1";
      } catch {}
      if (!seen || result === "zhihu") return welcome(me.user);
      return enter(me.user);
    }
    showLogin(
      LOGIN_RESULTS[result] ||
        (me.unreachable && online ? "暂时连不上看山服务，请检查网络后刷新重试。" : ""),
    );
  }

  async function welcome(who) {
    try {
      sessionStorage.setItem(SEEN, "1");
    } catch {}
    await playSplash(shoutFor(who));
    enter(who, true);
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const account = $("#login-account").value.trim(),
      password = $("#login-password").value;
    if (!account || !password) {
      errorLine.textContent = "请输入账号和密码。";
      return;
    }
    const submit = $("#login-submit");
    submit.disabled = true;
    submit.textContent = "登录中…";
    errorLine.textContent = "";
    try {
      const reply = await api("login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ account, password }),
      });
      const body = await reply.json().catch(() => ({}));
      if (!reply.ok || !body.user) throw new Error(body.message || "登录失败，请稍后再试。");
      $("#login-password").value = "";
      await welcome(body.user);
    } catch (error) {
      errorLine.textContent = error instanceof TypeError ? "暂时连不上看山服务，请稍后再试。" : error.message;
    } finally {
      submit.disabled = false;
      submit.textContent = "登录";
    }
  });

  $(".login-zhihu", gate).addEventListener("click", (event) => {
    if (event.currentTarget.classList.contains("is-off")) {
      event.preventDefault();
      errorLine.textContent = LOGIN_RESULTS.unconfigured;
    }
  });

  offlineEnter.addEventListener("click", () => {
    const who = { kind: "offline", name: "读者", avatar: "", headline: "" };
    try {
      sessionStorage.setItem(OFFLINE, JSON.stringify(who));
    } catch {}
    welcome(who);
  });

  skip.addEventListener("click", () => skipNow?.());

  async function logout() {
    try {
      if (online) await api("logout", { method: "POST" });
      sessionStorage.removeItem(OFFLINE);
    } catch {}
    user = window.kanshanUser = null;
    window.kanshanKnowledge?.session(null);
    window.kanshanMemory?.reset();
    if (typeof closePanel === "function" && panel) closePanel();
    showLogin("已退出登录。");
  }

  // Called by API helpers when the gateway answers 401 (session expired / cookie cleared).
  function expired() {
    // Feed requests can 401 before login starts; only react once someone was in.
    if (!gate.hidden || !user) return;
    user = window.kanshanUser = null;
    window.kanshanKnowledge?.session(null);
    window.kanshanMemory?.reset();
    showLogin("登录已过期，请重新登录。");
  }

  boot().catch(() => showLogin("页面未能打开，请刷新重试。"));
  return { logout, expired, get user() { return user; } };
})();
