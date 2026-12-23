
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
  function showToast(message,type){
 const raw=String(message??'').trim()
 if(!raw||!document.body)return
 const kind=({danger:'error',error:'error',warn:'warning',warning:'warning',success:'success'})[type]||
 (/^(❌|🚫)|실패|오류|하지 못했/.test(raw)?'error':/^⚠|없습니다|해 주세요|해주세요/.test(raw)?'warning':/^✅|완료|되었습니다|했습니다|복사됨/.test(raw)?'success':'info')
 const msg=raw.replace(/^(?:✅|❌|⚠|ℹ|🚫|✔|📋|📂|💾|🎉|⏳|🔄|📥|📤|📝|📁|❗)\uFE0F?\s*/u,'')||raw
 let host=document.getElementById('zd-notices')
 if(!host?.shadowRoot){
  host?.remove()
  host=document.createElement('div')
  host.id='zd-notices'
  const root=host.attachShadow({mode:'open'})
  root.innerHTML=`<style>
   :host{all:initial!important;position:fixed!important;inset:auto 0 var(--notice-bottom,20px)!important;margin:auto!important;width:min(460px,calc(100vw - 32px))!important;height:auto!important;overflow:visible!important;pointer-events:none!important;z-index:2147483647!important;display:grid!important;gap:8px!important;justify-items:center!important;font:600 14px/1.5 Pretendard,"Malgun Gothic",sans-serif!important}
   .note{display:flex;align-items:center;gap:10px;box-sizing:border-box;max-width:100%;min-width:0;padding:11px 18px 11px 12px;border-radius:23px;background:linear-gradient(145deg,#fffffff2,#eff7ffce);border:1px solid #ffffffef;box-shadow:inset 0 1px 1px #fff9,0 6px 22px #122b5326,0 1px 4px #162f5715;backdrop-filter:blur(22px) saturate(155%);color:#172941;--tone:#245fcc;animation:appear .23s cubic-bezier(.2,.8,.25,1) both}
   .success{--tone:#07805d}.warning{--tone:#aa5900}.error{--tone:#c82d49}
   :host([data-night]) .note{background:linear-gradient(145deg,#273b55ef,#111e32df);border-color:#dceaff45;box-shadow:inset 0 1px 1px #fff2,0 6px 24px #0004;color:#f5faff;--tone:#8ebaff}
   :host([data-night]) .success{--tone:#63e3b4}:host([data-night]) .warning{--tone:#ffcd76}:host([data-night]) .error{--tone:#ff95a6}
   svg{flex:none;width:18px;height:18px;padding:4px;color:var(--tone);background:color-mix(in srgb,currentColor 12%,transparent);border-radius:50%}
   span{min-width:0;overflow-wrap:anywhere;word-break:keep-all;white-space:pre-line;max-height:22vh;overflow:auto;pointer-events:auto;user-select:text}
   .out{animation:appear .16s ease-in reverse both}
   @keyframes appear{from{opacity:0;transform:translateY(8px) scale(.97)}to{opacity:1;transform:none}}
   @media(prefers-reduced-motion:reduce){.note{animation:none}}
  </style>`
  document.body.append(host)
  const place=()=>{
   const html=document.documentElement,bar=document.getElementById('zalnet-utility-footer')
   const h=bar?.offsetHeight?Math.max(0,innerHeight-bar.getBoundingClientRect().top):parseFloat(getComputedStyle(html).paddingBottom)||0
   host.style.setProperty('--notice-bottom',h+20+'px')
   host.toggleAttribute('data-night',!!document.querySelector('html:is(.theme-dark,.dark,.zalnet-dark,[data-theme="dark"]),body:is(.theme-dark,.dark,.zalnet-dark,[data-theme="dark"])'))
  }
  const ro=new ResizeObserver(place),mo=new MutationObserver(place)
  ro.observe(document.documentElement)
  const footer=document.getElementById('zalnet-utility-footer')
  if(footer)ro.observe(footer)
  for(const el of [document.documentElement,document.body])mo.observe(el,{attributes:true,attributeFilter:['class','data-theme']})
  window.addEventListener('resize',place)
  host.dispose=()=>{ro.disconnect();mo.disconnect();window.removeEventListener('resize',place);host.remove()}
  place()
 }
 const root=host.shadowRoot
 if(host.showPopover){
  host.popover='manual'
  if(host.matches(':popover-open'))host.hidePopover()
  host.showPopover()
 }
 const note=document.createElement('div')
 note.className='note '+kind
 note.setAttribute('role',kind==='error'?'alert':'status')
 const path={success:'M5 12l5 5L20 7',warning:'M12 7v6m0 4v.1',info:'M12 11v6m0-10v.1',error:'M7 7l10 10M7 17 17 7'}[kind]
 note.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg><span></span>`
 note.lastChild.textContent=msg
 for(const old of root.querySelectorAll('.note'))if(old.textContent===msg)old.remove()
 root.append(note)
 while(root.childElementCount>4||root.childElementCount>2&&host.offsetHeight>innerHeight*.55)root.children[1].remove()
 let timer
 const start=()=>{timer=setTimeout(()=>{
   note.classList.add('out')
   setTimeout(()=>{note.remove();if(!root.querySelector('.note'))host.dispose()},170)
 },Math.min(12000,Math.max(kind==='error'?5000:3200,msg.length*75)))}
 note.onmouseenter=()=>clearTimeout(timer)
 note.onmouseleave=start
 start()
}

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
  let activeOrderSortMode = 'QTY_DESC';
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
  