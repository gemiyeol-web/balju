// Render only viewport rows. The caller owns the full filtered model and all edits.
(() => {
 const sessions = new WeakMap();
 function clear(body) {
  sessions.get(body)?.stop();
  sessions.delete(body);
 }
 function render(body, rows, draw, estimate=56, after=null) {
  const previous=sessions.get(body);
  clear(body);
  const count = rows.length;
  const staging = document.createElement('tbody');
  function make(i) {
   const result = draw(rows[i],i);
   if (typeof result !== 'string') return [result];
   staging.innerHTML = result;
   return Array.from(staging.rows);
  }
  if (count <= 100) {
   const batch=rows.map(draw);
   if (typeof batch[0]==='string') body.innerHTML=batch.join('');
   else body.replaceChildren(...batch);
   after?.();
   return;
  }
  const sizes = previous?.sizes.length===count ? previous.sizes : new Float64Array(count).fill(estimate);
  const offsets = new Float64Array(count+1);
  const mounted = new Map();
  const spacers = [];
  const table = body.closest('table');
  const controller = new AbortController();
  const opts = {passive:true,signal:controller.signal};
  const parents = [];
  for(let p=table.parentElement;p && p!==document.body;p=p.parentElement) {
   if (/auto|scroll/.test(getComputedStyle(p).overflowY)) parents.push(p);
  }
  let dirty=0, frame=0, printing=false, forced=-1;
  let lo=-1,hi=-1;
  function indexAt(px) {
   let left=0,right=count;
   while (left<right) {
    const mid=(left+right)>>>1;
    if (offsets[mid+1]<=px) left=mid+1;
    else right=mid;
   }
   return Math.min(left,count-1);
  }
  function gap(slot,height) {
   if (!spacers[slot]) {
    const tr=document.createElement('tr');
    tr.setAttribute('aria-hidden','true');
    tr.style.cssText='pointer-events:none;overflow-anchor:none;background:transparent!important;transition:none!important';
    const cell=tr.insertCell();
    cell.style.cssText='display:table-cell!important;position:static!important;height:0!important;padding:0!important;border:0!important;min-height:0!important;line-height:0!important;background:transparent!important';
    spacers[slot]=tr;
   }
   const tr=spacers[slot];
   const h=height+'px';
   if (tr.style.height!==h) tr.style.setProperty('height',h,'important');
   return tr;
  }
  function schedule(){
   if (!frame && !document.hidden && !document.documentElement.hasAttribute('data-desk-paused')) frame=requestAnimationFrame(update);
  }
  const observer=new ResizeObserver(schedule);
  function update(){
   frame=0;
   if (!body.isConnected) return clear(body);
   if (!printing && forced<0 && lo!==-1 && (document.hidden || document.documentElement.hasAttribute("data-desk-paused")))return;
   const box=body.getBoundingClientRect();
   if (!printing && !box.width && mounted.size) return;
   let top=0,bottom=innerHeight;
   for (const p of parents) {
    const rect=p.getBoundingClientRect();
    top=Math.max(top,rect.top);
    bottom=Math.min(bottom,rect.bottom);
   }
   // Expanded groups and wrapped product names can have different heights.
   for (const [i,nodes] of mounted) {
    let h=0;
    for (const n of nodes) h+=n.getBoundingClientRect().height;
    if(h>0 && Math.abs(h-sizes[i])>.25) { sizes[i]=h;dirty=Math.min(dirty,i); }
   }
   const changed=dirty<count;
   for(;dirty<count;dirty++) offsets[dirty+1]=offsets[dirty]+sizes[dirty];
   const first=indexAt(top-box.top),last=indexAt(Math.max(top,bottom)-box.top);
   const start=printing?0:Math.max(0,Math.min(first-8,count-30));
   const end=printing?count:Math.min(count,last+9);
   if(!changed && lo===start && hi===end && forced<0 && mounted.size===end-start)return;
   if(lo===-1)body.replaceChildren();
   lo=start;hi=end;
   const wanted=new Set();
   for(let i=start;i<end;i++)wanted.add(i);
   if (forced>=0)wanted.add(forced);
   for(const [i,nodes] of mounted) {
    if(wanted.has(i))continue;
    if(nodes.some(n=>n.contains(document.activeElement)||n.matches('.editing-row'))){wanted.add(i);continue;}
    for(const node of nodes){observer.unobserve(node);node.remove();}
    mounted.delete(i);
   }
   for(const spacer of spacers) spacer.remove();
   let cursor=body.firstElementChild,prior=0,gaps=0,added=false;
   for (const i of [...wanted].sort((a,b)=>a-b)) {
    if(i>prior)body.insertBefore(gap(gaps++,offsets[i]-offsets[prior]),cursor);
    if (!mounted.has(i)) {
     const nodes=make(i);
     mounted.set(i,nodes);
     for (const n of nodes) {body.insertBefore(n,cursor);observer.observe(n);}
     added=true;
    } else cursor=mounted.get(i).at(-1).nextElementSibling;
    prior=i+1;
   }
   if(prior<count)body.append(gap(gaps++,offsets[count]-offsets[prior]));
   if (added) after?.();
  }
  const session={
   sizes,
   stop(){controller.abort();observer.disconnect();cancelAnimationFrame(frame);},
   at(i){
    if(i<0||i>=count)return;
    if(!mounted.has(i)){cancelAnimationFrame(frame);forced=i;update();forced=-1;}
    return mounted.get(i)?.[0];
   }
  };
  sessions.set(body,session);
  for (const p of [window,...parents]) p.addEventListener('scroll',schedule,opts);
  for (const p of parents) observer.observe(p);
  observer.observe(table);
  window.addEventListener('resize',schedule,opts);
  document.addEventListener('visibilitychange',()=>{cancelAnimationFrame(frame);frame=0;schedule()},opts);
  window.addEventListener('desk-resume',schedule,opts);
  window.addEventListener('beforeprint',()=>{printing=true;update()},opts);
  window.addEventListener('afterprint',()=>{printing=false;schedule()},opts);
  update();
 }
 window.deskRows={render,clear,at:(body,i)=>sessions.get(body)?.at(i) || body.rows[i]};
})();
