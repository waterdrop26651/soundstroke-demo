// Replay the archived writer output in its original order. This is an
// explanatory clock; it does not measure model latency or stream inference.
(() => {
  'use strict';
  const $ = id=>document.getElementById(id);
  const clip=EXAMPLES[0];
  const lines=clip.raw.split('\n');
  const chunks=lines.flatMap((line,i)=>line.startsWith('# ')?[i]:[]);
  const decoded=clip.xml.split('\n').slice(1).map((line,i)=>{
    const [at,dur]=clip.strokes[i];
    const field=key=>new RegExp(key+'="([^",]+)').exec(line)[1];
    return {start:at/100,end:(at+dur)/100,level:field('vol'),pitch:field('pitch')};
  });
  const markers=[...document.querySelectorAll('.trace-marker')];
  const text=$('trace-text');
  const viewer=$('trace-rows');
  const seek=$('trace-seek');
  const toggle=$('trace-play');
  const buttons=[...document.querySelectorAll('[data-block]')];
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const t=(zh,en)=>document.documentElement.lang==='en'?en:zh;
  const limit=clip.original.duration;
  const boundaries=[0,4.6,12.6,15.6];
  const duration=boundaries.at(-1);
  let playing=!motion.matches;
  let clock=playing?0:4.4;
  let visible=false;
  let last=0,frame=0,current='';
  let offset=0;
  const blocks=chunks.map((start,i)=>{
    const end=i+1<chunks.length?chunks[i+1]:lines.length;
    const block=lines.slice(start,end).join('\n');
    const result={start,offset,size:block.length};
    offset+=block.length+1;
    return result;
  });
  if (chunks.length!==buttons.length||offset!==clip.raw.length+1)throw new Error('Unexpected replay blocks');
  let count=0;
  const records=lines.map((line,i)=>{
    const node=document.createElement('div');
    const heading=line.startsWith('# ');
    node.className=heading?'block-line':line.startsWith('D ')?'defs-line':'stroke-line';
    if(node.className==='stroke-line')count++;
    text.append(node);
    return {node,line,count};
  });
  if(count!==clip.strokes.length)throw new Error('Unexpected replay stroke count');

  function decodedLine(complete,section){
    if(section===blocks.length-1){
      for(const marker of markers)marker.hidden=true;
      $('decoded-index').textContent=t('录音结束','End of clip');
      $('decoded-values').textContent=t('共 11 笔','11 strokes in total');
      return;
    }
    const hasStroke=complete>0;
    for(const marker of markers)marker.hidden=!hasStroke;
    if(!hasStroke){
      $('decoded-index').textContent=t('全局底盘','Global settings');
      $('decoded-values').textContent=t('音色 · 底噪','Timbre · Noise floor');
      return;
    }
    const {start,end,pitch,level}=decoded[complete-1];
    const f0=pitch==='none'?t('无音高','Unvoiced'):pitch+' Hz';
    $('decoded-index').textContent=t('第 '+complete+' 笔','Stroke '+complete);
    $('decoded-values').textContent=start.toFixed(2)+'–'+end.toFixed(2)+' s　'+f0+'　'+level+' dB';
    markers.forEach((marker,i)=>{
      const span=i===0?limit:clip.reconstruction.duration;
      marker.style.left=start/span*100+'%';
      marker.style.width=(end-start)/span*100+'%';
    });
  }

  function render(){
    const section=clock<boundaries[1]?0:clock<boundaries[2]?1:2;
    const start=boundaries[section], end=boundaries[section+1];
    const block=blocks[section];
    const fraction=Math.max(0,Math.min(1,(clock-start-.22)/(end-start-1.1)));
    const typed=block.offset+Math.max(lines[block.start].length,Math.floor(fraction*block.size));
    seek.value=String(Math.round(clock*1000/duration));
    seek.style.setProperty('--progress',clock/duration*100+'%');
    if(current===typed)return;
    current=typed;
    let remaining=typed,complete=0;
    for(const {node,line,count} of records){
      const part=line.slice(0,Math.max(remaining,0));
      if(node.textContent!==part)node.textContent=part;
      node.hidden=!part.length;
      node.classList.toggle('current',remaining>=0&&remaining<=line.length);
      if(remaining>=line.length)complete=count;
      remaining-=line.length+1;
    }
    viewer.scrollTop=viewer.scrollHeight;
    decodedLine(complete,section);
    const stop=Math.min(limit,section+1);
    const interval=section+' – '+stop+' s';
    $('input-time').textContent=interval;
    $('block-num').textContent='# '+section;
    const counter=complete+' / '+count+t(' 笔',' strokes');
    $('trace-count').textContent=counter;
    seek.setAttribute('aria-valuetext',interval+' · '+counter);
    buttons.forEach((button,i)=>button.setAttribute('aria-pressed',String(i===section)));
    $('trace-window').style.left=section/limit*100+'%';
    $('trace-window').style.width=(stop-section)/limit*100+'%';
    const lastStroke=clip.strokes[complete-1];
    const cutoff=complete===count ? 1 : complete===0 ? 0 : (lastStroke[0]+lastStroke[1])/100/clip.reconstruction.duration;
    $('render-wave').style.setProperty('--done',cutoff*100+'%');
    $('trace-note').textContent=[
      t('按起点分块。第 3 笔跨过了 1 秒。','Stroke 3 starts in this block and ends at 1.02 s.'),
      t('第二秒新增 8 笔。','Eight more strokes start in the second block.'),
      t('最后 0.175 秒没有新的笔画。','No new strokes start in the last 0.175 seconds.')
    ][section];
  }
  function tick(now){
    if(!last||now-last>=40){
      if(last)clock=(clock+Math.min(.15,(now-last)/1000))%duration;
      last=now;
      render();
    }
    frame=requestAnimationFrame(tick);
  }
  function schedule(){
    cancelAnimationFrame(frame);last=0;
    const label=playing?t('暂停写码回放','Pause code replay'):t('继续写码回放','Play code replay');
    toggle.setAttribute('aria-label',label);toggle.title=label;
    toggle.querySelector('use').setAttribute('href',playing?'#pause':'#play');
    viewer.classList.toggle('typing',playing&&visible&&!document.hidden);
    $('render-wave').classList.toggle('drawing',playing&&visible&&!document.hidden);
    render();
    if(playing&&visible&&!document.hidden)frame=requestAnimationFrame(tick);
  }
  function scrub(time){
    clock=time;
    playing=false;
    schedule();
  }
  buttons.forEach((button,i)=>button.onclick=()=>scrub(boundaries[i+1]-.23));
  seek.oninput=()=>scrub(seek.valueAsNumber/1000*duration);
  toggle.onclick=()=>{playing=!playing;schedule();};
  motion.addEventListener('change',()=>{playing=!motion.matches;schedule();});
  new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;schedule();}).observe(viewer);
  document.addEventListener('visibilitychange',schedule);
  new ResizeObserver(()=>{viewer.scrollTop=viewer.scrollHeight;}).observe(viewer);
  window.installReplay = waveform=>{
    const original=clip.original,output=clip.reconstruction;
    $('trace-wave').querySelector('svg')?.remove();
    $('trace-wave').insertAdjacentHTML('afterbegin',waveform(original,original.duration,Math.max(...original.peaks),null,'#217064'));
    $('render-wave').querySelector('svg')?.remove();
    $('render-wave').insertAdjacentHTML('afterbegin',waveform(output,output.duration,Math.max(...output.peaks),null,'#d04e29'));
    seek.setAttribute('aria-label',t('拖动查看模型写出的代码','Scrub through the model output'));
    current='';
    schedule();
  };

  const bar=$('mast'),topLinks=[...bar.querySelectorAll('nav a')];
  const destinations=topLinks.map(link=>$(link.hash.slice(1)));
  const progress=bar.querySelector('.reading-progress');
  const doc=document.documentElement;
  function scrollState(){
    const y=innerHeight*.32;
    const idx=destinations.findLastIndex(section=>section.getBoundingClientRect().top<=y);
    topLinks.forEach((link,i)=>{
      if(i===idx)link.setAttribute('aria-current','location');
      else link.removeAttribute('aria-current');
    });
    bar.classList.toggle('paper',document.querySelector('.hero').getBoundingClientRect().bottom<bar.offsetHeight+10);
    progress.style.transform='scaleX('+Math.min(1,Math.max(0,scrollY/(doc.scrollHeight-innerHeight)))+')';
  }
  window.addEventListener('scroll',scrollState,{passive:true});
  window.addEventListener('resize',scrollState);
  scrollState();
})();
