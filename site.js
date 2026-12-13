(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const root = document.documentElement;
  const params = new URLSearchParams(location.search);
  const en = () => root.classList.contains('en');
  const t = (zh, eng) => (en() ? eng : zh);
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
  const svgNS = 'http://www.w3.org/2000/svg';
  const fmt = (v, unit) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) + ' ' + unit;
  const units = { pitch: 'Hz', gain: 'dB', pause: 'ms' };

  // ---------------------------------------------------------------- audio
  // One transport for the whole page: starting anything stops everything else.
  const audio = {
    ctx: null, buffers: new Map(), job: null,
    decode(src) {
      if (!this.buffers.has(src)) {
        const p = fetch(src).then(r => { if (!r.ok) throw new Error(src); return r.arrayBuffer(); })
          .then(b => this.ctx.decodeAudioData(b));
        p.catch(() => this.buffers.delete(src));
        this.buffers.set(src, p);
      }
      return this.buffers.get(src);
    },
    stop() {
      const j = this.job;
      this.job = null;
      if (!j) return;
      cancelAnimationFrame(j.frame);
      if (j.node) { j.node.onended = null; try { j.node.stop(); } catch (e) {} j.node.disconnect(); }
      j.onStop && j.onStop();
      heads(null);
    },
    // items: [{src, start, end, view}] played back to back
    async play(items, { loop = false, owner = null, onStop = null } = {}) {
      this.stop();
      this.ctx ??= new (window.AudioContext || window.webkitAudioContext)();
      const resume = this.ctx.resume();
      const job = { items, loop, owner, onStop, part: 0 };
      this.job = job;
      owner && owner.classList.add('playing');
      job.onStop = () => { owner && owner.classList.remove('playing'); onStop && onStop(); };
      let buffers;
      try { buffers = await Promise.all(items.map(i => this.decode(i.src))); await resume; }
      catch (e) { if (this.job === job) this.stop(); return; }
      if (this.job !== job) return;
      const next = () => {
        if (this.job !== job) return;
        if (job.part >= items.length) {
          if (!loop) return this.stop();
          job.part = 0;
        }
        const it = items[job.part], buf = buffers[job.part];
        const start = Math.max(0, it.start || 0), end = Math.min(buf.duration, it.end ?? buf.duration);
        const node = this.ctx.createBufferSource();
        node.buffer = buf;
        node.connect(this.ctx.destination);
        node.onended = () => { node.disconnect(); job.part++; job.node = null; setTimeout(next, it.gap ?? 250); };
        job.node = node;
        job.t0 = this.ctx.currentTime - start;
        job.end = end;
        node.start(0, start, end - start);
        const tick = () => {
          if (this.job !== job || job.node !== node) return;
          heads(it.view, this.ctx.currentTime - job.t0);
          job.frame = requestAnimationFrame(tick);
        };
        tick();
      };
      next();
    }
  };

  // A "view" is a list of {el: element with .head child, duration}.
  let liveViews = [];
  function heads(views, time) {
    for (const v of liveViews) if (!views || !views.includes(v)) { v.el.classList.remove('live'); v.head.style.display = 'none'; }
    liveViews = views || [];
    for (const v of liveViews) {
      v.el.classList.add('live');
      v.head.style.display = 'block';
      v.head.style.left = Math.min(100, Math.max(0, time / v.duration * 100)) + '%';
    }
  }

  // ---------------------------------------------------------------- waveforms and decks
  function drawWave(svg, peaks, region, color) {
    const w = 1000, h = 54, n = peaks.length, bw = w / n;
    const max = Math.max(...peaks, 1e-6);
    let s = '';
    if (region) s += `<rect class="region" x="${region[0] * w}" y="0" width="${Math.max(2, (region[1] - region[0]) * w)}" height="${h}"/>`;
    s += `<g fill="${color}">`;
    for (let i = 0; i < n; i++) {
      const a = Math.max(0.6, Math.sqrt(peaks[i] / max) * (h / 2 - 2));
      s += `<rect x="${(i * bw + bw * .15).toFixed(2)}" y="${(h / 2 - a).toFixed(2)}" width="${(bw * .7).toFixed(2)}" height="${(2 * a).toFixed(2)}"/>`;
    }
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
    svg.setAttribute('preserveAspectRatio', 'none');
    svg.innerHTML = s + '</g>';
  }

  // rows: [{track, label, sub, color, region:[s,e] seconds, range:[s,e] seconds}]
  function deck(el, rows) {
    el.innerHTML = '';
    return rows.map(row => {
      const div = document.createElement('div');
      div.className = 'track-row';
      div.innerHTML = `<button class="play" type="button" aria-label="${esc(row.label)}"><i class="ic"></i></button>
        <div class="name">${esc(row.label)}<span>${esc(row.sub || row.track.duration.toFixed(2) + ' s')}</span></div>
        <div class="wave"><svg aria-hidden="true"></svg><div class="head"></div></div>`;
      el.appendChild(div);
      const wave = div.querySelector('.wave');
      const d = row.track.duration;
      drawWave(wave.querySelector('svg'), row.track.peaks, row.region && [row.region[0] / d, row.region[1] / d], row.color);
      const view = { el: wave, head: wave.querySelector('.head'), duration: d };
      const btn = div.querySelector('.play');
      const item = () => ({ src: row.track.src, start: row.range ? row.range[0] : 0, end: row.range ? row.range[1] : d, view: [view] });
      btn.onclick = () => (audio.job && audio.job.owner === btn ? audio.stop() : audio.play([item()], { owner: btn }));
      wave.onclick = e => {
        const r = wave.getBoundingClientRect();
        const at = (e.clientX - r.left) / r.width * d;
        audio.play([{ src: row.track.src, start: at, end: d, view: [view] }], { owner: btn });
      };
      return { row, view, btn, item };
    });
  }

  const E = EXAMPLES, T = TAKES; // top-level consts from examples.js and takes.js
  const C = () => getComputedStyle(root);
  const color = name => C().getPropertyValue(name).trim();

  // ---------------------------------------------------------------- opening figure
  const hero = HERO; // top-level const from hero.js
  const heroStrokes = hero.xml.split('\n').slice(1).map(parseStroke);
  const featured = 25; // stroke 26: the largest pitch rise in the clip
  let picked = featured;

  function parseStroke(line) {
    const a = {};
    line.replace(/(\w+)="([^"]*)"/g, (_, k, v) => { a[k] = v; });
    return { at: +a.at, dur: +a.dur, vol: a.vol.split(',').map(Number), pitch: a.pitch === 'none' ? null : a.pitch.split(',').map(Number), attrs: a, line };
  }
  // y(x) = m + (r/2)·x − (2b/3)·P2(x), x ∈ [−1, 1]  (soundstroke/codec.py)
  const curve = ([m, r = 0, b = 0], x) => m + r / 2 * x - 2 * b / 3 * (1.5 * x * x - .5);

  function drawRoll() {
    const svg = $('roll'), W = svg.clientWidth || 800, H = svg.clientHeight || 120;
    const D = hero.original.duration, top = 16, bottom = H - 4;
    const lo = Math.log(100), hi = Math.log(340);
    const y = f => bottom - (Math.log(f) - lo) / (hi - lo) * (bottom - top);
    let s = `<defs><pattern id="hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="5" height="5" fill="${color('--rule-2')}"/><line x1="0" y1="0" x2="0" y2="5" stroke="${color('--rule')}" stroke-width="2"/></pattern></defs>`;
    heroStrokes.forEach((st, i) => {
      const x0 = st.at / 100 / D * W, x1 = (st.at + st.dur) / 100 / D * W;
      let path = '';
      if (st.pitch) {
        const pts = [];
        for (let k = 0; k <= 12; k++) { const x = -1 + 2 * k / 12; pts.push(`${(x0 + (x1 - x0) * k / 12).toFixed(1)},${y(curve(st.pitch, x)).toFixed(1)}`); }
        path = `<path d="M${pts.join('L')}"/>`;
      }
      s += `<g class="stroke-rect${st.pitch ? '' : ' unv'}${i === picked ? ' on' : ''}" data-i="${i}" tabindex="0" role="button" aria-label="${t('第', 'Stroke ')}${i + 1}${t(' 笔', '')}">
        <rect class="body" x="${(x0 + .5).toFixed(1)}" y="${top}" width="${Math.max(1, x1 - x0 - 1).toFixed(1)}" height="${bottom - top}"/>${path}
        <rect class="hit" x="${x0.toFixed(1)}" y="0" width="${(x1 - x0).toFixed(1)}" height="${H}"/></g>`;
      if (x1 - x0 > 16 || i === picked) s += `<text class="stroke-num${i === picked ? ' on' : ''}" x="${((x0 + x1) / 2).toFixed(1)}" y="11">${i + 1}</text>`;
    });
    svg.innerHTML = s;
    svg.querySelectorAll('.stroke-rect').forEach(g => {
      const go = () => { pick(+g.dataset.i); playStroke(); };
      g.onclick = go;
      g.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); go(); } };
    });
    const ticks = $('ticks');
    ticks.innerHTML = (W < 520 ? [0, 1, 2, 3] : [0, .5, 1, 1.5, 2, 2.5, 3]).map(v => `<span style="left:${v / D * 100}%">${v.toFixed(1)} s</span>`).join('');
  }

  function pick(i) { picked = i; drawRoll(); showStroke(); }

  function showStroke() {
    const st = heroStrokes[picked];
    const code = st.line.replace(/(\w+)="([^"]*)"/g, (_, k, v) =>
      `<span class="k">${k}=</span>"<span class="${k === 'pitch' && st.pitch ? 'hot' : 'v'}">${esc(v)}</span>"`);
    $('strokeCode').innerHTML = code.replace(/^<stroke/, '&lt;stroke').replace(/\/>$/, '/&gt;');
    const s0 = st.at / 100, s1 = (st.at + st.dur) / 100;
    let note = t(`第 ${picked + 1} 笔 · ${s0.toFixed(2)}–${s1.toFixed(2)} 秒 · 平均电平 ${st.vol[0]} dB`,
      `Stroke ${picked + 1} · ${s0.toFixed(2)}–${s1.toFixed(2)} s · mean level ${st.vol[0]} dB`);
    if (st.pitch) note += t(` · 平均音高 ${st.pitch[0]} Hz，首尾 ${fmt(st.pitch[1] || 0, 'Hz')}`, ` · mean pitch ${st.pitch[0]} Hz, start-to-end ${fmt(st.pitch[1] || 0, 'Hz')}`);
    else note += t(' · 无稳定音高', ' · no stable pitch');
    if (st.pitch) note += t('。音高就写在 <code>pitch</code> 里，要改它只需改一个数，<a href="#listen">第 04 节</a>可以听改前改后。',
      '. Pitch lives in <code>pitch</code>; changing it means changing one number. <a href="#listen">Section 04</a> lets you hear before and after.');
    $('strokeNote').innerHTML = note;
  }

  const heroViews = () => [...document.querySelectorAll('.reading .lane')].map(el => ({ el, head: el.querySelector('.head'), duration: hero.original.duration }));
  function playStroke() {
    const st = heroStrokes[picked];
    audio.play([{ src: hero.original.src, start: st.at / 100, end: (st.at + st.dur) / 100, view: heroViews() }], { owner: $('playStroke') });
  }
  $('playWhole').onclick = () => (audio.job && audio.job.owner === $('playWhole') ? audio.stop()
    : audio.play([{ src: hero.original.src, start: 0, end: hero.original.duration, view: heroViews() }], { owner: $('playWhole') }));
  $('playStroke').onclick = () => (audio.job && audio.job.owner === $('playStroke') ? audio.stop() : playStroke());

  // raw model output, stroke 3 highlighted
  (() => {
    let n = 0;
    $('raw').innerHTML = hero.raw.split('\n').map(line => {
      if (line.startsWith('#') || line.startsWith('D ')) return `<span class="c">${esc(line)}</span>`;
      n++;
      return n === featured + 1 ? `<span class="hot">${esc(line)}</span>` : esc(line);
    }).join('\n');
  })();

  // ---------------------------------------------------------------- ladder
  function drawLadder() {
    const steps = [['逐帧特征', 'Frame features', 1.86], ['静音门控', 'Silence gate', 1.86], ['分段拟合', 'Fit curves', 2.96],
      ['逐笔清浊', 'Voicing', 3.05], ['时间取整', 'Round time', 3.05], ['整数参考代码', 'Integer code', 3.30]];
    const W = 760, L = 44, R = 20, top = 20, bot = 196, max = 4;
    const x = i => L + (W - L - R) * (i + .5) / steps.length, y = v => bot - v / max * (bot - top);
    let s = '';
    for (let g = 0; g <= max; g++) s += `<line class="grid" x1="${L}" x2="${W - R}" y1="${y(g)}" y2="${y(g)}"/><text x="${L - 8}" y="${y(g) + 4}" text-anchor="end">${g}%</text>`;
    s += `<polyline class="line" points="${steps.map((d, i) => `${x(i)},${y(d[2])}`).join(' ')}"/>`;
    s += `<line class="jump" x1="${x(2) + 12}" x2="${x(2) + 12}" y1="${y(1.86)}" y2="${y(2.96)}"/><text class="jumpt" x="${x(2) + 18}" y="${y(2.4) + 4}">+1.10</text>`;
    steps.forEach((d, i) => {
      s += `<circle cx="${x(i)}" cy="${y(d[2])}" r="3.5" fill="${i === 2 ? color('--edit') : color('--ink')}"/>`;
      s += `<text class="v" x="${x(i)}" y="${y(d[2]) - 10}" text-anchor="middle">${d[2].toFixed(2)}</text>`;
      s += `<text x="${x(i)}" y="${bot + 22}" text-anchor="middle">${t(d[0], d[1])}</text>`;
    });
    s += `<text x="${L}" y="${bot + 46}" fill="${color('--muted')}">${t('每一步在上一步的基础上再简化 →', 'each step adds one simplification →')}</text>`;
    $('ladder').innerHTML = s;
  }

  // ---------------------------------------------------------------- listening decks
  function staticDecks() {
    deck($('rebuild'), [
      { track: hero.original, label: t('原声', 'Original'), sub: 'LibriSpeech', color: color('--orig') },
      { track: hero.reference, label: t('参考代码重建', 'From reference code'), sub: t(`信号处理 · ${hero.strokes_gt} 笔`, `signal processing · ${hero.strokes_gt} strokes`), color: color('--ref') },
      { track: hero.prediction, label: t('模型写码重建', 'From model code'), sub: t(`Qwen3-1.7B · ${heroStrokes.length} 笔`, `Qwen3-1.7B · ${heroStrokes.length} strokes`), color: color('--model') }
    ]);
    const D = T.ending.duration, tail = [3.2, D];
    deck($('intonation'), [
      { track: T.ending, label: t('未编辑重建', 'Unedited'), sub: '“…an easy one.”', color: color('--model'), region: tail },
      { track: T.rising, label: t('句尾上扬', 'Rising ending'), sub: '+123 Hz/s', color: color('--edit'), region: tail },
      { track: T.falling, label: t('句尾下降', 'Falling ending'), sub: '−110 Hz/s', color: color('--edit'), region: tail }
    ]);
  }

  // ---------------------------------------------------------------- editing bench
  const questionEN = {
    'pitch-up': 'Raise the pitch of the longest stroke by 30 Hz.',
    'pitch-down': 'Lower the pitch of the highest stroke by 20 Hz.',
    'softer': 'Turn the loudest stroke down by 6 dB.',
    'louder': 'Turn the longest stroke up by 4 dB.',
    'pause-400': 'Add a 400 ms pause before the highest stroke.',
    'pause-250': 'Add a 250 ms pause before the loudest stroke.'
  };
  const short = { 'pitch-up': ['升调', 'Pitch up'], 'pitch-down': ['降调', 'Pitch down'], 'softer': ['调轻', 'Softer'], 'louder': ['调响', 'Louder'], 'pause-400': ['停 400 ms', 'Pause 400 ms'], 'pause-250': ['停 250 ms', 'Pause 250 ms'] };
  const state = { clip: 1, edit: 0, scope: 'focus' };
  {
    const c = +params.get('clip');
    if (c >= 1 && c <= E.length) state.clip = c - 1;
    const k = E[state.clip].edits.findIndex(e => e.slug === params.get('edit'));
    if (k >= 0) state.edit = k;
    if (params.get('range') === 'full') state.scope = 'full';
  }
  let benchRows = [];

  function strokeSpan(ex, n) { const [at, dur] = ex.strokes[n - 1]; return [at / 100, (at + dur) / 100]; }

  function diffLines(ex, ed) {
    const a = ex.xml.split('\n'), b = ed.xml.split('\n');
    const changed = [];
    for (let i = 0; i < Math.max(a.length, b.length); i++) if (a[i] !== b[i]) changed.push(i);
    const target = ed.stroke; // line index (0 is <defs>)
    const mark = (line, other, tag) => {
      const o = {}; other.replace(/(\w+)="([^"]*)"/g, (_, k, v) => { o[k] = v; });
      return esc(line).replace(/(\w+)=&quot;([^&]*)&quot;/g, (m, k, v) => o[k] !== v ? `${k}="<${tag}>${v}</${tag}>"` : `${k}="${v}"`);
    };
    let out = `<span class="m">${t('第 ' + target + ' 笔', 'stroke ' + target)}</span>\n`;
    out += `<span class="m">−</span> ${mark(a[target], b[target], 'del')}\n<span class="m">+</span> ${mark(b[target], a[target], 'ins')}`;
    const others = changed.filter(i => i !== target).length;
    if (others) out += `\n<span class="m">${t(`后面 ${others} 笔的起点同样后移`, `the next ${others} strokes shift later by the same amount`)}</span>`;
    return out;
  }

  function renderBench() {
    const ex = E[state.clip], ed = ex.edits[state.edit];
    $('clips').innerHTML = E.map((c, i) => `<button type="button" role="tab" aria-selected="${i === state.clip}" data-c="${i}"><span>${esc(c.transcript)}</span><small>${t(i ? '长句' : '短句', i ? 'long' : 'short')} · ${c.original.duration.toFixed(2)} s · ${c.strokes.length} ${t('笔', 'strokes')}</small></button>`).join('');
    $('clips').querySelectorAll('button').forEach(b => b.onclick = () => { state.clip = +b.dataset.c; state.edit = Math.min(state.edit, E[state.clip].edits.length - 1); audio.stop(); renderBench(); sync(); });
    $('requests').innerHTML = ex.edits.map((e, i) => {
      const miss = e.op === 'pause' && e.change === 0;
      return `<li><button type="button" role="option" aria-selected="${i === state.edit}" data-i="${i}">${esc(t(e.question, questionEN[e.slug]))}<small>${t('要求', 'asked')} ${fmt(e.delta, units[e.op])} · ${t('实测', 'measured')} <b class="${miss ? 'miss' : ''}">${miss ? t('未测到', 'not detected') : fmt(e.change, units[e.op])}</b></small></button></li>`;
    }).join('');
    $('requests').querySelectorAll('button').forEach(b => b.onclick = () => { state.edit = +b.dataset.i; audio.stop(); renderBench(); sync(); });

    const miss = ed.op === 'pause' && ed.change === 0;
    $('chain').innerHTML = `
      <div><span class="fig-label">${t('1 · 要求', '1 · Request')}</span><div class="val">${esc(t(ed.question, questionEN[ed.slug]))}</div></div>
      <div><span class="fig-label">${t('2 · 文本模型写成', '2 · Text model writes')}</span><div class="val"><code>${esc(ed.program)}</code></div></div>
      <div><span class="fig-label">${t('3 · 程序找到', '3 · Program finds')}</span><div class="val">${t('第 ' + ed.stroke + ' 笔', 'stroke ' + ed.stroke)}${t('，', ', ')}${fmt(ed.delta, units[ed.op])}</div></div>
      <div><span class="fig-label">${t('4 · 渲染后实测', '4 · Measured after render')}</span><div class="measured${miss ? ' miss' : ''}">${miss ? t('没测到停顿增加', 'no extra pause detected') : fmt(ed.change, units[ed.op])}</div></div>`;
    $('diff').innerHTML = diffLines(ex, ed);

    const [s, e] = strokeSpan(ex, ed.stroke);
    const add = ed.op === 'pause' ? ed.delta / 1000 : 0;
    const pad = 0.5;
    const focusBefore = [Math.max(0, s - pad), Math.min(ex.reconstruction.duration, e + pad)];
    const focusAfter = [Math.max(0, s - pad), Math.min(ed.audio.duration, e + add + pad)];
    const full = state.scope === 'full';
    const regionAfter = ed.op === 'pause' ? [s, s + add] : [s, e];
    benchRows = deck($('bench'), [
      { track: ex.original, label: t('原声', 'Original'), color: color('--orig'), region: [s, e], range: full ? null : focusBefore },
      { track: ex.reconstruction, label: t('改前', 'Before'), sub: t('模型写码，未编辑', 'model code, unedited'), color: color('--model'), region: [s, e], range: full ? null : focusBefore },
      { track: ed.audio, label: t('改后', 'After'), sub: t('只改了这一处', 'one change'), color: color('--edit'), region: regionAfter, range: full ? null : focusAfter }
    ]);
    document.querySelectorAll('.scope button').forEach(b => b.setAttribute('aria-pressed', b.dataset.scope === state.scope));
    renderMeasures();
  }

  function renderMeasures() {
    const slugs = E[0].edits.map(e => e.slug);
    let h = `<thead><tr><th>${t('编辑', 'Edit')}</th><th class="num">${t('要求', 'Asked')}</th>${E.map((c, i) => `<th class="num">${t(i ? '长句' : '短句', i ? 'Long' : 'Short')}</th>`).join('')}</tr></thead><tbody>`;
    slugs.forEach((slug, k) => {
      const e0 = E[0].edits[k];
      h += `<tr><td>${t(short[slug][0], short[slug][1])}</td><td class="num">${fmt(e0.delta, units[e0.op])}</td>`;
      E.forEach((c, i) => {
        const e = c.edits[k], miss = e.op === 'pause' && e.change === 0;
        const on = i === state.clip && k === state.edit;
        h += `<td class="num"><a href="?clip=${i + 1}&edit=${slug}&range=focus#listen" data-go="${i},${k}" ${on ? 'aria-current="true" style="color:var(--edit)"' : ''}>${miss ? t('未测到', 'none') : fmt(e.change, units[e.op])}</a></td>`;
      });
      h += '</tr>';
    });
    $('measures').innerHTML = h + '</tbody>';
  }

  document.addEventListener('click', e => {
    const a = e.target.closest('[data-go]');
    if (!a) return;
    e.preventDefault();
    const [c, k] = a.dataset.go.split(',').map(Number);
    Object.assign(state, { clip: c, edit: k, scope: 'focus' });
    audio.stop();
    renderBench(); sync();
    $('listen').scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
  });

  document.querySelectorAll('.scope button').forEach(b => b.onclick = () => { state.scope = b.dataset.scope; audio.stop(); renderBench(); sync(); });
  $('abPlay').onclick = () => {
    if (audio.job && audio.job.owner === $('abPlay')) return audio.stop();
    audio.play([benchRows[1].item(), benchRows[2].item()], { owner: $('abPlay'), loop: $('loop').checked });
  };
  $('share').onclick = async () => {
    try { await navigator.clipboard.writeText(location.href); flash(t('已复制', 'Copied')); }
    catch (e) { flash(t('复制失败', 'Copy failed')); }
  };
  function flash(msg) {
    const b = $('share'), old = b.innerHTML;
    b.textContent = msg;
    setTimeout(() => { b.innerHTML = old; }, 1400);
  }

  function sync() {
    const u = new URL(location.href);
    u.searchParams.set('clip', state.clip + 1);
    u.searchParams.set('edit', E[state.clip].edits[state.edit].slug);
    u.searchParams.set('range', state.scope);
    if (en()) u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang');
    if (!u.hash) u.hash = 'listen';
    history.replaceState(null, '', u);
  }

  // ---------------------------------------------------------------- language and layout
  function renderAll() {
    root.lang = en() ? 'en' : 'zh-CN';
    $('lang').textContent = en() ? '中文' : 'EN';
    $('lang').setAttribute('aria-label', en() ? '切换为中文' : 'Switch to English');
    drawRoll(); showStroke(); drawLadder(); staticDecks(); renderBench();
  }
  $('lang').onclick = () => {
    audio.stop();
    root.classList.toggle('en');
    const u = new URL(location.href);
    if (en()) u.searchParams.set('lang', 'en'); else u.searchParams.delete('lang');
    history.replaceState(null, '', u);
    renderAll();
  };
  document.addEventListener('keydown', e => { if (e.key === 'Escape') audio.stop(); });
  let resizeTimer;
  addEventListener('resize', () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(drawRoll, 120); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', renderAll);
  renderAll();
})();
