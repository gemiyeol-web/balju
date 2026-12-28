// One product can have several independent outstanding orders.
const boardSelection = new Set();
const boardKey = item => JSON.stringify([item.row.code,item.entry.id]);
let boardVisible = [];
function syncBoardSelection(){
  const count=boardSelection.size;
  const all=$id('odSelectVisible');
  if(all){
    all.checked=count>0 && count===boardVisible.length;
    all.indeterminate=count>0 && count<boardVisible.length;
    all.disabled=!boardVisible.length;
  }
  $id('odBatchEdit').textContent=count ? '선택 수정 · '+count+'건' : '선택 수정';
  $id('odBatchEdit').disabled=!count;
  $id('odBatchCount').textContent=count+'건 선택';
  $id('odReceiveAll').hidden=!!count;
  if(!count){
    $id('odBatchBar').hidden=true;
    $id('odBatchDate').value=$id('odBatchMemo').value='';
    $id('odBatchField').value='etaDate';
    changeBoardField();
  }
  $id('odBatchEdit').setAttribute('aria-expanded', String(!$id('odBatchBar').hidden));
}
function setBoardRows(entries){
  boardVisible=entries;
  const keys=new Set(entries.map(boardKey));
  for(const key of boardSelection)if(!keys.has(key))boardSelection.delete(key);
  syncBoardSelection();
}
function checkBoardRow(input){
  const key=input.value;
  if(input.checked)boardSelection.add(key);
  else boardSelection.delete(key);
  input.closest('tr').classList.toggle('od-picked',input.checked);
}
function selectBoardRows(checked){
  for(const input of $id('activeOrdersBody').querySelectorAll('input.od-select-entry')){
    input.checked=checked;
    checkBoardRow(input);
  }
  syncBoardSelection();
}
function showBoardBatch(open){
  $id('odBatchBar').hidden=!open;
  syncBoardSelection();
  if(open)$id('odBatchField').focus();
}
function changeBoardField(){
  const field=$id('odBatchField').value;
  $id('odBatchDate').value='';
  $id('odBatchDate').hidden=field==='memo';
  $id('odBatchMemo').hidden=field!=='memo';
  $id('odBatchDate').setAttribute('aria-label',field==='orderDate'?'새 발주일자':'새 입고예정일');
  $id('odBatchHint').textContent=field==='orderDate'?'품목별 리드타임으로 입고예정일도 다시 계산합니다.':field==='memo'?'선택한 발주의 메모를 바꿉니다.':'발주일과 수량은 유지됩니다.';
}
function applyBoardBatch(){
  const targets=boardVisible.filter(item=>boardSelection.has(boardKey(item)));
  if(!targets.length)return;
  const field=$id('odBatchField').value;
  const memo=field==='memo';
  const object=memo?'메모를':field==='etaDate'?'입고예정일을':'발주일자를';
  const value=memo?$id('odBatchMemo').value.trim():$id('odBatchDate').value;
  if(!value || (!memo && !/^\d{4}-\d\d-\d\d$/.test(value)))return showToast(object+' 입력해 주세요.','warning');
  if(field==='etaDate' && targets.some(({entry})=>entry.orderDate>value))return showToast('입고예정일이 발주일보다 빠른 건이 있습니다. 날짜를 확인해 주세요.','warning');
  const note=field==='orderDate'?' 품목별 리드타임으로 입고예정일도 다시 계산합니다.':'';
  openConfirmModal('선택 발주 일괄 수정', '선택한 '+targets.length+'건의 '+object+' “'+value+'”로 변경할까요?'+note,()=>{
    const saved=getSavedOrders(),changed=new Set();
    for(const item of targets){
      const {row,entry}=item;
      const code=row.code;
      const entries=saved[code]?.entries.filter(e=>e.id===entry.id);
      if(entries?.length!==1 || !boardSelection.has(boardKey(item)) ||
         ['qty','etaDate','memo','orderDate'].some(k=>(entries[0][k]||'')!==(entry[k]||'') && !(k==='orderDate'&&!entries[0][k]))){
        return showToast('발주 내용이 바뀌었습니다. 다시 조회해 주세요.','warning');
      }
      if(!memo && pendingOrderDrafts[code] && entries[0]===saved[code].entries[0]){
        return showToast('발주서 작성에서 '+code+'의 변경사항을 먼저 반영해 주세요.','warning');
      }
      const current=entries[0];
      current[field]=value;
      if(field==='orderDate')current.etaDate=calcEtaFromOrderDate(value,row.leadTimeDays);
      changed.add(code);
    }
    for(const code of changed) saved[code]=normalizeOrderRecord(saved[code],getBaseDateStr(),getProductLeadTimeByCode(code));
    if(!SafeStorage.set(STORAGE_KEY_ORDERS,saved))return;
    boardSelection.clear();
    recalculateAll();
    showToast(targets.length+'건의 '+object+' 변경했습니다.','success');
  });
}
