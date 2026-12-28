function savePhHistoryRecord() {
    const editId = $id('phEditHistoryId').value;
    const status = $id('phInputStatus').value || 'RECEIVED';
    const _phOrderDateVal=$id('phInputOrderDate')?.value||getBaseDateStr();
    const batchSeqLabel=formatBatchSeqLabel(($id('phInputBatchSeq')?.value||'').trim()||computeNextBatchSeqLabel(currentHistoryModalCode,_phOrderDateVal),_phOrderDateVal,1);
    const qty = Math.max(1, parseInt($id('phInputQty').value, 10) || 0);
    const orderDate = $id('phInputOrderDate').value;
    const etaDate = $id('phInputEtaDate').value;
    const receivedDate = status === 'RECEIVED' ? $id('phInputReceivedDate').value : '';
    const memo = $id('phInputMemo').value.trim();
    const historyList = getSavedOrderHistory();
    const existing = editId ? historyList.find(h => h.id === editId) : null;
    const targetCode = currentHistoryModalCode || (existing ? existing.code : '');
    if (!targetCode) {
      showToast('상단 [🔎 조회 품목 전환] 드롭다운에서 기록할 품목을 먼저 선택해 주세요.', 'warning');
      return;
    }
    const snap = getProductInfoSnapshot(targetCode);
    const masterUnit = getProductMasterUnitByCode(targetCode);
    const finalQty = status === 'ACTIVE' ? roundUpToMasterBox(qty, masterUnit) : qty;
    const finalEta = etaDate || (orderDate ? calcEtaFromOrderDate(orderDate, snap.plannedLeadTimeDays) : '');
    const actualDays = (status === 'RECEIVED' && orderDate && receivedDate)
      ? calcDaysBetweenDates(orderDate, receivedDate)
      : null;
    if (existing) {
      existing.status = status;
      existing.batchSeqLabel = batchSeqLabel;
      existing.qty = finalQty;
      existing.orderDate = orderDate;
      existing.etaDate = finalEta;
      existing.receivedDate = receivedDate;
      existing.actualLeadTimeDays = actualDays;
      existing.memo = memo;
      existing.updatedAt = formatNowStr();
      if (existing.entryId) {
        const savedOrders = getSavedOrders();
        const cur = normalizeOrderRecord(savedOrders[targetCode], orderDate, snap.plannedLeadTimeDays);
        if (status === 'ACTIVE') {
          const eIdx = cur.entries.findIndex(e => e.id === existing.entryId);
          if (eIdx > -1) {
            cur.entries[eIdx] = { ...cur.entries[eIdx], qty: finalQty, orderDate, etaDate: finalEta, memo };
          } else {
            cur.entries.push({ id: existing.entryId, qty: finalQty, orderDate, etaDate: finalEta, memo });
          }
        } else {
          cur.entries = cur.entries.filter(e => e.id !== existing.entryId);
        }
        savedOrders[targetCode] = normalizeOrderRecord({ entries: cur.entries }, orderDate, snap.plannedLeadTimeDays);
        SafeStorage.set(STORAGE_KEY_ORDERS, savedOrders);
      }
      showToast(`[${snap.name}] 발주이력이 수정되었습니다.`, 'success');
    } else {
      const newEntryId = `ORD_HIST_${Date.now()}`;
      historyList.unshift({
        id: `HIST_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        entryId: newEntryId,
        code: snap.code,
        name: snap.name,
        manufacturer: snap.manufacturer,
        spec: snap.spec,
        manager: snap.manager,
        batchSeqLabel,
        qty: finalQty,
        orderDate,
        etaDate: finalEta,
        receivedDate,
        status,
        plannedLeadTimeDays: snap.plannedLeadTimeDays,
        actualLeadTimeDays: actualDays,
        memo,
        updatedAt: formatNowStr()
      });
      if (status === 'ACTIVE') {
        const savedOrders = getSavedOrders();
        const cur = normalizeOrderRecord(savedOrders[targetCode], orderDate, snap.plannedLeadTimeDays);
        cur.entries.push({ id: newEntryId, qty: finalQty, orderDate, etaDate: finalEta, memo });
        savedOrders[targetCode] = normalizeOrderRecord({ entries: cur.entries }, orderDate, snap.plannedLeadTimeDays);
        SafeStorage.set(STORAGE_KEY_ORDERS, savedOrders);
      }
      showToast(`[${snap.name}] 발주이력이 추가되었습니다.`, 'success');
    }
    saveOrderHistory(historyList);
    resetPhHistoryForm();
    recalculateAll();
    renderProductHistoryModal();
  }
  function deletePhHistoryRecord(histId) {
    const historyList = getSavedOrderHistory();
    const target = historyList.find(h => h.id === histId);
    if (!target) return;
    openConfirmModal(
      '발주이력 삭제 확인',
      `[${target.name}] ${target.orderDate || ''} 발주 기록(${(target.qty || 0).toLocaleString()}개)을 이력에서 삭제하시겠습니까?`,
      () => {
        const nextList = historyList.filter(h => h.id !== histId);
        saveOrderHistory(nextList);
        if (target.status === 'ACTIVE' && target.entryId && target.code) {
          const savedOrders = getSavedOrders();
          const cur = normalizeOrderRecord(savedOrders[target.code], '', 90);
          cur.entries = cur.entries.filter(e => e.id !== target.entryId);
          savedOrders[target.code] = normalizeOrderRecord({ entries: cur.entries }, '', 90);
          SafeStorage.set(STORAGE_KEY_ORDERS, savedOrders);
        }
        recalculateAll();
        if (!$id('productHistoryModal').classList.contains('hidden')) { renderProductHistoryModal(); }
        showToast('선택한 발주이력이 삭제되었습니다.', 'info');
      }
    );
  }
  function exportOrderHistoryExcel(filterCode = '') {
    syncActiveOrdersToHistory();
    const historyList = getSavedOrderHistory().filter(h => !filterCode || h.code === filterCode);
    if (historyList.length === 0) {
      showToast('다운로드할 발주이력 데이터가 없습니다.', 'warning');
      return;
    }
    const statusLabelMap = { RECEIVED: '입고완료', ACTIVE: '발주진행중', CANCELED: '발주취소' };
    const rows = historyList.map((h, i) => ({
      'No': i + 1,
      '품목코드': h.code,
      '제조사': h.manufacturer || '-',
      '품목명': h.name,
      '규격': h.spec || '-',
      '발주차수':formatBatchSeqLabel(h.batchSeqLabel,h.orderDate,1),
      '담당자': h.manager || '-',
      '발주상태': statusLabelMap[h.status] || h.status,
      '발주수량(개)': h.qty || 0,
      '발주일자': h.orderDate || '-',
      '입고예정일': h.etaDate || '-',
      '실제입고일': h.receivedDate || '-',
      '설정리드타임(일)': h.plannedLeadTimeDays || 90,
      '실제소요일수(일)': h.actualLeadTimeDays !== null && h.actualLeadTimeDays !== undefined ? h.actualLeadTimeDays : '-',
      '리드타임편차(일)': (h.actualLeadTimeDays !== null && h.actualLeadTimeDays !== undefined) ? (h.actualLeadTimeDays - (h.plannedLeadTimeDays || 90)) : '-',
      '비고(메모)': h.memo || '',
      '기록일시': h.updatedAt || ''
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '발주및입고이력');
    const todayStr = ($id('baseDateInput').value || '2026-10-16').replace(/-/g, '');
    const suffix = filterCode ? `_${filterCode}` : '_전체';
    XLSX.writeFile(wb, `제품별_발주및입고이력${suffix}_${todayStr}.xlsx`);
    showToast('발주·입고 이력 엑셀 파일이 다운로드되었습니다.', 'success');
  }
  function populateDropdownFilters() {
    const mgrSelect = $id('managerSelect');
    const curMgr = mgrSelect.value;
    const managers = Array.from(new Set(itemsData.map(i => i.manager || '미지정'))).sort();
    mgrSelect.innerHTML = '<option value="ALL">전체 담당자</option>' +
      managers.map(m => `<option value="${m}">${m}</option>`).join('');
    if (managers.includes(curMgr)) mgrSelect.value = curMgr;
    const mfgSelect = $id('manufacturerSelect');
    const curMfg = mfgSelect.value;
    const manufacturers = Array.from(new Set(itemsData.map(i => i.manufacturer || '미지정'))).sort();
    mfgSelect.innerHTML = '<option value="ALL">전체 제조사</option>' +
      manufacturers.map(m => `<option value="${m}">${m}</option>`).join('');
    if (manufacturers.includes(curMfg)) mfgSelect.value = curMfg;
  }
  function clearSearchInput() {
    const input = $id('searchInput');
    if (input) {
      input.value = '';
      renderTable();
    }
  }
  function resetAllTableFilters() {
    setFormValues({ manufacturerSelect: 'ALL', managerSelect: 'ALL', searchInput: '' });
    selectedCodes.clear();
    if ($id('checkAll')) $id('checkAll').checked = false;
    updateKpiAndActiveOrders();
    setStatusFilter('ALL');
    showToast('모든 필터(상태·제조사·담당자·검색어)가 초기 상태로 재설정되었습니다.', 'info');
  }
  function openProductOrderDetailModal(code) {
    if (!code) return;
    currentOrderDetailModalCode = code;
    renderProductOrderDetailModal();
    setModalOpen('productOrderDetailModal', true);
  }
  function closeProductOrderDetailModal() { setModalOpen('productOrderDetailModal', false); }
  function onPodUnmanagedToggle(checked) {
    if (!currentOrderDetailModalCode) return;
    toggleOrderUnmanaged(currentOrderDetailModalCode, checked, true);
  }
  function renderProductOrderDetailModal() {
    const code = currentOrderDetailModalCode;
    if (!code) return;
    const r = findProductByCode(code);
    if (!r) return;
    const titleEl = $id('podModalTitle');
    const subEl = $id('podModalSub');
    if (titleEl) {
      titleEl.innerHTML = `[${r.code}] ${r.name} <span class="text-xs font-normal text-slate-500">(${r.manufacturer || '미지정'} · 규격 ${r.spec || '-'} · 담당 ${r.manager || '미지정'})</span>`;
    }
    if (subEl) {
      subEl.textContent = `이너/마스터 입수량: ${r.inner || 0} / ${r.master || 1} | 바코드: ${r.barcode || '-'} | 일평균 출고: ${(r.dailySales || 0).toFixed(1)}개`;
    }
    const entries = (r.orderEntries && r.orderEntries.length > 0) ? r.orderEntries : [];
    $id('podKpiStock').textContent = `${(r.stock_gj || 0).toLocaleString()}개`;
    $id('podKpiTransit').textContent = `${(r.inTransitQty || 0).toLocaleString()}개 (${entries.length}건)`;
    $id('podKpiAvail').textContent = `${(r.totalAvailable || 0).toLocaleString()}개`;
    $id('podKpiLeadTarget').textContent = `${r.leadTimeDays || 90}일 / ${(r.targetStock || 0).toLocaleString()}개`;
    $id('podKpiDepletion').textContent = `${r.depletionDateStr || '-'} (추천 ${(r.recOrderPcs || 0).toLocaleString()}개)`;
    const unmChk = $id('podUnmanagedCheckbox');
    if (unmChk) unmChk.checked = Boolean(r.isOrderUnmanaged);
    const btnAdd = $id('podBtnAddBatch');
    if (btnAdd) btnAdd.onclick = () => openAddOrderEntryModal(r.code);
    const btnHist = $id('podBtnOpenHistory');
    if (btnHist) btnHist.onclick = () => { closeProductOrderDetailModal(); openProductHistoryModal(r.code); };
    const btnEditItem = $id('podBtnEditItem');
    if (btnEditItem) btnEditItem.onclick = () => { openItemQuickEditModal(r.code); };
    const btnDelItem = $id('podBtnDeleteItem');
    if (btnDelItem) btnDelItem.onclick = () => { deleteItemFromTable(r.code); };
    const baseDateStr = getBaseDateStr();
    const baseDate = new Date(baseDateStr);
    const tbody = $id('podBatchTableBody');
    if (entries.length === 0) {
      tbody.innerHTML = `
        <tr>
          <td colspan="6" class="p-8 text-center text-slate-500 space-y-2">
            <div class="font-bold text-slate-700">현재 이 품목의 진행 중인 발주 내역(1차·2차 등)이 없습니다.</div>
            <div class="text-[11px] text-slate-400">상단 우측 <b>[추가 차수 발주 등록]</b> 버튼을 누르거나 메인 표의 발주중 수량 입력 후 엔터(Enter)를 누르면 등록됩니다.</div>
          </td>
        </tr>
      `;
      return;
    }
    tbody.innerHTML = entries.map((ent, idx) => {
      const bSeq = idx + 1;
      const { ddayStr, isDelayed } = calcDdayInfo(ent.etaDate, ent.qty, baseDate);
      const ddayBadge = ddayStr !== '-' ? `<span class="ml-1 px-1.5 py-0.5 rounded ${isDelayed ? 'bg-red-600 text-white' : 'bg-indigo-100 text-indigo-800 border border-indigo-200'} text-[10px] font-bold">${ddayStr}</span>` : '';
      return `
        <tr class="hover:bg-indigo-50/40 transition whitespace-nowrap">
          <td class="p-3 text-center bg-indigo-50/30">
            <span class="inline-block bg-indigo-100 text-indigo-900 border border-indigo-300 font-extrabold px-2.5 py-0.5 rounded-md text-xs">${escapeHtml(formatBatchSeqLabel(ent.batchSeqLabel,ent.orderDate,bSeq))}</span>
          </td>
          <td class="p-3 text-right font-extrabold text-indigo-950 text-sm">${(ent.qty || 0).toLocaleString()}개</td>
          <td class="p-3 text-center font-semibold text-slate-700">${ent.orderDate || '-'}</td>
          <td class="p-3 text-center font-semibold text-slate-800 whitespace-nowrap">${ent.etaDate || '미지정'} ${ddayBadge}</td>
          <td class="p-3 text-slate-700">${ent.memo ? `<span class="bg-yellow-50 text-yellow-950 border border-yellow-300 px-2 py-0.5 rounded font-semibold">📝 ${escapeHtml(ent.memo)}</span>` : '<span class="text-slate-300">-</span>'}</td>
          <td class="p-3 text-center space-x-1">
            <button type="button" onclick="openOrderEditModal('${r.code}', '${ent.id}', false)" class="px-2.5 py-1 rounded bg-blue-600 hover:bg-blue-700 text-white font-bold text-[11px] transition">✏️ 수정</button>
            <button type="button" onclick="openOrderMemoModal('${r.code}', '${ent.id}')" class="px-2.5 py-1 rounded bg-amber-500 hover:bg-amber-600 text-white font-bold text-[11px] transition">📝 비고</button>
            <button type="button" onclick="markOrderReceived('${r.code}', '${ent.id}')" class="px-2.5 py-1 rounded bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-[11px] transition">입고완료</button>
            <button type="button" onclick="cancelOrderEntry('${r.code}', '${ent.id}')" class="px-2.5 py-1 rounded bg-slate-200 hover:bg-red-600 text-slate-700 hover:text-white font-bold text-[11px] transition">취소</button>
          </td>
        </tr>
      `;
    }).join('');
  }
  