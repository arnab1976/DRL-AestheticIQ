/* AestheticIQ — Load view: upload, sample batches, queue, Excel table
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   UPLOAD + SAMPLE BATCH
   ============================================================ */
let auditScope = 'one';   // 'one', or 5 | 10 | 20 | 30 | 40
let scaleMode = 'raw';    // 'raw' mixed units | 'norm' shared 0–1 attainment
let openFeat = null;     // principle index shown in conversion detail
const uz=document.getElementById('uz'), fileInput=document.getElementById('fileInput');
uz.onclick=()=>fileInput.click();
uz.ondragover=e=>{e.preventDefault();uz.classList.add('drag');};
uz.ondragleave=()=>uz.classList.remove('drag');
uz.ondrop=e=>{e.preventDefault();uz.classList.remove('drag');[...e.dataTransfer.files].forEach(addUploaded);};
fileInput.onchange=()=>{[...fileInput.files].forEach(addUploaded);fileInput.value='';};
function addUploaded(file){
  let h=0;for(const c of file.name)h=(h*31+c.charCodeAt(0))>>>0;
  const q=0.2+(h%1000)/1000*0.7;
  const nm=file.name.replace(/\.(pptx?|pdf|png|jpg|jpeg)$/i,'');
  const s=makeSlide(nm,q,"Uploaded");
  if(file.type.startsWith('image/')) s.imgURL=URL.createObjectURL(file);
  auditScope = 'one';                        // uploads default to single-slide audit
  queue.push(s);renderQueue();selectSlide(s.id);toast('Added "'+nm+'"');
  refreshAuditScope();
}
function loadSimBatch(n){
  if(typeof clearActiveDwellModel==='function') clearActiveDwellModel();
  queue=[]; selId=null;                       // fresh batch of exactly n brands
  for(let i=0;i<n && i<SAMPLE_BRANDS.length;i++){
    const b=SAMPLE_BRANDS[i];
    queue.push(makeSlide(b.br, b.q, b.th, {mol:b.mol, hue:b.hue}));
  }
  auditScope = n;                             // Step 2 follows this sample set
  renderQueue();if(queue.length)selectSlide(queue[0].id);
  toast('Loaded '+n+'-brand sample set · audit will cover all '+n);
  refreshAuditScope();
  const regResults=document.getElementById('regResults');
  if(regResults) regResults.hidden=true;
}
function clearQueue(){
  if(typeof clearActiveDwellModel==='function') clearActiveDwellModel();
  queue=[];selId=null;openFeat=null;renderQueue();
  document.getElementById('inspectWrap').style.display='none';
  document.getElementById('xlsCard').style.display='none';
  closeScaleMapModal();
  refreshAuditScope();
  const regResults=document.getElementById('regResults');
  if(regResults) regResults.hidden=true;
}

function setAuditScope(scope){
  auditScope = scope;
  if(typeof scope==='number' && queue.length!==scope){
    loadSimBatch(scope);                     // keep Load → Engine scope in sync
    return;
  }
  refreshAuditScope();
}
function refreshAuditScope(){
  const bar=document.getElementById('auditScopeBar');
  if(!bar) return;
  bar.querySelectorAll('button').forEach(b=>{
    const key=b.dataset.n?Number(b.dataset.n):'one';
    b.classList.toggle('on', key===auditScope);
  });
  const btn=document.getElementById('toEngineBtn');
  const hint=document.getElementById('auditScopeHint');
  if(auditScope==='one'){
    const s=queue.find(x=>x.id===selId);
    btn.disabled=!s;
    btn.textContent=s?('Run 10-step audit on '+s.name+' →'):'Run 10-step audit on selected slide →';
    hint.textContent=s
      ?('Step 2 will run all 10 principles on '+s.name+' only. Apply recommended actions where needed, then compare input vs output and dwell-time.')
      :'Select a slide in the queue, or choose a brand set.';
    return;
  }
  const n=auditScope;
  btn.disabled=false;
  btn.textContent='Run 10-step audit on all '+n+' brands →';
  hint.textContent=queue.length===n
    ?('Step 2 opens one card per brand for each principle. Apply recommended actions, compare slides, download outputs, and track dwell-time improvement.')
    :('Run will load the built-in '+n+'-brand set, then walk all 10 principles across that whole set.');
}

function renderQueue(){
  const qc=document.getElementById('queueCard'), q=document.getElementById('queue');
  const dl=document.getElementById('dlAllBtn'); if(dl) dl.style.display=queue.length?'inline-flex':'none';
  if(!queue.length){qc.style.display='none';return;}
  qc.style.display='block';
  document.getElementById('queueCount').textContent='· '+queue.length+' slide'+(queue.length>1?'s':'');
  q.innerHTML='';
  queue.forEach(s=>{
    const pass=s.vals.filter(o=>passes(o.p,o.v)).length;
    const d=document.createElement('div');
    d.className='qslide'+(s.id===selId?' sel':'');
    d.innerHTML=`<div class="thumb">${s.imgURL?`<img class="mini" src="${s.imgURL}" style="width:100%;height:100%;object-fit:cover">`:slideHTML(s,{mini:true})}
      <span class="badge" style="background:${pass>=7?'var(--good-s)':pass>=4?'var(--warn-s)':'var(--bad-s)'};color:${pass>=7?'var(--good)':pass>=4?'var(--warn)':'var(--bad)'}">${pass}/10</span></div>
      <div class="cap"><span>${s.name}</span><span class="tm">${s.dwell}s</span></div>`;
    d.onclick=()=>selectSlide(s.id, true);
    q.appendChild(d);
  });
  renderXls();
}

function setScaleMode(mode){
  scaleMode = mode;
  if(mode==='raw') openFeat=null;
  document.getElementById('scaleRawBtn')?.classList.toggle('on', mode==='raw');
  document.getElementById('scaleNormBtn')?.classList.toggle('on', mode==='norm');
  document.getElementById('xlsRawBtn')?.classList.toggle('on', mode==='raw');
  document.getElementById('xlsNormBtn')?.classList.toggle('on', mode==='norm');
  const legend=document.getElementById('scaleLegend');
  const varDesc=document.getElementById('varDesc');
  const xlsDesc=document.getElementById('xlsDesc');
  const xlsTitle=document.getElementById('xlsTitle');
  if(mode==='raw'){
    if(legend) legend.innerHTML=`Showing <b>raw feature values</b> — each principle keeps its own unit (words, %, :1, pt, ppi…). Click a card for the measurement stack. Use <b>Convert to 0–1 scale</b> when you want every feature on the same attainment scale.`;
    if(varDesc) varDesc.textContent='Raw measured values in their native units. Convert on demand to the shared 0–1 attainment scale used for dwell-time.';
    if(xlsDesc) xlsDesc.innerHTML='Doctor-level grain · one row per brand slide · 10 principles (X) + dwell-time (Y). Currently showing <b>raw units</b>.';
    if(xlsTitle) xlsTitle.textContent='▣ brand_aesthetic_features.xlsx — Sheet1 (raw units)';
  }else{
    if(legend) legend.innerHTML=`Showing <b>normalised 0–1 attainment</b> for every feature. 0 = poor anchor, 1 = good anchor. Pass/fail still uses the raw target. Click a card to see the tool, library and conversion formula for that feature.`;
    if(varDesc) varDesc.textContent='Same features, mapped onto one 0–1 scale so they can feed the dwell-time model side by side.';
    if(xlsDesc) xlsDesc.innerHTML='Same Excel grain, but each principle column is the <b>0–1 attainment</b> (poor→0, good→1). Dwell-time (Y) is still in seconds.';
    if(xlsTitle) xlsTitle.textContent='▣ brand_aesthetic_features.xlsx — Sheet1 (0–1 attainment)';
  }
  const s=queue.find(x=>x.id===selId);
  if(s){ renderVarCards(s); renderScaleMap(s); }
  renderXls();
  renderConvDetail(s);
}

function normLabel(a){ return a.toFixed(2); }

function selectSlide(id, openModal){
  selId=id; openFeat=null; renderQueue();
  const s=queue.find(x=>x.id===id);if(!s)return;
  document.getElementById('inspectWrap').style.display='grid';
  document.getElementById('xlsCard').style.display='block';
  refreshAuditScope();
  document.getElementById('inspName').textContent='· '+s.name;
  document.getElementById('inspSlide').innerHTML = s.imgURL?`<img src="${s.imgURL}" style="width:100%;height:100%;object-fit:contain;background:#fff">`:slideHTML(s);
  const pass=s.vals.filter(o=>passes(o.p,o.v)).length;
  document.getElementById('inspMsg').innerHTML=`Measured on ingest · <b>${pass}/10</b> principles currently pass · predicted dwell-time <b>${s.dwell}s</b>.`;
  setScaleMode(scaleMode);
  if(openModal) openScaleMapModal();
}

function openScaleMapModal(){
  const s=queue.find(x=>x.id===selId); if(!s) return;
  renderScaleMap(s);
  const modal=document.getElementById('scaleMapModal');
  if(!modal) return;
  modal.hidden=false;
  document.body.classList.add('modal-open');
}
function closeScaleMapModal(){
  const modal=document.getElementById('scaleMapModal');
  if(modal) modal.hidden=true;
  document.body.classList.remove('modal-open');
}
document.getElementById('scaleMapModal')?.addEventListener('click', e=>{
  if(e.target.id==='scaleMapModal') closeScaleMapModal();
});
document.addEventListener('keydown', e=>{
  if(e.key==='Escape') closeScaleMapModal();
});

function renderVarCards(s){
  const vw=document.getElementById('varWrap'); if(!vw) return;
  vw.innerHTML='';
  s.vals.forEach((o,i)=>{
    const ok=passes(o.p,o.v);
    const a=attain(o.p,o.v);
    const raw=typeof o.v==='number'?o.v+o.p.unit:o.v;
    const show=scaleMode==='norm'?normLabel(a):raw;
    const sub=scaleMode==='norm'
      ?(`raw ${raw} · target ${o.p.tgt}`)
      :(`target ${o.p.tgt} · scale ${o.p.rawScale||o.p.unit}`);
    const unitHint=scaleMode==='norm'?'0–1 attain':(o.p.rawScale||o.p.unit||'raw');
    const c=document.createElement('div');
    c.className='varc '+(ok?'ok':'no')+(openFeat===i?' open':'');
    c.innerHTML=`<div class="mk">${ok?'✅':'⚠️'}</div><div class="vk"><span class="pr">${o.p.pr}</span>${o.p.k}</div><div class="vv" style="color:${ok?'var(--good)':'var(--bad)'}">${show}</div><div class="vt">${sub}</div><div class="vu">${unitHint}</div>`;
    c.onclick=()=>{ openFeat = openFeat===i ? null : i; renderVarCards(s); renderConvDetail(s); };
    vw.appendChild(c);
  });
  const dep=document.createElement('div');dep.className='varc dep';
  dep.innerHTML=`<div class="mk">⏱️</div><div class="vk">DEPENDENT VARIABLE</div><div class="vv">${s.dwell}s</div><div class="vt">doctor dwell-time (Y) · from weighted 0–1 attainments</div><div class="vu">Y = 7 + 23 × weighted avg</div>`;
  vw.appendChild(dep);
}

function renderConvDetail(s){
  const box=document.getElementById('convDetail');
  if(!box) return;
  if(openFeat==null || !s){ box.style.display='none'; box.innerHTML=''; return; }
  const o=s.vals[openFeat], p=o.p;
  const ok=passes(p,o.v);
  const a=attain(p,o.v);
  const raw=typeof o.v==='number'?o.v+p.unit:o.v;
  const wt=10-openFeat;
  box.style.display='block';
  box.innerHTML=`
    <h4><span class="pr" style="font-size:10px;background:var(--brand);color:#fff;border-radius:4px;padding:2px 6px">${p.pr}</span> ${p.k}
      <span class="pill ${ok?'pass':'fail'}">${ok?'PASS':'FAIL'}</span></h4>
    <div class="meta">
      <div><div class="lbl">Raw value</div><div class="val">${raw}</div></div>
      <div><div class="lbl">Raw scale / unit</div><div class="val">${p.rawScale||p.unit}</div></div>
      <div><div class="lbl">0–1 attainment</div><div class="val">${normLabel(a)}</div></div>
      <div><div class="lbl">Pass target</div><div class="val">${p.tgt}</div></div>
      <div><div class="lbl">CV engine</div><div class="val">${p.eng}</div></div>
      <div><div class="lbl">Library / package</div><div class="val">${p.lib||'—'}</div></div>
      <div><div class="lbl">Technique</div><div class="val">${p.tech||p.how}</div></div>
      <div><div class="lbl">Dwell-time weight</div><div class="val">${wt} (P1 heaviest)</div></div>
    </div>
    <div class="formula"><b>How this feature becomes a number on the shared scale</b><br>${p.scaleHow||''}<br><br>
      Anchors used: poor = <b>${p.poor}${p.unit}</b> → 0 · good = <b>${p.good}${p.unit}</b> → 1 · clamp to [0, 1].
      ${p.invert?' Lower raw values score higher.':' Higher raw values score higher.'}
    </div>
    ${typeof cvAlgoButtonsHtml==='function'?cvAlgoButtonsHtml(openFeat):''}
    <div class="row2">
      <div>This slide: <b>${raw}</b> → <b>${normLabel(a)}</b> on 0–1</div>
      <div>Demo note: sample brands simulate these measurements in JS; the backend stack above is what produces them for real slides.</div>
    </div>`;
}

const SCALE_SHORT = {
  'Word limit':        {feat:'Word limit', unit:'words',    lib:'PaddleOCR / PP-OCR'},
  'Image:text ratio':  {feat:'Image:text', unit:'% img',    lib:'PaddleOCR + YOLO'},
  'Object count':      {feat:'Object count', unit:'objects', lib:'Ultralytics / Darknet YOLO'},
  'Object-free space': {feat:'Free space', unit:'%',        lib:'DexiNed (PyTorch)'},
  'Text contrast':     {feat:'Contrast', unit:':1',         lib:'PPOCR + OpenCV'},
  'Layout (centred)':  {feat:'Layout', unit:'% centre',     lib:'DexiNed + OpenCV'},
  'Colour balance':    {feat:'Colour', unit:'colours',      lib:'OpenCV k-means + NumPy'},
  'Background light':  {feat:'Background', unit:'% light',  lib:'OpenCV + NumPy'},
  'Font size':         {feat:'Font size', unit:'pt',        lib:'OpenCV'},
  'Resolution':        {feat:'Resolution', unit:'ppi',      lib:'OpenCV'},
};

function renderScaleMap(s){
  const tb=document.querySelector('#scaleMapTable tbody');
  const brand=document.getElementById('scaleMapBrand');
  const preview=document.getElementById('scaleMapPreview');
  const desc=document.getElementById('scaleMapDesc');
  if(!tb||!s) return;
  if(brand) brand.textContent='· '+s.name;
  if(desc) desc.innerHTML=`Tool / library and poor→0 / good→1 anchors are fixed for every principle. <b>This slide</b> columns show <b>${s.name}</b> and update when you pick another brand.`;
  if(preview){
    preview.innerHTML = s.imgURL
      ? `<img src="${s.imgURL}" style="width:100%;height:180px;object-fit:contain;background:#fff;display:block">`
      : `<div class="slidebox" style="max-height:180px">${slideHTML(s,{mini:true})}</div>`;
  }
  tb.innerHTML='';
  s.vals.forEach(o=>{
    const p=o.p;
    const meta=SCALE_SHORT[p.k]||{feat:p.k, unit:p.unit, lib:p.lib||p.eng};
    const ok=passes(p,o.v);
    const a=attain(p,o.v);
    const rawNum=typeof o.v==='number'?o.v:o.v;
    const tr=document.createElement('tr');
    tr.innerHTML=`<td><b>${p.pr} ${meta.feat}</b></td>
      <td>${meta.unit}</td>
      <td style="font-size:12px">${meta.lib}</td>
      <td>${p.poor}</td>
      <td>${p.good}</td>
      <td class="hl ${ok?'cellgood':'cellbad'}">${rawNum}</td>
      <td class="hl ${ok?'cellgood':'cellbad'}">${normLabel(a)}</td>`;
    tb.appendChild(tr);
  });
}

function renderXls(){
  const t=document.getElementById('xlsTable'); if(!t) return;
  const norm=scaleMode==='norm';
  let head='<thead><tr><th>Brand slide</th>';
  P.forEach(p=>head+=`<th>${p.pr} ${p.k}${norm?' (0–1)':''}</th>`);
  head+='<th>Dwell-time (Y)</th></tr></thead>';
  let body='<tbody>';
  queue.forEach(s=>{
    body+=`<tr><td>${s.name}</td>`;
    s.vals.forEach(o=>{
      const ok=passes(o.p,o.v);
      const val=norm?normLabel(attain(o.p,o.v)):(typeof o.v==='number'?o.v:o.v);
      body+=`<td class="hl ${ok?'cellgood':'cellbad'}">${val}</td>`;
    });
    body+=`<td class="hl" style="color:var(--accent)">${s.dwell}s</td></tr>`;
  });
  body+='</tbody>';
  t.innerHTML=head+body;
}
