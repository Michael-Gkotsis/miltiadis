// Contrast audit for the generated mockups (WCAG 2.2 AA): renders each screen and prints every
// text colour below 4.5:1 (3:1 for large text) against its first opaque ground. Map art and SVG are skipped.
// Usage: node contrast-check.js <dir with built *.html>. Exits 1 when anything fails.
const { chromium } = require('playwright'); const fs=require('fs');
const dir=process.argv[2];
(async()=>{
 const b=await chromium.launch(); const p=await b.newPage({viewport:{width:1440,height:900}});
 await p.route('**/*',r=>r.request().url().startsWith('file:')?r.continue():r.abort());
 const agg={};
 for(const f of fs.readdirSync(dir).filter(f=>f.endsWith('.html'))){
  await p.goto('file://'+dir+'/'+f); await p.waitForTimeout(100);
  const res=await p.evaluate(()=>{
   const rgb=s=>{const m=s.match(/[\d.]+/g);return m?m.map(Number):null};
   const lum=c=>{const a=c.slice(0,3).map(x=>{x/=255;return x<=0.03928?x/12.92:((x+0.055)/1.055)**2.4});return .2126*a[0]+.7152*a[1]+.0722*a[2]};
   const hex=c=>'#'+c.slice(0,3).map(x=>Math.round(x).toString(16).padStart(2,'0')).join('');
   const out=[];
   for(const el of document.querySelectorAll('body *')){
    if(el.closest('svg'))continue;
    if(![...el.childNodes].some(n=>n.nodeType===3&&n.textContent.trim()))continue;
    const cs=getComputedStyle(el); const r=el.getBoundingClientRect(); if(!r.width||cs.visibility==='hidden'||+cs.opacity<0.5)continue;
    const fg=rgb(cs.color); let bg=null,e=el,img=false;
    while(e&&e.nodeType===1){const s=getComputedStyle(e); if(s.backgroundImage!=='none'&&!s.backgroundImage.includes('gradient')){img=true;break}
      const c=rgb(s.backgroundColor); if(c&&(c[3]===undefined||c[3]>0.5)){bg=c;break} e=e.parentElement}
    if(img||!bg)continue;
    const l1=lum(fg),l2=lum(bg),cr=(Math.max(l1,l2)+.05)/(Math.min(l1,l2)+.05);
    const fs=parseFloat(cs.fontSize),big=fs>=24||(fs>=18.66&&+cs.fontWeight>=700);
    if(cr<(big?3:4.5))out.push([hex(fg),hex(bg),cr.toFixed(2),el.textContent.trim().slice(0,30)]);
   } return out;});
  for(const [fg,bg,cr,t] of res){const k=fg+' on '+bg+' '+cr; (agg[k]=agg[k]||{n:0,ex:[]}).n++; if(agg[k].ex.length<3)agg[k].ex.push(f.split('.')[0]+':'+t)}
 }
const bad=Object.keys(agg).length;
 for(const [k,v] of Object.entries(agg).sort((a,b)=>b[1].n-a[1].n))console.log(v.n,k,JSON.stringify(v.ex));
 console.log(bad?bad+" failing pairs":"contrast: no failing text"); await b.close(); process.exit(bad?1:0);})();
