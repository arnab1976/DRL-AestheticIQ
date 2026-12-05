/* AestheticIQ — Canonical dual-source executive report (Phase A)
 * Journey (10-step) and Regression Apply both normalize into the same schema.
 * Report page tabs switch which report is shown / downloaded.
 */
const activeReports = { journey: null, regression: null };
let reportSource = 'journey'; // 'journey' | 'regression' | 'compare'

/** POC tolerances for Journey vs Regression equivalence */
const COMPARE_TOL = { yAfter: 0.1, upliftAbs: 0.1, upliftPct: 1 };

function sampleKeyFromSlides(slides){
  return (slides||[]).map(s=>s.id+':'+s.name).join('|') || 'empty';
}

function valsToWork(vals){
  return (vals||[]).map((o,i)=>({pi:i, v:o.v}));
}

function passCountFromVals(vals){
  return (vals||[]).filter(o=>passes(o.p, o.v)).length;
}

function slideFromVals(meta, vals, highlight){
  return {
    name: meta.name,
    therapy: meta.therapy||'',
    mol: meta.mol||'',
    hue: meta.hue||'#1f2a44',
    q: typeof meta.q==='number' ? meta.q : 0.6,
    vals: (vals||[]).map(o=>({p:o.p, v:o.v})),
    highlight: highlight||''
  };
}

function reportModelSnapshot(){
  if(activeDwellModel){
    return {
      source: activeDwellModel.source||'fitted',
      b0: activeDwellModel.b0,
      b: (activeDwellModel.b||[]).slice(),
      n: activeDwellModel.n||null
    };
  }
  const d=typeof defaultDwellModel==='function' ? defaultDwellModel() : null;
  return d ? {source:d.source||'priority-weight', b0:d.b0, b:(d.b||[]).slice(), n:null} : null;
}

/** Normalize finished 10-step engine run → canonical report */
function buildJourneyReport(){
  if(!eng || !eng.rows || !eng.finished) return null;
  const rows=eng.rows;
  const n=rows.length;
  const before=+(rows.reduce((s,r)=>s+r.beforeDwell,0)/n).toFixed(1);
  const after=+(rows.reduce((s,r)=>s+r.afterDwell,0)/n).toFixed(1);
  const pass=+(rows.reduce((s,r)=>s+r.afterPass,0)/n).toFixed(1);
  const abs=+(after-before).toFixed(1);
  const up=before>0?Math.round((after-before)/before*100):0;
  const healedSteps=(eng.results||[]).filter(r=>r.healed).length;
  const brands=rows.map(r=>{
    const beforeVals=(r.beforeWork||[]).map(w=>({p:P[w.pi], v:w.v}));
    const afterVals=(r.afterWork||[]).map(w=>({p:P[w.pi], v:w.v}));
    return {
      id:r.id||null,
      name:r.name,
      therapy:r.therapy||'',
      mol:r.mol||'',
      hue:r.hue||'#1f2a44',
      beforePass:r.beforePass,
      afterPass:r.afterPass,
      beforeDwell:r.beforeDwell,
      afterDwell:r.afterDwell,
      upliftAbs:r.upliftAbs,
      uplift:r.uplift,
      beforeVals,
      afterVals,
      healed: beforeVals.filter((o,i)=>afterVals[i] && o.v!==afterVals[i].v).length,
      kept: beforeVals.filter((o,i)=>afterVals[i] && o.v===afterVals[i].v).length
    };
  });
  const principles=(eng.results||[]).map((r,i)=>{
    const p=P[i];
    const measured=r.batch
      ? (r.measured===0?'all on target':r.measured+' of '+eng.n+' needed action')
      : (typeof r.measured==='number'?r.measured+p.unit:r.measured);
    return {
      i, k:p.k, pr:p.pr, tgt:p.tgt, eng:p.eng,
      status: r.healed ? 'UPDATED' : 'PASS',
      measured,
      updatedTo: r.healed ? (p.good+p.unit) : '—'
    };
  });
  const report={
    source:'journey',
    iteration_id: (typeof currentIterationId!=='undefined' && currentIterationId) || null,
    scope: typeof auditScope!=='undefined' ? auditScope : (eng.mode==='batch'?eng.n:'one'),
    sampleKey: sampleKeyFromSlides(brands.map(b=>({id:b.id, name:b.name}))),
    createdAt: new Date().toISOString(),
    model: reportModelSnapshot(),
    mode: eng.mode,
    who: eng.mode==='batch'?('the '+n+'-brand sample'):((eng.base&&eng.base.name)||'this slide'),
    kpis:{ n, before, after, pass, abs, up, healedSteps },
    brands,
    principles,
    galleryCaption:'After 10 steps'
  };
  activeReports.journey=report;
  return report;
}

/** Normalize Regression Apply gallery → canonical report */
function buildRegressionReport(){
  if(!regApplied || !regApplied.length) return null;
  const items=regApplied;
  const n=items.length;
  const before=+(items.reduce((s,r)=>s+r.before.dwell,0)/n).toFixed(1);
  const after=+(items.reduce((s,r)=>s+r.after.dwell,0)/n).toFixed(1);
  const pass=+(items.reduce((s,r)=>s+passCountFromVals(r.after.vals),0)/n).toFixed(1);
  const abs=+(after-before).toFixed(1);
  const up=before>0?Math.round((after-before)/before*100):0;
  const healedSteps=items.reduce((s,r)=>s+r.healed,0);
  const brands=items.map(r=>({
    id:r.id,
    name:r.name,
    therapy:r.therapy||'',
    mol:r.after.mol||r.before.mol||'',
    hue:r.after.hue||r.before.hue||'#1f2a44',
    beforePass: passCountFromVals(r.before.vals),
    afterPass: passCountFromVals(r.after.vals),
    beforeDwell: r.before.dwell,
    afterDwell: r.after.dwell,
    upliftAbs: r.abs,
    uplift: r.pct,
    beforeVals: r.before.vals.map(o=>({p:o.p, v:o.v})),
    afterVals: r.after.vals.map(o=>({p:o.p, v:o.v})),
    healed: r.healed,
    kept: r.kept
  }));
  // Aggregate principle heal frequency across sample
  const principles=P.map((p,i)=>{
    let need=0;
    items.forEach(it=>{ if(it.rec && it.rec[i] && it.rec[i].action==='heal') need++; });
    return {
      i, k:p.k, pr:p.pr, tgt:p.tgt, eng:p.eng,
      status: need ? 'UPDATED' : 'PASS',
      measured: need ? (need+' of '+n+' healed') : 'all on target',
      updatedTo: need ? (p.good+p.unit) : '—'
    };
  });
  const report={
    source:'regression',
    iteration_id: (typeof currentIterationId!=='undefined' && currentIterationId) || null,
    scope: typeof auditScope!=='undefined' ? auditScope : n,
    sampleKey: sampleKeyFromSlides(brands.map(b=>({id:b.id, name:b.name}))),
    createdAt: new Date().toISOString(),
    model: reportModelSnapshot(),
    mode: n>1 ? 'batch' : 'one',
    who: n>1 ? ('the '+n+'-brand sample') : (brands[0]&&brands[0].name)||'this slide',
    kpis:{ n, before, after, pass, abs, up, healedSteps },
    brands,
    principles,
    galleryCaption:'After regression rectify'
  };
  activeReports.regression=report;
  return report;
}

function getActiveReport(){
  if(reportSource==='compare') return null;
  return activeReports[reportSource]||null;
}

function healedPrincipleIndexes(brand){
  const idxs=[];
  (brand.beforeVals||[]).forEach((o,i)=>{
    const a=brand.afterVals && brand.afterVals[i];
    if(a && Number(o.v)!==Number(a.v)) idxs.push(i);
  });
  return idxs;
}

function brandKey(b){
  return (b && (b.id!=null ? String(b.id) : null)) || (b && b.name) || '';
}

function sameIndexSet(a, b){
  if(a.length!==b.length) return false;
  const sa=a.slice().sort((x,y)=>x-y);
  const sb=b.slice().sort((x,y)=>x-y);
  return sa.every((v,i)=>v===sb[i]);
}

function formatHealedIdx(idxs){
  if(!idxs || !idxs.length) return 'none';
  return idxs.map(i=>'P'+(i+1)).join(', ');
}

/** Diff Journey vs Regression reports in-browser (Phase B — no DB) */
function diffActiveReports(){
  const j=activeReports.journey;
  const r=activeReports.regression;
  if(!j || !r) return null;

  const sampleMismatch = !!(j.sampleKey && r.sampleKey && j.sampleKey!==r.sampleKey);
  const kj=j.kpis, kr=r.kpis;
  const kpi={
    before:{j:kj.before, r:kr.before, d:+(kr.before-kj.before).toFixed(2)},
    after:{j:kj.after, r:kr.after, d:+(kr.after-kj.after).toFixed(2)},
    abs:{j:kj.abs, r:kr.abs, d:+(kr.abs-kj.abs).toFixed(2)},
    up:{j:kj.up, r:kr.up, d:kr.up-kj.up},
    pass:{j:kj.pass, r:kr.pass, d:+(kr.pass-kj.pass).toFixed(2)}
  };

  const byR={};
  (r.brands||[]).forEach(b=>{ byR[brandKey(b)]=b; });
  const seen=new Set();
  const brands=[];
  (j.brands||[]).forEach(bj=>{
    const key=brandKey(bj);
    seen.add(key);
    const br=byR[key];
    const healJ=healedPrincipleIndexes(bj);
    const healR=br ? healedPrincipleIndexes(br) : [];
    const yJ=bj.afterDwell, yR=br ? br.afterDwell : null;
    const reasons=[];
    if(!br) reasons.push('missing on Regression');
    else{
      if(Math.abs(yJ-yR)>COMPARE_TOL.yAfter) reasons.push('|ΔY after| > '+COMPARE_TOL.yAfter+'s');
      if(!sameIndexSet(healJ, healR)) reasons.push('healed principles differ');
    }
    const status=reasons.length ? 'DIFF' : 'MATCH';
    brands.push({
      key, name:bj.name, therapy:bj.therapy||'',
      yJ, yR, dY: br!=null ? +(yR-yJ).toFixed(2) : null,
      healJ, healR, status, reasons
    });
  });
  (r.brands||[]).forEach(br=>{
    const key=brandKey(br);
    if(seen.has(key)) return;
    brands.push({
      key, name:br.name, therapy:br.therapy||'',
      yJ:null, yR:br.afterDwell, dY:null,
      healJ:[], healR:healedPrincipleIndexes(br),
      status:'DIFF', reasons:['missing on Journey']
    });
  });

  const matchN=brands.filter(b=>b.status==='MATCH').length;
  const diffN=brands.length-matchN;
  const kpiOk=
    Math.abs(kpi.after.d)<=COMPARE_TOL.yAfter &&
    Math.abs(kpi.abs.d)<=COMPARE_TOL.upliftAbs &&
    Math.abs(kpi.up.d)<=COMPARE_TOL.upliftPct;
  const equivalent = !sampleMismatch && diffN===0 && kpiOk;

  return {
    equivalent, sampleMismatch,
    sampleKeyJ:j.sampleKey, sampleKeyR:r.sampleKey,
    kpi, brands, matchN, diffN,
    who:j.who||r.who,
    n: Math.max(kj.n||0, kr.n||0),
    summary: equivalent
      ? 'Outputs equivalent — Regression Apply matches the 10-step journey heal within POC tolerances.'
      : (sampleMismatch
        ? 'Sample mismatch — reload the same brand set before comparing.'
        : (diffN
          ? diffN+' of '+brands.length+' brand'+(brands.length===1?'':'s')+' differ beyond tolerances.'
          : 'Aggregate KPIs differ beyond tolerances (|ΔY after| ≤ '+COMPARE_TOL.yAfter+'s, |Δ uplift| ≤ '+COMPARE_TOL.upliftAbs+'s / '+COMPARE_TOL.upliftPct+'%).'))
  };
}

/** Back-compat shape for PPTX/DOCX/PDF exports */
function execSummary(){
  const rep=getActiveReport();
  if(!rep){
    // Fallback: try building journey if engine finished
    if(eng && eng.finished && eng.rows) return execSummaryFromReport(buildJourneyReport());
    return null;
  }
  return execSummaryFromReport(rep);
}

function execSummaryFromReport(rep){
  if(!rep) return null;
  const k=rep.kpis;
  return {
    n:k.n,
    before:k.before,
    after:k.after,
    pass:k.pass,
    abs:k.abs,
    up:k.up,
    healedSteps:k.healedSteps,
    mode:rep.mode,
    source:rep.source,
    who:rep.who,
    rows: rep.brands.map(b=>({
      id:b.id, name:b.name, therapy:b.therapy, mol:b.mol, hue:b.hue,
      beforePass:b.beforePass, afterPass:b.afterPass,
      beforeDwell:b.beforeDwell, afterDwell:b.afterDwell,
      upliftAbs:b.upliftAbs, uplift:b.uplift,
      beforeWork: valsToWork(b.beforeVals),
      afterWork: valsToWork(b.afterVals)
    }))
  };
}

function setReportSource(src){
  if(src!=='journey' && src!=='regression' && src!=='compare') return;
  if(src==='compare' && !(activeReports.journey && activeReports.regression)){
    toast('Load both Journey and Regression reports before Compare');
    return;
  }
  reportSource=src;
  document.querySelectorAll('.rep-source-tab').forEach(btn=>{
    btn.classList.toggle('on', btn.dataset.repSrc===src);
  });
  renderActiveReport();
}

function openReportSource(src){
  if(src==='journey'){
    if(!activeReports.journey){
      if(eng && eng.finished) buildJourneyReport();
      else { toast('Finish the 10-step audit first (Next output)'); return; }
    }
  }else if(src==='regression'){
    if(!activeReports.regression){
      if(typeof regApplied!=='undefined' && regApplied && regApplied.length) buildRegressionReport();
      else { toast('Apply recommended values on Run regression first'); return; }
    }
  }else if(src==='compare'){
    if(eng && eng.finished && !activeReports.journey) buildJourneyReport();
    if(typeof regApplied!=='undefined' && regApplied && regApplied.length && !activeReports.regression) buildRegressionReport();
    if(!(activeReports.journey && activeReports.regression)){
      toast('Need both Journey (Next output) and Regression (Apply) reports to compare');
      return;
    }
  }
  setReportSource(src);
  go('report');
}

function renderActiveReport(){
  const empty=document.getElementById('repEmptyState');
  const body=document.getElementById('repBody');
  const cmp=document.getElementById('repCompareBody');
  syncReportTabs();

  if(reportSource==='compare'){
    const diff=diffActiveReports();
    if(!diff){
      if(empty) empty.hidden=false;
      if(body) body.hidden=true;
      if(cmp) cmp.hidden=true;
      return;
    }
    if(empty) empty.hidden=true;
    if(body) body.hidden=true;
    if(cmp) cmp.hidden=false;
    renderCompareView(diff);
    return;
  }

  if(cmp) cmp.hidden=true;
  const rep=getActiveReport();
  if(!rep){
    if(empty) empty.hidden=false;
    if(body) body.hidden=true;
    const meta=document.getElementById('execMeta');
    if(meta) meta.innerHTML='Generate a report from the <b>10-step journey</b> (Next output) or from <b>Regression</b> (Apply recommended values), then open this page. Use <b>Compare</b> when both are ready.';
    return;
  }
  if(empty) empty.hidden=true;
  if(body) body.hidden=false;
  buildReportFromCanonical(rep);
}

function renderCompareView(diff){
  const ey=document.getElementById('repEy');
  if(ey) ey.textContent='Compare · Journey vs Regression';
  const sub=document.getElementById('repSub');
  if(sub) sub.textContent='In-browser diff of the two heal paths on the same sample — MATCH when Y after and healed principles agree within POC tolerances.';

  const meta=document.getElementById('execMeta');
  if(meta){
    meta.innerHTML=`<b>Dr. Reddy's Laboratories</b> · AestheticIQ · <b>Compare</b> · ${diff.n} brand${diff.n===1?'':'s'} · ${diff.matchN} MATCH · ${diff.diffN} DIFF`;
  }

  const equiv=document.getElementById('repCompareEquiv');
  if(equiv){
    equiv.innerHTML = diff.equivalent
      ? '<span class="pill pass">Outputs equivalent</span>'
      : '<span class="pill warn">Differences found</span>';
  }
  const summary=document.getElementById('repCompareSummary');
  if(summary) summary.textContent=diff.summary;

  const warn=document.getElementById('repCompareWarn');
  if(warn){
    if(diff.sampleMismatch){
      warn.hidden=false;
      warn.innerHTML='<b>Sample mismatch.</b> Journey and Regression were built from different brand sets. Reload the same sample, re-run both paths, then compare again.';
    }else{
      warn.hidden=true;
      warn.textContent='';
    }
  }

  const set=(id,txt)=>{const el=document.getElementById(id); if(el) el.textContent=txt;};
  const kj=diff.kpi;
  set('cmpJBefore', kj.before.j+'s');
  set('cmpJAfter', kj.after.j+'s');
  set('cmpJUplift', (kj.abs.j>=0?'+':'')+kj.abs.j+'s · +'+kj.up.j+'%');
  set('cmpJPass', kj.pass.j+' / 10');
  set('cmpRBefore', kj.before.r+'s');
  set('cmpRAfter', kj.after.r+'s');
  set('cmpRUplift', (kj.abs.r>=0?'+':'')+kj.abs.r+'s · +'+kj.up.r+'%');
  set('cmpRPass', kj.pass.r+' / 10');

  const tb=document.querySelector('#repCompareTable tbody');
  if(tb){
    tb.innerHTML='';
    diff.brands.forEach(row=>{
      const tr=document.createElement('tr');
      tr.className = row.status==='MATCH' ? 'match-row' : 'diff-row';
      const yJ = row.yJ==null ? '—' : row.yJ+'s';
      const yR = row.yR==null ? '—' : row.yR+'s';
      const dY = row.dY==null ? '—' : ((row.dY>=0?'+':'')+row.dY+'s');
      const statusPill = row.status==='MATCH'
        ? '<span class="pill pass">MATCH</span>'
        : '<span class="pill warn" title="'+(row.reasons||[]).join('; ')+'">DIFF</span>';
      tr.innerHTML=`<td><b>${row.name}</b>${row.therapy?' <span style="color:var(--grey);font-size:11px">'+row.therapy+'</span>':''}</td>
        <td>${yJ}</td><td>${yR}</td>
        <td style="font-weight:700;color:${row.status==='MATCH'?'var(--good)':'var(--accent)'}">${dY}</td>
        <td style="font-size:12px">${formatHealedIdx(row.healJ)}</td>
        <td style="font-size:12px">${formatHealedIdx(row.healR)}</td>
        <td>${statusPill}</td>`;
      tb.appendChild(tr);
    });
  }

  const tol=document.getElementById('repCompareTol');
  if(tol){
    tol.textContent='Tolerances · |ΔY after| ≤ '+COMPARE_TOL.yAfter+'s · same healed indexes · |Δ avg uplift| ≤ '+COMPARE_TOL.upliftAbs+'s / '+COMPARE_TOL.upliftPct+'% · '+diff.matchN+' MATCH · '+diff.diffN+' DIFF';
  }
}

function syncReportTabs(){
  const j=!!activeReports.journey;
  const r=!!activeReports.regression;
  const both=j && r;
  const jTab=document.querySelector('.rep-source-tab[data-rep-src="journey"]');
  const rTab=document.querySelector('.rep-source-tab[data-rep-src="regression"]');
  const cTab=document.querySelector('.rep-source-tab[data-rep-src="compare"]');
  if(jTab){
    jTab.disabled=!j && !(eng && eng.finished);
    jTab.classList.toggle('ready', j);
  }
  if(rTab){
    rTab.disabled=!r && !(typeof regApplied!=='undefined' && regApplied && regApplied.length);
    rTab.classList.toggle('ready', r);
  }
  if(cTab){
    cTab.disabled=!both;
    cTab.classList.toggle('ready', both);
  }
  document.querySelectorAll('.rep-source-tab').forEach(btn=>{
    btn.classList.toggle('on', btn.dataset.repSrc===reportSource);
  });
  const badge=document.getElementById('repSourceBadge');
  if(badge){
    badge.textContent = reportSource==='journey' ? 'Source · 10-step journey'
      : reportSource==='regression' ? 'Source · Regression'
      : 'Source · Compare';
    badge.dataset.src=reportSource;
  }
}

function buildReportFromCanonical(rep){
  const k=rep.kpis;
  const score=Math.round((k.pass/10)*100);
  const ring=document.getElementById('repRing');
  if(ring) ring.style.strokeDashoffset=314-(314*score/100);
  const set=(id,txt)=>{const el=document.getElementById(id); if(el) el.textContent=txt;};
  set('repRingTxt', String(score));
  set('kpiN', String(k.n));
  set('repPass', k.pass+' / 10');
  set('repBefore', k.before+'s');
  set('repAfter', k.after+'s');
  set('repUplift', (k.abs>=0?'+':'')+k.abs+'s · +'+k.up+'%');

  const ey=document.getElementById('repEy');
  if(ey) ey.textContent = rep.source==='journey' ? 'Step journeys · Report' : 'Regression · Report';
  const sub=document.getElementById('repSub');
  if(sub){
    sub.textContent = rep.source==='journey'
      ? 'Board-ready view after the 10-step aesthetic audit — branded downloads for leadership.'
      : 'Board-ready view after Regression Apply (same heal rule as the journey) — branded downloads for leadership.';
  }

  const verdict=document.getElementById('repVerdict');
  if(verdict){
    const label=rep.source==='journey'?'10-step journey':'Regression Apply';
    verdict.innerHTML = k.up>0
      ? `<span class="pill pass">H₁ supported</span> <b>${label}</b> raised predicted dwell-time for <b>${rep.who}</b> from <b>${k.before}s</b> to <b>${k.after}s</b> (<b>+${k.abs}s · +${k.up}%</b>). ${k.healedSteps} principle update${k.healedSteps===1?'':'s'} across the sample.`
      : `<span class="pill warn">Already strong</span> <b>${label}</b>: ${rep.who} was near-compliant; dwell-time held at <b>${k.after}s</b>.`;
  }

  const meta=document.getElementById('execMeta');
  if(meta){
    const when=new Date(rep.createdAt||Date.now()).toLocaleString();
    const srcLabel=rep.source==='journey'?'10-step journey':'Regression Apply';
    meta.innerHTML=`<b>Dr. Reddy's Laboratories</b> · AestheticIQ · <b>${srcLabel}</b> · ${k.n} brand${k.n===1?'':'s'} · generated ${when}`;
  }

  const batchCard=document.getElementById('batchCard');
  if(batchCard){
    batchCard.style.display='block';
    set('batchTitle', k.n+'-brand executive scorecard');
    const bd=document.getElementById('batchDesc');
    if(bd) bd.textContent=rep.source==='journey'
      ? 'One row per brand after all 10 steps.'
      : 'One row per brand after Regression Apply (fail→good, pass→keep).';
    set('repDetailTitle', rep.source==='journey' ? 'Per-principle audit result' : 'Per-principle heal summary (regression)');
    const bb=document.querySelector('#batchTable tbody');
    if(bb){
      bb.innerHTML='';
      rep.brands.forEach(r=>{
        const tr=document.createElement('tr');
        tr.innerHTML=`<td><b>${r.name}</b></td><td>${r.therapy||'—'}</td><td>${r.beforePass}/10</td><td>${r.beforeDwell}s</td><td>${r.afterPass}/10</td><td>${r.afterDwell}s</td><td style="color:var(--good);font-weight:700">${r.upliftAbs>=0?'+':''}${r.upliftAbs}s</td><td style="color:var(--accent);font-weight:700">+${r.uplift}%</td>`;
        bb.appendChild(tr);
      });
    }
  }

  const gallery=document.getElementById('execGallery');
  const galDesc=document.getElementById('repGalleryDesc');
  if(galDesc){
    galDesc.textContent = rep.source==='journey'
      ? 'Visual comparison for each brand after all 10 recommended-action steps.'
      : 'Visual comparison for each brand after Regression Apply rectification.';
  }
  if(gallery){
    gallery.innerHTML=rep.brands.map(r=>{
      const metaB={name:r.name, therapy:r.therapy||'', mol:r.mol||'', hue:r.hue||'#1f2a44', q:0.55};
      const beforeSlide=slideFromVals(metaB, r.beforeVals||[], 'Before');
      const afterSlide=slideFromVals(metaB, r.afterVals||[], rep.galleryCaption||'After');
      return `<div class="exec-pair">
        <div class="exec-pair-head"><b>${r.name}</b><span>${r.therapy||''}</span><span class="up">${r.beforeDwell}s → ${r.afterDwell}s · ${r.upliftAbs>=0?'+':''}${r.upliftAbs}s · +${r.uplift}%</span></div>
        <div class="exec-pair-slides">
          <div class="cmp"><div class="cap">Before</div><div class="box">${slideHTML(beforeSlide)}</div></div>
          <div class="cmp"><div class="cap">${rep.galleryCaption||'After'}</div><div class="box">${slideHTML(afterSlide)}</div></div>
        </div>
      </div>`;
    }).join('');
  }

  const tb=document.querySelector('#repTable tbody');
  if(tb){
    tb.innerHTML='';
    (rep.principles||[]).forEach(row=>{
      const tr=document.createElement('tr');
      tr.innerHTML=`<td>${row.i+1}</td><td><b>${row.k}</b> <span style="color:var(--grey);font-size:11px">${row.pr}</span></td><td>${row.measured}</td><td>${row.tgt}</td><td style="font-size:12px">${row.eng}</td>
        <td>${row.status==='UPDATED'?'<span class="pill heal">UPDATED</span>':'<span class="pill pass">PASS</span>'}</td>
        <td>${row.status==='UPDATED'?('<b style="color:var(--heal)">'+row.updatedTo+'</b>'):'—'}</td>`;
      tb.appendChild(tr);
    });
  }

  const log=document.getElementById('execDlLog');
  if(log) log.textContent='Downloads use the active '+ (rep.source==='journey'?'10-step journey':'Regression') +' report.';
}

/** Called when navigating to report */
function refreshReportView(){
  // Rebuild from live state if available but not yet snapshotted
  if(eng && eng.finished && eng.rows && !activeReports.journey) buildJourneyReport();
  if(typeof regApplied!=='undefined' && regApplied && regApplied.length && !activeReports.regression) buildRegressionReport();
  // Prefer a source that has data
  if(reportSource==='compare' && !(activeReports.journey && activeReports.regression)){
    reportSource = activeReports.regression ? 'regression' : (activeReports.journey ? 'journey' : 'journey');
  }
  if(reportSource==='journey' && !activeReports.journey && activeReports.regression) reportSource='regression';
  if(reportSource==='regression' && !activeReports.regression && activeReports.journey) reportSource='journey';
  renderActiveReport();
}
