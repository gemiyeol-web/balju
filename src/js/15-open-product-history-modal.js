function openProductHistoryModal(code = '', editHistId = '') {
    syncActiveOrdersToHistory();
    currentHistoryModalCode = code || '';
    const sel = $id('phProductSelect');
    if (sel) {
      const allItems = itemsData.length > 0 ? itemsData : masterProducts;
      sel.innerHTML = `<option value="">전체 품목 통합 발주이력 보기</option>` +
        allItems.map(it => `<option value="${it.code}">[${it.manufacturer || '미지정'}] ${it.name} (${it.code})</option>`).join('');
      sel.value = currentHistoryModalCode;
    }
    resetPhHistoryForm();
    renderProductHistoryModal();
    setModalOpen('productHistoryModal', true);
    if (editHistId) editPhHistoryRecord(editHistId);
  }
  function closeProductHistoryModal() { setModalOpen('productHistoryModal', false); }
  function onPhProductSelectChange(newCode) {
    currentHistoryModalCode = newCode || '';
    resetPhHistoryForm();
    renderProductHistoryModal();
  }
  function computeNextBatchSeqLabel(code,orderDateStr=""){
  const targetDate=String(orderDateStr||getBaseDateStr()||"").trim();
  const yy=getShortYear2(targetDate);
  if(!code)return `${yy}년 1차`;
  const row=findProductByCode(code);
  const rawMfg=String(row&&row.manufacturer||"").trim();
  const useMfgScope=Boolean(rawMfg&&rawMfg!=="미지정");
  const mfgCodeSet=new Set([code]);
  if(useMfgScope){
    (Array.isArray(itemsData)?itemsData:[]).forEach(it=>{if(it&&it.code&&String(it.manufacturer||"").trim()===rawMfg)mfgCodeSet.add(it.code);});
    (Array.isArray(masterProducts)?masterProducts:[]).forEach(p=>{if(p&&p.code&&String(p.manufacturer||"").trim()===rawMfg)mfgCodeSet.add(p.code);});
  }
  const seenIds=new Set();
  let maxSeq=0;
  const distinctDates=new Set();
  const sameDateOther=[];
  const sameDateSelf=new Set();
  const parseSeqInYear=(label,oDate)=>{
    const raw=String(label||"").trim();
    const mY=raw.match(/^(\d{2,4})\s*년\s*(\d+)\s*차/);
    if(mY){return mY[1].slice(-2)===yy?(parseInt(mY[2],10)||0):-1;}
    if(getShortYear2(oDate)===yy){
      const mS=raw.match(/(\d+)\s*차/);
      return mS?(parseInt(mS[1],10)||0):0;
    }
    return -1;
  };
  const inspect=(itemCode,label,oDate,id,isActive)=>{
    if(id){const uid=`${itemCode}__${id}`;if(seenIds.has(uid))return;seenIds.add(uid);}
    const seq=parseSeqInYear(label,oDate);
    if(seq<0)return;
    if(seq>0)maxSeq=Math.max(maxSeq,seq);
    else if(oDate)distinctDates.add(oDate);
    if(useMfgScope&&isActive&&targetDate&&oDate===targetDate&&seq>0){
      const normLbl=`${yy}년 ${seq}차`;
      if(itemCode===code)sameDateSelf.add(normLbl);
      else sameDateOther.push({seq,label:normLbl});
    }
  };
  const saved=SafeStorage.get(STORAGE_KEY_ORDERS,{})||{};
  Object.keys(saved).forEach(c=>{
    if(!mfgCodeSet.has(c))return;
    const rec=saved[c];
    const ents=Array.isArray(rec&&rec.entries)?rec.entries:((parseInt(rec&&rec.qty,10)||0)>0?[rec]:[]);
    ents.forEach((e,i)=>{if(e&&(parseInt(e.qty,10)||0)>0)inspect(c,e.batchSeqLabel||`${i+1}차`,e.orderDate,e.id||`E_${i}`,true);});
  });
  getSavedOrderHistory().forEach(h=>{
    if(!h||h.status==="CANCELED")return;
    const hMfg=String(h.manufacturer||"").trim();
    const match=useMfgScope?(hMfg===rawMfg||mfgCodeSet.has(h.code)):(h.code===code);
    if(!match)return;
    inspect(h.code,h.batchSeqLabel,h.orderDate,h.entryId||h.id,h.status==="ACTIVE");
  });
  if(sameDateOther.length>0){
    sameDateOther.sort((a,b)=>b.seq-a.seq);
    const cand=sameDateOther.find(x=>!sameDateSelf.has(x.label));
    if(cand)return cand.label;
  }
  const baseSeq=maxSeq>0?maxSeq:distinctDates.size;
  return `${yy}년 ${baseSeq+1}차`;
}
function resetPhHistoryForm() {
    const snap = getProductInfoSnapshot(currentHistoryModalCode);
    const todayStr = getBaseDateStr();
    setFormValues({
      phEditHistoryId: '', phInputStatus: 'RECEIVED', phInputBatchSeq: computeNextBatchSeqLabel(currentHistoryModalCode),
      phInputQty: '100', phInputOrderDate: todayStr, phInputEtaDate: calcEtaFromOrderDate(todayStr, snap.plannedLeadTimeDays || 90),
      phInputReceivedDate: todayStr, phInputMemo: ''
    });
    $id('phFormTitle').textContent = currentHistoryModalCode
      ? `[${snap.name}] 과거 발주·입고 기록 수동 추가`
      : `과거 발주·입고 기록 수동 추가 (상단 '조회 품목 전환'에서 품목을 먼저 선택해 주세요)`;
    $id('phSaveBtn').textContent = '이력 저장';
  }
  function onPhStatusSelectChange() {
    const st = $id('phInputStatus').value;
    const recvInput = $id('phInputReceivedDate');
    if (st === 'RECEIVED') {
      if (!recvInput.value) { recvInput.value = getBaseDateStr(); }
    } else {
      recvInput.value = '';
    }
  }
  function onPhOrderDateChange() {
    const orderDate = $id('phInputOrderDate').value;
    const snap = getProductInfoSnapshot(currentHistoryModalCode);
    if (orderDate) { $id('phInputEtaDate').value = calcEtaFromOrderDate(orderDate, snap.plannedLeadTimeDays || 90); }
  }
  function renderProductHistoryModal() {
    const historyList = getSavedOrderHistory();
    const code = currentHistoryModalCode;
    const snap = code ? getProductInfoSnapshot(code) : null;
    const titleEl = $id('phModalTitle');
    const subEl = $id('phModalSub');
    if (snap) {
      titleEl.innerHTML = `[${snap.code}] ${snap.name} <span class="text-sm font-normal text-slate-500">(${snap.manufacturer} · 규격 ${snap.spec} · 담당 ${snap.manager})</span>`;
      subEl.textContent = `품목 설정 리드타임: ${snap.plannedLeadTimeDays}일 | 발주 등록·입고완료·취소 이력 및 실제 입고 소요일수 비교`;
    } else {
      titleEl.textContent = `전체 품목 통합 발주·입고 히스토리`;
      subEl.textContent = `상단 우측 [조회 품목 전환]에서 특정 품목을 선택하면 해당 품목만의 발주 타임라인과 평균 리드타임 분석을 볼 수 있습니다.`;
    }
    const list = historyList
      .filter(h => !code || h.code === code)
      .sort((a, b) => (b.orderDate || '').localeCompare(a.orderDate || '') || (b.updatedAt || '').localeCompare(a.updatedAt || ''));
    const recvRecords = list.filter(h => h.status === 'RECEIVED');
    const activeRecords = list.filter(h => h.status === 'ACTIVE');
    const canceledRecords = list.filter(h => h.status === 'CANCELED');
    const totalQty = list.filter(h => h.status !== 'CANCELED').reduce((a, b) => a + (b.qty || 0), 0);
    const recvQty = recvRecords.reduce((a, b) => a + (b.qty || 0), 0);
    const activeQty = activeRecords.reduce((a, b) => a + (b.qty || 0), 0);
    $id('phKpiTotalCount').textContent = `총 ${list.length.toLocaleString()}건`;
    $id('phKpiCountSub').textContent = `입고완료 ${recvRecords.length}건 · 진행중 ${activeRecords.length}건 · 취소 ${canceledRecords.length}건`;
    $id('phKpiTotalQty').textContent = `${totalQty.toLocaleString()}개`;
    $id('phKpiQtySub').textContent = `입고완료: ${recvQty.toLocaleString()}개 · 진행중: ${activeQty.toLocaleString()}개`;
    const validLeadRecords = recvRecords.filter(h => h.actualLeadTimeDays !== null && h.actualLeadTimeDays !== undefined && !isNaN(h.actualLeadTimeDays) && h.actualLeadTimeDays >= 0);
    const plannedLt = snap ? snap.plannedLeadTimeDays : 90;
    if (validLeadRecords.length > 0) {
      const avgActual = Math.round(validLeadRecords.reduce((a, b) => a + b.actualLeadTimeDays, 0) / validLeadRecords.length);
      const diff = avgActual - plannedLt;
      const diffStr = diff < 0 ? `${Math.abs(diff)}일 단축` : (diff > 0 ? `+${diff}일 지연` : '설정과 일치');
      $id('phKpiLeadTimeCompare').textContent = `설정 ${plannedLt}일 / 실제 ${avgActual}일`;
      $id('phKpiLeadTimeSub').textContent = `입고완료 ${validLeadRecords.length}건 평균 (${diffStr})`;
    } else {
      $id('phKpiLeadTimeCompare').textContent = `설정 ${plannedLt}일 / 실제 -`;
      $id('phKpiLeadTimeSub').textContent = `입고완료 기록 시 실제 평균 소요일 자동 계산`;
    }
    const latestOrderDate = list.find(h => h.orderDate)?.orderDate || '-';
    const latestRecvDate = recvRecords.find(h => h.receivedDate)?.receivedDate || '-';
    $id('phKpiRecentDates').textContent = `발주: ${latestOrderDate} / 입고: ${latestRecvDate}`;
    const tbody = $id('phHistoryTableBody');
    if (list.length === 0) {
      tbody.innerHTML = `<tr><td colspan="12" class="p-8 text-center text-slate-400">기록된 발주 이력이 없습니다. 위 입력창에서 과거 발주 내역을 추가하거나 표에서 발주를 등록해 보세요.</td></tr>`;
      return;
    }
    tbody.innerHTML = list.map((h, idx) => {
      const seqLabel = formatBatchSeqLabel(h.batchSeqLabel,h.orderDate,list.length - idx);
      return `
      <tr class="hover:bg-slate-50 transition whitespace-nowrap">
        <td class="p-2.5 text-slate-400 font-semibold">${list.length - idx}</td>
        <td class="p-2.5">
          <div class="flex items-center gap-1.5">
            ${renderManufacturerBadge(h.manufacturer, false)}
            <span class="font-extrabold text-slate-900">${escapeHtml(h.name)}</span>
            <span class="text-slate-400 font-mono text-[11px]">(${h.code})</span>
          </div>
        </td>
        <td class="p-2.5 text-center bg-indigo-50/40">
          <span class="inline-block bg-indigo-100 text-indigo-900 border border-indigo-300 font-extrabold px-2 py-0.5 rounded-md text-[11px]">${seqLabel}</span>
        </td>
        <td class="p-2.5 text-center">${renderHistoryStatusBadge(h.status)}</td>
        <td class="p-2.5 text-right font-extrabold text-indigo-950">${(h.qty || 0).toLocaleString()}개</td>
        <td class="p-2.5 text-center font-semibold text-slate-700">${h.orderDate || '-'}</td>
        <td class="p-2.5 text-center text-slate-600">${h.etaDate || '-'}</td>
        <td class="p-2.5 text-center font-extrabold ${h.receivedDate ? 'text-emerald-700' : 'text-slate-400'}">${h.receivedDate || '-'}</td>
        <td class="p-2.5 text-center">${renderLeadTimeDiffBadge(h.plannedLeadTimeDays, h.actualLeadTimeDays)}</td>
        <td class="p-2.5 text-slate-700">${h.memo ? `📝 ${h.memo}` : '<span class="text-slate-300">-</span>'}</td>
        <td class="p-2.5 text-center text-[11px] text-slate-400">${h.updatedAt || '-'}</td>
        <td class="p-2.5 text-center space-x-1">
          <button type="button" onclick="editPhHistoryRecord('${h.id}')" class="bg-blue-50 hover:bg-blue-600 text-blue-700 hover:text-white px-2 py-1 rounded font-bold text-[11px] transition">수정</button>
          <button type="button" onclick="deletePhHistoryRecord('${h.id}')" class="bg-red-50 hover:bg-red-600 text-red-600 hover:text-white px-2 py-1 rounded font-bold text-[11px] transition">삭제</button>
        </td>
      </tr>
    `;
    }).join('');
  }
  function editPhHistoryRecord(histId) {
    const target = getSavedOrderHistory().find(h => h.id === histId);
    if (!target) return;
    currentHistoryModalCode = target.code || currentHistoryModalCode;
    setFormValues({
      phProductSelect: currentHistoryModalCode, phEditHistoryId: target.id, phInputStatus: target.status || 'RECEIVED',
      phInputBatchSeq:formatBatchSeqLabel(target.batchSeqLabel,target.orderDate,1), phInputQty: target.qty || 1,
      phInputOrderDate: target.orderDate || '', phInputEtaDate: target.etaDate || '',
      phInputReceivedDate: target.receivedDate || '', phInputMemo: target.memo || ''
    });
    $id('phFormTitle').textContent = `✏️ 발주이력 수정 중: [${target.name}] (${target.orderDate || '일자미지정'})`;
    $id('phSaveBtn').textContent = '수정 저장';
  }
  