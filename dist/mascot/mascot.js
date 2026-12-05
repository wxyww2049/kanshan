(() => {
  "use strict";
  if (customElements.get("kan-shan")) return;
  const script = new URL(document.currentScript.src);
  const root = new URL(script.pathname.endsWith("/mascot/mascot.js") ? "./" : "mascot/", script);
  window.kanshanModelImage = name => {
    const url = new URL("model-" + name + ".png", root);
    const revision=window.KANSHAN_MODEL_IMAGE_VERSIONS?.[name];
    if(revision)url.searchParams.set("v",revision);else url.search=script.search;
    return url.href;
  };
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let lastActivity = 0;
  for (const type of ["pointerdown","keydown","wheel"]) addEventListener(type, () => {lastActivity=performance.now();}, {capture:true,passive:true});

  class LiuKanshan extends HTMLElement {
    static get observedAttributes(){return ["state","ball","quiet","facing","blue"];}
    constructor(){
      super();
      const shadow=this.attachShadow({mode:"open"});
      shadow.innerHTML=`<style>
        :host{width:88px;height:88px;display:inline-block;position:relative;pointer-events:none;user-select:none;line-height:0}
        canvas{position:absolute;left:-25%;width:150%;top:-75%;height:175%;display:block}
        img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain}
        [hidden]{display:none}
        :host([facing="left"]) canvas,:host([facing="left"]) img{transform:scaleX(-1)}
        :host([data-stage="opening"]) canvas{left:0;top:0;width:100%;height:100%;transform:none}
      </style><canvas aria-hidden="true"></canvas><img hidden alt="">`;
      this.canvas=shadow.querySelector("canvas");this.ctx=this.canvas.getContext("2d");
      this.poster=shadow.querySelector("img");this.clip="idle";this.tick=this.tick.bind(this);
    }
    connectedCallback(){
      const stage=this.closest(".splash-buddy");
      if(stage){this.dataset.stage="opening";stage.classList.add("code-stage");stage.parentElement.classList.add("splash-3d");}
      const model=window.Kanshan3D;
      this.setMode(!model?"model-poster":model.available()?"3d":"canvas-model");
      this.resize();
      this.onResize=()=>this.resize();
      if(window.ResizeObserver){this.observer=new ResizeObserver(this.onResize);this.observer.observe(this);}
      else window.addEventListener("resize",this.onResize);
      this.raf=requestAnimationFrame(this.tick);
    }
    disconnectedCallback(){
      cancelAnimationFrame(this.raf);this.observer?.disconnect();window.removeEventListener("resize",this.onResize);
      this.codeActor?.dispose();this.codeActor=null;clearTimeout(this.posterTimer);
    }
    setMode(mode){
      this.dataset.renderer=mode;
      this.poster.hidden=mode!=="model-poster";this.canvas.hidden=!this.poster.hidden;
      if(!this.poster.hidden)this.showPoster();
    }
    showPoster(){
      clearTimeout(this.posterTimer);
      this.poster.src=window.kanshanModelImage(this.getAttribute("ball")==="hidden"?"icon":"pair");
      const state=this.getAttribute("state")||"idle";this.clip=state;
      if(state==="guide-pickup"){
        const hold=()=>{this.poster.src=window.kanshanModelImage("guide-hug");};
        if(motion.matches)hold();else this.posterTimer=setTimeout(hold,1300);
      }
      if(["greet","answer","catch","stroll","welcome"].includes(state))this.posterTimer=setTimeout(()=>{
        if(state!=="welcome")this.setAttribute("state","idle");
        this.dispatchEvent(new CustomEvent("kanshan-complete",{detail:{state}}));
      },motion.matches?0:800);
    }
    attributeChangedCallback(name,was,now){
      if(!this.isConnected||was===now)return;
      if(this.dataset.renderer==="model-poster"){this.showPoster();return;}
      if(name==="state")this.codeActor?.state();
      else this.codeActor?.invalidate();
    }
    resize(){
      const bounds=this.canvas.getBoundingClientRect();
      const scale=this.dataset.renderer==="canvas-model"?Math.min(1.5,320/Math.max(1,bounds.width,bounds.height)):Math.min(3,devicePixelRatio||1);
      const width=Math.round(bounds.width*scale)||132,height=Math.round(bounds.height*scale)||154;
      if(this.canvas.width!==width||this.canvas.height!==height){
        this.canvas.width=width;this.canvas.height=height;this.codeActor?.invalidate();
      }
    }
    tick(now){
      const mode=this.dataset.renderer, elapsed=this.last?Math.min(.25,(now-this.last)/1000):0;this.last=now;
      if(mode!=="model-poster"&&!document.hidden&&this.offsetParent!==null&&!(this.closest("#buddy")&&this.closest(".app-locked,.buddy-stowed,.chat-full"))){
        try{
          if(!this.codeActor)this.codeActor=window.Kanshan3D.create(this,mode==="canvas-model");
          if(this.activity!==lastActivity){this.activity=lastActivity;this.codeActor.activity();}
          this.codeActor.draw(now,elapsed);
        }catch{
          this.codeActor?.dispose();this.codeActor=null;
          this.setMode(mode==="3d"?"canvas-model":"model-poster");this.resize();
        }
      }
      if(this.dataset.renderer!=="model-poster")this.raf=requestAnimationFrame(this.tick);
    }
    ballRect(){
      if(this.codeActor)return this.codeActor.ballRect();
      const rect=this.getBoundingClientRect(),side=this.getAttribute("facing")==="left"?-1:1;
      const unit=Math.min(rect.width,rect.height)/2.6;
      return {x:rect.left+rect.width/2+side*.66*unit,y:rect.top+rect.height/2+(.9)*unit,r:.33*unit};
    }
  }
  class KnowledgeBall extends HTMLElement {
    static get observedAttributes(){return ["blue"];}
    attributeChangedCallback(){this.lastDraw=-Infinity;}
    connectedCallback(){
      if(!this.shadowRoot){
        this.attachShadow({mode:"open"}).innerHTML=`<style>:host{display:inline-block;width:32px;height:32px;line-height:0;pointer-events:none}canvas,img{width:100%;height:100%;display:block}[hidden]{display:none}</style><canvas width="72" height="72"></canvas><img hidden alt="">`;
        this.canvas=this.shadowRoot.querySelector("canvas");this.poster=this.shadowRoot.querySelector("img");
      }
      this.lastDraw=-Infinity;this.angle=0;
      const tick=now=>{
        if(!document.hidden&&this.offsetParent!==null&&now-this.lastDraw>=100&&(!motion.matches||this.lastDraw===-Infinity)){
          try{
            if(!motion.matches&&Number.isFinite(this.lastDraw))this.angle+=Math.min(.2,(now-this.lastDraw)/1000)*.65;
            window.Kanshan3D.drawPlanet(this.canvas,this.angle,Number(this.getAttribute("blue"))||0);this.lastDraw=now;
            this.dataset.renderer=window.Kanshan3D.available()?"3d":"canvas-model";
          }catch{
            this.dataset.renderer="model-poster";this.canvas.hidden=true;this.poster.hidden=false;
            this.poster.src=window.kanshanModelImage("planet");return;
          }
        }
        this.raf=requestAnimationFrame(tick);
      };
      this.raf=requestAnimationFrame(tick);
    }
    disconnectedCallback(){cancelAnimationFrame(this.raf);}
  }
  customElements.define("kan-shan",LiuKanshan);
  customElements.define("kan-planet",KnowledgeBall);
})();
