function recordOrderHistoryTransition(code, entry, newStatus, receivedDateStr = '') {
    if (!entry) return;
    const history = getSavedOrderHistory();
    const snap = getProductInfoSnapshot(code);
    const recvDate = newStatus === 'RECEIVED'
      ? (receivedDateStr || getBaseDateStr())
      : '';
    const actualDays = (newStatus === 'RECEIVED' && entry.orderDate && recvDate)
      ? calcDaysBetweenDates(entry.orderDate, recvDate)
      : null;
    const existing = history.find(h=>h.code===code && h.entryId===entry.id && entry.id)
      || history.find(h=>h.code===code && !h.entryId && h.status==='ACTIVE' && h.orderDate===entry.orderDate && h.qty===entry.qty);
    if (existing) {
      existing.status=newStatus;
      if(entry.batchSeqLabel)existing.batchSeqLabel=formatBatchSeqLabel(entry.batchSeqLabel,entry.orderDate||existing.orderDate,1);
      existing.qty = entry.qty;
      existing.orderDate = entry.orderDate || existing.orderDate || '';
      existing.etaDate = entry.etaDate || existing.etaDate || '';
      if (recvDate) existing.receivedDate = recvDate;
      existing.actualLeadTimeDays = actualDays;
      if (entry.memo) existing.memo = entry.memo;
      existing.name = snap.name;
      existing.manufacturer = snap.manufacturer;
      existing.spec = snap.spec;
      existing.manager = snap.manager;
      existing.plannedLeadTimeDays = snap.plannedLeadTimeDays;
      existing.updatedAt = formatNowStr();
    } else {
      history.unshift({
        id: `HIST_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        entryId: entry.id || `ORD_${Date.now()}`,
        code: snap.code,
        name: snap.name,
        manufacturer: snap.manufacturer,
        spec: snap.spec,
        manager:snap.manager,
        batchSeqLabel:formatBatchSeqLabel(entry.batchSeqLabel,entry.orderDate,1),
        qty:entry.qty,
        orderDate: entry.orderDate || '',
        etaDate: entry.etaDate || '',
        receivedDate: recvDate,
        status: newStatus,
        plannedLeadTimeDays: snap.plannedLeadTimeDays,
        actualLeadTimeDays: actualDays,
        memo: entry.memo || '',
        updatedAt: formatNowStr()
      });
    }
    saveOrderHistory(history);
  }
  function setOrderBoardTab(tab) {
    const isAct = tab !== 'HISTORY';
    activeOrderBoardTab = isAct ? 'ACTIVE' : 'HISTORY';
    const onCls = 'px-3 py-1 rounded-md text-xs font-extrabold bg-amber-400 text-slate-950 shadow-xs transition flex items-center gap-1.5';
    const offCls = 'px-3 py-1 rounded-md text-xs font-bold text-slate-300 hover:text-white transition flex items-center gap-1.5';
    if ($id('btnBoardTabActive')) $id('btnBoardTabActive').className = isAct ? onCls : offCls;
    if ($id('btnBoardTabHistory')) $id('btnBoardTabHistory').className = isAct ? offCls : onCls;
    $id('boardHistoryStatusFilter')?.classList.toggle('hidden', isAct);
    setModalOpen('boardActiveActionBtns', isAct);
    setModalOpen('boardHistoryActionBtns', !isAct);
    window.orderSync?.(true);
    updateKpiAndActiveOrders();
  }
  function renderLeadTimeDiffBadge(plannedDays, actualDays) {
    if (actualDays === null || actualDays === undefined || isNaN(actualDays)) {
      return `<span class="text-slate-400 text-[11px]">- (설정 ${plannedDays || 90}일)</span>`;
    }
    const pDays = parseInt(plannedDays, 10) || 90;
    const diff = actualDays - pDays;
    if (diff < 0) {
      return `<span class="font-extrabold text-emerald-700">${actualDays}일</span> <span class="bg-emerald-100 text-emerald-800 border border-emerald-300 px-1.5 py-0.5 rounded text-[10px] font-bold">${Math.abs(diff)}일 단축 (설정 ${pDays}일)</span>`;
    } else if (diff > 0) {
      return `<span class="font-extrabold text-red-700">${actualDays}일</span> <span class="bg-red-100 text-red-700 border border-red-300 px-1.5 py-0.5 rounded text-[10px] font-bold">+${diff}일 지연 (설정 ${pDays}일)</span>`;
    } else {
      return `<span class="font-extrabold text-blue-700">${actualDays}일</span> <span class="bg-blue-100 text-blue-800 px-1.5 py-0.5 rounded text-[10px] font-bold">정시 입고 (${pDays}일)</span>`;
    }
  }
  function renderHistoryStatusBadge(status) {
    if (status === 'RECEIVED') { return `<span class="bg-emerald-100 text-emerald-800 border border-emerald-300 font-extrabold px-2 py-0.5 rounded-full text-[11px]">입고완료</span>`; }
    if (status === 'CANCELED') { return `<span class="bg-slate-200 text-slate-600 border border-slate-300 font-semibold px-2 py-0.5 rounded-full text-[11px]">❌ 발주취소</span>`; }
    return `<span class="bg-amber-100 text-amber-900 border border-amber-300 font-extrabold px-2 py-0.5 rounded-full text-[11px]">발주진행중</span>`;
  }
  function inferManufacturer(name, code) {
    const n = String(name || '');
    const c = String(code || '');
    const delSet = getDeletedManufacturersSet();
    let candidate = '미지정';
    if (n.includes('로앤오일') || n.includes('롭앤오일') || c.startsWith('C-LOR')) candidate = '로앤오일';
    else if (n.includes('닥터오트커') || c.startsWith('D-DOC')) candidate = '닥터오트커';
    else if (n.includes('쿠킹플러스') || c.startsWith('3-PCP')) candidate = '쿠킹플러스';
    else if (n.includes('EGS') || c.startsWith('2-EGS')) candidate = 'EGS';
    else if (n.includes('스타') || c.startsWith('2-STB')) candidate = '스타';
    return delSet.has(candidate) ? '미지정' : candidate;
  }
  function inferDefaultLeadTime(name, code, manufacturer) {
    const n = String(name || '');
    const c = String(code || '');
    const m = String(manufacturer || '');
    const isLorAnn = n.includes('로앤오일') || n.includes('롭앤오일') || c.startsWith('C-LOR') || m.includes('로앤오일');
    return isLorAnn ? 180 : 90;
  }
  function getSavedLeadTimes() {
    if (!_leadTimesCache) _leadTimesCache = SafeStorage.get(STORAGE_KEY_LEADTIMES, {}) || {};
    return _leadTimesCache;
  }
  function resolveLeadTimeDays(item) {
    const customMap = getSavedLeadTimes();
    if (item.code && customMap[item.code] && customMap[item.code] > 0) { return parseInt(customMap[item.code], 10); }
    if (item.leadTimeDays && parseInt(item.leadTimeDays, 10) > 0) { return parseInt(item.leadTimeDays, 10); }
    return inferDefaultLeadTime(item.name, item.code, item.manufacturer);
  }
  function calcEtaFromOrderDate(orderDateStr, leadTimeDays) {
    if (!orderDateStr) return '';
    const parts = String(orderDateStr).split('-');
    if (parts.length !== 3) return '';
    const dt = new Date(Date.UTC(parseInt(parts[0], 10), parseInt(parts[1], 10) - 1, parseInt(parts[2], 10)));
    if (isNaN(dt.getTime())) return '';
    dt.setUTCDate(dt.getUTCDate() + (parseInt(leadTimeDays, 10) || 90));
    return dt.toISOString().substring(0, 10);
  }
  function getProductLeadTimeByCode(code) {
    const row = findProductByCode(code);
    return row ? resolveLeadTimeDays(row) : 90;
  }
  function getProductMasterUnitByCode(code, fallbackItem = null) {
    const row = fallbackItem || findProductByCode(code);
    return Math.max(1, parseInt(row?.master, 10) || 1);
  }
  function roundUpToMasterBox(qty, masterUnit) {
    const q = Math.max(0, parseInt(qty, 10) || 0);
    if (q <= 0) return 0;
    const m = Math.max(1, parseInt(masterUnit, 10) || 1);
    return Math.ceil(q / m) * m;
  }
  function updateProductLeadTime(code, newDaysVal) {
    const days = Math.max(1, parseInt(newDaysVal, 10) || 90);
    const customMap = getSavedLeadTimes();
    if (code) {
      customMap[code] = days;
      SafeStorage.set(STORAGE_KEY_LEADTIMES, customMap);
    }
    const mIdx = masterProducts.findIndex(p => p.code === code);
    if (mIdx > -1) {
      masterProducts[mIdx].leadTimeDays = days;
      saveMasterProductsToStorage(masterProducts);
    }
    const iIdx = itemsData.findIndex(i => i.code === code);
    if (iIdx > -1) { itemsData[iIdx].leadTimeDays = days; }
    const savedOrders = getSavedOrders();
    if (code && savedOrders[code] && savedOrders[code].orderDate) {
      savedOrders[code].etaDate = calcEtaFromOrderDate(savedOrders[code].orderDate, days);
      SafeStorage.set(STORAGE_KEY_ORDERS, savedOrders);
    }
    recalculateAll();
    if (!$id('masterModal').classList.contains('hidden')) { renderMasterModalTable(); }
    showToast(`[${code}] 리드타임이 ${days}일(${(days / 30).toFixed(1).replace(/\.0$/, '')}개월)로 변경되었습니다.`, 'success');
  }
  function loadMasterProducts() {
    const saved = SafeStorage.get(STORAGE_KEY_MASTER, null);
    if (saved && Array.isArray(saved)) {
      return saved.map(p => {
        const mfg = p.manufacturer || inferManufacturer(p.name, p.code);
        return {
          ...p,
          manufacturer: mfg,
          leadTimeDays: parseInt(p.leadTimeDays, 10) || inferDefaultLeadTime(p.name, p.code, mfg),
          stock_gj: parseInt(p.stock_gj, 10) || 0,
          sales: {}
        };
      });
    }
    return [];
  }
  function saveMasterProductsToStorage(list) {
    SafeStorage.set(STORAGE_KEY_MASTER, list);
    const badge = $id('masterCountBadge');
    if (badge) badge.textContent = list.length;
    const headerCnt = $id('headerProdCountText');
    if (headerCnt) headerCnt.textContent = list.length;
  }
  let masterProducts = loadMasterProducts();
  let savedSalesState = SafeStorage.get(STORAGE_KEY_SALES, { updatedAt: '', fileName: '', rowCount: 0, byCode: {}, byName: {} });
  let savedStockState = SafeStorage.get(STORAGE_KEY_STOCK, { updatedAt: '', fileName: '', rowCount: 0, items: [] });
  let itemsData = [];
  let calculatedRows = [];
  let currentScope = 'PROD_LIST';
  let currentStatusFilter = 'ALL';
  let isMonthlyExpanded = false; // 기본: 1~12월 월별 수량 컬럼 접기 상태
  let selectedCodes = new Set();
  let isActivePanelOpen = true;
  function loadSettings() {
    const todayIso = localDateIso();
    const s = SafeStorage.get(STORAGE_KEY_SETTINGS, {});
    $id('baseDateInput').value = todayIso;
    $id('safetyDaysInput').value = s.safetyDays !== undefined ? s.safetyDays : 15;
    if (s.avgPeriod) $id('avgPeriodSelect').value = s.avgPeriod;
    if (s.recFormula) $id('recFormulaSelect').value = s.recFormula;
    $id('outUploadMode').value = s.outUploadMode==='ADD_SUM'?'ADD_SUM':'MERGE_MONTH';
    if (typeof s.isMonthlyExpanded === 'boolean') isMonthlyExpanded = s.isMonthlyExpanded;
    const baseYear = ($id('baseDateInput').value || todayIso).substring(0, 4);
    syncYearSelectOptions(s.selectedYear || baseYear);
    updateMonthlyColumnsUI();
  }
  function syncYearSelectOptions(targetYear) {
    const sel = $id('yearSelect');
    if (!sel) return;
    const years = new Set(['2025', '2026', '2027', String(targetYear)]);
    Object.values(savedSalesState.byCode || {}).forEach(map => {
      Object.keys(map || {}).forEach(ym => {
        if (ym && ym.length >= 4) years.add(ym.substring(0, 4));
      });
    });
    const sorted = Array.from(years).filter(y => /^\d{4}$/.test(y)).sort();
    sel.innerHTML = sorted.map(y => `<option value="${y}">${y}년</option>`).join('');
    sel.value = String(targetYear);
  }
  