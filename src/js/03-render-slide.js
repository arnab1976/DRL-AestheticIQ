/* AestheticIQ — Live slide renderer (SVG detailing slide)
 * Part of the AestheticIQ front-end. Loaded in order by index.html / the build.
 * See docs/ARCHITECTURE.md for how the modules fit together.
 */
function shade(hex,amt){const n=parseInt(hex.slice(1),16);let r=(n>>16)+amt,g=((n>>8)&255)+amt,b=(n&255)+amt;r=Math.max(0,Math.min(255,r));g=Math.max(0,Math.min(255,g));b=Math.max(0,Math.min(255,b));return '#'+(1<<24|r<<16|g<<8|b).toString(16).slice(1);}

// Rich detailing-slide renderer (SVG) — mirrors the downloadable PNG slides.
function slideHTML(slide,{mini=false}={}){
  const q=slide.q, hue=slide.hue||'#1f2a44';
  const light = slide.vals[7].v>=70;
  const bg = light? '#ffffff' : shade(hue,-120);
  const panel = light? '#f4f7fb' : shade(hue,-90);
  const ink = light? '#1f2a44' : '#f2f5fb';
  const sub = light? '#5a6472' : '#c7d2e2';
  const words = slide.vals[0].v;
  const objs = Math.round(slide.vals[2].v);
  const nColors = Math.round(slide.vals[6].v);
  const mol = slide.mol||'Active molecule';
  const chipN = Math.min(Math.max(objs,2), light?4:6);
  const chips=['Rapid onset','Once-daily','Well tolerated','Affordable','Trusted','Proven'];
  const palette=[hue, nColors>3?'#d99a1a':hue, nColors>4?'#2c8fb0':hue, '#2e7d46','#6a4fb0','#c8452f'];
  // efficacy bars
  const nb=light?5:6, bvals=[0.45,0.62,0.78,0.9,0.7,0.85];
  let bars='';for(let i=0;i<nb;i++){const bh=58*bvals[i%6];bars+=`<rect x="${i*17}" y="${58-bh}" width="11" height="${bh}" rx="2" fill="${i===nb-1?hue:shade(hue,70)}"/>`;}
  // indication text (density by words)
  const base=slide.therapy+' therapy. '+(q>0.5?'Proven efficacy across the clinical programme':'Trusted by physicians across India for consistent outcomes and adherence in routine practice with convenient dosing and a well-established safety profile');
  const wc=Math.min(words, base.split(' ').length);
  const nlines=Math.min(5, Math.ceil(wc/6));
  let txt='';for(let i=0;i<nlines;i++){txt+=`<rect x="536" y="${372+i*22}" width="${Math.max(120,560-i*40)}" height="9" rx="2" fill="${light?'#c7d2e2':'#44567a'}"/>`;}
  // callouts
  let callouts='';const cw=(1280-112)/chipN;
  for(let i=0;i<chipN;i++){const cc=palette[i%nColors];const cx=56+i*cw;
    callouts+=`<rect x="${cx}" y="470" width="${cw-16}" height="78" rx="12" fill="${light?shade(cc,150):shade(cc,-40)}" stroke="${cc}" stroke-width="1.5"/><text x="${cx+20}" y="516" font-size="15" font-weight="700" fill="${light?ink:'#fff'}">${chips[i%6]}</text>`;}
  const eff=70+Math.round(q*25);

  const svg=`<svg viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid meet" width="100%" height="100%" font-family="Segoe UI,Arial,sans-serif">
    <rect width="1280" height="720" fill="${bg}"/>
    <rect width="1280" height="10" fill="${hue}"/>
    <rect x="56" y="30" width="46" height="46" rx="12" fill="${hue}"/>
    <text x="79" y="62" text-anchor="middle" font-size="26" font-weight="800" fill="#fff">${(slide.name||'B')[0]}</text>
    <text x="118" y="50" font-size="30" font-weight="800" fill="${ink}">${slide.name}</text>
    <text x="118" y="74" font-size="16" fill="${sub}">${mol}</text>
    <rect x="${1280-206}" y="30" width="150" height="34" rx="17" fill="${panel}"/>
    <text x="${1280-131}" y="53" text-anchor="middle" font-size="14" font-weight="700" fill="${hue}">${(slide.therapy||'').toUpperCase()}</text>
    <rect x="56" y="110" width="440" height="330" rx="20" fill="${panel}"/>
    <g transform="translate(220 250) rotate(-18)"><rect x="-75" y="-31" width="75" height="62" rx="31" fill="${shade(hue,30)}"/><rect x="0" y="-31" width="75" height="62" rx="31" fill="${palette[1]}"/><ellipse cx="-38" cy="-13" rx="20" ry="9" fill="#fff" opacity="0.4"/></g>
    <g transform="translate(400 250)" opacity="0.9">${[0,1,2,3,4,5].map(i=>{const y=-70+i*28,off=Math.sin(i*0.9)*34;return `<circle cx="${off}" cy="${y}" r="9" fill="${palette[2]}"/><circle cx="${-off}" cy="${y}" r="9" fill="${shade(palette[2],50)}"/><line x1="${off}" y1="${y}" x2="${-off}" y2="${y}" stroke="${palette[2]}" stroke-width="3" opacity="0.5"/>`;}).join('')}</g>
    <text x="276" y="400" text-anchor="middle" font-size="18" font-weight="700" fill="${ink}">${mol}</text>
    <rect x="536" y="110" width="688" height="200" rx="20" fill="${panel}"/>
    <text x="568" y="150" font-size="20" font-weight="800" fill="${ink}">Clinical efficacy vs comparator</text>
    <g transform="translate(580 180)">${bars}<line x1="-4" y1="0" x2="-4" y2="58" stroke="#cfd6e2" stroke-width="2"/><line x1="-4" y1="58" x2="110" y2="58" stroke="#cfd6e2" stroke-width="2"/></g>
    <text x="1030" y="190" font-size="38" font-weight="800" fill="${hue}">${eff}%</text>
    <text x="1030" y="214" font-size="14" fill="${sub}">symptom reduction</text>
    <text x="1030" y="252" font-size="38" font-weight="800" fill="${palette[1]}">24h</text>
    <text x="1030" y="276" font-size="14" fill="${sub}">once-daily control</text>
    <text x="536" y="358" font-size="22" font-weight="800" fill="${ink}">Indication</text>
    ${txt}
    ${callouts}
    <rect x="0" y="678" width="1280" height="42" fill="${panel}"/>
    <text x="56" y="704" font-size="14" fill="${sub}">Dr. Reddy's Laboratories · ${slide.therapy} portfolio · For HCP use</text>
    <text x="${1280-56}" y="704" text-anchor="end" font-size="14" font-weight="700" fill="${hue}">${slide.name}</text>
  </svg>`;
  return `<div class="mini" style="position:absolute;inset:0">${svg}</div>`;
}
