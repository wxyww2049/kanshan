"use strict";
window.kanshanGuide = (() => {
  const card = document.createElement("section");
  card.id = "kanshan-guide";
  card.setAttribute("aria-label", "看山新手指引");
  const cue = document.createElement("div");
  cue.className = "guide-cue";
  const copy = document.createElement("div");
  copy.setAttribute("aria-live", "polite");
  const forward = document.createElement("button");
  forward.type = "button";
  forward.className = "guide-primary";
  const sound = document.createElement("button");
  sound.type = "button"; sound.dataset.guide = "sound";
  const actions = document.createElement("div");
  actions.className = "guide-actions"; actions.append(sound, forward);
  cue.append(copy, actions);
  const exit = document.createElement("button");
  exit.type = "button"; exit.dataset.guide = "exit"; exit.textContent = "跳过";
  card.append(exit, cue);
  const audio = document.createElement("audio");
  audio.preload = "none"; audio.hidden = true; card.append(audio);
  const clips = {
    "1-open":"open", "1-compose":"compose", "1-size-closed":"closed",
    "1-size-half-false":"expand", "1-size-half-true":"shrink",
    "1-size-full-false":"shrink", "1-size-full-true":"shrink",
    "1-text":"excerpt", "1-ask":"excerpt", "1-quoted":"quoted", "1-resume":"excerpt",
    "1-crop":"crop", "1-crop-tried":"crop", "1-cropped":"quoted",
    "1-voice":"voice", "1-voice-tried":"voice",
    "2-pick":"note", "2-write":"write", "2-library":"library", "2-stored":"stored", "2-stored-detail":"stored",
    "3-settings":"settings", "4-drag-stow":"stow", "4-recall":"recall", "4-done":"recalled", "5-planet":"planet",
  };
  const muteKey = "kanshan-guide-muted";
  let muted = false, needsGesture = false, clip = "", playVersion = 0;
  try { muted = localStorage.getItem(muteKey) === "1"; } catch {}
  function labelSound() {
    sound.textContent = muted ? "开启讲解" : "关闭讲解";
    sound.setAttribute("aria-pressed", String(!muted));
  }
  function stopClip() {
    playVersion++; needsGesture = false;
    if (!audio.hasAttribute("src")) return;
    audio.pause(); audio.removeAttribute("src"); audio.load();
  }
  function playClip() {
    if (muted || !clip || !card.isConnected || voiceOn || !crop.hidden) return;
    if (document.hidden) { needsGesture = true; return; }
    needsGesture = false;
    const version = ++playVersion;
    const src = new URL("audio/guide-v1/"+clip+".mp3", document.baseURI).href;
    if (audio.src !== src) audio.src = src;
    const failed = error => {
      if (version !== playVersion) return;
      needsGesture = error?.name === "NotAllowedError";
    };
    try { audio.play()?.catch(failed); } catch (error) { failed(error); }
  }
  function narrate(id) {
    const next = clips[id] || (id.startsWith("3-personality-") ? "personality" : "");
    if (clip === next) return;
    stopClip(); clip = next; labelSound(); playClip();
  }
  function suspendAudio() {
    const interrupted = needsGesture || (audio.hasAttribute("src") && !audio.ended);
    stopClip(); needsGesture = interrupted;
  }
  document.addEventListener("visibilitychange", () => { if (document.hidden) suspendAudio(); });
  window.addEventListener("pagehide", suspendAudio);
  phone.addEventListener("click", event => {
    if (needsGesture && event.isTrusted && status === "tour" && !event.target.closest('[data-guide="sound"]')) playClip();
  });
  const ring = document.createElement("div");
  ring.id = "guide-spot"; ring.setAttribute("aria-hidden","true");
  const planetStage=document.createElement("span");
  planetStage.className="guide-planet-stage";
  planetStage.setAttribute("role","img");
  planetStage.setAttribute("aria-label","看山捡起白色知识星球，抱在怀里，球渐渐变蓝");
  let step = 0, part = "", answerId = "", initialPersonality = "", target = null, frame = 0, resized = false;
  const titles = ["", "问看山", "笔记和记忆", "设置看山性格", "收起和唤回", "攒点新知"];
  const handled = new Map();
  let status = "", user = null, generation = 0, queued = false;
  const key = (who) => "kanshan-guide-v1:" + (who.kind === "zhihu" ? "account:" + who.id : who.kind);
  function read(who) {
    try { return localStorage.getItem(key(who)) || handled.get(key(who)); }
    catch { return handled.get(key(who)); }
  }
  function write(who, value) {
    handled.set(key(who), value);
    try { localStorage.setItem(key(who), value); } catch {}
  }
  async function remote(method) {
    const response = await kanshanCompat.request(new URL("api/onboarding", document.baseURI), { method, cache: "no-store" }, 3500);
    if (!response.ok) throw new Error("onboarding");
    return (await response.json()).dismissed === true;
  }
  async function sync(who) {
    try { if (await remote("POST")) write(who, "done"); } catch {}
  }
  function reset() {
    clip = "";
    generation++;
    user = null;
    status = "";
    step = 0; part = ""; clearSpot();
    card.remove();
    card.dataset.step = "";
  }
  function finish() {
    if (!user) return;
    clip = "";
    status = "";
    clearSpot(); card.remove();
    const cloud = user.kind === "zhihu";
    write(user, cloud ? "pending" : "done");
    if (cloud) sync(user);
  }
  async function enter(who) {
    reset();
    user = who;
    const token = generation, local = read(who);
    if (local) {
      if (who.kind === "zhihu" && local === "pending") sync(who);
      return false;
    }
    if (who.kind === "zhihu") {
      try {
        if (await remote("GET")) { write(who, "done"); return false; }
      } catch { /* A failed lookup must not block login. */ }
    }
    if (generation !== token) return false;
    if(route.name!=="home"||panel||voiceOn||!crop.hidden)return false;
    status = "tour"; chapter(1);
    return card.isConnected;
  }
  const button = (action,label) => '<button type="button" data-guide="'+action+'">'+label+'</button>';
  const visible = element => element && element.getClientRects().length && !element.closest('[hidden]');
  function clearSpot(){
    stopClip();
    cancelAnimationFrame(frame); frame=0; ring.remove(); target=null;
    if(planetStage.isConnected){phone.classList.remove("guide-planet");planetStage.remove();planetStage.textContent="";}
    if(phone.classList.contains("guiding"))phone.classList.remove("guide-buddy","guiding");
  }
  function place(){
    if(!card.isConnected)return;
    const bounds=phone.getBoundingClientRect(), width=phone.clientWidth,height=phone.clientHeight;
    const rect=visible(target)?target.getBoundingClientRect():null;
    const clamp=(value,min,max)=>Math.max(min,Math.min(value,max));
    const left=rect?clamp(rect.left-bounds.left-4,0,width):width/2;
    const right=rect?clamp(rect.right-bounds.left+4,0,width):left;
    const overhang=target===buddy||target===planetStage?target.clientHeight*.62:0;
    const top=rect?clamp(rect.top-bounds.top-4-overhang,0,height):height/2;
    const bottom=rect?clamp(rect.bottom-bounds.top+4,0,height):top;
    if(ring.isConnected){
      Object.assign(ring.style,{left:left+"px",top:top+"px",width:(right-left)+"px",height:(bottom-top)+"px"});
    }
    const box=cue.getBoundingClientRect(), margin=16, gap=16;
    const head=exit.getBoundingClientRect().bottom-bounds.top+4;
    const above=top-gap-box.height, below=bottom+gap;
    const y=above>=head?above:below+box.height<=height-margin?below:
      (top-head>height-bottom?Math.max(0,above):below);
    cue.classList.toggle("guide-over-window",part==="size"&&target===sheet&&above<head&&below+box.height>height-margin);
    cue.style.left=clamp((left+right-box.width)/2,margin,width-box.width-margin)+"px";
    cue.style.top=clamp(y,4,height-box.height-4)+"px";
  }
  function follow(){
    if(frame)return;
    let last=0;
    function tick(time){
      if(!card.isConnected){frame=0;return;}
      if(time-last>90){place();last=time;}
      frame=requestAnimationFrame(tick);
    }
    frame=requestAnimationFrame(tick);
  }
  function show(id,element,title,hint,actions){
    const changed=card.dataset.step!==id;
    if(changed){
      card.dataset.step=id;
      copy.innerHTML='<small>0'+step+' / 0'+(titles.length-1)+' · '+titles[step]+'</small><strong>'+title+'</strong>'+(hint?'<span>'+hint+'</span>':'')+actions;
      forward.dataset.guide=step===titles.length-1?"end":"continue";
      forward.textContent=step===titles.length-1?"完成指引":"继续";
    }
    if((changed||element!==target)&&page.contains(element)&&visible(element))requestAnimationFrame(()=>{
      if(target!==element||!card.isConnected)return;
      const box=element.getBoundingClientRect(),view=page.getBoundingClientRect();
      const tray=$("#read-tools"), ceiling=view.top+8;
      const floor=Math.min(view.bottom,visible(tray)?tray.getBoundingClientRect().top:view.bottom)-8;
      if(box.top<ceiling||box.bottom>floor)page.scrollTop+=box.top-ceiling-Math.max(0,(floor-ceiling-box.height)/2);
      place();
    });
    target=element;
    if(!phone.classList.contains("guiding"))phone.classList.add("guiding");
    phone.classList.toggle("guide-buddy",element===buddy||element===planetStage);
    if(status==="tour"&&!ring.isConnected)phone.append(ring);
    if(!card.isConnected)phone.append(card);
    narrate(id);place();follow();
  }
  function demoArticle(){
    answerId=FEED.find(id=>TOPIC[id]?.paragraphs?.length);
    if(!answerId)return false;
    if(panel)closePanelInstant();
    if(route.name!=="answer"||route.id!==answerId)navigate("answer",answerId);
    readingMode.start();return true;
  }
  function chapter(number){
    if(voiceOn)stopVoice();
    if(!crop.hidden)endCrop();
    if(panel)closePanelInstant();
    readingMode.stop();step=number;resized=false;
    if(number===1){part="open";if(route.name!=="home")navigate("home");setBuddyStowed(false);}
    if(number===2){part="note";if(!demoArticle())return transition("library");}
    if(number===3){initialPersonality=prefs.personality;part="settings";navigate("me");}
    if(number===4){part="stow";navigate("home");}
    if(number===5){part="planet";if(route.name!=="home")navigate("home");setBuddyStowed(false);}
    paint();
    if(number===5)forward.focus({preventScroll:true});
  }
  function transition(value){
    part=value;
    if(value==="excerpt"&&!demoArticle())return transition("crop");
    if(value==="library"){readingMode.stop();if(panel)closePanelInstant();navigate("me");}
    if((value.startsWith("crop")||value.startsWith("voice"))&&!panel)openPanel("half");
    paint();
  }
  function paint(){
    if(!status)return;
    const nativeEditor=!$("#memory-editor").hidden;
    if(nativeEditor||voiceOn||!crop.hidden){
      if(voiceOn&&part==="voice")part="voice-tried";
      if(!crop.hidden&&part==="crop")part="crop-tried";
      card.remove();clearSpot();return;
    }
    const hint=(id,element,title,description="",actions="")=>show(step+"-"+id,element,title,description,actions);
    const paragraph=page.querySelector("p[data-selectable], [data-selectable] p");
    const selected=page.classList.contains("co-reading")&&!$('#read-tools [data-read="ask"]').disabled;
    const recovery=(label,detail)=>hint("resume-"+part,header,label,detail,button("resume","回到这一步"));
    if(step===1){
      if(part==="open"&&panel)part="compose";
      if(part==="open")return hint("open",buddy,"点一下看山，打开问答窗","长按看山就能进入语音对话：按住说话，松手发送。不想试可以点「继续」。");
      if(part==="compose"){
        if(!panel){part="open";return paint();}
        return hint("compose",$("#chat-form"),"在这里问看山","输入问题，点发送。也可以不发，点继续。");
      }
      if(part==="size"){
        if(!panel)return hint("size-closed",buddy,"问答窗已收起","看山还在这里。点「继续」了解如何选文提问。");
        const full=panel==="full";
        return hint("size-"+panel+"-"+resized,sheet,full?"现在是全屏":"双指缩放，调整窗口大小",
          (full?"双指捏合可缩小窗口。":"双指张开放大到全屏，捏合可缩小。")+"缩到最小后继续捏合，看到「松手收起」再松手。");
      }
      if(part==="excerpt"){
        if(panel&&ctx?.quote)return hint("quoted",$("#chat-form"),"原文已经带进来了","输入问题，或直接继续。");
        if(!page.classList.contains("co-reading"))return hint("resume",buddy,"选中文字问看山","",button("select","选取原文"));
        return hint(selected?"ask":"text",selected?$('#read-tools [data-read="ask"]'):paragraph,selected?"点「问看山」":"点一段想问的原文",
          selected?"选中的文字会带进问答窗。":"选好后点「问看山」，原文就会带进问答窗。");
      }
      if(!panel)return recovery("回到问答窗","继续练习圈选或语音；你也可以跳过这一步。");
      if(part==="crop-tried"&&ctx?.quoteKind==="crop")return hint("cropped",$("#chat-form"),"圈选的文字已带入","输入问题，或直接继续。");
      if(part==="crop"||part==="crop-tried")return hint(part,$("#crop-btn"),"点圈选，再框出想问的文字");
      return hint(part,$("#mic-btn"),"点麦克风，直接说出问题","点麦克风后，说完停顿即可发送。不打开问答窗也行：长按看山说话，松手发送。");
    }
    if(step===2){
      if(part==="note"&&(!page.classList.contains("co-reading")||!paragraph))return recovery("回到原文","重新选一段文字，或者跳过笔记练习。");
      if(part==="note")return hint(selected?"write":"pick",selected?$('#read-tools [data-read="note"]'):paragraph,selected?"点「记笔记」":"选一段值得留下的文字",
        selected?"写下想法后，点确认保存。":"选好后点「记笔记」，写下想法，确认后才会保存。");
      if(route.name==="memories")return hint("stored"+(route.id?"-detail":""),route.id?header:page.querySelector(".memory-row")||header,route.id?"这是你保存的记忆":"这里是看山记忆",route.id?"":"保存过的原文和笔记，都可以在这里查看。");
      if(route.name!=="me")return recovery("找到看山记忆","入口在「我的」页面。");
      return hint("library",page.querySelector('[data-v="memories"]'),"点「看山记忆」查看笔记");
    }
    if(step===3){
      if(!["me","buddy"].includes(route.name))return recovery("找到性格设置","入口在「我的」页面。");
      if(route.name!=="buddy")return hint("settings",page.querySelector('[data-v="buddy"]'),"打开「看山设置」");
      const changed=prefs.personality!==initialPersonality;
      return hint("personality-"+prefs.personality,page.querySelector(".personality-grid"),changed?"已切换看山性格":"选一种喜欢的说话方式","点选立即生效，直接继续会保留当前性格。");
    }
    if(step===5){
      if(!planetStage.isConnected){
        planetStage.innerHTML='<kan-shan state="guide-pickup" quiet></kan-shan>';
        phone.append(planetStage);phone.classList.add("guide-planet");
      }
      return hint("planet",planetStage,"跟我一起探索知识星球吧！","和看山互动多一点，球就会蓝一点，满蓝将有惊喜福利！");
    }
    const stowed=phone.classList.contains("buddy-stowed");
    if(stowed)part="recall";
    if(stowed||part==="preview-recall")return hint("recall",nav.hidden?phone.querySelector(".recall-buddy"):nav.querySelector('[data-action="kanshan-entry"]'),stowed?"现在把看山叫回来":"收起后，从这里唤回看山","点底部导航的「看山」可唤回形象；阅读时点详情页的看山图标，直接问当前内容。");
    if(part==="recall")return hint("done",buddy,"看山回来了","以后随时可以收起，再从看山入口唤回。");
    if(panel==="full")return hint("leave-full",nav.querySelector('[data-v="home"]'),"点「首页」回到页面","切换底部导航不会收起看山。");
    if(panel)return hint("close-before-stow",sheet,"先回到页面","关掉问答窗不会收起看山。");
    return hint("drag-stow",buddy,"把看山拖到左边或右边","拖到屏幕边缘，看到「松手收起看山」再放手；拖回来就取消。");
  }
  function refresh(){
    if(!status||queued)return;
    queued=true;Promise.resolve().then(()=>{queued=false;paint();});
  }
  const observer=new MutationObserver(refresh);
  for(const element of [phone,sheet,$("#voice"),$("#crop"),$("#memory-editor")])observer.observe(element,{attributes:true,attributeFilter:["class","hidden"]});
  function permitted(element){
    if(card.contains(element))return true;
    if(part==="size"&&target===sheet)return sheet.contains(element)&&!element.closest("button,input,a,textarea");
    return step!==5&&part!=="preview-recall"&&target?.contains(element);
  }
  phone.addEventListener("click",event=>{
    if(status==="tour"&&card.isConnected&&!permitted(event.target)){
      event.preventDefault();event.stopImmediatePropagation();
    }
  },true);
  const blockOutside=event=>{
    if(status==="tour"&&card.isConnected&&!permitted(event.target)){
      if(event.cancelable)event.preventDefault();
      event.stopImmediatePropagation();
    }
  };
  for(const type of ["pointerdown","touchstart","wheel"])phone.addEventListener(type,blockOutside,{capture:true,passive:false});
  phone.addEventListener("keydown",event=>{
    if(status!=="tour"||event.key!=="Tab"||!card.isConnected)return;
    const selector='button:not([disabled]),input:not([disabled]),[tabindex="0"]';
    const targetControls=step===5||part==="size"||part==="preview-recall"?[]:[target,...(target?.querySelectorAll(selector)||[])];
    const elements=[...targetControls,...card.querySelectorAll("button")]
      .filter(element=>element?.matches(selector)&&visible(element)&&!element.closest("[inert]"));
    if(!elements.length)return;
    event.preventDefault();
    const index=elements.indexOf(document.activeElement);
    elements[(index<0?(event.shiftKey?elements.length-1:0):(index+(event.shiftKey?-1:1)+elements.length)%elements.length)].focus({preventScroll:true});
  },true);
  card.addEventListener("click",event=>{
    const action=event.target.closest("[data-guide]")?.dataset.guide;
    if(!action)return;
    if(action==="sound"){
      muted = !muted;
      try { localStorage.setItem(muteKey, muted ? "1" : "0"); } catch {}
      stopClip(); labelSound(); if (!muted) playClip();
    }
    else if(action==="select"){demoArticle();paint();}
    else if(action==="resume"){
      if(step===1)transition(part);
      else if(step===2&&part==="note")chapter(2);
      else {navigate("me");paint();}
    }
    else if(action==="continue"){
      if(step===1&&part==="open"){openPanel("half");transition("compose");}
      else if(step===1&&part==="compose")transition("size");
      else if(step===1&&part==="size")transition("excerpt");
      else if(step===1&&part==="excerpt")transition("crop");
      else if(step===1&&part.startsWith("crop"))transition("voice");
      else if(step===2&&part==="note")transition("library");
      else if(step===2&&route.name!=="memories")navigate("memories");
      else if(step===3&&route.name!=="buddy")navigate("buddy");
      else if(step===4&&panel){closePanelInstant();paint();}
      else if(step===4&&part==="stow")transition("preview-recall");
      else chapter(step+1);
      if(card.isConnected)forward.focus({preventScroll:true});
    }else{finish();if(page.classList.contains("co-reading"))readingMode.stop();}
  });
  return {enter,reset,refresh,beforeRecording:stopClip,resize(){resized=true;refresh();},saved(){if(status==="tour"&&step===2&&part==="note")transition("library");},
    replay(){if(user){status="tour";chapter(1);}}};
})();
