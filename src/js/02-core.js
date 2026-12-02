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

/* ============================================================
   NAV + THEME
   ============================================================ */
const views=[...document.querySelectorAll('.view')], tabs=[...document.querySelectorAll('.tab')];
function go(id){views.forEach(v=>v.classList.toggle('on',v.id===id));tabs.forEach(t=>t.classList.toggle('on',t.dataset.v===id));window.scrollTo({top:0,behavior:'smooth'});}
tabs.forEach(t=>t.onclick=()=>go(t.dataset.v));
document.querySelectorAll('.swatch').forEach(s=>s.onclick=()=>{
  document.body.dataset.theme=s.dataset.theme;
  document.querySelectorAll('.swatch').forEach(x=>x.classList.remove('sel'));s.classList.add('sel');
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
// dependent variable: dwell-time seconds from attainment of principles (weighted by priority)
function attain(p,v){
  if(p.invert){ // lower better
    const span=(p.poor - p.good)||1;
    return clamp((p.poor - v)/span,0,1);
  }
  const span=(p.good - p.poor)||1;
  return clamp((v - p.poor)/span,0,1);
}
const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
function dwellOf(vals){
  let s=0,w=0;
  vals.forEach((o,i)=>{const wt=(10-i); s+=attain(o.p,o.v)*wt; w+=wt;});
  return +(7 + 23*(s/w)).toFixed(1); // 7s baseline .. 30s
}

/* ============================================================
   MINI SLIDE RENDER (SVG-ish via divs) — varies by quality
   ============================================================ */
