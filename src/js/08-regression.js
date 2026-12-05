/* AestheticIQ — Multiple linear regression on 10 principles → dwell-time (Y)
 * Fits sample-specific OLS coefficients (ridge-stabilised) and installs them as
 * the portal dwell model so heal / simulate / report use the same dynamic βs.
 */
/* ============================================================
   REGRESSION STATE
   ============================================================ */
let regModel = null;   // last run result
let regSim = null;     // last simulation
let regApplied = null; // rectified gallery after Apply

function getRegressionSlides(){
  if(!queue || !queue.length) return [];
  if(typeof auditScope==='number'){
    return queue.slice(0, auditScope);
  }
  const s=queue.find(x=>x.id===selId);
  return s ? [s] : [];
}

function slideAttainRow(s){
  return s.vals.map(o=>attain(o.p, o.v));
}

function predictY(x, model){
  let y=model.b0;
  for(let i=0;i<model.b.length;i++) y+=model.b[i]*(x[i]||0);
  return +y.toFixed(2);
}

/** Global heal anchors (used only when a principle fails). */
function recommendedAnchors(){
  return P.map(p=>({p, raw:p.good, a:+attain(p,p.good).toFixed(4)}));
}

/** Per-slide recommended X — same rule as 10-step heal (shared helper). */
function recommendedValsForSlide(s){
  return recommendedValsFromVals(s.vals);
}

function formatEq(model){
  const parts=model.b.map((bi,i)=>{
    const sign=bi>=0?' + ':' − ';
    return `${sign}${Math.abs(bi).toFixed(3)}·X<sub>${i+1}</sub>`;
  }).join('');
  return `Y = ${model.b0.toFixed(3)}${parts}`;
}

function refreshRegressionView(){
  const slides=getRegressionSlides();
  const hint=document.getElementById('regScopeHint');
  const btn=document.getElementById('regRunBtn');
  const results=document.getElementById('regResults');
  if(!hint||!btn) return;
  if(!slides.length){
    hint.innerHTML='No slides in scope. Open <b>Load Slides</b>, load a brand sample or select a slide, then return here.';
    btn.disabled=true;
    if(results) results.hidden=true;
    return;
  }
  const scopeLabel=typeof auditScope==='number'
    ? `${slides.length}-brand sample`
    : `selected slide · <b>${slides[0].name}</b>`;
  const fitted=activeDwellModel&&activeDwellModel.source==='ols'
    ? ` · active fitted MLR (n=${activeDwellModel.n||'?'})`
    : ' · run regression to fit sample-specific coefficients';
  hint.innerHTML=`Scope: <b>${scopeLabel}</b> · ${slides.length} row${slides.length>1?'s':''} · X = 0–1 attainment · Y = dwell-time (s)${fitted}.`;
  btn.disabled=false;
}

/**
 * Fit MLR on the current sample.
 * Uses ridge; for small n, gently pulls toward the priority-weight prior so the
 * system stays identifiable while coefficients still move with the data.
 */
function fitSampleMLR(Xrows, y){
  const n=Xrows.length;
  const prior=typeof defaultDwellModel==='function' ? defaultDwellModel() : null;
  // Stronger regularisation when n is small relative to 10 predictors
  const lambda = n>=20 ? 1e-4 : n>=12 ? 1e-3 : n>=6 ? 0.05 : 0.35;
  const usePrior = n < 12 && prior;
  const fitted=fitOlsRidge(Xrows, y, lambda, usePrior ? prior : null);
  if(!fitted) return null;
  fitted.n=n;
  fitted.lambda=lambda;
  fitted.priorUsed=!!usePrior;
  return fitted;
}

/** Ridge OLS: β = (X'X + λI)^{-1} (X'y [+ λ·prior]). Intercept not ridged. */
function fitOlsRidge(Xrows, y, lambda, prior){
  const n=Xrows.length, p=10, m=p+1;
  const XtX=Array.from({length:m},()=>Array(m).fill(0));
  const Xty=Array(m).fill(0);
  for(let r=0;r<n;r++){
    const row=[1, ...Xrows[r]];
    for(let i=0;i<m;i++){
      Xty[i]+=row[i]*y[r];
      for(let j=0;j<m;j++) XtX[i][j]+=row[i]*row[j];
    }
  }
  for(let i=1;i<m;i++){
    XtX[i][i]+=lambda;
    if(prior && typeof prior.b[i-1]==='number') Xty[i]+=lambda*prior.b[i-1];
  }
  if(prior && typeof prior.b0==='number'){
    // light pull on intercept for tiny samples
    XtX[0][0]+=lambda*0.05;
    Xty[0]+=lambda*0.05*prior.b0;
  }
  const beta=solveLinear(XtX, Xty);
  if(!beta) return null;
  return {
    b0:+beta[0].toFixed(6),
    b:beta.slice(1).map(v=>+v.toFixed(6)),
    source:'ols'
  };
}

function solveLinear(A, b){
  const n=b.length;
  const M=A.map((row,i)=>row.slice().concat([b[i]]));
  for(let col=0;col<n;col++){
    let piv=col;
    for(let r=col+1;r<n;r++) if(Math.abs(M[r][col])>Math.abs(M[piv][col])) piv=r;
    if(Math.abs(M[piv][col])<1e-12) return null;
    if(piv!==col){ const t=M[col]; M[col]=M[piv]; M[piv]=t; }
    const div=M[col][col];
    for(let c=col;c<=n;c++) M[col][c]/=div;
    for(let r=0;r<n;r++){
      if(r===col) continue;
      const f=M[r][col];
      for(let c=col;c<=n;c++) M[r][c]-=f*M[col][c];
    }
  }
  return M.map(row=>row[n]);
}

function runRegression(){
  const slides=getRegressionSlides();
  if(!slides.length){ toast('Load a sample or select a slide first'); go('load'); return; }

  const Xrows=slides.map(slideAttainRow);
  const yObs=slides.map(s=>s.dwell);
  const model=fitSampleMLR(Xrows, yObs);
  if(!model){ toast('Could not fit regression on this sample'); return; }

  const anchors=recommendedAnchors();
  const rows=slides.map((s,idx)=>{
    const x=Xrows[idx];
    const y=yObs[idx];
    const yhat=predictY(x, model);
    const resid=+(y-yhat).toFixed(2);
    const residPct=y?+((Math.abs(resid)/y)*100).toFixed(2):0;
    return {id:s.id, name:s.name, therapy:s.therapy, x, y, yhat, resid, residPct};
  });

  const yMean=rows.reduce((s,r)=>s+r.y,0)/rows.length;
  const ssTot=rows.reduce((s,r)=>s+Math.pow(r.y-yMean,2),0);
  const ssRes=rows.reduce((s,r)=>s+Math.pow(r.resid,2),0);
  const r2=ssTot>1e-9?+(1-ssRes/ssTot).toFixed(4):1;
  const mae=+(rows.reduce((s,r)=>s+Math.abs(r.resid),0)/rows.length).toFixed(3);
  const meanResidPct=+(rows.reduce((s,r)=>s+r.residPct,0)/rows.length).toFixed(2);

  // Install fitted model as the portal dwell engine
  activeDwellModel=Object.assign({}, model, {n:rows.length});
  if(typeof recomputeQueueDwells==='function') recomputeQueueDwells();
  if(eng){
    if(typeof updateEngDwell==='function') updateEngDwell();
    if(typeof renderEngSlide==='function') renderEngSlide();
  }
  if(typeof renderQueue==='function') renderQueue();
  if(selId && typeof selectSlide==='function') selectSlide(selId);

  regModel={model, rows, anchors, r2, mae, meanResidPct, n:rows.length, scope:auditScope};
  regSim=null;
  renderRegressionResults();
  refreshRegressionView();
  toast('Fitted MLR on n='+rows.length+' · coefficients updated for this sample');
}

function renderRegressionResults(){
  const wrap=document.getElementById('regResults');
  if(!wrap || !regModel) return;
  wrap.hidden=false;
  const {model, rows, anchors, r2, mae, meanResidPct, n}=regModel;

  const priorNote=model.priorUsed
    ? ` Small-n ridge used a light priority-weight prior (λ=${model.lambda}) so 10 βs stay identifiable — coefficients still move with the sample.`
    : ` OLS/ridge fit on this sample (λ=${model.lambda}).`;

  document.getElementById('regEquation').innerHTML=`
    <div class="reg-eq-main">${formatEq(model)}</div>
    <div class="reg-eq-note"><b>Sample-fitted MLR</b> (n=${n}). Coefficients are estimated from the loaded slides — reload another sample and re-run to see them change. Y is the output of the Xs.${priorNote} This fitted equation is now active across the portal (dwell, heal, simulate).</div>`;

  document.getElementById('regKpis').innerHTML=`
    <div class="reg-kpi"><div class="lbl">Rows (n)</div><div class="val">${n}</div></div>
    <div class="reg-kpi"><div class="lbl">R²</div><div class="val">${r2}</div></div>
    <div class="reg-kpi"><div class="lbl">MAE</div><div class="val">${mae}s</div></div>
    <div class="reg-kpi"><div class="lbl">Mean |resid| %</div><div class="val">${meanResidPct}%</div></div>`;

  const coefBody=document.querySelector('#regCoefTable tbody');
  coefBody.innerHTML=`<tr><td>β₀ intercept</td><td>${model.b0.toFixed(4)}</td><td>Fitted baseline dwell (seconds)</td></tr>`+
    model.b.map((bi,i)=>`<tr><td>β${i+1} · ${P[i].pr} ${P[i].k}</td><td>${bi.toFixed(4)}</td><td>Fitted ΔY per +1.0 attainment on ${P[i].k}</td></tr>`).join('');

  const residBody=document.querySelector('#regResidTable tbody');
  residBody.innerHTML=rows.map(r=>`<tr>
    <td>${r.name}${r.therapy?` <span style="color:var(--grey);font-size:11px">${r.therapy}</span>`:''}</td>
    <td>${r.y.toFixed(1)}</td>
    <td>${r.yhat.toFixed(1)}</td>
    <td>${r.resid.toFixed(2)}</td>
    <td><span class="pill ${r.residPct<=1?'pass':r.residPct<=5?'warn':'fail'}">${r.residPct.toFixed(2)}%</span></td>
  </tr>`).join('');

  const recBody=document.querySelector('#regRecTable tbody');
  recBody.innerHTML=anchors.map((o,i)=>`<tr>
    <td>${o.p.pr}</td>
    <td>${o.p.k}</td>
    <td>${o.p.tgt}</td>
    <td><b>${o.raw}${o.p.unit}</b></td>
    <td>${o.a.toFixed(2)}</td>
    <td>${model.b[i].toFixed(4)}</td>
  </tr>`).join('');

  document.getElementById('regSimKpis').innerHTML='';
  document.getElementById('regSimNote').textContent='Run the simulation to see per-slide Y recommended from the fitted equation.';
  document.getElementById('regSimTableWrap').hidden=true;
  document.getElementById('regApplyBtn').disabled=true;
  document.getElementById('regSimBtn').disabled=false;
  hideRegAppliedGallery();
}

function simulateRecommended(){
  if(!regModel){ toast('Run the regression equation first'); return; }
  const slides=getRegressionSlides();
  if(!slides.length){ toast('Scope is empty — load slides first'); return; }
  const model=regModel.model;

  const lines=slides.map(s=>{
    const before=s.dwell;
    const rec=recommendedValsForSlide(s);
    const vals=rec.map(o=>({p:o.p, v:o.raw}));
    const xRec=rec.map(o=>o.a);
    const after=dwellOf(vals);                 // uses active fitted model
    const yhat=predictY(xRec, model);
    const abs=+(after-before).toFixed(1);
    const pct=before>0?Math.round((after-before)/before*100):0;
    const healed=rec.filter(o=>o.action==='heal').length;
    const kept=rec.filter(o=>o.action==='keep').length;
    return {id:s.id, name:s.name, before, after, yhat, abs, pct, healed, kept, rec};
  });

  const avgBefore=+(lines.reduce((s,r)=>s+r.before,0)/lines.length).toFixed(1);
  const avgAfter=+(lines.reduce((s,r)=>s+r.after,0)/lines.length).toFixed(1);
  const avgAbs=+(avgAfter-avgBefore).toFixed(1);
  const avgPct=avgBefore>0?Math.round((avgAfter-avgBefore)/avgBefore*100):0;
  const avgYhat=+(lines.reduce((s,r)=>s+r.yhat,0)/lines.length).toFixed(1);
  const yMin=Math.min(...lines.map(r=>r.after));
  const yMax=Math.max(...lines.map(r=>r.after));

  regSim={lines, avgBefore, avgAfter, avgAbs, avgPct, avgYhat};

  document.getElementById('regSimKpis').innerHTML=`
    <div class="reg-kpi"><div class="lbl">Avg Y now</div><div class="val">${avgBefore}s</div></div>
    <div class="reg-kpi accent"><div class="lbl">Avg Y recommended</div><div class="val">${avgAfter}s</div><div class="sub">range ${yMin.toFixed(1)}–${yMax.toFixed(1)}s</div></div>
    <div class="reg-kpi good"><div class="lbl">Incremental Δ</div><div class="val">+${avgAbs}s</div><div class="sub">+${avgPct}% screen time</div></div>
    <div class="reg-kpi"><div class="lbl">Avg fitted Ŷ</div><div class="val">${avgYhat}s</div><div class="sub">from sample βs</div></div>`;

  const tb=document.querySelector('#regSimTable tbody');
  tb.innerHTML=lines.map(r=>`<tr>
    <td>${r.name}<div style="font-size:11px;color:var(--grey);font-weight:500">${r.healed} heal · ${r.kept} keep</div></td>
    <td>${r.before.toFixed(1)}</td>
    <td><b>${r.after.toFixed(1)}</b></td>
    <td>+${r.abs.toFixed(1)}</td>
    <td>+${r.pct}%</td>
  </tr>`).join('');
  document.getElementById('regSimTableWrap').hidden=false;
  document.getElementById('regApplyBtn').disabled=false;
  document.getElementById('regSimNote').innerHTML=
    `Y recommended uses the <b>fitted sample coefficients</b> on each slide’s recommended Xs (heal fails, keep passes). Higher Y is better. Apply writes these values and recomputes dwell with the same equation.`;
  toast('Simulation ready · Y recommended ranges '+yMin.toFixed(1)+'–'+yMax.toFixed(1)+'s');
}

function hideRegAppliedGallery(){
  regApplied=null;
  const card=document.getElementById('regAppliedCard');
  if(card) card.hidden=true;
  const gal=document.getElementById('regGallery');
  if(gal) gal.innerHTML='';
}

function applyRecommended(){
  if(!regModel || !regSim){ toast('Simulate recommended values first'); return; }
  const slides=getRegressionSlides();
  if(!slides.length){ toast('Scope is empty'); return; }
  const byId=Object.fromEntries(regSim.lines.map(l=>[l.id,l]));
  const ids=new Set(slides.map(s=>s.id));
  const items=[];

  queue.forEach(s=>{
    if(!ids.has(s.id)) return;
    const before=snapshotSlideState(s);
    const line=byId[s.id];
    const rec=line ? line.rec : recommendedValsForSlide(s);
    rectifySlideInPlace(s, rec);
    const after=snapshotSlideState(s);
    const healed=rec.filter(o=>o.action==='heal').length;
    const kept=rec.filter(o=>o.action==='keep').length;
    const abs=+(after.dwell-before.dwell).toFixed(1);
    const pct=before.dwell>0?Math.round((after.dwell-before.dwell)/before.dwell*100):0;
    items.push({id:s.id, name:s.name, therapy:s.therapy, before, after, rec, healed, kept, abs, pct});
  });

  // Keep in-progress engine work in sync (same heal targets as 10-step)
  if(eng){
    if(eng.mode==='batch' && eng.brands){
      eng.brands.forEach(b=>{
        if(!ids.has(b.id)) return;
        const item=items.find(x=>x.id===b.id);
        if(!item) return;
        b.work=b.work.map((w,i)=>({...w, v:item.after.vals[i].v, pi:w.pi}));
      });
    }else if(eng.work && eng.base && ids.has(eng.base.id)){
      const item=items.find(x=>x.id===eng.base.id);
      if(item) eng.work=eng.work.map((w,i)=>({...w, v:item.after.vals[i].v}));
    }
    if(typeof updateEngDwell==='function') updateEngDwell();
    if(typeof renderEngSlide==='function') renderEngSlide();
  }

  regApplied=items;
  if(typeof renderQueue==='function') renderQueue();
  if(selId && typeof selectSlide==='function') selectSlide(selId);
  if(typeof refreshRegressionView==='function') refreshRegressionView();
  renderRegAppliedGallery();

  if(typeof buildRegressionReport==='function') buildRegressionReport();

  document.getElementById('regSimNote').innerHTML=
    `<b>Applied.</b> Entire scope rectified with the same 10-principle heal rule as the journey end state. Gallery below shows before → after; open the executive <b>Report</b> or download the rectified .pptx pack.`;
  toast('Rectified '+items.length+' slide'+(items.length>1?'s':'')+' · report ready');
  const card=document.getElementById('regAppliedCard');
  if(card) card.scrollIntoView({behavior:'smooth', block:'start'});
}

function openRegressionReport(){
  if(!regApplied || !regApplied.length){ toast('Apply recommended values first'); return; }
  if(typeof buildRegressionReport==='function') buildRegressionReport();
  if(typeof openReportSource==='function') openReportSource('regression');
  else go('report');
  toast(typeof activeReports!=='undefined' && activeReports && activeReports.journey
    ? 'Regression report opened · Compare tab is ready'
    : 'Regression report opened · finish Journey (Next output) to unlock Compare');
}

function renderRegAppliedGallery(){
  const card=document.getElementById('regAppliedCard');
  const gal=document.getElementById('regGallery');
  const kpis=document.getElementById('regAppliedKpis');
  const desc=document.getElementById('regAppliedDesc');
  if(!card||!gal||!regApplied||!regApplied.length){ hideRegAppliedGallery(); return; }
  card.hidden=false;

  const n=regApplied.length;
  const avgBefore=+(regApplied.reduce((s,r)=>s+r.before.dwell,0)/n).toFixed(1);
  const avgAfter=+(regApplied.reduce((s,r)=>s+r.after.dwell,0)/n).toFixed(1);
  const avgAbs=+(avgAfter-avgBefore).toFixed(1);
  const avgPct=avgBefore>0?Math.round((avgAfter-avgBefore)/avgBefore*100):0;
  const healSteps=regApplied.reduce((s,r)=>s+r.healed,0);

  if(desc) desc.innerHTML=`<b>${n}</b> slide${n>1?'s':''} rectified (fail→good, pass→keep) — equivalent to completing the 10-step heal on this sample. Avg dwell <b>${avgBefore}s → ${avgAfter}s</b> (+${avgAbs}s).`;
  if(kpis) kpis.innerHTML=`
    <div class="reg-kpi"><div class="lbl">Slides rectified</div><div class="val">${n}</div></div>
    <div class="reg-kpi"><div class="lbl">Avg Y before</div><div class="val">${avgBefore}s</div></div>
    <div class="reg-kpi accent"><div class="lbl">Avg Y after</div><div class="val">${avgAfter}s</div></div>
    <div class="reg-kpi good"><div class="lbl">Incremental Δ</div><div class="val">+${avgAbs}s</div><div class="sub">+${avgPct}% · ${healSteps} heals</div></div>`;

  gal.innerHTML=regApplied.map((item,idx)=>regAppliedRowHtml(item, idx)).join('');
}

function regHealChanges(item){
  return (item.rec||[]).map((o,i)=>{
    if(o.action!=='heal') return null;
    const fromVal=item.before.vals[i].v;
    const toVal=item.after.vals[i].v;
    return {
      principleIndex:i,
      principle:o.p.k,
      fromVal, toVal,
      unit:o.p.unit||'',
      fromLabel: fromVal+(o.p.unit||''),
      toLabel: toVal+(o.p.unit||'')
    };
  }).filter(Boolean);
}

function regCompareKey(idx){
  return 'regcmp_'+idx;
}

function ensureRegComparePack(idx){
  if(!regApplied||!regApplied[idx]) return null;
  const item=regApplied[idx];
  const key=regCompareKey(idx);
  if(!compareStore[key]){
    compareStore[key]={
      beforeSlide:item.before,
      afterSlide:item.after,
      title: item.name+' · before vs rectified',
      changes: regHealChanges(item),
      markOn: !!item.markOn
    };
  }else{
    compareStore[key].markOn=!!item.markOn;
    compareStore[key].changes=regHealChanges(item);
  }
  return key;
}

function regMarkOpts(item, side){
  if(!item.markOn) return {};
  const changes=regHealChanges(item);
  const pis=changes.map(c=>c.principleIndex);
  if(!pis.length) return {};
  const cuts={};
  changes.forEach(c=>{ cuts[c.principleIndex]=!!(c.principleIndex!=null && P[c.principleIndex] && P[c.principleIndex].invert); });
  if(side==='after'){
    return {markPrinciples:pis, markSide:'after', markCuts:Object.fromEntries(pis.map(pi=>[pi,false]))};
  }
  return {markPrinciples:pis, markSide:'before', markCuts:cuts};
}

function regAppliedRowHtml(item, idx){
  const markOn=!!item.markOn;
  const beforeOpts=regMarkOpts(item,'before');
  const afterOpts=regMarkOpts(item,'after');
  const beforeHtml=item.before.imgURL
    ? `<img src="${item.before.imgURL}" alt="${item.name} before">`
    : slideHTML(item.before, beforeOpts);
  const afterHtml=item.after.imgURL
    ? `<img src="${item.after.imgURL}" alt="${item.name} after">`
    : slideHTML(item.after, afterOpts);
  const key=regCompareKey(idx);
  return `<article class="reg-gal-row" id="regGalRow${idx}">
    <div class="reg-gal-meta">
      <div>
        <h4>${item.name}</h4>
        <div class="sub">${item.therapy||'Brand'} · ${item.healed} heal · ${item.kept} keep · dwell ${item.before.dwell.toFixed(1)}s → <b>${item.after.dwell.toFixed(1)}s</b> (+${item.abs}s · +${item.pct}%)</div>
      </div>
      <div class="reg-gal-actions">
        <button type="button" class="btn ghost sm" onclick="maximizeRectifiedCompare(${idx})">⛶ Maximize</button>
        <button type="button" class="btn ${markOn?'heal':'ghost'} sm" onclick="toggleRectifiedMarks(${idx})">${markOn?'◉ Changes marked — hide':'◎ Mark the changes'}</button>
        <button type="button" class="btn ghost sm" onclick="downloadRectifiedOne(${idx})">⬇ Download this slide</button>
      </div>
    </div>
    <div class="reg-gal-cmp">
      <div class="cmp" onclick="maximizeRectifiedCompare(${idx})" title="Click to maximize">
        <div class="cap">Before <b>${item.before.dwell.toFixed(1)}s</b>${markOn?' <em>problems</em>':''}</div>
        <div class="box">${beforeHtml}</div>
      </div>
      <div class="cmp" onclick="maximizeRectifiedCompare(${idx})" title="Click to maximize">
        <div class="cap">After rectify <b>${item.after.dwell.toFixed(1)}s</b>${markOn?' <em>fixed</em>':''}</div>
        <div class="box">${afterHtml}</div>
      </div>
    </div>
  </article>`;
}

function maximizeRectifiedCompare(idx){
  const key=ensureRegComparePack(idx);
  if(!key) return;
  openSlideCompare(key);
}

function toggleRectifiedMarks(idx){
  if(!regApplied||!regApplied[idx]) return;
  regApplied[idx].markOn=!regApplied[idx].markOn;
  const key=ensureRegComparePack(idx);
  if(key && compareStore[key]) compareStore[key].markOn=!!regApplied[idx].markOn;
  const row=document.getElementById('regGalRow'+idx);
  if(row) row.outerHTML=regAppliedRowHtml(regApplied[idx], idx);
  else renderRegAppliedGallery();
}

function rectifiedBrandFromAfter(after){
  const attainAvg=after.vals.reduce((sum,o)=>sum+attain(o.p,o.v),0)/after.vals.length;
  return {
    name: after.name + ' · Rectified',
    mol: after.mol||'',
    therapy: after.therapy||'Brand',
    q: Math.max(0.75, Math.min(0.98, attainAvg)),
    hue: after.hue||'#1f2a44',
    vals: after.vals
  };
}

function downloadRectifiedSample(){
  if(!regApplied||!regApplied.length){ toast('Apply recommended values first'); return; }
  const btn=document.getElementById('regDlAllBtn');
  if(btn){ btn.disabled=true; btn.textContent='⏳ Building .pptx…'; }
  try{
    const brands=regApplied.map(item=>toBrand(rectifiedBrandFromAfter(item.after)));
    const blob=buildPptx(brands);
    triggerDownload(blob, 'AestheticIQ_Rectified_'+brands.length+'brands.pptx');
    toast('Downloaded rectified sample · '+brands.length+' slides');
  }catch(err){
    console.error(err);
    toast('Download failed');
  }
  if(btn){ btn.disabled=false; btn.textContent='⬇ Download rectified sample (.pptx)'; }
}

function downloadRectifiedOne(idx){
  if(!regApplied||!regApplied[idx]) return;
  const item=regApplied[idx];
  if(item.after.imgURL){
    fetch(item.after.imgURL).then(r=>r.blob()).then(b=>{
      triggerDownload(b, safeName({name:item.name+'_rectified'})+'.png');
      toast('Downloaded '+item.name+' image');
    });
    return;
  }
  const blob=buildPptx([toBrand(rectifiedBrandFromAfter(item.after))]);
  triggerDownload(blob, safeName({name:item.name+'_rectified', therapy:item.therapy||'Brand'})+'.pptx');
  toast('Downloaded '+item.name+' · Rectified.pptx');
}
