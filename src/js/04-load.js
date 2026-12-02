/* AestheticIQ — Load view: upload, sample batches, queue, Excel table
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   UPLOAD + SAMPLE BATCH
   ============================================================ */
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
  queue.push(s);renderQueue();selectSlide(s.id);toast('Added "'+nm+'"');
}
function loadSimBatch(n){
  queue=[]; selId=null;                       // fresh batch of exactly n brands
  for(let i=0;i<n && i<SAMPLE_BRANDS.length;i++){
    const b=SAMPLE_BRANDS[i];
    queue.push(makeSlide(b.br, b.q, b.th, {mol:b.mol, hue:b.hue}));
  }
  renderQueue();if(queue.length)selectSlide(queue[0].id);
  toast('Loaded '+n+'-brand sample set');
}
function clearQueue(){queue=[];selId=null;renderQueue();document.getElementById('inspectWrap').style.display='none';document.getElementById('xlsCard').style.display='none';document.getElementById('toEngineBtn').disabled=true;}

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
    d.onclick=()=>selectSlide(s.id);
    q.appendChild(d);
  });
  renderXls();
}

function selectSlide(id){
  selId=id;renderQueue();
  const s=queue.find(x=>x.id===id);if(!s)return;
  document.getElementById('inspectWrap').style.display='grid';
  document.getElementById('xlsCard').style.display='block';
  document.getElementById('toEngineBtn').disabled=false;
  document.getElementById('inspName').textContent='· '+s.name;
  document.getElementById('inspSlide').innerHTML = s.imgURL?`<img src="${s.imgURL}" style="width:100%;height:100%;object-fit:contain;background:#fff">`:slideHTML(s);
  const pass=s.vals.filter(o=>passes(o.p,o.v)).length;
  document.getElementById('inspMsg').innerHTML=`Measured on ingest · <b>${pass}/10</b> principles currently pass · predicted dwell-time <b>${s.dwell}s</b>.`;
  // variable cards
  const vw=document.getElementById('varWrap');vw.innerHTML='';
  s.vals.forEach(o=>{
    const ok=passes(o.p,o.v);
    const val=typeof o.v==='number'?o.v+o.p.unit:o.v;
    const c=document.createElement('div');c.className='varc '+(ok?'ok':'no');
    c.innerHTML=`<div class="mk">${ok?'✅':'⚠️'}</div><div class="vk"><span class="pr">${o.p.pr}</span>${o.p.k}</div><div class="vv" style="color:${ok?'var(--good)':'var(--bad)'}">${val}</div><div class="vt">target ${o.p.tgt}</div>`;
    vw.appendChild(c);
  });
  const dep=document.createElement('div');dep.className='varc dep';
  dep.innerHTML=`<div class="mk">⏱️</div><div class="vk">DEPENDENT VARIABLE</div><div class="vv">${s.dwell}s</div><div class="vt">doctor dwell-time (Y)</div>`;
  vw.appendChild(dep);
}

function renderXls(){
  const t=document.getElementById('xlsTable');
  let head='<thead><tr><th>Brand slide</th>';
  P.forEach(p=>head+=`<th>${p.pr} ${p.k}</th>`);
  head+='<th>Dwell-time (Y)</th></tr></thead>';
  let body='<tbody>';
  queue.forEach(s=>{
    body+=`<tr><td>${s.name}</td>`;
    s.vals.forEach(o=>{const ok=passes(o.p,o.v);const val=typeof o.v==='number'?o.v:o.v;body+=`<td class="hl ${ok?'cellgood':'cellbad'}">${val}</td>`;});
    body+=`<td class="hl" style="color:var(--accent)">${s.dwell}s</td></tr>`;
  });
  body+='</tbody>';
  t.innerHTML=head+body;
}
