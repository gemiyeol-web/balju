function openProductHistoryModal(code='',editHistId=''){
  const history=syncActiveOrdersToHistory();
  const products=new Map();
  for(const item of [...masterProducts,...itemsData,...history]){
    if(item.code&&!products.has(item.code))products.set(item.code,item);
  }
  const sel=$id('phProductSelect');
  sel.replaceChildren(new Option('전체 품목',''));
  for(const p of products.values())sel.add(new Option('['+(p.manufacturer||'미지정')+'] '+p.name+' ('+p.code+')',p.code));
  setModalOpen('productHistoryModal',true);
  onPhProductSelectChange(code);
  if(editHistId)editPhHistoryRecord(editHistId);
  else sel.focus({preventScroll:true});
}
function closeProductHistoryModal(){setModalOpen('productHistoryModal',false)}
function onPhProductSelectChange(code){
  currentHistoryModalCode=code||'';
  $id('phProductSelect').value=currentHistoryModalCode;
  resetPhHistoryForm();
  renderProductHistoryModal();
  $id('phHistoryTableBody').closest('.ph-grid').scrollTo(0,0);
}
function setHistoryEditor(record){
  const code=currentHistoryModalCode;
  const day=record?.orderDate||getBaseDateStr();
  setFormValues({
    phEditHistoryId:record?.id||'',phInputStatus:record?.status||'RECEIVED',
    phInputBatchSeq:record?formatBatchSeqLabel(record.batchSeqLabel,day):code?computeNextBatchSeqLabel(code,day):'',
    phInputQty:record?.qty||'',phInputOrderDate:day,
    phInputEtaDate:record?.etaDate||calcEtaFromOrderDate(day,getProductLeadTimeByCode(code)),
    phInputReceivedDate:record?.receivedDate||'',phInputMemo:record?.memo||''
  });
  $id('phInputBatchSeq').dataset.auto=record?'0':'1';
  const form=$id('phSaveBtn').form;
  form.dataset.editing=String(!!record);
  form.querySelector('.ph-fields').hidden=!code;
  $id('phReset').hidden=!code;
  $id('phFormTitle').textContent=record?'발주이력 수정 · '+record.name:code?'발주이력 추가':'새 이력을 추가하려면 조회 품목을 선택하세요.';
  $id('phSaveBtn').textContent=record?'수정 저장':'이력 추가';
  if(record) delete $id('phReset').dataset.deskReset; else $id('phReset').dataset.deskReset='form';
  $id('phReset').textContent=record?'수정 취소':'입력 초기화';
  onPhStatusSelectChange();
  document.querySelectorAll('#phHistoryTableBody tr[data-id]').forEach(tr=>tr.classList.toggle('ph-editing',tr.dataset.id===record?.id));
}
function resetPhHistoryForm(){setHistoryEditor(null)}
function onPhStatusSelectChange(){
  const input=$id('phInputReceivedDate');
  input.disabled=$id('phInputStatus').value!=='RECEIVED';
  input.required=!input.disabled;
  if(input.disabled)input.value='';
  else if(!input.value)input.value=getBaseDateStr();
}
function onPhOrderDateChange(){
  const date=$id('phInputOrderDate').value;
  if(!date)return;
  $id('phInputEtaDate').value=calcEtaFromOrderDate(date,getProductLeadTimeByCode(currentHistoryModalCode));
  if($id('phInputBatchSeq').dataset.auto==='1')$id('phInputBatchSeq').value=computeNextBatchSeqLabel(currentHistoryModalCode,date);
}
function renderProductHistoryModal(){
  const code=currentHistoryModalCode;
  const snap=code?getProductInfoSnapshot(code):null;
  $id('phModalSub').textContent=snap?[snap.spec,snap.manager,'리드타임 '+snap.plannedLeadTimeDays+'일'].filter(v=>v&&v!=='-').join(' · '):'전체 품목의 발주와 입고 기록';
  const list=getSavedOrderHistory().filter(h=>!code||h.code===code)
    .sort((a,b)=>(b.orderDate||'').localeCompare(a.orderDate||'')||(b.updatedAt||'').localeCompare(a.updatedAt||''));
  const received=list.filter(h=>h.status==='RECEIVED'),active=list.filter(h=>h.status==='ACTIVE');
  const fmt=n=>Number(n||0).toLocaleString('ko-KR');
  const sum=rows=>rows.reduce((s,r)=>s+Number(r.qty||0),0);
  const days=received.filter(h=>h.actualLeadTimeDays!=null&&Number(h.actualLeadTimeDays)>=0);
  $id('phKpiTotalCount').textContent=fmt(list.length)+'건';
  $id('phKpiCountSub').textContent='진행 '+active.length+' · 완료 '+received.length+' · 취소 '+(list.length-active.length-received.length);
  $id('phKpiTotalQty').textContent=fmt(sum(active)+sum(received))+'개';
  $id('phKpiQtySub').textContent='진행 '+fmt(sum(active))+'개 · 완료 '+fmt(sum(received))+'개';
  const avg=days.length?Math.round(days.reduce((s,h)=>s+Number(h.actualLeadTimeDays),0)/days.length):null;
  const diff=snap&&avg!=null?avg-snap.plannedLeadTimeDays:null;
  $id('phKpiLeadTimeCompare').textContent=avg==null?'—':avg+'일';
  $id('phKpiLeadTimeSub').textContent=avg==null?'입고 완료 기록 없음':days.length+'건 평균'+(diff==null?'':diff===0?' · 계획과 동일':' · '+Math.abs(diff)+'일 '+(diff<0?'단축':'지연'));
  $id('phKpiRecentDates').textContent=list.find(h=>h.orderDate&&h.status!=='CANCELED')?.orderDate||'—';
  $id('phKpiRecentSub').textContent='최근 입고 '+(received.map(h=>h.receivedDate).filter(Boolean).sort().pop()||'—');
  const tbody=$id('phHistoryTableBody');
  tbody.innerHTML=list.map(h=>{
    const actual=h.actualLeadTimeDays,delta=actual-(h.plannedLeadTimeDays||90);
    const timing=actual==null?'—':Number(actual)+'일<small>'+(delta===0?'계획과 동일':Math.abs(delta)+'일 '+(delta<0?'단축':'지연'))+'</small>';
    const status=h.status==='RECEIVED'?['SAFE','입고 완료']:h.status==='CANCELED'?['CANCELED','발주 취소']:['TRANSIT','발주 진행'];
    return `<tr data-id="${escapeHtml(h.id)}">
      <td><strong>${escapeHtml(h.orderDate||'—')}</strong></td>
      <td><b>${escapeHtml(h.name)}</b><small>${escapeHtml(h.manufacturer||'미지정')} · ${escapeHtml(h.code)}</small></td>
      <td><strong>${escapeHtml(formatBatchSeqLabel(h.batchSeqLabel,h.orderDate))}</strong></td>
      <td><span class="od-pill" data-kind="${status[0]}">${status[1]}</span></td>
      <td><b>${fmt(h.qty)}개</b></td>
      <td>${escapeHtml(h.etaDate||'—')}</td><td>${escapeHtml(h.receivedDate||'—')}</td><td>${timing}</td>
      <td>${escapeHtml(h.memo||'—')}<small>${escapeHtml(h.updatedAt||'')}</small></td>
      <td><div><button type="button" onclick="editPhHistoryRecord(this.closest('tr').dataset.id)">수정</button>
      <button type="button" onclick="deletePhHistoryRecord(this.closest('tr').dataset.id)">삭제</button></div></td>
    </tr>`;
  }).join('')||'<tr><td colspan="10">등록된 발주이력이 없습니다.</td></tr>';
}
function editPhHistoryRecord(id){
  const record=getSavedOrderHistory().find(h=>h.id===id);
  if(!record)return;
  if(record.code!==currentHistoryModalCode)onPhProductSelectChange(record.code);
  setHistoryEditor(record);
  $id('phInputBatchSeq').focus();
  $id('phInputBatchSeq').select();
}
document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||$id('productHistoryModal').classList.contains('hidden')||!$id('confirmModal').classList.contains('hidden'))return;
  if($id('phEditHistoryId').value)resetPhHistoryForm();
  else closeProductHistoryModal();
});
