// One annual sequence per manufacturer. Unknown manufacturers stay product-specific.
function batchScope(code,manufacturer){
  const name=String(manufacturer||'').trim();
  return name&&name!=='미지정'?'maker:'+name:'item:'+code;
}
function batchSuggestions(date){
  const yy=getShortYear2(date), maxima=new Map(), dates=new Map();
  const scopeOf=code=>batchScope(code,findProductByCode(code)?.manufacturer);
  function count(scope,label,ordered){
    const part=formatBatchSeqLabel(label,ordered,1).match(/^(\d{2})년\s*(\d+)차/);
    if(part){
      if(part[1]===yy)maxima.set(scope,Math.max(maxima.get(scope)||0,Number(part[2])));
    }else if(ordered&&getShortYear2(ordered)===yy){
      if(!dates.has(scope))dates.set(scope,new Set());
      dates.get(scope).add(ordered);
    }
  }
  for(const [code,record] of Object.entries(getSavedOrders())){
    const scope=scopeOf(code);
    for(const entry of record.entries)count(scope,entry.batchSeqLabel,entry.orderDate);
  }
  for(const h of getSavedOrderHistory()){
    if(!h||h.status==='CANCELED')continue;
    const scope=findProductByCode(h.code)?scopeOf(h.code):batchScope(h.code,h.manufacturer);
    count(scope,h.batchSeqLabel,h.orderDate);
  }
  return code=>{
    const key=scopeOf(code);
    return yy+'년 '+((maxima.get(key)||dates.get(key)?.size||0)+1)+'차';
  };
}
function computeNextBatchSeqLabel(code,date=getBaseDateStr()){
  return batchSuggestions(date)(code);
}

// Build the manufacturer lookup at most once per year during a bulk operation.
function makeBatchLookup(){
  const years=new Map();
  return (code,date)=>{
    const year=getShortYear2(date);
    if(!years.has(year))years.set(year,batchSuggestions(date));
    return years.get(year)(code);
  };
}

// Never report success if one of the two related storage keys failed.
function saveOrderPair(orders,history){
  const previous=SafeStorage.get(STORAGE_KEY_ORDERS,{});
  if(!SafeStorage.set(STORAGE_KEY_ORDERS,orders))return false;
  if(saveOrderHistory(history))return true;
  SafeStorage.set(STORAGE_KEY_ORDERS,previous);
  return false;
}
function addPoOrders(items,date){
  const orders=getSavedOrders(),history=getSavedOrderHistory();
  const seen=new Set();
  for(const {row,qty,batchLabel,entry,orderDate=date,etaDate} of items){
    const code=row.code,days=resolveLeadTimeDays(row);
    const entries=orders[code]?.entries||[];
    if(seen.has(code)||entries.some(e=>e.batchSeqLabel===batchLabel)||
       history.some(h=>h.code===code&&h.status!=='CANCELED'&&formatBatchSeqLabel(h.batchSeqLabel,h.orderDate)===batchLabel)){
      showToast(row.name+'의 '+batchLabel+' 발주가 이미 있습니다. 차수를 확인하거나 엑셀만 다운로드해 주세요.','warning');
      return false;
    }
    entries.push({id:'ORD_'+crypto.randomUUID(),batchSeqLabel:batchLabel,qty,orderDate,etaDate:etaDate||calcEtaFromOrderDate(orderDate,days),memo:entry?.memo||''});
    orders[code]=normalizeOrderRecord({entries},orderDate,days);
    seen.add(code);
  }
  syncActiveOrdersToHistory(orders,history,false);
  if(!saveOrderPair(orders,history))return false;
  for(const code of seen)delete pendingOrderDrafts[code];
  updatePendingDraftBadge();
  recalculateAll();
  return true;
}
