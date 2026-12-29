
  const $id = (id) => document.getElementById(id);
  let _mfgBadgeCache = {};
  const _mfgStyleCache = {};
  let _itemByCodeMap = new Map();
  let _rowByCodeMap = new Map();
  let _deletedMfgsSetCache = null;
  let _leadTimesCache = null;
  let _unmanagedMapCache = null;
  let _mfgColorsCache = null;
  function setModalOpen(id, isOpen) {
    const m = $id(id);
    if (!m) return;
    m.classList.toggle('hidden', !isOpen);
    m.classList.toggle('flex', Boolean(isOpen));
  }
  function setFormValues(map) {
    Object.entries(map).forEach(([id, val]) => {
      const el = $id(id);
      if (el) el.value = val;
    });
  }
  function localDateIso(date = new Date()) {
    const pad = value => String(value).padStart(2, '0');
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value).replace(/[&<>"']/g, ch => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));
  }
  function getBaseDateStr(fallback = '') {
    return $id('baseDateInput')?.value || fallback || localDateIso();
  }
  function findProductByCode(code) {
    if (!code) return null;
    return _rowByCodeMap.get(code) || _itemByCodeMap.get(code) || masterProducts.find(m => m.code === code) || null;
  }
  function calcDdayInfo(etaDateStr, qty, baseDate) {
    if (!etaDateStr) return { ddayStr: '-', isDelayed: false };
    const diffDays = Math.ceil((new Date(etaDateStr) - baseDate) / 86400000);
    if (diffDays < 0 && qty > 0) return { ddayStr: `지연 D+${Math.abs(diffDays)}`, isDelayed: true };
    if (diffDays >= 0) return { ddayStr: `D-${diffDays}`, isDelayed: false };
    return { ddayStr: '-', isDelayed: false };
  }
  function triggerBlobDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }
  const SafeStorage = {
    _rawCache: {},
    get(key, fallback = null) {
      try {
        const val = (key in this._rawCache) ? this._rawCache[key] : localStorage.getItem(key);
        if (val !== null && val !== undefined) {
          this._rawCache[key] = val;
          return JSON.parse(val);
        }
        return fallback;
      } catch (e) {
        return fallback;
      }
    },
    set(key, val) {
      try {
        const raw = JSON.stringify(val);
        localStorage.setItem(key, raw);
        this._rawCache[key] = raw;
        if (key === STORAGE_KEY_LEADTIMES) _leadTimesCache = null;
        else if (key === STORAGE_KEY_UNMANAGED_ORDER) _unmanagedMapCache = null;
        else if (key === STORAGE_KEY_MFG_COLORS) _mfgColorsCache = null;
        return true;
      } catch (e) {
        showToast('저장하지 못했습니다. 저장 공간을 확인하고 통합 백업을 다운로드해 주세요.', 'error');
        return false;
      }
    },
    remove(key) {
      try {
        delete this._rawCache[key];
        if (key === STORAGE_KEY_LEADTIMES) _leadTimesCache = null;
        else if (key === STORAGE_KEY_UNMANAGED_ORDER) _unmanagedMapCache = null;
        else if (key === STORAGE_KEY_MFG_COLORS) _mfgColorsCache = null;
        localStorage.removeItem(key);
      } catch (e) {}
    }
  };
  {{shared:toast.js}}

  let confirmCallback = null;
  function openConfirmModal(title, message, onConfirm) {
    $id('confirmModalTitle').textContent = title || '작업 확인';
    $id('confirmModalMessage').textContent = message || '';
    confirmCallback = onConfirm;
    setModalOpen('confirmModal', true);
  }
  function closeConfirmModal(confirmed) {
    setModalOpen('confirmModal', false);
    const cb = confirmCallback;
    confirmCallback = null;
    if (confirmed && typeof cb === 'function') cb();
  }
  const DEFAULT_MASTER_PRODUCTS = [];
  const STORAGE_KEY_MASTER    = 'venta_master_products_v4_2';
  const STORAGE_KEY_ORDERS    = 'venta_inventory_orders_v3';
  const STORAGE_KEY_SALES     = 'venta_uploaded_sales_v3';
  const STORAGE_KEY_STOCK     = 'venta_uploaded_stock_v3';
  const STORAGE_KEY_SETTINGS  = 'venta_system_settings_v3';
  const STORAGE_KEY_LEADTIMES = 'venta_custom_leadtimes_v3';
  function cleanKey(str) {
    if (!str) return '';
    return String(str).replace(/\s+/g, '').toLowerCase();
  }
  const STORAGE_KEY_DELETED_STOCK = 'venta_deleted_stock_keys_v4';
  const STORAGE_KEY_DELETED_MFGS = 'venta_deleted_mfgs_v4';
  const STORAGE_KEY_UNMANAGED_ORDER = 'venta_unmanaged_order_codes_v4';
  let activeOrderSortMode = 'ORDER_DATE_DESC';
  let currentOrderDetailModalCode = '';
  const STORAGE_KEY_MFG_COLORS = 'venta_mfg_colors_v4';
  let pendingMfgColorDrafts = {};
  function getDeletedManufacturersSet() {
    if (!_deletedMfgsSetCache) {
      const arr = SafeStorage.get(STORAGE_KEY_DELETED_MFGS, []);
      _deletedMfgsSetCache = new Set(Array.isArray(arr) ? arr : []);
    }
    return _deletedMfgsSetCache;
  }
  function saveDeletedManufacturersSet(setObj) {
    _deletedMfgsSetCache = new Set(setObj);
    SafeStorage.set(STORAGE_KEY_DELETED_MFGS, Array.from(_deletedMfgsSetCache));
  }
  function getUnmanagedOrderMap() {
    if (!_unmanagedMapCache) {
      const map = SafeStorage.get(STORAGE_KEY_UNMANAGED_ORDER, {});
      _unmanagedMapCache = (map && typeof map === 'object') ? map : {};
    }
    return _unmanagedMapCache;
  }
  function saveUnmanagedOrderMap(map) {
    _unmanagedMapCache = map || {};
    SafeStorage.set(STORAGE_KEY_UNMANAGED_ORDER, _unmanagedMapCache);
  }
  function isProductOrderUnmanaged(code, itemObj = null) {
    const map = getUnmanagedOrderMap();
    if (code && map[code] !== undefined) return Boolean(map[code]);
    if (itemObj && itemObj.orderUnmanaged !== undefined) return Boolean(itemObj.orderUnmanaged);
    return false;
  }
  function toggleOrderUnmanaged(code, unmanagedFlag, showMsg = true) {
    if (!code) return;
    const flag = Boolean(unmanagedFlag);
    const map = getUnmanagedOrderMap();
    if (flag) map[code] = true;
    else delete map[code];
    saveUnmanagedOrderMap(map);
    masterProducts.forEach(m => {
      if (m.code === code) m.orderUnmanaged = flag;
    });
    saveMasterProductsToStorage(masterProducts);
    if (savedStockState && Array.isArray(savedStockState.items)) {
      savedStockState.items.forEach(it => {
        if (it.code === code) it.orderUnmanaged = flag;
      });
      SafeStorage.set(STORAGE_KEY_STOCK, savedStockState);
    }
    itemsData.forEach(it => {
      if (it.code === code) it.orderUnmanaged = flag;
    });
    recalculateAll();
    if (!$id('productOrderDetailModal').classList.contains('hidden')) { renderProductOrderDetailModal(); }
    if (showMsg) {
      showToast(
        flag
          ? `[${code}] 품목이 '발주관리 안함'으로 설정되어 발주 필요 품목에서 제외됩니다.`
          : `[${code}] 품목의 발주관리가 다시 활성화되었습니다.`,
        flag ? 'info' : 'success'
      );
    }
  }
  const DISTINCT_MFG_HEX_PALETTE = [
    '#7C3AED','#E11D48','#0284C7','#059669','#D97706','#2563EB','#DB2777','#0D9488','#EA580C','#4F46E5',
    '#65A30D','#9333EA','#0891B2','#DC2626','#16A34A','#CA8A04','#C026D3','#475569','#B45309','#0369A1',
    '#15803D','#7E22CE','#BE123C','#0F766E','#1D4ED8','#A21CAF','#C2410C','#4D7C0F','#3730A3','#9D174D'
  ];
  const QUICK_SWATCH_HEXES = ['#7C3AED','#E11D48','#0284C7','#059669','#D97706','#2563EB','#DB2777','#0D9488','#EA580C','#65A30D','#0891B2','#DC2626','#C026D3','#CA8A04','#475569'];
  