function hslToHex(h, s, l) {
    s /= 100;
    l /= 100;
    const k = n => (n + h / 30) % 12;
    const a = s * Math.min(l, 1 - l);
    const f = n => l - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    const toHex = x => Math.round(255 * x).toString(16).padStart(2, '0');
    return `#${toHex(f(0))}${toHex(f(8))}${toHex(f(4))}`.toUpperCase();
  }
  function getSavedMfgColors() {
    if (!_mfgColorsCache) _mfgColorsCache = SafeStorage.get(STORAGE_KEY_MFG_COLORS, {}) || {};
    return _mfgColorsCache;
  }
  function saveMfgColors(map) {
    _mfgColorsCache = map || {};
    _mfgBadgeCache = {};
    SafeStorage.set(STORAGE_KEY_MFG_COLORS, _mfgColorsCache);
  }
  function getAllKnownManufacturers() {
    const set = new Set();
    (masterProducts || []).forEach(p => { if (p && p.manufacturer) set.add(String(p.manufacturer).trim()); });
    (itemsData || []).forEach(i => { if (i && i.manufacturer) set.add(String(i.manufacturer).trim()); });
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b, 'ko'));
  }
  function pickUnusedDistinctHex(usedHexSet, indexHint = 0) {
    for (let i = 0; i < DISTINCT_MFG_HEX_PALETTE.length; i++) {
      const candidate = DISTINCT_MFG_HEX_PALETTE[i].toUpperCase();
      if (!usedHexSet.has(candidate)) return candidate;
    }
    let step = indexHint;
    while (step < 500) {
      const candidate = hslToHex((step * 137.508) % 360, 74, 43);
      if (!usedHexSet.has(candidate)) return candidate;
      step++;
    }
    return '#6366F1';
  }
  function ensureUniqueManufacturerColors() {
    const map = getSavedMfgColors();
    const mfgs = getAllKnownManufacturers();
    const used = new Set();
    let changed = false;
    const defaultSeeds = {
      '로앤오일': '#7C3AED',
      '닥터오트커': '#E11D48',
      '스타': '#0284C7',
      '쿠킹플러스': '#059669',
      'EGS': '#D97706',
      '미지정': '#64748B'
    };
    mfgs.forEach((mfg, idx) => {
      let curHex = map[mfg] ? String(map[mfg]).toUpperCase() : '';
      if (!/^#[0-9A-F]{6}$/.test(curHex) || used.has(curHex)) {
        const seed = defaultSeeds[mfg] ? defaultSeeds[mfg].toUpperCase() : '';
        if (seed && !used.has(seed)) {
          curHex = seed;
        } else {
          curHex = pickUnusedDistinctHex(used, idx);
        }
        map[mfg] = curHex;
        changed = true;
      }
      used.add(curHex);
    });
    if (changed) saveMfgColors(map);
    return map;
  }
  function getManufacturerHexColor(mfg) {
    const name = String(mfg || '미지정').trim();
    if (name === '미지정' || name === '-') {
      const map = getSavedMfgColors();
      return map[name] || '#64748B';
    }
    const map = getSavedMfgColors();
    if (map[name] && /^#[0-9A-Fa-f]{6}$/.test(map[name])) {
      return map[name].toUpperCase();
    }
    const used = new Set(Object.values(map).map(v => String(v || '').toUpperCase()));
    const newHex = pickUnusedDistinctHex(used, Object.keys(map).length);
    map[name] = newHex;
    saveMfgColors(map);
    return newHex;
  }
  function hexToRgb(hex) {
    const clean = String(hex || '#6366F1').replace('#', '');
    const num = parseInt(clean, 16);
    if (isNaN(num)) return { r: 99, g: 102, b: 241 };
    return {
      r: (num >> 16) & 255,
      g: (num >> 8) & 255,
      b: num & 255
    };
  }
  function getManufacturerInlineStyle(hex) {
    if (_mfgStyleCache[hex]) return _mfgStyleCache[hex];
    const { r, g, b } = hexToRgb(hex);
    const res = {
      hex,
      badgeStyle: `background-color: rgba(${r}, ${g}, ${b}, 0.14); border-color: rgba(${r}, ${g}, ${b}, 0.48); color: rgb(${Math.max(0, Math.round(r * 0.42))}, ${Math.max(0, Math.round(g * 0.42))}, ${Math.max(0, Math.round(b * 0.42))});`,
      dotStyle: `background-color: ${hex};`
    };
    _mfgStyleCache[hex] = res;
    return res;
  }
  function renderManufacturerBadge(mfg, clickable = true) {
    const label = String(mfg || '미지정').trim();
    const cacheKey = `${label}|${clickable ? 1 : 0}`;
    if (_mfgBadgeCache[cacheKey]) return _mfgBadgeCache[cacheKey];
    const hex = getManufacturerHexColor(label);
    const st = getManufacturerInlineStyle(hex);
    const safeLabel = label.replace(/'/g, "\\'");
    const clickAttr = clickable ? `onclick="filterByManufacturerQuick('${safeLabel}')" title="클릭 시 [${label}] 제조사 필터링 (왼쪽 컬러점 ● 클릭 시 색상 변경)"` : '';
    const dotClickAttr = `onclick="event.stopPropagation(); openMfgColorModal('${safeLabel}')" title="[${label}] 컬러칩 색상 변경하기"`;
    const cursorCls = clickable ? 'cursor-pointer hover:brightness-95' : '';
    const html = `<span ${clickAttr} style="${st.badgeStyle}" class="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold border ${cursorCls} transition shadow-2xs"><span ${dotClickAttr} style="${st.dotStyle}" class="w-2.5 h-2.5 rounded-full shrink-0 cursor-pointer ring-1 ring-black/15 hover:scale-125 transition"></span><span>${escapeHtml(label)}</span></span>`;
    _mfgBadgeCache[cacheKey] = html;
    return html;
  }
  function setManufacturerColor(mfg, newHex, refreshUI = true) {
    const name = String(mfg || '').trim();
    if (!name || !/^#[0-9A-Fa-f]{6}$/.test(newHex)) return;
    const map = getSavedMfgColors();
    map[name] = newHex.toUpperCase();
    saveMfgColors(map);
    if (refreshUI) {
      updateKpiAndActiveOrders();
      renderTable();
      if (!$id('masterModal').classList.contains('hidden')) { renderMasterModalTable(); }
      if (!$id('mfgColorModal').classList.contains('hidden')) { renderMfgColorModalList(); }
    }
  }
  function reassignAllMfgColorsUnique() {
    const mfgs = getAllKnownManufacturers();
    const map = {};
    const used = new Set();
    mfgs.forEach((mfg, idx) => {
      const hex = pickUnusedDistinctHex(used, idx);
      map[mfg] = hex;
      used.add(hex);
    });
    saveMfgColors(map);
    renderMfgColorModalList();
    updateKpiAndActiveOrders();
    renderTable();
    if (!$id('masterModal').classList.contains('hidden')) { renderMasterModalTable(); }
    showToast(`전체 ${mfgs.length}개 제조사에 중복 없는 고유 색상이 자동 배정되었습니다!`, 'success');
  }
  function openMfgColorModal(focusMfg = '') {
    pendingMfgColorDrafts = {};
    ensureUniqueManufacturerColors();
    renderMfgColorModalList(focusMfg);
    setModalOpen('mfgColorModal', true);
  }
  function closeMfgColorModal() {
    pendingMfgColorDrafts = {};
    setModalOpen('mfgColorModal', false);
  }
  function updateMfgDraftNotice() {
    const noticeEl = $id('mfgColorPendingNotice');
    if (!noticeEl) return;
    const cnt = Object.keys(pendingMfgColorDrafts).length;
    noticeEl.textContent = cnt > 0
      ? `⚠️ 색상 변경 대기 중 ${cnt}건 — 우측 [확인] 또는 하단 [변경 색상 전체 확인]을 눌러야 적용됩니다.`
      : '';
  }
  function stageMfgColorDraft(mfg, newHex, reRender = true) {
    const name = String(mfg || '').trim();
    if (!name || !/^#[0-9A-Fa-f]{6}$/.test(newHex)) return;
    const upper = newHex.toUpperCase();
    const savedHex = getManufacturerHexColor(name).toUpperCase();
    if (upper === savedHex) {
      delete pendingMfgColorDrafts[name];
    } else {
      pendingMfgColorDrafts[name] = upper;
    }
    if (reRender) {
      renderMfgColorModalList(name);
    } else {
      const st = getManufacturerInlineStyle(upper);
      const badgeEl = document.querySelector(`[data-mfg-preview-badge="${CSS.escape(name)}"]`);
      const dotEl = document.querySelector(`[data-mfg-preview-dot="${CSS.escape(name)}"]`);
      const hexTextEl = document.querySelector(`[data-mfg-hex-label="${CSS.escape(name)}"]`);
      const confirmBtn = document.querySelector(`[data-mfg-confirm-btn="${CSS.escape(name)}"]`);
      if (badgeEl) badgeEl.setAttribute('style', st.badgeStyle);
      if (dotEl) dotEl.setAttribute('style', st.dotStyle);
      if (hexTextEl) hexTextEl.textContent = upper;
      if (confirmBtn) {
        confirmBtn.className = 'px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-extrabold text-xs shadow-xs transition ring-2 ring-amber-400';
        confirmBtn.textContent = '확인(미적용)';
      }
      updateMfgDraftNotice();
    }
  }
  function confirmSingleMfgColor(mfg) {
    const name = String(mfg || '').trim();
    if (!name) return;
    const newHex = pendingMfgColorDrafts[name] || getManufacturerHexColor(name);
    delete pendingMfgColorDrafts[name];
    setManufacturerColor(name, newHex, true);
    showToast(`[${name}] 컬러칩 색상(${newHex})이 확인 적용되었습니다.`, 'success');
  }
  function applyAllPendingMfgColors() {
    const keys = Object.keys(pendingMfgColorDrafts);
    if (keys.length === 0) {
      closeMfgColorModal();
      return;
    }
    const map = getSavedMfgColors();
    keys.forEach(mfg => {
      map[mfg] = pendingMfgColorDrafts[mfg].toUpperCase();
    });
    pendingMfgColorDrafts = {};
    saveMfgColors(map);
    updateKpiAndActiveOrders();
    renderTable();
    if (!$id('masterModal').classList.contains('hidden')) { renderMasterModalTable(); }
    closeMfgColorModal();
    showToast(`${keys.length}개 제조사의 변경된 컬러칩 색상이 적용되었습니다.`, 'success');
  }
  function deleteManufacturerFromSystem(mfg) {
    const name = String(mfg || '').trim();
    if (!name || name === '미지정') {
      showToast("'미지정' 기본 구분은 삭제할 수 없습니다.", 'warning');
      return;
    }
    const affectedCount = itemsData.filter(i => (i.manufacturer || '미지정') === name).length;
    openConfirmModal(
      '제조사 삭제 및 미지정 전환 확인',
      `[${name}] 제조사를 삭제하시겠습니까?\n(해당 제조사에 속한 ${affectedCount}개 품목은 삭제되지 않고 제조사가 '미지정'으로 안전하게 전환됩니다)`,
      () => {
        const delSet = getDeletedManufacturersSet();
        delSet.add(name);
        saveDeletedManufacturersSet(delSet);
        masterProducts.forEach(p => {
          if ((p.manufacturer || '').trim() === name) { p.manufacturer = '미지정'; }
        });
        saveMasterProductsToStorage(masterProducts);
        if (savedStockState && Array.isArray(savedStockState.items)) {
          savedStockState.items.forEach(it => {
            if ((it.manufacturer || '').trim() === name) { it.manufacturer = '미지정'; }
          });
          SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
        }
        const hist = getSavedOrderHistory();
        let histChanged = false;
        hist.forEach(h => {
          if ((h.manufacturer || '').trim() === name) {
            h.manufacturer = '미지정';
            histChanged = true;
          }
        });
        if (histChanged) saveOrderHistory(hist);
        const colorMap = getSavedMfgColors();
        delete colorMap[name];
        saveMfgColors(colorMap);
        delete pendingMfgColorDrafts[name];
        const mfgSel = $id('manufacturerSelect');
        if (mfgSel && mfgSel.value === name) mfgSel.value = 'ALL';
        rebuildFromSavedData();
        renderMfgColorModalList();
        if (!$id('masterModal').classList.contains('hidden')) { renderMasterModalTable(); }
        showToast(`[${name}] 제조사가 삭제되고 소속 ${affectedCount}개 품목이 '미지정'으로 전환되었습니다.`, 'info');
      }
    );
  }
  