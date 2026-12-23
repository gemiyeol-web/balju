function rebuildFromSavedData() {
    updateUploadBadges();
    const badge = $id('masterCountBadge');
    if (badge) badge.textContent = masterProducts.length;
    const headerCnt = $id('headerProdCountText');
    if (headerCnt) headerCnt.textContent = masterProducts.length;
    const salesByCode = (savedSalesState && savedSalesState.byCode) ? savedSalesState.byCode : {};
    const salesByName = (savedSalesState && savedSalesState.byName) ? savedSalesState.byName : {};
    const stockItems = (savedStockState && Array.isArray(savedStockState.items)) ? savedStockState.items : [];
    const deletedStockKeys = new Set(SafeStorage.get(STORAGE_KEY_DELETED_STOCK, []));
    const stockByCode = {};
    const stockByName = {};
    stockItems.forEach(r => {
      const c = String(r.code || '').trim();
      const n = cleanKey(r.name || '');
      if (c) {
        stockByCode[c] = r;
        stockByCode[c.toUpperCase()] = r;
      }
      if (n) stockByName[n] = r;
    });
    const merged = [];
    const matchedStockRefs = new Set();
    masterProducts.forEach(m => {
      const mCode = String(m.code || '').trim();
      const mNameKey = cleanKey(m.name || '');
      let sRow = (mCode && (stockByCode[mCode] || stockByCode[mCode.toUpperCase()])) || (mNameKey && stockByName[mNameKey]);
      if (!sRow && mNameKey.includes('바닐라빈페이스트') && mNameKey.includes('닥터오트커')) { sRow = Object.values(stockByName).find(it => cleanKey(it.name).includes('바닐라빈페이스트') && cleanKey(it.name).includes('닥터오트커')); }
      if (sRow) matchedStockRefs.add(sRow);
      const _baseMSales={...(m.sales||{})};
const _covM=Array.isArray(savedSalesState&&savedSalesState.coveredMonths)?savedSalesState.coveredMonths:[];
_covM.forEach(ym=>{delete _baseMSales[ym];});
const itemSales={
  ..._baseMSales,
  ...(mCode&&salesByCode[mCode]?salesByCode[mCode]:{}),
        ...(mNameKey && salesByName[mNameKey] ? salesByName[mNameKey] : {}),
        ...(sRow && sRow.code && salesByCode[sRow.code] ? salesByCode[sRow.code] : {}),
        ...(sRow && sRow.name && salesByName[cleanKey(sRow.name)] ? salesByName[cleanKey(sRow.name)] : {})
      };
      const delMfgs = getDeletedManufacturersSet();
      let rawMfg = m.manufacturer || (sRow && sRow.manufacturer) || inferManufacturer(m.name, m.code);
      if (delMfgs.has(rawMfg)) rawMfg = '미지정';
      const mfg = rawMfg || '미지정';
      merged.push({
        ...m,
        manufacturer: mfg,
        leadTimeDays: resolveLeadTimeDays({ ...m, manufacturer: mfg }),
        stock_gj: sRow ? (parseInt(sRow.stock_gj, 10) || 0) : (parseInt(m.stock_gj, 10) || 0),
        orderUnmanaged: isProductOrderUnmanaged(mCode, m),
        in_prod_list: true,
        sales: itemSales
      });
    });
    if (masterProducts.length === 0) {
      const masterCodes = new Set(masterProducts.map(m => String(m.code || '').trim()).filter(Boolean));
      const masterNames = new Set(masterProducts.map(m => cleanKey(m.name || '')).filter(Boolean));
      stockItems.forEach((r, idx) => {
        if (matchedStockRefs.has(r)) return;
        const code = String(r.code || '').trim();
        const name = String(r.name || '').trim();
        const nameKey = cleanKey(name);
        if (!code && !name) return;
        if ((code && masterCodes.has(code)) || (nameKey && masterNames.has(nameKey))) return;
        const delKey = code || `NAME_${nameKey}`;
        if (deletedStockKeys.has(delKey) || deletedStockKeys.has(nameKey)) return;
        const resolvedCode = code || `WH-${idx + 1}`;
        const resolvedName = name || resolvedCode;
        const delMfgs = getDeletedManufacturersSet();
        let resolvedMfg = r.manufacturer || inferManufacturer(resolvedName, resolvedCode);
        if (delMfgs.has(resolvedMfg)) resolvedMfg = '미지정';
        const itemSales = {
          ...(code && salesByCode[code] ? salesByCode[code] : {}),
          ...(nameKey && salesByName[nameKey] ? salesByName[nameKey] : {})
        };
        merged.push({
          id: r.id || `STK_${resolvedCode}`,
          code: resolvedCode,
          manufacturer: resolvedMfg,
          name: resolvedName,
          spec: r.spec || '-',
          manager: r.manager || '미지정',
          inner: parseInt(r.inner, 10) || 0,
          master: Math.max(1, parseInt(r.master, 10) || 1),
          leadTimeDays: resolveLeadTimeDays({ code: resolvedCode, name: resolvedName, manufacturer: resolvedMfg, leadTimeDays: r.leadTimeDays }),
          barcode: r.barcode || '',
          stock_gj: parseInt(r.stock_gj, 10) || 0,
          in_prod_list: false,
          sales: itemSales
        });
      });
    }
    itemsData = merged;
    _itemByCodeMap = new Map(itemsData.map(it => [it.code, it]));
    const tabProdBtn = $id('tabProdList');
    const tabAllBtn = $id('tabAllList');
    if (tabProdBtn) tabProdBtn.textContent = `제품 목록 (${masterProducts.length})`;
    if (tabAllBtn) tabAllBtn.textContent = `전체 창고 (${itemsData.length})`;
    ensureUniqueManufacturerColors();
    populateDropdownFilters();
    recalculateAll();
  }
  function recalculateAll() {
    const baseDateStr = getBaseDateStr();
    const baseDate = new Date(baseDateStr);
    const safetyDays = parseInt($id('safetyDaysInput').value, 10) || 0;
    const avgMode = $id('avgPeriodSelect').value || 'RECENT_3M';
    const recFormula = $id('recFormulaSelect').value || 'LEADTIME_QTY';
    const selectedYear = $id('yearSelect').value || baseDateStr.substring(0, 4);
    const savedOrders = getSavedOrders();
    const baseMonth = baseDate.getMonth() + 1;
    const baseDay = baseDate.getDate();
    calculatedRows = itemsData.map(item => {
      const s = item.sales || {};
      const monthly = {};
      let yearTotal = 0;
      for (let m = 1; m <= 12; m++) {
        const ym = `${selectedYear}-${String(m).padStart(2, '0')}`;
        const val = Math.round(s[ym] || 0);
        monthly[m] = val;
        yearTotal += val;
      }
      const isLorAnn = item.name.includes('로앤오일') || item.name.includes('롭앤오일') || String(item.code).startsWith('C-LOR') || (item.manufacturer && item.manufacturer.includes('로앤오일'));
      const leadTimeDays = resolveLeadTimeDays(item);
      let periodSum = 0;
      let periodDays = 90;
      const getMonthSalesOffset = (offset) => {
        const d = new Date(baseDate.getFullYear(), baseDate.getMonth() + offset, 1);
        const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
        return s[ym] || 0;
      };
      if (avgMode === 'RECENT_3M') {
        periodSum = getMonthSalesOffset(-3) + getMonthSalesOffset(-2) + getMonthSalesOffset(-1);
        periodDays = 90;
      } else if (avgMode === 'RECENT_3M_INC') {
        periodSum = getMonthSalesOffset(-2) + getMonthSalesOffset(-1) + getMonthSalesOffset(0);
        periodDays = 60 + Math.max(1, baseDay);
      } else if (avgMode === 'RECENT_1M') {
        periodSum = getMonthSalesOffset(-1);
        periodDays = 30;
      } else if (avgMode === 'RECENT_6M') {
        periodSum = getMonthSalesOffset(-6) + getMonthSalesOffset(-5) + getMonthSalesOffset(-4) + getMonthSalesOffset(-3) + getMonthSalesOffset(-2) + getMonthSalesOffset(-1);
        periodDays = 180;
      } else if (avgMode === 'ALL_YEAR') {
        const endM = String(baseDate.getFullYear()) === String(selectedYear) ? baseMonth : 12;
        for (let m = 1; m <= endM; m++) periodSum += monthly[m];
        periodDays = String(baseDate.getFullYear()) === String(selectedYear)
          ? Math.max(30, (endM - 1) * 30 + baseDay)
          : 365;
      }
      const dailySales = periodDays > 0 ? (periodSum / periodDays) : 0;
      const orderInfo = normalizeOrderRecord(savedOrders[item.code], baseDateStr, leadTimeDays);
      const orderEntries = orderInfo.entries || [];
      const inTransitQty = orderInfo.qty || 0;
      const totalAvailable = (item.stock_gj || 0) + inTransitQty;
      const { ddayStr: etaDdayStr, isDelayed } = calcDdayInfo(orderInfo.etaDate, inTransitQty, baseDate);
      const leadTimeSalesQty = Math.round(dailySales * leadTimeDays);
      const targetStock = Math.round(dailySales * (leadTimeDays + safetyDays));
      const leadTimeShortfall = Math.max(0, leadTimeSalesQty - totalAvailable);
      const targetShortfall = Math.max(0, targetStock - totalAvailable);
      const isOrderUnmanaged = isProductOrderUnmanaged(item.code, item);
      const notes = [];
      let statusKey = 'SAFE';
      let statusLabel = '재고 안정';
      let depletionDateStr = '-';
      let recOrderPcs = 0;
      if (isOrderUnmanaged) {
        const depDays = dailySales > 0 ? (totalAvailable / dailySales) : 9999;
        const depDate = new Date(baseDate.getTime() + depDays * 24 * 60 * 60 * 1000);
        depletionDateStr = dailySales > 0 ? (depDays > 3650 ? '10년 이상' : depDate.toISOString().substring(0, 10)) : '소진 없음';
        statusKey = inTransitQty > 0 ? 'TRANSIT' : 'UNMANAGED';
        statusLabel = inTransitQty > 0 ? '발주중 (관리제외)' : '🚫 관리 안함';
        recOrderPcs = 0;
        notes.push('발주관리 제외 설정됨');
      } else if (periodSum === 0 && (monthly[baseMonth] || 0) === 0) {
        statusKey = inTransitQty > 0 ? 'TRANSIT' : 'SEASON_OUT';
        statusLabel = inTransitQty > 0 ? '발주중 (보류품목)' : '보류';
        if (yearTotal > 0) {
          notes.push(`${selectedYear}년 누적 ${yearTotal.toLocaleString()}개 출고 후 최근 0`);
        }
        depletionDateStr = '소진 없음';
        recOrderPcs = 0;
      } else {
        const depDays = dailySales > 0 ? (totalAvailable / dailySales) : 9999;
        const depDate = new Date(baseDate.getTime() + depDays * 24 * 60 * 60 * 1000);
        depletionDateStr = depDays > 3650 ? '10년 이상' : depDate.toISOString().substring(0, 10);
        if (inTransitQty > 0) {
          statusKey = 'TRANSIT';
          statusLabel = isDelayed ? '입고 지연 위험' : '발주중 (입고대기)';
        } else if (totalAvailable <= targetStock) {
          statusKey = 'URGENT';
          statusLabel = '발주 필요 품목';
        } else {
          statusKey = 'SAFE';
          statusLabel = '재고 안정';
        }
        let rawRecPcs = 0;
        if (recFormula === 'LEADTIME_QTY') {
          rawRecPcs = totalAvailable <= targetStock ? leadTimeSalesQty : 0;
        } else if (recFormula === 'LEADTIME_SHORTFALL') {
          rawRecPcs = leadTimeShortfall;
        } else {
          rawRecPcs = targetShortfall;
        }
        const masterUnit = Math.max(1, parseInt(item.master, 10) || 1);
        recOrderPcs = rawRecPcs > 0 ? roundUpToMasterBox(rawRecPcs, masterUnit) : 0;
      }
      const masterUnit = Math.max(1, parseInt(item.master, 10) || 1);
      const recOrderBoxes = recOrderPcs > 0 ? Math.round(recOrderPcs / masterUnit) : 0;
      const totalCombinedOrderPcs = inTransitQty + recOrderPcs;
      const unitPrice = parseFloat(item.unitPrice || item.price || 0) || 0;
      const orderAmount = inTransitQty * (unitPrice > 0 ? unitPrice : 1);
      return {
        ...item, master: masterUnit, recOrderBoxes, isOrderUnmanaged, unitPrice, orderAmount,
        manufacturer: item.manufacturer || inferManufacturer(item.name, item.code),
        isLorAnn, leadTimeDays, monthly, yearTotal, dailySales, inTransitQty,
        orderDate: orderInfo.orderDate || '', etaDate: orderInfo.etaDate || '', orderMemo: orderInfo.memo || '',
        orderEntries, etaDdayStr, isDelayed, totalAvailable, leadTimeSalesQty,
        leadTimeShortfall, targetShortfall, targetStock, depletionDateStr,
        recOrderPcs, totalCombinedOrderPcs, statusKey, statusLabel, notesStr: notes.join(' · ')
      };
    });
    _rowByCodeMap = new Map(calculatedRows.map(r => [r.code, r]));
    updateKpiAndActiveOrders();
    renderTable();
    const podModal = $id('productOrderDetailModal');
    if (podModal && !podModal.classList.contains('hidden')) { renderProductOrderDetailModal(); }
  }
  