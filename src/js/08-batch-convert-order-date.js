function batchConvertOrderDate() {
    const newDate = $id('batchOrderDateInput')?.value || $id('baseDateInput')?.value;
    if (!newDate) {
      showToast('일괄 적용할 발주일자를 선택해 주세요.', 'warning');
      return;
    }
    let targets = selectedCodes.size > 0
      ? getFilteredRows().filter(r => selectedCodes.has(r.code))
      : calculatedRows.filter(r => r.inTransitQty > 0);
    if (targets.length === 0) {
      showToast('발주일자를 일괄 변경할 품목을 체크하거나 발주중 품목이 있는지 확인해 주세요.', 'warning');
      return;
    }
    openConfirmModal(
      '발주일자 및 입고예정일 일괄 변경',
      `대상 품목 ${targets.length}건의 발주일자를 [${newDate}]로 일괄 변경하고, 각 품목 리드타임 기준 입고예정일을 자동 적용하시겠습니까?`,
      () => {
        const saved = getSavedOrders();
        const nextBatch = makeBatchLookup();
        targets.forEach(r => {
          const ltDays = resolveLeadTimeDays(r);
          const autoEta = calcEtaFromOrderDate(newDate, ltDays);
          const cur = normalizeOrderRecord(saved[r.code], newDate, ltDays);
          if (cur.entries.length > 0) {
            cur.entries.forEach(e => {
              e.orderDate = newDate;
              e.etaDate = autoEta;
            });
            saved[r.code] = normalizeOrderRecord({ entries: cur.entries }, newDate, ltDays);
          } else {
            const curQty = r.recOrderPcs > 0 ? r.recOrderPcs : 0;
            if (curQty > 0) {
              saved[r.code] = normalizeOrderRecord({
                entries: [{ id: `ORD_1_${Date.now()}`, batchSeqLabel: nextBatch(r.code,newDate), qty: curQty, orderDate: newDate, etaDate: autoEta, memo: '' }]
              }, newDate, ltDays);
            }
          }
          delete pendingOrderDrafts[r.code];
        });
        SafeStorage.set(STORAGE_KEY_ORDERS, saved);
        updatePendingDraftBadge();
        recalculateAll();
        showToast(`${targets.length}개 품목의 발주일(${newDate}) 및 입고예정일이 일괄 변경되었습니다.`, 'success');
      }
    );
  }
  function batchConvertSelectedRecToOrder(useBoxMultiple) {
    let targets = selectedCodes.size > 0
      ? getFilteredRows().filter(r => selectedCodes.has(r.code))
      : getFilteredRows().filter(r => r.inTransitQty > 0 || r.recOrderPcs > 0);
    if (targets.length === 0) {
      showToast('일괄 변환할 대상 품목이 없습니다. 품목을 체크하거나 추천발주 대상 품목을 확인해 주세요.', 'warning');
      return;
    }
    const modeTitle = useBoxMultiple ? '마스터박스 입수량 배수(올림) 일괄 변환' : '추천발주 수량(낱개) 일괄 발주 변환';
    const modeDesc = useBoxMultiple
      ? `대상 품목 ${targets.length}건의 발주(또는 추천) 수량을 각 품목의 [마스터 입수량] 배수로 올림 변환하여 발주 현황판에 일괄 반영하시겠습니까?`
      : `대상 품목 ${targets.length}건의 추천발주 수량(낱개)을 발주 현황판에 일괄 등록하시겠습니까?`;
    openConfirmModal(modeTitle, modeDesc, () => {
      const saved = getSavedOrders();
      const todayStr = getBaseDateStr();
      let updatedCount = 0;
      const nextBatch = makeBatchLookup();
      targets.forEach(r => {
        const baseQty = r.inTransitQty > 0 ? r.inTransitQty : (r.recOrderPcs > 0 ? r.recOrderPcs : r.leadTimeSalesQty);
        if (baseQty <= 0) return;
        const masterUnit = Math.max(1, parseInt(r.master, 10) || 1);
        const finalQty = roundUpToMasterBox(baseQty, masterUnit);
        const cur = normalizeOrderRecord(saved[r.code], todayStr, r.leadTimeDays);
        const orderDateToUse = cur.orderDate || todayStr;
        const eta = calcEtaFromOrderDate(orderDateToUse, r.leadTimeDays);
        saved[r.code] = normalizeOrderRecord({
          entries: [{ id: cur.entries[0]?.id || `ORD_1_${Date.now()}`, batchSeqLabel: cur.entries[0]?.batchSeqLabel || nextBatch(r.code,orderDateToUse), qty: finalQty, orderDate: orderDateToUse, etaDate: eta, memo: cur.memo || '' }]
        }, todayStr, r.leadTimeDays);
        delete pendingOrderDrafts[r.code];
        updatedCount++;
      });
      SafeStorage.set(STORAGE_KEY_ORDERS, saved);
      updatePendingDraftBadge();
      recalculateAll();
      showToast(`${updatedCount}개 품목이 ${useBoxMultiple ? '마스터박스 배수로 일괄 변환되어 ' : ''}발주 현황판에 반영되었습니다.`, 'success');
    });
  }
  function markAllActiveOrdersReceived() {
    const activeRows = calculatedRows.filter(r => r.inTransitQty > 0);
    if (activeRows.length === 0) {
      showToast('현재 발주 현황판에 입고완료 처리할 품목이 없습니다.', 'warning');
      return;
    }
    openConfirmModal(
      '발주 현황판 전체 품목 일괄 입고완료',
      `발주 현황판의 ${activeRows.length}개 품목(총 ${activeRows.reduce((a, b) => a + b.inTransitQty, 0).toLocaleString()}개)을 모두 잘넷 재고에 합산하고 입고완료 처리하시겠습니까?`,
      () => {
        const saved = getSavedOrders();
        if (!savedStockState.items) savedStockState.items = [];
        const recvDateStr = getBaseDateStr();
        activeRows.forEach(r => {
          const cur = normalizeOrderRecord(saved[r.code], recvDateStr, r.leadTimeDays);
          cur.entries.forEach(ent => {
            recordOrderHistoryTransition(r.code, ent, 'RECEIVED', recvDateStr);
          });
          const newStock = (r.stock_gj || 0) + r.inTransitQty;
          const nameKey = cleanKey(r.name);
          const existing = savedStockState.items.find(it => (r.code && it.code === r.code) || (nameKey && cleanKey(it.name) === nameKey));
          if (existing) {
            existing.stock_gj = newStock;
          } else {
            savedStockState.items.push({ code: r.code, name: r.name, spec: r.spec || '-', manufacturer: r.manufacturer || '', stock_gj: newStock });
          }
          saved[r.code] = { qty: 0, orderDate: '', etaDate: '', memo: '', entries: [] };
        });
        savedStockState.updatedAt = formatNowStr() + ' (일괄입고)';
        SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
        SafeStorage.set(STORAGE_KEY_ORDERS, saved);
        rebuildFromSavedData();
        showToast(`${activeRows.length}개 품목이 잘넷 재고로 일괄 입고완료 처리되었습니다.`, 'success');
      }
    );
  }
  function handleOrderRowKeydown(event, code) {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      onOrderDraftInput(code);
      commitAllPendingDrafts(code);
    }
  }
  function openOrderEditModal(code,entryId,focusMemo=false){
  const saved=getSavedOrders();
  const row=findProductByCode(code);
  const ltDays=row?resolveLeadTimeDays(row):90;
  const defaultOrderDate=getBaseDateStr();
  const cur=normalizeOrderRecord(saved[code],defaultOrderDate,ltDays);
  const entry=cur.entries.find(e=>e.id===entryId)||cur.entries[0];
  if(!entry)return;
  const seqIdx=cur.entries.indexOf(entry)+1;
  const seqLabel=formatBatchSeqLabel(entry.batchSeqLabel,entry.orderDate||defaultOrderDate,seqIdx);
  $id("editOrderCode").value=code;
  $id("editOrderEntryId").value=entry.id;
  $id("editOrderMode").value="EDIT";
  $id("orderEditModalTitle").textContent=focusMemo
    ?`📝 발주 품목 비고(메모) 관리 (${seqLabel})`
    :`✏️ 발주 현황판 내역 수정 (${seqLabel})`;
  const masterUnit=getProductMasterUnitByCode(code,row);
  $id("orderEditModalSub").textContent=row
    ?`[${row.code}] ${row.name} (${row.manufacturer||"미지정"} · 마스터 입수량 ${masterUnit}개 · 리드타임 ${ltDays}일)`
    :code;
  const hintEl=$id("editOrderMasterHint");
  if(hintEl)hintEl.textContent=`마스터 ${masterUnit}개 배수`;
  const batchInp=$id("editOrderBatchSeqInput");
  if(batchInp){batchInp.value=seqLabel;batchInp.dataset.auto="0";}
  const qtyInputEl=$id("editOrderQtyInput");
  qtyInputEl.step=String(masterUnit);
  qtyInputEl.min=String(masterUnit);
  qtyInputEl.value=roundUpToMasterBox(entry.qty,masterUnit);
  $id("editOrderDateModalInput").value=entry.orderDate||defaultOrderDate;
  $id("editOrderEtaModalInput").value=entry.etaDate||calcEtaFromOrderDate(entry.orderDate||defaultOrderDate,ltDays);
  $id("editOrderMemoInput").value=entry.memo||"";
  setModalOpen("orderEditModal",true);
  setTimeout(()=>{
    if(focusMemo)$id("editOrderMemoInput")?.focus();
    else $id("editOrderQtyInput")?.focus();
  },50);
}
function openOrderMemoModal(code,entryId){
  openOrderEditModal(code,entryId,true);
}
function openAddOrderEntryModal(code){
  const saved=getSavedOrders();
  const row=findProductByCode(code);
  const ltDays=row?resolveLeadTimeDays(row):90;
  const defaultOrderDate=getBaseDateStr();
  const cur=normalizeOrderRecord(saved[code],defaultOrderDate,ltDays);
  const nextSeq=cur.entries.length+1;
  const nextLabel=computeNextBatchSeqLabel(code,defaultOrderDate);
  const masterUnit=getProductMasterUnitByCode(code,row);
  const rawDefaultQty=(row&&row.recOrderPcs>0)?row.recOrderPcs:masterUnit;
  const defaultQty=roundUpToMasterBox(rawDefaultQty,masterUnit);
  $id("editOrderCode").value=code;
  $id("editOrderEntryId").value=`ORD_${nextSeq}_${Date.now()}`;
  $id("editOrderMode").value="ADD";
  $id("orderEditModalTitle").textContent=`동일 품목 추가 발주 등록 (${nextLabel})`;
  $id("orderEditModalSub").textContent=row
    ?`[${row.code}] ${row.name} (마스터 입수량 ${masterUnit}개) — 기존 ${cur.entries.length}건(${cur.qty.toLocaleString()}개) 외에 별도 차수로 등록됩니다.`
    :code;
  const hintEl=$id("editOrderMasterHint");
  if(hintEl)hintEl.textContent=`마스터 ${masterUnit}개 배수`;
  const batchInp=$id("editOrderBatchSeqInput");
  if(batchInp){batchInp.value=nextLabel;batchInp.dataset.auto="1";}
  const qtyInputEl=$id("editOrderQtyInput");
  qtyInputEl.step=String(masterUnit);
  qtyInputEl.min=String(masterUnit);
  qtyInputEl.value=defaultQty;
  $id("editOrderDateModalInput").value=defaultOrderDate;
  $id("editOrderEtaModalInput").value=calcEtaFromOrderDate(defaultOrderDate,ltDays);
  $id("editOrderMemoInput").value=`${nextLabel} 발주분`;
  setModalOpen("orderEditModal",true);
  setTimeout(()=>{
    $id("editOrderQtyInput")?.focus();
    $id("editOrderQtyInput")?.select();
  },50);
}
function onModalOrderDateChange(){
  const code=$id("editOrderCode").value;
  const newOrderDate=$id("editOrderDateModalInput").value;
  const ltDays=getProductLeadTimeByCode(code);
  if(newOrderDate){
    $id("editOrderEtaModalInput").value=calcEtaFromOrderDate(newOrderDate,ltDays);
    const batchInp=$id("editOrderBatchSeqInput");
    if(batchInp&&$id("editOrderMode")?.value==="ADD"&&batchInp.dataset.auto==="1"){
      const autoLabel=computeNextBatchSeqLabel(code,newOrderDate);
      batchInp.value=autoLabel;
      $id("orderEditModalTitle").textContent=`동일 품목 추가 발주 등록 (${autoLabel})`;
      const memoEl=$id("editOrderMemoInput");
      if(memoEl&&/^\d{2}년\s*\d+차\s*발주분$/.test(memoEl.value.trim()))memoEl.value=`${autoLabel} 발주분`;
    }
  }
}
function closeOrderEditModal(){setModalOpen("orderEditModal",false);}
function onEditModalOrderQtyChange(inputEl){
  if(!inputEl)return;
  const code=$id("editOrderCode")?.value||"";
  const rawVal=parseInt(inputEl.value,10)||0;
  if(rawVal>0){
    const masterUnit=getProductMasterUnitByCode(code);
    const rounded=roundUpToMasterBox(rawVal,masterUnit);
    if(rounded!==rawVal){
      inputEl.value=rounded;
      showToast(`마스터 입수량(${masterUnit}개) 기준에 맞춰 ${rawVal.toLocaleString()}개 → ${rounded.toLocaleString()}개(${Math.round(rounded/masterUnit)}박스)로 자동 올림되었습니다.`,"info");
    }
  }
}
