/* AestheticIQ — Live slide renderer (SVG detailing slide)
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
function shade(hex,amt){const n=parseInt(hex.slice(1),16);let r=(n>>16)+amt,g=((n>>8)&255)+amt,b=(n&255)+amt;r=Math.max(0,Math.min(255,r));g=Math.max(0,Math.min(255,g));b=Math.max(0,Math.min(255,b));return '#'+(1<<24|r<<16|g<<8|b).toString(16).slice(1);}

// Highlight overlays — after: teal “fixed” boxes; before: ✕ cut / ▲ boost problem marks.
function changeMarkOverlays(pi, g, {side='after', cut=false}={}){
  const after = side==='after';
  const stroke = after ? '#0f766e' : (cut ? '#c44536' : '#c47a1a');
  const fill = after ? 'rgba(15,118,110,.18)' : (cut ? 'rgba(196,69,54,.16)' : 'rgba(196,122,26,.16)');
  const labelFill = stroke;
  const glyph = after ? '' : (cut ? '✕' : '▲');
  const prefix = after ? '' : (cut ? '✕ Cut · ' : '▲ Raise · ');

  const symbol=(cx,cy)=>{
    if(after) return '';
    const r=18;
    return `<g class="chg-glyph">
      <circle cx="${cx}" cy="${cy}" r="${r}" fill="${stroke}" stroke="#fff" stroke-width="2"/>
      <text x="${cx}" y="${cy+6}" text-anchor="middle" font-size="18" font-weight="900" fill="#fff">${glyph}</text>
    </g>`;
  };
  const box=(x,y,w,h,label)=>{
    const lx=Math.max(8, Math.min(x, 1280-220));
    const ly=Math.max(18, y-8);
    const full=prefix+label;
    const tw=Math.min(240, 12+full.length*7);
    const sx=x+w-22, sy=y+22;
    return `<g class="chg-mark ${after?'after':(cut?'cut':'boost')}">
      <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="10" fill="${fill}" stroke="${stroke}" stroke-width="3" stroke-dasharray="${after?'7 5':'5 4'}"/>
      <rect x="${lx}" y="${ly-18}" width="${tw}" height="22" rx="6" fill="${labelFill}"/>
      <text x="${lx+8}" y="${ly-2}" font-size="13" font-weight="800" fill="#fff">${full}</text>
      ${symbol(sx,sy)}
    </g>`;
  };

  // Shared region map; labels differ slightly for problem vs fix framing
  const regions={
    0:[ // Word limit (cut)
      {x:g.rightX+8, y:318, w:Math.max(180,g.rightW-16), h:28+g.nlines*22, a:'Indication · word count', bCut:'Too many words', bBoost:'Word count'}
    ],
    1:[ // Image:text (boost)
      {x:56+g.pad, y:110+g.pad/2, w:g.leftW-g.pad, h:330-g.pad, a:'Image panel width', bCut:'Image too large', bBoost:'Image area too small'},
      {x:g.rightX+g.rightW-150, y:160, w:140, h:70, a:'Efficacy readout', bCut:'Efficacy block', bBoost:'Weak visual weight'}
    ],
    2:[ // Object count (cut)
      {x:56+g.pad+g.leftW-150, y:160, w:140, h:200, a:'Visual objects', bCut:'Excess objects', bBoost:'Objects'},
      {x:48, y:460, w:1184, h:100, a:'Callout chips', bCut:'Too many chips', bBoost:'Callouts'}
    ],
    3:[ // Free space (boost)
      {x:56+g.pad, y:110+g.pad/2, w:g.leftW-g.pad, h:330-g.pad, a:'Free space / density', bCut:'Too sparse', bBoost:'Crowded · needs free space'},
      {x:g.rightX+24, y:168, w:Math.min(180, g.rightW-40), h:80, a:'Chart density', bCut:'Chart sparse', bBoost:'Chart too dense'}
    ],
    4:[ // Contrast (boost)
      {x:110, y:28, w:420, h:58, a:'Title contrast', bCut:'Contrast high', bBoost:'Low title contrast'},
      {x:g.rightX+8, y:318, w:Math.max(180,g.rightW-16), h:28+g.nlines*22, a:'Body text contrast', bCut:'Contrast high', bBoost:'Low body contrast'}
    ],
    5:[ // Layout (boost)
      {x:40+Math.max(0,g.shift), y:20, w:1200, h:640, a:'Layout alignment', bCut:'Over-centred', bBoost:'Off-centre layout'}
    ],
    6:[ // Colour (cut)
      {x:48, y:460, w:1184, h:100, a:'Colour chips', bCut:'Too many colours', bBoost:'Colours'},
      {x:56+g.pad+40, y:190, w:Math.max(160,g.leftW-120), h:120, a:'Accent colours', bCut:'Busy palette', bBoost:'Accents'}
    ],
    7:[ // Background light (boost)
      {x:8, y:8, w:1264, h:700, a:'Background luminance', bCut:'Too bright', bBoost:'Background too dark'}
    ],
    8:[ // Font size (boost)
      {x:110, y:28, w:360, h:50, a:'Title size', bCut:'Title oversized', bBoost:'Title too small'},
      {x:g.rightX+g.rightW-150, y:230, w:140, h:55, a:'Body pt size', bCut:'Body oversized', bBoost:'Body text too small'},
      {x:g.rightX+8, y:318, w:Math.max(180,g.rightW-16), h:28+g.nlines*22, a:'Indication text size', bCut:'Text oversized', bBoost:'Indication too small'}
    ],
    9:[ // Resolution (boost)
      {x:110, y:62, w:360, h:28, a:'Resolution (ppi)', bCut:'Over-resolved', bBoost:'Soft / low ppi'},
      {x:56, y:620, w:360, h:42, a:'Output badge', bCut:'Badge', bBoost:'Quality badge'}
    ]
  };

  return (regions[pi]||[]).map(r=>{
    const label = after ? r.a : (cut ? r.bCut : r.bBoost);
    return box(r.x, r.y, r.w, r.h, label);
  }).join('');
}

// Rich detailing-slide renderer (SVG) — visuals follow the 10 measured principle values.
function slideHTML(slide,{mini=false, markPrinciple=null, markPrinciples=null, markSide='after', markCut=false, markCuts=null}={}){
  const hue=slide.hue||'#1f2a44';
  const v = i => (slide.vals && slide.vals[i] && typeof slide.vals[i].v==='number') ? slide.vals[i].v : null;
  const words = v(0) ?? 24;
  const imgPct = v(1) ?? 55;
  const objs = Math.max(1, Math.round(v(2) ?? 6));
  const free = v(3) ?? 30;
  const contrast = v(4) ?? 4.5;
  const centre = v(5) ?? 70;
  const nColors = Math.max(1, Math.min(6, Math.round(v(6) ?? 3)));
  const bgLight = v(7) ?? 70;
  const fontPt = v(8) ?? 16;
  const ppi = v(9) ?? 300;

  const light = bgLight>=70;
  const bg = light? '#ffffff' : shade(hue,-120);
  const panel = light? '#f4f7fb' : shade(hue,-90);
  // P5 text contrast: low contrast uses muted ink on busy backgrounds
  const ink = light
    ? (contrast>=4.5?'#1f2a44': shade('#1f2a44', 70))
    : (contrast>=4.5?'#f2f5fb': shade('#f2f5fb', -40));
  const sub = light? (contrast>=4.5?'#5a6472':'#9aa3b0') : (contrast>=4.5?'#c7d2e2':'#8a97ab');
  const mol = slide.mol||'Active molecule';

  // P3 object count + P7 colour count drive chips / icons
  const chipN = Math.min(Math.max(objs, 2), light?4:6);
  const chips=['Rapid onset','Once-daily','Well tolerated','Affordable','Trusted','Proven'];
  const paletteBase=[hue,'#d99a1a','#2c8fb0','#2e7d46','#6a4fb0','#c8452f'];
  const palette=paletteBase.slice(0,nColors);
  while(palette.length<chipN) palette.push(hue);

  // P2 image:text ratio → left visual panel width share
  const leftW = Math.round(360 + (imgPct/100)*160); // ~360–520
  const rightX = 56 + leftW + 24;
  const rightW = 1280 - rightX - 56;

  // P4 free space → padding / density
  const pad = Math.round(8 + Math.max(0, free-20)*0.7);
  const contentScale = free>=35?0.92:1;

  // P6 layout centring → shift content toward edge when low
  const shift = Math.round((70-centre)*1.2);

  // P9 font size
  const titleSize = Math.round(22 + (fontPt-11)*1.4);
  const bodySize = Math.max(12, Math.round(fontPt*0.9));

  // P1 word limit → real indication lines + visible word badge
  const nlines = Math.max(1, Math.min(6, Math.round(words/6)));
  const wordBits = ((slide.therapy||'Therapy')+' · concise claim · clinical benefit · dosing · safety · adherence · programme · India · HCP · efficacy · comparator · onset · daily · tolerated · trusted · proven · affordable · molecule · brand · portfolio · detailing · outcome · response · symptom · reduction · control · visit · dwell').split(' · ');
  let txt='';
  for(let i=0;i<nlines;i++){
    const line = wordBits.slice(i*3, i*3+3).join(' · ');
    txt+=`<text x="${rightX+20}" y="${350+i*22}" font-size="${bodySize}" fill="${sub}">${line}</text>`;
  }

  // visual objects (P3)
  const iconCount = Math.min(objs, 8);
  let icons='';
  for(let i=0;i<iconCount;i++){
    const y=-70+i*24, off=Math.sin(i*0.9)*28*(objs>6?1.15:0.85);
    icons+=`<circle cx="${off}" cy="${y}" r="8" fill="${palette[i%palette.length]}"/><circle cx="${-off}" cy="${y}" r="8" fill="${shade(palette[i%palette.length],50)}"/><line x1="${off}" y1="${y}" x2="${-off}" y2="${y}" stroke="${palette[i%palette.length]}" stroke-width="3" opacity="0.5"/>`;
  }

  // callouts
  let callouts='';
  const cw=(1280-112)/chipN;
  for(let i=0;i<chipN;i++){
    const cc=palette[i%palette.length];
    const cx=56+i*cw;
    callouts+=`<rect x="${cx}" y="470" width="${cw-16}" height="78" rx="12" fill="${light?shade(cc,150):shade(cc,-40)}" stroke="${cc}" stroke-width="1.5"/><text x="${cx+18}" y="516" font-size="${Math.max(12,bodySize-1)}" font-weight="700" fill="${light?ink:'#fff'}">${chips[i%6]}</text>`;
  }

  // efficacy tied partly to quality of principles
  const attainHint = (
    (words<=20?1:0)+(imgPct>=70?1:0)+(objs<=6?1:0)+(free>=30?1:0)+
    (contrast>=4.5?1:0)+(centre>=70?1:0)+(nColors<=3?1:0)+(bgLight>=70?1:0)+
    (fontPt>=16?1:0)+(ppi>=300?1:0)
  )/10;
  const eff=Math.round(62 + attainHint*30);

  // bars count rises with clutter (inverse of free space / object count)
  const nb = Math.min(8, Math.max(3, Math.round(3 + (100-free)/20 + Math.max(0,objs-4)/2)));
  const bvals=[0.45,0.62,0.78,0.9,0.7,0.85,0.55,0.68];
  let bars='';for(let i=0;i<nb;i++){const bh=58*bvals[i%8];bars+=`<rect x="${i*15}" y="${58-bh}" width="10" height="${bh}" rx="2" fill="${i===nb-1?hue:shade(hue,70)}"/>`;}

  const highlight = slide.highlight || '';
  const badge = highlight
    ? `<rect x="56" y="620" width="360" height="42" rx="10" fill="${hue}"/><text x="76" y="647" font-size="16" font-weight="800" fill="#fff">${highlight}</text>`
    : '';

  // P10 resolution cue
  const resLabel = `${Math.round(ppi)} ppi`;
  const blurNote = ppi<300 ? 'soft' : 'crisp';

  const gOpen = `<g transform="translate(${shift} 0) scale(${contentScale})">`;
  const gClose = `</g>`;
  const markList = Array.isArray(markPrinciples) ? markPrinciples.filter(i=>typeof i==='number')
    : (typeof markPrinciple==='number' ? [markPrinciple] : []);
  const marks = markList.map(pi=>{
    const cut = markCuts && typeof markCuts[pi]==='boolean' ? markCuts[pi] : !!markCut;
    return changeMarkOverlays(pi, {leftW, rightX, rightW, pad, nlines, shift}, {side:markSide||'after', cut});
  }).join('');
  const markClass = markList.length ? ` slide-marked mark-${markSide||'after'}${markCut?' mark-cut':' mark-boost'}` : '';

  const svg=`<svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" font-family="Segoe UI,Arial,sans-serif" class="${markClass.trim()}">
    <rect width="1280" height="720" fill="${bg}"/>
    <rect width="1280" height="10" fill="${hue}"/>
    ${gOpen}
    <rect x="56" y="30" width="46" height="46" rx="12" fill="${hue}"/>
    <text x="79" y="62" text-anchor="middle" font-size="26" font-weight="800" fill="#fff">${(slide.name||'B')[0]}</text>
    <text x="118" y="52" font-size="${titleSize}" font-weight="800" fill="${ink}">${slide.name}</text>
    <text x="118" y="78" font-size="15" fill="${sub}">${mol} · ${resLabel} (${blurNote})</text>
    <rect x="${1280-206}" y="30" width="150" height="34" rx="17" fill="${panel}"/>
    <text x="${1280-131}" y="53" text-anchor="middle" font-size="14" font-weight="700" fill="${hue}">${(slide.therapy||'').toUpperCase()}</text>

    <rect x="${56+pad}" y="${110+pad/2}" width="${leftW-pad}" height="${330-pad}" rx="20" fill="${panel}"/>
    <g transform="translate(${56+pad+leftW/2-40} 250) rotate(-18)"><rect x="-75" y="-31" width="75" height="62" rx="31" fill="${shade(hue,30)}"/><rect x="0" y="-31" width="75" height="62" rx="31" fill="${palette[1%palette.length]}"/><ellipse cx="-38" cy="-13" rx="20" ry="9" fill="#fff" opacity="0.4"/></g>
    <g transform="translate(${56+pad+leftW-90} 250)" opacity="0.9">${icons}</g>
    <text x="${56+pad+(leftW-pad)/2}" y="400" text-anchor="middle" font-size="16" font-weight="700" fill="${ink}">${mol}</text>
    <text x="${56+pad+(leftW-pad)/2}" y="422" text-anchor="middle" font-size="12" fill="${sub}">${Math.round(imgPct)}% image · ${objs} objects · ${Math.round(free)}% free</text>

    <rect x="${rightX}" y="110" width="${rightW}" height="200" rx="20" fill="${panel}"/>
    <text x="${rightX+20}" y="150" font-size="18" font-weight="800" fill="${ink}">Clinical efficacy vs comparator</text>
    <g transform="translate(${rightX+40} 180)">${bars}<line x1="-4" y1="0" x2="-4" y2="58" stroke="#cfd6e2" stroke-width="2"/><line x1="-4" y1="58" x2="${nb*15+20}" y2="58" stroke="#cfd6e2" stroke-width="2"/></g>
    <text x="${rightX+rightW-120}" y="190" font-size="34" font-weight="800" fill="${hue}">${eff}%</text>
    <text x="${rightX+rightW-120}" y="214" font-size="13" fill="${sub}">symptom reduction</text>
    <text x="${rightX+rightW-120}" y="252" font-size="28" font-weight="800" fill="${palette[1%palette.length]}">${fontPt}pt</text>
    <text x="${rightX+rightW-120}" y="274" font-size="13" fill="${sub}">body text size</text>

    <text x="${rightX+20}" y="336" font-size="18" font-weight="800" fill="${ink}">Indication · ${Math.round(words)} words</text>
    ${txt}
    ${callouts}
    ${badge}
    ${marks}
    ${gClose}
    <rect x="0" y="678" width="1280" height="42" fill="${panel}"/>
    <text x="56" y="704" font-size="14" fill="${sub}">Dr. Reddy's Laboratories · ${slide.therapy||''} portfolio · For HCP use</text>
    <text x="${1280-56}" y="704" text-anchor="end" font-size="14" font-weight="700" fill="${hue}">${slide.name}</text>
  </svg>`;
  return `<div class="mini" style="position:absolute;inset:0">${svg}</div>`;
}
