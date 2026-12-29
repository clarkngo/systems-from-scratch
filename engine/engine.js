/* systems-from-scratch · shared engine.
   Ported from the OWS-1 process mimic (animation-styles/bilge-separator) and extended with
   a step system and a progress record. A system page supplies its model, drawing, steps and
   devices; the engine supplies the page shell, SVG drawing kit, sim clock and speed, alarm and
   event log, device inspector, status line, synthesized sound, step reveal and saved progress.
   No build step, no dependencies. */
(function(){
'use strict';
const $=(s,r=document)=>r.querySelector(s);
const $$=(s,r=document)=>[...r.querySelectorAll(s)];
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const fx=(v,d=1)=>(Number.isFinite(+v)?+v:0).toFixed(d);
const esc=s=>String(s).replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
function mix(a,b,f){const p=h=>[1,3,5].map(i=>parseInt(h.slice(i,i+2),16));const A=p(a),B=p(b);f=clamp(f,0,1);return `rgb(${A.map((v,i)=>Math.round(v+(B[i]-v)*f)).join(',')})`}
const hhmm=t=>{const m=Math.floor(t/60)%1440;return String(Math.floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')};
const mmss=t=>{t=Math.max(0,Math.floor(t));return 'T+'+String(Math.floor(t/60)).padStart(2,'0')+':'+String(t%60).padStart(2,'0')};

/* ---------- SVG drawing kit ---------- */
const kit={
  defs:(extra='')=>`<defs>
    <linearGradient id="gSteel" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f1f4f6"/><stop offset=".55" stop-color="#c4cdd5"/><stop offset="1" stop-color="#8f9ba7"/></linearGradient>
    <linearGradient id="gSteelH" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#9aa6b1"/><stop offset=".45" stop-color="#eef2f5"/><stop offset="1" stop-color="#8a96a2"/></linearGradient>
    <linearGradient id="gMotor" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#5d7f9e"/><stop offset="1" stop-color="#2f4a63"/></linearGradient>
    <linearGradient id="gEng" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7f8f9c"/><stop offset=".5" stop-color="#5d6c78"/><stop offset="1" stop-color="#3b4650"/></linearGradient>
    <pattern id="gGrate" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#56626c"/><path d="M0 4h8" stroke="#8b97a2" stroke-width="2"/></pattern>
    ${extra}</defs>`,
  /** bulkhead wall with ribs, a grating and a tank-top floor */
  room:(w,h,floor)=>`<rect class="sc-wall" x="0" y="0" width="${w}" height="${floor}"/>${[...Array(Math.ceil(w/108))].map((_,i)=>`<rect class="sc-rib" x="${70+i*108}" y="0" width="6" height="${floor}"/>`).join('')}
    <rect x="0" y="${floor+26}" width="${w}" height="${h-floor-26}" fill="#33404a"/>
    <rect x="0" y="${floor}" width="${w}" height="26" fill="url(#gGrate)" opacity=".6"/><line x1="0" y1="${floor}" x2="${w}" y2="${floor}" stroke="#3b4650" stroke-width="3"/>`,
  tag:(x,y,t,anchor)=>`<text class="sc-tag tl" x="${x}" y="${y}"${anchor?` style="text-anchor:${anchor}"`:''}>${t}</text>`,
  disp:(id,x,y,w,txt)=>`<rect class="sc-disp" x="${x}" y="${y}" width="${w}" height="17" rx="3"/><text class="sc-dtxt" id="${id}" x="${x+w/2}" y="${y+9}">${txt}</text>`,
  /** wrap markup as a clickable device revealed at a step */
  dev:(id,step,label,inner)=>`<g class="dev" data-dev="${id}" data-step="${step}" tabindex="0" role="button" aria-label="${esc(label)}">${inner}</g>`,
  /** centrifugal-style pump with motor ('top' or 'right'); impeller id imp-ID, LED id led-ID */
  pump(id,x,y,label,mode='right',opt={}){
    const motor= mode==='top'
      ? `<rect x="${x-11}" y="${y-46}" width="22" height="30" rx="4" fill="url(#gMotor)" stroke="#2b343c"/>${[0,1,2,3].map(i=>`<line x1="${x-9}" y1="${y-42+i*6}" x2="${x+9}" y2="${y-42+i*6}" stroke="#7b8894"/>`).join('')}`
      : `<rect x="${x+14}" y="${y-11}" width="30" height="22" rx="4" fill="url(#gMotor)" stroke="#2b343c"/>${[0,1,2,3].map(i=>`<line x1="${x+18+i*6}" y1="${y-9}" x2="${x+18+i*6}" y2="${y+9}" stroke="#7b8894"/>`).join('')}`;
    const lx= mode==='top'? x+14 : x+29, ly= mode==='top'? y-50 : y-16;
    return `${motor}<circle cx="${x}" cy="${y}" r="15" fill="url(#gSteel)" stroke="#56626c" stroke-width="1.5"/>
      <g id="imp-${id}">${[0,1,2,3,4].map(i=>`<path d="M${x},${y} q5,-4 10,-1" stroke="#2b343c" stroke-width="2" fill="none" transform="rotate(${i*72} ${x} ${y})"/>`).join('')}</g>
      <circle id="led-${id}" cx="${lx}" cy="${ly}" r="3.2" fill="#5a6470"/>${label?kit.tag(x,y+(opt.labelDy||30),label):''}`;
  },
  /** gate valve (bow-tie); colour it by id */
  gate:(id,x,y,vert)=>vert
    ? `<path id="${id}" d="M${x-9},${y-14} L${x},${y} L${x+9},${y-14} Z M${x-9},${y+14} L${x},${y} L${x+9},${y+14} Z" fill="#8a9aa6" stroke="#3b4650" stroke-width="1.2"/>`
    : `<path id="${id}" d="M${x-14},${y-9} L${x},${y} L${x-14},${y+9} Z M${x+14},${y-9} L${x},${y} L${x+14},${y+9} Z" fill="#8a9aa6" stroke="#3b4650" stroke-width="1.2"/>`,
  /** 3-way valve: inlet from left, ports right (A) and down (B); ids ID-a and ID-b */
  valve3:(id,x,y)=>`<path d="M${x-14},${y-9} L${x},${y} L${x-14},${y+9} Z" fill="#e3b341" stroke="#7a5d12" stroke-width="1.2"/>
    <path id="${id}-a" d="M${x+14},${y-9} L${x},${y} L${x+14},${y+9} Z" fill="#8a9aa6" stroke="#3b4650" stroke-width="1.2"/>
    <path id="${id}-b" d="M${x-9},${y+14} L${x},${y} L${x+9},${y+14} Z" fill="#8a9aa6" stroke="#3b4650" stroke-width="1.2"/>
    <line x1="${x}" y1="${y}" x2="${x}" y2="${y-20}" stroke="#56626c" stroke-width="2.4"/><path d="M${x-13},${y-20} h26 a13,9 0 0 0 -26,0 Z" fill="url(#gMotor)" stroke="#2b343c"/>`,
  /** instrument bubble */
  inst:(x,y)=>`<circle cx="${x}" cy="${y}" r="7" fill="#f3f5f7" stroke="#56626c" stroke-width="1.4"/><line x1="${x-7}" y1="${y}" x2="${x+7}" y2="${y}" stroke="#56626c"/>`,
  /** vertical tank with a level fill (id ID-fill) and a clip */
  tank(id,x,y,w,h,fill='#7d7a4e',opt={}){
    return `<clipPath id="c-${id}"><rect x="${x+6}" y="${y+6}" width="${w-12}" height="${h-12}" rx="3"/></clipPath>
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${opt.rx||6}" fill="url(#gSteelH)" stroke="#56626c" stroke-width="1.5"/>
      <rect x="${x+6}" y="${y+6}" width="${w-12}" height="${h-12}" rx="3" fill="${opt.empty||'#cfdde4'}"/>
      <g clip-path="url(#c-${id})"><rect id="${id}-fill" x="${x+6}" y="${y+h-6}" width="${w-12}" height="0" fill="${fill}"/></g>
      ${[1,2,3].map(i=>`<line x1="${x+w-6}" y1="${y+h*i/4}" x2="${x+w}" y2="${y+h*i/4}" stroke="#56626c"/>`).join('')}`;
  },
  /** set a tank's level, 0..1 */
  level(el,x,y,w,h,f){ const hh=(h-12)*clamp(f,0,1); el.setAttribute('y',y+h-6-hh); el.setAttribute('height',hh); },
  /** controller cabinet with 4 LEDs (ids ID-l0..3) */
  cabinet:(id,x,y,name,sub)=>`<rect x="${x}" y="${y}" width="78" height="104" rx="4" fill="url(#gSteel)" stroke="#6b7782"/><rect x="${x+6}" y="${y+8}" width="66" height="44" rx="3" fill="#1b252f"/>
    ${[0,1,2,3].map(i=>`<rect x="${x+10+i*15}" y="${y+12}" width="11" height="36" rx="2" fill="#38444f"/><circle id="${id}-l${i}" cx="${x+15.5+i*15}" cy="${y+18}" r="2.2" fill="#3ddc84"/>`).join('')}
    <text class="sc-onbody" x="${x+39}" y="${y+76}">${name}</text><text class="sc-onbody" x="${x+39}" y="${y+90}" style="font-size:8px;font-weight:400">${sub||''}</text>`,
  /** drain / sump to the floor */
  sump:(id,x,y,w,label)=>`<rect x="${x}" y="${y}" width="${w}" height="40" fill="#22303a" stroke="#56626c" stroke-width="2"/><rect id="${id}-fill" x="${x+2}" y="${y+38}" width="${w-4}" height="0" fill="#8a3b3b"/><text class="sc-light tl" x="${x+w/2}" y="${y+14}" style="fill:#c9d4dc">${label}</text>`,
};

/* ---------- progress record (localStorage) ---------- */
const KEY='sfs-progress-v1';
const Progress={
  all(){ try{ return JSON.parse(localStorage.getItem(KEY))||{}; }catch(e){ return {}; } },
  get(id){ return Object.assign({unlocked:1,done:[],at:1},this.all()[id]||{}); },
  set(id,rec){ const a=this.all(); a[id]=Object.assign(rec,{updated:new Date().toISOString()}); try{ localStorage.setItem(KEY,JSON.stringify(a)); }catch(e){} },
  clear(id){ const a=this.all(); delete a[id]; try{ localStorage.setItem(KEY,JSON.stringify(a)); }catch(e){} },
};

/* ---------- synthesized sound ---------- */
function Sound(){
  const snd={on:false};
  snd.init=()=>{
    const a=snd.ctx=new (window.AudioContext||window.webkitAudioContext)(); const m=snd.master=a.createGain(); m.gain.value=.0001; m.connect(a.destination);
    const n=a.createBuffer(1,a.sampleRate*2,a.sampleRate),d=n.getChannelData(0); let l=0; for(let i=0;i<d.length;i++){ l=(l+.02*(Math.random()*2-1))/1.02; d[i]=l*3.5; }
    const src=a.createBufferSource(); src.buffer=n; src.loop=true; const lp=a.createBiquadFilter(); lp.type='lowpass'; lp.frequency.value=180; const rg=a.createGain(); rg.gain.value=.5; src.connect(lp).connect(rg).connect(m); src.start();
    const o=a.createOscillator(); o.type='sawtooth'; o.frequency.value=98; const pl=a.createBiquadFilter(); pl.type='lowpass'; pl.frequency.value=500; snd.pg=a.createGain(); snd.pg.gain.value=0; o.connect(pl).connect(snd.pg).connect(m); o.start(); snd.osc=o;
    const al=snd.al=a.createOscillator(); al.type='square'; al.frequency.value=880; snd.ag=a.createGain(); snd.ag.gain.value=0; const alp=a.createBiquadFilter(); alp.type='lowpass'; alp.frequency.value=2200; al.connect(alp).connect(snd.ag).connect(m); al.start();
  };
  /** hum 0..1 (machinery load), alarm bool */
  snd.tick=(running,hum,alarm)=>{
    if(!snd.ctx) return; const a=snd.ctx,t=a.currentTime;
    snd.master.gain.setTargetAtTime(snd.on&&running?.35:.0001,t,.15);
    snd.pg.gain.setTargetAtTime(.06*clamp(hum,0,1),t,.2); snd.osc.frequency.setTargetAtTime(90+40*clamp(hum,0,1),t,.3);
    const ph=(t*2.2)%1; snd.al.frequency.setValueAtTime(ph<.5?880:660,t); snd.ag.gain.setTargetAtTime(alarm&&ph%.5<.38?.07:0,t,.01);
  };
  snd.toggle=()=>{ snd.on=!snd.on; if(snd.on&&!snd.ctx) snd.init(); snd.ctx?.resume(); return snd.on; };
  document.addEventListener('visibilitychange',()=>{ if(!snd.ctx) return; document.hidden?snd.ctx.suspend():snd.on&&snd.ctx.resume(); });
  return snd;
}

/* ---------- mount a system ---------- */
function mount(cfg){
  const N=cfg.steps.length;
  // a system whose steps change bumps cfg.version; saved progress from an older version is cleared
  if(cfg.version&&(Progress.all()[cfg.id]||{v:cfg.version}).v!==cfg.version) Progress.clear(cfg.id);
  const _set=Progress.set.bind(Progress); if(cfg.version) Progress.set=(id,rec)=>_set(id,Object.assign(rec,id===cfg.id?{v:cfg.version}:{}));
  const prog=Progress.get(cfg.id);
  const E={cfg, step:clamp(prog.at||1,1,N), speed:1, anim:0, log:[], sel:null, scenario:null, R:{}, P:{}, S:null};
  const clockFmt=cfg.clock==='ship'?hhmm:mmss;

  document.title=`${cfg.title} · Systems from scratch`;
  document.body.innerHTML=`
  <header class="topnav"><a class="home" href="../">← Systems</a>
    <div class="brand">${esc(cfg.title)} <small>${esc(cfg.subtitle||'')}</small></div><span class="spacer"></span>
    <details class="about"><summary>About</summary><div class="pop">${cfg.about||''}</div></details></header>
  <main>
    <nav class="card rail" aria-label="Steps"><span class="lbl">Step</span><ol id="rail"></ol><span class="rtitle" id="rtitle"></span><button class="skip" id="skip">Unlock all steps</button></nav>
    <section class="card toolbar" aria-label="Simulation controls">
      <span class="lbl">Speed</span><div class="seg" id="speed"><button data-s="0">Pause</button><button data-s="1" aria-pressed="true">1×</button><button data-s="2">2×</button><button data-s="4">4×</button></div>
      <label class="chk"><input type="checkbox" id="tags" checked> Show tag labels</label>
      <button class="btn" id="sound" aria-pressed="false">Effects off</button>
      <button class="btn" id="reset">Reset</button>
      <div class="clock"><span class="lbl">${cfg.clockLabel||'Sim time'}</span><b id="clock">--</b></div></section>
    <section class="stage">
      <div class="card pad stepcard" id="stepcard"></div>
      <section class="card scene-panel" aria-label="Process mimic">
        <div class="scroll"><svg class="scene" id="scene" viewBox="0 0 ${cfg.viewBox[0]} ${cfg.viewBox[1]}" role="img" aria-label="${esc(cfg.sceneLabel||cfg.title)}"></svg></div>
        <p class="swipe">Swipe sideways to see the whole plant.</p>
        <div class="legend" id="legend" aria-label="Pipe colours"></div>
        <div class="status" id="status"></div>
        <div class="trends" id="trends" aria-label="Trends over the last minutes"></div></section></section>
    <section class="ops">
      <div class="card pad"><h3>Operator station</h3><p class="note" id="ctlnote" style="margin-bottom:10px"></p><div id="controls"></div><div id="scenbox"></div></div>
      <div class="card pad"><h3>Readouts</h3><div class="tiles" id="tiles"></div><details class="more" id="more"><summary>More readouts</summary><div class="tiles" id="tilesMore"></div></details></div>
      <div class="card pad insp" id="insp"><h3>Inspector</h3><p class="note">Tap or click any device in the drawing.</p></div></section>
    <section class="ops2">
      <div class="card pad"><h3>${cfg.logTitle||'Alarm and event log'}</h3><ul class="log" id="log"></ul></div>
      <div class="card pad" id="extra"><h3>${cfg.extraTitle||'Notes'}</h3><div id="extrabody"></div></div></section>
  </main>`;
  const svg=$('#scene');
  E.svg=svg;

  /* build drawing */
  svg.innerHTML=kit.defs(cfg.defs||'')+cfg.scene(kit,E)+'<g id="pipes"></g>';
  const pipesG=$('#pipes');
  // pipes go under devices: put the pipe group just after the background (first .dev)
  const firstDev=svg.querySelector('[data-layer="pipes"]'); if(firstDev) firstDev.replaceWith(pipesG);
  pipesG.innerHTML=cfg.pipes.map(p=>`<g data-step="${p.step||1}"${p.until?` data-until="${p.until}"`:''}><path class="sc-pipe ${p.thin?'thin':''}" id="p-${p.id}" d="${p.d}"/><path class="sc-flow ${p.thin?'thin':''}" id="f-${p.id}" d="${p.d}"/></g>`).join('');
  cfg.pipes.forEach(p=>E.P[p.id]={pipe:$('#p-'+p.id),flow:$('#f-'+p.id),off:0,cfg:p});
  $$('[id]',svg).forEach(el=>E.R[el.id]=el);

  /* controls */
  $('#controls').innerHTML=cfg.controls||'';
  if(cfg.scenarios){
    $('#scenbox').innerHTML=`<div data-step="${cfg.scenarioStep||N}"><h3 style="margin-top:14px">Scenarios</h3><div class="scen" id="scen">${cfg.scenarios.map(s=>`<button data-k="${s.k}" aria-pressed="false"><b>${s.title}</b><span>${s.sub}</span></button>`).join('')}</div><div class="lesson" id="lesson">Pick a scenario.</div></div>`;
    $$('#scen button').forEach(b=>b.onclick=()=>runScenario(b.dataset.k));
  }

  /* logging */
  E.addLog=(msg,cls='')=>{ E.log.unshift({t:E.S?E.S.t:0,msg,cls}); if(E.log.length>120) E.log.pop(); renderLog(); };
  function renderLog(){ $('#log').innerHTML=E.log.map(l=>`<li class="${l.cls}"><time>${clockFmt(l.t)}</time><span>${l.msg}</span></li>`).join(''); }

  /* steps */
  function applyStep(){
    $$('[data-step]',svg).forEach(el=>{ const s=+el.dataset.step, u=+(el.dataset.until||99); el.classList.toggle('hid',E.step<s||E.step>u); });
    $$('[data-step]',$('main')).forEach(el=>{ if(svg.contains(el)) return; const s=+el.dataset.step,u=+(el.dataset.until||99); el.classList.toggle('hidctl',E.step<s||E.step>u); });
    $$('[data-step]',svg).forEach(el=>el.classList.toggle('fresh',+el.dataset.step===E.step&&E.step>1));
    renderRail(); renderStepCard(); renderLegend(); requestAnimationFrame(focusNew);
  }
  function renderLegend(){ const L=(cfg.legend||[]).filter(x=>E.step>=(x.step||1));
    $('#legend').innerHTML=L.map(x=>`<span><i class="${x.dash?'dash':''}${x.thin?' thin':''}" style="--c:${x.c}"></i>${x.t}</span>`).join(''); $('#legend').style.display=L.length?'':'none'; }
  /* on a narrow screen, scroll the drawing to the parts this step adds */
  function focusNew(){
    const sc=$('.scroll'); if(sc.scrollWidth<=sc.clientWidth+4) return;
    const els=$$(`[data-step="${E.step}"]`,svg).filter(e=>!e.classList.contains('hid')&&e.getBBox);
    let x0=Infinity,x1=-Infinity; els.forEach(e=>{ try{ const b=e.getBBox(); if(b.width){ x0=Math.min(x0,b.x); x1=Math.max(x1,b.x+b.width); } }catch(_){} });
    if(!isFinite(x0)) return; const k=svg.clientWidth/cfg.viewBox[0];
    sc.scrollTo({left:Math.max(0,(x0+x1)/2*k-sc.clientWidth/2),behavior:'smooth'});
  }
  function renderRail(){
    const p=Progress.get(cfg.id);
    $('#rail').innerHTML=cfg.steps.map((s,i)=>{ const n=i+1, locked=n>p.unlocked;
      return `<li><button data-i="${n}" class="${p.done.includes(n)?'done':''}${locked?' locked':''}" ${locked?'aria-disabled="true"':''} ${n===E.step?'aria-current="step"':''} title="${esc(`Step ${n}: ${s.title}${locked?' (locked)':''}`)}" aria-label="${esc(`Step ${n}: ${s.title}${locked?', locked':p.done.includes(n)?', checked':''}`)}">${p.done.includes(n)&&n!==E.step?'✓':n}</button></li>`; }).join('');
    $$('#rail button').forEach(b=>b.onclick=()=>{ const n=+b.dataset.i; if(n>p.unlocked){ railMsg(`Step ${n}, \u201c${cfg.steps[n-1].title}\u201d, unlocks when you answer step ${p.unlocked}\u2019s check question.`); return; } goto(n); });
    const nx=cfg.steps[E.step];
    $('#rtitle').innerHTML=`${esc(cfg.steps[E.step-1].title)}${nx?`<span class="rnext">Next: ${esc(nx.title)}${E.step+1>p.unlocked?' · locked':''}</span>`:''}`;
    $('#skip').style.display=p.unlocked>=N?'none':'';
  }
  function railMsg(m){ let el=$('#railmsg'); if(!el){ el=document.createElement('p'); el.id='railmsg'; el.className='railmsg'; el.setAttribute('role','status'); $('.rail').appendChild(el); } el.textContent=m; clearTimeout(el._t); el._t=setTimeout(()=>el.remove(),5000); }
  // controls named by the step move into the step card, next to "Try"; the rest stay in the operator station
  let ctlRows=null;
  function restoreRows(){ ctlRows=ctlRows||[...$('#controls').children]; ctlRows.forEach(r=>$('#controls').appendChild(r)); }
  function stepRows(){ const ids=cfg.steps[E.step-1].controls||[]; return ids.map(id=>document.getElementById(id)?.closest('.row')).filter(Boolean); }
  function renderStepCard(){
    restoreRows();
    const s=cfg.steps[E.step-1], p=Progress.get(cfg.id), done=p.done.includes(E.step);
    const c=s.check, tried=!s.tryDone||done||(p.tried||[]).includes(E.step);
    $('#stepcard').innerHTML=`<h3>Step ${E.step} of ${N} · ${s.title}</h3>
      <p class="idea">${s.idea}</p><div class="try${tried&&s.tryDone?' done':''}" id="trybox"><p><b>Try:</b> ${s.try}</p><div class="stepctl" id="stepctl"></div><p class="tbadge">✓ Done. You saw it happen.</p></div>
      ${c?`<div class="check${tried?'':' gated'}" id="checkbox"><p>${c.q}</p><p class="gate">Do the <b>Try</b> above first; the question opens when the plant shows it. <button class="skip" id="trySkip">Skip and answer now</button></p>${c.options.map((o,i)=>`<label><input type="radio" name="chk" value="${i}" ${done&&i===c.answer?'checked':''} ${tried?'':'disabled'}> <span>${o}</span></label>`).join('')}<div id="fb"></div></div>`:''}
      ${done&&E.step<N?`<button class="btn go next" id="next">Next step →</button>`:''}`;
    if(done&&c) $('#fb').innerHTML=`<div class="fb ok">${c.why}</div>`;
    $$('#stepcard input[name=chk]').forEach(r=>r.onchange=()=>answer(+r.value));
    $('#trySkip')&&($('#trySkip').onclick=()=>markTried(true));
    $('#next')&&($('#next').onclick=()=>goto(E.step+1));
    const rows=stepRows(); rows.forEach(r=>$('#stepctl').appendChild(r)); $('#stepctl').style.display=rows.length?'':'none';
    const left=ctlRows.filter(r=>r.parentNode===$('#controls')&&!r.classList.contains('hidctl')).length;
    $('#ctlnote').textContent= rows.length ? (left?'This step\u2019s controls are in the step card. The rest are here.':'This step\u2019s controls are in the step card.') : '';
  }
  /* "Try" detection: the step's tryDone(S,E) turning true opens the check question (updated in place, so a slider being dragged keeps focus) */
  function markTried(skipped){
    const p=Progress.get(cfg.id); p.tried=p.tried||[]; if(!p.tried.includes(E.step)){ p.tried.push(E.step); Progress.set(cfg.id,p); }
    if(!skipped){ $('#trybox')?.classList.add('done'); E.addLog(`Step ${E.step}: try done.`,'ok'); }
    $('#checkbox')?.classList.remove('gated'); $$('#stepcard input[name=chk]').forEach(r=>r.disabled=false);
  }
  function checkTry(){
    const s=cfg.steps[E.step-1]; if(!s.tryDone||$('#trybox')?.classList.contains('done')) return;
    const p=Progress.get(cfg.id); if(p.done.includes(E.step)) return;
    if(s.tryDone(E.S,E)) markTried(false);
  }
  function answer(i){
    const c=cfg.steps[E.step-1].check;
    if(i!==c.answer){ $('#fb').innerHTML=`<div class="fb bad">${c.hints?.[i]||'Not quite. Watch the readouts while you try it, then pick again.'}</div>`; return; }
    const p=Progress.get(cfg.id); if(!p.done.includes(E.step)) p.done.push(E.step);
    p.unlocked=Math.max(p.unlocked,Math.min(N,E.step+1)); p.at=E.step; Progress.set(cfg.id,p);
    E.addLog(`Step ${E.step} check passed.`,'ok'); renderRail(); renderStepCard();
  }
  function goto(n){
    const p=Progress.get(cfg.id); n=clamp(n,1,N); if(n>p.unlocked) return;
    E.step=n; p.at=n; Progress.set(cfg.id,p);
    resetPlant(`Step ${n}: ${cfg.steps[n-1].title}.`); applyStep();
  }
  $('#skip').onclick=()=>{ const p=Progress.get(cfg.id); p.unlocked=N; Progress.set(cfg.id,p); renderRail(); };

  /* plant reset and scenarios */
  function resetPlant(msg){
    E.log.length=0; E.S=cfg.reset(E); E.scenario=null; E.hist=[]; E.marks=[];
    $$('#scen button').forEach(b=>b.setAttribute('aria-pressed','false'));
    $('#lesson')&&($('#lesson').textContent='Pick a scenario. Each one starts from a fresh plant.');
    cfg.steps[E.step-1].setup?.(E.S,E);
    E.addLog(msg||'Plant reset.'); cfg.sync?.(E); tick(true);
  }
  function runScenario(k){
    const sc=cfg.scenarios.find(s=>s.k===k); resetPlant(`Scenario: ${sc.title}.`); E.scenario=k;
    $$('#scen button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.k===k)));
    $('#lesson').innerHTML=sc.lesson; sc.start(E.S,E); cfg.sync?.(E);
  }
  E.resetPlant=resetPlant;

  /* inspector */
  function inspect(id){ E.sel=id; $$('.dev',svg).forEach(g=>g.classList.toggle('sel',g.dataset.dev===id)); renderInsp(); }
  function renderInsp(){ if(!E.sel) return; const D=cfg.devices[E.sel]; if(!D) return;
    const parts=(D.parts||[]).map(p=>`<a href="../parts.html#${p}">${(window.SFS_PARTS?.[p]?.name)||p}</a>`).join(' · ');
    const h=`<h3>Inspector</h3><div class="tagname">${D.tag}</div><p style="font-weight:600">${D.name}</p><dl>${(D.rows?D.rows(E.S,E):[]).map(([k,v])=>`<dt>${k}</dt><dd>${v}</dd>`).join('')}</dl><p>${D.d}</p>${parts?`<p class="parts">Part: ${parts}</p>`:''}`;
    const el=$('#insp'); if(el._h!==h){ el.innerHTML=h; el._h=h; } }
  svg.addEventListener('click',e=>{ const g=e.target.closest('.dev'); if(g) inspect(g.dataset.dev); });
  svg.addEventListener('keydown',e=>{ if((e.key==='Enter'||e.key===' ')&&e.target.classList?.contains('dev')){ e.preventDefault(); inspect(e.target.dataset.dev); } });

  /* toolbar */
  $$('#speed button').forEach(b=>b.onclick=()=>{ E.speed=+b.dataset.s; $$('#speed button').forEach(x=>x.setAttribute('aria-pressed',String(x===b))); });
  $('#tags').onchange=e=>svg.classList.toggle('nolabels',!e.target.checked);
  const snd=Sound();
  $('#sound').onclick=()=>{ const on=snd.toggle(); $('#sound').textContent=on?'Effects on':'Effects off'; $('#sound').setAttribute('aria-pressed',String(on)); };
  $('#reset').onclick=()=>resetPlant();

  /* render */
  function renderPipes(rdt){
    for(const id in E.P){ const P=E.P[id]; const fl=P.cfg.flow(E.S,E); P.pipe.style.stroke=P.cfg.color(E.S,E);
      const st=P.cfg.state?P.cfg.state(E.S,E)||'':''; if(P._st!==st){ P.pipe.classList.remove('slow','fail'); st&&P.pipe.classList.add(st); P._st=st; }
      P.flow.style.opacity=fl>0?.85:0; if(fl>0){ P.off-=rdt*E.speed*38*Math.max(.3,Math.min(3,fl)); P.flow.style.strokeDashoffset=P.off; } }
  }
  function renderStatus(){ const [m,c]=cfg.status(E.S,E); const el=$('#status'); if(el.textContent!==m) el.textContent=m; el.className='status '+(c||''); }
  function renderTiles(){
    const key=cfg.steps[E.step-1].key||[], all=cfg.tiles(E.S,E), t=([k,v,c],x)=>`<div class="ro ${c||''} ${x||''}"><small>${k}</small><b>${v}</b></div>`;
    const main=key.length? key.map(k=>all.find(r=>r[0]===k)).filter(Boolean) : all, rest=key.length? all.filter(r=>!key.includes(r[0])) : [];
    const h1=main.map(r=>t(r,key.length?'key':'')).join(''), h2=rest.map(r=>t(r)).join('');
    const a=$('#tiles'),b=$('#tilesMore'); if(a._h!==h1){ a.innerHTML=h1; a._h=h1; } if(b._h!==h2){ b.innerHTML=h2; b._h=h2; }
    $('#more').style.display=rest.length?'':'none'; $('#more summary').textContent=`More readouts (${rest.length})`;
  }
  /* trend strip: one sample per sim second, last 3 minutes, with event marks */
  const WIN=180;
  E.hist=[]; E.marks=[];
  E.mark=(text,cls='')=>E.marks.push({t:E.S.t,text,cls});
  E.note=(text,cls='')=>{ E.addLog(text,cls); E.mark(text,cls); };   // log it and mark it on the trends
  function sample(){ const tr=cfg.trends; if(!tr) return; E.hist.push({t:E.S.t,v:tr.map(x=>x.get(E.S,E))}); while(E.hist.length&&E.hist[0].t<E.S.t-WIN) E.hist.shift(); E.marks=E.marks.filter(m=>m.t>=E.S.t-WIN); }
  function renderTrends(){
    const tr=cfg.trends, el=$('#trends'); if(!tr){ el.style.display='none'; return; }
    const W=300,H=44, t1=E.S.t, t0=t1-WIN, X=t=>((t-t0)/WIN*W).toFixed(1);
    const vis=tr.map((x,i)=>[x,i]).filter(([x])=>E.step>=(x.step||1));
    const h=vis.map(([x,i])=>{
      const vals=E.hist.map(s=>s.v[i]), cur=vals.length?vals[vals.length-1]:x.get(E.S,E);
      const mx=Math.max(x.max||1,...vals), Y=v=>(H-2-(H-6)*Math.min(1,v/mx)).toFixed(1);
      const pts=E.hist.map((s,j)=>`${X(s.t)},${Y(vals[j])}`).join(' ');
      const lim=x.limit!=null?`<line x1="0" x2="${W}" y1="${Y(x.limit)}" y2="${Y(x.limit)}" class="tlim"/>`:'';
      const st=x.state?x.state(cur):'';
      return `<div class="trend ${st}"><div class="th"><span>${x.label}</span><b>${x.fmt?x.fmt(cur):fx(cur,0)}</b></div>
        <svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true">${lim}${E.marks.map(m=>`<line x1="${X(m.t)}" x2="${X(m.t)}" y1="0" y2="${H}" class="tmark ${m.cls}"/>`).join('')}<polyline points="${pts}" class="tline"/></svg></div>`;
    }).join('');
    const marks=E.marks.length?`<p class="tnotes">${E.marks.map(m=>`<span class="${m.cls}">${clockFmt(m.t)} ${m.text}</span>`).join('')}</p>`:'';
    el.innerHTML=`<div class="tgrid">${h}</div>${marks}<p class="tcap">Last ${WIN/60} minutes. Dashed lines mark events; the faint line is the limit.</p>`;
  }
  function renderExtra(){ if(!cfg.extra) { $('#extra').style.display='none'; return; } const h=cfg.extra(E.S,E); const el=$('#extrabody'); if(el._h!==h){ el.innerHTML=h; el._h=h; } }
  function tick(force){ checkTry(); renderStatus(); renderTiles(); renderTrends(); renderInsp(); renderExtra(); $('#clock').textContent=clockFmt(E.S.t); }
  E.tick=tick;

  const simRate=cfg.simRate||1, dtMax=cfg.dtMax||.1;
  function advance(simSeconds){ let sim=simSeconds; while(sim>0){ const h=Math.min(dtMax,sim); cfg.step(E.S,h,E); sim-=h; if(!E.hist.length||E.S.t-E.hist[E.hist.length-1].t>=1) sample(); } }
  let last=performance.now(), acc=0;
  function frame(now){
    const rdt=Math.min(.1,(now-last)/1000); last=now;
    if(E.speed>0) advance(rdt*E.speed*simRate);
    E.anim+=rdt*E.speed; renderPipes(rdt); cfg.render(E.S,E,rdt);
    snd.tick(E.speed>0,cfg.hum?cfg.hum(E.S,E):0,cfg.alarm?cfg.alarm(E.S,E):false);
    acc+=rdt; if(acc>.25){ acc=0; tick(); }
    requestAnimationFrame(frame);
  }

  resetPlant(`Step ${E.step}: ${cfg.steps[E.step-1].title}.`); applyStep(); cfg.bind?.(E);
  requestAnimationFrame(frame);

  // Console hook: SFS.sim.S is the model state, run(seconds) advances it without animating, goto(n) jumps steps.
  window.SFS.sim={E, get S(){return E.S}, run(sec){ advance(sec); E.anim+=.5; renderPipes(.016); cfg.render(E.S,E,0); tick(); return E.S; },
    goto(n){ const p=Progress.get(cfg.id); p.unlocked=Math.max(p.unlocked,n); Progress.set(cfg.id,p); goto(n); }, scenario:runScenario, answer, applyStep};
  return E;
}

window.SFS={kit, mount, Progress, mix, fx, clamp, esc, hhmm, mmss};
})();
