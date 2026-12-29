function onStockDraftInput(code, val) {
    pendingStockDrafts[code] = val;
    const el = $id(`stockInput_${code}`);
    if (el) el.classList.add('ring-2', 'ring-amber-400', 'bg-amber-50');
    updatePendingDraftBadge();
  }








  function handleStockKeydown(event, code, value) {
    if (event.isComposing) return;
    if (event.key === 'Enter') {
      event.preventDefault();
      pendingStockDrafts[code] = value;
      commitAllPendingDrafts(code);
    }
  }
  function onOrderDraftInput(code) {
    const qtyEl = $id(`orderQtyInput_${code}`);
    const orderDateEl = $id(`orderDateInput_${code}`);
    const etaDateEl = $id(`etaDateInput_${code}`);
    const rawQty = Math.max(0, parseInt(qtyEl ? qtyEl.value : '0', 10) || 0);
    const ltDays = getProductLeadTimeByCode(code);
    const defaultOrderDate = getBaseDateStr();
    let oDate = orderDateEl ? orderDateEl.value : '';
    let eDate = etaDateEl ? etaDateEl.value : '';
    if (rawQty > 0) {
      if (!oDate) {
        oDate = defaultOrderDate;
        if (orderDateEl) orderDateEl.value = oDate;
      }
      if (!eDate && oDate) {
        eDate = calcEtaFromOrderDate(oDate, ltDays);
        if (etaDateEl) etaDateEl.value = eDate;
      }
    }
    pendingOrderDrafts[code] = {
      qty: rawQty,
      dateChosen: pendingOrderDrafts[code]?.dateChosen || false,
      orderDate: oDate,
      etaDate: eDate
    };
    if (qtyEl) qtyEl.classList.add('ring-2', 'ring-amber-400', 'bg-amber-50');
    updatePendingDraftBadge();
    syncRowLiveCalculation(code);
  }
  function syncRowLiveCalculation(code) {
    const row = _rowByCodeMap.get(code);
    if (!row) return;
    const qtyEl = $id(`orderQtyInput_${code}`);
    const stockEl = $id(`stockInput_${code}`);
    const rawQty = Math.max(0, parseInt(qtyEl ? qtyEl.value : (pendingOrderDrafts[code]?.qty ?? row.inTransitQty), 10) || 0);
    const curStock = Math.max(0, parseInt(stockEl ? stockEl.value : (pendingStockDrafts[code] ?? row.stock_gj), 10) || 0);
    const newAvail = curStock + rawQty;
    const availCell = $id(`availCell_${code}`);
    if (availCell) availCell.textContent = `${newAvail.toLocaleString()}개`;
    const depCell = $id(`depletionCell_${code}`);
    if (depCell) {
      const baseDate = new Date(getBaseDateStr());
      const dailySales = row.dailySales || 0;
      let depStr = '-';
      if (dailySales <= 0) {
        depStr = '소진 없음';
      } else {
        const depDays = newAvail / dailySales;
        if (depDays > 3650) depStr = '10년 이상';
        else {
          const depDate = new Date(baseDate.getTime() + depDays * 24 * 60 * 60 * 1000);
          depStr = depDate.toISOString().substring(0, 10);
        }
      }
      depCell.textContent = depStr;
    }
    updateDashboardSubtotalsLive();
  }
  function updateDashboardSubtotalsLive() {
    const bar=$id('dashboardSubtotalsBar');
    if(!bar)return;
    const totals=new Map();
    for(const row of getScopedRows()){
      const qty=Number(pendingOrderDrafts[row.code]?.qty ?? row.inTransitQty);
      if(!(qty>0))continue;
      const name=row.manufacturer||'미지정';
      const group=totals.get(name)||{name,count:0,qty:0,amount:0,priced:0};
      const price=Number(row.unitPrice||row.price);
      group.qty+=qty;
      group.count++;
      if(price>0){group.amount+=price*qty;group.priced++}
      totals.set(name,group);
    }
    const groups=[...totals.values()].sort((a,b)=>b.amount-a.amount || b.qty-a.qty);
    bar.classList.toggle('hidden',!groups.length);
    if(!groups.length){bar.replaceChildren();return}
    const fmt=n=>n.toLocaleString('ko-KR');
    const total=groups.reduce((sum,g)=>sum+g.qty,0);
    const label=escapeHtml($id('manufacturerSelect')?.value||'ALL');
    bar.innerHTML=`<div class="od-sub-head"><strong>제조사별 발주 소계</strong><span>${groups.length}곳</span><b>총 ${fmt(total)}개</b></div>
    <div class="od-sub-grid">${groups.map(g=>{
      const name=escapeHtml(g.name);
      const color=getManufacturerHexColor(g.name);
      const amount=g.priced ? fmt(g.amount)+'원'+(g.priced<g.count?' (단가 등록분)':'') : '';
      return `<div class="od-sub-tile"><button type="button" data-maker="${name}" class="od-sub-color" aria-label="${name} 색상 설정" title="제조사 색상 설정" onclick="openMfgColorModal(this.dataset.maker)" style="--maker:${/^#[0-9a-f]{6}$/i.test(color)?color:'#64748b'}"></button><button type="button" class="od-sub-item" data-maker="${name}" aria-pressed="${name===label}" onclick="filterByManufacturerQuick(this.dataset.maker)" title="${name} · ${g.count}품목 · ${fmt(g.qty)}개${amount?' · '+amount:''}">
        <span class="od-sub-name"><span>${name}</span></span>
        <small>${g.count}품목</small><b>${fmt(g.qty)}개</b>${amount?'<span class="od-amount">'+amount+'</span>':''}
      </button></div>`;
    }).join('')}</div>`;
  }
  function onOrderQtyInputBlurOrChange(code, inputEl) {
    if (!inputEl) return;
    const rawVal = parseInt(inputEl.value, 10) || 0;
    if (rawVal > 0) {
      const masterUnit = getProductMasterUnitByCode(code);
      const roundedVal = roundUpToMasterBox(rawVal, masterUnit);
      if (roundedVal !== rawVal) {
        inputEl.value = roundedVal;
      }
    }
    onOrderDraftInput(code);
  }
  function handleOrderDateChange(code, newOrderDate) {
    const ltDays = getProductLeadTimeByCode(code);
    const autoEta = newOrderDate ? calcEtaFromOrderDate(newOrderDate, ltDays) : '';
    const etaDateEl = $id(`etaDateInput_${code}`);
    if (etaDateEl) etaDateEl.value = autoEta;
    onOrderDraftInput(code);
    pendingOrderDrafts[code].dateChosen = !!newOrderDate;
    if (newOrderDate) {
      showToast(`[${code}] 입고예정일(${autoEta})이 자동 계산되었습니다. 엔터(Enter) 또는 [선택 제품 일괄 반영]을 누르면 발주 현황판에 등록됩니다.`, 'info');
    }
  }



  function commitAllPendingDrafts(singleTargetCode = false) {
    let filterFn;
    if (typeof singleTargetCode === 'string' && singleTargetCode) {
      filterFn = (code) => code === singleTargetCode;
    } else {
      if (selectedCodes.size === 0) {
        showToast('먼저 왼쪽 체크박스로 반영할 제품을 선택해 주세요. (개별 품목은 입력칸에서 Enter 키로 즉시 반영 가능)', 'warning');
        return;
      }
      filterFn = (code) => selectedCodes.has(code);
    }

    const stkCodes = Object.keys(pendingStockDrafts).filter(filterFn);
    const ordCodes = Object.keys(pendingOrderDrafts).filter(filterFn);
    if (stkCodes.length === 0 && ordCodes.length === 0) {
      showToast(singleTargetCode ? '해당 품목에 새로 입력된 대기 중인 변경사항이 없습니다.' : '선택한 제품 중 새로 입력된 변경사항이 없습니다.', 'info');
      return;
    }
    const customLtMap = getSavedLeadTimes();
    const savedOrders = getSavedOrders();



















    if (!savedStockState.items) savedStockState.items = [];
    stkCodes.forEach(code => {
      const newStock = Math.max(0, parseInt(pendingStockDrafts[code], 10) || 0);
      const row = itemsData.find(i => i.code === code);
      const nameKey = row ? cleanKey(row.name) : '';
      const existing = savedStockState.items.find(it => (code && it.code === code) || (nameKey && cleanKey(it.name) === nameKey));
      if (existing) {
        existing.stock_gj = newStock;
      } else if (row) {
        savedStockState.items.push({ code: row.code, name: row.name, spec: row.spec || '-', manufacturer: row.manufacturer || '', stock_gj: newStock });
      }
      delete pendingStockDrafts[code];
    });
    if (stkCodes.length > 0) {
      savedStockState.updatedAt = formatNowStr() + ' (일괄수정)';
      SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
    }
    const defaultOrderDate = getBaseDateStr();
    const roundedNoticeList = [];
    const nextBatch = makeBatchLookup();
    ordCodes.forEach(code => {
      const draft = pendingOrderDrafts[code];
      const rawQty = Math.max(0, parseInt(draft.qty, 10) || 0);
      const masterUnit = getProductMasterUnitByCode(code);
      const newQty = rawQty > 0 ? roundUpToMasterBox(rawQty, masterUnit) : 0;
      if (rawQty > 0 && newQty !== rawQty) {
        roundedNoticeList.push(`${code}(${rawQty}→${newQty}개, 마스터 ${masterUnit})`);
      }
      const ltDays = customLtMap[code] || getProductLeadTimeByCode(code);
      const cur = normalizeOrderRecord(savedOrders[code], defaultOrderDate, ltDays);
      if (newQty > 0) {
        const oDate = draft.orderDate || cur.orderDate || defaultOrderDate;
        const eDate = draft.etaDate || calcEtaFromOrderDate(oDate, ltDays);
        if (cur.entries.length <= 1) {
          const memo = cur.entries[0]?.memo || '';
          savedOrders[code] = normalizeOrderRecord({
            entries: [{ id: cur.entries[0]?.id || `ORD_1_${Date.now()}`, batchSeqLabel: cur.entries[0]?.batchSeqLabel || nextBatch(code,oDate), qty: newQty, orderDate: oDate, etaDate: eDate, memo }]
          }, defaultOrderDate, ltDays);
        } else {
          const otherSum = cur.entries.slice(1).reduce((a, b) => a + b.qty, 0);
          if (newQty > otherSum) {
            cur.entries[0].qty = roundUpToMasterBox(newQty - otherSum, masterUnit);
            cur.entries[0].orderDate = oDate;
            cur.entries[0].etaDate = eDate;
            savedOrders[code] = normalizeOrderRecord({ entries: cur.entries }, defaultOrderDate, ltDays);
          } else {
            savedOrders[code] = normalizeOrderRecord({
              entries: [{ id: cur.entries[0].id, batchSeqLabel: cur.entries[0]?.batchSeqLabel || nextBatch(code,oDate), qty: newQty, orderDate: oDate, etaDate: eDate, memo: cur.entries[0]?.memo || '' }]
            }, defaultOrderDate, ltDays);
          }
        }
      } else {
        savedOrders[code] = { qty: 0, orderDate: '', etaDate: '', memo: '', entries: [] };
      }
      delete pendingOrderDrafts[code];
    });
    SafeStorage.set(STORAGE_KEY_ORDERS, savedOrders);
    updatePendingDraftBadge();
    rebuildFromSavedData();
    if (roundedNoticeList.length > 0) {
      showToast(`마스터 입수량 배수 자동 올림 및 발주 현황판 반영: ${roundedNoticeList.join(', ')}`, 'info');
    } else {
      showToast(`발주 현황판 반영 완료! (재고 ${stkCodes.length}건 · 발주 ${ordCodes.length}건)`, 'success');
    }
  }
  function getBatchTargetRows() {
    const filtered = getFilteredRows();
    if (selectedCodes.size > 0) { return filtered.filter(r => selectedCodes.has(r.code)); }
    return filtered;
  }
  function batchConvertLeadTime() {
    const days = Math.max(1, parseInt($id('batchNumberInput')?.value, 10) || 90);
    const targets = getBatchTargetRows();
    if (targets.length === 0) {
      showToast('변환할 대상 품목이 없습니다.', 'warning');
      return;
    }
    const targetDesc = selectedCodes.size > 0 ? `체크 선택된 ${targets.length}개 품목` : `현재 조회된 ${targets.length}개 품목`;
    openConfirmModal(
      '리드타임(일) 일괄 변경',
      `${targetDesc}의 리드타임을 모두 [${days}일]로 일괄 변경하시겠습니까?\n(이미 발주일자가 입력된 품목은 입고예정일도 함께 자동 재계산됩니다)`,
      () => {
        const customMap = getSavedLeadTimes();
        const savedOrders = getSavedOrders();
        targets.forEach(r => {
          customMap[r.code] = days;
          const mIdx = masterProducts.findIndex(p => p.code === r.code);
          if (mIdx > -1) masterProducts[mIdx].leadTimeDays = days;
          const iIdx = itemsData.findIndex(i => i.code === r.code);
          if (iIdx > -1) itemsData[iIdx].leadTimeDays = days;
          if (savedOrders[r.code] && Array.isArray(savedOrders[r.code].entries)) {
            savedOrders[r.code].entries.forEach(e => {
              if (e.orderDate) e.etaDate = calcEtaFromOrderDate(e.orderDate, days);
            });
            savedOrders[r.code] = normalizeOrderRecord({ entries: savedOrders[r.code].entries }, '', days);
          }

        });
        SafeStorage.set(STORAGE_KEY_LEADTIMES, customMap);
        saveMasterProductsToStorage(masterProducts);
        SafeStorage.set(STORAGE_KEY_ORDERS, savedOrders);
        updatePendingDraftBadge();
        recalculateAll();
        showToast(`${targets.length}개 품목의 리드타임이 ${days}일로 일괄 변경되었습니다.`, 'success');
      }
    );
  }
  