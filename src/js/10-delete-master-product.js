function deleteMasterProduct(id) {
    const target = masterProducts.find(item => item.id === id);
    if (!target) return;
    openConfirmModal(
      '제품 삭제 확인',
      `[${target.name}] 품목을 제품리스트에서 삭제하시겠습니까?`,
      () => {
        masterProducts = masterProducts.filter(item => item.id !== id);
        saveMasterProductsToStorage(masterProducts);
        renderMasterModalTable();
        rebuildFromSavedData();
        showToast(`[${target.name}] 품목이 삭제되었습니다.`, 'info');
      }
    );
  }
  function resetMasterToDefault() {
    if (!masterProducts || masterProducts.length === 0) {
      showToast('현재 비어 있는 상태입니다. 제품리스트 엑셀 파일을 업로드해 주세요.', 'info');
      return;
    }
    openConfirmModal(
      '제품리스트 전체 비우기 확인',
      `현재 등록된 제품리스트(${masterProducts.length}품목)를 모두 비우고 초기화하시겠습니까?\n(초기화 후 언제든 제품리스트.xlsx 파일을 다시 업로드하여 불러올 수 있습니다)`,
      () => {
        masterProducts = [];
        SafeStorage.set(STORAGE_KEY_MASTER, []);
        const fMasterTop = $id('fileMasterTop');
        if (fMasterTop) fMasterTop.value = '';
        resetMasterForm();
        renderMasterModalTable();
        rebuildFromSavedData();
        showToast('제품리스트가 모두 초기화되었습니다. 새 제품리스트.xlsx 파일을 업로드해 주세요.', 'info');
      }
    );
  }
  function importMasterFromExcel(event) {
    const file = event.target.files[0];
    if (!file) return;
    const importMode = $id('masterImportMode')?.value || 'REPLACE';
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const data = new Uint8Array(e.target.result);
        const workbook = XLSX.read(data, { type: 'array' });
        const rows = XLSX.utils.sheet_to_json(workbook.Sheets[workbook.SheetNames[0]], { defval: '' });
        let added = 0, updated = 0;
        const customMap = getSavedLeadTimes();
        const extractRow = (r) => ({
          code: String(pickField(r, ['품목코드', '제품코드', '상품코드', '코드']) || '').trim(),
          name: String(pickField(r, ['한글품명', '품   명', '품 명', '품명', '제품명', '상품명']) || '').trim(),
          manufacturer: String(pickField(r, ['제조사', '제조원', '공급사', '브랜드', '거래처']) || '').trim(),
          spec: String(pickField(r, ['규 격', '규   격', '규격']) || '-').trim(),
          inner: parseInt(pickField(r, ['이너', '이너수량']), 10) || 0,
          master: Math.max(1, parseInt(pickField(r, ['마스터', '마스터수량', '입수량']), 10) || 1),
          unitPrice: parseFloat(String(pickField(r, ['단가', '발주단가', '원가', '공급가', '매입가', '가격', '금액']) || '0').replace(/,/g, '')) || 0,
          rawLt: parseInt(pickField(r, ['리드타임(일)', '리드타임', '리드타임일수']), 10),
          barcode: String(pickField(r, ['바코드']) || '').trim(),
          manager: String(pickField(r, ['담당자']) || '미지정').trim()
        });
        if (importMode === 'REPLACE') {
          const newMasterList = [];
          rows.forEach((r, idx) => {
            const f = extractRow(r);
            if (!f.name && !f.code) return;
            const resolvedCode = f.code || `PROD-${idx + 1}`;
            const resolvedName = f.name || resolvedCode;
            const mfg = f.manufacturer || inferManufacturer(resolvedName, resolvedCode);
            const ltDays = f.rawLt > 0 ? f.rawLt : inferDefaultLeadTime(resolvedName, resolvedCode, mfg);
            customMap[resolvedCode] = ltDays;
            newMasterList.push({
              id: `P_${idx + 1}_${Date.now().toString().slice(-3)}`,
              code: resolvedCode, manufacturer: mfg, name: resolvedName,
              spec: f.spec, inner: f.inner, master: f.master, unitPrice: f.unitPrice, leadTimeDays: ltDays,
              barcode: f.barcode, manager: f.manager, stock_gj: 0, in_prod_list: true, sales: {}
            });
          });
          if (newMasterList.length === 0) {
            showToast('엑셀 파일에서 유효한 품목(품명/품목코드)을 찾지 못했습니다.', 'warning');
            event.target.value = '';
            return;
          }
          masterProducts = newMasterList;
          SafeStorage.set(STORAGE_KEY_LEADTIMES, customMap);
          saveMasterProductsToStorage(masterProducts);
          renderMasterModalTable();
          rebuildFromSavedData();
          showToast(`제품리스트가 업로드한 ${masterProducts.length}품목으로 교체 반영되었습니다!`, 'success');
        } else {
          rows.forEach((r, idx) => {
            const f = extractRow(r);
            if (!f.name) return;
            const existing = masterProducts.find(m => (f.code && m.code === f.code) || cleanKey(m.name) === cleanKey(f.name));
            if (existing) {
              if (f.code) existing.code = f.code;
              existing.manufacturer = f.manufacturer || existing.manufacturer || inferManufacturer(f.name, f.code);
              existing.spec = f.spec;
              existing.inner = f.inner;
              existing.master = f.master;
              if (f.rawLt > 0) {
                existing.leadTimeDays = f.rawLt;
                if (existing.code) customMap[existing.code] = f.rawLt;
              }
              existing.barcode = f.barcode;
              existing.manager = f.manager;
              updated++;
            } else {
              const newCode = f.code || `PROD-${masterProducts.length + 1}`;
              const mfg = f.manufacturer || inferManufacturer(f.name, newCode);
              const ltDays = f.rawLt > 0 ? f.rawLt : inferDefaultLeadTime(f.name, newCode, mfg);
              customMap[newCode] = ltDays;
              masterProducts.push({
                id: `IMP_${Date.now()}_${idx}`,
                code: newCode, manufacturer: mfg, name: f.name, spec: f.spec, inner: f.inner, master: f.master,
                leadTimeDays: ltDays, barcode: f.barcode, manager: f.manager,
                stock_gj: 0, in_prod_list: true, sales: {}
              });
              added++;
            }
          });
          SafeStorage.set(STORAGE_KEY_LEADTIMES, customMap);
          saveMasterProductsToStorage(masterProducts);
          renderMasterModalTable();
          rebuildFromSavedData();
          showToast(`제품리스트 병합 완료! (총 ${masterProducts.length}품목 | 신규 ${added}건, 업데이트 ${updated}건)`, 'success');
        }
      } catch (err) {
        showToast('엑셀 파일을 읽는 중 오류가 발생했습니다.', 'error');
      }
      event.target.value = '';
    };
    reader.readAsArrayBuffer(file);
  }
  function exportMasterToExcel() {
    const rows = masterProducts.map((p, idx) => ({
      'No': idx + 1,
      '품목코드': p.code,
      '제조사': p.manufacturer || '',
      '한글품명': p.name,
      '규격': p.spec,
      '이너': p.inner,
      '마스터': p.master,
      '리드타임(일)': resolveLeadTimeDays(p),
      '바코드': p.barcode,
      '담당자': p.manager
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, '제품리스트');
    XLSX.writeFile(wb, `제품리스트_마스터_${masterProducts.length}종.xlsx`);
  }
  function renderMasterModalTable() {
    const tbody = $id('masterModalTableBody');
    const kw = cleanKey($id('masterModalSearch')?.value || '');
    const list = masterProducts.filter(p => {
      if (!kw) return true;
      return cleanKey(`${p.code}${p.manufacturer}${p.name}${p.spec}${p.manager}${p.barcode}`).includes(kw);
    });
    tbody.innerHTML = list.map((p, idx) => {
      const ltDays = resolveLeadTimeDays(p);
      return `
        <tr class="hover:bg-slate-50">
          <td class="p-2.5 text-slate-400">${idx + 1}</td>
          <td class="p-2.5 font-mono text-slate-700">${p.code}</td>
          <td class="p-2.5">
            ${renderManufacturerBadge(p.manufacturer || '미지정', false)}
          </td>
          <td class="p-2.5 font-bold text-slate-900">${escapeHtml(p.name)}</td>
          <td class="p-2.5 text-slate-600">${p.spec}</td>
          <td class="p-2.5 text-right">${p.inner}</td>
          <td class="p-2.5 text-right font-bold text-blue-700">${p.master}</td>
          <td class="p-2.5 font-mono text-[11px] text-slate-500">${p.barcode}</td>
          <td class="p-2.5 text-center font-medium">${p.manager}</td>
          <td class="p-2.5 text-center">
            <div class="inline-flex items-center gap-1">
              <input type="number" min="1" max="730" value="${ltDays}"
                onchange="updateProductLeadTime('${p.code}', this.value)"
                class="w-16 border border-purple-300 bg-purple-50/50 rounded px-1.5 py-0.5 text-right font-extrabold text-purple-900 focus:outline-none focus:border-purple-600">
              <span class="text-[11px] text-slate-500">일</span>
            </div>
          </td>
          <td class="p-2.5 text-center space-x-1 whitespace-nowrap">
            <button type="button" onclick="editMasterProduct('${p.id}')" class="bg-blue-50 hover:bg-blue-100 text-blue-700 px-2 py-1 rounded font-semibold">수정</button>
            <button type="button" onclick="deleteMasterProduct('${p.id}')" class="bg-red-50 hover:bg-red-100 text-red-600 px-2 py-1 rounded font-semibold">삭제</button>
          </td>
        </tr>
      `;
    }).join('');
  }
  function formatNowStr() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    const hh = String(d.getHours()).padStart(2, '0');
    const mi = String(d.getMinutes()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd} ${hh}:${mi}`;
  }
  function parseFullDate(rawDate,defaultYear){
  if(!rawDate&&rawDate!==0)return "";
  if(rawDate instanceof Date&&!isNaN(rawDate)){
    const dt=new Date(rawDate.getTime());
    if(dt.getHours()===23&&dt.getMinutes()>=59)dt.setTime(dt.getTime()+60000);
    const y=dt.getFullYear();
    if(y>=2000&&y<=2100)return `${y}-${String(dt.getMonth()+1).padStart(2,"0")}-${String(dt.getDate()).padStart(2,"0")}`;
    return "";
  }
  if(typeof rawDate==="number"&&rawDate>25000&&rawDate<80000){
    const dt=new Date(Math.round((rawDate-25569)*86400*1000));
    if(!isNaN(dt))return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth()+1).padStart(2,"0")}-${String(dt.getUTCDate()).padStart(2,"0")}`;
  }
  const s=String(rawDate).trim();
  const m1=s.match(/^(\d{4})[-./](\d{1,2})[-./](\d{1,2})/);
  if(m1)return `${m1[1]}-${String(parseInt(m1[2],10)).padStart(2,"0")}-${String(parseInt(m1[3],10)).padStart(2,"0")}`;
  const m2=s.match(/^(\d{4})(\d{2})(\d{2})$/);
  if(m2)return `${m2[1]}-${m2[2]}-${m2[3]}`;
  const m3=s.match(/^(\d{2})[-./](\d{1,2})[-./](\d{1,2})/);
  if(m3)return `20${m3[1]}-${String(parseInt(m3[2],10)).padStart(2,"0")}-${String(parseInt(m3[3],10)).padStart(2,"0")}`;
  return "";
}
function parseYearMonth(rawDate,defaultYear){
  const full=parseFullDate(rawDate,defaultYear);
  if(full)return full.slice(0,7);
  if(!rawDate&&rawDate!==0)return "";
  const s=String(rawDate).trim();
  const m1=s.match(/^(\d{4})[-./](\d{1,2})/);
  if(m1)return `${m1[1]}-${String(parseInt(m1[2],10)).padStart(2,"0")}`;
  const m3=s.match(/^(\d{1,2})\s*월/);
  if(m3)return `${defaultYear}-${String(parseInt(m3[1],10)).padStart(2,"0")}`;
  return "";
}
