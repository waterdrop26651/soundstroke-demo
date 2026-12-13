// The hero uses the actual extent of each stroke and the amplitude envelope of
// each take. The threads are an illustration. The player plots the sampled peaks.
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const canvas = $('ribbon');
  const ctx = canvas.getContext('2d', {alpha:true});
  const clip = EXAMPLES[0];
  const edit = clip.edits[0];
  const target = edit.stroke-1;
  const edges = clip.strokes.map(([at,dur])=>[at/100, (at+dur)/100]);
  const [from,to] = edges[target];
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const tau = 2*Math.PI;
  const clamp = x => Math.min(1,Math.max(0,x));
  const smooth = x => {const s=clamp(x); return s*s*(3-2*s);};
  const mix = (a,b,k) => a+(b-a)*k;
  const steps = [...document.querySelectorAll('[data-scene]')];
  const takes = [...$('take-progress').children];
  const xmlLines=clip.xml.split('\n');
  const cues = [0,3.35,7.65,11.05,14.9];
  let time = reduced.matches ? 10.25 : 0;
  let elapsed = 0;
  let lastTick = 0;
  let running = !reduced.matches;
  let watching = false;
  let raf = 0;
  let playback = null;
  let width = 0, height = 0;
  let grid, ink, teal, copper;
  let samples = [];
  let sceneKey = '';
  const en = () => document.documentElement.lang === 'en';
  const select = (zh,english) => en() ? english : zh;
  const pad = x => String(x).padStart(2,'0');

  // Precompute the spatial envelope. Each tap is one of the 320 peak bins.
  function envelope(track) {
    const norm = Math.max(...track.peaks);
    return track.peaks.map((_,i,a) => {
      let v=0,w=0;
      for(let d=-12;d<=12;d++){
        const k=Math.exp(-d*d/67);
        v+=a[Math.min(a.length-1,Math.max(0,i+d))]*k;
        w+=k;
      }
      return Math.pow(v/(norm*w),.56);
    });
  }
  const tracks=[clip.original,clip.reconstruction,edit.audio];
  const levels=tracks.map(envelope);
  const extent=[.42,1.94];
  const xFor = sec => width*(sec-extent[0])/(extent[1]-extent[0]);
  function colorRamp(colors) {
    const g=ctx.createLinearGradient(0,0,width,0);
    for (const [pct,col] of colors) g.addColorStop(pct,col);
    return g;
  }
  function prepare() {
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(!w||!h)return;
    width=w;height=h;
    const dpr=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(w*dpr);
    canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    grid=document.createElement('canvas');
    grid.width=canvas.width;grid.height=canvas.height;
    const g=grid.getContext('2d');
    g.scale(dpr,dpr);
    const step=w<510?15:19;
    for(let y=h/2%step; y<h; y+=step){
      for(let x=w/2%step; x<w; x+=step){
        g.fillStyle='rgba(213,227,228,'+(.25*Math.sin(Math.PI*x/w)*Math.sin(Math.PI*y/h))+')';
        g.fillRect(x,y,1,1);
      }
    }
    ink=colorRamp([[0,'#8da6fe00'],[.1,'#6aa8e0'],[.27,'#5de5ef'],[.43,'#baffea'],[.57,'#ffe1ba'],[.73,'#fd7755'],[.89,'#fa696c'],[1,'#fa795200']]);
    teal=colorRamp([[0,'#9a9bea00'],[.15,'#669bf2'],[.49,'#67efdf'],[.76,'#ebfbff'],[1,'#909adf00']]);
    copper=colorRamp([[0,'#f99d6200'],[.16,'#ffc297'],[.35,'#ff8342'],[.62,'#ffcd92'],[.84,'#f5604a'],[1,'#de5d5000']]);
    const n=Math.max(235,Math.min(550,Math.round(w*.65)));
    samples=Array.from({length:n+1},(_,i)=>{
      const f=i/n;
      const sec=mix(extent[0],extent[1],f);
      const idx=edges.findIndex(([s,e])=>s<=sec&&sec<e);
      const u=idx<0?0:(sec-edges[idx][0])/(edges[idx][1]-edges[idx][0]);
      const taper=Math.pow(Math.max(0,Math.sin(Math.PI*u)),.72);
      const amp=levels.map((a,track)=>{
        const b=sec/tracks[track].duration*(a.length-1);
        return mix(a[Math.floor(b)],a[Math.ceil(b)],b%1);
      });
      const p=xmlLines[idx+1].match(/pitch="(\d+)/);
      return {f,x:f*w,amp,idx,u,taper, pitch:p?Number(p[1]):0, edge: Math.sin(f*Math.PI)**.7};
    });
    paint();
  }

  // The same paths can be swept from a continuous ribbon into 11 separate strokes.
  // Blend two orthogonal displacements to let fine threads cross in depth.
  function ribbon(kind,track,raise,clock,opacity=1) {
    const h=height, center=h*.515;
    const lineCount=width<520?44:68;
    for (const s of samples){
      const {f,amp,pitch,u,taper,idx}=s;
      const swing = tau*f;
      const pulse=clock*.94;
      const drift=.29*Math.sin(pulse*.5+swing);
      const mag=h*(.085+amp[track]*.48)*s.edge;
      if(kind==='strokes'){
        const selected=idx===target;
        const lift=selected ? raise*.17 : 0;
        const rise=(pitch ? (pitch-99)/245 : -.056)+lift;
        const power=(selected?1.18:1)*taper*(.92+.08*Math.sin(pulse+f*9));
        s.y=center-h*power*(rise+.035*Math.sin(u*tau+idx));
        s.r=power*mag*.61;
        s.a=(u-.5)*3.8+idx*1.58+pulse*.53;
        s.b=u*5.3+idx*.8-pulse*.39;
      }else{
        const p=swing*2.7-pulse*.86+drift;
        s.y=center+mag*.35*Math.sin(p+.65*Math.sin(swing*2.3+pulse))+.06*h*Math.sin(swing*1.7+pulse*.43)*s.edge;
        s.r=mag*(.62+.26*Math.cos(swing*2.5-pulse*.62));
        s.a=p+swing*.66+.52*Math.sin(swing*1.82-pulse*.29);
        s.b=swing*4.05+pulse*.43+.15*Math.cos(swing*1.9+pulse);
      }
      s.sa=Math.sin(s.a);s.ca=Math.cos(s.a);s.sb=Math.sin(s.b);s.cb=Math.cos(s.b);
    }
    const strokeMode=kind==='strokes';
    ctx.save();
    ctx.globalCompositeOperation='lighter';
    for (let j=0;j<lineCount;j++){
      const v=j/(lineCount-1),d=v*2-1;
      const phi=d*1.85,alpha=d*2.7+clock*.24;
      const u1=Math.cos(phi)*.84,u2=Math.sin(phi)*.84;
      const v1=Math.sin(alpha)*.34,v2=Math.cos(alpha)*.34;
      ctx.beginPath();
      for (const s of samples){
        const d=s.y-center+s.r*(s.sa*u1+s.ca*u2+s.sb*v1+s.cb*v2);
        const radius=strokeMode?(d<0 ? .36 : .31):.44;
        const a=Math.abs(d)/h;
        // Round the crests into the headroom reserved for the labels.
        const y=a<radius-.09 ? d : Math.sign(d)*h*(radius-.09+.09*(1-.09/(a-radius+.18)));
        ctx.lineTo(s.x,center+y);
      }
      const rim=j===0||j===lineCount-1;
      ctx.lineWidth=rim?1.2:(j%7===0?1.05:.78);
      ctx.globalAlpha=opacity*(rim ? .79 : (.19+.14*(.5+.5*Math.sin(v*18+clock*.31))));
      ctx.strokeStyle=kind==='strokes' ? (j%6===0?ink:copper) : (j%5===1?teal:track===2&&j%3===0?copper:ink);
      ctx.stroke();
    }
    // A small field of sound grains follows the same time-varying surface.
    const n=width<520?530:1200;
    for(let i=0;i<n;i++){
      const z=(i*.618034+clock*(.012+.003*(i%6)))%1;
      const s=samples[Math.floor((samples.length-1)*z)];
      const arc=.42*Math.sin(i*74.13+clock*.7)+.7*Math.cos(i*95.71);
      const y=s.y+s.r*arc+height*.12*Math.cos(i*169+clock*.31)*s.edge;
      ctx.globalAlpha=opacity*(.18+.36*Math.cos(i*41+clock*.8)**2)*s.edge;
      ctx.fillStyle=z<.43&&kind!=='strokes'?'#a4f8ff':'#ffc7a4';
      const size=i%25===0?1.95:.97;
      ctx.fillRect(s.x,y,size,size);
    }
    ctx.restore();
  }
  function beam(x, tone) {
    if(x<0||x>width)return;
    const r=Math.min(40,width*.06);
    ctx.save();
    ctx.translate(x,height*.52);
    ctx.scale(r,height*.52);
    const halo=ctx.createRadialGradient(0,0,0,0,0,1);
    halo.addColorStop(0,tone+'55');halo.addColorStop(.5,tone+'1c');halo.addColorStop(1,tone+'00');
    ctx.fillStyle=halo;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
    const line=ctx.createLinearGradient(0,0,0,height);
    line.addColorStop(.03,tone+'00');line.addColorStop(.3,tone+'c8');
    line.addColorStop(.5,'#ffffff');line.addColorStop(.7,tone+'c8');line.addColorStop(.97,tone+'00');
    ctx.fillStyle=line;
    ctx.fillRect(x-.7,height*.035,1.4,height*.93);
    ctx.fillStyle='#fbfeff';
    ctx.beginPath();ctx.arc(x,height*.52,2.2,0,tau);ctx.fill();
  }
  function ticks(last, highlight) {
    let prev=-Infinity;
    const compact=width<540;
    ctx.font=(compact?10:11)+'px Menlo, Consolas, monospace';
    ctx.textAlign='center';
    for(let i=0;i<=last;i++){
      const [s,e]=edges[i];
      const x=Math.max(xFor((e+s)/2),prev+(compact?12:16));
      const selected=i===highlight;
      ctx.fillStyle=selected?'#ffb189':'#9aa9ba';
      ctx.fillText(compact?String(i+1):pad(i+1),x,height*.946);
      ctx.fillRect(x-.5,height*.946-20,1,5);
      prev=x;
    }
  }
  function selection(lift) {
    const lo=xFor(from),hi=xFor(to);
    const g=ctx.createLinearGradient(0,0,0,height);
    g.addColorStop(0,'#ffab5c00');g.addColorStop(.26,'#ffab5c1d');g.addColorStop(.92,'#ffab5c04');
    ctx.fillStyle=g;
    ctx.fillRect(lo,0,hi-lo,height);
    ctx.save();
    ctx.setLineDash([2,4]);ctx.strokeStyle='#ffbe9275';
    for(const x of [lo,hi]){
      ctx.beginPath();ctx.moveTo(x,height*.09);ctx.lineTo(x,height*.89);ctx.stroke();
    }
    ctx.restore();
    const label=$('wave-label');
    label.hidden=false;
    label.style.left=((lo+hi)*50/width)+'%';
    label.textContent=lift?'146 Hz':'116 Hz';
  }
  function updateCaption(k,p,stroke,high) {
    const key=[k,stroke,high,en(),playback?.track].join(':');
    const active=playback ? (playback.track===2?3:0) : k;
    const bars=playback?takes:steps;
    const index=playback?playback.track-1:active;
    bars[index].style.setProperty('--part',(p*100)+'%');
    if (sceneKey===key)return;
    sceneKey=key;
    $('scene-steps').hidden=!!playback;
    $('take-progress').hidden=!playback;
    $('hero-timing').textContent=playback ? clip.reconstruction.duration.toFixed(3)+' s' :
       clip.original.duration.toFixed(3)+select(' s  ·  过程示意',' s  ·  Illustration');
    bars.forEach((b,i)=>{
      if(!playback)b.setAttribute('aria-pressed',String(active===i));
      else b.classList.toggle('current',i===index);
      b.style.setProperty('--part',((i<index?1:i>index?0:p)*100)+'%');
    });
    const label=$('story-label'),detail=$('story-detail');
    if(playback){
      label.textContent=select('第 3 笔  ·  0.82 – 1.02 s','Stroke 3  ·  0.82 – 1.02 s');
      detail.textContent='pitch="'+(high?'146':'116')+',38,6"';
    }else if(k===0){
      label.textContent='Qwen3-Omni · AuT';
      detail.textContent=select('2 个词　·　11 笔声音','2 words  ·  11 sound strokes');
    }else if(k===1){
      label.textContent=select('解析后的代码','Parsed code');
      const xml=xmlLines[stroke+1];
      detail.textContent=stroke<0 ? '<defs '+xml.match(/dur="[^"]+"/)[0]+' …/>' : '<stroke '+xml.match(/at="[^"]+" dur="[^"]+"/)[0]+' …/>';
    }else if(k===2){
      label.textContent=select('第 3 笔 · 升调','Stroke 3 · Pitch');
      detail.textContent=high?'116 → 146 Hz  (+30 Hz)':'pitch="116,38,6"';
    }else{
      label.textContent='Flow Matching + Vocos';
      detail.textContent=select('实测音高变化  +28.5 Hz','Measured pitch  +28.5 Hz');
    }
    $('story-detail').classList.toggle('shifted',high&&k===2);
  }
  function paint(){
    if (!width||!height)return;
    const k=playback ? (playback.track===2?3:0) : cues.findIndex(x=>x>time)-1;
    const p=playback ? playback.progress : (time-cues[k])/(cues[k+1]-cues[k]);
    const v=playback ? elapsed+playback.progress*2.176 : elapsed;
    const sweep=width*smooth((p-.03)/.89);
    const last=edges.filter(([s])=>xFor(s)<=sweep).length-1;
    const high=playback ? playback.track===2 : (k===3||k===2&&p>=.3);
    ctx.clearRect(0,0,width,height);
    ctx.drawImage(grid,0,0,width,height);
    $('wave-label').hidden=true;
    if (playback){
      selection(high);
      ribbon('silk',playback.track,0,v);
      if(!reduced.matches)beam(xFor(p*tracks[playback.track].duration),'#ffe2ce');
    }else if(k===0){
      ribbon('silk',0,0,v);
      beam(width*p,'#90f7f6');
    }else if(k===2){
      const rise=smooth((p-.24)/.27);
      selection(high);
      ribbon('strokes',0,rise,v);
      ticks(edges.length-1,target);
    }else{
      const writing=k===1;
      const layers=writing ? [['strokes',0,0],['silk',0,0]] : [['silk',2,0],['strokes',0,1]];
      for(let i=0;i<2;i++){
        const start=i===0?0:sweep,span=i===0?sweep:width-sweep;
        if(span<.1)continue;
        ctx.save();
        ctx.beginPath();ctx.rect(start,0,span,height);ctx.clip();
        ribbon(...layers[i],v);
        ctx.restore();
      }
      if(writing)ticks(last,last);
      beam(sweep,writing?'#ffbe85':'#ffa58a');
    }
    updateCaption(k,p,k===1?last:0,high);
  }
  function step(stamp) {
    if (lastTick && stamp-lastTick<30){raf=requestAnimationFrame(step);return;}
    const dt=lastTick?Math.min(.1,(stamp-lastTick)/1000):0;
    lastTick=stamp;
    time=(time+dt)%cues.at(-1);
    elapsed+=dt;
    paint();
    raf=requestAnimationFrame(step);
  }
  function sync(){
    cancelAnimationFrame(raf);
    lastTick=0;
    document.querySelector('.hero').classList.toggle('hero-quiet',!running||!watching);
    const btn=$('story-play');
    const hint=playback ? select('停止对比试听','Stop comparison') : running ? select('暂停首屏动画','Pause animation') : select('播放首屏动画','Play animation');
    btn.querySelector('use').setAttribute('href',playback?'#stop':running?'#pause':'#play');
    btn.setAttribute('aria-label',hint);btn.title=hint;
    // Button state must change synchronously, even before a focus scroll
    // reaches the canvas and its IntersectionObserver fires.
    if(!document.hidden)paint();
    if(watching&&!document.hidden&&!playback&&running)raf=requestAnimationFrame(step);
  }
  $('story-play').onclick=()=>{
    if(playback){$('quick').click();return;}
    running=!running;
    sync();
  };
  steps.forEach((button,i)=>button.onclick=()=>{
    if(playback)$('quick').click();
    running=false;
    time=mix(cues[i],cues[i+1],[.4,.52,.73,.98][i]);
    elapsed=time;
    sync();
  });
  new ResizeObserver(prepare).observe(canvas);
  new IntersectionObserver(([entry])=>{watching=entry.isIntersecting;sync();}).observe(canvas);
  reduced.addEventListener('change',()=>{
    running=!reduced.matches;
    if (!running)time=10.25;
    sync();
  });
  document.addEventListener('visibilitychange',sync);
  window.soundDrawing=(stage,fraction)=>{
    if(fraction===null){
      if(playback){playback=null;sync();}
      return;
    }
    const track=stage==='after'?2:1;
    const start=!playback||track!==playback.track;
    if(!start&&performance.now()-lastTick<30)return;
    playback={track,progress:reduced.matches ? 1 : clamp(fraction)};
    if(start)sync();
    else if(watching&&!reduced.matches)paint();
    lastTick=performance.now();
  };
  window.localizeStory=()=>{sceneKey='';sync();};
})();
