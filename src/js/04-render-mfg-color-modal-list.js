function renderMfgColorModalList(focusMfg = '') {
    const container = $id('mfgColorListBody');
    if (!container) return;
    const mfgs = getAllKnownManufacturers();
    updateMfgDraftNotice();
    if (mfgs.length === 0) {
      container.innerHTML = `<div class="p-6 text-center text-xs text-slate-400">등록된 제조사가 없습니다.</div>`;
      return;
    }
    container.innerHTML = mfgs.map(mfg => {
      const savedHex = getManufacturerHexColor(mfg);
      const draftHex = pendingMfgColorDrafts[mfg];
      const hex = (draftHex || savedHex).toUpperCase();
      const isPending = Boolean(draftHex && draftHex.toUpperCase() !== savedHex.toUpperCase());
      const st = getManufacturerInlineStyle(hex);
      const safeMfg = mfg.replace(/'/g, "\\'");
      const isFocused = focusMfg && focusMfg === mfg;
      const prodCount = itemsData.filter(i => (i.manufacturer || '미지정') === mfg).length;
      const swatchesHtml = QUICK_SWATCH_HEXES.map(sw => `
        <button type="button" onclick="stageMfgColorDraft('${safeMfg}', '${sw}', true)"
          style="background-color: ${sw};"
          class="w-5 h-5 rounded-full border ${hex.toUpperCase() === sw.toUpperCase() ? 'ring-2 ring-offset-1 ring-slate-900 scale-110' : 'border-black/15 opacity-85 hover:opacity-100 hover:scale-110'} transition"
          title="${sw} 색상 선택 (우측 확인 클릭 시 반영)"></button>
      `).join('');
      const previewBadgeHtml = `<span data-mfg-preview-badge="${mfg}" style="${st.badgeStyle}" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border transition shadow-2xs"><span data-mfg-preview-dot="${mfg}" style="${st.dotStyle}" class="w-2.5 h-2.5 rounded-full shrink-0 ring-1 ring-black/15"></span><span>${mfg}</span></span>`;
      return `
        <div class="p-3 flex flex-wrap items-center justify-between gap-3 ${isFocused ? 'bg-indigo-50/70' : 'hover:bg-slate-50'} transition">
          <div class="flex items-center gap-2.5 min-w-[190px]">
            ${previewBadgeHtml}
            <span class="text-[11px] text-slate-500 font-semibold">${prodCount}품목</span>
            ${isPending ? `<span class="text-[10px] bg-amber-100 text-amber-900 border border-amber-300 px-1.5 py-0.5 rounded font-extrabold">미리보기 중</span>` : ''}
          </div>
          <div class="flex flex-wrap items-center gap-2">
            <div class="flex items-center gap-1 mr-1">
              ${swatchesHtml}
            </div>
            <label class="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 border border-slate-300 rounded-lg px-2.5 py-1 cursor-pointer text-xs font-bold text-slate-700" title="RGB 색상 선택 후 우측 [확인] 버튼을 눌러주세요">
              <input type="color" value="${hex}" oninput="stageMfgColorDraft('${safeMfg}', this.value, false)" class="w-5 h-5 rounded cursor-pointer border-0 bg-transparent p-0">
              <span data-mfg-hex-label="${mfg}" class="font-mono text-[11px]">${hex}</span>
            </label>
            <button type="button" data-mfg-confirm-btn="${mfg}" onclick="confirmSingleMfgColor('${safeMfg}')"
              class="${isPending ? 'px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-xs transition ring-2 ring-amber-400' : 'px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-indigo-600 text-white font-bold text-xs transition'}"
              title="선택한 색상을 이 제조사에 확정 반영합니다">
              ${isPending ? '확인(미적용)' : '확인'}
            </button>
            ${mfg !== '미지정' ? `
              <button type="button" onclick="deleteManufacturerFromSystem('${safeMfg}')" class="px-2.5 py-1 rounded-lg bg-red-50 hover:bg-red-600 text-red-600 hover:text-white border border-red-200 font-bold text-xs transition" title="[${mfg}] 제조사를 삭제하고 소속 품목을 '미지정'으로 전환합니다">
                삭제
              </button>
            ` : `<span class="text-[11px] text-slate-400 px-2">기본구분</span>`}
          </div>
        </div>
      `;
    }).join('');
  }
  function syncFormMfgColorPicker(pickerId, mfgName) {
    const picker = $id(pickerId);
    const trimmed = String(mfgName || '').trim();
    if (picker && trimmed) picker.value = getManufacturerHexColor(trimmed);
  }
  function confirmFormMfgColor(mfgInputId, colorInputId) {
    const mfgName = $id(mfgInputId)?.value.trim();
    const newHex = $id(colorInputId)?.value;
    if (!mfgName) return showToast('먼저 제조사명을 입력해 주세요.', 'warning');
    if (newHex) {
      const delSet = getDeletedManufacturersSet();
      if (delSet.has(mfgName)) { delSet.delete(mfgName); saveDeletedManufacturersSet(delSet); }
      setManufacturerColor(mfgName, newHex, true);
      showToast(`[${mfgName}] 컬러칩 색상이 ${newHex.toUpperCase()}로 확인 적용되었습니다.`, 'success');
    }
  }
  function syncMasterFormMfgColorPicker(mfgName) { syncFormMfgColorPicker('mInputMfgColor', mfgName); }
  function confirmMasterFormMfgColor() { confirmFormMfgColor('mInputManufacturer', 'mInputMfgColor'); }
  function syncQeMfgColorPicker(mfgName) { syncFormMfgColorPicker('qeMfgColor', mfgName); }
  function confirmQeMfgColor() { confirmFormMfgColor('qeManufacturer', 'qeMfgColor'); }
  function getShortYear2(dateStr){
  const s=String(dateStr||"").trim();
  const m4=s.match(/^(\d{4})/);
  if(m4)return m4[1].slice(-2);
  const m2=s.match(/^(\d{2})[-./]/);
  if(m2)return m2[1];
  const base=(typeof getBaseDateStr==="function"?getBaseDateStr():"")||"";
  const mb=String(base).match(/^(\d{4})/);
  if(mb)return mb[1].slice(-2);
  return String(new Date().getFullYear()).slice(-2);
}
function formatBatchSeqLabel(rawLabel,orderDate,fallbackSeq=1){
  const yy=getShortYear2(orderDate);
  const raw=String(rawLabel||"").trim();
  if(!raw)return `${yy}년 ${Math.max(1,parseInt(fallbackSeq,10)||1)}차`;
  const mFull=raw.match(/^(\d{2,4})\s*년\s*(\d+)\s*차(.*)$/);
  if(mFull){
    const y2=mFull[1].slice(-2);
    const tail=String(mFull[3]||"").replace(/^\s*발주\s*$/,"").trim();
    return `${y2}년 ${parseInt(mFull[2],10)}차${tail?" "+tail:""}`;
  }
  const mLegacy=raw.match(/^(\d+)(?:\s*차(?:\s*발주)?)?$/);
  if(mLegacy)return `${yy}년 ${parseInt(mLegacy[1],10)}차`;
  return raw;
}
function normalizeOrderRecord(raw,defaultOrderDate,ltDays){
  if(!raw)return {qty:0,orderDate:"",etaDate:"",memo:"",entries:[]};
  let entries=[];
  if(Array.isArray(raw.entries)){
    entries=raw.entries
      .filter(e=>e&&(parseInt(e.qty,10)||0)>0)
      .map((e,idx)=>{
        const oDate=e.orderDate||defaultOrderDate||"";
        return {
          id:e.id||`ORD_${idx+1}_${Date.now()}`,
          qty:Math.max(0,parseInt(e.qty,10)||0),
          orderDate:oDate,
          etaDate:e.etaDate||(oDate?calcEtaFromOrderDate(oDate,ltDays||90):""),
          memo:e.memo||"",
          batchSeqLabel:formatBatchSeqLabel(e.batchSeqLabel,oDate,idx+1)
        };
      });
  }else if((parseInt(raw.qty,10)||0)>0){
    const q=Math.max(0,parseInt(raw.qty,10)||0);
    const oDate=raw.orderDate||defaultOrderDate||"";
    const eDate=raw.etaDate||(oDate?calcEtaFromOrderDate(oDate,ltDays||90):"");
    entries=[{
      id:raw.id||"ORD_1",
      qty:q,
      orderDate:oDate,
      etaDate:eDate,
      memo:raw.memo||"",
      batchSeqLabel:formatBatchSeqLabel(raw.batchSeqLabel,oDate,1)
    }];
  }
  const totalQty=entries.reduce((acc,e)=>acc+(parseInt(e.qty,10)||0),0);
  const first=entries[0]||{orderDate:"",etaDate:"",memo:""};
  return {qty:totalQty,orderDate:first.orderDate||"",etaDate:first.etaDate||"",memo:first.memo||"",entries};
}
const STORAGE_KEY_ORDER_HISTORY = 'venta_order_history_v4';
  let activeOrderBoardTab = 'ACTIVE'; // 'ACTIVE' | 'HISTORY'
  let currentHistoryModalCode = '';
  function getSavedOrderHistory() {
    const list = SafeStorage.get(STORAGE_KEY_ORDER_HISTORY, []);
    return Array.isArray(list) ? list : [];
  }
  function saveOrderHistory(list) {
    return SafeStorage.set(STORAGE_KEY_ORDER_HISTORY, Array.isArray(list) ? list : []);
  }
  function calcDaysBetweenDates(startStr, endStr) {
    if (!startStr || !endStr) return null;
    const d1 = new Date(startStr);
    const d2 = new Date(endStr);
    if (isNaN(d1.getTime()) || isNaN(d2.getTime())) return null;
    return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
  }
  function getProductInfoSnapshot(code) {
    const row = findProductByCode(code);
    return {
      code: code || (row ? row.code : ''), name: row ? row.name : (code || '미지정 품목'),
      manufacturer: row ? (row.manufacturer || inferManufacturer(row.name, row.code)) : '미지정',
      spec: row ? (row.spec || '-') : '-', manager: row ? (row.manager || '미지정') : '미지정',
      plannedLeadTimeDays: row ? resolveLeadTimeDays(row) : 90
    };
  }
  function syncActiveOrdersToHistory(savedOrders=getSavedOrders(),history=getSavedOrderHistory(),persist=true) {
    let changed = false;
    Object.keys(savedOrders).forEach(code => {
      const rec = savedOrders[code];
      if (!rec || !Array.isArray(rec.entries)) return;
      const snap = getProductInfoSnapshot(code);
      rec.entries.forEach((ent, idx) => {
        if (!ent || (parseInt(ent.qty, 10) || 0) <= 0) return;
        const seqLabel=formatBatchSeqLabel(ent.batchSeqLabel,ent.orderDate,idx+1);
        const existing = history.find(h => h.entryId === ent.id && h.code === code);
        if (existing) {
          if (existing.status === 'ACTIVE') {
            if (existing.qty !== ent.qty || existing.orderDate !== ent.orderDate || existing.etaDate !== ent.etaDate || existing.memo !== (ent.memo || '') || existing.batchSeqLabel !== seqLabel) {
              existing.qty = ent.qty;
              existing.orderDate = ent.orderDate || '';
              existing.etaDate = ent.etaDate || '';
              existing.memo = ent.memo || '';
              existing.batchSeqLabel=seqLabel;
              existing.name = snap.name;
              existing.manufacturer = snap.manufacturer;
              existing.spec = snap.spec;
              existing.manager = snap.manager;
              existing.plannedLeadTimeDays = snap.plannedLeadTimeDays;
              existing.updatedAt = formatNowStr();
              changed = true;
            }
          }
        } else {
          history.unshift({
            id: `HIST_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            entryId: ent.id,
            code: snap.code,
            name: snap.name,
            manufacturer: snap.manufacturer,
            spec: snap.spec,
            manager: snap.manager,
            batchSeqLabel: seqLabel,
            qty: ent.qty,
            orderDate: ent.orderDate || '',
            etaDate: ent.etaDate || '',
            receivedDate: '',
            status: 'ACTIVE',
            plannedLeadTimeDays: snap.plannedLeadTimeDays,
            actualLeadTimeDays: null,
            memo: ent.memo || '',
            updatedAt: formatNowStr()
          });
          changed = true;
        }
      });
    });
    /* legacy-history-yy-norm */
history.forEach(h=>{if(!h)return;const nf=formatBatchSeqLabel(h.batchSeqLabel,h.orderDate,1);if(h.batchSeqLabel!==nf){h.batchSeqLabel=nf;changed=true;}});
if(changed && persist)saveOrderHistory(history);
return history;
  }
  