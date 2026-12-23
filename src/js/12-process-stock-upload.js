function processStockUpload(sheetObj,fileName,preview=false){
    // 1. 제품리스트 등록 여부 확인 (제품리스트에 있는 품목의 재고만 업데이트)
    if (!Array.isArray(masterProducts) || masterProducts.length === 0) {
      showToast('먼저 [1. 제품리스트.xlsx]를 업로드해 주세요. 제품리스트에 등록된 품목의 재고만 업데이트됩니다.', 'warning');
      return;
    }

    // 2. 제품리스트 매칭용 인덱스 구성 (품목코드 및 공백 제거 품명 기준)
    const masterByCode = new Map();
    const masterByCodeUpper = new Map();
    const masterByName = new Map();
    masterProducts.forEach(m => {
      const c = String(m.code || '').trim();
      const nk = cleanKey(m.name || '');
      if (c) {
        masterByCode.set(c, m);
        masterByCodeUpper.set(c.toUpperCase(), m);
      }
      if (nk) masterByName.set(nk, m);
    });

    const findMatchingMaster = (code, name) => {
      const c = String(code || '').trim();
      const nk = cleanKey(name || '');
      if (c && masterByCode.has(c)) return masterByCode.get(c);
      if (c && masterByCodeUpper.has(c.toUpperCase())) return masterByCodeUpper.get(c.toUpperCase());
      if (nk && masterByName.has(nk)) return masterByName.get(nk);
      if (nk && nk.includes('바닐라빈페이스트') && nk.includes('닥터오트커')) {
        return masterProducts.find(m => cleanKey(m.name).includes('바닐라빈페이스트') && cleanKey(m.name).includes('닥터오트커')) || null;
      }
      return null;
    };

    const parseStockNum = (val) => {
      if (val === '' || val === null || val === undefined) return 0;
      if (typeof val === 'number') return Math.round(val) || 0;
      const num = parseFloat(String(val).replace(/,/g, '').trim());
      return isNaN(num) ? 0 : Math.round(num);
    };

    const isSummaryOrHeaderText = (val) => {
      const ck = cleanKey(val);
      if (!ck) return false;
      return ck.includes('총계') || ck.includes('<총계>') || ck === '합계' || ck === '소계' ||
             ck === '품목코드' || ck === '품명' || ck === '새상품' || ck === '리퍼브' || ck === '총재고량';
    };

    // 3. 2차원 배열로 읽어 3단 병합 헤더(벤타잘넷재고현황: 잘넷 > 가용창고 > 새상품) 구조 감지
    const matrix = XLSX.utils.sheet_to_json(sheetObj, { header: 1, defval: '' });
    let headerRowIdx = -1;
    let codeCol = -1;
    let nameCol = -1;
    let specCol = -1;
    let mfgCol = -1;
    let typeCol = -1;
    let jalnetCol = -1;
    let jalnetEndCol = -1;
    let jalnetNewProdCol = -1;

    const maxScanRows = Math.min(matrix.length, 8);
    for (let r = 0; r < maxScanRows; r++) {
      const rowArr = matrix[r] || [];
      let foundCode = -1;
      let foundName = -1;
      let foundJalnet = -1;
      rowArr.forEach((cell, cIdx) => {
        const ck = cleanKey(cell);
        if (ck === '품목코드' || ck === '제품코드' || ck === '상품코드') foundCode = cIdx;
        else if (ck === '품명' || ck === '한글품명' || ck === '제품명' || ck === '상품명') foundName = cIdx;
        else if (ck === '잘넷' || ck === '잘넷물류' || ck === '잘넷물류센터') foundJalnet = cIdx;
      });
      if (foundCode !== -1 || foundName !== -1 || foundJalnet !== -1) {
        headerRowIdx = r;
        rowArr.forEach((cell, cIdx) => {
          const ck = cleanKey(cell);
          if (ck === '품목구분' || ck === '구분') typeCol = cIdx;
          else if (ck === '품목코드' || ck === '제품코드' || ck === '상품코드' || ck === '코드') codeCol = cIdx;
          else if (ck === '품명' || ck === '한글품명' || ck === '제품명' || ck === '상품명') nameCol = cIdx;
          else if (ck === '규격') specCol = cIdx;
          else if (ck === '제조사' || ck === '제조원' || ck === '공급사') mfgCol = cIdx;
          else if (ck === '잘넷' || ck === '잘넷물류' || ck === '잘넷물류센터') jalnetCol = cIdx;
        });
        break;
      }
    }

    // '잘넷' 병합 헤더 구간 내에서 하위 '새상품' 열(K열) 탐색
    if (headerRowIdx !== -1 && jalnetCol !== -1) {
      const topHeader = matrix[headerRowIdx] || [];
      jalnetEndCol = topHeader.length - 1;
      for (let c = jalnetCol + 1; c < topHeader.length; c++) {
        if (cleanKey(topHeader[c]) !== '') {
          jalnetEndCol = c - 1;
          break;
        }
      }
      for (let subR = headerRowIdx + 1; subR <= Math.min(matrix.length - 1, headerRowIdx + 3); subR++) {
        const subRow = matrix[subR] || [];
        for (let c = jalnetCol; c <= jalnetEndCol; c++) {
          if (cleanKey(subRow[c]) === '새상품') {
            jalnetNewProdCol = c;
            break;
          }
        }
        if (jalnetNewProdCol !== -1) break;
      }
      if (fileName!=='표 붙여넣기' && jalnetNewProdCol === -1 && jalnetEndCol >= jalnetCol + 1) {
        jalnetNewProdCol = jalnetCol + 1;
      }
    }

    const matchedMap = new Map();
    let totalExcelRows = 0;
    let skippedUnlistedCount = 0;

    if (headerRowIdx !== -1 && jalnetNewProdCol !== -1) {
      for (let r = headerRowIdx + 1; r < matrix.length; r++) {
        const rowArr = matrix[r] || [];
        const rawType = typeCol !== -1 ? String(rowArr[typeCol] || '').trim() : '';
        const rawCode = codeCol !== -1 ? String(rowArr[codeCol] || '').trim() : '';
        const rawName = nameCol !== -1 ? String(rowArr[nameCol] || '').trim() : '';
        const rawSpec = specCol !== -1 ? String(rowArr[specCol] || '').trim() : '';
        const rawMfg  = mfgCol !== -1 ? String(rowArr[mfgCol] || '').trim() : '';

        if (!rawCode && !rawName) continue;
        if (isSummaryOrHeaderText(rawType) || isSummaryOrHeaderText(rawCode) || isSummaryOrHeaderText(rawName)) continue;

        totalExcelRows++;
const stockGj=preview?Math.round(sheetNumber(rowArr[jalnetNewProdCol],(r+1)+'행 잘넷 새상품')):parseStockNum(rowArr[jalnetNewProdCol]);
        const matchedMaster = findMatchingMaster(rawCode, rawName);

        if (!matchedMaster) {
          skippedUnlistedCount++;
          continue;
        }

        const mKey = matchedMaster.code || cleanKey(matchedMaster.name);
        if (matchedMap.has(mKey)) {
          matchedMap.get(mKey).stock_gj += stockGj;
        } else {
          matchedMap.set(mKey, {
            code: matchedMaster.code || rawCode,
            name: matchedMaster.name || rawName,
            spec: matchedMaster.spec || rawSpec || '-',
            manufacturer: matchedMaster.manufacturer || rawMfg || '',
            stock_gj: stockGj
          });
        }
      }
    } else {
      const rows = XLSX.utils.sheet_to_json(sheetObj, { defval: '' });
rows.forEach((r,index)=>{
        const code = String(pickField(r, ['품목코드', '제품코드', '상품코드', '코드']) || '').trim();
        const name = String(pickField(r, ['품   명', '품 명', '품명', '한글품명', '제품명', '상품명']) || '').trim();
        const spec = String(pickField(r, ['규   격', '규 격', '규격']) || '').trim();
        const manufacturer = String(pickField(r, ['제조사', '제조원', '공급사', '브랜드']) || '').trim();
        if (!code && !name) return;
        if (isSummaryOrHeaderText(code) || isSummaryOrHeaderText(name)) return;

        totalExcelRows++;
        const rawStock = pickField(r, [
          '잘넷새상품', '새상품', '잘넷재고', '잘넷 재고', '잘넷', '잘넷물류', '잘넷물류센터',
          '00001.광주물류센터', '광주물류센터', '광주재고', '광주물류',
          '현재고', '재고수량', '재고량', '정상재고', '재고', '현재가용재고', '수량'
        ]);
const stockGj=preview?Math.round(sheetNumber(rawStock,(index+2)+'행 잘넷 재고')):parseStockNum(rawStock);
        const matchedMaster = findMatchingMaster(code, name);

        if (!matchedMaster) {
          skippedUnlistedCount++;
          return;
        }

        const mKey = matchedMaster.code || cleanKey(matchedMaster.name);
        if (matchedMap.has(mKey)) {
          matchedMap.get(mKey).stock_gj += stockGj;
        } else {
          matchedMap.set(mKey, {
            code: matchedMaster.code || code,
            name: matchedMaster.name || name,
            spec: matchedMaster.spec || spec || '-',
            manufacturer: matchedMaster.manufacturer || manufacturer || '',
            stock_gj: stockGj
          });
        }
      });
    }
if(preview)return matchedMap.size?matchedMap.size+'개 품목 재고 갱신 · 미등록 '+skippedUnlistedCount+'행 제외 · 나머지 재고 유지':null;
    // 4. 제품리스트 등록 품목에 한해 기존 재고 유지 후 매칭된 품목의 [잘넷 새상품] 재고만 최신값으로 업데이트
    const nextStockByMasterKey = new Map();
    if (savedStockState && Array.isArray(savedStockState.items)) {
      savedStockState.items.forEach(prev => {
        const matched = findMatchingMaster(prev.code, prev.name);
        if (matched) {
          const mKey = matched.code || cleanKey(matched.name);
          nextStockByMasterKey.set(mKey, {
            code: matched.code,
            name: matched.name,
            spec: matched.spec || prev.spec || '-',
            manufacturer: matched.manufacturer || prev.manufacturer || '',
            stock_gj: parseInt(prev.stock_gj, 10) || 0
          });
        }
      });
    }
    matchedMap.forEach((item, mKey) => {
      nextStockByMasterKey.set(mKey, item);
    });

    const parsedItems = Array.from(nextStockByMasterKey.values());
    savedStockState = {
      updatedAt: formatNowStr(),
      fileName,
      rowCount: matchedMap.size,
      items: parsedItems
    };
    SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);

    if (matchedMap.size === 0) {
      showToast(`[${fileName}] 전체 ${totalExcelRows.toLocaleString()}건 중 제품리스트와 일치하는 품목이 0건입니다. 품목코드를 확인해 주세요.`, 'warning');
    } else {
      showToast(
        `잘넷 새상품 재고 업데이트 완료! (엑셀 ${totalExcelRows.toLocaleString()}건 중 제품리스트 일치 ${matchedMap.size.toLocaleString()}품목 반영 · 미등록 ${skippedUnlistedCount.toLocaleString()}건 제외)`,
        'success'
      );
    }
  }
  function resetUploadedData(target) {
    const labelMap = {
      out: '업로드된 [출고리스트] 데이터를 모두 초기화하시겠습니까?',
      stock: '업로드된 [재고량(잘넷 재고)] 데이터를 모두 0으로 초기화하시겠습니까?',
      both: '업로드된 [출고리스트]와 [잘넷 재고량] 데이터를 모두 초기화하시겠습니까?\n(업로드된 제품리스트 마스터, 제조사 및 리드타임 설정은 유지됩니다)'
    };
    openConfirmModal('업로드 데이터 초기화 확인', labelMap[target] || labelMap.both, () => {
      if (target === 'out' || target === 'both') {
        savedSalesState = { updatedAt: '', fileName: '', rowCount: 0, byCode: {}, byName: {} };
        SafeStorage.remove(STORAGE_KEY_SALES);
        const fOut = $id('fileOut');
        if (fOut) fOut.value = '';
      }
      if (target === 'stock' || target === 'both') {
        savedStockState = { updatedAt: '', fileName: '', rowCount: 0, items: [] };
        SafeStorage.remove(STORAGE_KEY_STOCK);
        const fStock = $id('fileStock');
        if (fStock) fStock.value = '';
      }
      rebuildFromSavedData();
      showToast('선택한 업로드 데이터가 초기화되었습니다.', 'info');
    });
  }
  function updateUploadBadges() {
    const masterEl = $id('statusMaster');
    const outEl = $id('statusOut');
    const stockEl = $id('statusStock');
    const topBadge = $id('dataStatusBadge');
    const hasMaster = Array.isArray(masterProducts) && masterProducts.length > 0;
    const hasOut = savedSalesState && savedSalesState.rowCount > 0;
    const hasStock = savedStockState && savedStockState.items && savedStockState.items.length > 0;
    if (masterEl) {
      if (hasMaster) {
        masterEl.textContent = `${masterProducts.length.toLocaleString()}품목 등록됨`;
        masterEl.className = 'text-indigo-700 font-extrabold';
      } else {
        masterEl.textContent = '미업로드 (0품목)';
        masterEl.className = 'text-slate-400 font-semibold';
      }
    }
    if (hasOut) {
      outEl.textContent = `${savedSalesState.rowCount.toLocaleString()}건 (${savedSalesState.updatedAt})`;
      outEl.className = 'text-blue-600 font-extrabold';
    } else {
      outEl.textContent = '미업로드 (0건)';
      outEl.className = 'text-slate-400 font-semibold';
    }
    if (hasStock) {
      const matchedDispCnt = savedStockState.rowCount || savedStockState.items.length;
      stockEl.textContent = `제품리스트 ${matchedDispCnt.toLocaleString()}품목 반영 (${savedStockState.updatedAt})`;
      stockEl.className = 'text-emerald-600 font-extrabold';
    } else {
      stockEl.textContent = '미업로드 (0건)';
      stockEl.className = 'text-slate-400 font-semibold';
    }
    if (hasMaster || hasOut || hasStock) {
      topBadge.textContent = `자동 저장 유지중 | 제품리스트: ${hasMaster ? masterProducts.length + '품목' : '미업로드'} · 출고: ${hasOut ? savedSalesState.updatedAt : '미업로드'} · 잘넷 새상품 재고: ${hasStock ? savedStockState.updatedAt : '미업로드'}`;
      topBadge.className = 'text-xs bg-emerald-100 text-emerald-800 px-2.5 py-0.5 rounded-full font-bold';
    } else {
      topBadge.textContent = 'ℹ️ 1. 제품리스트.xlsx · 2. 출고리스트.xlsx · 3. 재고량.xlsx 파일을 업로드해 주세요 (업로드 시 브라우저에 자동 보존)';
      topBadge.className = 'text-xs bg-amber-100 text-amber-800 px-2.5 py-0.5 rounded-full font-bold';
    }
  }
  