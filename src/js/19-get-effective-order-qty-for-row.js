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
  const items=[];
  const baseDate=getBaseDateStr();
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
      const lbl=lastEnt?formatBatchSeqLabel(lastEnt.batchSeqLabel,lastEnt.orderDate||baseDate,entries.length):computeNextBatchSeqLabel(r.code,baseDate);
      if(orderQty>0)items.push({row:r,entry:lastEnt,qty:orderQty,batchLabel:lbl,totalTransitQty:r.inTransitQty||0,entryCount:entries.length});
      return;
    }
    if(entries.length>0){
      const lastIdx=entries.length-1;
      const ent=entries[lastIdx];
      items.push({row:r,entry:ent,qty:parseInt(ent.qty,10)||0,batchLabel:formatBatchSeqLabel(ent.batchSeqLabel,ent.orderDate||baseDate,lastIdx+1),totalTransitQty:r.inTransitQty||0,entryCount:entries.length});
    }else{
      const enteredQty=getEffectiveOrderQtyForRow(r);
      const orderQty=enteredQty>0?enteredQty:(r.recOrderPcs>0?r.recOrderPcs:r.leadTimeSalesQty);
      if(orderQty>0)items.push({row:r,entry:null,qty:orderQty,batchLabel:computeNextBatchSeqLabel(r.code,baseDate),totalTransitQty:0,entryCount:0});
    }
  });
  return items;
}
function renderPoModalPreview(){
  const sel=$id("poBatchModeSelect");
  const batchInp=$id("poBatchSeqInput");
  const box=$id("poModalPreviewBox");
  if(!box)return;
  const mode=sel?sel.value:"LATEST";
  const targetRows=getPoTargetRowsBase();
  const poItems=resolvePoExportItems(targetRows,mode);
  const totalQty=poItems.reduce((s,it)=>s+it.qty,0);
  const displayBatch=(batchInp&&batchInp.value.trim())||(poItems[0]?.batchLabel)||`${getShortYear2(getBaseDateStr())}년 1차`;
  if(poItems.length===0){
    box.innerHTML="<div class=\"text-amber-700 font-bold\">선택된 조건에 출력할 품목이 없습니다. 발주 차수 기준을 변경하거나 품목을 확인해 주세요.</div>";
    return;
  }
  const sampleLines=poItems.slice(0,5).map(it=>{
    const diffNote=(it.entryCount>1&&mode!=="ALL_SUM")?` <span class=\"text-emerald-700 font-bold\">(누적 ${it.totalTransitQty.toLocaleString()}개 중 해당 차수만 출력)</span>`:"";
    return `<div class=\"flex items-center justify-between gap-2 text-[11px] py-0.5 border-b border-indigo-100/70 last:border-0\"><span class=\"truncate text-slate-700 font-semibold\">[${escapeHtml(it.batchLabel)}] ${escapeHtml(it.row.name)}</span><span class=\"shrink-0 font-extrabold text-indigo-900\">${it.qty.toLocaleString()}개${diffNote}</span></div>`;
  }).join("");
  const moreHtml=poItems.length>5?`<div class=\"text-[10.5px] text-slate-400 mt-1\">... 외 ${poItems.length-5}개 품목 포함</div>`:"";
  box.innerHTML=`<div class=\"flex flex-wrap items-center justify-between gap-2 mb-1.5\"><span class=\"font-extrabold text-indigo-900\">출력 미리보기 · 차수: ${escapeHtml(displayBatch)}</span><span class=\"font-extrabold text-blue-700\">${poItems.length}건 · 총 ${totalQty.toLocaleString()}개</span></div>${sampleLines}${moreHtml}`;
}
function onPoBatchModeChange(){
  const sel=$id("poBatchModeSelect");
  const batchInp=$id("poBatchSeqInput");
  const mode=sel?sel.value:"LATEST";
  const targetRows=getPoTargetRowsBase();
  const poItems=resolvePoExportItems(targetRows,mode);
  if(batchInp){
    if(mode.startsWith("BATCH:"))batchInp.value=mode.slice(6);
    else if(poItems.length>0)batchInp.value=poItems[0].batchLabel;
    else batchInp.value=`${getShortYear2(getBaseDateStr())}년 1차`;
  }
  renderPoModalPreview();
}
function populatePoModalBatchOptions(targetRows,forcedEntry=null){
  const sel=$id("poBatchModeSelect");
  const batchInp=$id("poBatchSeqInput");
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
    opts.push({val:`ENTRY:${forcedEntry.entryId}`,text:`🎯 선택한 차수만 출력 (${forcedEntry.label||"해당 차수"})`});
  }
  opts.push({val:"LATEST",text:"최신(마지막) 추가 차수 수량만 출력 — 누적 합산 방지 (권장)"});
  Array.from(batchCounts.entries()).reverse().forEach(([lbl,cnt])=>{
    opts.push({val:`BATCH:${lbl}`,text:`🏷️ [${lbl}] 차수만 필터 출력 (${cnt}품목)`});
  });
  opts.push({val:"ALL_SUM",text:"∑ 전체 진행중 차수 합산 출력 (누적 수량)"});
  sel.innerHTML=opts.map(o=>`<option value="${escapeHtml(o.val)}">${escapeHtml(o.text)}</option>`).join("");
  if(forcedEntry&&forcedEntry.entryId){
    sel.value=`ENTRY:${forcedEntry.entryId}`;
    if(batchInp)batchInp.value=forcedEntry.label||`${getShortYear2(baseDate)}년 1차`;
  }else{
    sel.value="LATEST";
    const poItems=resolvePoExportItems(targetRows,"LATEST");
    if(batchInp)batchInp.value=(poItems[0]?.batchLabel)||`${getShortYear2(baseDate)}년 1차`;
  }
  renderPoModalPreview();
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
function closePoModal(){currentPoForcedEntry=null;setModalOpen("poModal",false);}
function downloadStandardPoExcel(){
  const targetRows=getPoTargetRowsBase();
  const batchMode=$id("poBatchModeSelect")?.value||"LATEST";
  const poItems=resolvePoExportItems(targetRows,batchMode);
  if(poItems.length===0){
    showToast("발주서를 생성할 대상 품목(또는 해당 차수)이 없습니다. 품목 및 발주 차수 기준을 확인해 주세요.","warning");
    return;
  }
  const todayStr=$id("baseDateInput").value||localDateIso();
  let formBlob;
  try{
    if($id('poLayout').value==='zalnet')formBlob=makeZalnetPo(poItems,todayStr);
  }catch(err){
    console.error(err);
    showToast('발주서를 만들지 못했습니다. 엑셀 기능을 다시 불러온 후 시도해 주세요.','error');
    return;
  }
  const rawInputBatch=($id("poBatchSeqInput")?.value||"").trim();
  const poBatchLabel=rawInputBatch?formatBatchSeqLabel(rawInputBatch,todayStr,1):(poItems[0]?.batchLabel||`${getShortYear2(todayStr)}년 1차`);
  const shouldSyncLabel=$id("poApplyBatchLabelCheck")?$id("poApplyBatchLabelCheck").checked:true;
  if(shouldSyncLabel&&rawInputBatch){
    const saved=getSavedOrders();
    let changedOrders=false;
    poItems.forEach(it=>{
      if(!it.entry)return;
      const code=it.row.code;
      const ltDays=resolveLeadTimeDays(it.row);
      const cur=normalizeOrderRecord(saved[code],todayStr,ltDays);
      const eIdx=cur.entries.findIndex(e=>e.id===it.entry.id);
      if(eIdx>-1&&cur.entries[eIdx].batchSeqLabel!==poBatchLabel){
        cur.entries[eIdx].batchSeqLabel=poBatchLabel;
        saved[code]=normalizeOrderRecord({entries:cur.entries},todayStr,ltDays);
        it.batchLabel=poBatchLabel;
        changedOrders=true;
      }
    });
    if(changedOrders){
      SafeStorage.set(STORAGE_KEY_ORDERS,saved);
      syncActiveOrdersToHistory();
      recalculateAll();
    }
  }
  if(formBlob)triggerBlobDownload(formBlob,poFormFileName(poItems,todayStr));
  else downloadInternalPo(poItems,todayStr,poBatchLabel,rawInputBatch);
  const totalOrderQty=poItems.reduce((sum,item)=>sum+item.qty,0);
  closePoModal();
  showToast(`발주서 [${poBatchLabel}] (${poItems.length}건 · 총 ${totalOrderQty.toLocaleString()}개)가 다운로드되었습니다.`,"success");
}
function downloadInternalPo(poItems,todayStr,poBatchLabel,rawInputBatch){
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
    const itemBatch=rawInputBatch?poBatchLabel:it.batchLabel;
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
  XLSX.writeFile(wb,`발주서_${supName.replace(/[\\/:*?"<>|]/g,"")}_${safeBatch}_${yyyy}${mm}${dd}.xlsx`);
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
    const todayStr = ($id('baseDateInput').value || '2026-10-16').replace(/-/g, '');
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
  