/* AestheticIQ — Phase D harden
 * Editable compare tolerances, iteration linking, compare PDF export, optional API key.
 */
const TOL_STORE_KEY = 'aestheticiq_compare_tol';
const API_KEY_STORE = 'aestheticiq_api_key';

function loadCompareTolerances(){
  try{
    const raw = localStorage.getItem(TOL_STORE_KEY);
    if(!raw) return;
    const o = JSON.parse(raw);
    if(typeof o.yAfter==='number') COMPARE_TOL.yAfter = o.yAfter;
    if(typeof o.upliftAbs==='number') COMPARE_TOL.upliftAbs = o.upliftAbs;
    if(typeof o.upliftPct==='number') COMPARE_TOL.upliftPct = o.upliftPct;
  }catch(_e){}
}

function saveCompareTolerances(){
  localStorage.setItem(TOL_STORE_KEY, JSON.stringify({
    yAfter: COMPARE_TOL.yAfter,
    upliftAbs: COMPARE_TOL.upliftAbs,
    upliftPct: COMPARE_TOL.upliftPct
  }));
}

function syncTolInputsFromState(){
  const y = document.getElementById('tolYAfter');
  const a = document.getElementById('tolUpliftAbs');
  const p = document.getElementById('tolUpliftPct');
  if(y) y.value = String(COMPARE_TOL.yAfter);
  if(a) a.value = String(COMPARE_TOL.upliftAbs);
  if(p) p.value = String(COMPARE_TOL.upliftPct);
}

function applyCompareTolerancesFromUi(){
  const y = parseFloat(document.getElementById('tolYAfter')?.value);
  const a = parseFloat(document.getElementById('tolUpliftAbs')?.value);
  const p = parseFloat(document.getElementById('tolUpliftPct')?.value);
  if(!Number.isFinite(y) || y < 0){ toast('Y-after tolerance must be ≥ 0'); return; }
  if(!Number.isFinite(a) || a < 0){ toast('Uplift absolute tolerance must be ≥ 0'); return; }
  if(!Number.isFinite(p) || p < 0){ toast('Uplift % tolerance must be ≥ 0'); return; }
  COMPARE_TOL.yAfter = +y.toFixed(3);
  COMPARE_TOL.upliftAbs = +a.toFixed(3);
  COMPARE_TOL.upliftPct = +p.toFixed(3);
  saveCompareTolerances();
  if(reportSource==='compare' && typeof renderActiveReport==='function') renderActiveReport();
  toast('Tolerances updated · |ΔY| ≤ '+COMPARE_TOL.yAfter+'s');
}

function resetCompareTolerances(){
  COMPARE_TOL.yAfter = 0.1;
  COMPARE_TOL.upliftAbs = 0.1;
  COMPARE_TOL.upliftPct = 1;
  saveCompareTolerances();
  syncTolInputsFromState();
  if(reportSource==='compare' && typeof renderActiveReport==='function') renderActiveReport();
  toast('Tolerances reset to POC defaults');
}

/** Stamp both active reports onto one shared iteration (Phase D linking) */
function linkActiveReportsToIteration(forceNew){
  const j = activeReports.journey;
  const r = activeReports.regression;
  if(!j && !r){ toast('No reports to link'); return; }

  const sampleJ = j && j.sampleKey;
  const sampleR = r && r.sampleKey;
  if(sampleJ && sampleR && sampleJ !== sampleR){
    toast('Cannot link — Journey and Regression sample_key differ');
    return;
  }

  let id = currentIterationId
    || (j && j.iteration_id)
    || (r && r.iteration_id)
    || null;

  if(forceNew || !id){
    id = (typeof offlineNewId==='function') ? offlineNewId() : ('ITR-'+Date.now().toString(16));
  }

  currentIterationId = id;
  if(j) j.iteration_id = id;
  if(r) r.iteration_id = id;
  if(typeof syncPersistStatus==='function') syncPersistStatus();
  syncLinkStatus();
  toast('Linked to iteration · '+id);
  if(reportSource==='compare' && typeof renderActiveReport==='function') renderActiveReport();
}

function syncLinkStatus(){
  const el = document.getElementById('repLinkStatus');
  if(!el) return;
  const j = activeReports.journey;
  const r = activeReports.regression;
  if(!j || !r){
    el.textContent = 'Linking needs both Journey and Regression reports';
    el.dataset.state = 'idle';
    return;
  }
  const sameSample = !j.sampleKey || !r.sampleKey || j.sampleKey === r.sampleKey;
  const jId = j.iteration_id || null;
  const rId = r.iteration_id || null;
  if(!sameSample){
    el.textContent = 'Sample mismatch — re-run both paths on the same brand set before linking';
    el.dataset.state = 'bad';
    return;
  }
  if(jId && rId && jId === rId){
    el.textContent = 'Linked · both runs share '+jId;
    el.dataset.state = 'ok';
    return;
  }
  if(jId || rId){
    el.textContent = 'Unlinked · Journey '+(jId||'—')+' · Regression '+(rId||'—')+' · click Link to share one iteration';
    el.dataset.state = 'warn';
    return;
  }
  el.textContent = 'Not linked yet · Save or Link to assign a shared iteration ID';
  el.dataset.state = 'warn';
}

function getApiKey(){
  try{ return localStorage.getItem(API_KEY_STORE) || ''; }catch(_e){ return ''; }
}

function setApiKeyFromUi(){
  const input = document.getElementById('repApiKey');
  if(!input) return;
  const v = (input.value || '').trim();
  if(v) localStorage.setItem(API_KEY_STORE, v);
  else localStorage.removeItem(API_KEY_STORE);
  toast(v ? 'API key saved for report requests' : 'API key cleared');
  if(typeof probeReportApi==='function') probeReportApi();
}

/** Patch reportApi to attach X-API-Key when present */
(function patchReportApiAuth(){
  if(typeof reportApi !== 'function') return;
  const _api = reportApi;
  window.reportApi = async function(path, opts){
    const key = getApiKey();
    const next = Object.assign({}, opts || {});
    next.headers = Object.assign({}, (opts && opts.headers) || {});
    if(key) next.headers['X-API-Key'] = key;
    return _api(path, next);
  };
})();

function buildComparePdf(diff){
  if(!diff) throw new Error('No compare diff');
  const lines = [
    "Dr. Reddy's Laboratories  |  AestheticIQ",
    'Compare report — Journey vs Regression',
    '',
    diff.equivalent ? 'RESULT: Outputs equivalent' : 'RESULT: Differences found',
    diff.summary || '',
    currentIterationId ? ('Iteration: '+currentIterationId) : 'Iteration: (unsaved)',
    '',
    'Tolerances',
    '  |dY after| <= '+COMPARE_TOL.yAfter+'s',
    '  |d uplift abs| <= '+COMPARE_TOL.upliftAbs+'s',
    '  |d uplift %| <= '+COMPARE_TOL.upliftPct+'%',
    '  same healed principle indexes',
    '',
    'KPI side-by-side',
    '  Y before   J '+diff.kpi.before.j+'s   R '+diff.kpi.before.r+'s',
    '  Y after    J '+diff.kpi.after.j+'s   R '+diff.kpi.after.r+'s',
    '  Uplift     J '+(diff.kpi.abs.j>=0?'+':'')+diff.kpi.abs.j+'s (+'+diff.kpi.up.j+'%)   R '+(diff.kpi.abs.r>=0?'+':'')+diff.kpi.abs.r+'s (+'+diff.kpi.up.r+'%)',
    '  Pass       J '+diff.kpi.pass.j+'/10   R '+diff.kpi.pass.r+'/10',
    '',
    'Per-brand MATCH / DIFF  ('+diff.matchN+' MATCH · '+diff.diffN+' DIFF)',
    '----------------------------------------------'
  ];
  (diff.brands||[]).forEach(b=>{
    const yJ = b.yJ==null ? '—' : b.yJ+'s';
    const yR = b.yR==null ? '—' : b.yR+'s';
    const dY = b.dY==null ? '—' : ((b.dY>=0?'+':'')+b.dY+'s');
    const hJ = (typeof formatHealedIdx==='function') ? formatHealedIdx(b.healJ) : (b.healJ||[]).join(',');
    const hR = (typeof formatHealedIdx==='function') ? formatHealedIdx(b.healR) : (b.healR||[]).join(',');
    lines.push(b.name+'  '+yJ+' vs '+yR+'  dY '+dY+'  '+b.status);
    lines.push('   healed J: '+hJ+'  |  R: '+hR);
    if(b.reasons && b.reasons.length) lines.push('   reasons: '+b.reasons.join('; '));
  });
  lines.push('');
  lines.push("Confidential - Dr. Reddy's Laboratories · Phase D compare export");

  const esc=(t)=>String(t).replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  // Paginate roughly every 48 lines
  const pages=[];
  let buf=[];
  lines.forEach(ln=>{
    buf.push(ln);
    if(buf.length>=46){ pages.push(buf); buf=[]; }
  });
  if(buf.length) pages.push(buf);

  const fontObj = '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>';
  const pageObjs = [];
  const contentObjs = [];
  pages.forEach((pageLines)=>{
    let y=800;
    const content=['BT /F1 11 Tf 40 '+y+' Td'];
    pageLines.forEach((ln,i)=>{
      if(i===0) content.push('/F1 13 Tf ('+esc(ln)+') Tj');
      else if(i===1) content.push('0 -18 Td /F1 14 Tf ('+esc(ln)+') Tj');
      else content.push('0 -14 Td /F1 10 Tf ('+esc(ln)+') Tj');
    });
    content.push('ET');
    contentObjs.push(content.join('\n'));
  });

  // Build PDF with N pages
  const objs = [];
  // We'll assemble manually with correct object numbers
  // 1 Catalog, 2 Pages, 3..n+2 Page, then contents, then font
  const n = pages.length;
  const kids = [];
  for(let i=0;i<n;i++) kids.push((3+i)+' 0 R');
  objs.push('1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n');
  objs.push('2 0 obj<< /Type /Pages /Kids ['+kids.join(' ')+'] /Count '+n+' >>endobj\n');
  const contentStart = 3 + n;
  const fontId = contentStart + n;
  for(let i=0;i<n;i++){
    const contentId = contentStart + i;
    objs.push((3+i)+' 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents '+contentId+' 0 R /Resources << /Font << /F1 '+fontId+' 0 R >> >> >>endobj\n');
  }
  for(let i=0;i<n;i++){
    const stream = contentObjs[i];
    objs.push((contentStart+i)+' 0 obj<< /Length '+stream.length+' >>stream\n'+stream+'\nendstream\nendobj\n');
  }
  objs.push(fontId+' 0 obj'+fontObj+'endobj\n');

  let pdf = '%PDF-1.4\n';
  const offsets = [0];
  objs.forEach(o=>{ offsets.push(pdf.length); pdf += o; });
  const xref = pdf.length;
  pdf += 'xref\n0 '+(objs.length+1)+'\n';
  pdf += '0000000000 65535 f \n';
  for(let i=1;i<=objs.length;i++){
    pdf += String(offsets[i]).padStart(10,'0')+' 00000 n \n';
  }
  pdf += 'trailer<< /Size '+(objs.length+1)+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
  return new Blob([pdf], {type:'application/pdf'});
}

function downloadComparePdf(){
  const diff = typeof diffActiveReports==='function' ? diffActiveReports() : null;
  if(!diff){ toast('Load both Journey and Regression reports before exporting Compare'); return; }
  try{
    const stamp = new Date().toISOString().slice(0,10);
    const itr = currentIterationId ? ('_'+currentIterationId) : '';
    const base = 'AestheticIQ_Compare'+itr+'_'+stamp;
    if(typeof triggerDownload!=='function'){ toast('Download helper missing'); return; }
    triggerDownload(buildComparePdf(diff), base+'.pdf');
    toast('Downloaded compare PDF');
    const log = document.getElementById('cmpDlLog');
    if(log) log.textContent = 'Downloaded '+base+'.pdf · '+diff.matchN+' MATCH · '+diff.diffN+' DIFF';
  }catch(err){
    console.error(err);
    toast('Compare PDF export failed');
  }
}

/** Enhance compare warn with iteration link hints */
(function patchRenderCompareView(){
  if(typeof renderCompareView !== 'function') return;
  const _render = renderCompareView;
  window.renderCompareView = function(diff){
    _render(diff);
    syncTolInputsFromState();
    syncLinkStatus();
    const warn = document.getElementById('repCompareWarn');
    if(!warn || !diff) return;
    const j = activeReports.journey;
    const r = activeReports.regression;
    const jId = j && j.iteration_id;
    const rId = r && r.iteration_id;
    if(!diff.sampleMismatch && jId && rId && jId !== rId){
      warn.hidden = false;
      const existing = warn.innerHTML || '';
      if(!existing.includes('Iteration IDs differ')){
        warn.innerHTML = (existing ? existing+' ' : '') +
          '<b>Iteration IDs differ</b> ('+jId+' vs '+rId+'). Use <b>Link reports</b> so Compare is unambiguous.';
      }
    }
  };
})();

// Auto-link regression to journey iteration when sample matches (on save path)
(function patchSaveLinking(){
  if(typeof saveActiveReportIteration !== 'function') return;
  const _save = saveActiveReportIteration;
  window.saveActiveReportIteration = async function(){
    const j = activeReports.journey;
    const r = activeReports.regression;
    if(j && r && j.sampleKey && r.sampleKey && j.sampleKey === r.sampleKey){
      const shared = currentIterationId || j.iteration_id || r.iteration_id;
      if(shared){
        currentIterationId = shared;
        j.iteration_id = shared;
        r.iteration_id = shared;
      }
    }
    const result = await _save.apply(this, arguments);
    syncLinkStatus();
    return result;
  };
})();

// Keep link chrome in sync with persist status updates
(function patchPersistStatus(){
  if(typeof syncPersistStatus !== 'function') return;
  const _sync = syncPersistStatus;
  window.syncPersistStatus = function(){
    _sync.apply(this, arguments);
    syncLinkStatus();
  };
})();

loadCompareTolerances();
if(typeof document !== 'undefined'){
  document.addEventListener('DOMContentLoaded', ()=>{
    syncTolInputsFromState();
    syncLinkStatus();
    const keyInput = document.getElementById('repApiKey');
    if(keyInput) keyInput.value = getApiKey();
  });
  setTimeout(()=>{
    syncTolInputsFromState();
    syncLinkStatus();
    const keyInput = document.getElementById('repApiKey');
    if(keyInput && !keyInput.value) keyInput.value = getApiKey();
  }, 500);
}
