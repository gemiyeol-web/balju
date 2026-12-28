function reset(){
 plan=null;apply.textContent='표 확인';info.dataset.error='false';info.textContent='표를 확인한 뒤 반영할 수 있습니다.';
}
window.openSheetPaste=key=>{
 kind=key;const [title,hint]=config[key];
 by('spTitle').textContent=title+' · 엑셀 표 붙여넣기';by('spHint').textContent=hint;
 reset();area.value='';box.showModal();area.focus();
};
area.oninput=reset;
cancel.onclick=()=>box.close();
box.oncancel=e=>{if(busy)e.preventDefault()};
box.onclose=()=>{area.value='';plan=null};
box.addEventListener('keydown',e=>e.stopPropagation());
apply.onclick=async()=>{
 if(busy)return;
 try{
  if(!plan){
   plan=prepare(kind,readTable(area.value));
