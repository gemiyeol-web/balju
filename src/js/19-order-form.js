// The embedded workbook contains only layout, fixed captions and the logo.
const poHeaderCells = {
  A1:'poTitle', A3:'poSupplierName', A4:'poSupplierContact', A5:'poSupplierAddress',
  A6:'poSupplierPhone', A7:'poSupplierEmail', G3:'poBuyerCompany', G4:'poBuyerAddress',
  G5:'poBuyerPhone', G6:'poBuyerManager', G7:'poBuyerEmail'
};
const poHeaderKey='venta_po_header_v1';
function readPoHeader(){
  return Object.fromEntries(Object.entries(poHeaderCells).map(([cell,id])=>[cell,$id(id).value.trim()]));
}
function showPoHeader(header){
  for(const [cell,id] of Object.entries(poHeaderCells)){
    if(typeof header?.[cell]==='string')$id(id).value=header[cell];
  }
}
function savePoHeader(){
  if(SafeStorage.set(poHeaderKey,readPoHeader()))showToast('발주서 제목과 양쪽 회사 정보를 저장했습니다.','success');
}
async function importPoHeader(input){
  const file=input.files[0];
  if(!file)return;
  input.value='';
  try{
    const book=XLSX.read(await file.arrayBuffer(),{type:'array',sheetRows:10});
    const sheet=book.Sheets['잘넷']||book.Sheets[book.SheetNames[0]];
    const text=ref=>String(sheet?.[ref]?.v??'').trim();
    if(['No','품명','규격','발주수량','이너수량','마스터수량','바코드','특이사항'].some(
      (title,i)=>text('ABCDEFGH'[i]+'10').replace(/\s/g,'')!==title)){
      showToast('잘넷 발주서 양식의 엑셀 파일을 선택해 주세요.','warning');
      return;
    }
    showPoHeader(Object.fromEntries(Object.keys(poHeaderCells).map(ref=>[ref,text(ref)])));
    showToast('회사 정보를 불러왔습니다. 다음에도 사용하려면 기본값으로 저장하세요.','success');
  }catch(err){
    console.error(err);
    showToast('발주서의 회사 정보를 읽지 못했습니다.','error');
  }
}
function makeZalnetPo(items,date){
  const zip=XLSX.CFB.read(poFormBase64,{type:'base64'});
  const part=XLSX.CFB.find(zip,'/xl/worksheets/sheet1.xml');
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(part.content),'application/xml');
  const ns=doc.documentElement.namespaceURI;
  const rows=Array.from(doc.getElementsByTagName('row'));
  const setCell=(cell,value)=>{
    cell.replaceChildren();
    cell.removeAttribute('t');
    if(value==null||value==='')return;
    if(typeof value==='number'&&Number.isFinite(value)){
      const v=doc.createElementNS(ns,'v');
      v.textContent=String(value);
      cell.append(v);
      return;
    }
    cell.setAttribute('t','inlineStr');
    const inline=doc.createElementNS(ns,'is'),t=doc.createElementNS(ns,'t');
    t.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space','preserve');
    t.textContent=String(value).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'').slice(0,32767);
    inline.append(t);
    cell.append(inline);
  };
  const [year,month,day]=date.split('-');
  const header=readPoHeader();
  header.A2='발주일자  :  '+year+' 년 '+month+'월 '+day+' 일';
  for(const [ref,value] of Object.entries(header))setCell(doc.querySelector('c[r="'+ref+'"]'),value);

  // Keep the 17 numbered lines, final bottom border and merged notes of the original.
  const extra=Math.max(0,items.length-17);
  const lines=rows.slice(10,26);
  function renumber(row,num){
    row.setAttribute('r',num);
    for(const c of row.children)c.setAttribute('r',c.getAttribute('r')[0]+num);
  }
  if(extra){
    for(const row of rows.slice(26))renumber(row,Number(row.getAttribute('r'))+extra);
    for(const merge of doc.getElementsByTagName('mergeCell')){
      merge.setAttribute('ref',merge.getAttribute('ref').replace(/\d+/g,n=>Number(n)>=28?Number(n)+extra:n));
    }
    doc.querySelector('dimension').setAttribute('ref','A1:H'+(33+extra));
    doc.querySelector('pageSetup').setAttribute('fitToHeight','0');
    const fragment=doc.createDocumentFragment();
    for(let i=0;i<extra;i++){
      const row=rows[25].cloneNode(true);
      renumber(row,27+i);
      lines.push(row);
      fragment.append(row);
    }
    rows[26].before(fragment);
  }
  lines.push(rows[26]);
  const includeMemo=$id('poIncludeMemo').checked;
  items.forEach(({row,qty,entry},i)=>{
    const values=[i+1,row.name,row.spec==='-'?'':row.spec,qty,row.inner||'',row.master||'',
      String(row.barcode||''),includeMemo?entry?.memo||'':''];
    values.forEach((value,j)=>setCell(lines[i].children[j],value));
  });
  part.content=new TextEncoder().encode(new XMLSerializer().serializeToString(doc));
  part.size=part.content.length;
  return new Blob([XLSX.CFB.write(zip,{fileType:'zip',type:'buffer',compression:true})],
    {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
function poFormFileName(items,date){
  const names=items.slice(0,2).map(it=>it.row.name).join(',').replace(/[\\/:*?"<>|\x00-\x1F]/g,'').trim();
  const suffix=items.length>2?' 외 '+(items.length-2)+'종':'';
  return date.slice(2).replaceAll('-','')+'_잘넷 발주서_'+Array.from(names).slice(0,72).join('')+suffix+'.xlsx';
}

function updatePoLayout(){
  const internal=$id('poLayout').value==='internal';
  const supplier=$id('poSupplierName');
  if(internal){
    supplier.dataset.recipient=supplier.value;
    if(supplier.dataset.manufacturer)supplier.value=supplier.dataset.manufacturer;
  }else if($id('poModal').classList.contains('po-internal')){
    supplier.value=supplier.dataset.recipient||'';
  }
  $id('poModal').classList.toggle('po-internal',internal);
  $id('poLayoutHint').textContent=internal
    ?'내부용 상세표에는 담당자, 리드타임, 현재고와 차수가 포함됩니다.'
    :'선택한 품목을 낱개 수량으로 출력합니다. 선택이 없으면 조회 중인 발주·추천 품목이 포함됩니다.';
}
function preparePoHeader(manufacturer){
  $id('poLayout').value='zalnet';
  $id('poIncludeMemo').checked=false;
  $id('poSupplierName').dataset.manufacturer=manufacturer!=='미지정'?manufacturer:'';
  updatePoLayout();
  showPoHeader(SafeStorage.get(poHeaderKey));
}
