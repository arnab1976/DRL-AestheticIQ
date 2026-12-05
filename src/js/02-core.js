/* AestheticIQ — Core: navigation, theme, state, slide model
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   STATE
   ============================================================ */
let queue = [];      // slides in portal
let selId = null;    // selected slide id
let eng = null;      // active engine run state
let journeyOn = false;

/* ============================================================
   NAV + THEME
   ============================================================ */
const views=[...document.querySelectorAll('.view')];

function setJourneyMode(on){
  journeyOn=!!on;
  document.body.classList.toggle('mode-home', !on);
  document.body.classList.toggle('mode-app', on);
  const shell=document.getElementById('appShell');
  const exit=document.getElementById('exitJourneyBtn');
  if(shell) shell.hidden=!on;
  if(exit) exit.hidden=!on;
}

function startJourney(){
  setJourneyMode(true);
  go('load');
}

function go(id){
  if(id==='home'){
    setJourneyMode(false);
    views.forEach(v=>v.classList.toggle('on', v.id==='home'));
    syncSideNav('home');
    window.scrollTo({top:0,behavior:'smooth'});
    return;
  }
  if(!journeyOn) setJourneyMode(true);
  views.forEach(v=>v.classList.toggle('on', v.id===id));
  syncSideNav(id);
  if(id==='engine' && typeof ensureEngineFromScope==='function'){
    // keep current eng if already running; otherwise prompt via scope helper without forcing restart
    if(!eng) ensureEngineFromScope(false);
  }
  if(id==='regression' && typeof refreshRegressionView==='function'){
    refreshRegressionView();
  }
  if(id==='report' && typeof refreshReportView==='function'){
    refreshReportView();
  }
  window.scrollTo({top:0,behavior:'smooth'});
}

function syncSideNav(viewId){
  document.querySelectorAll('.side-btn').forEach(btn=>{
    btn.classList.toggle('on', btn.dataset.v===viewId);
  });
  document.querySelectorAll('.side-step').forEach(btn=>{
    const i=Number(btn.dataset.step);
    const active = viewId==='engine' && eng && typeof eng.step==='number' && eng.step===i;
    btn.classList.toggle('on', active);
    btn.classList.toggle('done', !!(eng && eng.results && eng.results[i] && (eng.results[i].ok||eng.results[i].healed) && eng.step>i));
    btn.classList.toggle('healed', !!(eng && eng.results && eng.results[i] && eng.results[i].healed));
  });
}

function buildSideSteps(){
  const wrap=document.getElementById('sideSteps');
  if(!wrap || typeof P==='undefined') return;
  wrap.innerHTML='';
  P.forEach((p,i)=>{
    const b=document.createElement('button');
    b.type='button';
    b.className='side-step';
    b.dataset.step=String(i);
    b.innerHTML=`<span class="n">${i+1}</span><span class="lbl">${p.k}</span>`;
    b.onclick=()=>{
      if(!eng){
        toast('Load a sample and start the audit from Load Slides');
        go('load');
        return;
      }
      go('engine');
      if(typeof runStep==='function'){
        if(typeof eng.step==='number' && i<=eng.step) runStep(i);
        else if(!eng.results || !eng.results.length) toast('Start the audit first from Load Slides');
        else toast('Complete earlier steps before jumping ahead');
      }
      syncSideNav('engine');
    };
    wrap.appendChild(b);
  });
}

document.querySelectorAll('.swatch').forEach(s=>s.onclick=()=>{
  document.body.dataset.theme=s.dataset.theme;
  document.querySelectorAll('.swatch').forEach(x=>x.classList.remove('sel'));
  // keep matching swatches selected across home/app if any
  document.querySelectorAll(`.swatch[data-theme="${s.dataset.theme}"]`).forEach(x=>x.classList.add('sel'));
});

function toast(m){const t=document.getElementById('toast');t.textContent=m;t.classList.add('show');clearTimeout(t._t);t._t=setTimeout(()=>t.classList.remove('show'),2200);}

/* ============================================================
   SLIDE MODEL — generate measured values from a quality seed
   ============================================================ */
function measured(p,q){
  if(typeof p.poor!=='number') return q>0.5?p.good:p.poor;
  const base=p.poor+(p.good-p.poor)*q;
  const jit=(Math.random()-0.5)*Math.abs(p.good-p.poor)*0.12;
  let v=base+jit;
  return Math.round(v* (p.target<10?10:1))/(p.target<10?10:1);
}
function passes(p,v){return p.invert? v<=p.target : v>=p.target;}

function makeSlide(name,q,therapy,extra){
  const vals = P.map(p=>({p, v:measured(p,q)}));
  return Object.assign({id:'s'+(Math.random()*1e9|0), name, therapy:therapy||"", q, vals, dwell:dwellOf(vals), mol:"", hue:"#1f2a44"}, extra||{});
}
function attain(p,v){
  if(p.invert){
    const span=(p.poor - p.good)||1;
    return clamp((p.poor - v)/span,0,1);
  }
  const span=(p.good - p.poor)||1;
  return clamp((v - p.poor)/span,0,1);
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));

/** Active MLR from last “Run regression” — when set, portal Y uses these fitted βs. */
let activeDwellModel = null;

function defaultDwellModel(){
  const w=P.map((_,i)=>10-i);
  const W=w.reduce((a,b)=>a+b,0);
  return {b0:7, b:w.map(wi=>23*wi/W), weights:w, W, source:'priority-weight'};
}

function predictDwellFromX(x, model){
  const m=model||activeDwellModel||defaultDwellModel();
  let y=m.b0;
  for(let i=0;i<(m.b||[]).length;i++) y+=(m.b[i]||0)*(x[i]||0);
  return +y.toFixed(1);
}

function dwellOf(vals){
  const x=vals.map(o=>attain(o.p,o.v));
  if(activeDwellModel) return predictDwellFromX(x, activeDwellModel);
  // Fallback before any regression run: priority-weighted attainment model
  let s=0,w=0;
  vals.forEach((o,i)=>{const wt=(10-i); s+=attain(o.p,o.v)*wt; w+=wt;});
  return +(7 + 23*(s/w)).toFixed(1);
}

function clearActiveDwellModel(){
  activeDwellModel=null;
  if(typeof regModel!=='undefined') regModel=null;
  if(typeof regSim!=='undefined') regSim=null;
  if(typeof regApplied!=='undefined') regApplied=null;
  if(typeof activeReports!=='undefined' && activeReports){
    activeReports.journey=null;
    activeReports.regression=null;
  }
  const applied=document.getElementById('regAppliedCard');
  if(applied) applied.hidden=true;
  const gal=document.getElementById('regGallery');
  if(gal) gal.innerHTML='';
}

function recomputeQueueDwells(){
  if(!queue||!queue.length) return;
  queue.forEach(s=>{ s.dwell=dwellOf(s.vals); });
}

/** Same rule as 10-step heal: keep if already passing, else move to good anchor. */
function rectifyPrincipleValue(p, v){
  return passes(p, v) ? v : p.good;
}

function recommendedValsFromVals(vals){
  return vals.map(o=>{
    const keep=passes(o.p, o.v);
    const raw=keep ? o.v : o.p.good;
    return {p:o.p, raw, a:+attain(o.p, raw).toFixed(4), action:keep?'keep':'heal'};
  });
}

function snapshotSlideState(s){
  return {
    id:s.id,
    name:s.name,
    mol:s.mol||'',
    therapy:s.therapy||'',
    hue:s.hue||'#1f2a44',
    q:s.q,
    imgURL:s.imgURL||null,
    vals:s.vals.map(o=>({p:o.p, v:o.v})),
    dwell:s.dwell
  };
}

/** Apply full-sample rectification equivalent to healing every failing principle in the 10-step journey. */
function rectifySlideInPlace(s, rec){
  const plan=rec||recommendedValsFromVals(s.vals);
  s.vals.forEach((o,i)=>{ o.v=plan[i].raw; });
  const attainAvg=s.vals.reduce((sum,o)=>sum+attain(o.p,o.v),0)/s.vals.length;
  s.q=Math.max(0.75, Math.min(0.98, attainAvg));
  s.dwell=dwellOf(s.vals);
  return plan;
}

/* ============================================================
   HOME — INTERACTIVE ARCHITECTURE TOUR
   ============================================================ */
const ARCH_STAGES = {
  ingest:{
    ey:'Stage 1 · Ingest', title:'Ingest brand slides',
    body:'Content managers upload one or many medical brand slides. The portal accepts PowerPoint and image inputs and extracts a raster of each slide for vision scoring.',
    bullets:['Batch upload of .pptx / images','python-pptx style slide extraction','Queue ready for inspection & audit scope'],
    viz:'ingest', metric:{lbl:'Sample ready', val:'40', sub:'brand slides'}
  },
  meta:{
    ey:'Stage 2 · Metadata', title:'Extract feature metadata',
    body:'Each slide is represented as a feature row: 10 aesthetic principles (independent variables) plus predicted doctor dwell-time (dependent variable Y).',
    bullets:['Excel-style feature table','Raw units and 0–1 attainment scale','Doctor-level grain for regression later'],
    viz:'meta', metric:{lbl:'Feature grain', val:'11', sub:'cols · 10X + Y'}
  },
  cv:{
    ey:'Stage 3 · Vision core', title:'CV feature engines',
    body:'Pixels become measurable aesthetics. PPOCR reads text, DexiNed maps edges and free space, YOLOv3 counts objects — with OpenCV covering colour, light, font and resolution.',
    bullets:['PPOCR → words, text area, contrast ROIs','DexiNed → whitespace & layout geometry','YOLOv3 → object count & image footprint'],
    viz:'cv', metric:{lbl:'Vision stack', val:'3', sub:'CV engines'}
  },
  audit:{
    ey:'Stage 4 · Audit', title:'10-step aesthetic audit',
    body:'Principles run in priority order. Each step shows the measured value, the rule, and a clear recommendation before moving on.',
    bullets:['One principle per step','Priority-ordered walkthrough','Recommendation at every gate'],
    viz:'audit', metric:{lbl:'Priority path', val:'10', sub:'principles'}
  },
  heal:{
    ey:'Stage 5 · Heal', title:'Self-healing & re-ingest',
    body:'When a principle fails, AestheticIQ rectifies the value toward its target and re-ingests the corrected slide so the next step sees the healed state.',
    bullets:['Measure → recommend → heal → re-ingest','Preserves earlier fixes while advancing','Builds the before/after dwell story'],
    viz:'heal', metric:{lbl:'Loop', val:'⟳', sub:'heal → re-ingest'}
  },
  mlr:{
    ey:'Stage 6 · Validate', title:'Regression model (MLR)',
    body:'A multiple linear regression links the 10 principles (X) to dwell-time (Y), validating that aesthetic uplift translates into predicted clinic attention.',
    bullets:['X = 10 aesthetic principles','Y = doctor dwell-time (seconds)','Uplift reported for the audited sample'],
    viz:'mlr', metric:{lbl:'Predicted Y', val:'+18%', sub:'dwell uplift'}
  },
  serve:{
    ey:'Stage 7 · Serve', title:'Serve & visualise',
    body:'The healed pipeline is packaged for enterprise delivery — containerised API surfaces and analytics sinks for leadership reporting.',
    bullets:['Dockerised API on Vertex AI / Cloud Run','Tableau + BigQuery friendly outputs','Executive PPTX / DOCX / PDF packs'],
    viz:'serve', metric:{lbl:'Exec pack', val:'3', sub:'PPTX · DOCX · PDF'}
  }
};

function archVizHTML(stage){
  const m=stage.metric||{};
  const metric=`<div class="arch-viz-metric"><div class="lbl">${m.lbl||''}</div><div class="val">${m.val||''}</div><div class="sub">${m.sub||''}</div></div>`;
  switch(stage.viz){
    case 'ingest':
      return `<div class="arch-viz-panel viz-ingest">
        <div class="viz-tray"><span class="viz-file f1">.pptx</span><span class="viz-file f2">.png</span><span class="viz-file f3">.pdf</span></div>
        <div class="viz-queue"><i></i><i></i><i></i><i></i></div>
        ${metric}
      </div>`;
    case 'meta':
      return `<div class="arch-viz-panel viz-meta">
        <div class="viz-sheet">
          <div class="viz-sheet-h"><span></span><span></span><span></span><span class="y"></span></div>
          <div class="viz-sheet-r"><span></span><span></span><span></span><span class="y"></span></div>
          <div class="viz-sheet-r"><span></span><span></span><span></span><span class="y"></span></div>
          <div class="viz-sheet-r on"><span></span><span></span><span></span><span class="y"></span></div>
        </div>
        ${metric}
      </div>`;
    case 'cv':
      return `<div class="arch-viz-panel viz-cv">
        <div class="viz-engines">
          <div class="viz-eng e1"><b>PPOCR</b><small>text</small></div>
          <div class="viz-eng e2"><b>DexiNed</b><small>edges</small></div>
          <div class="viz-eng e3"><b>YOLOv3</b><small>objects</small></div>
        </div>
        <div class="viz-scan"><span></span></div>
        ${metric}
      </div>`;
    case 'audit':
      return `<div class="arch-viz-panel viz-audit">
        <div class="viz-steps">${Array.from({length:10},(_,i)=>`<span class="${i<4?'done':i===4?'now':''}">${i+1}</span>`).join('')}</div>
        <div class="viz-gate">P5 · Text contrast · recommend</div>
        ${metric}
      </div>`;
    case 'heal':
      return `<div class="arch-viz-panel viz-heal">
        <div class="viz-ba">
          <div class="viz-slide bad"><em>Before</em></div>
          <div class="viz-arrow">→</div>
          <div class="viz-slide good"><em>After</em></div>
        </div>
        ${metric}
      </div>`;
    case 'mlr':
      return `<div class="arch-viz-panel viz-mlr">
        <div class="viz-bars"><i style="--h:42%"></i><i style="--h:58%"></i><i style="--h:71%"></i><i style="--h:86%"></i></div>
        <div class="viz-formula">X<sub>1…10</sub> → Y<sub>dwell</sub></div>
        ${metric}
      </div>`;
    case 'serve':
      return `<div class="arch-viz-panel viz-serve">
        <div class="viz-packs"><span>PPTX</span><span>DOCX</span><span>PDF</span></div>
        <div class="viz-cloud">Cloud Run · Tableau · BigQuery</div>
        ${metric}
      </div>`;
    default:
      return metric;
  }
}
const ARCH_ORDER = ['ingest','meta','cv','audit','heal','mlr','serve'];
let archTimer = null;
let archIdx = 0;
let archPinned = false;
let archPlaying = true;

function setArchStage(key, {pin=false, fromTour=false}={}){
  const live=document.getElementById('archLive');
  const detail=document.getElementById('archDetail');
  const stage=ARCH_STAGES[key];
  if(!live || !detail || !stage) return;
  if(pin) archPinned=true;
  document.querySelectorAll('.arch-node').forEach(n=>{
    const on=n.dataset.arch===key;
    n.classList.toggle('is-active', on);
    n.classList.toggle('is-dim', !on);
    n.setAttribute('aria-pressed', on?'true':'false');
  });
  detail.classList.remove('is-swap');
  void detail.offsetWidth;
  detail.classList.add('is-swap');
  document.getElementById('archDetailEy').textContent=stage.ey;
  document.getElementById('archDetailTitle').textContent=stage.title;
  document.getElementById('archDetailBody').textContent=stage.body;
  document.getElementById('archDetailList').innerHTML=stage.bullets.map(b=>`<li>${b}</li>`).join('');
  const viz=document.getElementById('archDetailViz');
  if(viz) viz.innerHTML=archVizHTML(stage);
  document.getElementById('archDetailFoot').textContent = archPinned
    ? 'Pinned — click Replay or Pause/Resume to continue the tour'
    : (fromTour ? `Auto-tour · ${ARCH_ORDER.indexOf(key)+1} of ${ARCH_ORDER.length}` : 'Stage selected');
  const i=ARCH_ORDER.indexOf(key);
  if(i>=0) archIdx=i;
}

function clearArchDim(){
  document.querySelectorAll('.arch-node').forEach(n=>{
    n.classList.remove('is-active','is-dim');
    n.setAttribute('aria-pressed','false');
  });
}

function stopArchTour(){
  if(archTimer){ clearInterval(archTimer); archTimer=null; }
}

function startArchTour(){
  stopArchTour();
  archPlaying=true;
  archPinned=false;
  const live=document.getElementById('archLive');
  const btn=document.getElementById('archPlayBtn');
  if(live) live.classList.remove('is-paused');
  if(btn) btn.textContent='⏸ Pause tour';
  setArchStage(ARCH_ORDER[archIdx], {fromTour:true});
  archTimer=setInterval(()=>{
    if(archPinned) return;
    archIdx=(archIdx+1)%ARCH_ORDER.length;
    setArchStage(ARCH_ORDER[archIdx], {fromTour:true});
  }, 2600);
}

function toggleArchPlay(){
  const live=document.getElementById('archLive');
  const btn=document.getElementById('archPlayBtn');
  if(archPlaying){
    archPlaying=false;
    stopArchTour();
    if(live) live.classList.add('is-paused');
    if(btn) btn.textContent='▶ Resume tour';
    const foot=document.getElementById('archDetailFoot');
    if(foot) foot.textContent='Tour paused';
  }else{
    startArchTour();
  }
}

function replayArchTour(){
  archIdx=0;
  archPinned=false;
  startArchTour();
}

function initArchTour(){
  const flow=document.getElementById('archFlow');
  if(!flow) return;
  flow.querySelectorAll('.arch-node').forEach(btn=>{
    btn.addEventListener('mouseenter', ()=>{
      if(!archPlaying || archPinned) setArchStage(btn.dataset.arch);
      else setArchStage(btn.dataset.arch, {fromTour:true});
    });
    btn.addEventListener('focus', ()=>setArchStage(btn.dataset.arch, {pin:true}));
    btn.addEventListener('click', ()=>setArchStage(btn.dataset.arch, {pin:true}));
  });
  const card=document.getElementById('ax-arch');
  if('IntersectionObserver' in window && card){
    const io=new IntersectionObserver((entries)=>{
      entries.forEach(e=>{
        if(e.isIntersecting){ startArchTour(); io.disconnect(); }
      });
    },{threshold:0.35});
    io.observe(card);
  }else{
    startArchTour();
  }
}

function buildPrinciplesAppendix(){
  const grid=document.getElementById('prinGrid');
  if(!grid || typeof P==='undefined') return;
  grid.innerHTML=P.map((p,i)=>`
    <article class="prin-card" id="prin-${p.pr}">
      <div class="prin-card-top">
        <div class="prin-badge">${p.pr}</div>
        <div class="prin-rank">Priority ${i+1} of 10</div>
      </div>
      <h3>${p.k}</h3>
      <div class="prin-meta">
        <span class="pill">Target <b>${p.tgt}</b></span>
        <span class="pill">Unit <b>${(p.unit||'').trim() || '—'}</b></span>
        <span class="pill">Engine <b>${p.eng}</b></span>
      </div>
      <div class="prin-block">
        <div class="prin-lbl">Principle definition</div>
        <p>${p.def||p.how||''}</p>
      </div>
      <div class="prin-block req">
        <div class="prin-lbl">Requirement / recommended rule</div>
        <p>${p.rule||('Requirement: '+p.tgt+'. Measured by '+p.eng+'.')}</p>
      </div>
      <div class="prin-how">
        <div class="prin-lbl">How it is measured</div>
        <p>${p.how||''}</p>
        <div class="prin-tech">${p.lib||''}${p.tech?(' · '+p.tech):''}</div>
      </div>
    </article>`).join('');
}

const STACK_GROUPS = [
  {
    id:'frontend', title:'Front-end portal', blurb:'Zero-install browser experience that runs the full POC demo.',
    items:[
      {name:'HTML5 · CSS3 · Vanilla JavaScript', role:'Application shell', status:'demo',
       contrib:'Single-page portal with sticky journey shell, themes, and all audit views — no framework or bundler required for the demo.'},
      {name:'SVG slide renderer', role:'Visual preview', status:'demo',
       contrib:'Draws medical brand slides from measured principle values so before/after healing is visible in-browser.'},
      {name:'Node.js build scripts', role:'Packaging', status:'demo',
       contrib:'Concatenates modules into a self-contained AestheticIQ.html and serves the local demo.'}
    ]
  },
  {
    id:'cv', title:'Computer-vision engines', blurb:'Turn slide pixels into the 10 aesthetic feature values (X).',
    items:[
      {name:'PaddleOCR / PP-OCR (PPOCR)', role:'Text detection & recognition', status:'opt',
       contrib:'Reads on-slide text even when angled or over graphics → word limit, text area, and contrast ROIs (P1, P2, P5).'},
      {name:'DexiNed (PyTorch)', role:'Edge & boundary mapping', status:'opt',
       contrib:'Dense edge map of the slide → object-free space % and centred layout mass on a 3×3 grid (P4, P6).'},
      {name:'YOLOv3 / Ultralytics', role:'Object detection & counting', status:'opt',
       contrib:'Detects visual objects, applies NMS, and estimates image footprint → object count and image:text ratio (P3, P2).'},
      {name:'OpenCV + NumPy', role:'Pixel statistics', status:'opt',
       contrib:'Colour palette clustering, background luminance, font-size estimate, and resolution / ppi (P7–P10); also supports contrast sampling.'}
    ]
  },
  {
    id:'ingest', title:'Ingest & document exchange', blurb:'Bring slides in and ship healed evidence out.',
    items:[
      {name:'python-pptx (target path)', role:'Slide ingest', status:'prod',
       contrib:'Extracts raster images from PowerPoint decks so CV engines can score each brand slide.'},
      {name:'Browser File API', role:'Upload', status:'demo',
       contrib:'Lets content managers drop .pptx / PDF / images locally; files stay in the browser for the POC.'},
      {name:'OOXML ZIP builder (PPTX / DOCX)', role:'Executive export', status:'demo',
       contrib:'Builds branded PowerPoint and Word packs with KPIs, uplift, and healed-slide evidence.'},
      {name:'Minimal PDF writer', role:'Executive export', status:'demo',
       contrib:'Board-ready PDF download of the same executive audit output.'}
    ]
  },
  {
    id:'model', title:'Audit, heal & dwell model', blurb:'Business logic that turns features into recommendations and Y.',
    items:[
      {name:'10-principle domain model', role:'Rules engine', status:'demo',
       contrib:'Priority-ordered targets, pass/fail, and recommended actions mirrored between front-end and backend.'},
      {name:'Self-healing loop', role:'Rectify & re-ingest', status:'demo',
       contrib:'Fails → move value toward target → redraw slide → continue next principle while preserving earlier fixes.'},
      {name:'Weighted dwell-time (Y)', role:'Dependent variable', status:'demo',
       contrib:'Maps 0–1 attainment across P1–P10 into predicted doctor dwell-time seconds for before/after uplift.'},
      {name:'Multiple linear regression (MLR)', role:'Validation story', status:'prod',
       contrib:'Frames X₁…X₁₀ → Y for leadership: aesthetic improvements should raise clinic attention.'}
    ]
  },
  {
    id:'backend', title:'Optional API backend', blurb:'Real measurement service when the demo graduates beyond simulation.',
    items:[
      {name:'FastAPI + Uvicorn', role:'HTTP API', status:'opt',
       contrib:'POST /measure endpoint that accepts a slide image and returns principle values, audit, dwell before/after, and uplift.'},
      {name:'python-multipart', role:'Uploads', status:'opt',
       contrib:'Handles multipart slide image uploads into the measurement pipeline.'},
      {name:'cv_pipeline + model modules', role:'Orchestration', status:'opt',
       contrib:'Wires PPOCR · YOLO · DexiNed · OpenCV into audit(), dwell_time(), and self_heal() with the same math as the portal.'}
    ]
  },
  {
    id:'serve', title:'Cloud, data & analytics', blurb:'Enterprise serve path shown in the solution architecture.',
    items:[
      {name:'Docker', role:'Packaging', status:'prod',
       contrib:'Containerises the measurement API for consistent deploy across environments.'},
      {name:'Google Vertex AI / Cloud Run', role:'Serve', status:'prod',
       contrib:'Hosts the dockerised AestheticIQ API close to pharma data & ML workloads.'},
      {name:'BigQuery', role:'Warehouse', status:'prod',
       contrib:'Stores brand-level feature rows and dwell uplift for longitudinal analysis.'},
      {name:'Tableau', role:'Leadership dashboards', status:'prod',
       contrib:'Visualises compliance, uplift, and brand scorecards for medical & commercial stakeholders.'}
    ]
  }
];

function buildStackAppendix(){
  const root=document.getElementById('stackRoot');
  if(!root) return;
  const statusLbl={demo:'POC demo',prod:'Production path',opt:'Optional / wire-up'};
  root.innerHTML=STACK_GROUPS.map(g=>`
    <div class="stack-group" id="stack-${g.id}">
      <div class="stack-group-head">
        <h3>${g.title}</h3>
        <p>${g.blurb}</p>
      </div>
      <div class="stack-grid">
        ${g.items.map(it=>`
          <article class="stack-card status-${it.status}">
            <div class="stack-card-top">
              <div class="stack-role">${it.role}</div>
              <span class="stack-status">${statusLbl[it.status]||it.status}</span>
            </div>
            <h4>${it.name}</h4>
            <p class="stack-contrib"><span class="stack-contrib-lbl">Contribution</span>${it.contrib}</p>
          </article>`).join('')}
      </div>
    </div>`).join('');
}

const QA_CATS = [
  {id:'all', label:'All'},
  {id:'business', label:'Business & problem'},
  {id:'journey', label:'Product journey'},
  {id:'principles', label:'Principles & model'},
  {id:'cv', label:'Computer vision'},
  {id:'heal', label:'Self-healing & architecture'},
  {id:'tech', label:'Tech & engineering'},
  {id:'oob', label:'Out-of-box / hard'},
  {id:'general', label:'General interview'}
];

const QA_ITEMS = [
  /* —— Business —— */
  {cat:'business', q:'What problem does AestheticIQ solve for Dr. Reddy’s / Medical Representatives?',
   a:'MR detailing time with doctors is short. Slide quality affects how long a doctor looks at the visual aid (dwell-time). Today, aesthetic review is slow and inconsistent. AestheticIQ automates scoring against 10 principles, recommends fixes, self-heals the slide, and shows predicted dwell uplift — so content managers ship standardised, high-dwell decks.'},
  {cat:'business', q:'What is the dependent variable, and why does it matter?',
   a:'Doctor dwell-time in seconds (Y). Longer attention on the brand slide is treated as a proxy for in-clinic effectiveness. The 10 aesthetic principles are the independent variables (X) we can control; Y is the outcome we try to raise.'},
  {cat:'business', q:'Who are the primary users of this portal?',
   a:'Content managers / creative ops who prepare brand effectiveness slides; medical/commercial leads who need audit evidence; and presenters who walk the POC with leadership. MRs benefit indirectly through better slides.'},
  {cat:'business', q:'Why is this a POC and not a full production product yet?',
   a:'The front-end demo runs fully in-browser with simulated measurements so it needs zero setup. Real PPOCR/DexiNed/YOLO wiring, cloud serve, and warehouse dashboards are designed into the architecture and optional FastAPI path, but the panel can evaluate the full journey without GPU infra.'},
  {cat:'business', q:'How would you measure success after rollout?',
   a:'Share of slides passing all 10 principles; average predicted dwell uplift after heal; time-to-audit vs manual review; adoption by content teams; and later, if available, correlation with real clinic engagement metrics from CRM / detailing logs.'},

  /* —— Journey —— */
  {cat:'journey', q:'Walk us through the application journey end-to-end.',
   a:'Start Journey → Load Slides (upload or 5/10/20/30/40 brand sample) → inspect preview + feature table → choose audit scope → run the 10-step audit (one principle per step) → apply recommended actions / self-heal → compare input vs output and dwell bars → Finish → Next output / Report with executive KPIs and PPTX/DOCX/PDF downloads. Appendix covers CV algorithms, principles, tech stack, and this Q&A.'},
  {cat:'journey', q:'What happens on the Load Slides step?',
   a:'Users upload files or load a simulated brand batch. The portal shows a slide queue, SVG preview, raw or 0–1 scaled aesthetic variables, and an Excel-style feature table (10 X + Y). They pick whether the audit covers one selected slide or a brand sample set.'},
  {cat:'journey', q:'How does the 10-step audit UI work?',
   a:'Each step is one priority-ordered principle. The rail shows progress; the principle brief shows definition and requirement; live slide + dwell stack show Y before/after; the stage shows pass/fail, recommendation, heal action, and input vs output compare. Step journeys in the left panel jump to completed or current steps.'},
  {cat:'journey', q:'What does the Report / executive output contain?',
   a:'Sample size, dwell before/after, absolute and % uplift, principles cleared, compliance ring, before→after gallery, brand-set scorecard if batch, per-principle table, and branded downloads (PowerPoint, Word, PDF) for leadership.'},
  {cat:'journey', q:'Why is there an Appendix separate from Step journeys?',
   a:'Step journeys are the operational path (Load → principles → Report). Appendix holds reference material for a panel: CV how-it-works, full principle definitions, powered-by stack, and interview Q&A — without cluttering the main flow.'},

  /* —— Principles & model —— */
  {cat:'principles', q:'Name the 10 aesthetic principles in priority order.',
   a:'P1 Word limit; P2 Image:text ratio; P3 Object count; P4 Object-free space; P5 Text contrast; P6 Layout (centred); P7 Colour balance; P8 Background light; P9 Font size; P10 Resolution. Priority means earlier principles weigh more in dwell-time.'},
  {cat:'principles', q:'Give one example of definition vs requirement.',
   a:'Word limit — Definition: keep copy short so the claim is grasped at a glance. Requirement: total detected words ≤ 20; recommended action moves toward ~18 words. Definition is “why”; requirement is the measurable pass gate.'},
  {cat:'principles', q:'How is predicted dwell-time calculated?',
   a:'Each principle value is mapped to 0–1 attainment (poor→0, good→1; inverted principles flip the direction). Y ≈ 7 + 23 × weighted average of attainments, with weight = 11 − priority (P1 heaviest). Healing a fail toward target raises attainment and therefore Y.'},
  {cat:'principles', q:'What is the hypothesis you are validating?',
   a:'H₁: conforming slides to the 10 aesthetic principles increases predicted doctor dwell-time. The self-healing loop is the intervention; before/after Y and the MLR framing (X₁…X₁₀ → Y) are the validation story for the panel.'},
  {cat:'principles', q:'Why priority-order the principles instead of scoring them equally?',
   a:'Clinic attention is most hurt by text overload and clutter first. Priority weighting makes early fixes contribute more to Y and mirrors how a human reviewer would triage the worst issues before fine details like resolution.'},

  /* —— CV —— */
  {cat:'cv', q:'Which CV engines are used and what do they measure?',
   a:'PPOCR (PaddleOCR): text detection/recognition → words, text area, contrast ROIs. DexiNed: edge map → free space and centred layout. YOLOv3: object detection + NMS → object count and image footprint. OpenCV/NumPy: colour count, background light, font size, resolution.'},
  {cat:'cv', q:'Why can’t PowerPoint metadata alone score the slide?',
   a:'Many aesthetics are visual: contrast on a photo background, whitespace from edges, object clutter, true pixel density. Metadata may miss rendered appearance. CV reads the raster the doctor actually sees.'},
  {cat:'cv', q:'How do PPOCR and YOLO collaborate on image:text ratio?',
   a:'PPOCR estimates text region area; YOLO estimates image/object area. Together they target ≈ 70% image : 30% text. Each engine contributes a different geometry to the same principle.'},
  {cat:'cv', q:'Is the demo running live neural nets in the browser?',
   a:'No. The POC simulates measured values from a quality seed so the journey is demoable offline. The optional FastAPI backend is where real PPOCR/YOLO/DexiNed/OpenCV would measure uploaded slide images via POST /measure.'},
  {cat:'cv', q:'What would you watch for when integrating real CV models?',
   a:'Latency per slide, GPU cost, false positives on pharma icons, OCR errors on stylised fonts, calibration of poor/good anchors against labelled slides, and keeping front-end principle targets in sync with backend principles.py.'},

  /* —— Self-healing & architecture —— */
  {cat:'heal', q:'Explain the self-healing loop in one sentence.',
   a:'Measure → recommend → rectify the failing principle toward its target → re-ingest the corrected slide → continue to the next principle, preserving earlier fixes.'},
  {cat:'heal', q:'What does “re-ingest” mean here?',
   a:'After a heal, the slide’s feature values (and SVG preview) are updated as if the corrected slide re-entered the pipeline. Later steps see the healed state, not the original fail — so cumulative dwell uplift is coherent.'},
  {cat:'heal', q:'Describe the solution architecture stages.',
   a:'Ingest → extract metadata → CV feature engines → 10-step audit → self-healing → regression / dwell validation → serve (Dockerised API on Vertex AI / Cloud Run → Tableau + BigQuery), with executive packs for leadership.'},
  {cat:'heal', q:'How do you show the panel that a heal actually changed the slide?',
   a:'Input vs output compare (including maximized view), change notes on the principle, dwell stack with original/prior/current bars, and the executive before→after gallery on the Report page.'},
  {cat:'heal', q:'What if a principle already passes?',
   a:'No heal is required. The step records a pass, dwell contribution stays, and the journey advances. Healing is only for fails — that keeps the story honest and avoids unnecessary edits.'},

  /* —— Tech —— */
  {cat:'tech', q:'Why vanilla JS instead of React?',
   a:'The deliverable must open as a single HTML with no install, no CDN, and easy handoff. Vanilla modules concatenated by a small Node build guarantee that. Boundaries still map cleanly to components if we later adopt React/Vite.'},
  {cat:'tech', q:'How is the codebase organised?',
   a:'01-data (principles + brands) → 02-core (nav/state) → 03-render-slide → 04-load → 05-engine → 06-cv → 07-pptx. Order matters: later scripts use earlier globals. Optional FastAPI backend mirrors principles and model math.'},
  {cat:'tech', q:'How are PPTX/DOCX/PDF produced without a server?',
   a:'Client-side OOXML ZIP construction for PPTX/DOCX and a minimal PDF writer. Downloads are branded executive packs generated in the browser from the completed audit summary.'},
  {cat:'tech', q:'How would you productionise the API?',
   a:'Containerise FastAPI + CV deps with Docker; deploy on Cloud Run or Vertex; authenticate content teams; store feature rows and uplift in BigQuery; Tableau for dashboards; CI for smoke tests and principle/target sync checks.'},
  {cat:'tech', q:'What security / compliance angles matter for pharma slides?',
   a:'Keep uploads private (POC keeps files in-browser); in production use auth, encryption in transit, retention policies, audit logs, and avoid sending confidential brand assets to unmanaged third-party APIs. Validate that healed slides remain medically accurate — aesthetics must not alter claims.'},

  /* —— Out of box —— */
  {cat:'oob', q:'Could optimizing aesthetics ever hurt medical communication?',
   a:'Yes — if healing truncates mandatory safety text or distorts charts. Guardrails should freeze regulatory blocks, require human sign-off on claim regions, and treat aesthetic targets as soft constraints when they conflict with compliance copy.'},
  {cat:'oob', q:'Dwell-time is predicted, not observed. Isn’t that a leap?',
   a:'For the POC, Y is a transparent weighted function of principle attainment — a decision aid, not a clinical claim. Next step is calibrate against real detailing dwell or eye-tracking on a labelled set, then replace or blend the heuristic with a fitted model.'},
  {cat:'oob', q:'Why these 10 principles and not 20 design rules?',
   a:'They are measurable with CV/pixel stats, map to clinic readability, and stay few enough for a stepwise audit. More rules dilute priority and slow adoption. We can extend later once these ten are operationalised.'},
  {cat:'oob', q:'How do you handle brand guidelines that conflict with a principle?',
   a:'Make targets configurable per franchise; allow waiver with reason codes; report “guideline override” separately from aesthetic fail so medical brand teams keep control while still seeing the dwell trade-off.'},
  {cat:'oob', q:'What breaks at 10,000 slides / week?',
   a:'Browser-only simulation won’t; you need async job queues, GPU workers, caching of embeddings/detections, idempotent re-measure, and warehouse-first reporting. The UI becomes a review console over batch results, not an interactive heal for every slide.'},
  {cat:'oob', q:'How is this different from a generic “design QA” linter?',
   a:'It is domain-tied to MR–doctor detailing, uses CV on rendered slides, ties every fix to a predicted dwell outcome, and closes the loop with self-heal + executive evidence — not just static checklist warnings.'},

  /* —— General —— */
  {cat:'general', q:'Summarise AestheticIQ in 30 seconds.',
   a:'AestheticIQ is a self-healing visual aesthetic framework for medical brand slides. It measures 10 principles with computer vision, recommends and applies fixes, and raises predicted doctor dwell-time — demonstrated in a full browser journey with executive reporting.'},
  {cat:'general', q:'What was your role / what did you build?',
   a:'Tailor to your story. Example: owned the POC portal — journey UX, 10-step engine, dwell visualisation, CV walkthroughs, appendix (principles, stack, Q&A), and executive export packs — aligned to DRL’s detailing effectiveness goal.'},
  {cat:'general', q:'What would you do in the next 90 days if funded?',
   a:'Wire real CV in FastAPI on a labelled brand set; calibrate Y against observed engagement; add regulatory freeze regions; pilot with one therapy franchise; stand up BigQuery + Tableau scorecards; and replace simulation defaults with measured APIs behind the same UI.'},
  {cat:'general', q:'Biggest risk in the project?',
   a:'Treating predicted dwell as ground truth, or auto-healing copy that must stay medically exact. Mitigate with human-in-the-loop approval, clear POC labelling, and validation studies before autonomous production heals.'},
  {cat:'general', q:'How do you explain this to a non-technical director?',
   a:'We check each brand slide against ten clear visual rules, fix what fails, and show whether a doctor is likely to look longer. You get a simple before/after story and a pack you can download for the leadership meeting.'},
  {cat:'general', q:'What questions would you ask the panel / stakeholders?',
   a:'Which therapy brands to pilot first? Who signs off healed slides? Do we have any real dwell or detailing-duration data? Are there mandatory legal blocks that must never auto-edit? What is the acceptance bar for moving from POC to production?'}
];

let qaFilter = 'all';

function buildQaAppendix(){
  const filters=document.getElementById('qaFilters');
  const root=document.getElementById('qaRoot');
  if(!filters || !root) return;
  filters.innerHTML=QA_CATS.map(c=>`
    <button type="button" class="qa-chip${c.id===qaFilter?' on':''}" data-qa-cat="${c.id}" onclick="setQaFilter('${c.id}')">${c.label}</button>`).join('');
  renderQaList();
}

function setQaFilter(id){
  qaFilter=id||'all';
  document.querySelectorAll('.qa-chip').forEach(b=>b.classList.toggle('on', b.dataset.qaCat===qaFilter));
  renderQaList();
}

function qaMatches(item, term){
  if(!term) return true;
  const hay=(item.q+' '+item.a).toLowerCase();
  return hay.includes(term);
}

function renderQaList(){
  const root=document.getElementById('qaRoot');
  const count=document.getElementById('qaCount');
  if(!root) return;
  const term=(document.getElementById('qaSearch')?.value||'').trim().toLowerCase();
  const catLabel=Object.fromEntries(QA_CATS.map(c=>[c.id,c.label]));
  const items=QA_ITEMS.filter(it=>(qaFilter==='all'||it.cat===qaFilter) && qaMatches(it,term));
  if(count) count.textContent=items.length+' question'+(items.length===1?'':'s');
  if(!items.length){
    root.innerHTML=`<div class="qa-empty">No questions match this filter. Clear search or pick another category.</div>`;
    return;
  }
  const byCat={};
  items.forEach(it=>{ (byCat[it.cat]=byCat[it.cat]||[]).push(it); });
  const order=QA_CATS.filter(c=>c.id!=='all' && byCat[c.id]).map(c=>c.id);
  root.innerHTML=order.map(cat=>{
    const list=byCat[cat];
    return `<div class="qa-group">
      <div class="qa-group-h">${catLabel[cat]||cat} <span>${list.length}</span></div>
      <div class="qa-list">
        ${list.map((it,i)=>{
          const idx=QA_ITEMS.indexOf(it);
          return `<details class="qa-item" data-qa-idx="${idx}">
            <summary>
              <span class="qa-qmark">Q</span>
              <span class="qa-q">${it.q}</span>
            </summary>
            <div class="qa-a">
              <div class="qa-albl">Suggested answer</div>
              <p>${it.a}</p>
            </div>
          </details>`;
        }).join('')}
      </div>
    </div>`;
  }).join('');
}

function filterQa(){ renderQaList(); }

function expandAllQa(open){
  document.querySelectorAll('#qaRoot details.qa-item').forEach(d=>{ d.open=!!open; });
}

document.body.classList.add('mode-home');
document.addEventListener('DOMContentLoaded', ()=>{
  buildSideSteps();
  buildPrinciplesAppendix();
  buildStackAppendix();
  buildQaAppendix();
  initArchTour();
});
// P loads before this file finishes? Order is 01-data then 02-core — P exists.
buildSideSteps();
buildPrinciplesAppendix();
buildStackAppendix();
buildQaAppendix();
