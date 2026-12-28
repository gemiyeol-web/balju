(function ui(){
const $=$id;
const rail=$('odRail'),shell=$('odShell'),lens=$('odLens'),fold=$('odFold'),root=document.documentElement;
const nav=[...rail.querySelectorAll('.od-nav')],reduced=()=>matchMedia('(prefers-reduced-motion:reduce)').matches;
function move(mark,btn,ms,animate){
 if(!btn||!btn.offsetWidth)return;
 if(mark.offsetLeft===btn.offsetLeft&&mark.offsetTop===btn.offsetTop&&mark.offsetWidth===btn.offsetWidth&&mark.offsetHeight===btn.offsetHeight)return;
 const prev=mark.getBoundingClientRect();
 mark.getAnimations().forEach(a=>a.cancel());
 Object.assign(mark.style,{left:btn.offsetLeft+'px',top:btn.offsetTop+'px',width:btn.offsetWidth+'px',height:btn.offsetHeight+'px'});
 if(!animate||reduced()||!prev.width)return;
 const next=mark.getBoundingClientRect(),dx=prev.x-next.x,dy=prev.y-next.y;
 if(Math.hypot(dx,dy)<1)return;
 mark.animate([{transform:`translate(${dx}px,${dy}px)`},{transform:`translate(${dx*.45}px,${dy*.45}px) scale(${dy ? .96 : 1.18},${dy?1.18:.96})`,offset:.38},{transform:`translate(${-Math.sign(dx)*4}px,${-Math.sign(dy)*4}px)`,offset:.75},{transform:'none'}],{duration:ms,easing:'cubic-bezier(.24,.64,.3,1)'});
 mark.animate([{filter:'brightness(1)'},{filter:'brightness(1.22)'},{filter:'brightness(1)'}],490)
}
function setTrack(id,selected,animate){
 const track=$(id);
 let mark=track.querySelector('.od-marker');
 if(!mark){mark=document.createElement('span');mark.className='od-marker';track.prepend(mark)}
 for(const b of track.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b===selected));
 move(mark,selected,340,animate)
}

function sync(animate=false){
 move(lens,rail.querySelector('[aria-current="page"]'),420,animate);
 setTrack('odTheme',rail.querySelector('[data-theme-pref="'+(root.dataset.zalnetPref||'sync')+'"]'),animate);
 setTrack('odScope',$(currentScope==='PROD_LIST'?'tabProdList':'tabAllList'),animate);
 setTrack('odBoardTabs',$(activeOrderBoardTab==='ACTIVE'?'btnBoardTabActive':'btnBoardTabHistory'),animate);
 $('odFilters').querySelectorAll('button').forEach((b,i)=>b.setAttribute('aria-pressed',String(currentStatusFilter===['ALL','URGENT','TRANSIT','SAFE','SEASON_OUT','UNMANAGED'][i])));
setTrack('odFilters',$('odFilters').querySelector('[aria-pressed=true]'),animate);
 $('odMode').querySelector('span').textContent='출고 · '+({MERGE_MONTH:'기간별 교체',REPLACE_ALL:'전체 덮어쓰기',ADD_SUM:'수량 합산'}[$('outUploadMode').value]||'설정')
}

for(const b of document.querySelectorAll('#odFilter .od-more'))b.onclick=()=>{
const panel=$(b.getAttribute('aria-controls'));
panel.hidden=!panel.hidden;
b.setAttribute('aria-expanded',String(!panel.hidden))
};
window.odStep=(btn,d)=>{
const input=btn.closest('.od-qty,#odBase>div:has(#safetyDaysInput)').querySelector('input');
if(input.disabled || input.readOnly)return;
const before=input.value;
if(d>0)input.stepUp();else input.stepDown();
if(before!==input.value)for(const type of ['input','change'])input.dispatchEvent(new Event(type,{bubbles:true}));
};
const settings=$('odSettings');
window.openOrderSettings=()=>settings.showModal();
settings.addEventListener('click',e=>{if(e.target.closest('button'))settings.close()},true);
$('backupFileInput').addEventListener('change',()=>settings.close(),true);
$('outUploadMode').addEventListener('change',()=>sync());
function cards(hidden){
 $('odSummaryCards').hidden=hidden;
 $('odSummary').setAttribute('aria-expanded',String(!hidden))
}
$('odSummary').onclick=()=>{
 cards(!$('odSummaryCards').hidden);
 try{localStorage.setItem('od_summary_'+shell.dataset.page,String($('odSummaryCards').hidden))}catch{}
};
function show(view,animate=true){
 if(view==='master')return openMasterModal();
 if(view==='settings')return openOrderSettings();
 shell.dataset.page=view;
 const board=view==='board';
 if(!board && boardSelection.size)selectBoardRows(false);
 $('odWrite').hidden=$('odWriteCards').hidden=board;
 $('odBoard').hidden=$('odBoardCards').hidden=!board;
 $('odTitle').textContent=board?'발주 현황':'발주서 작성';
 nav.forEach(b=>b.setAttribute('aria-current',b.dataset.view===view?'page':'false'));
 try{cards(localStorage.getItem('od_summary_'+view)==='true')}catch{}
 sync(animate);
 if(animate)window.scrollTo(0,0)
}
window.orderView=show;window.orderSync=sync;
nav.forEach(b=>b.onclick=()=>show(b.dataset.view));
rail.querySelectorAll('.od-file').forEach(label=>label.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();label.click()}});
window.lucide?.createIcons();
new MutationObserver(()=>sync(true)).observe(root,{attributes:true,attributeFilter:['data-zalnet-pref']});
let timer;
function layout(){
 const cs=getComputedStyle(root);
 document.body.style.setProperty('--top',cs.paddingTop);
 document.body.style.setProperty('--bottom',cs.paddingBottom);
 const mini=shell.classList.contains('folded')||matchMedia('(max-width:900px)').matches;
 fold.setAttribute('aria-expanded',String(!mini));fold.setAttribute('aria-label',mini?'사이드바 펼치기':'사이드바 접기');
 [...nav,...rail.querySelectorAll('#odTools [aria-label]')].forEach(b=>{if(mini)b.title=b.getAttribute('aria-label');else b.removeAttribute('title')});
 sync()
}
fold.onclick=()=>{
 shell.classList.add('moving');shell.classList.toggle('folded');clearTimeout(timer);
 timer=setTimeout(()=>shell.classList.remove('moving'),260);layout()
};
const observer=new ResizeObserver(()=>sync());
[rail,...document.querySelectorAll('.od-track')].forEach(el=>observer.observe(el));
window.addEventListener('resize',layout);
window.addEventListener('load',layout);
// Only the host inset stylesheet can change the launcher offsets.
let insetFrame=0;
new MutationObserver(records=>{
 if(insetFrame||!records.some(r=>r.target.id==='z-v70-child-pad'||r.target.parentElement?.id==='z-v70-child-pad'||[...r.addedNodes,...r.removedNodes].some(el=>el.id==='z-v70-child-pad')))return;
 insetFrame=requestAnimationFrame(()=>{insetFrame=0;layout()})
}).observe(document.head,{childList:true,subtree:true,characterData:true});
show('write',false);layout()
})();