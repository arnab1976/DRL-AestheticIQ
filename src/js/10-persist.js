/* AestheticIQ — Phase C report persistence (API + localStorage fallback)
 * Save / Load iterations for Journey + Regression canonical reports.
 */
const REPORT_API_BASE = (typeof localStorage !== 'undefined' && localStorage.getItem('aestheticiq_api'))
  || (typeof window !== 'undefined' && window.AESTHETICIQ_API)
  || 'http://localhost:8000';

const OFFLINE_ITERS_KEY = 'aestheticiq_report_iterations';
let currentIterationId = null;
let reportApiOnline = null; // null unknown | true | false

function sanitizeReportPayload(rep){
  if(!rep) return null;
  return JSON.parse(JSON.stringify(rep, (k, v)=>{
    if(v && typeof v==='object' && !Array.isArray(v) && 'good' in v && 'tgt' in v && 'k' in v){
      return {k:v.k, pr:v.pr, unit:v.unit, tgt:v.tgt, eng:v.eng, invert:!!v.invert};
    }
    return v;
  }));
}

async function reportApi(path, opts){
  const url = REPORT_API_BASE.replace(/\/$/,'') + path;
  const res = await fetch(url, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts && opts.headers || {})
    }
  });
  if(!res.ok){
    let detail = res.statusText;
    try{
      const j = await res.json();
      detail = j.detail || JSON.stringify(j);
    }catch(_e){}
    throw new Error(typeof detail==='string' ? detail : JSON.stringify(detail));
  }
  if(res.status===204) return null;
  return res.json();
}

async function probeReportApi(){
  try{
    const h = await reportApi('/health', {method:'GET', headers:{}});
    reportApiOnline = !!(h && h.status==='ok');
  }catch(_e){
    reportApiOnline = false;
  }
  syncPersistStatus();
  return reportApiOnline;
}

function offlineStoreRead(){
  try{
    return JSON.parse(localStorage.getItem(OFFLINE_ITERS_KEY) || '{}') || {};
  }catch(_e){ return {}; }
}

function offlineStoreWrite(store){
  localStorage.setItem(OFFLINE_ITERS_KEY, JSON.stringify(store));
}

function offlineNewId(){
  const d = new Date();
  const pad = n=>String(n).padStart(2,'0');
  const stamp = d.getFullYear()+pad(d.getMonth()+1)+pad(d.getDate())+'-'+pad(d.getHours())+pad(d.getMinutes())+pad(d.getSeconds());
  return 'ITR-'+stamp+'-'+Math.random().toString(16).slice(2,6);
}

function offlineListIterations(){
  const store = offlineStoreRead();
  return Object.values(store)
    .map(it=>({
      iteration_id: it.iteration_id,
      sample_key: it.sample_key||'',
      scope: it.scope||'',
      brand_count: it.brand_count||0,
      label: it.label||null,
      created_at: it.created_at,
      sources: Object.keys(it.runs||{})
    }))
    .sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
}

function offlineGetIteration(id){
  const it = offlineStoreRead()[id];
  if(!it) throw new Error('Iteration '+id+' not found (offline draft)');
  const runs = {};
  Object.keys(it.runs||{}).forEach(src=>{
    const r = it.runs[src];
    runs[src] = {
      id: r.id||0,
      iteration_id: id,
      source: src,
      kpis: r.kpis||{},
      payload: r.payload||{},
      created_at: r.created_at||it.created_at
    };
  });
  return {
    iteration: {
      iteration_id: it.iteration_id,
      sample_key: it.sample_key||'',
      scope: it.scope||'',
      brand_count: it.brand_count||0,
      label: it.label||null,
      created_at: it.created_at,
      sources: Object.keys(it.runs||{})
    },
    runs
  };
}

function offlineUpsertRun({iteration_id, source, payload, label}){
  const store = offlineStoreRead();
  let id = iteration_id;
  let created = false;
  if(!id || !store[id]){
    id = id || offlineNewId();
    store[id] = {
      iteration_id: id,
      sample_key: payload.sampleKey||'',
      scope: String(payload.scope||''),
      brand_count: (payload.kpis&&payload.kpis.n)||(payload.brands||[]).length||0,
      label: label||null,
      created_at: new Date().toISOString(),
      runs: {}
    };
    created = true;
  }
  const it = store[id];
  if(label && !it.label) it.label = label;
  if(payload.sampleKey && !it.sample_key) it.sample_key = payload.sampleKey;
  it.runs[source] = {
    id: Date.now(),
    kpis: payload.kpis||{},
    payload,
    created_at: new Date().toISOString()
  };
  offlineStoreWrite(store);
  return {created_iteration: created, iteration_id: id, run: it.runs[source], offline: true};
}

function syncPersistStatus(){
  const el = document.getElementById('repPersistStatus');
  if(!el) return;
  const mode = reportApiOnline===true ? 'API · connected'
    : reportApiOnline===false ? 'Offline draft · localStorage'
    : 'Checking API…';
  el.textContent = mode + (currentIterationId ? ' · '+currentIterationId : '');
  el.dataset.mode = reportApiOnline===true ? 'api' : (reportApiOnline===false ? 'offline' : 'pending');
  const idEl = document.getElementById('repIterationId');
  if(idEl) idEl.textContent = currentIterationId || '—';
  const saveBtn = document.getElementById('repSaveBtn');
  if(saveBtn){
    const has = reportSource==='compare'
      ? !!(activeReports.journey || activeReports.regression)
      : !!getActiveReport();
    saveBtn.disabled = !has;
  }
}

/** Save active source (or both if Compare) into current / new iteration */
async function saveActiveReportIteration(){
  const labelInput = document.getElementById('repIterationLabel');
  const label = labelInput && labelInput.value ? labelInput.value.trim() : null;

  const sources = reportSource==='compare'
    ? ['journey','regression'].filter(s=>activeReports[s])
    : (reportSource==='journey' || reportSource==='regression')
      ? [reportSource]
      : [];

  if(!sources.length){
    toast('Nothing to save — open a Journey or Regression report first');
    return;
  }

  if(reportApiOnline===null) await probeReportApi();

  try{
    let lastId = currentIterationId;
    for(const src of sources){
      const payload = sanitizeReportPayload(activeReports[src]);
      if(!payload) continue;
      payload.iteration_id = lastId || payload.iteration_id || null;
      let result;
      if(reportApiOnline){
        result = await reportApi('/reports/runs', {
          method:'POST',
          body: JSON.stringify({
            iteration_id: lastId || null,
            source: src,
            payload,
            label
          })
        });
      }else{
        result = offlineUpsertRun({
          iteration_id: lastId || null,
          source: src,
          payload,
          label
        });
      }
      lastId = result.iteration_id;
      if(activeReports[src]) activeReports[src].iteration_id = lastId;
    }
    currentIterationId = lastId;
    syncPersistStatus();
    toast((reportApiOnline?'Saved':'Offline draft saved')+' · '+lastId+(sources.length>1?' ('+sources.join(' + ')+')':''));
    refreshIterationListSilent();
  }catch(err){
    console.error(err);
    // Fallback once to offline if API fails mid-save
    if(reportApiOnline){
      reportApiOnline = false;
      syncPersistStatus();
      toast('API unavailable — retrying as offline draft');
      return saveActiveReportIteration();
    }
    toast('Save failed: '+(err.message||err));
  }
}

async function startNewIteration(){
  const labelInput = document.getElementById('repIterationLabel');
  const label = labelInput && labelInput.value ? labelInput.value.trim() : null;
  const sampleKey = (activeReports.journey && activeReports.journey.sampleKey)
    || (activeReports.regression && activeReports.regression.sampleKey)
    || '';
  const scope = (activeReports.journey && activeReports.journey.scope)
    || (activeReports.regression && activeReports.regression.scope)
    || (typeof auditScope!=='undefined' ? auditScope : '');
  const brandCount = (activeReports.journey && activeReports.journey.kpis && activeReports.journey.kpis.n)
    || (activeReports.regression && activeReports.regression.kpis && activeReports.regression.kpis.n)
    || (queue && queue.length) || 0;

  if(reportApiOnline===null) await probeReportApi();
  try{
    if(reportApiOnline){
      const it = await reportApi('/reports/iterations', {
        method:'POST',
        body: JSON.stringify({sample_key: sampleKey, scope, brand_count: brandCount, label})
      });
      currentIterationId = it.iteration_id;
    }else{
      currentIterationId = offlineNewId();
      const store = offlineStoreRead();
      store[currentIterationId] = {
        iteration_id: currentIterationId,
        sample_key: sampleKey,
        scope: String(scope||''),
        brand_count: brandCount,
        label,
        created_at: new Date().toISOString(),
        runs: {}
      };
      offlineStoreWrite(store);
    }
    syncPersistStatus();
    toast('New iteration · '+currentIterationId);
    refreshIterationListSilent();
  }catch(err){
    toast('Could not start iteration: '+(err.message||err));
  }
}

async function listIterationsForUi(){
  if(reportApiOnline===null) await probeReportApi();
  if(reportApiOnline){
    try{ return await reportApi('/reports/iterations?limit=40', {method:'GET', headers:{}}); }
    catch(_e){ reportApiOnline=false; syncPersistStatus(); }
  }
  return offlineListIterations();
}

async function loadIterationById(id){
  if(!id) return;
  if(reportApiOnline===null) await probeReportApi();
  let detail;
  try{
    detail = reportApiOnline
      ? await reportApi('/reports/iterations/'+encodeURIComponent(id), {method:'GET', headers:{}})
      : offlineGetIteration(id);
  }catch(err){
    if(reportApiOnline){
      try{ detail = offlineGetIteration(id); reportApiOnline=false; }
      catch(_e){ toast('Load failed: '+(err.message||err)); return; }
    }else{
      toast('Load failed: '+(err.message||err));
      return;
    }
  }

  currentIterationId = detail.iteration.iteration_id;
  if(detail.runs.journey && detail.runs.journey.payload){
    activeReports.journey = detail.runs.journey.payload;
    activeReports.journey.iteration_id = currentIterationId;
  }
  if(detail.runs.regression && detail.runs.regression.payload){
    activeReports.regression = detail.runs.regression.payload;
    activeReports.regression.iteration_id = currentIterationId;
  }

  const hasJ = !!activeReports.journey;
  const hasR = !!activeReports.regression;
  if(hasJ && hasR) reportSource = 'compare';
  else if(hasJ) reportSource = 'journey';
  else if(hasR) reportSource = 'regression';

  closeLoadIterationModal();
  go('report');
  if(typeof renderActiveReport==='function') renderActiveReport();
  syncPersistStatus();
  toast('Loaded '+currentIterationId+' · '+(detail.iteration.sources||[]).join(' + '));
}

function openLoadIterationModal(){
  const modal = document.getElementById('loadIterationModal');
  if(!modal) return;
  modal.hidden = false;
  refreshIterationListSilent();
}

function closeLoadIterationModal(){
  const modal = document.getElementById('loadIterationModal');
  if(modal) modal.hidden = true;
}

async function refreshIterationListSilent(){
  const tb = document.querySelector('#loadIterationTable tbody');
  if(!tb) return;
  tb.innerHTML = '<tr><td colspan="5" style="color:var(--grey)">Loading…</td></tr>';
  try{
    const rows = await listIterationsForUi();
    if(!rows.length){
      tb.innerHTML = '<tr><td colspan="5" style="color:var(--grey)">No saved iterations yet.</td></tr>';
      return;
    }
    tb.innerHTML = '';
    rows.forEach(it=>{
      const tr = document.createElement('tr');
      const when = it.created_at ? new Date(it.created_at).toLocaleString() : '—';
      const srcs = (it.sources||[]).join(', ') || '—';
      tr.innerHTML = `<td><b>${it.iteration_id}</b>${it.label?'<div style="font-size:11px;color:var(--grey)">'+it.label+'</div>':''}</td>
        <td>${it.brand_count||'—'}</td>
        <td style="font-size:12px">${srcs}</td>
        <td style="font-size:12px">${when}</td>
        <td><button type="button" class="btn brand" data-load-itr="${it.iteration_id}">Load</button></td>`;
      tb.appendChild(tr);
    });
    tb.querySelectorAll('[data-load-itr]').forEach(btn=>{
      btn.onclick = ()=>loadIterationById(btn.getAttribute('data-load-itr'));
    });
  }catch(err){
    tb.innerHTML = '<tr><td colspan="5">Failed to list: '+(err.message||err)+'</td></tr>';
  }
}

// Hook into report render to refresh persist chrome
const _prevRenderActiveReport = typeof renderActiveReport==='function' ? renderActiveReport : null;
if(_prevRenderActiveReport){
  // re-wrap after 09-report defines it — 10-persist loads after, so patch now
  window.renderActiveReport = function(){
    _prevRenderActiveReport.apply(this, arguments);
    syncPersistStatus();
  };
}

// Clear iteration when a new sample is loaded
const _prevClearActiveDwellModel = typeof clearActiveDwellModel==='function' ? clearActiveDwellModel : null;
if(_prevClearActiveDwellModel){
  window.clearActiveDwellModel = function(){
    _prevClearActiveDwellModel.apply(this, arguments);
    currentIterationId = null;
    syncPersistStatus();
  };
}

// Probe API once DOM is ready
if(typeof document!=='undefined'){
  document.addEventListener('DOMContentLoaded', ()=>{ probeReportApi(); });
  // Also probe shortly after scripts load (no DOMContentLoaded if already fired)
  setTimeout(()=>probeReportApi(), 400);
}
