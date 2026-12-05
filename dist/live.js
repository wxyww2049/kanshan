"use strict";
const onlineService = /^https?:$/.test(location.protocol);
const liveLibrary = new Map();
try {
  const saved = JSON.parse(sessionStorage.getItem("kanshan-sources-v1") || "[]");
  if (Array.isArray(saved)) for (const row of saved) if (sourceURL(row?.url)) liveLibrary.set(row.url,row);
} catch {}
let liveView = null, liveAvailability = null;
function sourceURL(value) {
  try {
    const url = new URL(value);
    return url.protocol==="https:" && !url.port && !url.username && !url.password && (url.hostname==="zhihu.com" || url.hostname.endsWith(".zhihu.com")) ? url : null;
  } catch {return null}
}
function rememberRows(rows) {
  for (const row of rows) if (sourceURL(row.url)) {
    const saved=findSource(row.url);
    const merged=bestSource(saved,row);
    liveLibrary.delete(row.url);liveLibrary.set(row.url,merged);
  }
  while(liveLibrary.size>80)liveLibrary.delete(liveLibrary.keys().next().value);
  try {sessionStorage.setItem("kanshan-sources-v1",JSON.stringify([...liveLibrary.values()]));} catch {}
}
async function liveRequest(path, options) {
  let result;
  try {result=await kanshanCompat.request(new URL("api/"+path,document.baseURI),{cache:"no-store",...options},path==="chat"?120000:path==="tts"||path==="asr"?60000:20000);}
  catch {throw new Error("暂时无法连接看山服务。")}
  if (!result.ok) {
    let problem={};try {problem=await result.json()} catch {}
    const error=new Error(problem.message || (result.status===429?"提问太频繁，请稍后再试。":"暂时无法连接知乎服务。"));
    error.code=problem.code; if (error.code==="unconfigured") liveAvailability=false;
    if (result.status===401&&error.code==="login") kanshanAuth.expired();
    throw error;
  }
  return result;
}
function currentLiveKind() {
  if(route.name==="source") return "source";
  return "";
}
function sourceShell() {
  const kind=currentLiveKind();
  if(!kind)return null;
  let lead="";
  if(kind==="feed") lead=hero()+sectionTitle("看山陪读")+cards(feedOrder().slice(0,2))+sectionTitle("社区热议");
  if(kind==="hot") lead=hotTopics();
  if(kind==="search"){
    const matches=searchResults(route.id);
    lead=(matches.length?sectionTitle("看山陪读")+cards(matches):"")+sectionTitle("知乎搜索结果");
  }
  return lead+'<div id="live-content" aria-live="polite"><p class="context-strip">正在读取知乎内容…</p></div>';
}
function questionId(url) {
  return ["www.zhihu.com","zhihu.com"].includes(url?.hostname) && /^\/question\/(\d+)\/?$/.exec(url.pathname)?.[1];
}
function liveCard(row,index,ranked=false) {
  const url=sourceURL(row.url);if(!url)return "";
  const title=row.title||"知乎回答";
  const meta=[row.author,Number.isInteger(row.votes)?`${row.votes.toLocaleString()} 赞同`:""].filter(Boolean).map(safe).join(" · ");
  const question=questionId(url);
  const inner=ranked
    ?`${rankBadge(index)}<div><h3>${safe(title)}</h3>${index===0&&row.text?`<p class="hot-lead">${icon("flame",14)}<span>${safe(row.text.slice(0,40))}</span></p>`:""}</div>${row.image?`<img loading="lazy" referrerpolicy="no-referrer" src="${safe(row.image)}" alt="" onerror="this.remove()">`:""}`
    :`<div><h3>${safe(title)}</h3>${row.text?`<p class="live-summary">${safe(row.text)}</p>`:""}${meta?`<small>${meta}</small>`:""}</div>${row.image?`<img loading="lazy" src="${safe(row.image)}" alt="">`:""}`;
  const href="#source/"+encodeURIComponent(row.url)+"/"+encodeURIComponent(title);
  const action="official";
  const link=`<a class="rank-row live-row${ranked?" hot-row":""}" href="${safe(href)}" data-action="${action}" data-v="${safe(row.url)}">${inner}</a>`;
  return link;
}
function questionDetail(row) {
  const paragraphs = (row.text||"").split(/\n+/).map(p=>p.trim()).filter(Boolean);
  const comments=(row.comments||[]).slice(0,3);
  return `<article class="article"><h1>${safe(row.title||"知乎内容")}</h1>${row.author?`<div class="article-foot">${safe(row.author)}</div>`:""}<div class="article-body">${paragraphs.map(p=>`<p data-selectable>${safe(p)}</p>`).join("")}</div></article>`+(comments.length?sectionTitle("精选评论摘录")+`<div class="comment-list">${comments.map((c,i)=>`<div class="comment-item"><span class="comment-avatar c${i%3}">评</span><div><b>精选评论 ${i+1}</b><p data-selectable>${safe(c)}</p></div></div>`).join("")}</div>`:"");
}
function readingBody(html) {
  const template=document.createElement("template");
  template.innerHTML=html;
  const body=document.createElement("div");
  body.className="article-body official-body";
  body.dataset.selectable="";
  const tags=new Set("p br h1 h2 h3 h4 h5 h6 strong b em i sub sup blockquote ul ol li pre code figure figcaption hr table thead tbody tr th td div".split(" "));
  const skip=new Set(["script","style","iframe","object","embed","template","noscript","svg","form"]);
  function copy(node,parent) {
    if(node.nodeType===Node.TEXT_NODE){parent.append(node.textContent);return;}
    if(node.nodeType!==Node.ELEMENT_NODE||skip.has(node.localName))return;
    const tag=node.localName;
    if(tag==="img"){
      const img=document.createElement("img");
      const candidate=node.getAttribute("data-original")||node.getAttribute("data-actualsrc")||node.getAttribute("src");
      try{
        const src=new URL(candidate,"https://www.zhihu.com");
        if(src.protocol!=="https:"||!/(^|\.)zhimg\.com$/.test(src.hostname)||src.username||src.password)throw new Error();
        img.src=src.href;img.alt=node.getAttribute("alt")||"";img.loading="lazy";img.referrerPolicy="no-referrer";parent.append(img);
      }catch{if(node.getAttribute("alt"))parent.append(node.getAttribute("alt"));}
      return;
    }
    let target=parent;
    if(tags.has(tag)){target=document.createElement(tag);parent.append(target);}
    else if(tag==="a"){
      const href=sourceURL(node.getAttribute("href"));
      if(href){target=document.createElement("a");target.href="#source/"+encodeURIComponent(href.href);target.dataset.action="official";target.dataset.v=href.href;parent.append(target);}
    }
    for(const child of node.childNodes)copy(child,target);
  }
  for(const node of template.content.childNodes)copy(node,body);
  return body;
}
function sourceIdentity(value) {
  const url=sourceURL(value);
  if (!url) return "";
  const path=url.pathname.replace(/\/$/,"");
  if (["www.zhihu.com","zhihu.com"].includes(url.hostname)) {
    const answer=/^\/(?:question\/\d+\/)?answer\/(\d+)$/.exec(path);
    if(answer)return "answer/"+answer[1];
  }
  return url.origin+path;
}
function sameSource(a,b) {
  const id=sourceIdentity(a);
  return Boolean(id) && id===sourceIdentity(b);
}
function findSource(url) {
  const topic=snapshotTopic(url);
  if(topic)return {...topic.source,comments:topic.comments,inApp:true};
  let best=liveLibrary.get(url);
  if(!best&&liveView)best=liveView.answers?.find(row=>row.url===url)||liveView.rows.find(row=>row.url===url);
  for (const record of liveLibrary.values()) {
    if (sameSource(url,record.url)) best=bestSource(best,record);
  }
  return best;
}
function bestSource(previous,row) {
  if(!previous)return row;
  const long=(previous.text||"").length>(row.text||"").length?previous:row;
  return {...previous,...row,text:long.text,textKind:long.textKind,author:row.author||previous.author,
    bio:row.bio||previous.bio,comments:row.comments?.length?row.comments:previous.comments,
    inApp:row.inApp??previous.inApp};
}
async function loadAnswers(view,offset=0) {
  if(view.loading)return;
  view.loading=true;
  const render=()=>{if(view!==liveView)return;
    $("#live-content").innerHTML=questionDetail(view.row)+sectionTitle("回答")+`<div>${view.answers.map((r,i)=>liveCard(r,i)).join("")}</div>`+
    (view.error?`<div class="context-strip">${safe(view.error)} ${button("more-answers","","重试","plain-blue")}</div>`:view.loading?'<p class="context-strip">正在读取回答…</p>':view.next!==null?button("more-answers","","查看更多回答","more-answers"):!view.answers.length?'<p class="context-strip">这个问题暂时没有可展示的回答摘要。</p>':"");
  };
  view.error="";render();
  try {
    const pageData=await (await liveRequest(`answers?id=${view.qid}&offset=${offset}`)).json();
    const rows=pageData.items.map(r=>({...r,title:r.title||view.row.title}));rememberRows(rows);
    view.answers.push(...rows);view.next=pageData.next;liveAvailability=true;
  } catch(e){view.error=e.message;view.next=offset}
  finally{view.loading=false;render()}
}
async function loadLiveView() {
  const el=$("#live-content"),kind=currentLiveKind();
  const view=liveView=el?{kind,rows:[],key:routeKey(),row:null}:null;
  if(!el||!kind)return;
  try{
    if(kind==="source"){
      const url=sourceURL(route.id);if(!url)throw new Error("这个知乎链接无效。");
      const row=findSource(route.id)||{url:url.href,title:route.extra||"知乎原文",text:""};
      view.row=row;
      if(row.text){
        el.innerHTML='<p class="context-strip">知乎来源节选</p>'+questionDetail(row)+button("discuss-source",row.url,icon("kanshan",16)+" 问看山","source-ask");
        return;
      }
      const qid=questionId(url);
      if(qid){
        Object.assign(view,{qid,answers:[],next:0,loading:false});await loadAnswers(view);return;
      }
      let detail;
      try{detail=await(await liveRequest("reader?url="+encodeURIComponent(url.href))).json();}catch{}
      if(liveView!==view)return;
      const body=detail?.body?readingBody(detail.body):null;
      if(!body||(!body.textContent.trim()&&!body.querySelector("img"))){
        el.innerHTML=empty("这条来源暂不可读","返回上一页可继续阅读。",button("back","","返回","plain-blue"));
        return;
      }
      el.innerHTML=`<article class="article"><h1>${safe(detail.title||row.title)}</h1>${row.author?`<div class="author-bar"><b>${safe(row.author)}</b></div>`:""}</article>`;
      el.firstElementChild.append(body);
      view.row={...row,title:detail.title||row.title,text:body.innerText};
      return;
    }
    const data=await(await liveRequest(kind==="search"?"search?q="+encodeURIComponent(route.id):"hot")).json();
    view.rows=data.items;liveAvailability=true;rememberRows(view.rows);
    if(liveView!==view)return;
    el.innerHTML=view.rows.length?view.rows.map((r,i)=>liveCard(r,i,kind==="hot")).join(""):empty("没有找到相关内容","换个关键词再试试。");
  } catch(e){
    if(liveView!==view)return;
    const sample=e.code==="unconfigured"&&kind!=="source";
    const fallback=sample?(kind==="search"?cards(searchResults(route.id)):cards(feedOrder())):"";
    el.innerHTML=`<div class="context-strip">${sample?"暂时无法更新，以下是已有内容。":safe(e.message)+' '+button("reload-official","","重试","plain-blue")}</div>`+fallback;
  }
}
function snapshotContext(base) {
  const current=TOPIC[base.pageId];
  const topics=current?(base.page==="question"?questionTopics(current):[current]):base.ids.map((id)=>TOPIC[id]).filter(Boolean);
  if(!topics.length)return null;
  const materials=topics.slice(0,4).map((topic)=>({url:topic.source.url,title:topic.title,author:topic.author,text:topic.source.text.slice(0,1200),comments:topic.comments.slice(0,3).map((text)=>text.slice(0,360))}));
  let excerpt=materials.map((row)=>`${row.author} · ${row.title}\n${row.text}\n精选评论：${row.comments.join("\n")}`).join("\n\n");
  if(current&&["comments","replies"].includes(base.page)){
    const local=(model.comments[current.id]||[]).map((row)=>row.n+"："+row.s);
    if(base.page==="replies"){
      const original=discussionRows(current).find((row)=>row.key===route.extra);
      if(original)local.unshift("当前回复的评论："+original.s);
      local.push(...(model.replies[current.id+":"+route.extra]||[]).map((row)=>row.n+"："+row.s));
    }
    if(local.length)excerpt="以下为本机体验讨论，不是知乎线上评论：\n"+local.join("\n")+"\n\n知乎快照材料：\n"+excerpt;
  }
  return {...base,excerpt:excerpt.slice(0,2400),search:materials[0].title,url:materials[0].url,materials};
}
function liveContext(base,discussURL="") {
  if (route.name === "story") {
    const story = STORIES.find((entry) => entry.id === route.id);
    if (story) return {...base, kind:"story", title:story.title, ids:[], materials:[], url:"", search:"",
      excerpt:("以下是 Demo 原创小说，不是事实报道。分析人物、情节与修辞时以原文为依据；没有写出的内容应标注推测，不要当成知乎官方原文。\n" + story.paragraphs.join("\n")).slice(0,2400),
      ideas:base.quote ? base.ideas : ["梳理一下故事的转折", "人物为什么这样做？", "结尾呼应了哪些细节？"]};
  }
  if (!onlineService) return base;
  const view=liveView?.key===routeKey()?liveView:null;
  const discussion=discussURL&&findSource(discussURL);
  if(discussion){
    return {...base,key:"discuss/"+sourceIdentity(discussURL),page:"source",title:discussion.title||"知乎回答",ids:[],
      ideas:["这段摘录讲了什么？","还有哪些相关观点？"],excerpt:[discussion.author,discussion.text,...(discussion.comments||[])].filter(Boolean).join("\n").slice(0,2400),
      search:discussion.title,url:discussion.url};
  }
  const snapshot=snapshotContext(base);
  if(snapshot)return snapshot;
  const row=view?.row;
  let title=row?.title||base.title;
  let excerpt,query;
  let ideas=base.ideas;
  if(row) {
    excerpt=[row.author,row.text,...(row.comments||[]),...(view.answers||[]).slice(0,2).map(r=>r.text)].filter(Boolean).join("\n");
    query=row.title;ideas=["概括这页的内容","知友有哪些不同观点？"];
  } else if(view?.rows.length) {
    const rect=page.getBoundingClientRect();
    const visible=[...page.querySelectorAll(".live-row,.hero[data-topic],.feed-card[data-topic]")].filter(el=>{
      const b=el.getBoundingClientRect();return b.bottom>rect.top&&b.top<rect.bottom;
    }).map(el=>{
      const topic=TOPIC[el.dataset.topic];
      return topic?{title:topic.title,text:topic.intro}:liveLibrary.get(el.dataset.v);
    }).filter(Boolean);
    const rows=(visible.length?visible:view.rows).slice(0,6);
    excerpt=rows.map(r=>r.title+" "+r.text.slice(0,160)).join("\n");
    query=route.name==="search"?route.id:rows[0]?.title;
    ideas=["这页主要在讨论什么？","有哪些值得细读的观点？"];
  } else {
    excerpt=base.note || page.innerText.slice(0,2100);
    const topic=TOPIC[base.pageId] || TOPIC[base.ids[0]];query=topic?.title||"";
  }
  return {...base,title,ideas:base.quote?base.ideas:ideas,excerpt:excerpt.slice(0,2400),search:query,url:row?.url||""};
}
async function streamAgent(payload,emit) {
  const response=await liveRequest("chat",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify(payload)});
  if(!response.headers.get("content-type")?.includes("application/x-ndjson"))throw new Error("看山服务返回了意外的响应。");
  liveAvailability=true;
  let buffer="",done=false;
  const consume=(text,final=false)=>{
    buffer+=text;
    const lines=buffer.split("\n");buffer=final?"":lines.pop();
    for(const line of lines){if(!line.trim())continue;const event=JSON.parse(line);
      if(event.type==="error")throw new Error(event.message);if(event.type==="done")done=true;emit(event);}
  };
  if(!response.body||typeof response.body.getReader!=="function"||typeof TextDecoder!=="function"){
    consume(await response.text(),true);
    if(!done)throw new Error("直答连接中断，请重新提问。");
    return;
  }
  const reader=response.body.getReader(),decoder=new TextDecoder();
  try{
    for(;;){const read=await reader.read();consume(decoder.decode(read.value||new Uint8Array(),{stream:!read.done}),read.done);
      if(read.done)break;
    }
    if(!done)throw new Error("直答连接中断，请重新提问。");
  } finally{await reader.cancel().catch(()=>{});}
}
