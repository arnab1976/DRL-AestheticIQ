/* AestheticIQ — 10-step self-healing audit engine
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   10-STEP ENGINE
   ============================================================ */
function brandWorkVals(b){
  return b.work.map(w=>({p:P[w.pi], v:w.v}));
}
function brandDwell(b){ return dwellOf(brandWorkVals(b)); }
function brandPassCount(b){ return brandWorkVals(b).filter(o=>passes(o.p,o.v)).length; }

function ensureEngineFromScope(forceStart){
  // Tab visit: keep an in-progress audit. Explicit start: rebuild from Load Slides scope.
  if(eng && forceStart===false) return;
  startEngine();
}

function showEngineNeedScope(){
  go('engine');
  eng=null;
  document.getElementById('engBrand').textContent='';
  document.getElementById('engScopeChip').innerHTML='No scope yet — open <b>Load Slides</b> and pick a slide or a brand set.';
  document.getElementById('engScopeDesc').textContent='This page follows the Load Slides choice. Select one slide, or a 5 / 10 / 20 / 30 / 40 brand sample, then return here.';
  document.getElementById('engBrandChips').style.display='none';
  document.getElementById('stepRail').innerHTML='';
  document.getElementById('engProgress').textContent='Step 0 of 10';
  document.getElementById('engDwell').textContent='–';
  document.getElementById('engSlide').innerHTML='';
  document.getElementById('engSlideMsg').textContent='';
  const stack=document.getElementById('dwellStack'); if(stack) stack.innerHTML='';
  const cum=document.getElementById('dwellCum'); if(cum) cum.innerHTML='';
  document.getElementById('stepStage').innerHTML=`<div style="text-align:center;color:var(--grey);padding:60px 10px"><div style="font-size:40px">◀</div><p>Go to <b>Load Slides</b>, choose <b>Selected slide</b> or a brand sample, then press the audit button.</p><button class="btn" onclick="go('load')">Open Load Slides</button></div>`;
}

function updateEngScopeChrome(){
  const chip=document.getElementById('engScopeChip');
  const desc=document.getElementById('engScopeDesc');
  if(!eng){ if(chip) chip.textContent='Scope not set — go to Load Slides first.'; return; }
  if(eng.mode==='batch'){
    if(chip) chip.innerHTML=`<span class="tag">${eng.n} brands</span> Every engine step (1→10) runs on all ${eng.n} slides from Load Slides.`;
    if(desc) desc.textContent='Same sample set as Load Slides. Each step shows one card per brand, applies the recommended action where needed, then compares input vs output slides and dwell-time.';
  }else{
    if(chip) chip.innerHTML=`<span class="tag">Single slide</span> Every engine step (1→10) runs only on <b>${eng.base.name}</b>.`;
    if(desc) desc.textContent='Same selected slide as Load Slides. Apply the recommended action when required, then compare input vs output and the dwell-time change.';
  }
}

function renderEngBrandChips(){
  const wrap=document.getElementById('engBrandChips');
  if(!wrap) return;
  if(!eng || eng.mode!=='batch'){ wrap.style.display='none'; wrap.innerHTML=''; return; }
  wrap.style.display='flex';
  wrap.innerHTML='';
  eng.brands.forEach(b=>{
    const btn=document.createElement('button');
    btn.type='button';
    btn.textContent=b.name;
    btn.className=b.id===eng.base.id?'on':'';
    btn.onclick=()=>{ eng.base=b; renderEngBrandChips(); renderEngSlide(); updateEngDwell(); };
    wrap.appendChild(btn);
  });
}

function startEngine(){
  if(typeof auditScope==='number'){
    if(queue.length!==auditScope) loadSimBatch(auditScope);
    if(!queue.length){ showEngineNeedScope(); return; }
    startBatchEngine();
    return;
  }
  const s=queue.find(x=>x.id===selId);
  if(!s){ showEngineNeedScope(); return; }
  const work=JSON.parse(JSON.stringify(s.vals.map(o=>({v:o.v,pi:P.indexOf(o.p)}))));
  eng={ mode:'one', base:s, work, origWork:JSON.parse(JSON.stringify(work)),
        results:[], step:0, beforeDwell:s.dwell, finished:false,
        dwellCheckpoints:[{label:'Original', y:s.dwell}] };
  go('engine');
  document.getElementById('engBrand').textContent='· '+s.name;
  updateEngScopeChrome();
  buildRail();
  renderEngBrandChips();
  renderEngSlide();
  updateEngDwell();
  document.getElementById('stepStage').innerHTML=`<div style="text-align:center;color:var(--grey);padding:60px 10px"><div style="font-size:40px">▶</div><p>Ready to audit the <b>selected slide</b> · <b>${s.name}</b>. Where action is required, apply the recommendation, compare input vs output, and check dwell-time improvement.</p><button class="btn lg" onclick="runStep(0)">Start audit</button></div>`;
}

function startBatchEngine(){
  const brands=queue.map(s=>{
    const work=JSON.parse(JSON.stringify(s.vals.map(o=>({v:o.v,pi:P.indexOf(o.p)}))));
    return {
      id:s.id, name:s.name, therapy:s.therapy||'', mol:s.mol||'', hue:s.hue, imgURL:s.imgURL, q:s.q,
      beforeDwell:s.dwell,
      beforePass:s.vals.filter(o=>passes(o.p,o.v)).length,
      work, origWork:JSON.parse(JSON.stringify(work)),
      dwellCheckpoints:[{label:'Original', y:s.dwell}]
    };
  });
  const focus=brands.find(b=>b.id===selId)||brands[0];
  const beforeAvg=+(brands.reduce((s,b)=>s+b.beforeDwell,0)/brands.length).toFixed(1);
  eng={ mode:'batch', n:brands.length, brands, base:focus, results:[], step:0, beforeDwell:beforeAvg, finished:false };
  go('engine');
  document.getElementById('engBrand').textContent='· all '+eng.n+' brands';
  updateEngScopeChrome();
  buildRail();
  renderEngBrandChips();
  renderEngSlide();
  updateEngDwell();
  document.getElementById('stepStage').innerHTML=`<div style="text-align:center;color:var(--grey);padding:60px 10px"><div style="font-size:40px">▶</div><p>Ready to audit the <b>${eng.n}-brand sample</b>. <b>Start audit</b> opens one card per brand. Apply the recommended action where required, compare input vs output slides, download the output, and review dwell-time improvement — same pattern for steps 1→10.</p><button class="btn lg" onclick="runStep(0)">Start audit</button></div>`;
}

function slideFromWork(meta, work, highlight){
  return {
    name:meta.name, therapy:meta.therapy||'', mol:meta.mol||'', hue:meta.hue||'#1f2a44',
    q: typeof meta.q==='number'?meta.q:0.6,
    vals:work.map(w=>({p:P[w.pi], v:w.v})),
    highlight: highlight||''
  };
}
const compareStore = {};
function dwellDeltaHtml(stepBefore, stepAfter, cumBefore, cumAfter){
  const stepD=+(stepAfter-stepBefore).toFixed(1);
  const stepPct=stepBefore>0?Math.round((stepAfter-stepBefore)/stepBefore*100):0;
  const cumD=+(cumAfter-cumBefore).toFixed(1);
  const cumPct=cumBefore>0?Math.round((cumAfter-cumBefore)/cumBefore*100):0;
  const s=v=>(v>=0?'+':'');
  return `<div class="dwelldelta">
    <div class="row"><span class="lbl">This step</span> Previous Y <b>${stepBefore}s</b> → After action <b>${stepAfter}s</b> <span class="up">${s(stepD)}${stepD}s · ${s(stepPct)}${stepPct}%</span></div>
    <div class="row"><span class="lbl">Cumulative</span> Audit start Y <b>${cumBefore}s</b> → Now <b>${cumAfter}s</b> <span class="up">${s(cumD)}${cumD}s earned · ${s(cumPct)}${cumPct}% impact</span></div>
  </div>`;
}
function changeNoteHtml(principleName, fromVal, toVal, unit){
  return `<div class="changenote"><b>What changed on this principle</b><br>
    Original slide: <b>${principleName} = ${fromVal}${unit}</b><br>
    After action: <b>${principleName} = ${toVal}${unit}</b> · the output slide is redrawn from the updated value.</div>`;
}
function slideCompareHtml(beforeSlide, afterSlide, title, change){
  const key='cmp_'+Math.random().toString(36).slice(2,9);
  compareStore[key]={beforeSlide, afterSlide, title:title||((beforeSlide.name||'Brand')+' · input vs output'), change:change||null};
  const fromLbl=change?`Original · ${change.fromLabel}`:'Original input slide';
  const toLbl=change?`After action · ${change.toLabel}`:'Output slide after action';
  return `${change?changeNoteHtml(change.principle, change.fromVal, change.toVal, change.unit):''}
  <div class="slidecmp" data-cmp="${key}">
    <div class="cmp" onclick="openSlideCompare('${key}')" title="Click to maximize">
      <div class="cap">${fromLbl} <em>Maximize</em></div>
      <div class="box">${slideHTML(beforeSlide)}</div>
    </div>
    <div class="cmp" onclick="openSlideCompare('${key}')" title="Click to maximize">
      <div class="cap">${toLbl} <em>Maximize</em></div>
      <div class="box">${slideHTML(afterSlide)}</div>
    </div>
    <div class="zoomhint">Click either slide to open a maximized side-by-side comparison. Look for the principle badge and layout differences between input and output.</div>
  </div>`;
}
function openSlideCompare(key){
  const pack=compareStore[key]; if(!pack) return;
  pack.markOn=!!pack.markOn;
  const modal=document.getElementById('slideCompareModal');
  const body=document.getElementById('slideCompareBody');
  const title=document.getElementById('slideCompareTitle');
  if(!modal||!body) return;
  if(title) title.textContent=pack.title;
  const ch=pack.change;
  const pi=(ch && typeof ch.principleIndex==='number') ? ch.principleIndex
    : (typeof eng?.step==='number' ? eng.step : null);
  const fromLbl=ch?`Original · ${ch.fromLabel}`:'Original input slide';
  const toLbl=ch?`After action · ${ch.toLabel}`:'Output slide after action';
  const pDef = (pi!==null && typeof P!=='undefined') ? P[pi] : null;
  const fromN = ch && typeof ch.fromVal==='number' ? ch.fromVal : null;
  const toN = ch && typeof ch.toVal==='number' ? ch.toVal : null;
  const isCut = pDef ? !!pDef.invert : (fromN!==null && toN!==null ? fromN>toN : false);
  const markBtn = pi!==null
    ? `<button type="button" class="btn ${pack.markOn?'heal':'ghost'} sm" id="markChangesBtn" onclick="toggleCompareMarks('${key}')">${pack.markOn?'◉ Changes marked — hide':'◎ Mark changes on output'}</button>`
    : '';
  const beforeOpts = pack.markOn && pi!==null ? {markPrinciple:pi, markSide:'before', markCut:isCut} : {};
  const afterOpts = pack.markOn && pi!==null ? {markPrinciple:pi, markSide:'after', markCut:false} : {};
  const hintOn = isCut
    ? 'Left: red ✕ marks what was cut on the input. Right: teal boxes show the cleaned output.'
    : 'Left: amber ▲ marks what was too low on the input. Right: teal boxes show where the action raised it.';
  body.innerHTML=`
  ${ch?changeNoteHtml(ch.principle, ch.fromVal, ch.toVal, ch.unit):''}
  <div class="compare-toolbar">
    ${markBtn}
    <span class="markhint">${pack.markOn?hintOn:'Click Mark changes to flag problems on the input slide and show fixes on the output — for every step.'}</span>
  </div>
  <div class="slidecmp">
    <div class="cmp before-marked"><div class="cap">${fromLbl}${pack.markOn?` <em class="${isCut?'cut':'boost'}">${isCut?'✕ problem · cut':'▲ problem · raise'}</em>`:''}</div><div class="box">${slideHTML(pack.beforeSlide, beforeOpts)}</div></div>
    <div class="cmp after-marked"><div class="cap">${toLbl}${pack.markOn?' <em>changes marked</em>':''}</div><div class="box">${slideHTML(pack.afterSlide, afterOpts)}</div></div>
  </div>
  <p class="desc" style="margin-top:10px">Left = original measured slide. Right = same slide after the recommended action (${ch?ch.fromLabel+' → '+ch.toLabel:'updated principle'}).</p>`;
  modal.hidden=false;
  document.body.classList.add('modal-open');
}
function toggleCompareMarks(key){
  const pack=compareStore[key]; if(!pack) return;
  pack.markOn=!pack.markOn;
  openSlideCompare(key);
}
function closeSlideCompare(){
  const modal=document.getElementById('slideCompareModal');
  if(modal) modal.hidden=true;
  const scaleOpen=document.getElementById('scaleMapModal') && !document.getElementById('scaleMapModal').hidden;
  if(!scaleOpen) document.body.classList.remove('modal-open');
}
document.getElementById('slideCompareModal')?.addEventListener('click', e=>{
  if(e.target.id==='slideCompareModal') closeSlideCompare();
});
document.addEventListener('keydown', e=>{
  if(e.key==='Escape') closeSlideCompare();
});
function downloadEngineOutput(brandIndex){
  let meta, work, label;
  if(eng.mode==='batch'){
    const b=eng.brands[brandIndex]; if(!b) return;
    meta=b; work=b.work; label=b.name;
  }else{
    meta=eng.base; work=eng.work; label=eng.base.name;
  }
  const attainAvg=work.reduce((s,w,i)=>s+attain(P[w.pi],w.v),0)/work.length;
  const out={
    name:label+' Output',
    mol:meta.mol||'',
    therapy:meta.therapy||'Brand',
    q:Math.max(0.75, Math.min(0.98, attainAvg)),
    hue:meta.hue||'#1f2a44'
  };
  const blob=buildPptx([toBrand(out)]);
  const fname=safeName({name:label+'_output', therapy:meta.therapy||'Brand'})+'.pptx';
  triggerDownload(blob, fname);
  toast('Downloaded '+fname+' to your local Downloads folder');
}

function workVals(){ // reconstruct [{p,v}] from working copy (single-slide mode)
  return eng.work.map(w=>({p:P[w.pi], v:w.v}));
}
function workDwell(){
  if(eng.mode==='batch'){
    return +(eng.brands.reduce((s,b)=>s+brandDwell(b),0)/eng.brands.length).toFixed(1);
  }
  return dwellOf(workVals());
}

function buildRail(){
  const r=document.getElementById('stepRail');r.innerHTML='';
  P.forEach((p,i)=>{
    const d=document.createElement('div');d.className='stepdot';d.id='sd'+i;
    d.innerHTML=`<div class="c">${i+1}</div><div class="lbl">${p.k}</div>`;
    d.onclick=()=>{ if(i<=eng.step) runStep(i); };
    r.appendChild(d);
  });
  updatePrincipleBrief(typeof eng?.step==='number'?eng.step:null);
}
function updatePrincipleBrief(i){
  const title=document.getElementById('pbTitle');
  const def=document.getElementById('pbDef');
  const rule=document.getElementById('pbRule');
  const meta=document.getElementById('pbMeta');
  const wrap=document.getElementById('principleBrief');
  if(!title||!def||!rule) return;
  if(typeof i!=='number' || !P[i]){
    title.textContent='Start the audit to see each principle’s definition and requirement';
    def.textContent='Each of the 10 steps below is one aesthetic rule. When a step is active, its meaning and exact pass requirement appear here.';
    rule.textContent='Targets such as ≤ 20 words or 70 : 30 image:text will show for the selected step.';
    if(meta) meta.innerHTML='';
    if(wrap) wrap.classList.remove('on');
    return;
  }
  const p=P[i];
  title.innerHTML=`<span class="pb-pr">${p.pr}</span> ${p.k}`;
  def.textContent=p.def||p.how||'';
  rule.textContent=p.rule||(`Requirement: ${p.tgt}. Measured by ${p.eng}.`);
  if(meta){
    meta.innerHTML=`<span><b>Target</b> ${p.tgt}</span><span><b>Engine</b> ${p.eng}</span><span><b>Priority</b> ${p.pr}</span>${typeof cvAlgoButtonsHtml==='function'?cvAlgoButtonsHtml(i,{compact:true}):''}`;
  }
  if(wrap){
    wrap.classList.add('on');
    wrap.dataset.step=String(i+1);
  }
}

function renderEngSlide(){
  if(eng.mode==='batch'){
    const b=eng.base;
    const tmp={name:b.name, therapy:b.therapy, mol:b.mol, hue:b.hue, q:b.q, vals:brandWorkVals(b)};
    document.getElementById('engSlide').innerHTML = b.imgURL
      ?`<img src="${b.imgURL}" style="width:100%;height:100%;object-fit:contain;background:#fff">`
      :slideHTML(tmp);
    const msg=document.getElementById('engSlideMsg');
    if(msg) msg.innerHTML=`Previewing <b>${b.name}</b> · each brand has its own card for this step across all <b>${eng.n}</b> brands.`;
    return;
  }
  const s=eng.base;
  const tmp={...s, vals:workVals()};
  document.getElementById('engSlide').innerHTML = s.imgURL?`<img src="${s.imgURL}" style="width:100%;height:100%;object-fit:contain;background:#fff">`:slideHTML(tmp);
  const msg=document.getElementById('engSlideMsg');
  if(msg) msg.textContent='';
}
function focusOriginalDwell(){
  if(!eng) return 0;
  return eng.mode==='batch' ? eng.base.beforeDwell : eng.beforeDwell;
}
function focusCurrentDwell(){
  if(!eng) return 0;
  return eng.mode==='batch' ? brandDwell(eng.base) : workDwell();
}
function focusCheckpoints(){
  if(eng.mode==='batch'){
    if(!eng.base.dwellCheckpoints) eng.base.dwellCheckpoints=[{label:'Original', y:eng.base.beforeDwell}];
    return eng.base.dwellCheckpoints;
  }
  if(!eng.dwellCheckpoints) eng.dwellCheckpoints=[{label:'Original', y:eng.beforeDwell}];
  return eng.dwellCheckpoints;
}
function recordDwellCheckpoint(label){
  if(!eng) return;
  if(eng.mode==='batch'){
    eng.brands.forEach(b=>{
      if(!b.dwellCheckpoints) b.dwellCheckpoints=[{label:'Original', y:b.beforeDwell}];
      b.dwellCheckpoints.push({label, y:brandDwell(b)});
    });
  }else{
    if(!eng.dwellCheckpoints) eng.dwellCheckpoints=[{label:'Original', y:eng.beforeDwell}];
    eng.dwellCheckpoints.push({label, y:workDwell()});
  }
  updateEngDwell();
}
function updateEngDwell(){
  if(!eng) return;
  const original=focusOriginalDwell();
  const current=focusCurrentDwell();
  const checkpoints=focusCheckpoints();
  const last=checkpoints[checkpoints.length-1];
  const engDwell=document.getElementById('engDwell');
  if(engDwell){
    const cumD=+(current-original).toFixed(1);
    const cumPct=original>0?Math.round((current-original)/original*100):0;
    engDwell.textContent=current+'s'+(cumD?` (${cumD>=0?'+':''}${cumD}s / ${cumPct>=0?'+':''}${cumPct}%)`:'');
  }

  const stack=document.getElementById('dwellStack');
  const cumEl=document.getElementById('dwellCum');
  if(!stack) return;

  const rows=checkpoints.map((c,i)=>({
    label:c.label,
    y:c.y,
    kind:i===0?'orig':'prev'
  }));
  // After an action on this step, current moves ahead of the last saved checkpoint → extra bar
  if(!last || Math.abs(current-last.y)>=0.05){
    const stepNo=(eng.step||0)+1;
    const pname=P[eng.step||0]?P[eng.step||0].k:'this step';
    rows.push({label:'After action · step '+stepNo+' · '+pname, y:current, kind:'now'});
  }

  stack.innerHTML=rows.map((r,i)=>{
    const prev=i>0?rows[i-1]:null;
    const dPrev=prev?+(r.y-prev.y).toFixed(1):null;
    const dOrig=+(r.y-original).toFixed(1);
    const pOrig=original>0?Math.round((r.y-original)/original*100):0;
    const w=clamp((r.y-7)/23*100,0,100);
    const deltaTxt=prev
      ? `<span class="delta">${dPrev>=0?'+':''}${dPrev}s vs prior · cum ${dOrig>=0?'+':''}${dOrig}s / ${pOrig>=0?'+':''}${pOrig}%</span>`
      : `<span class="delta">baseline</span>`;
    return `<div class="dwellrow ${r.kind}">
      <div class="meta"><span class="nm">${r.label}</span><span class="vl">${r.y}s</span>${deltaTxt}</div>
      <div class="track"><i style="width:${w}%"></i></div>
    </div>`;
  }).join('');

  if(cumEl){
    const cumD=+(current-original).toFixed(1);
    const cumPct=original>0?Math.round((current-original)/original*100):0;
    const who=eng.mode==='batch'?eng.base.name:'this slide';
    cumEl.innerHTML=`Cumulative for <b>${who}</b>: original <b>${original}s</b> → now <b>${current}s</b>
      <span class="up">${cumD>=0?'+':''}${cumD}s earned · ${cumPct>=0?'+':''}${cumPct}% impact</span>
      <div style="font-size:11.5px;color:var(--grey);margin-top:4px">${rows.length} bar${rows.length===1?'':'s'} · original${rows.length>2?', prior action points,':','} and current predicted Y</div>`;
  }
}

function batchFailing(i){
  const p=P[i];
  return eng.brands.filter(b=>!passes(p,b.work[i].v));
}
function batchAvgValue(i){
  const vals=eng.brands.map(b=>b.work[i].v);
  const avg=vals.reduce((s,v)=>s+v,0)/vals.length;
  return Math.round(avg*(P[i].target<10?10:1))/(P[i].target<10?10:1);
}

function runStep(i){
  eng.step=i;
  const p=P[i];
  document.querySelectorAll('.stepdot').forEach((d,k)=>{d.classList.remove('active');if(k<i)d.classList.add(eng.results[k]&&eng.results[k].healed?'healed':'done');});
  document.getElementById('sd'+i).classList.add('active');
  document.getElementById('engProgress').textContent=`Step ${i+1} of 10 · priority ${p.pr}`+(eng.mode==='batch'?' · '+eng.n+' brands':'');
  updatePrincipleBrief(i);
  if(typeof syncSideNav==='function') syncSideNav('engine');

  if(eng.mode==='batch'){
    runBatchStep(i);
    return;
  }

  const w=eng.work[i];
  if(!eng.results[i]) eng.results[i]={p, measured:w.v, ok:passes(p,w.v), healed:false, healedTo:null, beforeDwell:workDwell(), beforeWork:JSON.parse(JSON.stringify(eng.work))};
  const r=eng.results[i];
  const ok=passes(p,w.v) || r.healed;
  const valStr=(r.healed?r.measured:w.v)+p.unit;
  const outStr=(r.healed?r.healedTo:w.v)+p.unit;
  const afterDwell=workDwell();
  const stage=document.getElementById('stepStage');
  stage.innerHTML=`
    <div class="sh"><div class="num">${i+1}</div><h3>${p.k}</h3><span class="pr">Priority ${p.pr}</span><span class="pill ${r.healed?'heal':(ok?'pass':'fail')}" style="margin-left:auto">${r.healed?'UPDATED':(ok?'PASS':'ACTION REQUIRED')}</span></div>
    <div class="meas">Measured by <b>${p.eng}</b> · ${p.how}${typeof cvAlgoButtonsHtml==='function'?cvAlgoButtonsHtml(i):''}</div>
    <div class="io2">
      <div class="iobox in"><h4>▸ Input (measured)</h4><div class="big" style="color:${ok&&!r.healed?'var(--good)':'var(--bad)'}">${valStr}</div><div class="sub">from CV feature extraction</div><div class="tgt">Target: <b>${p.tgt}</b></div></div>
      <div class="iobox out"><h4>▸ Output (this step)</h4><div class="big" id="stepOutVal">${outStr}</div><div class="sub" id="stepOutSub">${r.healed?'action applied → updated':(ok?'already compliant':'awaiting recommended action')}</div><div class="tgt">Contribution to dwell-time</div></div>
    </div>
    <div class="recbox ${ok?'pass':'fail'}">
      <div class="rl">${ok?'✓ Recommendation':'✗ Recommended action'}</div>
      <div>${recText(p,r.healed?r.measured:w.v,ok&&!r.healed)}</div>
    </div>
    ${ok&&!r.healed?'':`
    <div class="healpanel ${r.healed?'show':''}" id="healPanel">
      <div class="ht">⟳ Recommended action</div>
      <div class="healrow"><span>Update <b>${p.k}</b>:</span><span class="from">${valStr}</span><span class="ar">→</span><span class="to">${healedStr(p)}</span></div>
      <div style="font-size:12.5px;color:var(--grey)">Apply the recommendation to bring this principle on target, then compare the original input slide with the updated output slide.</div>
      <div class="healbar"><i id="healFill" style="${r.healed?'width:100%':''}"></i></div>
      <div id="healDone" style="font-size:12.5px;color:var(--heal);font-weight:700;margin-top:8px;opacity:${r.healed?1:0}">✓ Action applied · dwell-time recalculated.</div>
    </div>`}
    ${r.healed?`
      ${dwellDeltaHtml(r.beforeDwell, afterDwell, eng.beforeDwell, afterDwell)}
      ${slideCompareHtml(
        slideFromWork(eng.base, r.beforeWork||eng.origWork, p.k+': '+r.measured+p.unit),
        slideFromWork(eng.base, eng.work, p.k+': '+r.healedTo+p.unit+' ✓'),
        eng.base.name+' · step '+(i+1)+' · '+p.k,
        {principle:p.k, principleIndex:i, fromVal:r.measured, toVal:r.healedTo, unit:p.unit, fromLabel:r.measured+p.unit, toLabel:r.healedTo+p.unit}
      )}
      <div class="actions" style="margin-top:10px"><button class="btn heal sm" onclick="downloadEngineOutput(0)">⬇ Download output slide (.pptx)</button></div>
    `:''}
    <div class="stepctrl">
      <button class="btn ghost sm" onclick="runStep(${Math.max(0,i-1)})" ${i===0?'disabled':''}>← Prev</button>
      <div style="display:flex;gap:10px">
        ${ok?'':`<button class="btn heal" id="healBtn" onclick="doHeal(${i})">⟳ Apply recommended action</button>`}
        ${i===9
          ? `<button class="btn" id="nextBtn" onclick="nextStep(9)" ${ok&&!eng.finished?'':'disabled'}>${eng.finished?'✓ Audit finished':'Finish audit ✓'}</button>
             <button class="btn brand" id="nextOutputBtn" onclick="openExecutiveOutput()" ${eng.finished?'':'disabled'}>Next output →</button>`
          : `<button class="btn" id="nextBtn" onclick="nextStep(${i})" ${ok?'':'disabled'}>Next step →</button>`}
        }
      </div>
    </div>`;
}

function ensureBatchStepState(i){
  const p=P[i];
  if(!eng.results[i]){
    const byBrand=eng.brands.map(b=>({
      id:b.id, name:b.name, therapy:b.therapy||'',
      measured:b.work[i].v,
      ok:passes(p,b.work[i].v),
      healed:false, healedTo:null,
      beforeDwell:brandDwell(b)
    }));
    eng.results[i]={
      p, batch:true, healed:false, ok:false, healedTo:null,
      measured:byBrand.filter(r=>!r.ok).length,
      byBrand
    };
  }
  eng.results[i].byBrand.forEach(row=>{
    const b=eng.brands.find(x=>x.id===row.id);
    if(!b) return;
    if(!row.healed) row.measured = b.work[i].v;
    row.ok = passes(p, b.work[i].v) || row.healed;
  });
  const pending=eng.results[i].byBrand.filter(r=>!r.ok).length;
  const healedN=eng.results[i].byBrand.filter(r=>r.healed).length;
  eng.results[i].ok=pending===0;
  eng.results[i].healed=healedN>0;
  eng.results[i].healedTo=healedN?p.good:null;
  return eng.results[i];
}

function runBatchStep(i){
  const p=P[i];
  const st=ensureBatchStepState(i);
  const pending=st.byBrand.filter(r=>!r.ok).length;
  const healedN=st.byBrand.filter(r=>r.healed).length;
  const passN=st.byBrand.filter(r=>r.ok && !r.healed).length;
  const allReady=pending===0;
  const statusPill=allReady?(healedN?'UPDATED / PASS':'ALL PASS'):'ACTION REQUIRED';

  const cards=st.byBrand.map((row, bi)=>{
    const b=eng.brands.find(x=>x.id===row.id);
    const cur=b?b.work[i].v:row.measured;
    const curStr=cur+p.unit;
    const dwellNow=b?brandDwell(b):row.beforeDwell;
    const cardClass=row.healed?'healed':(row.ok?'ok':'no');
    const pill=row.healed?'heal':(row.ok?'pass':'fail');
    const pillTxt=row.healed?'UPDATED':(row.ok?'PASS':'ACTION REQUIRED');
    const outStr=row.healed?(p.good+p.unit):curStr;
    const outSub=row.healed?'action applied → updated':(row.ok?'already compliant':'awaiting recommended action');
    const beforeWork=row.beforeWork||(b&&b.origWork)||(b&&b.work);
    return `<div class="brandcard ${cardClass}" id="bc_${i}_${bi}">
      <div class="bh">
        <div><h4>${row.name}</h4><div class="th">${row.therapy||'Brand slide'} · dwell ${dwellNow}s</div></div>
        <span class="pill ${pill}">${pillTxt}</span>
      </div>
      <div class="stats">
        <div class="stat"><div class="lbl">Input (measured)</div><div class="val" style="color:${row.ok&&!row.healed?'var(--good)':(row.healed?'var(--heal)':'var(--bad)')}">${row.healed?(row.measured+p.unit):curStr}</div></div>
        <div class="stat"><div class="lbl">Output (this step)</div><div class="val" id="bcOut_${i}_${bi}" style="color:${row.ok?'var(--good)':'var(--bad)'}">${outStr}</div></div>
      </div>
      <div class="note">${row.ok && !row.healed
        ? `<b>${p.k}</b> already meets target ${p.tgt} on ${row.name}. No action required.`
        : row.healed
          ? `<b>${p.k}</b> was ${row.measured}${p.unit}, updated to <b>${p.good}${p.unit}</b>.`
          : `<b>${p.k}</b> is off-target at <b>${curStr}</b> (needs ${p.tgt}). Recommended action: move it to <b>${healedStr(p)}</b>.`
      }</div>
      ${row.healed?dwellDeltaHtml(row.beforeDwell, dwellNow, b.beforeDwell, dwellNow):''}
      ${row.healed?slideCompareHtml(
        slideFromWork(b, beforeWork, p.k+': '+row.measured+p.unit),
        slideFromWork(b, b.work, p.k+': '+row.healedTo+p.unit+' ✓'),
        row.name+' · step '+(i+1)+' · '+p.k,
        {principle:p.k, principleIndex:i, fromVal:row.measured, toVal:row.healedTo, unit:p.unit, fromLabel:row.measured+p.unit, toLabel:row.healedTo+p.unit}
      ):''}
      <div class="actions">
        ${row.ok?'':`<button class="btn heal sm" id="healBtn_${i}_${bi}" onclick="doHealBrand(${i},${bi})">⟳ Apply recommended action</button>`}
        ${row.healed?`<button class="btn ghost sm" onclick="downloadEngineOutput(${eng.brands.indexOf(b)})">⬇ Download output slide (.pptx)</button>`:''}
        <span style="font-size:11.5px;color:var(--grey)">${outSub}</span>
      </div>
      <div class="result" id="bcRes_${i}_${bi}" style="${row.healed?'':'display:none'}">✓ Action applied · compare input vs output above · dwell-time updated for ${row.name}.</div>
    </div>`;
  }).join('');

  const stage=document.getElementById('stepStage');
  stage.innerHTML=`
    <div class="sh"><div class="num">${i+1}</div><h3>${p.k}</h3><span class="pr">Priority ${p.pr}</span><span class="pill ${allReady?'pass':'fail'}" style="margin-left:auto">${statusPill}</span></div>
    <div class="meas">Measured by <b>${p.eng}</b> · one card per brand · ${p.how}${typeof cvAlgoButtonsHtml==='function'?cvAlgoButtonsHtml(i):''}</div>
    <div class="recbox ${allReady?'pass':'fail'}">
      <div class="rl">${allReady?'✓ Step status':'✗ Action required'}</div>
      <div>${allReady
        ? `All <b>${eng.n}</b> brand cards are clear for <b>${p.k}</b> (${passN} already passing${healedN?`, ${healedN} updated`:''}). Continue to the next principle.`
        : `<b>${pending}</b> of ${eng.n} brand cards still need the recommended action for <b>${p.k}</b>. Apply it on each card, then compare slides and dwell-time.`
      }</div>
    </div>
    <div class="brandcardgrid">${cards}</div>
    <div class="stepctrl">
      <button class="btn ghost sm" onclick="runStep(${Math.max(0,i-1)})" ${i===0?'disabled':''}>← Prev</button>
      <div style="display:flex;gap:10px;flex-wrap:wrap">
        ${pending?`<button class="btn heal" id="healBtn" onclick="doHealAllBrands(${i})">⟳ Apply action on all cards</button>`:''}
        ${i===9
          ? `<button class="btn" id="nextBtn" onclick="nextStep(9)" ${allReady&&!eng.finished?'':'disabled'}>${eng.finished?'✓ Audit finished':'Finish audit ✓'}</button>
             <button class="btn brand" id="nextOutputBtn" onclick="openExecutiveOutput()" ${eng.finished?'':'disabled'}>Next output →</button>`
          : `<button class="btn" id="nextBtn" onclick="nextStep(${i})" ${allReady?'':'disabled'}>Next step →</button>`
        }
      </div>
    </div>`;
}

function doHealBrand(stepIndex, brandIndex){
  const p=P[stepIndex];
  const st=ensureBatchStepState(stepIndex);
  const row=st.byBrand[brandIndex];
  const b=eng.brands.find(x=>x.id===row.id);
  if(!row || !b || row.ok) return;
  const btn=document.getElementById('healBtn_'+stepIndex+'_'+brandIndex);
  if(btn) btn.disabled=true;
  const res=document.getElementById('bcRes_'+stepIndex+'_'+brandIndex);
  if(res){ res.style.display='block'; res.textContent='Applying recommended action…'; }
  setTimeout(()=>{
    row.beforeWork=JSON.parse(JSON.stringify(b.work));
    row.beforeDwell=brandDwell(b);
    row.measured = b.work[stepIndex].v;
    b.work[stepIndex].v = p.good;
    row.healed=true; row.healedTo=p.good; row.ok=true;
    if(eng.base && eng.base.id===b.id) eng.base=b;
    updateEngDwell();
    renderEngSlide();
    toast('Updated '+p.k+' on '+row.name);
    runBatchStep(stepIndex);
  },700);
}

function doHealAllBrands(stepIndex){
  const p=P[stepIndex];
  const st=ensureBatchStepState(stepIndex);
  const pending=st.byBrand.filter(r=>!r.ok);
  if(!pending.length) return;
  const btn=document.getElementById('healBtn');
  if(btn) btn.disabled=true;
  pending.forEach(row=>{
    const b=eng.brands.find(x=>x.id===row.id);
    if(!b) return;
    row.beforeWork=JSON.parse(JSON.stringify(b.work));
    row.beforeDwell=brandDwell(b);
    row.measured=b.work[stepIndex].v;
    b.work[stepIndex].v=p.good;
    row.healed=true; row.healedTo=p.good; row.ok=true;
  });
  updateEngDwell();
  renderEngSlide();
  toast('Updated '+p.k+' on '+pending.length+' brand'+(pending.length===1?'':'s'));
  setTimeout(()=>runBatchStep(stepIndex), 450);
}

function recText(p,v,ok){
  const valStr=typeof v==='number'?v+p.unit:v;
  if(ok) return `<b>${p.k}</b> meets the principle (${valStr} vs target ${p.tgt}). No action required — this principle is already lifting dwell-time.`;
  const dir=p.invert?'Reduce':'Increase';
  return `<b>${p.k}</b> is off-target at ${valStr} (needs ${p.tgt}). Recommended action: ${dir.toLowerCase()} it toward <b>${healedStr(p)}</b>. Priority ${p.pr} has a strong effect on doctor dwell-time.`;
}
function healedStr(p){return (p.invert?p.good:p.good)+p.unit;}

function doHeal(i){
  if(eng.mode==='batch'){ doHealAllBrands(i); return; }
  const p=P[i], panel=document.getElementById('healPanel');
  if(panel) panel.classList.add('show');
  const healBtn=document.getElementById('healBtn');
  if(healBtn) healBtn.disabled=true;
  const fill=document.getElementById('healFill');
  if(fill){ fill.style.width='0%'; requestAnimationFrame(()=>fill.style.width='100%'); }
  const outSub=document.getElementById('stepOutSub');
  if(outSub) outSub.textContent='applying recommended action…';
  setTimeout(()=>{
    if(!eng.results[i].beforeWork) eng.results[i].beforeWork=JSON.parse(JSON.stringify(eng.work));
    eng.results[i].beforeDwell=workDwell();
    eng.results[i].measured=eng.work[i].v;
    eng.work[i].v = p.good;
    eng.results[i].healed=true; eng.results[i].healedTo=p.good; eng.results[i].ok=true;
    document.getElementById('sd'+i).classList.remove('active');document.getElementById('sd'+i).classList.add('healed');document.getElementById('sd'+i).classList.add('active');
    renderEngSlide();updateEngDwell();
    toast('Updated '+p.k+' → '+p.good+p.unit);
    runStep(i);
  },950);
}

function nextStep(i){
  recordDwellCheckpoint('After step '+(i+1)+' · '+P[i].k);
  if(i===9){finishEngine();return;}
  runStep(i+1);
}

function finishEngine(){
  eng.finished=true;
  document.querySelectorAll('.stepdot').forEach((d,k)=>{d.classList.remove('active');d.classList.add(eng.results[k]&&eng.results[k].healed?'healed':'done');});
  if(eng.mode==='batch'){
    eng.rows=eng.brands.map(b=>{
      const afterDwell=brandDwell(b);
      const afterPass=brandPassCount(b);
      return {
        name:b.name, therapy:b.therapy, hue:b.hue, mol:b.mol, id:b.id,
        beforePass:b.beforePass, beforeDwell:b.beforeDwell,
        afterPass, afterDwell,
        upliftAbs:+(afterDwell-b.beforeDwell).toFixed(1),
        uplift:b.beforeDwell>0?Math.round((afterDwell-b.beforeDwell)/b.beforeDwell*100):0,
        beforeWork:b.origWork||b.work,
        afterWork:b.work
      };
    });
  }else{
    const afterDwell=workDwell();
    eng.rows=[{
      name:eng.base.name, therapy:eng.base.therapy, hue:eng.base.hue, mol:eng.base.mol, id:eng.base.id,
      beforePass:eng.beforePass||0, beforeDwell:eng.beforeDwell,
      afterPass:workVals().filter(o=>passes(o.p,o.v)).length, afterDwell,
      upliftAbs:+(afterDwell-eng.beforeDwell).toFixed(1),
      uplift:eng.beforeDwell>0?Math.round((afterDwell-eng.beforeDwell)/eng.beforeDwell*100):0,
      beforeWork:eng.origWork||eng.work, afterWork:eng.work
    }];
  }
  // Stay on step 10 — unlock Next output
  if(eng.mode==='batch') runBatchStep(9); else runStep(9);
  const outBtn=document.getElementById('nextOutputBtn');
  if(outBtn){ outBtn.disabled=false; outBtn.classList.add('pulse-once'); }
  toast('Audit finished — click Next output for the executive result');
}
function openExecutiveOutput(){
  if(!eng || !eng.finished){ toast('Finish the audit first'); return; }
  buildReport();
  go('report');
  toast('Executive result ready · download PDF, Word or PowerPoint');
}

/* ============================================================
   REPORT / EXECUTIVE OUTPUT
   ============================================================ */
function execSummary(){
  if(!eng || !eng.rows) return null;
  const rows=eng.rows;
  const n=rows.length;
  const before=+(rows.reduce((s,r)=>s+r.beforeDwell,0)/n).toFixed(1);
  const after=+(rows.reduce((s,r)=>s+r.afterDwell,0)/n).toFixed(1);
  const pass=+(rows.reduce((s,r)=>s+r.afterPass,0)/n).toFixed(1);
  const abs=+(after-before).toFixed(1);
  const up=before>0?Math.round((after-before)/before*100):0;
  const healedSteps=(eng.results||[]).filter(r=>r.healed).length;
  return {n, before, after, pass, abs, up, healedSteps, rows, mode:eng.mode};
}
function buildReport(){
  const sum=execSummary(); if(!sum) return;
  const score=Math.round(sum.pass/10*100);
  const ring=document.getElementById('repRing');
  if(ring) ring.style.strokeDashoffset=314-(314*score/100);
  const set=(id,txt)=>{const el=document.getElementById(id); if(el) el.textContent=txt;};
  set('repRingTxt', score);
  set('kpiN', String(sum.n));
  set('repPass', sum.pass+' / 10');
  set('repBefore', sum.before+'s');
  set('repAfter', sum.after+'s');
  set('repUplift', (sum.abs>=0?'+':'')+sum.abs+'s · +'+sum.up+'%');
  const who=sum.mode==='batch'?('the '+sum.n+'-brand sample'):(eng.base&&eng.base.name)||'this slide';
  const verdict=document.getElementById('repVerdict');
  if(verdict){
    verdict.innerHTML = sum.up>0
      ? `<span class="pill pass">H₁ supported</span> Recommended actions raised predicted dwell-time for <b>${who}</b> from <b>${sum.before}s</b> to <b>${sum.after}s</b> (<b>+${sum.abs}s · +${sum.up}%</b>). ${sum.healedSteps} of 10 principles received an update.`
      : `<span class="pill warn">Already strong</span> ${who} was near-compliant; dwell-time held at <b>${sum.after}s</b>.`;
  }
  const meta=document.getElementById('execMeta');
  if(meta){
    const when=new Date().toLocaleString();
    meta.innerHTML=`<b>Dr. Reddy's Laboratories</b> · AestheticIQ self-healing audit · ${sum.n} brand${sum.n===1?'':'s'} · generated ${when}`;
  }

  const batchCard=document.getElementById('batchCard');
  if(batchCard){
    batchCard.style.display='block';
    set('batchTitle', sum.n+'-brand executive scorecard');
    const bd=document.getElementById('batchDesc');
    if(bd) bd.textContent='One row per brand after all 10 steps. Absolute seconds and % uplift vs audit start.';
    set('repDetailTitle','Per-principle result across the sample');
    const bb=document.querySelector('#batchTable tbody');
    if(bb){
      bb.innerHTML='';
      sum.rows.forEach(r=>{
        const tr=document.createElement('tr');
        tr.innerHTML=`<td><b>${r.name}</b></td><td>${r.therapy||'—'}</td><td>${r.beforePass}/10</td><td>${r.beforeDwell}s</td><td>${r.afterPass}/10</td><td>${r.afterDwell}s</td><td style="color:var(--good);font-weight:700">${r.upliftAbs>=0?'+':''}${r.upliftAbs}s</td><td style="color:var(--accent);font-weight:700">+${r.uplift}%</td>`;
        bb.appendChild(tr);
      });
    }
  }

  const gallery=document.getElementById('execGallery');
  if(gallery){
    gallery.innerHTML=sum.rows.map(r=>{
      const metaB={name:r.name, therapy:r.therapy||'', mol:r.mol||'', hue:r.hue||'#1f2a44', q:0.55};
      const beforeSlide=slideFromWork(metaB, r.beforeWork||[], 'Before audit');
      const afterSlide=slideFromWork(metaB, r.afterWork||[], 'After 10 steps ✓');
      return `<div class="exec-pair">
        <div class="exec-pair-head"><b>${r.name}</b><span>${r.therapy||''}</span><span class="up">${r.beforeDwell}s → ${r.afterDwell}s · ${r.upliftAbs>=0?'+':''}${r.upliftAbs}s · +${r.uplift}%</span></div>
        <div class="exec-pair-slides">
          <div class="cmp"><div class="cap">Before</div><div class="box">${slideHTML(beforeSlide)}</div></div>
          <div class="cmp"><div class="cap">After actions</div><div class="box">${slideHTML(afterSlide)}</div></div>
        </div>
      </div>`;
    }).join('');
  }

  const tb=document.querySelector('#repTable tbody');
  if(tb){
    tb.innerHTML='';
    (eng.results||[]).forEach((r,i)=>{
      const p=P[i];
      const mStr=r.batch
        ? (r.measured===0?'all on target':r.measured+' of '+eng.n+' needed action')
        : (typeof r.measured==='number'?r.measured+p.unit:r.measured);
      const tr=document.createElement('tr');
      tr.innerHTML=`<td>${i+1}</td><td><b>${p.k}</b> <span style="color:var(--grey);font-size:11px">${p.pr}</span></td><td>${mStr}</td><td>${p.tgt}</td><td style="font-size:12px">${p.eng}</td>
        <td>${r.healed?'<span class="pill heal">UPDATED</span>':'<span class="pill pass">PASS</span>'}</td>
        <td>${r.healed?('<b style="color:var(--heal)">'+p.good+p.unit+'</b>'):'—'}</td>`;
      tb.appendChild(tr);
    });
  }
}
