/* AestheticIQ — In-browser PowerPoint (.pptx) export
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
/* ============================================================
   DOWNLOAD — generate native PowerPoint (.pptx) files in-browser
   Each slide becomes editable PowerPoint shapes (no images).
   ============================================================ */
function triggerDownload(blob,fname){
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fname;
  document.body.appendChild(a);a.click();setTimeout(()=>{URL.revokeObjectURL(a.href);a.remove();},120);
}
function safeName(slide){return slide.name.replace(/[^A-Za-z0-9]+/g,'')+'_'+slide.therapy;}

// ---- store-only ZIP writer (a .pptx is a ZIP of XML) ----
function crc32(buf){
  let c, t=crc32.t||(crc32.t=(()=>{const a=[];for(let n=0;n<256;n++){c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;a[n]=c;}return a;})());
  let crc=0xFFFFFFFF;for(let i=0;i<buf.length;i++)crc=(crc>>>8)^t[(crc^buf[i])&0xFF];return (crc^0xFFFFFFFF)>>>0;
}
function makeZip(files, mime){
  const enc=new TextEncoder(); const chunks=[]; const central=[]; let offset=0;
  const u16=n=>new Uint8Array([n&255,(n>>8)&255]);
  const u32=n=>new Uint8Array([n&255,(n>>8)&255,(n>>16)&255,(n>>24)&255]);
  function push(arr){chunks.push(arr);offset+=arr.length;}
  files.forEach(f=>{
    const name=enc.encode(f.name), data=(typeof f.data==='string')?enc.encode(f.data):f.data, crc=crc32(data);
    const local=offset;
    push(u32(0x04034b50));push(u16(20));push(u16(0));push(u16(0));push(u16(0));push(u16(0));
    push(u32(crc));push(u32(data.length));push(u32(data.length));push(u16(name.length));push(u16(0));
    push(name);push(data);
    central.push({name,crc,len:data.length,local});
  });
  const cenStart=offset;
  central.forEach(c=>{push(u32(0x02014b50));push(u16(20));push(u16(20));push(u16(0));push(u16(0));push(u16(0));push(u16(0));push(u32(c.crc));push(u32(c.len));push(u32(c.len));push(u16(c.name.length));push(u16(0));push(u16(0));push(u16(0));push(u16(0));push(u32(0));push(u32(c.local));push(c.name);});
  const cenSize=offset-cenStart;
  push(u32(0x06054b50));push(u16(0));push(u16(0));push(u16(files.length));push(u16(files.length));push(u32(cenSize));push(u32(cenStart));push(u16(0));
  let total=0;chunks.forEach(c=>total+=c.length);
  const out=new Uint8Array(total);let p=0;chunks.forEach(c=>{out.set(c,p);p+=c.length;});
  return new Blob([out],{type:mime||'application/vnd.openxmlformats-officedocument.presentationml.presentation'});
}

// ---- PPTX shape helpers (design space 1280x720 → 16:9 EMU) ----
const PPTX_W=12192000, PPTX_H=6858000;
function _px(x){return Math.round(x/1280*PPTX_W);}
function _py(y){return Math.round(y/720*PPTX_H);}
function _xesc(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');}
function _shadeHex(hex,amt){const n=parseInt(hex,16);let r=(n>>16)+amt,g=((n>>8)&255)+amt,b=(n&255)+amt;r=Math.max(0,Math.min(255,r));g=Math.max(0,Math.min(255,g));b=Math.max(0,Math.min(255,b));return ((1<<24|r<<16|g<<8|b).toString(16).slice(1));}
let _sid=0;
function _sp(name,x,y,w,h,fill,line,text,o){
  o=o||{}; _sid++;
  const geom=o.geom||'rect';
  const ln=line?`<a:ln w="${o.lnw||12700}"><a:solidFill><a:srgbClr val="${line}"/></a:solidFill></a:ln>`:'<a:ln><a:noFill/></a:ln>';
  const fl=fill?`<a:solidFill><a:srgbClr val="${fill}"/></a:solidFill>`:'<a:noFill/>';
  let body;
  if(text!=null){
    const sz=(o.size||14)*100,col=o.color||'000000',b=o.bold?'1':'0',al=o.align||'l',anch=o.anchor||'ctr';
    body=`<p:txBody><a:bodyPr wrap="square" anchor="${anch}" lIns="45720" rIns="45720" tIns="18288" bIns="18288"/><a:lstStyle/>`+
      String(text).split('\n').map(t=>`<a:p><a:pPr algn="${al}"/><a:r><a:rPr lang="en-US" sz="${sz}" b="${b}"><a:solidFill><a:srgbClr val="${col}"/></a:solidFill><a:latin typeface="Segoe UI"/></a:rPr><a:t>${_xesc(t)}</a:t></a:r></a:p>`).join('')+
      `</p:txBody>`;
  } else body=`<p:txBody><a:bodyPr/><a:lstStyle/><a:p/></p:txBody>`;
  return `<p:sp><p:nvSpPr><p:cNvPr id="${_sid+1}" name="${name}"/><p:cNvSpPr/><p:nvPr/></p:nvSpPr>`+
    `<p:spPr><a:xfrm${o.rot?` rot="${o.rot*60000}"`:''}><a:off x="${_px(x)}" y="${_py(y)}"/><a:ext cx="${_px(w)}" cy="${_py(h)}"/></a:xfrm>`+
    `<a:prstGeom prst="${geom}"><a:avLst/></a:prstGeom>${fl}${ln}</p:spPr>${body}</p:sp>`;
}
function slideXML(b){
  const q=b.q, hue=(b.hue||'#1f2a44').replace('#','');
  const light=q>0.5;
  const bg=light?'ffffff':_shadeHex(hue,-120), panel=light?'f4f7fb':_shadeHex(hue,-90);
  const ink=light?'1f2a44':'f2f5fb', sub=light?'5a6472':'c7d2e2';
  const words=q>0.6?16:(q>0.4?26:38), objs=q>0.6?4:(q>0.4?7:10), nColors=q>0.6?3:(q>0.4?5:7);
  const pal=[hue, nColors>3?'d99a1a':hue, nColors>4?'2c8fb0':hue,'2e7d46','6a4fb0','c8452f'];
  const ind=b.ind||(b.therapy+' therapy');
  _sid=0; let s='';
  s+=_sp('bg',0,0,1280,720,bg,null,null,{});
  s+=_sp('top',0,0,1280,10,hue,null,null,{});
  s+=_sp('logo',56,30,46,46,hue,null,(b.name||'B')[0],{size:22,bold:true,color:'ffffff',align:'ctr',geom:'roundRect'});
  s+=_sp('brand',112,26,560,34,null,null,b.name,{size:22,bold:true,color:ink});
  s+=_sp('mol',112,56,560,24,null,null,b.mol||'',{size:12,color:sub});
  s+=_sp('th',1074,30,150,34,panel,null,(b.therapy||'').toUpperCase(),{size:11,bold:true,color:hue,align:'ctr',geom:'roundRect'});
  s+=_sp('hero',56,110,440,330,panel,null,null,{geom:'roundRect'});
  s+=_sp('cap1',150,224,75,52,_shadeHex(hue,30),null,null,{geom:'roundRect',rot:-18});
  s+=_sp('cap2',220,224,75,52,pal[1],null,null,{geom:'roundRect',rot:-18});
  for(let i=0;i<6;i++){const y=180+i*28,off=Math.round(Math.sin(i*0.9)*30);
    s+=_sp('m'+i,400+off-6,y-6,12,12,pal[2],null,null,{geom:'ellipse'});
    s+=_sp('n'+i,400-off-6,y-6,12,12,_shadeHex(pal[2],50),null,null,{geom:'ellipse'});}
  s+=_sp('molc',120,392,310,26,null,null,b.mol||'',{size:13,bold:true,color:ink,align:'ctr'});
  s+=_sp('effp',536,110,688,200,panel,null,null,{geom:'roundRect'});
  s+=_sp('efft',568,124,500,28,null,null,'Clinical efficacy vs comparator',{size:15,bold:true,color:ink});
  const nb=light?5:6, bv=[0.45,0.62,0.78,0.9,0.7,0.85];
  for(let i=0;i<nb;i++){const bh=Math.round(90*bv[i%6]);s+=_sp('bar'+i,580+i*20,260-bh,13,bh,i===nb-1?hue:_shadeHex(hue,70),null,null,{});}
  s+=_sp('eff',1030,160,170,44,null,null,(70+Math.round(q*25))+'%',{size:30,bold:true,color:hue});
  s+=_sp('effl',1030,200,180,20,null,null,'symptom reduction',{size:11,color:sub});
  s+=_sp('e24',1030,228,170,44,null,null,'24h',{size:30,bold:true,color:pal[1]});
  s+=_sp('e24l',1030,266,180,20,null,null,'once-daily control',{size:11,color:sub});
  s+=_sp('indh',536,330,300,28,null,null,'Indication',{size:16,bold:true,color:ink});
  const blurb=`${ind}. ${q>0.5?'Proven efficacy and tolerability across the pivotal clinical programme':'Trusted by physicians across India for consistent therapeutic outcomes and patient adherence in routine clinical practice with once-daily convenient dosing and a well-established safety profile'}`;
  s+=_sp('ind',536,362,660,96,null,null,blurb.split(' ').slice(0,words).join(' '),{size:12,color:sub,anchor:'t'});
  const chipN=Math.min(objs,light?4:6), chips=['Rapid onset','Once-daily','Well tolerated','Affordable','Trusted','Proven'], cw=(1280-112)/chipN;
  for(let i=0;i<chipN;i++){const cc=pal[i%nColors];s+=_sp('c'+i,56+i*cw,470,cw-16,78,light?_shadeHex(cc,150):_shadeHex(cc,-40),cc,chips[i%6],{size:12,bold:true,color:light?ink:'ffffff',align:'ctr',geom:'roundRect'});}
  s+=_sp('ftb',0,678,1280,42,panel,null,null,{});
  s+=_sp('ft',56,686,820,26,null,null,"Dr. Reddy's Laboratories · "+(b.therapy||'')+" portfolio · For HCP use",{size:11,color:sub});
  s+=_sp('ftr',900,686,324,26,null,null,b.name,{size:11,bold:true,color:hue,align:'r'});
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${s}</p:spTree></p:cSld><p:clrMapOvr><a:overrideClrMapping bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:clrMapOvr></p:sld>`;
}
// ---- static .pptx parts ----
const _REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships/';
function _presRels(n){let r=`<Relationship Id="rId1" Type="${_REL}slideMaster" Target="slideMasters/slideMaster1.xml"/>`;for(let i=0;i<n;i++)r+=`<Relationship Id="rId${i+2}" Type="${_REL}slide" Target="slides/slide${i+1}.xml"/>`;r+=`<Relationship Id="rId${n+2}" Type="${_REL}theme" Target="theme/theme1.xml"/>`;return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">${r}</Relationships>`;}
function _ct(n){let o='';for(let i=0;i<n;i++)o+=`<Override PartName="/ppt/slides/slide${i+1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`;return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/ppt/presentation.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.presentation.main+xml"/><Override PartName="/ppt/slideMasters/slideMaster1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideMaster+xml"/><Override PartName="/ppt/slideLayouts/slideLayout1.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slideLayout+xml"/><Override PartName="/ppt/theme/theme1.xml" ContentType="application/vnd.openxmlformats-officedocument.theme+xml"/>${o}</Types>`;}
function _pres(n){let ids='';for(let i=0;i<n;i++)ids+=`<p:sldId id="${256+i}" r:id="rId${i+2}"/>`;return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:presentation xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:sldMasterIdLst><p:sldMasterId id="2147483648" r:id="rId1"/></p:sldMasterIdLst><p:sldIdLst>${ids}</p:sldIdLst><p:sldSz cx="12192000" cy="6858000" type="screen16x9"/><p:notesSz cx="6858000" cy="9144000"/></p:presentation>`;}
const _ROOTRELS=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${_REL}officeDocument" Target="ppt/presentation.xml"/></Relationships>`;
const _SLIDERELS=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${_REL}slideLayout" Target="../slideLayouts/slideLayout1.xml"/></Relationships>`;
const _MASTER=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sldMaster xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:bg><p:bgRef idx="1001"><a:schemeClr val="bg1"/></p:bgRef></p:bg><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMap bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/><p:sldLayoutIdLst><p:sldLayoutId id="2147483649" r:id="rId1"/></p:sldLayoutIdLst></p:sldMaster>`;
const _MASTERRELS=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${_REL}slideLayout" Target="../slideLayouts/slideLayout1.xml"/><Relationship Id="rId2" Type="${_REL}theme" Target="../theme/theme1.xml"/></Relationships>`;
const _LAYOUT=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<p:sldLayout xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main" type="blank" preserve="1"><p:cSld name="Blank"><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr></p:spTree></p:cSld><p:clrMapOvr><a:overrideClrMapping bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:clrMapOvr></p:sldLayout>`;
const _LAYOUTRELS=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${_REL}slideMaster" Target="../slideMasters/slideMaster1.xml"/></Relationships>`;
const _THEME=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<a:theme xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" name="Office"><a:themeElements><a:clrScheme name="Office"><a:dk1><a:sysClr val="windowText" lastClr="000000"/></a:dk1><a:lt1><a:sysClr val="window" lastClr="FFFFFF"/></a:lt1><a:dk2><a:srgbClr val="44546A"/></a:dk2><a:lt2><a:srgbClr val="E7E6E6"/></a:lt2><a:accent1><a:srgbClr val="4472C4"/></a:accent1><a:accent2><a:srgbClr val="ED7D31"/></a:accent2><a:accent3><a:srgbClr val="A5A5A5"/></a:accent3><a:accent4><a:srgbClr val="FFC000"/></a:accent4><a:accent5><a:srgbClr val="5B9BD5"/></a:accent5><a:accent6><a:srgbClr val="70AD47"/></a:accent6><a:hlink><a:srgbClr val="0563C1"/></a:hlink><a:folHlink><a:srgbClr val="954F72"/></a:folHlink></a:clrScheme><a:fontScheme name="Office"><a:majorFont><a:latin typeface="Calibri Light"/><a:ea typeface=""/><a:cs typeface=""/></a:majorFont><a:minorFont><a:latin typeface="Calibri"/><a:ea typeface=""/><a:cs typeface=""/></a:minorFont></a:fontScheme><a:fmtScheme name="Office"><a:fillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:fillStyleLst><a:lnStyleLst><a:ln w="6350"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="12700"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln><a:ln w="19050"><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:ln></a:lnStyleLst><a:effectStyleLst><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle><a:effectStyle><a:effectLst/></a:effectStyle></a:effectStyleLst><a:bgFillStyleLst><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill><a:solidFill><a:schemeClr val="phClr"/></a:solidFill></a:bgFillStyleLst></a:fmtScheme></a:themeElements></a:theme>`;

function buildPptx(list){
  const n=list.length, files=[];
  files.push({name:'[Content_Types].xml',data:_ct(n)});
  files.push({name:'_rels/.rels',data:_ROOTRELS});
  files.push({name:'ppt/presentation.xml',data:_pres(n)});
  files.push({name:'ppt/_rels/presentation.xml.rels',data:_presRels(n)});
  files.push({name:'ppt/slideMasters/slideMaster1.xml',data:_MASTER});
  files.push({name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',data:_MASTERRELS});
  files.push({name:'ppt/slideLayouts/slideLayout1.xml',data:_LAYOUT});
  files.push({name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',data:_LAYOUTRELS});
  files.push({name:'ppt/theme/theme1.xml',data:_THEME});
  list.forEach((b,i)=>{files.push({name:`ppt/slides/slide${i+1}.xml`,data:slideXML(b)});files.push({name:`ppt/slides/_rels/slide${i+1}.xml.rels`,data:_SLIDERELS});});
  return makeZip(files);
}
// a queue slide -> brand object the pptx renderer expects
function toBrand(s){return {name:s.name, mol:s.mol||'', therapy:s.therapy, q:s.q, hue:s.hue||'#1f2a44', ind:s.ind||(s.therapy+' therapy')};}

function downloadSlide(id){
  const s=queue.find(x=>x.id===id);if(!s)return;
  if(s.imgURL){toast('Uploaded images download as-is — sample slides export as .pptx');
    fetch(s.imgURL).then(r=>r.blob()).then(b=>triggerDownload(b,safeName(s)+'.png'));return;}
  const blob=buildPptx([toBrand(s)]);
  triggerDownload(blob, safeName(s)+'.pptx');
  toast('Downloaded '+s.name+'.pptx');
}
function downloadAll(){
  if(!queue.length)return;
  const btn=document.getElementById('dlAllBtn'); if(btn){btn.disabled=true;btn.textContent='⏳ Building .pptx…';}
  const samples=queue.filter(s=>!s.imgURL);
  if(!samples.length){toast('No sample slides to export');if(btn){btn.disabled=false;btn.textContent='⬇ Download all as PowerPoint (.pptx)';}return;}
  const blob=buildPptx(samples.map(toBrand));
  triggerDownload(blob, 'AestheticIQ_Slides_'+samples.length+'brands.pptx');
  if(btn){btn.disabled=false;btn.textContent='⬇ Download all as PowerPoint (.pptx)';}
  toast('Downloaded 1 PowerPoint · '+samples.length+' slides');
}

/* ---- Executive pack: PPTX / DOCX / PDF with company branding ---- */
function execCoverXML(sum){
  _sid=0; let s='';
  const brand='1f2a44', accent='c45c26', teal='1d7a8c';
  s+=_sp('bg',0,0,1280,720,'f7f4ef',null,null,{});
  s+=_sp('bar',0,0,1280,12,brand,null,null,{});
  s+=_sp('logo',56,40,56,56,brand,null,'◈',{size:22,bold:true,color:'ffffff',align:'ctr',geom:'roundRect'});
  s+=_sp('co',128,46,700,28,null,null,"Dr. Reddy's Laboratories",{size:16,bold:true,color:brand});
  s+=_sp('prod',128,74,700,24,null,null,'AestheticIQ · Self-Healing Visual Aesthetic Framework',{size:12,color:'5a6472'});
  s+=_sp('ey',56,160,900,28,null,null,'EXECUTIVE AUDIT OUTPUT',{size:13,bold:true,color:accent});
  s+=_sp('h1',56,196,1100,70,null,null,'Slide improvement & dwell-time uplift',{size:32,bold:true,color:brand});
  s+=_sp('sub',56,270,1000,40,null,null,sum.n+' brand sample · 10-step aesthetic audit · predicted doctor dwell-time (Y)',{size:14,color:'5a6472'});
  const cards=[
    ['Sample', sum.n+' brands'],
    ['Dwell before', sum.before+'s'],
    ['Dwell after', sum.after+'s'],
    ['Uplift', (sum.abs>=0?'+':'')+sum.abs+'s · +'+sum.up+'%']
  ];
  cards.forEach((c,i)=>{
    const x=56+i*300;
    s+=_sp('k'+i,x,360,280,110,'ffffff',brand,null,{geom:'roundRect'});
    s+=_sp('kl'+i,x+16,378,248,24,null,null,c[0],{size:11,bold:true,color:'5a6472'});
    s+=_sp('kv'+i,x+16,410,248,40,null,null,c[1],{size:18,bold:true,color:i===3?teal:brand});
  });
  s+=_sp('ft',56,660,900,30,null,null,"Confidential · For HCP / internal commercial use · Dr. Reddy's Laboratories",{size:11,color:'5a6472'});
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${s}</p:spTree></p:cSld><p:clrMapOvr><a:overrideClrMapping bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:clrMapOvr></p:sld>`;
}
function execScoreXML(sum){
  _sid=0; let s='';
  const brand='1f2a44';
  s+=_sp('bg',0,0,1280,720,'ffffff',null,null,{});
  s+=_sp('bar',0,0,1280,10,brand,null,null,{});
  s+=_sp('logo',56,28,40,40,brand,null,'◈',{size:16,bold:true,color:'ffffff',align:'ctr',geom:'roundRect'});
  s+=_sp('t',110,34,800,30,null,null,'Brand scorecard · absolute & % dwell impact',{size:18,bold:true,color:brand});
  s+=_sp('hd',56,100,1168,36,'1f2a44',null,'Brand          Therapy            Before     After      Δ sec      Uplift',{size:12,bold:true,color:'ffffff'});
  sum.rows.forEach((r,i)=>{
    const y=150+i*48;
    const bg=i%2?'f4f7fb':'ffffff';
    s+=_sp('r'+i,56,y,1168,44,bg,null,null,{});
    s+=_sp('n'+i,70,y+8,220,28,null,null,r.name,{size:13,bold:true,color:brand});
    s+=_sp('th'+i,300,y+8,220,28,null,null,r.therapy||'—',{size:12,color:'5a6472'});
    s+=_sp('b'+i,540,y+8,120,28,null,null,r.beforeDwell+'s',{size:13,color:brand});
    s+=_sp('a'+i,680,y+8,120,28,null,null,r.afterDwell+'s',{size:13,bold:true,color:'1d7a8c'});
    s+=_sp('d'+i,820,y+8,140,28,null,null,(r.upliftAbs>=0?'+':'')+r.upliftAbs+'s',{size:13,bold:true,color:'2e7d46'});
    s+=_sp('u'+i,980,y+8,140,28,null,null,'+'+r.uplift+'%',{size:13,bold:true,color:'c45c26'});
  });
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<p:sld xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:p="http://schemas.openxmlformats.org/presentationml/2006/main"><p:cSld><p:spTree><p:nvGrpSpPr><p:cNvPr id="1" name=""/><p:cNvGrpSpPr/><p:nvPr/></p:nvGrpSpPr><p:grpSpPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="0" cy="0"/><a:chOff x="0" y="0"/><a:chExt cx="0" cy="0"/></a:xfrm></p:grpSpPr>${s}</p:spTree></p:cSld><p:clrMapOvr><a:overrideClrMapping bg1="lt1" tx1="dk1" bg2="lt2" tx2="dk2" accent1="accent1" accent2="accent2" accent3="accent3" accent4="accent4" accent5="accent5" accent6="accent6" hlink="hlink" folHlink="folHlink"/></p:clrMapOvr></p:sld>`;
}
function buildExecPptx(sum){
  const brandSlides=sum.rows.map(r=>{
    const attain=Math.min(0.98, Math.max(0.72, r.afterPass/10));
    return toBrand({name:r.name+' · After audit', mol:r.mol||'', therapy:r.therapy||'Brand', q:attain, hue:r.hue||'#1f2a44'});
  });
  const n=2+brandSlides.length;
  const files=[];
  files.push({name:'[Content_Types].xml',data:_ct(n)});
  files.push({name:'_rels/.rels',data:_ROOTRELS});
  files.push({name:'ppt/presentation.xml',data:_pres(n)});
  files.push({name:'ppt/_rels/presentation.xml.rels',data:_presRels(n)});
  files.push({name:'ppt/slideMasters/slideMaster1.xml',data:_MASTER});
  files.push({name:'ppt/slideMasters/_rels/slideMaster1.xml.rels',data:_MASTERRELS});
  files.push({name:'ppt/slideLayouts/slideLayout1.xml',data:_LAYOUT});
  files.push({name:'ppt/slideLayouts/_rels/slideLayout1.xml.rels',data:_LAYOUTRELS});
  files.push({name:'ppt/theme/theme1.xml',data:_THEME});
  files.push({name:'ppt/slides/slide1.xml',data:execCoverXML(sum)});
  files.push({name:'ppt/slides/_rels/slide1.xml.rels',data:_SLIDERELS});
  files.push({name:'ppt/slides/slide2.xml',data:execScoreXML(sum)});
  files.push({name:'ppt/slides/_rels/slide2.xml.rels',data:_SLIDERELS});
  brandSlides.forEach((b,i)=>{
    files.push({name:`ppt/slides/slide${i+3}.xml`,data:slideXML(b)});
    files.push({name:`ppt/slides/_rels/slide${i+3}.xml.rels`,data:_SLIDERELS});
  });
  return makeZip(files);
}

function buildExecDocx(sum){
  const esc=s=>String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;');
  const p=(text,opts={})=>{
    const sz=(opts.size||22)*2, bold=opts.bold?'<w:b/>':'', color=opts.color||'1F2A44';
    return `<w:p><w:pPr><w:spacing w:after="120"/></w:pPr><w:r><w:rPr>${bold}<w:sz w:val="${sz}"/><w:color w:val="${color}"/><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri"/></w:rPr><w:t xml:space="preserve">${esc(text)}</w:t></w:r></w:p>`;
  };
  const row=(cells,hdr)=>{
    const tds=cells.map(c=>`<w:tc><w:tcPr><w:tcW w:w="1400" w:type="dxa"/>${hdr?'<w:shd w:val="clear" w:fill="1F2A44"/>':''}</w:tcPr><w:p><w:r><w:rPr>${hdr?'<w:b/><w:color w:val="FFFFFF"/>':''}<w:sz w:val="18"/></w:rPr><w:t>${esc(c)}</w:t></w:r></w:p></w:tc>`).join('');
    return `<w:tr>${tds}</w:tr>`;
  };
  let body='';
  body+=p("Dr. Reddy's Laboratories · AestheticIQ",{size:14,bold:true,color:'1F2A44'});
  body+=p('Executive audit output — slide improvement & dwell-time uplift',{size:20,bold:true});
  body+=p(`Sample: ${sum.n} brands · Avg dwell ${sum.before}s → ${sum.after}s (${sum.abs>=0?'+':''}${sum.abs}s · +${sum.up}%) · Principles clear ${sum.pass}/10`,{size:11,color:'5A6472'});
  body+=p('Brand scorecard',{size:14,bold:true});
  let table=`<w:tbl><w:tblPr><w:tblW w:w="9000" w:type="dxa"/><w:tblBorders><w:top w:val="single" w:sz="4" w:color="CFD6E2"/><w:left w:val="single" w:sz="4" w:color="CFD6E2"/><w:bottom w:val="single" w:sz="4" w:color="CFD6E2"/><w:right w:val="single" w:sz="4" w:color="CFD6E2"/><w:insideH w:val="single" w:sz="4" w:color="CFD6E2"/><w:insideV w:val="single" w:sz="4" w:color="CFD6E2"/></w:tblBorders></w:tblPr>`;
  table+=row(['Brand','Therapy','Before','After','Δ sec','Uplift'],true);
  sum.rows.forEach(r=>{ table+=row([r.name,r.therapy||'—',r.beforeDwell+'s',r.afterDwell+'s',(r.upliftAbs>=0?'+':'')+r.upliftAbs+'s','+'+r.uplift+'%'],false); });
  table+='</w:tbl>';
  body+=table;
  body+=p(' ',{size:10});
  body+=p('Per-principle actions',{size:14,bold:true});
  (eng.results||[]).forEach((r,i)=>{
    const pr=P[i];
    body+=p(`${i+1}. ${pr.k} (${pr.pr}) — ${r.healed?'UPDATED → '+pr.good+pr.unit:'PASS'} · ${pr.eng}`,{size:11});
  });
  body+=p("Confidential · For HCP / internal commercial use · Dr. Reddy's Laboratories",{size:10,color:'5A6472'});
  const documentXml=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>${body}<w:sectPr><w:pgSz w:w="12240" w:h="15840"/><w:pgMar w:top="720" w:right="720" w:bottom="720" w:left="720"/></w:sectPr></w:body></w:document>`;
  const contentTypes=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>`;
  const rels=`<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>`;
  return makeZip([
    {name:'[Content_Types].xml',data:contentTypes},
    {name:'_rels/.rels',data:rels},
    {name:'word/document.xml',data:documentXml}
  ], 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
}

function buildExecPdf(sum){
  const lines=[
    "Dr. Reddy's Laboratories  |  AestheticIQ",
    'Executive audit output',
    '',
    `Sample: ${sum.n} brands`,
    `Avg dwell before: ${sum.before}s`,
    `Avg dwell after:  ${sum.after}s`,
    `Uplift: ${(sum.abs>=0?'+':'')+sum.abs}s  (+${sum.up}%)`,
    `Principles clear: ${sum.pass}/10`,
    '',
    'Brand scorecard',
    '----------------------------------------------'
  ];
  sum.rows.forEach(r=>{
    lines.push(`${r.name}  ${r.beforeDwell}s -> ${r.afterDwell}s  ${(r.upliftAbs>=0?'+':'')+r.upliftAbs}s  +${r.uplift}%`);
  });
  lines.push('');
  lines.push('Per-principle status');
  (eng.results||[]).forEach((r,i)=>{
    lines.push(`${i+1}. ${P[i].k}: ${r.healed?'UPDATED':'PASS'}`);
  });
  lines.push('');
  lines.push("Confidential - Dr. Reddy's Laboratories");

  // Minimal multi-line PDF (Helvetica)
  const esc=(t)=>t.replace(/\\/g,'\\\\').replace(/\(/g,'\\(').replace(/\)/g,'\\)');
  let y=800; const content=[];
  content.push('BT /F1 11 Tf 50 '+y+' Td');
  lines.forEach((ln,i)=>{
    if(i===0) content.push('/F1 14 Tf ('+esc(ln)+') Tj');
    else if(i===1) content.push('0 -22 Td /F1 16 Tf ('+esc(ln)+') Tj');
    else content.push('0 -16 Td /F1 11 Tf ('+esc(ln)+') Tj');
  });
  content.push('ET');
  const stream=content.join('\n');
  const objs=[];
  objs.push('1 0 obj<< /Type /Catalog /Pages 2 0 R >>endobj\n');
  objs.push('2 0 obj<< /Type /Pages /Kids [3 0 R] /Count 1 >>endobj\n');
  objs.push('3 0 obj<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>endobj\n');
  objs.push(`4 0 obj<< /Length ${stream.length} >>stream\n${stream}\nendstream\nendobj\n`);
  objs.push('5 0 obj<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>endobj\n');
  let pdf='%PDF-1.4\n';
  const offsets=[0];
  objs.forEach(o=>{ offsets.push(pdf.length); pdf+=o; });
  const xref=pdf.length;
  pdf+=`xref\n0 ${objs.length+1}\n`;
  pdf+='0000000000 65535 f \n';
  for(let i=1;i<=objs.length;i++){
    pdf+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
  }
  pdf+=`trailer<< /Size ${objs.length+1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
  return new Blob([pdf],{type:'application/pdf'});
}

function downloadExecPack(fmt){
  if(typeof execSummary!=='function'){ toast('Finish the audit first'); return; }
  const sum=execSummary();
  if(!sum){ toast('No executive result yet — open Journey or Regression report first'); return; }
  const log=document.getElementById('execDlLog');
  const stamp=new Date().toISOString().slice(0,10);
  const srcTag=sum.source==='regression'?'Regression':'Journey';
  const base=`AestheticIQ_${srcTag}_${sum.n}brands_${stamp}`;
  try{
    if(fmt==='pptx'){
      if(log) log.textContent='Building branded PowerPoint…';
      triggerDownload(buildExecPptx(sum), base+'.pptx');
      toast('Downloaded executive PowerPoint (.pptx)');
      if(log) log.textContent='Downloaded '+base+'.pptx · cover + scorecard + healed brand slides';
    }else if(fmt==='docx'){
      if(log) log.textContent='Building branded Word report…';
      triggerDownload(buildExecDocx(sum), base+'.docx');
      toast('Downloaded executive Word report (.docx)');
      if(log) log.textContent='Downloaded '+base+'.docx · KPIs + brand scorecard + principles';
    }else{
      if(log) log.textContent='Building branded PDF…';
      triggerDownload(buildExecPdf(sum), base+'.pdf');
      toast('Downloaded executive PDF (.pdf)');
      if(log) log.textContent='Downloaded '+base+'.pdf · executive summary for local archive';
    }
  }catch(err){
    console.error(err);
    toast('Export failed — see console');
    if(log) log.textContent='Export error: '+(err&&err.message?err.message:'unknown');
  }
}

/* init */
