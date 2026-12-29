function getEffectiveOrderQtyForRow(r){
  if(!r)return 0;
  const draftVal=pendingOrderDrafts[r.code]?.qty;
  if(draftVal!==undefined&&draftVal!=="")return Math.max(0,parseInt(draftVal,10)||0);
  const inputEl=$id(`orderQtyInput_${r.code}`);
  if(inputEl&&inputEl.value!=="")return Math.max(0,parseInt(inputEl.value,10)||0);
  return r.inTransitQty||0;
}
function getPoTargetRowsBase(){
  if(currentPoForcedEntry&&currentPoForcedEntry.code){
    const one=findProductByCode(currentPoForcedEntry.code);
    if(one)return [one];
  }
  let targetRows=calculatedRows.filter(r=>selectedCodes.has(r.code));
  if(targetRows.length===0){targetRows=getFilteredRows().filter(r=>getEffectiveOrderQtyForRow(r)>0||r.recOrderPcs>0);}
  return targetRows;
}
function resolvePoExportItems(targetRows,batchMode){
  const lookup=makeBatchLookup();
  const items=[];
  const baseDate=getBaseDateStr();
  const next=code=>lookup(code,baseDate);
  targetRows.forEach(r=>{
    const entries=Array.isArray(r.orderEntries)?r.orderEntries.filter(e=>e&&(parseInt(e.qty,10)||0)>0):[];
    if(batchMode.startsWith("ENTRY:")){
      const targetId=batchMode.slice(6);
      const idx=entries.findIndex(e=>e.id===targetId);
      if(idx>-1){
        const ent=entries[idx];
        items.push({row:r,entry:ent,qty:parseInt(ent.qty,10)||0,batchLabel:formatBatchSeqLabel(ent.batchSeqLabel,ent.orderDate||baseDate,idx+1),totalTransitQty:r.inTransitQty||0,entryCount:entries.length});
      }
      return;
    }
    if(batchMode.startsWith("BATCH:")){
      const targetLbl=batchMode.slice(6);
      entries.forEach((ent,idx)=>{
        const lbl=formatBatchSeqLabel(ent.batchSeqLabel,ent.orderDate||baseDate,idx+1);
        if(lbl===targetLbl){
          items.push({row:r,entry:ent,qty:parseInt(ent.qty,10)||0,batchLabel:lbl,totalTransitQty:r.inTransitQty||0,entryCount:entries.length});
        }
      });
      return;
    }
    if(batchMode==="ALL_SUM"){
      const enteredQty=getEffectiveOrderQtyForRow(r);
      const orderQty=enteredQty>0?enteredQty:(r.recOrderPcs>0?r.recOrderPcs:r.leadTimeSalesQty);
      const lastEnt=entries.length>0?entries[entries.length-1]:null;
      const lbl=lastEnt?formatBatchSeqLabel(lastEnt.batchSeqLabel,lastEnt.orderDate||baseDate,entries.length):next(r.code);
      if(orderQty>0)items.push({row:r,entry:lastEnt,qty:orderQty,batchLabel:lbl,totalTransitQty:r.inTransitQty||0,entryCount:entries.length});
      return;
    }
    const draft=pendingOrderDrafts[r.code];
    if(draft){
      // Quantity edits can inherit an earlier order's dates from the table.
      const useDraftDate=draft.orderDate&&(draft.dateChosen||draft.orderDate!==r.orderDate);
      const orderDate=useDraftDate?draft.orderDate:baseDate;
      const etaDate=useDraftDate?draft.etaDate:'';
      if(draft.qty>0)items.push({row:r,entry:null,qty:draft.qty,batchLabel:lookup(r.code,orderDate),orderDate,etaDate,entryCount:0});
      return;
    }
    if(entries.length>0){
      const lastIdx=entries.length-1;
      const ent=entries[lastIdx];
      items.push({row:r,entry:ent,qty:parseInt(ent.qty,10)||0,batchLabel:next(r.code),totalTransitQty:r.inTransitQty||0,entryCount:entries.length});
    }else{
      const enteredQty=getEffectiveOrderQtyForRow(r);
      const orderQty=enteredQty>0?enteredQty:(r.recOrderPcs>0?r.recOrderPcs:r.leadTimeSalesQty);
      if(orderQty>0)items.push({row:r,entry:null,qty:orderQty,batchLabel:next(r.code),totalTransitQty:0,entryCount:0});
    }
  });
  return items;
}
let poPreviewItems=[];
function poOutput(){
  const label=$id('poBatchSeqInput').value.trim();
  if(!label)return poPreviewItems;
  return poPreviewItems.map(it=>({...it,batchLabel:formatBatchSeqLabel(label,it.orderDate||getBaseDateStr())}));
}
function renderPoModalPreview(){
  const items=poOutput(),box=$id('poModalPreviewBox');
  const total=items.reduce((n,it)=>n+it.qty,0);
  const isNew=$id('poBatchModeSelect').value==='LATEST';
  $id('poAddOrder').disabled=!isNew||!items.length;
  $id('poBatchNote').textContent=isNew
    ?'발주내역에 추가를 누르면 아래 수량이 새 발주로 등록되고 엑셀도 다운로드됩니다.'
    :'기존 차수와 합산 수량은 출력 전용입니다. 새 발주는 최신 수량을 선택해 주세요.';
  if(!items.length){
    box.textContent='출력할 품목이 없습니다. 품목과 수량을 확인해 주세요.';
    return;
  }
  box.innerHTML='<div><b>출력 미리보기</b><strong>'+items.length+'건 · 총 '+total.toLocaleString()+'개</strong></div>'+
    items.map(it=>'<div><span>'+escapeHtml(it.batchLabel)+'</span><b>'+escapeHtml(it.row.name)+'</b><strong>'+it.qty.toLocaleString()+'개</strong></div>').join('');
}
function onPoBatchModeChange(){
  const mode=$id('poBatchModeSelect').value;
  poPreviewItems=resolvePoExportItems(getPoTargetRowsBase(),mode);
  const input=$id('poBatchSeqInput');
  const labels=new Set(poPreviewItems.map(it=>it.batchLabel));
  input.value=labels.size===1?poPreviewItems[0].batchLabel:'';
  input.placeholder=labels.size>1?'품목별 차수 적용':'자동 입력';
  renderPoModalPreview();
}
function populatePoModalBatchOptions(targetRows,forcedEntry=null){
  const sel=$id("poBatchModeSelect");
  if(!sel)return;
  const baseDate=getBaseDateStr();
  const batchCounts=new Map();
  targetRows.forEach(r=>{
    const entries=Array.isArray(r.orderEntries)?r.orderEntries:[];
    entries.forEach((ent,idx)=>{
      if(!ent||(parseInt(ent.qty,10)||0)<=0)return;
      const lbl=formatBatchSeqLabel(ent.batchSeqLabel,ent.orderDate||baseDate,idx+1);
      batchCounts.set(lbl,(batchCounts.get(lbl)||0)+1);
    });
  });
  const opts=[];
  if(forcedEntry&&forcedEntry.entryId){
    opts.push({val:`ENTRY:${forcedEntry.entryId}`,text:`선택한 차수만 출력 (${forcedEntry.label||"해당 차수"})`});
  }
  opts.push({val:"LATEST",text:"최신 수량 · 입력한 수량 우선"});
  Array.from(batchCounts.entries()).reverse().forEach(([lbl,cnt])=>{
    opts.push({val:`BATCH:${lbl}`,text:`[${lbl}] 차수만 필터 출력 (${cnt}품목)`});
  });
  opts.push({val:"ALL_SUM",text:"∑ 전체 진행중 차수 합산 출력 (누적 수량)"});
  sel.innerHTML=opts.map(o=>`<option value="${escapeHtml(o.val)}">${escapeHtml(o.text)}</option>`).join("");
  sel.value=forcedEntry?.entryId?'ENTRY:'+forcedEntry.entryId:'LATEST';
  onPoBatchModeChange();
}
function openPoModalForEntry(code,entryId){
  const r=findProductByCode(code);
  if(!r)return;
  const entries=Array.isArray(r.orderEntries)?r.orderEntries:[];
  const idx=entries.findIndex(e=>e.id===entryId);
  const ent=idx>-1?entries[idx]:entries[entries.length-1];
  if(!ent){openPoModal();return;}
  const lbl=formatBatchSeqLabel(ent.batchSeqLabel,ent.orderDate||getBaseDateStr(),idx>-1?idx+1:1);
  currentPoForcedEntry={code,entryId:ent.id,label:lbl};
  preparePoHeader(r.manufacturer);
  populatePoModalBatchOptions([r],currentPoForcedEntry);
  setModalOpen("poModal",true);
}
function openPoModal(){
  currentPoForcedEntry=null;
  const targetRows=getPoTargetRowsBase();
  const mfgs=Array.from(new Set(targetRows.map(r=>r.manufacturer).filter(Boolean)));
  preparePoHeader(mfgs.length===1?mfgs[0]:"");
  populatePoModalBatchOptions(targetRows,null);
  setModalOpen("poModal",true);
}
function closePoModal(){
  currentPoForcedEntry=null;
  poPreviewItems=[];
  setModalOpen('poModal',false);
}
function downloadStandardPoExcel(add=false){
  const items=poOutput();
  const dates=new Set(items.map(it=>it.orderDate||getBaseDateStr()));
  const date=dates.size===1?[...dates][0]:getBaseDateStr();
  if(!items.length)return showToast('발주할 품목과 수량을 확인해 주세요.','warning');
  if(add&&$id('poBatchModeSelect').value!=='LATEST')return;
  const labels=[...new Set(items.map(it=>it.batchLabel))];
  const label=labels.length===1?labels[0]:'품목별 차수';
  let file;
  try{
    file=$id('poLayout').value==='zalnet'
      ?{blob:makeZalnetPo(items,date),name:poFormFileName(items,date)}
      :makeInternalPo(items,date,label);
  }catch(err){
    console.error(err);
    return showToast('엑셀 생성에 실패했습니다. 발주내역은 변경되지 않았습니다.','error');
  }
  if(add&&!addPoOrders(items,date))return;
  try{
    triggerBlobDownload(file.blob,file.name);
  }catch(err){
    console.error(err);
    if(add)$id('poAddOrder').disabled=true;
    return showToast(add?'발주는 등록됐습니다. 엑셀 다운로드만 다시 시도해 주세요.':'엑셀 다운로드에 실패했습니다.','error');
  }
  closePoModal();
  showToast(items.length+'건 '+(add?'발주 등록 및 ':'')+'엑셀 다운로드를 요청했습니다.','success');
}
function makeInternalPo(poItems,todayStr,poBatchLabel){
  const [yyyy,mm,dd]=todayStr.split("-");
  const title=$id("poTitle").value;
  const supName=$id("poSupplierName").value;
  const supContact=$id("poSupplierContact").value;
  const buyCompany=$id("poBuyerCompany").value;
  const buyManager=$id("poBuyerManager").value;
  const buyAddress=$id("poBuyerAddress").value;
  const sheetData=[
    [`${title} (${poBatchLabel})`,"","","","","","","","",""],
    [`발주일자 : ${yyyy}년 ${mm}월 ${dd}일  |  발주차수 : ${poBatchLabel}`,"","","","","","","",buyCompany,""],
    [supName,"","","","","","","",buyManager,""],
    [supContact,"","","","","","","",buyAddress,""],
    ["","","","","","","","","",""],
    [`아래 제품에 대해 [${poBatchLabel}] 발주 합니다.`,"","","","","","","","",""],
    ["No","품목코드","제조사","품 명","규 격","발주수량(개)","이너수량","마스터수량","바코드","특 이 사 항"]
  ];
  let totalOrderQty=0;
  poItems.forEach((it,idx)=>{
    const r=it.row;
    const orderQty=it.qty;
    totalOrderQty+=orderQty;
    const itemBatch=it.batchLabel;
    const memoNote=(it.entry&&it.entry.memo)?` / ${it.entry.memo}`:"";
    const remark=`[${itemBatch}] 리드타임(${r.leadTimeDays}일) / 담당:${r.manager} / 잘넷현재고:${(r.stock_gj||0).toLocaleString()}개${memoNote}`;
    sheetData.push([idx+1,r.code||"-",r.manufacturer||"-",r.name,r.spec||"-",orderQty,r.inner||"",r.master||"",r.barcode||"",remark]);
  });
  sheetData.push(["","","",`총 발주수량 합계(개) [${poBatchLabel}]`,"",totalOrderQty,"","","",""]);
  sheetData.push(["","","","","","","","","",""]);
  sheetData.push(["요청사항","","","","","","","","",""]);
  sheetData.push(["개선 요청사항","","","","","","","","",""]);
  const ws=XLSX.utils.aoa_to_sheet(sheetData);
  ws["!cols"]=[{wch:6},{wch:15},{wch:16},{wch:38},{wch:16},{wch:14},{wch:10},{wch:12},{wch:20},{wch:44}];
  const wb=XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb,ws,"발주서");
  const safeBatch=poBatchLabel.replace(/[\\/:*?"<>|\s]+/g,"");
  return {blob:new Blob([XLSX.write(wb,{bookType:'xlsx',type:'array'})],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'}),name:`발주서_${supName.replace(/[\\/:*?"<>|]/g,"")}_${safeBatch}_${yyyy}${mm}${dd}.xlsx`};
}
function exportFullReportExcel() {
    const selectedYear = $id('yearSelect').value || '2026';
    const rows = getFilteredRows().map((r, i) => {
      const enteredOrderQty = getEffectiveOrderQtyForRow(r);
      return {
        'No': i + 1,
        '품목코드': r.code,
        '제조사': r.manufacturer || '-',
        '품목명': r.name,
        '규격': r.spec,
        '담당자': r.manager,
        '이너수량': r.inner,
        '마스터수량': r.master,
        '바코드': r.barcode,
        '리드타임(일)': r.leadTimeDays,
        ...Object.fromEntries([1,2,3,4,5,6,7,8,9,10,11,12].map(m => [`${selectedYear}년 ${m}월`, r.monthly[m] || 0])),
        [`${selectedYear}년 연간합계`]: r.yearTotal,
        '일평균출고량(개)': Number(r.dailySales.toFixed(2)),
        '잘넷재고(개)': r.stock_gj,
        '발주수량(개)': enteredOrderQty,
        '발주일자': r.orderDate,
        '입고예정일': r.etaDate,
        '총가용재고(개)': (r.stock_gj || 0) + enteredOrderQty,
        '목표재고_발주점(개)': r.targetStock,
        '리드타임판매가능수량(개)': r.leadTimeSalesQty,
        '재고소진예상일': r.depletionDateStr,
        '추천발주수량(개)': r.recOrderPcs,
        '발주상태': r.statusLabel,
        '특이사항': r.notesStr
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '재고및발주분석표');
    const todayStr = getBaseDateStr().replace(/-/g, '');
    XLSX.writeFile(wb, `재고소진및발주분석표_1-12월_${todayStr}.xlsx`);
    showToast('전체 분석표 엑셀 파일이 다운로드되었습니다.', 'success');
  }
  window.addEventListener('DOMContentLoaded', () => {
    $id('masterCountBadge').textContent = masterProducts.length;
    loadSettings();
    const batchDateEl = $id('batchOrderDateInput');
    if (batchDateEl) batchDateEl.value = getBaseDateStr();
    rebuildFromSavedData();
  });
  