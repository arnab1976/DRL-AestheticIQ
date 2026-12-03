/* AestheticIQ — Computer-vision coverage + feature-specific animated walkthroughs
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   CV MATRIX + FEATURE-SPECIFIC ALGORITHM ANIMATIONS
   ============================================================ */
function engCover(engName,pEng){
  return pEng.toLowerCase().includes(engName);
}

const CV_ALGOS = {
  ppocr: {
    key:'ppocr', name:'PPOCR', full:'PaddleOCR (PP-OCR)', role:'Text detection & recognition',
    color:'#2e7d46', accent:'good',
    blurb:'Reads every text region on the slide — even angled or over graphics — then turns that text into feature values.',
    features:[{pr:'P1',k:'Word limit',pi:0},{pr:'P2',k:'Image:text ratio',pi:1},{pr:'P5',k:'Text contrast',pi:4}]
  },
  dexined: {
    key:'dexined', name:'DexiNed', full:'Dense Extreme Inception Network for Edge Detection', role:'Edge & boundary mapping',
    color:'#1d7a8c', accent:'heal',
    blurb:'Predicts a dense edge map — where content boundaries are — without classifying objects.',
    features:[{pr:'P4',k:'Object-free space',pi:3},{pr:'P6',k:'Layout (centred)',pi:5}]
  },
  yolo: {
    key:'yolo', name:'YOLOv3', full:'You Only Look Once v3 (Darknet-53)', role:'Object detection & counting',
    color:'#c45c26', accent:'accent',
    blurb:'Detects discrete visual objects in one forward pass. After NMS the portal has counts and footprints.',
    features:[{pr:'P3',k:'Object count',pi:2},{pr:'P2',k:'Image:text ratio',pi:1}]
  }
};

/** Per algorithm × aesthetic principle — different execution path & animation */
const CV_PATHS = {
  'ppocr:0': {
    formula:'word_count = tokens(recognised_text)',
    out:'Word limit (words) · target ≤ 20',
    blurb:'For Word limit, PPOCR’s job ends in a token count — not layout or colour. Detect text → recognise → split into words.',
    steps:[
      {t:'Ingest slide raster', d:'Slide becomes an RGB image. PPOCR never reads PowerPoint XML for this feature.'},
      {t:'Detect every text polygon', d:'DB/EAST draws irregular boxes around titles, indication lines and chips.'},
      {t:'Recognise characters', d:'CRNN/SVTR turns each polygon into a Unicode string.'},
      {t:'Tokenise strings', d:'Whitespace and punctuation split produce a word list.'},
      {t:'Emit Word limit value', d:'Feature value = length of the word list. Pass if ≤ 20; heal target ≈ 18 words.'}
    ],
    stage(step, color){
      const a=step;
      return `
        <rect class="cv-scan ${a===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${color}"/>
        ${a>=1?`<g class="cv-fade">
          <polygon points="70,88 260,82 268,128 68,136" fill="rgba(46,125,70,.08)" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 4"/>
          <polygon points="80,190 340,184 348,250 76,258" fill="rgba(46,125,70,.08)" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 4"/>
          <polygon points="90,270 280,268 284,300 88,302" fill="rgba(46,125,70,.08)" stroke="${color}" stroke-width="2.5" stroke-dasharray="6 4"/>
          <text x="70" y="78" font-size="11" fill="${color}" font-weight="700">detect text regions</text>
        </g>`:''}
        ${a>=2?`<g class="cv-fade">
          <text x="85" y="112" font-size="13" font-weight="700" fill="#1f2a44">Febrilex · Paracetamol 650mg</text>
          <text x="95" y="220" font-size="12" fill="#5a6472">Indication · concise claim · dosing · safety</text>
          <text x="100" y="290" font-size="11" fill="#5a6472">Rapid onset · Once-daily</text>
        </g>`:''}
        ${a>=3?`<g class="cv-fade">
          <rect x="360" y="90" width="200" height="150" rx="10" fill="#fff" stroke="${color}"/>
          <text x="375" y="115" font-size="11" font-weight="700" fill="${color}">tokens</text>
          <text x="375" y="138" font-size="11" fill="#1f2a44">Febrilex</text>
          <text x="375" y="158" font-size="11" fill="#1f2a44">Paracetamol</text>
          <text x="375" y="178" font-size="11" fill="#1f2a44">Indication</text>
          <text x="375" y="198" font-size="11" fill="#1f2a44">concise · claim · …</text>
          <text x="375" y="222" font-size="12" font-weight="800" fill="${color}">count = 18</text>
        </g>`:''}
        ${a>=4?`<g class="cv-fade"><rect x="200" y="310" width="240" height="34" rx="8" fill="${color}"/><text x="320" y="332" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">P1 Word limit → 18 words ✓</text></g>`:''}`;
    }
  },
  'ppocr:1': {
    formula:'text_area% = Σ polygon_area(text_boxes) / slide_area',
    out:'Text footprint for Image:text ratio (pairs with YOLO image %)',
    blurb:'For Image:text ratio, PPOCR does not count words — it measures how much of the slide is covered by text polygons.',
    steps:[
      {t:'Ingest slide raster', d:'Same RGB slide; PPOCR’s contribution is geometric, not linguistic.'},
      {t:'Detect text polygons', d:'Every text region is outlined — titles, body, chips.'},
      {t:'Compute polygon areas', d:'Area of each irregular polygon is calculated in pixels.'},
      {t:'Sum → text footprint', d:'text_area = Σ areas. Convert to % of the full slide.'},
      {t:'Hand off to ratio', d:'Image% comes from YOLOv3. Ratio ≈ image% : text%. Target ≈ 70 : 30.'}
    ],
    stage(step, color){
      const a=step;
      return `
        <rect class="cv-scan ${a===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${color}"/>
        ${a>=1?`<g class="cv-fade">
          <polygon points="70,88 250,84 255,125 68,132" fill="rgba(46,125,70,.25)" stroke="${color}" stroke-width="2"/>
          <polygon points="300,100 520,105 515,150 295,142" fill="rgba(46,125,70,.25)" stroke="${color}" stroke-width="2"/>
          <polygon points="80,200 320,195 325,255 78,260" fill="rgba(46,125,70,.25)" stroke="${color}" stroke-width="2"/>
          <text x="70" y="78" font-size="11" fill="${color}" font-weight="700">text polygons (filled = area)</text>
        </g>`:''}
        ${a>=2?`<g class="cv-fade">
          <text x="80" y="115" font-size="11" font-weight="700" fill="${color}">A1</text>
          <text x="310" y="130" font-size="11" font-weight="700" fill="${color}">A2</text>
          <text x="90" y="230" font-size="11" font-weight="700" fill="${color}">A3</text>
        </g>`:''}
        ${a>=3?`<g class="cv-fade">
          <rect x="380" y="200" width="180" height="70" rx="10" fill="#fff" stroke="${color}"/>
          <text x="470" y="230" text-anchor="middle" font-size="12" fill="#5a6472">Σ areas</text>
          <text x="470" y="252" text-anchor="middle" font-size="16" font-weight="800" fill="${color}">28% text</text>
        </g>`:''}
        ${a>=4?`<g class="cv-fade"><rect x="160" y="300" width="320" height="34" rx="8" fill="${color}"/><text x="320" y="322" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">P2 · PPOCR text 28% + YOLO img → 70:30</text></g>`:''}`;
    }
  },
  'ppocr:4': {
    formula:'contrast = L_text ÷ L_local_background  (per text ROI)',
    out:'Text contrast (:1) · target ≥ 4.5',
    blurb:'For Text contrast, PPOCR only locates text ROIs. Luminance sampling (with OpenCV) happens inside those polygons — not on the whole slide.',
    steps:[
      {t:'Ingest slide raster', d:'RGB slide ready for detection + local sampling.'},
      {t:'Detect text ROIs', d:'PPOCR polygons mark exactly where ink sits.'},
      {t:'Sample ink luminance', d:'Inside each ROI, measure mean luminance of dark (text) pixels.'},
      {t:'Sample local background', d:'A ring around the polygon measures nearby background luminance.'},
      {t:'Ratio → contrast feature', d:'contrast = L_text ÷ L_bg (WCAG-style). Pass if ≥ 4.5 : 1.'}
    ],
    stage(step, color){
      const a=step;
      return `
        <rect class="cv-scan ${a===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${color}"/>
        ${a>=1?`<g class="cv-fade">
          <polygon points="70,100 280,95 285,145 68,152" fill="none" stroke="${color}" stroke-width="2.5" stroke-dasharray="5 4"/>
          <text x="85" y="128" font-size="14" font-weight="800" fill="#1f2a44">Febrilex</text>
          <text x="70" y="88" font-size="11" fill="${color}" font-weight="700">text ROI</text>
        </g>`:''}
        ${a>=2?`<g class="cv-fade">
          <circle cx="120" cy="120" r="10" fill="#1f2a44"/>
          <text x="140" y="124" font-size="11" font-weight="700" fill="#1f2a44">L_text ≈ dark</text>
        </g>`:''}
        ${a>=3?`<g class="cv-fade">
          <circle cx="250" cy="120" r="18" fill="none" stroke="#c45c26" stroke-width="2.5"/>
          <circle cx="250" cy="120" r="6" fill="#eef2f7" stroke="#c45c26"/>
          <text x="278" y="124" font-size="11" font-weight="700" fill="#c45c26">L_bg (local ring)</text>
        </g>`:''}
        ${a>=4?`<g class="cv-fade">
          <rect x="360" y="200" width="200" height="80" rx="10" fill="#fff" stroke="${color}"/>
          <text x="460" y="235" text-anchor="middle" font-size="12" fill="#5a6472">L_text ÷ L_bg</text>
          <text x="460" y="260" text-anchor="middle" font-size="18" font-weight="800" fill="${color}">7.1 : 1</text>
          <rect x="200" y="310" width="240" height="34" rx="8" fill="${color}"/>
          <text x="320" y="332" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">P5 Text contrast → 7.1:1 ✓</text>
        </g>`:''}`;
    }
  },
  'dexined:3': {
    formula:'free% = 100 × (1 − content_pixels / total_pixels)',
    out:'Object-free space (%) · target ≥ 30',
    blurb:'For Object-free space, DexiNed builds an edge silhouette; everything outside that silhouette is counted as whitespace.',
    steps:[
      {t:'Ingest slide raster', d:'RGB slide into DexiNed’s multi-scale edge network.'},
      {t:'Predict dense edges', d:'Soft edge map outlines panels, charts and chips.'},
      {t:'Threshold → silhouette', d:'Strong edges form a binary content mask.'},
      {t:'Invert → free pixels', d:'Pixels outside the mask are free space.'},
      {t:'Emit free-space %', d:'free% = unoccupied / total × 100. Pass if ≥ 30%.'}
    ],
    stage(step, color){
      const a=step;
      return `
        <rect class="cv-scan ${a===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${color}"/>
        ${a>=1?`<g class="cv-fade">
          <path d="M70,100 H260 V260 H70 Z M290,95 H530 V210 H290 Z M90,285 H240" fill="none" stroke="${color}" stroke-width="2.2"/>
          <text x="70" y="88" font-size="11" fill="${color}" font-weight="700">edge probability</text>
        </g>`:''}
        ${a>=2?`<g class="cv-fade">
          <rect x="70" y="100" width="190" height="160" fill="rgba(29,122,140,.28)" stroke="${color}"/>
          <rect x="290" y="95" width="240" height="115" fill="rgba(29,122,140,.28)" stroke="${color}"/>
          <text x="70" y="88" font-size="11" fill="${color}" font-weight="700">content silhouette</text>
        </g>`:''}
        ${a>=3?`<g class="cv-fade">
          <rect x="40" y="50" width="560" height="260" fill="rgba(46,125,70,.12)"/>
          <rect x="70" y="100" width="190" height="160" fill="#fff" stroke="${color}"/>
          <rect x="290" y="95" width="240" height="115" fill="#fff" stroke="${color}"/>
          <text x="400" y="280" font-size="11" font-weight="700" fill="#2e7d46">green = free space</text>
        </g>`:''}
        ${a>=4?`<g class="cv-fade"><rect x="200" y="310" width="240" height="34" rx="8" fill="${color}"/><text x="320" y="332" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">P4 Free space → 38% ✓</text></g>`:''}`;
    }
  },
  'dexined:5': {
    formula:'centre% = content_mass(centre 3×3 cells) ÷ total_content_mass',
    out:'Layout (centred) (%) · target ≥ 70% in centre cells',
    blurb:'For Layout (centred), DexiNed’s silhouette is projected onto a 3×3 grid. The feature is how much content mass sits in the middle cells — not how much whitespace exists.',
    steps:[
      {t:'Ingest slide raster', d:'RGB slide into DexiNed.'},
      {t:'Edge map → silhouette', d:'Content boundaries become a mass map.'},
      {t:'Overlay 3×3 grid', d:'Slide divided into nine equal cells.'},
      {t:'Bin content mass', d:'Each cell gets a share of silhouette pixels.'},
      {t:'Centre-cell share', d:'centre% = mass in middle cells ÷ total. Pass if ≥ 70%.'}
    ],
    stage(step, color){
      const a=step;
      const cells=[0,1,2].map(r=>[0,1,2].map(c=>{
        const x=90+c*150, y=90+r*70;
        const centre=(r===1&&c===1)||(r===1&&c===0)||(r===1&&c===2)||(r===0&&c===1)||(r===2&&c===1);
        const fill = a>=3 ? (centre?'rgba(29,122,140,.4)':'rgba(0,0,0,.05)') : 'rgba(0,0,0,.03)';
        return `<rect x="${x}" y="${y}" width="140" height="60" fill="${fill}" stroke="${color}" stroke-width="1.2"/>`;
      }).join('')).join('');
      return `
        <rect class="cv-scan ${a===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${color}"/>
        ${a>=1?`<g class="cv-fade">
          <ellipse cx="320" cy="185" rx="120" ry="70" fill="rgba(29,122,140,.25)" stroke="${color}"/>
          <text x="70" y="78" font-size="11" fill="${color}" font-weight="700">content mass</text>
        </g>`:''}
        ${a>=2?`<g class="cv-fade">${cells}<text x="90" y="82" font-size="11" fill="${color}" font-weight="700">3×3 grid</text></g>`:''}
        ${a>=3&&a<4?`<g class="cv-fade"><text x="320" y="300" text-anchor="middle" font-size="12" font-weight="700" fill="${color}">centre cells highlighted</text></g>`:''}
        ${a>=4?`<g class="cv-fade"><rect x="200" y="310" width="240" height="34" rx="8" fill="${color}"/><text x="320" y="332" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">P6 Layout → 82% centred ✓</text></g>`:''}`;
    }
  },
  'yolo:2': {
    formula:'object_count = |bounding_boxes after NMS|',
    out:'Object count · target ≤ 6',
    blurb:'For Object count, YOLOv3’s final number is a count of distinct boxes after Non-Maximum Suppression — duplicates must not inflate the score.',
    steps:[
      {t:'Ingest & resize', d:'Slide mapped to YOLO’s input grid (e.g. 416×416).'},
      {t:'Predict anchors', d:'Darknet-53 proposes boxes at three scales.'},
      {t:'Score objectness', d:'Keep boxes with high confidence (hero, chart, chips…).'},
      {t:'Apply NMS', d:'Overlapping duplicates collapse to one box per object.'},
      {t:'Emit object count', d:'Feature = number of surviving boxes. Pass if ≤ 6.'}
    ],
    stage(step, color){
      const a=step;
      return `
        <rect class="cv-scan ${a===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${color}"/>
        ${a>=1?`<g class="cv-fade" opacity=".45">${Array.from({length:5},(_,r)=>Array.from({length:7},(_,c)=>`<rect x="${60+c*75}" y="${70+r*48}" width="75" height="48" fill="none" stroke="${color}" stroke-width=".8"/>`).join('')).join('')}</g>`:''}
        ${a>=2?`<g class="cv-fade">
          <rect x="80" y="95" width="130" height="110" fill="none" stroke="${color}" stroke-width="2.5" rx="4"/>
          <text x="85" y="90" font-size="10" fill="${color}" font-weight="700">0.91</text>
          <rect x="280" y="100" width="110" height="80" fill="none" stroke="${color}" stroke-width="2.5" rx="4"/>
          <text x="285" y="95" font-size="10" fill="${color}" font-weight="700">0.87</text>
          <rect x="100" y="250" width="85" height="40" fill="none" stroke="${color}" stroke-width="2.5" rx="4"/>
          <rect x="210" y="250" width="85" height="40" fill="none" stroke="${color}" stroke-width="2.5" rx="4"/>
          <rect x="320" y="250" width="85" height="40" fill="none" stroke="${color}" stroke-width="2.5" rx="4"/>
          ${a===2?`<rect x="105" y="255" width="85" height="40" fill="none" stroke="#c44536" stroke-width="1.5" stroke-dasharray="4 3"/>`:''}
        </g>`:''}
        ${a>=3?`<g class="cv-fade"><text x="100" y="245" font-size="11" font-weight="700" fill="#2e7d46">NMS · duplicates removed</text></g>`:''}
        ${a>=4?`<g class="cv-fade"><rect x="200" y="310" width="240" height="34" rx="8" fill="${color}"/><text x="320" y="332" text-anchor="middle" font-size="13" font-weight="800" fill="#fff">P3 Object count → 5 ✓</text></g>`:''}`;
    }
  },
  'yolo:1': {
    formula:'img% = Σ box_area(objects) / slide_area × 100',
    out:'Image share for Image:text ratio (pairs with PPOCR text %)',
    blurb:'For Image:text ratio, YOLOv3 does not count objects — it sums the area of detected visual boxes to estimate how much of the slide is “image”.',
    steps:[
      {t:'Ingest & detect', d:'YOLO finds hero art, charts, icons and photo regions.'},
      {t:'Keep high-score boxes', d:'Objectness filter keeps reliable visual regions.'},
      {t:'NMS clean-up', d:'Overlaps removed so area is not double-counted.'},
      {t:'Sum box areas', d:'img_area = Σ width×height of surviving boxes.'},
      {t:'Emit image %', d:'img% of slide. Combined with PPOCR text% → 70 : 30 target.'}
    ],
    stage(step, color){
      const a=step;
      return `
        <rect class="cv-scan ${a===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${color}"/>
        ${a>=1?`<g class="cv-fade">
          <rect x="70" y="95" width="180" height="150" fill="rgba(196,92,38,.22)" stroke="${color}" stroke-width="2.5" rx="6"/>
          <rect x="280" y="100" width="220" height="100" fill="rgba(196,92,38,.22)" stroke="${color}" stroke-width="2.5" rx="6"/>
          <rect x="90" y="265" width="100" height="40" fill="rgba(196,92,38,.22)" stroke="${color}" stroke-width="2" rx="4"/>
          <text x="70" y="88" font-size="11" fill="${color}" font-weight="700">visual boxes (area fill)</text>
        </g>`:''}
        ${a>=2?`<g class="cv-fade"><text x="80" y="120" font-size="11" font-weight="700" fill="${color}">hero</text><text x="295" y="125" font-size="11" font-weight="700" fill="${color}">chart</text></g>`:''}
        ${a>=3?`<g class="cv-fade">
          <rect x="400" y="230" width="160" height="60" rx="10" fill="#fff" stroke="${color}"/>
          <text x="480" y="255" text-anchor="middle" font-size="11" fill="#5a6472">Σ box areas</text>
          <text x="480" y="278" text-anchor="middle" font-size="16" font-weight="800" fill="${color}">72% img</text>
        </g>`:''}
        ${a>=4?`<g class="cv-fade"><rect x="150" y="310" width="340" height="34" rx="8" fill="${color}"/><text x="320" y="332" text-anchor="middle" font-size="12" font-weight="800" fill="#fff">P2 · YOLO img 72% + PPOCR text → 70:30</text></g>`:''}`;
    }
  }
};

const CVMAP = {
  ppocr: [
    {pr:'P1', k:'Word limit', how:'Detect → recognise → tokenise → word_count'},
    {pr:'P2', k:'Image:text ratio', how:'Sum text polygon areas → text% for the ratio'},
    {pr:'P5', k:'Text contrast', how:'Locate text ROIs → local luminance contrast'}
  ],
  dexined: [
    {pr:'P4', k:'Object-free space', how:'Edge silhouette → invert → free%'},
    {pr:'P6', k:'Layout (centred)', how:'Silhouette mass on 3×3 grid → centre%'}
  ],
  yolo: [
    {pr:'P3', k:'Object count', how:'Detect → NMS → count boxes'},
    {pr:'P2', k:'Image:text ratio', how:'Sum object box areas → img% for the ratio'}
  ]
};

function algosForPrinciple(pi){
  const eng=(P[pi]&&P[pi].eng||'').toLowerCase();
  const keys=[];
  if(eng.includes('ppocr')||eng.includes('paddle')) keys.push('ppocr');
  if(eng.includes('dexined')) keys.push('dexined');
  if(eng.includes('yolo')) keys.push('yolo');
  return keys;
}

function cvPathKey(algoKey, pi){
  return algoKey+':'+pi;
}

function cvAlgoButtonsHtml(pi, {compact=false}={}){
  const keys=algosForPrinciple(pi);
  if(!keys.length) return '';
  const p=P[pi];
  return `<div class="cv-algo-btns ${compact?'compact':''}">`+
    keys.map(k=>{
      const a=CV_ALGOS[k];
      const label = compact
        ? `▶ How ${a.name} → ${p.k}`
        : `▶ How ${a.name} measures ${p.k}`;
      return `<button type="button" class="btn ghost sm cv-algo-btn" data-algo="${k}" onclick="openCvWalkthrough('${k}',${pi})">${label}</button>`;
    }).join('')+
    `</div>`;
}

(function buildCvMatrix(){
  const tb=document.querySelector('#cvMatrix tbody');
  if(!tb) return;
  P.forEach((p,i)=>{
    const tr=document.createElement('tr');
    const cols=[['ppocr','p'],['dexined','d'],['yolo','y'],['opencv','']];
    let cells='';
    cols.forEach(([name,cls])=>{
      const nm = name==='yolo'?'yolov3':name;
      const covered = p.eng.toLowerCase().includes(nm) || (name==='opencv'&&p.eng.toLowerCase().includes('opencv'));
      cells+=`<td>${covered?`<span class="yes ${cls||'p'}">●</span>`:'<span class="no">·</span>'}</td>`;
    });
    const btns=cvAlgoButtonsHtml(i,{compact:true});
    tr.innerHTML=`<td><div class="cv-matrix-feat"><span>${p.pr}  ${p.k}</span>${btns}</div></td>${cells}`;
    tb.appendChild(tr);
  });
})();

function buildCvMaps(){
  for(const key in CVMAP){
    const el=document.getElementById('map-'+key); if(!el) continue;
    el.innerHTML='';
    const a=CV_ALGOS[key];
    CVMAP[key].forEach((m, idx)=>{
      const feat=a.features[idx];
      const d=document.createElement('div');d.className='cvcard';
      d.innerHTML=`<div class="pn">${m.pr}</div><h4>${m.k}</h4><p>${m.how}</p>
        <button type="button" class="btn ghost sm cv-algo-btn" style="margin-top:8px" onclick="openCvWalkthrough('${key}',${feat.pi})">▶ Animated path for ${m.pr}</button>`;
      el.appendChild(d);
    });
  }
  ['ppocr','dexined','yolo'].forEach(key=>{
    const panel=document.querySelector(`.cvpanel[data-cv="${key}"]`);
    if(!panel || panel.querySelector('.cv-walk-cta')) return;
    const a=CV_ALGOS[key];
    const cta=document.createElement('div');
    cta.className='cv-walk-cta';
    const featBtns=a.features.map(f=>
      `<button type="button" class="btn ghost sm" onclick="openCvWalkthrough('${key}',${f.pi})">▶ ${f.pr} ${f.k}</button>`
    ).join('');
    cta.innerHTML=`<div style="display:flex;flex-wrap:wrap;gap:8px;align-items:center">
        <button type="button" class="btn ${a.accent==='heal'?'heal':''} cv-algo-btn" onclick="openCvWalkthrough('${key}')">▶ Overview · all ${a.name} features</button>
        ${featBtns}
      </div>
      <span class="cv-walk-hint">Each feature has its own animated execution path — ${a.name} works differently per principle.</span>`;
    const map=panel.querySelector('.cvmap');
    if(map) panel.insertBefore(cta, map);
    else panel.appendChild(cta);
  });
}
buildCvMaps();
document.querySelectorAll('.cvtab button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.cvtab button').forEach(x=>x.classList.remove('on'));b.classList.add('on');
  document.querySelectorAll('.cvpanel').forEach(p=>p.classList.toggle('on',p.dataset.cv===b.dataset.cv));
});

/* ---- Interactive walkthrough modal ---- */
let cvWalkTimer=null;
let cvWalkState={key:null, step:0, playing:false, focusPi:null};

function cvActivePath(){
  const {key, focusPi}=cvWalkState;
  if(typeof focusPi==='number' && CV_PATHS[cvPathKey(key, focusPi)]){
    return CV_PATHS[cvPathKey(key, focusPi)];
  }
  return null;
}

function cvOverviewSteps(key){
  const a=CV_ALGOS[key];
  return [
    {t:`What ${a.name} is for`, d:a.blurb},
    ...a.features.map(f=>{
      const path=CV_PATHS[cvPathKey(key, f.pi)];
      return {t:`${f.pr} ${f.k}`, d:(path&&path.blurb)||'Feature-specific path', pi:f.pi};
    }),
    {t:'Open a feature path', d:'Pick a principle chip above — or from the coverage matrix — to play the dedicated animation for that feature.'}
  ];
}

function cvStageSvg(key, stepIdx, focusPi){
  const a=CV_ALGOS[key];
  const path = (typeof focusPi==='number') ? CV_PATHS[cvPathKey(key, focusPi)] : null;
  const steps = path ? path.steps : cvOverviewSteps(key);
  const active=Math.min(Math.max(stepIdx,0), steps.length-1);
  let overlays='';
  if(path && typeof path.stage==='function'){
    overlays=path.stage(active, a.color);
  }else{
    // Overview: show feature chips lighting up
    overlays=`<rect class="cv-scan ${active===0?'on':''}" x="40" y="40" width="560" height="8" rx="4" fill="${a.color}"/>`;
    a.features.forEach((f,i)=>{
      const on=active===i+1;
      const x=70+i*180;
      overlays+=`<g class="cv-fade">
        <rect x="${x}" y="140" width="160" height="90" rx="12" fill="${on?a.color:'#fff'}" stroke="${a.color}" stroke-width="2"/>
        <text x="${x+80}" y="175" text-anchor="middle" font-size="12" font-weight="800" fill="${on?'#fff':a.color}">${f.pr}</text>
        <text x="${x+80}" y="198" text-anchor="middle" font-size="11" fill="${on?'#fff':'#5a6472'}">${f.k}</text>
      </g>`;
    });
    if(active>=a.features.length+1){
      overlays+=`<text x="320" y="280" text-anchor="middle" font-size="12" font-weight="700" fill="${a.color}">Select a feature chip to see its unique pipeline</text>`;
    }
  }
  const label = path && P[focusPi]
    ? `${a.name} → ${P[focusPi].pr} ${P[focusPi].k} · step ${active+1}/${steps.length}`
    : `${a.name} overview · step ${active+1}/${steps.length}`;
  return `<svg viewBox="0 0 640 360" class="cv-stage-svg" xmlns="http://www.w3.org/2000/svg">
    <rect width="640" height="360" rx="12" fill="#f4f7fb"/>
    <rect x="40" y="50" width="560" height="260" rx="10" fill="#fff" stroke="#cfd6e2"/>
    <rect x="40" y="50" width="560" height="8" fill="#1f2a44"/>
    <text x="56" y="90" font-size="14" font-weight="800" fill="#1f2a44">Sample detailing slide</text>
    <text x="56" y="110" font-size="11" fill="#5a6472">Dr. Reddy's · HCP visual</text>
    <rect x="56" y="130" width="160" height="100" rx="8" fill="#eef2f7"/>
    <rect x="240" y="130" width="200" height="70" rx="8" fill="#eef2f7"/>
    <rect x="56" y="250" width="80" height="36" rx="6" fill="#fde8dc"/>
    <rect x="148" y="250" width="80" height="36" rx="6" fill="#e7f5ee"/>
    <rect x="240" y="250" width="80" height="36" rx="6" fill="#e3eef8"/>
    ${overlays}
    <text x="320" y="340" text-anchor="middle" font-size="11" fill="#5a6472">${label}</text>
  </svg>`;
}

function renderCvWalkthrough(){
  const {key, step, playing, focusPi}=cvWalkState;
  const a=CV_ALGOS[key]; if(!a) return;
  const path=cvActivePath();
  const steps=path?path.steps:cvOverviewSteps(key);
  const body=document.getElementById('cvWalkBody');
  const title=document.getElementById('cvWalkTitle');
  const featTabs=a.features.map(f=>{
    const on=focusPi===f.pi;
    return `<button type="button" class="cv-feat-tab ${on?'on':''}" onclick="openCvWalkthrough('${key}',${f.pi})">${f.pr} ${f.k}</button>`;
  }).join('')+`<button type="button" class="cv-feat-tab ${focusPi==null?'on':''}" onclick="openCvWalkthrough('${key}')">Overview</button>`;

  if(title){
    title.textContent = path && P[focusPi]
      ? `${a.name} → ${P[focusPi].pr} ${P[focusPi].k}`
      : `${a.name} · ${a.role}`;
  }
  const ey=document.getElementById('cvWalkEy');
  if(ey) ey.textContent = path && P[focusPi]
    ? `Computer vision · ${a.full} · feature-specific path`
    : `Computer vision · ${a.full}`;

  const blurb = path ? path.blurb : a.blurb;
  const focusNote = path && P[focusPi]
    ? `<div class="cv-focus"><b>${P[focusPi].pr} ${P[focusPi].k}</b> — ${a.name} executes this feature differently from its other principles. Target: <b>${P[focusPi].tgt}</b></div>`
    : `<div class="cv-focus">Overview mode — pick a principle chip to see the dedicated animation for that feature.</div>`;

  body.innerHTML=`
    <div class="cv-feat-tabs">${featTabs}</div>
    ${focusNote}
    <p class="desc" style="margin:0 0 12px">${blurb}</p>
    <div class="cv-walk-grid">
      <div class="cv-stage-wrap">
        <div class="cv-stage" id="cvStage">${cvStageSvg(key, step, focusPi)}</div>
        <div class="cv-stage-ctrl">
          <button type="button" class="btn ghost sm" onclick="cvWalkPrev()" ${step===0?'disabled':''}>← Prev step</button>
          <button type="button" class="btn sm" id="cvPlayBtn" onclick="cvWalkTogglePlay()">${playing?'⏸ Pause':'▶ Play animation'}</button>
          <button type="button" class="btn ghost sm" onclick="cvWalkNext()" ${step>=steps.length-1?'disabled':''}>Next step →</button>
        </div>
      </div>
      <div class="cv-steps">
        <div class="cv-steps-h">${path?'Feature execution pipeline':'Algorithm overview'}</div>
        ${steps.map((s,i)=>`<button type="button" class="cv-step ${i===step?'on':''} ${i<step?'done':''}" onclick="${s.pi!=null?`openCvWalkthrough('${key}',${s.pi})`:`cvWalkGoto(${i})`}">
          <span class="n">${i+1}</span>
          <span class="body"><b>${s.t}</b><small>${s.d}</small></span>
        </button>`).join('')}
      </div>
    </div>
    ${path?`<div class="cv-feat-block">
      <div class="cv-steps-h">This path’s feature output</div>
      <div class="cv-feat-row">
        <div class="cv-feat focus">
          <div class="pn">${P[focusPi].pr}</div>
          <h4>${P[focusPi].k}</h4>
          <code>${path.formula}</code>
          <div class="out">→ ${path.out}</div>
        </div>
        ${a.features.filter(f=>f.pi!==focusPi).map(f=>{
          const other=CV_PATHS[cvPathKey(key,f.pi)];
          return `<div class="cv-feat" style="cursor:pointer" onclick="openCvWalkthrough('${key}',${f.pi})">
            <div class="pn">${f.pr}</div>
            <h4>${f.k}</h4>
            <p style="margin:0;font-size:12px;color:var(--grey)">Different path — click to compare</p>
            <div class="out">${other?other.out:''}</div>
          </div>`;
        }).join('')}
      </div>
    </div>`:`<div class="cv-feat-block">
      <div class="cv-steps-h">Features ${a.name} covers — each has its own animation</div>
      <div class="cv-feat-row">
        ${a.features.map(f=>{
          const fp=CV_PATHS[cvPathKey(key,f.pi)];
          return `<div class="cv-feat" style="cursor:pointer" onclick="openCvWalkthrough('${key}',${f.pi})">
            <div class="pn">${f.pr}</div>
            <h4>${f.k}</h4>
            <code>${fp?fp.formula:''}</code>
            <div class="out">▶ Play ${f.pr} path</div>
          </div>`;
        }).join('')}
      </div>
    </div>`}`;
}

function openCvWalkthrough(key, focusPi){
  if(!CV_ALGOS[key]) return;
  cvWalkStop();
  const pi=typeof focusPi==='number'?focusPi:null;
  cvWalkState={key, step:0, playing:false, focusPi:pi};
  const modal=document.getElementById('cvWalkModal');
  renderCvWalkthrough();
  if(modal){ modal.hidden=false; document.body.classList.add('modal-open'); }
}
function closeCvWalkthrough(){
  cvWalkStop();
  const modal=document.getElementById('cvWalkModal');
  if(modal) modal.hidden=true;
  const scaleOpen=document.getElementById('scaleMapModal') && !document.getElementById('scaleMapModal').hidden;
  const cmpOpen=document.getElementById('slideCompareModal') && !document.getElementById('slideCompareModal').hidden;
  if(!scaleOpen && !cmpOpen) document.body.classList.remove('modal-open');
}
function cvWalkGoto(i){
  cvWalkStop();
  cvWalkState.step=i;
  cvWalkState.playing=false;
  renderCvWalkthrough();
}
function cvWalkPrev(){ if(cvWalkState.step>0) cvWalkGoto(cvWalkState.step-1); }
function cvWalkNext(){
  const path=cvActivePath();
  const steps=path?path.steps:cvOverviewSteps(cvWalkState.key);
  if(cvWalkState.step < steps.length-1) cvWalkGoto(cvWalkState.step+1);
  else cvWalkStop();
}
function cvWalkStop(){
  if(cvWalkTimer){ clearInterval(cvWalkTimer); cvWalkTimer=null; }
  cvWalkState.playing=false;
}
function cvWalkTogglePlay(){
  if(cvWalkState.playing){ cvWalkStop(); renderCvWalkthrough(); return; }
  cvWalkState.playing=true;
  renderCvWalkthrough();
  cvWalkTimer=setInterval(()=>{
    const path=cvActivePath();
    const steps=path?path.steps:cvOverviewSteps(cvWalkState.key);
    if(cvWalkState.step >= steps.length-1){
      cvWalkStop();
      renderCvWalkthrough();
      return;
    }
    cvWalkState.step++;
    renderCvWalkthrough();
  }, 1300);
}

document.getElementById('cvWalkModal')?.addEventListener('click', e=>{
  if(e.target.id==='cvWalkModal') closeCvWalkthrough();
});
document.addEventListener('keydown', e=>{
  if(e.key==='Escape') closeCvWalkthrough();
});
