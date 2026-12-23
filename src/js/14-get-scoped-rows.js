function getScopedRows() {
    return calculatedRows.filter(r => currentScope === 'ALL' ? true : r.in_prod_list);
  }

  function clearActiveOrderSearch() {
    const el = $id('activeOrderSearchInput');
    if (el) {
      el.value = '';
      updateKpiAndActiveOrders();
    }
  }
  function onActiveOrderSortChange(val) {
    activeOrderSortMode = val || 'ORDER_DATE_ASC';
    const sel = $id('activeOrderSortSelect');
    if (sel && sel.value !== activeOrderSortMode) sel.value = activeOrderSortMode;
    updateKpiAndActiveOrders();
  }
  function toggleActiveOrderHeaderSort(field) {
    const mapAscDesc = {
      ORDER_DATE: ['ORDER_DATE_ASC', 'ORDER_DATE_DESC'],
      NAME: ['NAME_ASC', 'NAME_DESC'],
      MFG: ['MFG_ASC', 'MFG_DESC'],
      ETA: ['ETA_ASC', 'ETA_DESC'],
      DEPLETION: ['DEPLETION_ASC', 'DEPLETION_DESC'],
      QTY: ['QTY_DESC', 'QTY_ASC']
    };
    const pair = mapAscDesc[field];
    if (!pair) return;
    activeOrderSortMode = (activeOrderSortMode === pair[0]) ? pair[1] : pair[0];
    const sel = $id('activeOrderSortSelect');
    if (sel && Array.from(sel.options).some(o => o.value === activeOrderSortMode)) { sel.value = activeOrderSortMode; }
    updateKpiAndActiveOrders();
  }
  function updateKpiAndActiveOrders() {
    const historyList = syncActiveOrdersToHistory();
    const scoped = getScopedRows();
    const longLtCnt = scoped.filter(r => r.leadTimeDays >= 180).length;
    const urgentCnt = scoped.filter(r => r.statusKey === 'URGENT').length;
    const activeProductRows = calculatedRows.filter(r => r.inTransitQty > 0);
    const transitSumPcs = activeProductRows.reduce((acc, r) => acc + r.inTransitQty, 0);
    const seasonCnt = scoped.filter(r => r.statusKey === 'SEASON_OUT').length;
    const baseDateStr = getBaseDateStr();
    const baseDate = new Date(baseDateStr);
    const allOrderEntries = [];
    activeProductRows.forEach(r => {
      const entries = (r.orderEntries && r.orderEntries.length > 0)
        ? r.orderEntries
        : [{ id: 'ORD_1', qty: r.inTransitQty, orderDate: r.orderDate, etaDate: r.etaDate, memo: r.orderMemo || '' }];
      const totalBatches = entries.length;
      const unitPrice = parseFloat(r.unitPrice || r.price || 0) || 0;
      entries.forEach((ent, idx) => {
        const { ddayStr: entDdayStr, isDelayed: entDelayed } = calcDdayInfo(ent.etaDate, ent.qty, baseDate);
        const entryAmount = (ent.qty || 0) * (unitPrice > 0 ? unitPrice : 1);
        allOrderEntries.push({ row: r, entry: ent, batchSeq: idx + 1, totalBatches, entDdayStr, entDelayed, entryAmount });
      });
    });
    const subtotalEl = $id('dashboardSubtotalsBar');
    if (subtotalEl) {
      const mfgSubtotalMap = {};
    const scopedRows = activeProductRows;
      scopedRows.forEach(r => {
        const effectiveQty = r.inTransitQty > 0 ? r.inTransitQty : 0;
        if (effectiveQty <= 0) return;
        const mfg = r.manufacturer || '미지정';
        if (!mfgSubtotalMap[mfg]) mfgSubtotalMap[mfg] = { mfg, itemCount: 0, totalQty: 0, totalAmount: 0, hasPrice: false };
        const uPrice = parseFloat(r.unitPrice || r.price || 0) || 0;
        mfgSubtotalMap[mfg].itemCount += 1;
        mfgSubtotalMap[mfg].totalQty += effectiveQty;
        mfgSubtotalMap[mfg].totalAmount += effectiveQty * (uPrice > 0 ? uPrice : 1);
        if (uPrice > 0) mfgSubtotalMap[mfg].hasPrice = true;
      });
      const mfgSubtotals = Object.values(mfgSubtotalMap).sort((a, b) => (b.totalAmount - a.totalAmount) || (b.totalQty - a.totalQty));
      if (mfgSubtotals.length > 0) {
        subtotalEl.innerHTML = `
          <div class="flex flex-wrap items-center gap-2">
            <span class="font-extrabold text-slate-800 shrink-0">제조사별 발주 소계 (금액·수량 내림차순):</span>
            ${mfgSubtotals.map((s, idx) => `
              <div onclick="filterByManufacturerQuick('${s.mfg.replace(/'/g, "\\'")}')" class="inline-flex items-center gap-1.5 bg-white hover:bg-amber-50 border border-slate-300 rounded-lg px-2.5 py-1 shadow-2xs cursor-pointer transition">
                <span class="text-[10px] font-black text-slate-400">#${idx + 1}</span>
                ${renderManufacturerBadge(s.mfg, false)}
                <span class="font-extrabold text-slate-900">${s.hasPrice ? s.totalAmount.toLocaleString() + '원' : s.totalQty.toLocaleString() + '개'}</span>
                <span class="text-[11px] text-slate-500">(${s.itemCount}품목${s.hasPrice ? ' · ' + s.totalQty.toLocaleString() + '개' : ''})</span>
              </div>
            `).join('')}
          </div>
        `;
        subtotalEl.classList.remove('hidden');
      } else {
subtotalEl.innerHTML='';
subtotalEl.classList.add('hidden');
      }
    }
    const activeBadge = $id('boardActiveCountBadge');
    const histBadge = $id('boardHistoryCountBadge');
    if (activeBadge) activeBadge.textContent = `${allOrderEntries.length}건`;
    if (histBadge) histBadge.textContent = `${historyList.length}건`;
    const totalItemsEl = $id('kpiTotalItems');
    const subTotalEl = $id('kpiSubTotal');
    if (totalItemsEl) totalItemsEl.textContent = `${scoped.length.toLocaleString()}품목`;
    if (subTotalEl) {
      subTotalEl.textContent = currentScope === 'PROD_LIST'
        ? `제품리스트 ${masterProducts.length}품목 (180일↑ 리드타임: ${longLtCnt}품목)`
        : `전체 창고품목 ${itemsData.length.toLocaleString()}품목 (제품리스트 ${masterProducts.length}품목 포함)`;
    }
    $id('kpiUrgentItems').textContent = `${urgentCnt.toLocaleString()}건`;
    $id('kpiTransitSum').textContent = `${transitSumPcs.toLocaleString()}개`;
    $id('kpiTransitSub').textContent = `${activeProductRows.length}품목 · ${allOrderEntries.length}건`;
    $id('kpiSeasonOut').textContent = `${seasonCnt.toLocaleString()}건`;
    const delayed=allOrderEntries.filter(item=>item.entDelayed);
    const received=historyList.filter(h=>h.status==='RECEIVED');
    const count=allOrderEntries.length;
    const boardCount = $id('odCount');
    boardCount.hidden = count === 0;
    boardCount.textContent = count.toLocaleString('ko-KR');
    boardCount.parentElement.setAttribute('aria-label', '발주 현황, 진행 중 ' + count + '건');
    $id('odWaiting').textContent=count+'건';
    $id('odUrgent').textContent=urgentCnt+'건';
    const fmt=n=>Number(n).toLocaleString('ko-KR');
    [fmt(count)+'건',fmt(transitSumPcs)+'개',fmt(delayed.length)+'건',fmt(received.length)+'건'].forEach((v,i)=>$id('odBoard'+i).textContent=v);
    [activeProductRows.length+'개 품목','진행 중인 전체 발주',baseDateStr+' 기준','누적 '+fmt(received.reduce((n,h)=>n+Number(h.qty||0),0))+'개'].forEach((v,i)=>$id('odNote'+i).textContent=v);
    window.orderSync?.();
    const summaryTextEl = $id('activeOrdersSummaryText');
    const activeBodyEl = $id('activeOrdersBody');
    const searchKw = cleanKey($id('activeOrderSearchInput')?.value || '');
    const compareDateStr = (a, b, asc = true) => {
      const va = (!a || a === '-' || a === '미지정' || a === '소진 없음' || a === '10년 이상') ? (asc ? '9999-99-99' : '0000-00-00') : a;
      const vb = (!b || b === '-' || b === '미지정' || b === '소진 없음' || b === '10년 이상') ? (asc ? '9999-99-99' : '0000-00-00') : b;
      return asc ? va.localeCompare(vb) : vb.localeCompare(va);
    };
    if (activeOrderBoardTab === 'HISTORY') {
      const statusFilterVal = $id('boardHistoryStatusFilter')?.value || 'ALL';
      let filteredHist = historyList.filter(h => {
        if (statusFilterVal !== 'ALL' && h.status !== statusFilterVal) return false;
        if (searchKw) {
          const target = cleanKey(`${h.code}${h.manufacturer}${h.name}${h.spec}${h.manager}${h.memo || ''}${h.orderDate}${h.receivedDate}`);
          if (!target.includes(searchKw)) return false;
        }
        return true;
      });
      filteredHist.sort((a, b) => {
        const m = activeOrderSortMode;
        if (m === 'ORDER_DATE_ASC') return compareDateStr(a.orderDate, b.orderDate, true) || (a.name || '').localeCompare(b.name || '', 'ko');
        if (m === 'ORDER_DATE_DESC') return compareDateStr(a.orderDate, b.orderDate, false) || (a.name || '').localeCompare(b.name || '', 'ko');
        if (m === 'NAME_ASC') return (a.name || '').localeCompare(b.name || '', 'ko');
        if (m === 'NAME_DESC') return (b.name || '').localeCompare(a.name || '', 'ko');
        if (m === 'MFG_ASC') return (a.manufacturer || '').localeCompare(b.manufacturer || '', 'ko') || (a.name || '').localeCompare(b.name || '', 'ko');
        if (m === 'MFG_DESC') return (b.manufacturer || '').localeCompare(a.manufacturer || '', 'ko') || (a.name || '').localeCompare(b.name || '', 'ko');
        if (m === 'ETA_ASC') return compareDateStr(a.receivedDate || a.etaDate, b.receivedDate || b.etaDate, true);
        if (m === 'ETA_DESC') return compareDateStr(a.receivedDate || a.etaDate, b.receivedDate || b.etaDate, false);
        if (m === 'QTY_DESC') return ((b.qty || 0) - (a.qty || 0));
        if (m === 'QTY_ASC') return ((a.qty || 0) - (b.qty || 0));
        return ((b.qty || 0) - (a.qty || 0));
      });
      const recvCnt = filteredHist.filter(h => h.status === 'RECEIVED').length;
      const recvSumQty = filteredHist.filter(h => h.status === 'RECEIVED').reduce((a, b) => a + (b.qty || 0), 0);
      const totalHistQty = filteredHist.reduce((a, b) => a + (b.qty || 0), 0);
      summaryTextEl.innerHTML = `조회된 발주이력 <b class="text-amber-300 font-extrabold">${filteredHist.length}건</b> (입고완료 ${recvCnt}건 · ${recvSumQty.toLocaleString()}개 / 전체 수량합계 ${totalHistQty.toLocaleString()}개)`;
      if (historyList.length === 0) {
        activeBodyEl.innerHTML = `
          <div class="text-xs text-slate-700 py-4 px-4 text-center bg-white rounded-lg border border-slate-300 font-medium shadow-inner flex flex-col items-center gap-2">
            <div>아직 누적된 발주·입고 이력이 없습니다. 발주 등록이나 <b>[입고완료]</b> 처리 시 자동으로 이곳에 기록됩니다.</div>
            <button type="button" onclick="openProductHistoryModal('')" class="bg-indigo-600 hover:bg-indigo-700 text-white font-bold px-3.5 py-1.5 rounded-lg shadow-xs transition">
              과거 발주·입고 기록 수동으로 추가하기
            </button>
          </div>
        `;
      } else {
        activeBodyEl.innerHTML = `
          <div class="overflow-x-auto border border-slate-300 rounded-lg shadow-sm bg-white">
            <table class="w-full text-left border-collapse text-xs text-slate-800">
              <thead>
                <tr class="bg-slate-200 text-slate-950 font-extrabold border-b-2 border-slate-400 whitespace-nowrap select-none">
                  <th class="p-2.5">품목코드</th>
                  <th onclick="toggleActiveOrderHeaderSort('MFG')" class="p-2.5 hover:bg-slate-300 cursor-pointer transition">제조사 ↕</th>
                  <th onclick="toggleActiveOrderHeaderSort('NAME')" class="p-2.5 hover:bg-slate-300 cursor-pointer transition">품목명 / 규격 ↕</th>
                  <th class="p-2.5 text-center bg-indigo-100 text-indigo-950">발주차수</th>
                  <th class="p-2.5 text-center">담당자</th>
                  <th class="p-2.5 text-center">상태 구분</th>
                  <th onclick="toggleActiveOrderHeaderSort('QTY')" class="p-2.5 bg-amber-200 hover:bg-amber-300 text-right cursor-pointer transition">발주수량(개) ↕</th>
                  <th onclick="toggleActiveOrderHeaderSort('ORDER_DATE')" class="p-2.5 hover:bg-slate-300 text-center cursor-pointer transition">발주일자 ↕</th>
                  <th class="p-2.5 text-center">입고예정일</th>
                  <th onclick="toggleActiveOrderHeaderSort('ETA')" class="p-2.5 hover:bg-slate-300 text-center cursor-pointer transition">실제입고일 ↕</th>
                  <th class="p-2.5 text-center">소요일 / 차이</th>
                  <th class="p-2.5">비고 (메모)</th>
                  <th class="p-2.5 text-center">관리</th>
                </tr>
              </thead>
              <tbody class="divide-y divide-slate-200">
                ${filteredHist.length === 0 ? `
                  <tr><td colspan="13" class="p-6 text-center text-slate-400">검색 조건에 일치하는 발주 이력이 없습니다.</td></tr>
                ` : filteredHist.map((h, hIdx) => `
                  <tr class="odd:bg-white even:bg-slate-50/90 hover:bg-indigo-50/50 transition whitespace-nowrap">
                    <td class="p-2.5 font-mono text-slate-600 font-semibold">${escapeHtml(h.code)}</td>
                    <td class="od-mfg">${renderManufacturerBadge(h.manufacturer)}</td>
                    <td class="od-product">
                      <button type="button" onclick="openProductHistoryModal('${h.code}')" class="od-item">${escapeHtml(h.name)}</button>
<span class="od-code">${escapeHtml(h.spec || "-")}</span>
                    </td>
                    <td class="p-2.5 text-center">
                      <span class="inline-block bg-indigo-100 text-indigo-900 border border-indigo-300 font-extrabold px-2 py-0.5 rounded-md text-[11px]">${escapeHtml(formatBatchSeqLabel(h.batchSeqLabel,h.orderDate,1))}</span>
                    </td>
                    <td class="p-2.5 text-center font-semibold text-slate-700">${escapeHtml(h.manager || "-")}</td>
<td class="text-center"><span class="od-pill" data-kind="${h.status==="RECEIVED"?"SAFE":h.status==="CANCELED"?"CANCELED":"TRANSIT"}">${h.status==="RECEIVED"?"입고 완료":h.status==="CANCELED"?"발주 취소":"발주 진행"}</span></td>
                    <td class="p-2.5 text-right font-extrabold text-slate-900 bg-amber-50/60">${(h.qty || 0).toLocaleString()}개</td>
                    <td class="p-2.5 text-center font-semibold text-slate-700">${h.orderDate || '-'}</td>
                    <td class="p-2.5 text-center text-slate-600">${h.etaDate || '-'}</td>
                    <td class="p-2.5 text-center font-extrabold ${h.receivedDate ? 'text-emerald-700' : 'text-slate-400'}">${h.receivedDate || (h.status === 'ACTIVE' ? '입고대기' : '-')}</td>
                    <td class="p-2.5 text-center">${renderLeadTimeDiffBadge(h.plannedLeadTimeDays, h.actualLeadTimeDays)}</td>
                    <td class="p-2.5 max-w-[200px] truncate text-slate-700" title="${escapeHtml(h.memo)}">${h.memo ? escapeHtml(h.memo) : '<span class="text-slate-300">-</span>'}</td>
<td><div class="od-management">
                      <button type="button" onclick="openProductHistoryModal('${h.code}')" title="해당 품목 발주이력 상세 타임라인 보기">품목이력</button>
                      <button type="button" onclick="openProductHistoryModal('${h.code}', '${h.id}')">수정</button>
                      <button type="button" onclick="deletePhHistoryRecord('${h.id}')" class="od-danger">삭제</button>
</div></td>
                  </tr>
                `).join('')}
              </tbody>
              <tfoot>
                <tr class="bg-slate-800 font-extrabold text-white border-t border-slate-700">
                  <td colspan="6" class="p-2.5 text-right">조회된 발주이력 수량 합계 (${filteredHist.length}건)</td>
                  <td class="p-2.5 text-right text-amber-300 text-sm">${totalHistQty.toLocaleString()}개</td>
                  <td colspan="6" class="p-2.5 text-left text-xs text-slate-300">입고완료 합계: ${recvSumQty.toLocaleString()}개 (${recvCnt}건)</td>
                </tr>
              </tfoot>
            </table>
          </div>
        `;
      }
      return;
    }
    let filteredEntries = allOrderEntries.filter(item => {
      if (!searchKw) return true;
      const r = item.row;
      const e = item.entry;
      const target = cleanKey(`${r.code}${r.manufacturer}${r.name}${r.spec}${r.manager}${e.memo || ''}${item.batchSeq}차`);
      return target.includes(searchKw);
    });
    filteredEntries.sort((a, b) => {
      const m = activeOrderSortMode;
      if (m === 'QTY_DESC') return (b.entryAmount - a.entryAmount) || (b.entry.qty - a.entry.qty) || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'QTY_ASC') return (a.entryAmount - b.entryAmount) || (a.entry.qty - b.entry.qty) || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'ORDER_DATE_ASC') return compareDateStr(a.entry.orderDate, b.entry.orderDate, true) || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'ORDER_DATE_DESC') return compareDateStr(a.entry.orderDate, b.entry.orderDate, false) || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'NAME_ASC') return a.row.name.localeCompare(b.row.name, 'ko') || (a.batchSeq - b.batchSeq);
      if (m === 'NAME_DESC') return b.row.name.localeCompare(a.row.name, 'ko') || (a.batchSeq - b.batchSeq);
      if (m === 'MFG_ASC') return (a.row.manufacturer || '').localeCompare(b.row.manufacturer || '', 'ko') || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'MFG_DESC') return (b.row.manufacturer || '').localeCompare(a.row.manufacturer || '', 'ko') || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'ETA_ASC') return compareDateStr(a.entry.etaDate, b.entry.etaDate, true) || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'ETA_DESC') return compareDateStr(a.entry.etaDate, b.entry.etaDate, false) || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'DEPLETION_ASC') return compareDateStr(a.row.depletionDateStr, b.row.depletionDateStr, true) || a.row.name.localeCompare(b.row.name, 'ko');
      if (m === 'DEPLETION_DESC') return compareDateStr(a.row.depletionDateStr, b.row.depletionDateStr, false) || a.row.name.localeCompare(b.row.name, 'ko');
      return (b.entryAmount - a.entryAmount) || (b.entry.qty - a.entry.qty);
    });
    if (allOrderEntries.length === 0) {
summaryTextEl.textContent='진행 중인 발주가 없습니다.';
      activeBodyEl.innerHTML = `
        <div class="text-xs text-amber-950 py-3 px-4 text-center bg-amber-50 rounded-lg border border-amber-300 font-medium shadow-inner flex flex-wrap items-center justify-center gap-3">
<button type="button" onclick="orderView('write')">발주서 작성으로 이동</button>
          <button type="button" onclick="setOrderBoardTab('HISTORY')" class="bg-slate-800 hover:bg-slate-700 text-amber-300 font-bold px-3 py-1 rounded-md transition">
            입고완료·과거 발주이력 보기 (${historyList.length}건) →
          </button>
        </div>
      `;
    } else {
      const totalActivePcs = filteredEntries.reduce((a, b) => a + (b.entry.qty || 0), 0);
      summaryTextEl.innerHTML = `총 <b class="text-amber-300 font-extrabold">${activeProductRows.length}품목 (${allOrderEntries.length}건)</b> 발주 진행 중 | 조회 합계: <b class="text-amber-300 font-extrabold">${totalActivePcs.toLocaleString()}개</b>`;
      activeBodyEl.innerHTML = `
        <div class="overflow-x-auto border border-slate-300 rounded-lg shadow-sm bg-white">
          <table class="w-full text-left border-collapse text-xs text-slate-800">
            <thead>
              <tr class="bg-slate-200 text-slate-950 font-extrabold border-b-2 border-slate-400 whitespace-nowrap select-none">
                <th class="p-2.5 bg-slate-200 text-slate-950 font-extrabold">품목코드</th>
                <th onclick="toggleActiveOrderHeaderSort('MFG')" class="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-950 font-extrabold cursor-pointer transition" title="클릭하여 제조사순 정렬">제조사 ↕</th>
                <th onclick="toggleActiveOrderHeaderSort('NAME')" class="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-950 font-extrabold cursor-pointer transition" title="클릭하여 제품명순 정렬">품목명 / 규격 ↕</th>
                <th class="p-2.5 bg-indigo-100 text-indigo-950 font-extrabold text-center">발주차수</th>
                <th class="p-2.5 bg-slate-200 text-slate-950 font-extrabold text-center">담당자</th>
                <th class="p-2.5 bg-slate-200 text-slate-950 font-extrabold text-right">잘넷 현재고</th>
                <th onclick="toggleActiveOrderHeaderSort('QTY')" class="p-2.5 bg-amber-300 hover:bg-amber-400 text-slate-950 font-extrabold text-right cursor-pointer transition" title="클릭하여 발주수량순 정렬">발주 수량(개) ↕</th>
                <th onclick="toggleActiveOrderHeaderSort('ORDER_DATE')" class="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-950 font-extrabold text-center cursor-pointer transition" title="클릭하여 발주일자순 정렬">발주일자 ↕</th>
                <th onclick="toggleActiveOrderHeaderSort('ETA')" class="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-950 font-extrabold text-center cursor-pointer transition" title="클릭하여 입고예정일순 정렬">입고예정일 ↕</th>
                <th class="p-2.5 bg-slate-200 text-slate-950 font-extrabold text-right">가용 재고</th>
                <th onclick="toggleActiveOrderHeaderSort('DEPLETION')" class="p-2.5 bg-slate-200 hover:bg-slate-300 text-slate-950 font-extrabold text-center cursor-pointer transition" title="클릭하여 예상소진일순 정렬">예상 소진일 ↕</th>
                <th class="p-2.5 bg-slate-200 text-slate-950 font-extrabold">비고 (메모)</th>
                <th class="p-2.5 bg-slate-200 text-slate-950 font-extrabold text-center">관리</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-slate-200">
              ${filteredEntries.length === 0 ? `
                <tr><td colspan="13" class="p-6 text-center text-slate-400">발주 현황판 검색 조건에 일치하는 발주 내역이 없습니다.</td></tr>
              ` : filteredEntries.map(item => {
                const r = item.row;
                const ent = item.entry;
                const itemBatchLabel=formatBatchSeqLabel(item.entry&&item.entry.batchSeqLabel,item.entry&&item.entry.orderDate,item.batchSeq);
const seqBadge=`<span class="inline-block bg-indigo-100 text-indigo-900 border border-indigo-300 text-[11px] font-extrabold px-2 py-0.5 rounded-md">${escapeHtml(itemBatchLabel)}</span>`;
                const memoDisplay = ent.memo
                  ? `<button type="button" onclick="openOrderMemoModal('${r.code}', '${ent.id}')" class="od-memo inline-block max-w-[160px] truncate" title="${escapeHtml(ent.memo)}">${escapeHtml(ent.memo)}</button>`
                  : `<button type="button" onclick="openOrderMemoModal('${r.code}', '${ent.id}')" class="od-memo">+ 메모</button>`;
                return `
                  <tr class="odd:bg-white even:bg-slate-50/90 hover:bg-amber-50/70 transition whitespace-nowrap">
                    <td class="p-2.5 font-mono text-slate-600 font-semibold">${escapeHtml(r.code)}</td>
                    <td class="od-mfg">${renderManufacturerBadge(r.manufacturer)}</td>
                    <td class="od-product">
                      <button type="button" onclick="openProductOrderDetailModal('${r.code}')" class="od-item">${escapeHtml(r.name)}</button>
<span class="od-code">${escapeHtml(r.spec || "-")}</span>
                    </td>
                    <td class="p-2.5 text-center bg-indigo-50/40">${seqBadge}</td>
                    <td class="p-2.5 text-center font-semibold text-slate-700">${escapeHtml(r.manager || "-")}</td>
                    <td class="p-2.5 text-right font-bold text-slate-700">${r.stock_gj.toLocaleString()}개</td>
                    <td class="p-2.5 text-right font-extrabold text-amber-950 bg-amber-100/70 text-sm">
                      ${ent.qty.toLocaleString()}개
                      ${item.totalBatches > 1 ? `<div class="text-[10px] text-amber-800 font-semibold">품목합계: ${r.inTransitQty.toLocaleString()}개</div>` : ''}
                    </td>
                    <td class="p-2.5 text-center font-medium text-slate-700">${ent.orderDate || '-'}</td>
                    <td class="p-2.5 text-center">
                      <span class="font-semibold text-slate-800">${ent.etaDate || '미지정'}</span>
<span class="od-when ${item.entDelayed ? "late" : ""}">${item.entDdayStr}</span>
                    </td>
                    <td class="p-2.5 text-right font-extrabold text-emerald-700 bg-emerald-50/50">${r.totalAvailable.toLocaleString()}개</td>
                    <td class="p-2.5 text-center font-semibold text-slate-700">${r.depletionDateStr}</td>
                    <td class="p-2.5">${memoDisplay}</td>
                    <td class="p-2.5 text-center whitespace-nowrap">
<div class="od-management">
                        <button type="button" onclick="markOrderReceived('${r.code}', '${ent.id}')" class="od-receive" title="입고완료 처리 및 잘넷 재고 합산">입고완료</button>
                        <button type="button" onclick="openPoModalForEntry('${r.code}', '${ent.id}')" title="이 차수 수량만 사내 표준 발주서로 출력">발주서</button> <button type="button" onclick="openOrderEditModal('${r.code}', '${ent.id}', false)" title="수량, 발주일, 입고예정일, 비고(메모) 수정">수정</button>
                        <button type="button" onclick="cancelOrderEntry('${r.code}', '${ent.id}')" class="od-danger" title="해당 발주 차수 취소">취소</button>
                      </div>
                    </td>
                  </tr>
                `;
              }).join('')}
            </tbody>
            <tfoot>
              <tr class="bg-slate-800 font-extrabold text-white border-t border-slate-700">
                <td colspan="6" class="p-2.5 text-right">발주 현황판 조회 수량 합계 (${filteredEntries.length}건 / 전체 ${activeProductRows.length}품목)</td>
                <td class="p-2.5 text-right text-amber-300 text-sm">${totalActivePcs.toLocaleString()}개</td>
                <td colspan="6" class="p-2.5"></td>
              </tr>
            </tfoot>
          </table>
        </div>
      `;
    }
  }
  