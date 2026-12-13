(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const all = s => Array.from(document.querySelectorAll(s));
  const hero = EXAMPLES[0];
  const params = new URLSearchParams(location.search);
  let english = params.get('lang') === 'en';
  let clip = params.get('clip') === '2' ? 1 : 0;
  let selection = Math.max(0, hero.edits.findIndex(e => e.slug === params.get('edit')));
  let focus = params.get('range') === 'focus';
  let fileTab = 1;
  let stroke = 2;
  let rows = [];
  let toastTimer = 0;
  const t = (zh, en) => english ? en : zh;
  const current = () => EXAMPLES[clip];
  const edit = () => current().edits[selection];
  const names = () => t(['原始录音','模型重建','编辑后'],['Original','Before','After']);
  const units = {pitch:'Hz', gain:'dB', pause:'ms'};
  const zhNodes = all('[data-en]').map(n => [n, n.innerHTML]);
  const questionEN = [
    'Raise the pitch of the longest stroke by 30 Hz.',
    'Lower the pitch of the highest stroke by 20 Hz.',
    'Turn the loudest stroke down by 6 dB.',
    'Turn the longest stroke up by 4 dB.',
    'Add a 400 ms pause before the highest stroke.',
    'Add a 250 ms pause before the loudest stroke.'
  ];
  const presetLabels = () => t(
    ['升调','降调','调轻','调响','停 400 ms','停 250 ms'],
    ['Pitch ↑','Pitch ↓','Softer','Louder','+400 ms','+250 ms']
  );
  const resultsLabels = () => t(
    ['最长一笔升调','最高音降调','最响一笔调轻','最长一笔调响','最高音前停顿','最响一笔前停顿'],
    ['Pitch up','Pitch down','Softer','Louder','Pause · pitch','Pause · level']
  );
  function label(value, op) {
    if (op === 'pause' && value === 0) return t('未检出','Not detected');
    return (value > 0 ? '+' : '−') + Math.abs(value) + ' ' + units[op];
  }
  function iconButton(button, mark, name) {
    button.querySelector('use').setAttribute('href', '#' + mark);
    button.setAttribute('aria-label',name);
    const text = button.querySelector('span');
    if(text) text.textContent = name;
  }
  function pressed(selector, key, value) {
    for (const button of all(selector)) button.setAttribute('aria-pressed',String(button.dataset[key] === String(value)));
  }
  function exampleUrl() {
    const url = new URL(location.href);
    url.search = '';
    if (english) url.searchParams.set('lang','en');
    url.searchParams.set('clip',String(clip + 1));
    url.searchParams.set('edit',edit().slug);
    if (focus) url.searchParams.set('range','focus');
    url.hash = 'listen';
    return url;
  }
  function syncLocation(jump = false) {
    const url = exampleUrl();
    if (!jump) url.hash = location.hash;
    history.replaceState(null,'',url);
  }
  function notify(message) {
    clearTimeout(toastTimer);
    $('toast').textContent = message;
    $('toast').hidden = false;
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, 2700);
  }
  async function copy(text) {
    try {
      await navigator.clipboard.writeText(text);
      notify(t('已复制到剪贴板','Copied to clipboard'));
    } catch {
      window.prompt(t('请复制下面的内容','Copy the text below'),text);
    }
  }

  // Every track maps to the same time axis, including the longer inserted gaps.
  function waveform(track, span, peak, interval, color='#53625d') {
    const w = 1000;
    const bins = track.peaks;
    const spacing = w * track.duration / span / bins.length;
    const a = interval ? interval[0] * w / span : -1;
    const b = interval ? interval[1] * w / span : -1;
    const paths = ['',''];
    for(let i=0;i<bins.length;i++) {
      const x = (i + .5) * spacing;
      const height = Math.max(1.25, 45 * Math.sqrt(bins[i] / peak));
      paths[Number(x >= a && x < b)] += 'M'+x.toFixed(2)+' '+(50-height).toFixed(1)+'v'+(height*2).toFixed(1);
    }
    const background = interval ? `<rect x="${a}" width="${b-a}" height="100" fill="#ffe3d1" rx="4"/>` : '';
    return `<svg viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">
      ${background}<path d="M0 50H${w*track.duration/span}" stroke="#a3aea9" stroke-width="1"/>
      <g stroke-width="${spacing*.76}"><path d="${paths[0]}" stroke="${color}"/><path d="${paths[1]}" stroke="#e7461a"/></g>
    </svg>`;
  }
  function renderTracks() {
    const c = current(), e = edit();
    const sources = [c.original,c.reconstruction,e.audio];
    const span = Math.max(...sources.map(s => s.duration));
    const peak = Math.max(...sources.map(s => Math.max(...s.peaks)));
    const [at,dur] = c.strokes[e.stroke-1].map(v => v/100);
    $('tracks').replaceChildren();
    rows = sources.map((track, index) => {
      const inserted = index === 2 && e.op === 'pause' ? e.delta/1000 : 0;
      const end = at + (inserted || dur);
      const title = names()[index];
      const row = document.createElement('div');
      row.className = 'track';
      row.innerHTML = `<div class="track-head">
          <button type="button" class="round"><svg class="icon" aria-hidden="true"><use href="#play"/></svg></button>
          <div><div class="track-title">${title}</div><div class="timer">${track.duration.toFixed(3)} s</div></div>
        </div>
        <div class="wave">
          ${waveform(track,span,peak,[at,end],index===0?'#555954':index===1?'#336659':'#ac5737')}
          <div class="progress"></div>
          <input type="range" min="0" max="${track.duration}" step="0.005" value="0" aria-label="${title} ${t('播放位置','playback position')}" style="width:${track.duration/span*100}%">
        </div>`;
      const played = row.querySelector('.wave svg').cloneNode(true);
      played.classList.add('passed');
      row.querySelector('.wave svg').after(played);
      const button = row.querySelector('button');
      const slider = row.querySelector('input');
      const playLabel = t('播放','Play ') + title;
      button.setAttribute('aria-label',playLabel);
      const item = {
        track, index, button, slider, playLabel, span, cursor:null, played,
        bounds:c.strokes.map(([begin,len],i)=>{
          const start=begin/100+(i>=e.stroke-1?inserted:0);
          return [start,start+len/100];
        }),
        timer:row.querySelector('.timer'),head:row.querySelector('.progress'),
        start:focus ? Math.max(0, at - .36) : 0,
        end:focus ? Math.min(track.duration, at + dur + inserted + .36) : track.duration
      };
      button.addEventListener('click',() => toggleTrack(item));
      slider.addEventListener('input', () => {
        const time = slider.valueAsNumber;
        const playing = room.job?.playlist[room.job.part].index === index && studioActive(room.job);
        if(room.job) room.stop();
        item.cursor = time;
        drawHead(item,time);
        if(playing) item.resume = true;
      });
      slider.addEventListener('change',() => {
        if (item.resume) {
          item.resume = false;
          toggleTrack(item);
        }
      });
      $('tracks').append(row);
      return item;
    });
  }

  function drawHead(row,time) {
    row.timer.textContent = (time ?? row.track.duration).toFixed(3)+' s';
    row.played.style.setProperty('--played', ((time ?? 0)/row.span*100)+'%');
    row.head.style.opacity = time === null ? '0' : '1';
    row.head.style.left = ((time ?? 0)/row.span*100)+'%';
    row.slider.value = time ?? row.start;
    row.slider.setAttribute('aria-valuetext',(time ?? row.start).toFixed(2)+' s');
  }
  function highlightStroke(index) {
    const region=$('source-code');
    const active=region.querySelector('.sounding');
    const target=index>=0 && fileTab!==0 && $('code-box').open ? region.children[index+1] : null;
    $('delta-code').classList.toggle('hearing',index===edit().stroke-1);
    if(active===target)return;
    if(active)active.classList.remove('sounding');
    if(!target)return;
    target.classList.add('sounding');
    const {top,bottom}=target.getBoundingClientRect();
    const view=region.getBoundingClientRect();
    if(top<view.top||bottom>view.bottom)region.scrollTop+=top-view.top-38;
  }
  function studioActive(job) {
    return job && job.id !== 'study' && job.id !== 'quick' && job.id !== 'inspect';
  }
  function showTransport(job) {
    const playing=job?.id==='study' ? job.playlist[job.part] : null;
    all('.take').forEach(button=>{
      const on=button===playing?.button;
      button.classList.toggle('active',on);
      button.setAttribute('aria-pressed',String(on));
      button.querySelector('use').setAttribute('href',on?'#stop':'#play');
    });
    all('.deck .pill').forEach(button=>{
      const active=playing && button.parentNode.contains(playing.button) && job.playlist.length>1;
      button.textContent=active?t('停止播放','Stop'):t('连续听三版','Play all three');
    });
    const quick = job?.id === 'quick';
    const inspect = job?.id === 'inspect';
    const pair = job?.id === 'compare';
    const target = job?.playlist[job.part].index;
    const wait = t('正在加载音频…','Loading audio…');
    iconButton($('quick'),quick?'stop':'play',quick?t('停止播放','Stop'):t('听改前和改后','Hear before & after'));
    iconButton($('compare'),pair?'stop':'play',pair?t('停止对比','Stop comparison'):t('连续听改前和改后','Play before & after'));
    iconButton($('inspect-play'),inspect?'stop':'play',inspect?t('停止播放','Stop'):t('播放所选笔画及附近原声','Play selected stroke in context'));
    $('inspect-play').classList.toggle('active',inspect);
    $('hero-status').textContent = quick ? (job.loading ? wait : t('短句 · ','Short clip · ')+names()[target]+(target===2?'  /  +30 Hz':'')) : '';
    $('state').textContent = studioActive(job) ? (job.loading ? wait : t('正在播放 · ','Playing · ')+names()[target]) : '';
    if (!quick) window.soundDrawing('before',null);
    if(!inspect) $('inspect-head').style.display='none';
    highlightStroke(-1);
    for (const row of rows) {
      const active = studioActive(job) && target === row.index;
      const mark = active ? (pair || job.loading ? 'stop':'pause'):'play';
      iconButton(row.button,mark,active ? (mark === 'stop' ? t('停止','Stop') : t('暂停','Pause ')+names()[row.index]) : row.playLabel);
      row.button.classList.toggle('active',!!active);
      if(!active) drawHead(row,row.cursor);
    }
  }
  const room = new ListeningRoom(showTransport, error => {
    console.error(error);
    notify(t('音频加载失败，请检查网络再试。','Audio could not be loaded. Check the connection and retry.'));
  },(job,time) => {
    const item = job.playlist[job.part];
    if(job.id==='study'){
      item.button.querySelector('.progress').style.left=time/item.span*100+'%';
      return;
    }
    if (job.id === 'quick') window.soundDrawing(item.index === 2 ? 'after' : 'before', time/item.track.duration);
    if (job.id==='inspect'){
      $('inspect-head').style.display='block';
      $('inspect-head').style.left=time/item.track.duration*100+'%';
    }
    if (studioActive(job)){
      const row=rows[item.index];
      drawHead(row,time);
      highlightStroke(row.bounds.findIndex(([s,e])=>s<=time&&time<e));
    }
  });
  function resetCursors(){
    rows.forEach(row => {row.cursor=null;drawHead(row,null);});
  }
  function toggleTrack(row) {
    if (room.job?.id === 'track' && room.job.playlist[0].index === row.index) {
      row.cursor = room.position();
      room.stop();
      return;
    }
    if (room.job?.id === 'compare' && room.job.playlist[room.job.part].index === row.index) {
      room.stop();
      return;
    }
    const pos = row.cursor;
    room.stop();
    resetCursors();
    const start = pos === null || pos < row.start || pos >= row.end - .012 ? row.start : pos;
    room.play('track',[row],() => $('repeat').checked,start);
  }
  $('quick').onclick = () => {
    if(room.job?.id === 'quick') return room.stop();
    resetCursors();
    const pair = [hero.reconstruction,hero.edits[0].audio].map((track,i)=>({track,index:i+1,start:0,end:track.duration}));
    room.play('quick',pair,()=>false);
  };
  $('compare').onclick = () => {
    if(room.job?.id === 'compare') return room.stop();
    resetCursors();
    room.play('compare',rows.slice(1),()=>$('repeat').checked);
  };
  window.addEventListener('pagehide',()=>room.stop());
  document.addEventListener('keydown',e=>{ if(e.key==='Escape') room.stop(); });
  function dataField(xml,line,key) {
    const tag = xml.split('\n')[line];
    return new RegExp(key+'="([^"]*)"').exec(tag)[1];
  }
  function renderEditor() {
    const c = current(), e = edit();
    const [start,duration] = c.strokes[e.stroke-1];
    const field = {pitch:'pitch',gain:'vol',pause:'at'}[e.op];
    $('stroke-id').textContent = t('第 '+e.stroke+' 笔','Stroke '+e.stroke)+' · '+(start/100).toFixed(2)+' s';
    $('prompt').textContent = english ? questionEN[selection] : e.question;
    $('program').textContent = e.program;
    $('target').textContent = t('，程序按条件选中第 '+e.stroke+' 笔。', '. This selects stroke '+e.stroke+' in the current clip.');
    const showCode = (xml,who) => {
      const [first,...rest] = dataField(xml,e.stroke,field).split(',');
      return `<span>${who}</span><code>${field}="<b>${first}</b>${rest.length?','+rest.join(','):''}"</code>`;
    };
    $('oldcode').innerHTML = showCode(c.xml,t('改前','Before'));
    $('newcode').innerHTML = showCode(e.xml,t('改后','After'));
    $('requested').textContent = label(e.delta,e.op);
    $('measured').textContent = label(e.change,e.op);
    const seconds = (duration/100).toFixed(2);
    const notes = {
      pitch:t('修改平均音高，实测值是这 '+seconds+' 秒内的基频中位数之差。','The first value sets mean pitch. We measure the median pitch shift over '+seconds+' s.'),
      gain:t('修改平均电平，实测值取这 '+seconds+' 秒内的波形电平差。','The first value sets the level. We measure the change in signal level over '+seconds+' s.'),
      pause:t('每格 10 毫秒。该笔和之后的笔画一起后移。','One tick is 10 ms. This stroke and all later strokes move together.')
    };
    $('measurement').textContent = e.change===0 ? t('代码已后移，检测器没有测到更长的停顿。','The strokes moved, but no extra quiet time was detected.') : notes[e.op];
    $('sample-id').textContent = 'LibriSpeech  /  '+c.uid;
    $('words').textContent = '“'+c.transcript+'”';
    $('clipmeta').textContent = c.original.duration.toFixed(3)+' s　/　'+c.strokes.length+t(' 笔',' strokes');
    pressed('[data-clip]','clip',clip);
    pressed('[data-range]','range',focus?'focus':'all');
    pressed('[data-edit]','edit',selection);
    renderCode();
  }
  const tabs = () => [current().raw, current().xml, edit().xml];
  function renderCode() {
    const text = tabs()[fileTab];
    const area = $('source-code');
    const source = current().xml.split('\n');
    pressed('[data-file]','file',fileTab);
    area.replaceChildren();
    const raw = fileTab === 0;
    const changed = edit().xml.split('\n');
    text.split('\n').forEach((line,num) => {
      const element = document.createElement('span');
      element.textContent = line;
      if(!raw && source[num] !== changed[num]) element.className = 'marked';
      area.append(element);
    });
    const name = [ 'model.txt', 'before.xml', edit().slug+'.xml' ][fileTab];
    $('save').download = current().uid+'-'+name;
    $('save').href = 'data:text/plain;charset=utf-8,'+encodeURIComponent(text);
    $('file-note').textContent = raw
      ? t('模型按秒输出，每个 # 后的数字是分块序号。','The model writes one chunk at a time. Each # marks the start of a chunk.')
      : t('高亮行在两份代码中不同。at 是起点，dur 是时长，每格 10 毫秒。','Highlighted lines differ. Both onset (at) and duration (dur) use 10 ms ticks.');
    alignCode();
  }
  function alignCode() {
    if (!$('code-box').open) return;
    const area = $('source-code');
    const node = fileTab === 0 ? area.firstElementChild : area.children[edit().stroke];
    area.scrollTop += node.getBoundingClientRect().top - area.getBoundingClientRect().top - 65;
  }
  $('code-box').addEventListener('toggle',alignCode);
  $('copy').onclick = () => copy(tabs()[fileTab]);
  $('share').onclick = () => copy(exampleUrl().href);
  all('[data-file]').forEach(b=>b.onclick=()=>{fileTab=+b.dataset.file;renderCode();});

  function refresh() {
    room.stop();
    renderTracks();
    renderEditor();
    showTransport(null);
  }
  function change(c,k,jump=false) {
    clip=c;
    selection=k;
    if (jump) focus=true;
    refresh();
    const panel=$('tracks').closest('.studio');
    panel.classList.remove('changed');
    requestAnimationFrame(()=>panel.classList.add('changed'));
    syncLocation(jump);
    if(jump){
      $('listen').scrollIntoView({block:'start'});
      $('compare').focus({preventScroll:true});
    }
  }
  all('[data-clip]').forEach(b=>b.onclick=()=>change(+b.dataset.clip,selection));
  all('[data-range]').forEach(b=>b.onclick=()=>{
    focus=b.dataset.range==='focus';
    change(clip,selection);
  });
  function renderPresets() {
    $('presets').replaceChildren();
    presetLabels().forEach((title,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=title;
      button.dataset.edit=index;
      button.title=english?questionEN[index]:hero.edits[index].question;
      button.addEventListener('click',()=>change(clip,index));
      $('presets').append(button);
    });
  }

  function inspectPlay(){
    room.stop();
    const [on,dur]=hero.strokes[stroke];
    const original=hero.original;
    room.play('inspect',[{
      track:original,index:0,start:Math.max(0,on/100-.19),end:Math.min(original.duration,(on+dur)/100+.19)
    }],()=>false);
  }
  function renderStroke() {
    const [at,dur] = hero.strokes[stroke];
    const start=at/100, end=(at+dur)/100;
    const pitch=dataField(hero.xml,stroke+1,'pitch').split(',')[0];
    const original=hero.original;
    $('original-strip').innerHTML=waveform(original,original.duration,Math.max(...original.peaks),[start,end]);
    $('stroke-num').textContent=t('第 '+(stroke+1)+' 笔','Stroke '+(stroke+1));
    $('stroke-t').textContent=start.toFixed(2)+' — '+end.toFixed(2)+' s';
    const fields=['at','dur','pitch','vol'];
    $('fields').replaceChildren();
    for(const key of fields){
      const token=document.createElement('span');
      token.textContent=key+'="'+dataField(hero.xml,stroke+1,key)+'"';
      $('fields').append(token);
    }
    $('pitch-note').textContent=t('这一笔持续 '+dur*10+' 毫秒，','This '+dur*10+' ms stroke ')+
      (pitch==='none' ? t('代码中没有标记音高。','has no pitch value.') :
        t('代码中的平均音高为 '+pitch+' Hz。','has a mean pitch of '+pitch+' Hz in the code.'));
    pressed('[data-stroke]','stroke',stroke);
  }
  function renderInspector() {
    $('strokes').replaceChildren();
    hero.strokes.forEach(([at,dur],i)=>{
      const button=document.createElement('button');
      button.type='button';
      button.textContent=String(i+1);
      button.dataset.stroke=i;
      button.setAttribute('aria-label',t('试听第 '+(i+1)+' 笔，','Play stroke '+(i+1)+', ')+dur*10+' ms');
      button.onclick=()=>{stroke=i;renderStroke();inspectPlay();};
      $('strokes').append(button);
    });
    renderStroke();
  }
  $('inspect-play').onclick=()=>room.job?.id==='inspect'?room.stop():inspectPlay();
  function renderResults() {
    $('observations').replaceChildren();
    hero.edits.forEach((e,i)=>{
      const tr=document.createElement('tr');
      const th=document.createElement('th');
      th.scope='row';
      th.textContent=resultsLabels()[i];
      tr.append(th);
      tr.insertCell().textContent=label(e.delta,e.op);
      EXAMPLES.forEach((c,j)=>{
        const result=c.edits[i];
        const btn=document.createElement('button');
        btn.type='button';
        btn.textContent=label(result.change,e.op);
        btn.setAttribute('aria-label',t('对比录音 ','Compare clip ')+(j+1)+' · '+th.textContent+' · '+btn.textContent);
        if(result.change===0) btn.className='miss';
        btn.onclick=()=>change(j,i,true);
        tr.insertCell().append(btn);
      });
      $('observations').append(tr);
    });
  }
  $('exception').onclick=()=>change(1,5,true);

  function deck(id,tracks,labels,interval){
    const box=$(id);
    box.replaceChildren();
    const span=Math.max(...tracks.map(x=>x.duration));
    const peak=Math.max(...tracks.map(x=>Math.max(...x.peaks)));
    const playlist=tracks.map((track,index)=>{
      const button=document.createElement('button');
      button.type='button';
      button.className='take';
      button.setAttribute('aria-pressed','false');
      button.innerHTML='<span class="round"><svg class="icon" aria-hidden="true"><use href="#play"/></svg></span><span>'+labels[index]+'</span><span class="wave">'+
        waveform(track,span,peak,interval,['#656861','#106454','#c23912'][index])+
        '<i class="progress"></i></span><time>'+track.duration.toFixed(2)+' s</time>';
      const item={track,button,index,span,start:0,end:track.duration};
      button.onclick=()=>room.job?.playlist[room.job.part]===item ? room.stop() : room.play('study',[item],()=>false);
      box.append(button);
      return item;
    });
    const play=document.createElement('button');
    play.className='pill dark';
    play.type='button';
    play.textContent=t('连续听三版','Play all three');
    play.onclick=()=>room.job?.playlist===playlist ? room.stop() : room.play('study',playlist,()=>false);
    box.append(play);
  }
  const reveal=new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting){entry.target.classList.add('in-view');reveal.unobserve(entry.target);}
  }));
  all('.measures').forEach(el=>reveal.observe(el));
  function localize(){
    document.documentElement.lang=english?'en':'zh-CN';
    document.title=t('SoundStroke · 绘声 — 把声音写成可编辑的代码','SoundStroke — Edit sound as code');
    for(const [el,zh] of zhNodes) el.innerHTML=english?el.dataset.en:zh;
    $('language').textContent=t('EN','中文');
    $('language').setAttribute('aria-label',t('Switch to English','切换为中文'));
    renderPresets();
    room.stop();
    deck('rebuild',[hero.original,TAKES.reference,TAKES.prediction],
      t(['原始录音','参考代码 · 14 笔','模型写码 · 11 笔'],['Original','Reference · 14','Prediction · 11']),null);
    deck('intonation',[TAKES.ending,TAKES.rising,TAKES.falling],
      t(['未编辑重建','上扬 · +123 Hz/s','下降 · −110 Hz/s'],['Unedited','Rise · +123 Hz/s','Fall · −110 Hz/s']),[3.42,3.87]);
    renderInspector();
    renderResults();
    window.localizeStory();
    window.installReplay(waveform);
    refresh();
  }
  $('language').onclick=()=>{english=!english;localize();syncLocation();};
  localize();
  if(['#model','#listen','#method','#reconstruction','#beyond','#findings'].includes(location.hash)){
    const target = $(location.hash.slice(1));
    document.fonts.ready.then(()=>target.scrollIntoView({behavior:'instant'}));
  }
})();
