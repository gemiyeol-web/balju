function onSettingChange() {
    const safetyDays = parseInt($id('safetyDaysInput').value, 10) || 0;
    const avgPeriod = $id('avgPeriodSelect').value;
    const recFormula = $id('recFormulaSelect').value;
    const outUploadMode = $id('outUploadMode').value==='ADD_SUM'?'ADD_SUM':'MERGE_MONTH';
    const selectedYear = $id('yearSelect').value;
    SafeStorage.set(STORAGE_KEY_SETTINGS, {
      safetyDays,
      avgPeriod,
      recFormula,
      outUploadMode,
      selectedYear,
      isMonthlyExpanded
    });
    recalculateAll();
  }
  function toggleMonthlyColumns() {
    isMonthlyExpanded = !isMonthlyExpanded;
    updateMonthlyColumnsUI();
    onSettingChange();
  }
  function updateMonthlyColumnsUI() {
    const thIcon = $id('thToggleIcon');
    if (thIcon) {
      if (isMonthlyExpanded) {
        thIcon.textContent = '−';
        thIcon.className = 'inline-flex items-center justify-center w-4 h-4 rounded bg-slate-700 text-white text-[10px] font-black leading-none';
      } else {
        thIcon.textContent = '+';
        thIcon.className = 'inline-flex items-center justify-center w-4 h-4 rounded bg-blue-600 text-white text-[10px] font-black leading-none';
      }
    }
    document.querySelectorAll('#inventoryTableHead .col-monthly').forEach(th => {
      if (isMonthlyExpanded) th.classList.remove('hidden');
      else th.classList.add('hidden');
    });
  }
  function setBaseDateToday() {
    const todayIso = localDateIso();
    $id('baseDateInput').value = todayIso;
    const yyyy = todayIso.substring(0, 4);
    syncYearSelectOptions(yyyy);
    onSettingChange();
    showToast(`기준일이 오늘(${todayIso})로 변경되었습니다.`, 'info');
  }
  function getSavedOrders() {
    const rawMap = SafeStorage.get(STORAGE_KEY_ORDERS, {});
    const normalized = {};
    Object.keys(rawMap || {}).forEach(code => {
      normalized[code] = normalizeOrderRecord(rawMap[code], '', 90);
    });
    return normalized;
  }
  const pendingOrderDrafts = {};
  const pendingStockDrafts = {};

  function updatePendingDraftBadge() {
    const codes = new Set([
      ...Object.keys(pendingOrderDrafts),
      ...Object.keys(pendingStockDrafts),

    ]);
    const cnt = codes.size;
    const badge = $id('pendingDraftCountBadge');
    const discardBtn = $id('btnDiscardAllDrafts');
    if (badge) {
      if (cnt > 0) {
        badge.textContent = `${cnt}건 대기`;
        badge.classList.remove('hidden');
        if (discardBtn) discardBtn.classList.remove('hidden');
      } else {
        badge.classList.add('hidden');
        if (discardBtn) discardBtn.classList.add('hidden');
      }
    }
  }
  function discardAllPendingDrafts() {
    Object.keys(pendingOrderDrafts).forEach(k => delete pendingOrderDrafts[k]);
    Object.keys(pendingStockDrafts).forEach(k => delete pendingStockDrafts[k]);

    updatePendingDraftBadge();
    renderTable();
    showToast('입력 중이던 미반영 값을 원래대로 되돌렸습니다.', 'info');
  }
  function updateBatchTargetBadge() {
    const badge = $id('batchTargetBadge');
    if (!badge) return;
    if (selectedCodes.size > 0) {
      badge.textContent = `대상: 체크 품목 (${selectedCodes.size}건)`;
      badge.className = 'text-[11px] font-extrabold text-blue-800 bg-blue-50 border border-blue-300 px-2.5 py-1 rounded-md';
    } else {
      const filteredCnt = getFilteredRows().length;
      badge.textContent = `대상: 조회 전체 (${filteredCnt}건)`;
      badge.className = 'text-[11px] font-bold text-slate-600 bg-white border border-slate-300 px-2.5 py-1 rounded-md';
    }
  }
  function openColumnBatchModal(mode) {
    const sel = $id('batchFieldSelect');
    if (sel && mode) sel.value = mode;
    onBatchFieldSelectChange();
    const targets = getBatchTargetRows();
    const targetDescEl = $id('colBatchModalTargetDesc');
    if (targetDescEl) {
      targetDescEl.textContent = selectedCodes.size > 0
        ? `적용 대상: 체크박스로 선택된 ${targets.length}개 품목`
        : `적용 대상: 현재 화면에 조회된 ${targets.length}개 품목 전체`;
    }
    const batchDateEl = $id('batchOrderDateInput');
    if (batchDateEl && !batchDateEl.value) { batchDateEl.value = getBaseDateStr(); }
    setModalOpen('columnBatchModal', true);
    setTimeout(() => {
      const numWrap = $id('batchNumberWrap');
      if (numWrap && !numWrap.classList.contains('hidden')) {
        $id('batchNumberInput')?.focus();
        $id('batchNumberInput')?.select();
      }
    }, 50);
  }
  function closeColumnBatchModal() { setModalOpen('columnBatchModal', false); }
  function confirmColumnBatchModal() {
    closeColumnBatchModal();
    executeUnifiedBatchChange();
  }
  function onBatchFieldSelectChange() {
    const mode = $id('batchFieldSelect')?.value || 'STOCK_QTY';
    const numWrap = $id('batchNumberWrap');
    const numInput = $id('batchNumberInput');
    const numUnit = $id('batchNumberUnit');
    const dateWrap = $id('batchDateWrap');
    const titleEl = $id('colBatchModalTitle');
    const helpEl = $id('colBatchHelpText');
    const titles = {
      STOCK_QTY: '잘넷 재고(개) 일괄 변경',
      ORDER_QTY: '발주 수량(개) 일괄 변경',
      REC_TO_ORDER: '추천수량(낱개) → 발주 수량 일괄 반영',
      BOX_MULTIPLE: '마스터박스 배수(올림) 발주 일괄 변환',
      LEAD_TIME: '리드타임(일) 일괄 변경',
      ORDER_DATE: '발주일자(+입고예정일 자동) 일괄 변경',
      ETA_DATE: '입고예정일 직접 일괄 변경'
    };
    const helps = {
      STOCK_QTY: '선택(또는 현재 조회)된 품목들의 잘넷 현재고 수량을 입력한 수량으로 일괄 변경합니다.',
      ORDER_QTY: '선택(또는 현재 조회)된 품목들의 발주 수량을 일괄 변경합니다. (0 입력 시 발주 취소)',
      REC_TO_ORDER: '발주 필요 품목들의 추천발주 수량(낱개)을 그대로 발주 수량(개)에 일괄 등록합니다.',
      BOX_MULTIPLE: '추천발주(또는 현재 발주) 수량을 각 품목의 마스터박스 입수량 배수로 올림하여 일괄 등록합니다.',
      LEAD_TIME: '선택(또는 현재 조회)된 품목들의 리드타임(일)을 일괄 변경하고 입고예정일을 자동 재계산합니다.',
      ORDER_DATE: '발주일자를 일괄 변경하며, 각 품목별 리드타임을 더한 입고예정일이 자동 계산됩니다.',
      ETA_DATE: '발주 진행 중인 품목들의 입고예정일을 지정한 날짜로 일괄 변경합니다.'
    };
    if (titleEl) titleEl.textContent = titles[mode] || '컬럼 일괄 변경';
    if (helpEl) helpEl.textContent = helps[mode] || '';
    const isNum = mode === 'STOCK_QTY' || mode === 'ORDER_QTY' || mode === 'LEAD_TIME';
    const isDate = mode === 'ORDER_DATE' || mode === 'ETA_DATE';
    setModalOpen('batchNumberWrap', isNum);
    setModalOpen('batchDateWrap', isDate);
    if (isNum) {
      numInput.min = mode === 'LEAD_TIME' ? '1' : '0';
      numInput.value = mode === 'LEAD_TIME' ? '90' : '0';
      numUnit.textContent = mode === 'LEAD_TIME' ? '일' : '개';
    }
  }
  function executeUnifiedBatchChange() {
    const mode = $id('batchFieldSelect')?.value || 'STOCK_QTY';
    if (mode === 'STOCK_QTY') {
      batchChangeStockQty();
    } else if (mode === 'ORDER_QTY') {
      batchChangeOrderQtyDirect();
    } else if (mode === 'REC_TO_ORDER') {
      batchConvertSelectedRecToOrder(false);
    } else if (mode === 'BOX_MULTIPLE') {
      batchConvertSelectedRecToOrder(true);
    } else if (mode === 'LEAD_TIME') {
      batchConvertLeadTime();
    } else if (mode === 'ORDER_DATE') {
      batchConvertOrderDate();
    } else if (mode === 'ETA_DATE') { batchConvertEtaDateDirect(); }
  }
  function batchChangeStockQty() {
    const val = Math.max(0, parseInt($id('batchNumberInput')?.value, 10) || 0);
    const targets = getBatchTargetRows();
    if (targets.length === 0) {
      showToast('변경할 대상 품목이 없습니다.', 'warning');
      return;
    }
    const targetDesc = selectedCodes.size > 0 ? `체크 선택된 ${targets.length}개 품목` : `현재 조회된 ${targets.length}개 품목`;
    openConfirmModal(
      '잘넷 재고(개) 일괄 변경',
      `${targetDesc}의 잘넷 재고 수량을 모두 [${val.toLocaleString()}개]로 일괄 변경하시겠습니까?`,
      () => {
        if (!savedStockState.items) savedStockState.items = [];
        targets.forEach(r => {
          const nameKey = cleanKey(r.name);
          const existing = savedStockState.items.find(it => (r.code && it.code === r.code) || (nameKey && cleanKey(it.name) === nameKey));
          if (existing) {
            existing.stock_gj = val;
          } else {
            savedStockState.items.push({ code: r.code, name: r.name, spec: r.spec || '-', manufacturer: r.manufacturer || '', stock_gj: val });
          }
          delete pendingStockDrafts[r.code];
        });
        savedStockState.updatedAt = formatNowStr() + ' (일괄변경)';
        SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
        updatePendingDraftBadge();
        rebuildFromSavedData();
        showToast(`${targets.length}개 품목의 잘넷 재고가 ${val.toLocaleString()}개로 일괄 변경되었습니다.`, 'success');
      }
    );
  }
  function batchChangeOrderQtyDirect() {
    const val = Math.max(0, parseInt($id('batchNumberInput')?.value, 10) || 0);
    const targets = getBatchTargetRows();
    if (targets.length === 0) {
      showToast('변경할 대상 품목이 없습니다.', 'warning');
      return;
    }
    const targetDesc = selectedCodes.size > 0 ? `체크 선택된 ${targets.length}개 품목` : `현재 조회된 ${targets.length}개 품목`;
    openConfirmModal(
      '발주 수량(개) 일괄 변경 (마스터 입수량 기준 자동 올림)',
      `${targetDesc}의 발주 수량을 기준값 [${val.toLocaleString()}개]로 일괄 변경하시겠습니까?\n(${val > 0 ? '각 품목의 마스터 입수량 배수에 맞춰 자동 올림되며, 발주일자와 입고예정일이 부여되어 발주 현황판에 등록됩니다.' : '0개로 변경 시 발주 현황판에서 제외됩니다.'})`,
      () => {
        const saved = getSavedOrders();
        const defaultOrderDate = getBaseDateStr();
        const nextBatch = makeBatchLookup();
        let roundedCnt = 0;
        targets.forEach(r => {
          if (val > 0) {
            const masterUnit = getProductMasterUnitByCode(r.code, r);
            const adjQty = roundUpToMasterBox(val, masterUnit);
            if (adjQty !== val) roundedCnt++;
            const cur = normalizeOrderRecord(saved[r.code], defaultOrderDate, r.leadTimeDays);
            const oDate = cur.orderDate || defaultOrderDate;
            const eDate = calcEtaFromOrderDate(oDate, r.leadTimeDays);
            const memo = cur.memo || '';
            saved[r.code] = normalizeOrderRecord({
              entries: [{ id: cur.entries[0]?.id || `ORD_1_${Date.now()}`, batchSeqLabel: cur.entries[0]?.batchSeqLabel || nextBatch(r.code,oDate), qty: adjQty, orderDate: oDate, etaDate: eDate, memo }]
            }, defaultOrderDate, r.leadTimeDays);
          } else {
            saved[r.code] = { qty: 0, orderDate: '', etaDate: '', memo: '', entries: [] };
          }
          delete pendingOrderDrafts[r.code];
        });
        SafeStorage.set(STORAGE_KEY_ORDERS, saved);
        updatePendingDraftBadge();
        recalculateAll();
        showToast(
          roundedCnt > 0
            ? `${targets.length}개 품목 발주 수량이 각 마스터 입수량 배수로 올림 반영되었습니다.`
            : `${targets.length}개 품목의 발주 수량이 일괄 변경되었습니다.`,
          'success'
        );
      }
    );
  }
  function batchConvertEtaDateDirect() {
    const newEta = $id('batchOrderDateInput')?.value;
    if (!newEta) {
      showToast('일괄 적용할 입고예정일을 선택해 주세요.', 'warning');
      return;
    }
    let targets = selectedCodes.size > 0
      ? getFilteredRows().filter(r => selectedCodes.has(r.code))
      : calculatedRows.filter(r => r.inTransitQty > 0);
    if (targets.length === 0) {
      showToast('입고예정일을 일괄 변경할 품목을 체크하거나 발주중 품목이 있는지 확인해 주세요.', 'warning');
      return;
    }
    openConfirmModal(
      '입고예정일 직접 일괄 변경',
      `대상 품목 ${targets.length}건의 입고예정일을 [${newEta}]로 일괄 변경하시겠습니까?`,
      () => {
        const saved = getSavedOrders();
        const defaultOrderDate = getBaseDateStr();
        const nextBatch = makeBatchLookup();
        targets.forEach(r => {
          const cur = normalizeOrderRecord(saved[r.code], defaultOrderDate, r.leadTimeDays);
          if (cur.entries.length > 0) {
            cur.entries.forEach(e => { e.etaDate = newEta; });
            saved[r.code] = normalizeOrderRecord({ entries: cur.entries }, defaultOrderDate, r.leadTimeDays);
          } else {
            const q = r.inTransitQty || r.recOrderPcs || 0;
            if (q > 0) {
              saved[r.code] = normalizeOrderRecord({
                entries: [{ id: `ORD_1_${Date.now()}`, batchSeqLabel: nextBatch(r.code,defaultOrderDate), qty: q, orderDate: defaultOrderDate, etaDate: newEta, memo: '' }]
              }, defaultOrderDate, r.leadTimeDays);
            }
          }
          delete pendingOrderDrafts[r.code];
        });
        SafeStorage.set(STORAGE_KEY_ORDERS, saved);
        updatePendingDraftBadge();
        recalculateAll();
        showToast(`${targets.length}개 품목의 입고예정일이 ${newEta}로 일괄 변경되었습니다.`, 'success');
      }
    );
  }






  