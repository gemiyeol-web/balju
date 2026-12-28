function setScopeFilter(scope) {
    currentScope = scope; window.orderSync?.(true);
    $id('tabProdList').className = scope === 'PROD_LIST'
      ? 'px-3 py-1.5 rounded-md font-bold bg-white text-blue-700 shadow-sm transition'
      : 'px-3 py-1.5 rounded-md font-medium text-slate-600 hover:text-slate-900 transition';
    $id('tabAllList').className = scope === 'ALL'
      ? 'px-3 py-1.5 rounded-md font-bold bg-white text-blue-700 shadow-sm transition'
      : 'px-3 py-1.5 rounded-md font-medium text-slate-600 hover:text-slate-900 transition';
    updateKpiAndActiveOrders();
    renderTable();
  }
  function setStatusFilter(status) {
    currentStatusFilter = status;
    window.orderSync?.(true);
    const btns = {
      ALL: 'btnFilterAll',
      URGENT: 'btnFilterUrgent',
      TRANSIT: 'btnFilterTransit',
      SAFE: 'btnFilterSafe',
      SEASON_OUT: 'btnFilterSeason',
      UNMANAGED: 'btnFilterUnmanaged'
    };
    Object.keys(btns).forEach(k => {
      const el = $id(btns[k]);
      if (!el) return;
      if (k === status) el.classList.add('ring-2', 'ring-offset-1', 'ring-slate-800', 'font-extrabold');
      else el.classList.remove('ring-2', 'ring-offset-1', 'ring-slate-800', 'font-extrabold');
    });
    renderTable();
  }
  function getFilteredRows() {
    const mgr = $id('managerSelect').value;
    const mfg = $id('manufacturerSelect').value;
    const kw = cleanKey($id('searchInput').value);
    return getScopedRows().filter(r => {
      if (currentStatusFilter !== 'ALL' && r.statusKey !== currentStatusFilter) return false;
      if (mgr !== 'ALL' && r.manager !== mgr) return false;
      if (mfg !== 'ALL' && r.manufacturer !== mfg) return false;
      if (kw) {
        const target = cleanKey(`${r.code}${r.manufacturer}${r.name}${r.spec}${r.barcode}${r.manager}`);
        if (!target.includes(kw)) return false;
      }
      return true;
    });
  }
  function renderTable() {
    updateMonthlyColumnsUI();
    updateDashboardSubtotalsLive();
    const filterCount = ['manufacturerSelect', 'managerSelect'].filter(id => $id(id).value && $id(id).value !== 'ALL').length;
    $id('odFilterCount').textContent = filterCount ? filterCount : '';
    const winScrollX = window.scrollX;
    const winScrollY = window.scrollY;
    const tableContainer = document.querySelector('.table-container');
    const tcScrollTop = tableContainer ? tableContainer.scrollTop : 0;
    const tcScrollLeft = tableContainer ? tableContainer.scrollLeft : 0;
    const tbody = $id('inventoryTableBody');
    const tfoot = $id('inventoryTableFoot');
    const rows = getFilteredRows();
    const monthlyCls = isMonthlyExpanded ? '' : 'hidden';
    if (rows.length === 0) {
      deskRows.clear(tbody);
      if (currentScope === 'PROD_LIST' && masterProducts.length === 0) {
        tbody.innerHTML = `
          <tr>
            <td colspan="26" class="p-10 text-center">
              <div class="max-w-lg mx-auto bg-indigo-50/70 border border-indigo-200 rounded-2xl p-6 space-y-3">
<div class="text-sm font-bold">발주할 제품을 등록하세요</div>
<p class="text-xs mt-2">사이드바에서 제품 목록, 출고 내역, 잘넷 재고를 차례로 업로드하세요.</p>
                <div class="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <label class="cursor-pointer bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-extrabold px-4 py-2 rounded-lg shadow transition">
제품 목록 업로드
                    <input type="file" accept=".xlsx,.xls,.csv" class="hidden" onchange="importMasterFromExcel(event)">
                  </label>
                  <button type="button" onclick="openMasterModal()" class="bg-white hover:bg-slate-100 text-indigo-800 border border-indigo-300 text-xs font-bold px-3.5 py-2 rounded-lg transition">
제품 직접 등록
                  </button>
                </div>
              </div>
            </td>
          </tr>
        `;
      } else {
        tbody.innerHTML = `<tr><td colspan="26" class="p-8 text-center text-slate-400">조건에 해당하는 품목이 없습니다. (검색어, 제조사, 상태 필터를 확인하거나 [필터 초기화]를 눌러주세요)</td></tr>`;
      }
      tfoot.innerHTML = '';
      return;
    }
    const allHistory = getSavedOrderHistory();
    const histCountByCode = {};
    allHistory.forEach(h => {
      if (h && h.code) histCountByCode[h.code] = (histCountByCode[h.code] || 0) + 1;
    });
    const sumMonths = { 1:0, 2:0, 3:0, 4:0, 5:0, 6:0, 7:0, 8:0, 9:0, 10:0, 11:0, 12:0 };
    let sumYearTotal = 0;
    let sumStockGj = 0, sumTransitPcs = 0;
    let sumAvail = 0, sumTarget = 0, sumRecPcs = 0;
    for (const r of rows) {
      for (let m = 1; m <= 12; m++) sumMonths[m] += (r.monthly[m] || 0);
      sumYearTotal += r.yearTotal;
      sumStockGj += r.stock_gj;
      sumTransitPcs += r.inTransitQty;
      sumAvail += r.totalAvailable;
      sumTarget += r.targetStock;
      sumRecPcs += r.recOrderPcs;
    }
    deskRows.render(tbody,rows,r => {
      const checked = selectedCodes.has(r.code) ? 'checked' : '';


      const kind = r.statusKey === 'TRANSIT' && r.isDelayed ? 'DELAY' : r.statusKey;
      const label = {
        URGENT:'발주 필요', SAFE:'재고 안정', UNMANAGED:'관리 제외', SEASON_OUT:'보류',
        TRANSIT:'입고 대기', DELAY:'지연 위험'
      }[kind] || r.statusLabel;
      const note = r.isOrderUnmanaged ? (r.inTransitQty ? '관리 제외' : '') : (r.statusLabel === '발주중 (보류품목)' ? '보류 품목' : r.notesStr);
      const historyCount = histCountByCode[r.code] || 0;
      const monthCellsHtml = [1,2,3,4,5,6,7,8,9,10,11,12].map(m => {
        const val = r.monthly[m] || 0;
        const tone = val > 0 ? 'font-semibold' : 'od-muted';
        return `<td class="p-2 text-right col-monthly ${monthlyCls} ${tone}">${val.toLocaleString()}</td>`;
      }).join('');
      return `
<tr class="whitespace-nowrap">
          <td class="p-2 text-center">
            <input type="checkbox" aria-label="${escapeHtml(r.name)} 선택" ${checked} onchange="toggleSelectRow('${r.code}', this.checked)">
          </td>

<td class="od-mfg">
            ${renderManufacturerBadge(r.manufacturer, true)}
          </td>
<td class="sticky-col-name">
            <div class="flex items-center gap-1.5">
<button type="button" class="od-item" onclick="openProductOrderDetailModal('${r.code}')" title="품목 정보 및 발주 상세">${escapeHtml(r.name)}</button>
            </div>
<div class="od-code">${escapeHtml(String(r.code))} ${r.spec && r.spec !== "-" ? " · "+escapeHtml(r.spec) : ""}</div>
          </td>













          ${monthCellsHtml}
          <td class="p-2 text-right font-bold">${r.yearTotal.toLocaleString()}</td>
          <td class="p-2 text-right od-daily">${r.dailySales.toFixed(1)}</td>
          <td class="p-2 text-right">
<div class="od-qty">            <input aria-label="잘넷 재고" type="number" min="0" step="1" value="${pendingStockDrafts[r.code] !== undefined ? pendingStockDrafts[r.code] : r.stock_gj}"
              id="stockInput_${r.code}"
              oninput="onStockDraftInput('${r.code}', this.value)"
              onkeydown="handleStockKeydown(event, '${r.code}', this.value)"
              title="잘넷 재고 입력 후 엔터(Enter) 또는 [표 입력값 일괄 반영] 클릭 시 반영됩니다"
              class="w-20 border border-emerald-200 bg-white/90 focus:border-emerald-500 ${pendingStockDrafts[r.code] !== undefined ? 'ring-2 ring-amber-400 bg-amber-50' : ''} rounded px-1.5 py-1 text-right font-extrabold text-emerald-900 focus:outline-none"><div><button type="button" class="od-step" aria-label="잘넷 재고 증가" onmousedown="event.preventDefault()" onclick="odStep(this,1)">+</button><button type="button" class="od-step" aria-label="잘넷 재고 감소" onmousedown="event.preventDefault()" onclick="odStep(this,-1)">−</button></div></div>
          </td>
          <td class="p-2 text-center">
            <div class="inline-flex items-center gap-1 justify-center">
<div class="od-qty">              <input aria-label="발주 수량" type="number" min="0" step="${Math.max(1, r.master || 1)}" value="${pendingOrderDrafts[r.code]?.qty !== undefined ? pendingOrderDrafts[r.code].qty : r.inTransitQty}"
                id="orderQtyInput_${r.code}"
                oninput="onOrderDraftInput('${r.code}')"
                onchange="onOrderQtyInputBlurOrChange('${r.code}', this)"
                onkeydown="handleOrderRowKeydown(event, '${r.code}')"
                title="발주 수량 입력 시 총가용재고·예상소진일이 즉시 연동되며, 엔터(Enter) 또는 [선택 제품 일괄 반영] 클릭 시 발주 현황판으로 넘어갑니다"
                class="w-20 border ${r.inTransitQty > 0 ? 'border-indigo-500 bg-indigo-50 text-indigo-900' : 'border-slate-300 bg-white text-slate-700'} ${pendingOrderDrafts[r.code] !== undefined ? 'ring-2 ring-amber-400 bg-amber-50' : ''} rounded px-1.5 py-1 text-right font-extrabold focus:outline-none focus:border-indigo-600"><div><button type="button" class="od-step" aria-label="발주 수량 증가" onmousedown="event.preventDefault()" onclick="odStep(this,1)">+</button><button type="button" class="od-step" aria-label="발주 수량 감소" onmousedown="event.preventDefault()" onclick="odStep(this,-1)">−</button></div></div>
              <button type="button" onclick="openAddOrderEntryModal('${r.code}')" class="od-action od-add" title="동일 품목 추가 차수(2차·3차...) 분리 발주 등록">+ 차수</button>
            </div>
            ${(r.orderEntries && r.orderEntries.length > 1) ? `<div class="text-[10px] text-indigo-700 font-extrabold mt-0.5">${r.orderEntries.length}차수 분할발주중</div>` : ''}
          </td>
          <td class="p-2 text-center">
            <div class="balju-date-cell">
              <input type="date" value="${pendingOrderDrafts[r.code]?.orderDate !== undefined ? pendingOrderDrafts[r.code].orderDate : r.orderDate}"
                id="orderDateInput_${r.code}"
                onchange="handleOrderDateChange('${r.code}', this.value)"
                onkeydown="handleOrderRowKeydown(event, '${r.code}')"
                title="발주일자 선택 시 리드타임 기준 입고예정일이 자동 계산되며, 엔터(Enter) 입력 시 발주 현황판에 반영됩니다"
                class="balju-date-input border border-slate-300 rounded px-1.5 py-1 text-[11px] bg-white focus:outline-none">              <input type="hidden" value="${pendingOrderDrafts[r.code]?.etaDate !== undefined ? pendingOrderDrafts[r.code].etaDate : r.etaDate}"                id="etaDateInput_${r.code}">
            </div>
          </td>











          <td id="availCell_${r.code}" class="p-2 text-right font-bold">${r.totalAvailable.toLocaleString()}개</td>
          <td class="p-2 text-right od-muted">${r.targetStock.toLocaleString()}개</td>
          <td id="depletionCell_${r.code}" class="p-2 text-center font-medium ${r.statusKey === 'URGENT' ? 'od-urgent' : ''}">${r.depletionDateStr}</td>
          <td class="p-2 text-right">
            ${r.recOrderPcs > 0 ? `
<div class="od-recommend">${r.recOrderPcs.toLocaleString()}개 <small>${r.recOrderBoxes.toLocaleString()}박스</small></div>

<button type="button" onclick="applyRecommendedOrder('${r.code}', ${r.recOrderPcs})" class="od-action od-apply">추천량 적용</button>
            ` : (r.leadTimeSalesQty > 0 ? `<span class="od-muted" title="현재 가용재고가 충분함 (리드타임 판매량: ${r.leadTimeSalesQty.toLocaleString()}개)">0개</span>` : '<span class="od-muted">-</span>')}
          </td>
          <td class="text-center">
            <span class="od-pill" data-kind="${kind}" title="${escapeHtml(r.statusLabel)}">${escapeHtml(label)}</span>
            ${note ? `<small class="od-note">${escapeHtml(note)}</small>` : ''}
          </td>
          <td class="text-center">
            <button type="button" onclick="openProductHistoryModal('${r.code}')" class="od-action od-hist" aria-label="${escapeHtml(r.name)} 발주 이력 ${historyCount}건">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3 11a9 9 0 1 1 2 7M3 5v6h6M12 7v5l3 2"/></svg>
              이력 <small>${historyCount}</small>
            </button>
          </td>
        </tr>
      `;
    },54);
    const footMonthCells = [1,2,3,4,5,6,7,8,9,10,11,12].map(m =>
      `<td class="p-2.5 text-right col-monthly ${monthlyCls}">${sumMonths[m].toLocaleString()}</td>`
    ).join('');
    tfoot.innerHTML = `
      <tr class="font-extrabold text-xs whitespace-nowrap">
        <td colspan="3" class="p-2.5 text-right">조회 품목 합계 (${rows.length.toLocaleString()}품목)</td>
        ${footMonthCells}
        <td class="p-2.5 text-right text-blue-200">${sumYearTotal.toLocaleString()}</td>
        <td class="p-2.5 text-right">-</td>
        <td class="p-2.5 text-right text-emerald-300">${sumStockGj.toLocaleString()}개</td>
        <td class="p-2.5 text-center text-indigo-300">${sumTransitPcs.toLocaleString()}개</td>
        <td  class="p-2.5 text-center">-</td>
        <td class="p-2.5 text-right">${sumAvail.toLocaleString()}개</td>
        <td class="p-2.5 text-right text-slate-400">${sumTarget.toLocaleString()}개</td>
        <td class="p-2.5 text-center">-</td>
        <td class="p-2.5 text-right text-amber-300">${sumRecPcs.toLocaleString()}개</td>
<td colspan="2"></td>
      </tr>
    `;
    updateBatchTargetBadge();
    updatePendingDraftBadge();
    if (tableContainer) {
      tableContainer.scrollTop = tcScrollTop;
      tableContainer.scrollLeft = tcScrollLeft;
    }
    window.scrollTo(winScrollX, winScrollY);
  }
  