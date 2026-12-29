function saveOrderEditModal(){
  const code=$id("editOrderCode").value;
  const entryId=$id("editOrderEntryId").value;
  const mode=$id("editOrderMode").value;
  const rawQty=Math.max(0,parseInt($id("editOrderQtyInput").value,10)||0);
  const orderDate=$id("editOrderDateModalInput").value;
  const etaDate=$id("editOrderEtaModalInput").value;
  const memo=$id("editOrderMemoInput").value.trim();
  const rawBatchSeq=($id("editOrderBatchSeqInput")?.value||"").trim();
  if(rawQty<=0){
    showToast("발주 수량은 1개 이상 입력해 주세요. (발주 취소는 관리의 취소 버튼을 이용해 주세요)","warning");
    return;
  }
  const masterUnit=getProductMasterUnitByCode(code);
  const qty=roundUpToMasterBox(rawQty,masterUnit);
  const saved=getSavedOrders();
  const ltDays=getProductLeadTimeByCode(code);
  const defaultOrderDate=getBaseDateStr();
  const cur=normalizeOrderRecord(saved[code],defaultOrderDate,ltDays);
  const finalOrderDate=orderDate||defaultOrderDate;
  const finalEtaDate=etaDate||calcEtaFromOrderDate(finalOrderDate,ltDays);
  if(mode==="ADD"){
    const batchSeqLabel=formatBatchSeqLabel(rawBatchSeq||computeNextBatchSeqLabel(code,finalOrderDate),finalOrderDate,cur.entries.length+1);
    cur.entries.push({id:entryId||`ORD_${cur.entries.length+1}_${Date.now()}`,qty,orderDate:finalOrderDate,etaDate:finalEtaDate,memo,batchSeqLabel});
    showToast(`[${code}] ${batchSeqLabel}(${qty.toLocaleString()}개)가 추가 등록되었습니다.`,"success");
  }else{
    const idx=cur.entries.findIndex(e=>e.id===entryId);
    const targetIdx=idx>-1?idx:0;
    if(cur.entries.length>0){
      const prev=cur.entries[targetIdx];
      const batchSeqLabel=formatBatchSeqLabel(rawBatchSeq||prev.batchSeqLabel,finalOrderDate,targetIdx+1);
      cur.entries[targetIdx]={...prev,qty,orderDate:finalOrderDate,etaDate:finalEtaDate,memo,batchSeqLabel};
    }
    showToast(`[${code}] 발주 내역(${rawBatchSeq||"차수"}) 및 비고가 수정되었습니다.`,"success");
  }
  saved[code]=normalizeOrderRecord({entries:cur.entries},defaultOrderDate,ltDays);
  SafeStorage.set(STORAGE_KEY_ORDERS,saved);
  delete pendingOrderDrafts[code];
  closeOrderEditModal();
  recalculateAll();
}
function cancelOrderEntry(code, entryId) {
    const saved = getSavedOrders();
    const ltDays = getProductLeadTimeByCode(code);
    const cur = normalizeOrderRecord(saved[code], '', ltDays);
    const target = cur.entries.find(e => e.id === entryId) || cur.entries[0];
    if (!target) return;
    openConfirmModal(
      '발주 차수 취소 확인',
      `[${code}] 해당 발주 건(${target.qty.toLocaleString()}개${target.memo ? ' · ' + target.memo : ''})을 취소하시겠습니까?\n(취소 내역은 발주이력 탭에 기록됩니다)`,
      () => {
        recordOrderHistoryTransition(code, target, 'CANCELED', '');
        const remaining = entryId ? cur.entries.filter(e => e.id !== entryId) : [];
        saved[code] = normalizeOrderRecord({ entries: remaining }, '', ltDays);
        SafeStorage.set(STORAGE_KEY_ORDERS, saved);
        delete pendingOrderDrafts[code];
        recalculateAll();
        showToast(`[${code}] 선택하신 발주 건이 취소 처리(이력 보관)되었습니다.`, 'info');
      }
    );
  }
  function updateDirectStock(code, value) {
    const newStock = Math.max(0, parseInt(value, 10) || 0);
    const row = itemsData.find(i => i.code === code);
    const nameKey = row ? cleanKey(row.name) : '';
    if (!savedStockState.items) savedStockState.items = [];
    const existing = savedStockState.items.find(it => (code && it.code === code) || (nameKey && cleanKey(it.name) === nameKey));
    if (existing) {
      existing.stock_gj = newStock;
    } else if (row) {
      savedStockState.items.push({
        code: row.code,
        name: row.name,
        spec: row.spec || '-',
        manufacturer: row.manufacturer || '',
        stock_gj: newStock
      });
    }
    savedStockState.updatedAt = formatNowStr() + ' (수동수정)';
    SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
    rebuildFromSavedData();
    showToast(`[${code}] 잘넷 재고가 ${newStock.toLocaleString()}개로 수정되었습니다.`, 'success');
  }
  function applyRecommendedOrder(code, recPcs) {
    if (!recPcs || recPcs <= 0) return;
    const masterUnit = getProductMasterUnitByCode(code);
    recPcs = roundUpToMasterBox(recPcs, masterUnit);
    const saved = getSavedOrders();
    const todayStr = getBaseDateStr();
    const ltDays = getProductLeadTimeByCode(code);
    const cur = normalizeOrderRecord(saved[code], todayStr, ltDays);
    const orderDateToUse = cur.orderDate || todayStr;
    const eta = calcEtaFromOrderDate(orderDateToUse, ltDays);
    const memo = cur.entries[0]?.memo || '';
    saved[code] = normalizeOrderRecord({
      entries: [{
        id: cur.entries[0]?.id || `ORD_1_${Date.now()}`,
        batchSeqLabel: cur.entries[0]?.batchSeqLabel || computeNextBatchSeqLabel(code,orderDateToUse),
        qty: recPcs,
        orderDate: orderDateToUse,
        etaDate: eta,
        memo
      }]
    }, todayStr, ltDays);
    SafeStorage.set(STORAGE_KEY_ORDERS, saved);
    delete pendingOrderDrafts[code];
    recalculateAll();
    showToast(`[${code}] 발주 수량(개)이 추천수량 ${recPcs.toLocaleString()}개로 변경 반영되었습니다.`, 'success');
  }
  function applyAllUrgentRecommendations() {
    const urgentRows = getFilteredRows().filter(r => r.statusKey === 'URGENT' && r.recOrderPcs > 0);
    if (urgentRows.length === 0) {
      showToast('현재 화면에서 발주 반영할 발주 필요 품목이 없습니다.', 'warning');
      return;
    }
    openConfirmModal(
      '발주 필요 품목 추천수량 일괄 발주반영',
      `현재 조회된 발주 필요 품목 ${urgentRows.length}건의 추천발주 수량(개)으로 발주 수량(개)을 일괄 변경하시겠습니까?`,
      () => {
        const saved = getSavedOrders();
        const todayStr = getBaseDateStr();
        const nextBatch = makeBatchLookup();
        urgentRows.forEach(r => {
          const cur = normalizeOrderRecord(saved[r.code], todayStr, r.leadTimeDays);
          const orderDateToUse = cur.orderDate || todayStr;
          const eta = calcEtaFromOrderDate(orderDateToUse, r.leadTimeDays);
          saved[r.code] = normalizeOrderRecord({
            entries: [{
              id: cur.entries[0]?.id || `ORD_1_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
              batchSeqLabel: cur.entries[0]?.batchSeqLabel || nextBatch(r.code,orderDateToUse),
              qty: r.recOrderPcs,
              orderDate: orderDateToUse,
              etaDate: eta,
              memo: cur.entries[0]?.memo || ''
            }]
          }, todayStr, r.leadTimeDays);
          delete pendingOrderDrafts[r.code];
        });
        SafeStorage.set(STORAGE_KEY_ORDERS, saved);
        recalculateAll();
        showToast(`발주 필요 품목 ${urgentRows.length}건의 발주 수량(개)이 추천수량으로 반영되었습니다.`, 'success');
      }
    );
  }
  function markOrderReceived(code, entryId) {
    const saved = getSavedOrders();
    const ltDays = getProductLeadTimeByCode(code);
    const cur = normalizeOrderRecord(saved[code], '', ltDays);
    if (cur.entries.length === 0) return;
    const targetEntry = entryId ? cur.entries.find(e => e.id === entryId) : cur.entries[0];
    if (!targetEntry) return;
    const qty = targetEntry.qty;
    const seqIdx = cur.entries.indexOf(targetEntry) + 1;
    const recvDateStr = getBaseDateStr();
    openConfirmModal(
      '입고 완료 반영 및 발주이력 기록 확인',
      `[${code}] ${formatBatchSeqLabel(targetEntry.batchSeqLabel,targetEntry.orderDate,seqIdx)} 발주 수량 ${qty.toLocaleString()}개를 입고 완료 처리(현재 잘넷 재고 합산 및 [발주이력]에 입고일 ${recvDateStr} 자동 기록)하시겠습니까?`,
      () => {
        recordOrderHistoryTransition(code, targetEntry, 'RECEIVED', recvDateStr);
        const row = itemsData.find(i => i.code === code);
        const currentStock = row ? (row.stock_gj || 0) : 0;
        const remaining = cur.entries.filter(e => e.id !== targetEntry.id);
        saved[code] = normalizeOrderRecord({ entries: remaining }, '', ltDays);
        SafeStorage.set(STORAGE_KEY_ORDERS, saved);
        updateDirectStock(code, currentStock + qty);
        showToast(`[${code}] ${qty.toLocaleString()}개 입고 완료 및 발주이력에 기록되었습니다.`, 'success');
      }
    );
  }
  function resetLocalOrders() {
    openConfirmModal(
      '발주중 내역 초기화',
      '입력하신 모든 발주중 수량, 차수별 발주 내역 및 비고 기록을 초기화하시겠습니까?',
      () => {
        SafeStorage.remove(STORAGE_KEY_ORDERS);
        recalculateAll();
        showToast('발주중 내역이 모두 초기화되었습니다.', 'info');
      }
    );
  }
  function openMasterModal() { renderMasterModalTable(); setModalOpen('masterModal', true); }
  function closeMasterModal() { setModalOpen('masterModal', false); }
  function resetMasterForm() {
    setFormValues({
      editProdId: '', mInputCode: '', mInputManufacturer: '', mInputName: '', mInputSpec: '',
      mInputInner: '0', mInputMaster: '20', mInputLeadTime: '90', mInputBarcode: '', mInputManager: ''
    });
    $id('formModeTitle').textContent = '신규 취급 제품 추가';
    $id('btnSaveMaster').textContent = '신규 제품 저장하기';
  }
  function editMasterProduct(id) {
    const p = masterProducts.find(item => item.id === id);
    if (!p) return;
    setFormValues({
      editProdId: p.id, mInputCode: p.code || '', mInputManufacturer: p.manufacturer || '',
      mInputName: p.name || '', mInputSpec: p.spec || '', mInputInner: p.inner || 0,
      mInputMaster: p.master || 1, mInputLeadTime: resolveLeadTimeDays(p),
      mInputBarcode: p.barcode || '', mInputManager: p.manager || ''
    });
    syncMasterFormMfgColorPicker(p.manufacturer || '');
    $id('formModeTitle').textContent = `✏️ 제품 수정 중: ${p.name}`;
    $id('btnSaveMaster').textContent = '수정 내용 저장하기';
  }
  function saveMasterProduct() {
    const editId = $id('editProdId').value;
    const code = $id('mInputCode').value.trim() || `CUSTOM-${Date.now().toString().slice(-4)}`;
    const name = $id('mInputName').value.trim();
    const manufacturer = $id('mInputManufacturer').value.trim() || inferManufacturer(name, code);
    const pickedMfgColor = $id('mInputMfgColor')?.value;
    if (manufacturer && pickedMfgColor) setManufacturerColor(manufacturer, pickedMfgColor, false);
    const spec = $id('mInputSpec').value.trim() || '-';
    const inner = parseInt($id('mInputInner').value, 10) || 0;
    const master = Math.max(1, parseInt($id('mInputMaster').value, 10) || 1);
    const rawLt = parseInt($id('mInputLeadTime').value, 10);
    const leadTimeDays = rawLt > 0 ? rawLt : inferDefaultLeadTime(name, code, manufacturer);
    const barcode = $id('mInputBarcode').value.trim();
    const manager = $id('mInputManager').value.trim() || '미지정';
    if (!name) {
      showToast('한글품명을 입력해 주세요.', 'error');
      return;
    }
    const customMap = getSavedLeadTimes();
    customMap[code] = leadTimeDays;
    SafeStorage.set(STORAGE_KEY_LEADTIMES, customMap);
    if (editId) {
      const idx = masterProducts.findIndex(item => item.id === editId);
      if (idx > -1) {
        masterProducts[idx] = { ...masterProducts[idx], code, manufacturer, name, spec, inner, master, leadTimeDays, barcode, manager };
        showToast(`[${name}] 제품 정보 및 리드타임(${leadTimeDays}일)이 수정되었습니다.`, 'success');
      }
    } else {
      const newId = `P${String(masterProducts.length + 1).padStart(2, '0')}_${Date.now().toString().slice(-3)}`;
      masterProducts.push({
        id: newId,
        code, manufacturer, name, spec, inner, master, leadTimeDays, barcode, manager,
        stock_gj: 0,
        in_prod_list: true,
        sales: {}
      });
      showToast(`[${name}] 신규 제품이 등록되었습니다.`, 'success');
    }
    saveMasterProductsToStorage(masterProducts);
    resetMasterForm();
    renderMasterModalTable();
    rebuildFromSavedData();
  }
  