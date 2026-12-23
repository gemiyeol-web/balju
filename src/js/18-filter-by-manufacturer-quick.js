function filterByManufacturerQuick(mfg) {
    if (!mfg) return;
    orderView('write');
    const sel = $id('manufacturerSelect');
    if (sel) {
      sel.value = sel.value === mfg ? 'ALL' : mfg;
      renderTable();
    }
  }
  function openItemQuickEditModal(code) {
    const row = findProductByCode(code);
    if (!row) return;
    setFormValues({
      qeOrigCode: row.code || '', qeOrigNameKey: cleanKey(row.name || ''), qeCode: row.code || '',
      qeManufacturer: row.manufacturer || '', qeManager: row.manager || '미지정', qeName: row.name || '',
      qeSpec: row.spec || '-', qeInner: row.inner || 0, qeMaster: row.master || 1,
      qeLeadTime: resolveLeadTimeDays(row), qeBarcode: row.barcode || '', qeStock: row.stock_gj || 0
    });
    syncQeMfgColorPicker(row.manufacturer || '');
    $id('qeInProdList').checked = Boolean(row.in_prod_list);
    if ($id('qeOrderUnmanaged')) $id('qeOrderUnmanaged').checked = Boolean(row.isOrderUnmanaged);
    setModalOpen('itemQuickEditModal', true);
  }
  function closeItemQuickEditModal() { setModalOpen('itemQuickEditModal', false); }
  function saveItemQuickEditModal() {
    const origCode = $id('qeOrigCode').value;
    const origNameKey = $id('qeOrigNameKey').value;
    const code = $id('qeCode').value.trim() || origCode || `ITEM-${Date.now().toString().slice(-4)}`;
    const name = $id('qeName').value.trim();
    if (!name) {
      showToast('품목명을 입력해 주세요.', 'error');
      return;
    }
    const manufacturer = $id('qeManufacturer').value.trim() || inferManufacturer(name, code);
    const pickedQeColor = $id('qeMfgColor')?.value;
    if (manufacturer && pickedQeColor) setManufacturerColor(manufacturer, pickedQeColor, false);
    const manager = $id('qeManager').value.trim() || '미지정';
    const spec = $id('qeSpec').value.trim() || '-';
    const inner = parseInt($id('qeInner').value, 10) || 0;
    const master = Math.max(1, parseInt($id('qeMaster').value, 10) || 1);
    const leadTimeDays = Math.max(1, parseInt($id('qeLeadTime').value, 10) || 90);
    const barcode = $id('qeBarcode').value.trim();
    const stockGj = Math.max(0, parseInt($id('qeStock').value, 10) || 0);
    const inProdList = $id('qeInProdList').checked;
    const orderUnmanaged = Boolean($id('qeOrderUnmanaged')?.checked);
    toggleOrderUnmanaged(code, orderUnmanaged, false);
    const customLtMap = getSavedLeadTimes();
    customLtMap[code] = leadTimeDays;
    SafeStorage.set(STORAGE_KEY_LEADTIMES, customLtMap);
    const mIdx = masterProducts.findIndex(m => (origCode && m.code === origCode) || cleanKey(m.name) === origNameKey);
    if (inProdList) {
      if (mIdx > -1) {
        masterProducts[mIdx] = {
          ...masterProducts[mIdx],
          code, manufacturer, name, spec, inner, master, leadTimeDays, barcode, manager
        };
      } else {
        masterProducts.push({
          id: `P_${masterProducts.length + 1}_${Date.now().toString().slice(-3)}`,
          code, manufacturer, name, spec, inner, master, leadTimeDays, barcode, manager,
          stock_gj: stockGj, in_prod_list: true, sales: {}
        });
      }
      saveMasterProductsToStorage(masterProducts);
    } else if (mIdx > -1) {
      masterProducts.splice(mIdx, 1);
      saveMasterProductsToStorage(masterProducts);
    }
    if (!savedStockState.items) savedStockState.items = [];
    const sIdx = savedStockState.items.findIndex(it => (origCode && it.code === origCode) || cleanKey(it.name) === origNameKey);
    const updatedStockItem = {
      code, name, spec, manufacturer, manager, inner, master, leadTimeDays, barcode, stock_gj: stockGj
    };
    if (sIdx > -1) {
      savedStockState.items[sIdx] = { ...savedStockState.items[sIdx], ...updatedStockItem };
    } else {
      savedStockState.items.push(updatedStockItem);
    }
    savedStockState.updatedAt = formatNowStr() + ' (품목수정)';
    SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
    closeItemQuickEditModal();
    rebuildFromSavedData();
    showToast(`[${name}] 품목 정보가 수정되었습니다.`, 'success');
  }
  function deleteItemFromTable(code) {
    const row = findProductByCode(code);
    if (!row) return;
    const scopeDesc = row.in_prod_list ? '제품리스트 및 창고 목록' : '전체 창고품목 목록';
    openConfirmModal(
      '품목 삭제 확인',
      `[${row.code}] ${row.name} 품목을 ${scopeDesc}에서 삭제하시겠습니까?`,
      () => {
        const origNameKey = cleanKey(row.name || '');
        masterProducts = masterProducts.filter(m => m.code !== code && cleanKey(m.name) !== origNameKey);
        saveMasterProductsToStorage(masterProducts);
        if (savedStockState && Array.isArray(savedStockState.items)) {
          savedStockState.items = savedStockState.items.filter(it => it.code !== code && cleanKey(it.name) !== origNameKey);
          SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
        }
        const deletedKeys = new Set(SafeStorage.get(STORAGE_KEY_DELETED_STOCK, []));
        if (code) deletedKeys.add(code);
        if (origNameKey) deletedKeys.add(origNameKey);
        SafeStorage.set(STORAGE_KEY_DELETED_STOCK, Array.from(deletedKeys));
        const savedOrders = getSavedOrders();
        if (savedOrders[code]) {
          delete savedOrders[code];
          SafeStorage.set(STORAGE_KEY_ORDERS, savedOrders);
        }
        selectedCodes.delete(code);
        if (currentOrderDetailModalCode === code) {
          closeProductOrderDetailModal();
        }
        rebuildFromSavedData();
        showToast(`[${row.name}] 품목이 삭제되었습니다.`, 'info');
      }
    );
  }
  function toggleSelectRow(code, isChecked) {
    if (isChecked) selectedCodes.add(code);
    else selectedCodes.delete(code);
    updateBatchTargetBadge();
  }
  function toggleSelectAll(checkbox) {
    const rows = getFilteredRows();
    rows.forEach(r => {
      if (checkbox.checked) selectedCodes.add(r.code);
      else selectedCodes.delete(r.code);
    });
    renderTable();
  }
  function exportAllBackupJson() {
    const backupPayload = {
      version: '4.4',
      exportedAt: new Date().toISOString(),
      masterProducts: masterProducts,
      customLeadTimes: getSavedLeadTimes(),
      mfgColors: getSavedMfgColors(),
      savedSalesState: savedSalesState,
      savedStockState: savedStockState,
      savedOrders: getSavedOrders(),
      orderHistory: getSavedOrderHistory(),
      unmanagedOrders: getUnmanagedOrderMap(),
      deletedManufacturers: Array.from(getDeletedManufacturersSet()),
      settings: SafeStorage.get(STORAGE_KEY_SETTINGS, {})
    };
    const blob = new Blob([JSON.stringify(backupPayload, null, 2)], { type: 'application/json;charset=utf-8' });
    triggerBlobDownload(blob, `재고발주시스템_통합백업_${formatNowStr().replace(/[:\s-]/g, '')}.json`);
    showToast('통합 데이터 백업(.json) 파일이 다운로드되었습니다.', 'success');
  }
  function validateBackupPayload(data) {
    if (!data || typeof data !== 'object' || Array.isArray(data)) return '백업 데이터가 객체가 아닙니다.';
    if (!(Array.isArray(data.masterProducts) || (data.savedSalesState && typeof data.savedSalesState === 'object') || (data.savedStockState && typeof data.savedStockState === 'object'))) return '지원되는 백업 데이터가 없습니다.';
    if (data.masterProducts && (!Array.isArray(data.masterProducts) || data.masterProducts.some(p => !p || typeof p !== 'object' || (p.code != null && typeof p.code !== 'string') || (p.name != null && typeof p.name !== 'string')))) return '제품 목록 구조가 올바르지 않습니다.';
    if (data.orderHistory && (!Array.isArray(data.orderHistory) || data.orderHistory.some(h => !h || typeof h !== 'object'))) return '발주 이력 구조가 올바르지 않습니다.';
    if (data.savedOrders && (typeof data.savedOrders !== 'object' || Array.isArray(data.savedOrders))) return '발주 데이터 구조가 올바르지 않습니다.';
    if (data.savedSalesState && (typeof data.savedSalesState !== 'object' || !data.savedSalesState.byCode || typeof data.savedSalesState.byCode !== 'object')) return '출고 데이터 구조가 올바르지 않습니다.';
    if (data.savedStockState && (typeof data.savedStockState !== 'object' || (data.savedStockState.items != null && !Array.isArray(data.savedStockState.items)))) return '재고 데이터 구조가 올바르지 않습니다.';
    return '';
  }
  function importAllBackupJson(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function(e) {
      try {
        const parsed = JSON.parse(e.target.result);
        const validationError = validateBackupPayload(parsed);
        if (validationError) {
          showToast(`유효하지 않은 백업입니다: ${validationError}`, 'error');
          return;
        }
        openConfirmModal(
          '통합 백업 데이터 복원 확인',
          `[${file.name}] 백업 파일을 불러와 제품리스트, 리드타임, 출고/잘넷 재고 데이터, 발주내역을 복원하시겠습니까?`,
          () => {
            if (parsed.customLeadTimes && typeof parsed.customLeadTimes === 'object') { SafeStorage.set(STORAGE_KEY_LEADTIMES, parsed.customLeadTimes); }
            if (parsed.mfgColors && typeof parsed.mfgColors === 'object') { SafeStorage.set(STORAGE_KEY_MFG_COLORS, parsed.mfgColors); }
            if (Array.isArray(parsed.masterProducts)) {
              masterProducts = parsed.masterProducts;
              saveMasterProductsToStorage(masterProducts);
            }
            if (parsed.savedSalesState) {
              savedSalesState = parsed.savedSalesState;
              SafeStorage.set(STORAGE_KEY_SALES, savedSalesState);
            }
            if (parsed.savedStockState) {
              savedStockState = parsed.savedStockState;
              SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
            }
            if (parsed.savedOrders) { SafeStorage.set(STORAGE_KEY_ORDERS, parsed.savedOrders); }
            if (Array.isArray(parsed.orderHistory)) { saveOrderHistory(parsed.orderHistory); }
            if (parsed.unmanagedOrders && typeof parsed.unmanagedOrders === 'object') { saveUnmanagedOrderMap(parsed.unmanagedOrders); }
            if (Array.isArray(parsed.deletedManufacturers)) { saveDeletedManufacturersSet(new Set(parsed.deletedManufacturers)); }
            if (parsed.settings) {
              SafeStorage.set(STORAGE_KEY_SETTINGS, parsed.settings);
              loadSettings();
            }
            rebuildFromSavedData();
            showToast('통합 백업 데이터가 성공적으로 복원되었습니다!', 'success');
          }
        );
      } catch (err) {
        showToast('백업 JSON 파일을 읽는 중 오류가 발생했습니다.', 'error');
      }
      event.target.value = '';
    };
    reader.readAsText(file, 'utf-8');
  }
  function downloadSelfHtml() {
    const blob = new Blob(['<!DOCTYPE html>\n' + document.documentElement.outerHTML], { type: 'text/html;charset=utf-8' });
    triggerBlobDownload(blob, `잘넷_발주_관리_시스템_V4.4_${(getBaseDateStr('2026-10-16')).replace(/-/g, '')}.html`);
    showToast('HTML 시스템 파일이 다운로드되었습니다.', 'success');
  }
  let currentPoForcedEntry=null;
