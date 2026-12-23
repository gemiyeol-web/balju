
(()=>{
const by=id=>document.getElementById(id),box=by('sheetPaste'),area=by('spText'),info=by('spInfo'),apply=by('spApply'),cancel=by('spCancel');
let kind,plan,busy=false;
function check(ok,msg){if(!ok)throw new Error(msg)}
function readTable(input){
 const rows=[];let row=[],field='',quoted=false;
 const text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(quoted){
   if(c!=='"')field+=c;
   else if(text[i+1]==='"'){field+='"';i++}
   else quoted=false;
  }else if(c==='"'&&!field)quoted=true;
  else if(c==='\t'||c==='\n'){
   row.push(field.trim());field='';
   if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
  }else field+=c;
 }
 check(!quoted,'셀의 따옴표가 닫히지 않았습니다. 표 전체를 다시 복사해 주세요.');
 check(rows.length>1&&rows.some(r=>r.length>1),'열 제목과 데이터 행을 포함해 엑셀에서 두 열 이상 복사해 주세요.');
 return rows;
}
const clean=v=>String(v??'').replace(/\s/g,'');
function number(v,label,optional=false){
 let s=clean(v).replace(/[₩원]/g,'').replace(/^\((.*)\)$/,'-$1');
 if(s==='-'||(!s&&optional))return 0;
 check(/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s),label+' 값을 숫자로 확인해 주세요.');
 const n=Number(s.replace(/,/g,''));check(Number.isFinite(n),label+' 값이 너무 큽니다.');return n;
}
function dateCell(v){
 const d=clean(v).replace(/년|월/g,'-').replace(/일$/,'').replace(/^(\d{4})(\d\d)(\d\d)$/,'$1-$2-$3');
 if(/^\d{5}$/.test(d))return Number(d);
 return d;
}
function validDay(s){const d=new Date(s+'T00:00:00Z');return !isNaN(+d)&&d.toISOString().slice(0,10)===s}
window.sheetNumber=(v,label)=>{if(!/^[-+]?(?:[0-9]{1,3}(?:,[0-9]{3})+|[0-9]+)(?:[.][0-9]+)?$/.test(String(v).trim())&&v!=="-")throw Error(label+" 값을 숫자로 확인해 주세요.");return number(v,label)};window.sheetValidDay=validDay;
const makeSheet=rows=>XLSX.utils.aoa_to_sheet(rows);
function shipmentForSales(rows,header,year){
 const date=header.indexOf('출고일자');
 if(date<0||!header.includes('출고수량')||!header.includes('금액(공급가)')||header.some(h=>/^\d+월(출고)?$/.test(h)))return null;
 const matrix=[header];
 for(const original of rows.slice(1)){
  const r=original.slice();
  if([r[date],r[0],r[header.indexOf('반품')]].some(x=>/^<?(총계|합계|소계)>?$/.test(clean(x))))continue;
  r[date]=parseFullDate(dateCell(r[date]),year);
  if(!validDay(r[date]))return null;
  try{
   for(const label of ['출고수량','금액(공급가)','금액(부가세포함)','단가']){
    const col=header.indexOf(label);
    if(col>=0)r[col]=number(r[col],label,col!==header.indexOf('출고수량')&&label!=='금액(공급가)');
   }
  }catch{return null}
  matrix.push(r);
 }
 return matrix.length>1?matrix:null;
}
function stockForCoupang(rows,header){
 const h=header.slice(),code=h.findIndex(x=>['품목코드','제품코드','상품코드','코드'].includes(x));
 if(code<0)return null;
 h[code]='품목코드';
 if(h.includes('잘넷')&&h.includes('벤타코리아'))return rows.slice(1,6).some(r=>r.filter(v=>clean(v)==='새상품').length>=2)?[h,...rows.slice(1)]:null;
 const col=['잘넷새상품','새상품','잘넷재고','잘넷','잘넷물류','잘넷물류센터','00001.광주물류센터','광주물류센터','광주재고','광주물류','현재고','재고수량','재고량','정상재고','재고','현재가용재고','수량'].map(x=>h.indexOf(x)).find(i=>i>=0);
 if(col===undefined)return null;
 const venta=h.findIndex(x=>['벤타','벤타재고','벤타코리아재고','벤타새상품'].includes(x));
 const fields=[code,col],names=['품목코드','현재고'];
 if(venta>=0){fields.push(venta);names.push('벤타재고')}
 for(const name of ['품명','규격','위치','안전재고','미처리','출고요청미처리']){
  if(h.includes(name)){fields.push(h.indexOf(name));names.push(name)}
 }
 return [names,...rows.slice(1).map(r=>fields.map(i=>r[i]))];
}
function sharePaste(matrix,kind){
 const inventory=kind==='inventory'||kind==='stock';
 const id=inventory?'fileStock':'fileOut';
 const wb=XLSX.utils.book_new();
 const name=inventory?(!matrix[0].includes('벤타재고')&&!matrix[0].includes('벤타코리아')?'잘넷재고_붙여넣기':'재고'):'납품출고처리현황';
 XLSX.utils.book_append_sheet(wb,makeSheet(matrix),name);
 const arrayBuffer=XLSX.write(wb,{type:'array',bookType:'xlsx',compression:true});
 const size=arrayBuffer.byteLength;
 if(size>35*1024*1024)throw Error('공용 엑셀은 35MB까지 지원합니다.');
 window.parent.postMessage({type:'ZALNET_EXCEL_FILE_CAPTURED',appId:'balju',
  fileName:(inventory?'재고':'납품출고')+'_붙여넣기.xlsx',mimeType:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',size,arrayBuffer,extraFileCount:0,
  descriptor:{inputKey:'id:'+id,id,inputLabel:inventory?'재고 표 붙여넣기':'출고 표 붙여넣기',name:'',explicitSlot:''}
 },'*',[arrayBuffer]);
}
function prepare(kind,rows){

 const h=rows.slice(0,10).findIndex(row=>row.some(v=>/^(품목코드|제품코드|상품코드|코드|품명|한글품명|제품명|상품명)$/.test(clean(v))));
 check(h>=0,'품목코드 또는 품명 열이 필요합니다.');
 rows=rows.slice(h);const header=rows[0].map(clean);
 if(kind==='out'){
  const list=XLSX.utils.sheet_to_json(makeSheet(rows),{defval:''});
  for(const r of list)for(const key of Object.keys(r)){
  if(/^(출고일자|납품일자|납품일|일자|거래일자|판매일자|출고일|날짜|년월)$/.test(clean(key)))r[key]=dateCell(r[key]);
  if(/^(출고수량|납품수량|판매수량|수량|출고량|매출수량|\d{1,2}월(출고)?)$/.test(clean(key))&&r[key]!=='')r[key]=number(r[key],key);
 }
 const mode=by('outUploadMode').value,year=by('yearSelect').value||'2026';
  const result=processOutUpload(list,'표 붙여넣기',true);
  check(result,'유효한 출고일자와 출고수량 또는 월별 수량을 확인해 주세요.');
  const how=mode==='ADD_SUM'?'기존 수량에 더합니다.':mode==='REPLACE_ALL'?'기존 출고 내역 전체를 교체합니다.':'해당 기간을 덮어씁니다.';
  const shared=shipmentForSales(rows,header,year);
  return {shared,replaceAll:mode==='REPLACE_ALL',summary:result+' · '+how+(shared?'':' · 매출용 일별 출고·공급가 표가 아니므로 오더데스크에만 반영됩니다.'),commit:()=>{check(mode===by('outUploadMode').value&&year===(by('yearSelect').value||'2026'),'출고 설정이 변경되었습니다. 표를 다시 확인해 주세요.');processOutUpload(list,'표 붙여넣기');rebuildFromSavedData()}}
 }
 check(masterProducts.length,'제품 목록을 먼저 등록해 주세요.');
 if(header.includes('잘넷')&&header.includes('벤타코리아')){
   const z=header.indexOf('잘넷');
   check(rows.slice(1,4).some(r=>r.slice(z).some(x=>clean(x)==='새상품')),'잘넷 새상품 열이 있는 머리글까지 포함해 주세요.');
 }
 const sheet=makeSheet(rows),summary=processStockUpload(sheet,'표 붙여넣기',true);
 check(summary,'등록된 제품과 일치하는 재고가 없습니다.');
 const shared=stockForCoupang(rows,header);
 return {shared,summary:summary+(shared?'':' · 쿠팡 연동용 품목코드와 재고 열이 없어 오더데스크에만 반영됩니다.'),commit:()=>{processStockUpload(sheet,'표 붙여넣기');rebuildFromSavedData()}};
}
const config={"out":["출고 내역","품목코드 또는 품명과 출고일자·출고수량을 복사하세요. 월별 표는 선택한 연도에 반영됩니다."],"stock":["잘넷 재고","품목코드 또는 품명과 잘넷 재고를 복사하세요. 통합 재고표는 새상품까지 머리글을 모두 포함하세요."]};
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
   info.dataset.error='false';info.textContent=plan.summary;apply.textContent=plan.replaceAll?'모든 연도 삭제 후 교체':'반영하기';return;
  }
  busy=apply.disabled=cancel.disabled=area.readOnly=true;
  const done=plan;
  await done.commit();box.close();
  if(done.shared&&window.parent!==window&&window.__ZALNET_INITIAL_THEME__){
   try{sharePaste(done.shared,kind)}catch(e){showToast('이 앱에는 반영했지만 공용 엑셀 전송 실패 · '+e.message,'warning')}
  }
 }catch(e){reset();info.dataset.error='true';info.textContent=e.message||'표를 처리하지 못했습니다.'}
 finally{busy=apply.disabled=cancel.disabled=area.readOnly=false}
};
})();
