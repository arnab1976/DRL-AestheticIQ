/* AestheticIQ — 10-step self-healing audit engine
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   10-STEP ENGINE
   ============================================================ */
function startEngine(){
  const s=queue.find(x=>x.id===selId);if(!s)return;
  // deep copy working slide for healing
  eng={ base:s, work:JSON.parse(JSON.stringify(s.vals.map(o=>({v:o.v,pi:P.indexOf(o.p)})))),
        results:[], step:0, beforeDwell:s.dwell };
  go('engine');
  document.getElementById('engBrand').textContent='· '+s.name;
  buildRail();
  renderEngSlide();
  updateEngDwell();
  document.getElementById('stepStage').innerHTML=`<div style="text-align:center;color:var(--grey);padding:60px 10px"><div style="font-size:40px">▶</div><p>Ready to audit <b>${s.name}</b> against 10 prioritised principles.</p><button class="btn lg" onclick="runStep(0)">Start audit</button></div>`;
}

function workVals(){ // reconstruct [{p,v}] from working copy
  return eng.work.map(w=>({p:P[w.pi], v:w.v}));
}
function workDwell(){ return dwellOf(workVals()); }

function buildRail(){
  const r=document.getElementById('stepRail');r.innerHTML='';
  P.forEach((p,i)=>{
    const d=document.createElement('div');d.className='stepdot';d.id='sd'+i;
    d.innerHTML=`<div class="c">${i+1}</div><div class="lbl">${p.k}</div>`;
    d.onclick=()=>{ if(i<=eng.step) runStep(i); };
    r.appendChild(d);
  });
}

function renderEngSlide(){
  const s=eng.base;
  const tmp={...s, vals:workVals()};
  document.getElementById('engSlide').innerHTML = s.imgURL?`<img src="${s.imgURL}" style="width:100%;height:100%;object-fit:contain;background:#fff">`:slideHTML(tmp);
}
function updateEngDwell(){
  const d=workDwell();
  document.getElementById('engDwell').textContent=d+'s';
  document.getElementById('dwellBar').style.width=clamp((d-7)/23*100,0,100)+'%';
}

function runStep(i){
  eng.step=i;
  const p=P[i], w=eng.work[i];
  const ok=passes(p,w.v);
  const valStr=typeof w.v==='number'?w.v+p.unit:w.v;
  // rail states
  document.querySelectorAll('.stepdot').forEach((d,k)=>{d.classList.remove('active');if(k<i)d.classList.add(eng.results[k]&&eng.results[k].healed?'healed':'done');});
  document.getElementById('sd'+i).classList.add('active');
  document.getElementById('engProgress').textContent=`Step ${i+1} of 10 · priority ${p.pr}`;

  const stage=document.getElementById('stepStage');
  const engTag=p.eng;
  stage.innerHTML=`
    <div class="sh"><div class="num">${i+1}</div><h3>${p.k}</h3><span class="pr">Priority ${p.pr}</span><span class="pill ${ok?'pass':'fail'}" style="margin-left:auto">${ok?'PASS':'NEEDS FIX'}</span></div>
    <div class="meas">Measured by <b>${engTag}</b> · ${p.how}</div>
    <div class="io2">
      <div class="iobox in"><h4>▸ Input (measured)</h4><div class="big" style="color:${ok?'var(--good)':'var(--bad)'}">${valStr}</div><div class="sub">from CV feature extraction</div><div class="tgt">Target: <b>${p.tgt}</b></div></div>
      <div class="iobox out"><h4>▸ Output (this step)</h4><div class="big" id="stepOutVal">${valStr}</div><div class="sub" id="stepOutSub">${ok?'already compliant':'awaiting self-heal'}</div><div class="tgt">Contribution to dwell-time</div></div>
    </div>
    <div class="recbox ${ok?'pass':'fail'}">
      <div class="rl">${ok?'✓ Recommendation':'✗ Recommendation'}</div>
      <div>${recText(p,w.v,ok)}</div>
    </div>
    ${ok?'':`
    <div class="healpanel" id="healPanel">
      <div class="ht">⟳ Self-healing stage</div>
      <div class="healrow"><span>Rectifying <b>${p.k}</b>:</span><span class="from">${valStr}</span><span class="ar">→</span><span class="to">${healedStr(p)}</span></div>
      <div style="font-size:12.5px;color:var(--grey)">The portal rewrites the slide to meet the principle, then re-ingests the corrected slide into the pipeline.</div>
      <div class="healbar"><i id="healFill"></i></div>
      <div id="healDone" style="font-size:12.5px;color:var(--heal);font-weight:700;margin-top:8px;opacity:0">✓ Healed &amp; re-ingested · dwell-time recalculated.</div>
    </div>`}
    <div class="stepctrl">
      <button class="btn ghost sm" onclick="runStep(${Math.max(0,i-1)})" ${i===0?'disabled':''}>← Prev</button>
      <div style="display:flex;gap:10px">
        ${ok?'':`<button class="btn heal" id="healBtn" onclick="doHeal(${i})">⟳ Self-heal &amp; re-ingest</button>`}
        <button class="btn" id="nextBtn" onclick="nextStep(${i})" ${ok?'':'disabled'}>${i===9?'Finish audit ✓':'Next step →'}</button>
      </div>
    </div>`;
  // record (unhealed) result if first visit
  if(!eng.results[i]) eng.results[i]={p, measured:w.v, ok, healed:false, healedTo:null};
}

function recText(p,v,ok){
  const valStr=typeof v==='number'?v+p.unit:v;
  if(ok) return `<b>${p.k}</b> meets the principle (${valStr} vs target ${p.tgt}). No change needed — this principle is already lifting dwell-time.`;
  const dir=p.invert?'Reduce':'Increase';
  return `<b>${p.k}</b> is off-target at ${valStr} (needs ${p.tgt}). ${dir} it toward <b>${healedStr(p)}</b>. Because this is priority ${p.pr}, fixing it has a strong effect on doctor dwell-time.`;
}
function healedStr(p){return (p.invert?p.good:p.good)+p.unit;}

function doHeal(i){
  const p=P[i], panel=document.getElementById('healPanel');
  panel.classList.add('show');
  document.getElementById('healBtn').disabled=true;
  const fill=document.getElementById('healFill');fill.style.width='0%';
  requestAnimationFrame(()=>fill.style.width='100%');
  document.getElementById('stepOutSub').textContent='healing…';
  setTimeout(()=>{
    // apply heal: set working value to good/target
    eng.work[i].v = p.good;
    eng.results[i].healed=true; eng.results[i].healedTo=p.good; eng.results[i].ok=true;
    document.getElementById('healDone').style.opacity='1';
    document.getElementById('stepOutVal').textContent=p.good+p.unit;
    document.getElementById('stepOutSub').textContent='healed → re-ingested';
    document.getElementById('nextBtn').disabled=false;
    document.getElementById('sd'+i).classList.remove('active');document.getElementById('sd'+i).classList.add('healed');document.getElementById('sd'+i).classList.add('active');
    renderEngSlide();updateEngDwell();
    toast('Healed: '+p.k+' → '+p.good+p.unit);
  },950);
}

function nextStep(i){
  if(i===9){finishEngine();return;}
  runStep(i+1);
}

function finishEngine(){
  // mark all done
  document.querySelectorAll('.stepdot').forEach((d,k)=>{d.classList.remove('active');d.classList.add(eng.results[k]&&eng.results[k].healed?'healed':'done');});
  buildReport();
  toast('Audit complete — report ready');
  go('report');
}

/* ============================================================
   REPORT
   ============================================================ */
function buildReport(){
  const after=workDwell(), before=eng.beforeDwell;
  const pass=workVals().filter(o=>passes(o.p,o.v)).length;
  const score=Math.round(pass/10*100);
  const ring=document.getElementById('repRing');
  ring.style.strokeDashoffset=314-(314*score/100);
  document.getElementById('repRingTxt').textContent=score;
  document.getElementById('repPass').textContent=pass+' / 10';
  document.getElementById('repBefore').textContent=before+'s';
  document.getElementById('repAfter').textContent=after+'s';
  const up=before>0?Math.round((after-before)/before*100):0;
  document.getElementById('repUplift').textContent='+'+up+'%';
  document.getElementById('repVerdict').innerHTML = up>0
    ? `<span class="pill pass">H₁ supported</span> Self-healing raised predicted dwell-time from <b>${before}s</b> to <b>${after}s</b> (+${up}%), validating that the 10 principles drive effectiveness.`
    : `<span class="pill warn">Already optimal</span> The slide was near-compliant; minimal healing was required.`;
  const healedN=eng.results.filter(r=>r.healed).length;
  // table
  const tb=document.querySelector('#repTable tbody');tb.innerHTML='';
  eng.results.forEach((r,i)=>{
    const p=P[i];
    const mStr=typeof r.measured==='number'?r.measured+p.unit:r.measured;
    const tr=document.createElement('tr');
    tr.innerHTML=`<td>${i+1}</td><td><b>${p.k}</b> <span style="color:var(--grey);font-size:11px">${p.pr}</span></td><td>${mStr}</td><td>${p.tgt}</td><td style="font-size:12px">${p.eng}</td>
      <td>${r.healed?'<span class="pill heal">HEALED</span>':'<span class="pill pass">PASS</span>'}</td>
      <td>${r.healed?('<b style="color:var(--heal)">'+p.good+p.unit+'</b>'):'—'}</td>`;
    tb.appendChild(tr);
  });
}
