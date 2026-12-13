// A drawing of a stroke in motion. The player below uses measured waveform peaks.
(() => {
  'use strict';
  const canvas = document.getElementById('ribbon');
  const ctx = canvas.getContext('2d');
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
  const bell = (t, at, span) => Math.exp(-(((t - at) / span) ** 2));
  const tau = 2 * Math.PI;
  let width = 0;
  let height = 0;
  let progress = null;
  let variant = 'before';
  let last = -1;

  function draw(p) {
    const w = width;
    const h = height;
    if (!w || !h) return;
    const mobile = window.innerWidth <= 720;
    const x0 = w * (mobile ? .453 : window.innerWidth <= 1100 ? .421 : .481);
    const y0 = h * .536;
    const span = Math.min(h * .682, w * .555);
    const cursor = p === null ? -1 : p * w;
    const motion = p === null ? 0 : .32 * Math.sin(tau * p);
    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = '#928975';
    const gap = mobile ? 16 : 19;
    for (let x = x0 - Math.floor(x0 / gap) * gap; x < w; x += gap) {
      for (let y = y0 - Math.floor(y0 / gap) * gap; y < h; y += gap) {
        ctx.globalAlpha = .32 * bell(x, .54 * w, .37 * w) * bell(y, .49 * h, .34 * h);
        ctx.fillRect(x, y, 1.15, 1.15);
      }
    }
    ctx.globalAlpha = .65;
    ctx.beginPath();
    ctx.moveTo(x0,.142*h);
    ctx.lineTo(x0,.833*h);
    ctx.setLineDash([3,4]);
    ctx.strokeStyle = '#e25930';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.globalAlpha = 1;
    for (const y of [.142,.833]){
      ctx.beginPath();
      ctx.arc(x0,h*y,2.25,0,tau);
      ctx.fillStyle = '#ed4b20';
      ctx.fill();
    }
    // Phase and displacement vary across strands, allowing folds within each bundle.
    function layer(warm) {
      const threads = mobile ? 46 : 63;
      const steps = p === null ? 530 : 300;
      const style = ctx.createLinearGradient(0,0,w,0);
      const colors = warm ?
        ['#f36830','#ff8548','#ff5023','#e73913','#ff7942','#f5894d'] :
        ['#979b95','#373b35','#181f1d','#272e2b','#30352f','#939891'];
      [0,.26,.46,.61,.73,1].forEach((offset, i) => style.addColorStop(offset,colors[i]));
      ctx.strokeStyle = style;
      const magnify = (p !== null && variant === 'after' && warm) ? 1.075 : 1;
      const samples = [];
      for (let i=0; i<=steps; i++) {
        const u = i / steps;
        const x = warm ? .04 + u * .99 : u * 1.03;
        const env = warm ?
          .375*bell(x,.476,.139) + .135*bell(x,.252,.059) + .103*bell(x,.766,.08) :
          .26*bell(x,.332,.095) + .31*bell(x,.615,.120) + .08*bell(x,.839,.065) + .043*bell(x,.153,.056);
        const phase = (warm ? (x-.478)*tau*3.27 - 1.52 : (x-.33)*tau*3.86 - 1.62) + motion;
        const shear = warm ? 1.08 + .35*Math.cos(x*11.1) : 1.33 + .46*Math.sin(12*x);
        samples.push([x, env*magnify, phase, shear, Math.sin(12*x+motion)*.18, Math.cos(x*18)]);
      }
      for (let j=0; j<threads; j++){
        const v=2*j/(threads-1)-1;
        const phi=v*Math.PI;
        const alpha = .46 + .48*(.5+.5*Math.cos(phi*1.36));
        ctx.globalAlpha = (warm ? .84 : .68)*alpha;
        ctx.lineWidth = (mobile ? .72 : .84) * (1+.14*Math.sin(j*.56));
        ctx.beginPath();
        let k=0;
        for(const [x,env,phase,shear,bend,ax] of samples){
          const t = phase + v*shear + bend*Math.sin(phi);
          const amp = .83 + .28*Math.cos(phi*.85+ax);
          const xx = x*w + env*w*.07*Math.sin(phi+.7)*Math.cos(t);
          const yy = y0 + env*span*(amp*Math.sin(t) + v*.24*Math.sin(phase*.6+1.1) + .21*Math.sin(t*1.65+phi*.57));
          if(k++===0) ctx.moveTo(xx,yy);
          else ctx.lineTo(xx,yy);
        }
        ctx.stroke();
      }
    }
    layer(false);
    layer(true);
    ctx.globalAlpha=1;
    if(cursor>=0){
      ctx.beginPath();
      ctx.moveTo(cursor,h*.23);
      ctx.lineTo(cursor,h*.79);
      ctx.strokeStyle='#20241c80';ctx.lineWidth=1;
      ctx.stroke();
      ctx.beginPath();ctx.arc(cursor,y0,5,0,tau);ctx.fillStyle='#ed4b20';ctx.fill();
    }
  }
  const obs = new ResizeObserver(() => {
    width=canvas.clientWidth;
    height=canvas.clientHeight;
    const dpr=Math.min(devicePixelRatio,2);
    canvas.width=Math.round(width*dpr);
    canvas.height=Math.round(height*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    draw(progress);
  });
  obs.observe(canvas);
  window.soundDrawing = function(stage, fraction) {
    if (reduced.matches) return;
    const now=performance.now();
    if(fraction!==null && now-last<52) return;
    if(fraction===null && progress===null) return;
    last=now;progress=fraction;variant=stage;
    draw(progress);
  };
})();
