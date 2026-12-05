(function () {
  "use strict";
  var androidPhone = /Android/i.test(navigator.userAgent) && (/Mobile|Mobi/i.test(navigator.userAgent) || Math.min(screen.width, screen.height) <= 600);
  if (androidPhone) {
    document.documentElement.classList.add("android-handset");
    if (!window.matchMedia("(display-mode: standalone), (display-mode: fullscreen)").matches) {
      document.documentElement.classList.add("android-tab");
      var viewport = document.querySelector('meta[name="viewport"]');
      viewport.content = viewport.content.replace("viewport-fit=cover", "viewport-fit=contain");
    }
  }
  var entry = document.currentScript.getAttribute("data-entry");
  var message = document.getElementById("boot-message");
  function fail(text) {
    message.hidden = false;
    message.textContent = text;
    message.setAttribute("role", "alert");
  }
  if (!window.Promise || !window.fetch || !window.URL || !window.Map || !window.Set ||
      !window.customElements || !Element.prototype.attachShadow) {
    fail("当前浏览器版本过旧，无法打开页面。请升级系统或浏览器；在微信中可点右上角菜单，选择用浏览器打开。");
    return;
  }
  var script = document.createElement("script");
  script.src = entry;
  script.onload = function () {
    if (!window.KANSHAN_READY) fail("页面未能打开。请刷新页面；若仍无法打开，请升级系统或浏览器，或在微信右上角菜单选择用浏览器打开。");
  };
  script.onerror = function () {
    fail("页面加载失败。请检查网络后刷新页面。");
  };
  document.head.appendChild(script);
})();
