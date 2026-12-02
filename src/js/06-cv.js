/* AestheticIQ — Computer-vision coverage matrix + mappings
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   CV MATRIX + MAPPINGS
   ============================================================ */
function engCover(engName,pEng){
  return pEng.toLowerCase().includes(engName);
}
(function buildCvMatrix(){
  const tb=document.querySelector('#cvMatrix tbody');
  P.forEach((p,i)=>{
    const tr=document.createElement('tr');
    const cols=[['ppocr','p'],['dexined','d'],['yolo','y'],['opencv','']];
    let cells='';
    cols.forEach(([name,cls])=>{
      const nm = name==='yolo'?'yolov3':name;
      const covered = p.eng.toLowerCase().includes(nm) || (name==='opencv'&&p.eng.toLowerCase().includes('opencv'));
      cells+=`<td>${covered?`<span class="yes ${cls||'p'}">●</span>`:'<span class="no">·</span>'}</td>`;
    });
    tr.innerHTML=`<td>${p.pr}  ${p.k}</td>${cells}`;
    tb.appendChild(tr);
  });
})();

const CVMAP = {
  ppocr: [
    {pr:"P1", k:"Word limit", how:"Detects and counts every word on the slide — the raw input to the ≤20-word rule."},
    {pr:"P2", k:"Image:text ratio", how:"Measures the pixel area occupied by text, paired with YOLOv3's object area to form the ratio."},
    {pr:"P5", k:"Text contrast", how:"Locates text regions so contrast is sampled on the actual text, not the whole slide."},
  ],
  dexined: [
    {pr:"P4", k:"Object-free space", how:"Edge map separates content pixels from whitespace, giving the % of free space."},
    {pr:"P6", k:"Layout (centred)", how:"Boundaries reveal where content sits, testing alignment to the central 3×3 cells."},
  ],
  yolo: [
    {pr:"P3", k:"Object count", how:"Detects distinct objects; NMS removes duplicate boxes so the count of ≤6 is accurate."},
    {pr:"P2", k:"Image:text ratio", how:"Supplies the image/object footprint that pairs with PPOCR's text area."},
  ],
};
function buildCvMaps(){
  for(const key in CVMAP){
    const el=document.getElementById('map-'+key);el.innerHTML='';
    CVMAP[key].forEach(m=>{
      const d=document.createElement('div');d.className='cvcard';
      d.innerHTML=`<div class="pn">${m.pr}</div><h4>${m.k}</h4><p>${m.how}</p>`;
      el.appendChild(d);
    });
  }
}
buildCvMaps();
document.querySelectorAll('.cvtab button').forEach(b=>b.onclick=()=>{
  document.querySelectorAll('.cvtab button').forEach(x=>x.classList.remove('on'));b.classList.add('on');
  document.querySelectorAll('.cvpanel').forEach(p=>p.classList.toggle('on',p.dataset.cv===b.dataset.cv));
});
