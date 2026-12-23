function listMonthsBetween(minDate,maxDate){
  if(!minDate||!maxDate)return [];
  const sY=parseInt(minDate.slice(0,4),10),sM=parseInt(minDate.slice(5,7),10);
  const eY=parseInt(maxDate.slice(0,4),10),eM=parseInt(maxDate.slice(5,7),10);
  if(isNaN(sY)||isNaN(sM)||isNaN(eY)||isNaN(eM))return [];
  const res=[];let y=sY,m=sM,guard=0;
  while((y<eY||(y===eY&&m<=eM))&&guard++<120){
    res.push(`${y}-${String(m).padStart(2,"0")}`);
    m++;if(m>12){m=1;y++;}
  }
  return res;
}
function pickField(row,candidates){
  for(const key of candidates){if(row[key]!==undefined&&row[key]!=="")return row[key];}
  const cleanedMap={};
  Object.keys(row).forEach(k=>{cleanedMap[cleanKey(k)]=row[k];});
  for(const key of candidates){const ck=cleanKey(key);if(cleanedMap[ck]!==undefined&&cleanedMap[ck]!=="")return cleanedMap[ck];}
  return "";
}
function handleFileUpload(event,type){
  const file=event.target.files[0];
  if(!file)return;
  const reader=new FileReader();
  reader.onload=function(e){
    try{
      const data=new Uint8Array(e.target.result);
      const workbook=XLSX.read(data,{type:"array",cellDates:true});
      const firstSheet=workbook.SheetNames[0];
      const sheetObj=workbook.Sheets[firstSheet];
      if(type==="out"){
        const rows=XLSX.utils.sheet_to_json(sheetObj,{defval:""});
        if($id('outUploadMode').value==='REPLACE_ALL'){
          const range=processOutUpload(rows,file.name,true);
          if(!range)throw Error('교체할 출고 자료가 없습니다.');
          openConfirmModal('전체 출고 내역 교체',range+'만 남기고 다른 연도와 월의 출고 내역도 모두 삭제합니다. 계속할까요?',()=>{
            if($id('outUploadMode').value!=='REPLACE_ALL')return;
            processOutUpload(rows,file.name);rebuildFromSavedData();
          });
          return;
        }
        processOutUpload(rows,file.name);
      }else if(type==="stock"){
        processStockUpload(sheetObj,file.name);
      }
      rebuildFromSavedData();
    }catch(err){
      showToast(`파일 처리 중 오류가 발생했습니다: ${err.message||err}`,"error");
    }
    event.target.value="";
  };
  reader.readAsArrayBuffer(file);
}
function processOutUpload(rows,fileName,preview=false){
  const mode=$id("outUploadMode")?.value||"MERGE_MONTH";
  const selectedYear=$id("yearSelect")?.value||"2026";
  const incDailyByCode={},incDailyByName={};
  const incMonthlyByCode={},incMonthlyByName={};
  const monthlyColNonZero={};
  const uploadedDates=new Set();
  const uploadedMonths=new Set();
  let validCount=0,hasAnyMonthlyCols=false;
  const isSummaryText=(s)=>/^(?:<\s*총\s*계\s*>|총\s*계|합\s*계|소\s*계|total|sum)$/i.test(String(s||"").trim());
  const addMonthly=(map,k,ym,q)=>{if(!k)return;if(!map[k])map[k]={};map[k][ym]=(map[k][ym]||0)+q;};
  const addDaily=(map,k,ymd,q)=>{if(!k)return;if(!map[k])map[k]={};map[k][ymd]=(map[k][ymd]||0)+q;};
rows.forEach((r,index)=>{
    const code=String(pickField(r,["품목코드","제품코드","상품코드","코드"])||"").trim();
    const name=String(pickField(r,["품   명","품 명","품명","한글품명","제품명","상품명"])||"").trim();
    if(!code&&!name)return;
    if(isSummaryText(code)||isSummaryText(name))return;
    const ck=name?cleanKey(name):"";
    let rowHasMonthlyCols=false;
    for(let m=1;m<=12;m++){
      const mVal=pickField(r,[`${m}월`,`${m}월출고`,`${String(m).padStart(2,"0")}월`]);
      if(mVal!==""&&mVal!==undefined){
        rowHasMonthlyCols=true;hasAnyMonthlyCols=true;
        const ym=`${selectedYear}-${String(m).padStart(2,"0")}`;
        const q=preview?sheetNumber(mVal,(index+2)+'행 '+m+'월'):parseFloat(String(mVal).replace(/,/g,""))||0;
        if(q!==0)monthlyColNonZero[ym]=(monthlyColNonZero[ym]||0)+1;
        addMonthly(incMonthlyByCode,code,ym,q);
        addMonthly(incMonthlyByName,ck,ym,q);
      }
    }
    if(rowHasMonthlyCols){validCount++;return;}
    const rawQty=pickField(r,["출고수량","납품수량","판매수량","수량","출고량","매출수량"]);
    const rawDate=pickField(r,["출고일자","납품일자","납품일","일자","거래일자","판매일자","출고일","날짜","년월"]);
const q=preview?sheetNumber(rawQty,(index+2)+'행 출고수량'):parseFloat(String(rawQty).replace(/,/g,""))||0;
const d=rawDate;
const ymd=parseFullDate(d,selectedYear);
if(preview&&ymd&&!sheetValidDay(ymd))throw Error((index+2)+'행 출고일자를 확인해 주세요.');
    if(ymd){
      const ym=ymd.slice(0,7);
      uploadedDates.add(ymd);uploadedMonths.add(ym);validCount++;
      addDaily(incDailyByCode,code,ymd,q);addDaily(incDailyByName,ck,ymd,q);
      addMonthly(incMonthlyByCode,code,ym,q);addMonthly(incMonthlyByName,ck,ym,q);
      return;
    }
const ym=parseYearMonth(d,selectedYear);
if(preview&&(!ym||!sheetValidDay(ym+'-01')))throw Error((index+2)+'행의 날짜나 월을 확인해 주세요.');if(!ym)return;
    uploadedMonths.add(ym);validCount++;
    addMonthly(incMonthlyByCode,code,ym,q);addMonthly(incMonthlyByName,ck,ym,q);
  });
  if(validCount===0){
if(preview)return;
    showToast(`엑셀 [${fileName}]에서 유효한 출고/납품 데이터(일자·수량)를 찾지 못했습니다. 기존 데이터는 유지됩니다.`,"warning");
    return;
  }
  if(hasAnyMonthlyCols){
    const activeMCols=Object.keys(monthlyColNonZero);
    activeMCols.forEach(ym=>uploadedMonths.add(ym));
    if(mode!=="REPLACE_ALL"){
      const keepSet=new Set(activeMCols);
      [incMonthlyByCode,incMonthlyByName].forEach(mp=>{
        Object.keys(mp).forEach(k=>{Object.keys(mp[k]).forEach(ym=>{if(!keepSet.has(ym))delete mp[k][ym];});});
      });
    }
  }
  const cloneNested=(obj)=>{const out={};Object.keys(obj||{}).forEach(k=>{out[k]={...(obj[k]||{})};});return out;};
  const seedBaseFromExisting=()=>{
    const bc=cloneNested(savedSalesState&&savedSalesState.byCode);
    const bn=cloneNested(savedSalesState&&savedSalesState.byName);
    if(Object.keys(bc).length===0&&Object.keys(bn).length===0){
      const srcList=(Array.isArray(itemsData)&&itemsData.length>0)?itemsData:(Array.isArray(masterProducts)?masterProducts:[]);
      srcList.forEach(it=>{
        if(!it||!it.sales||typeof it.sales!=="object")return;
        const ks=Object.keys(it.sales);
        if(!ks.length)return;
        const c=String(it.code||"").trim(),n=cleanKey(it.name||"");
        if(c)bc[c]={...(bc[c]||{}),...it.sales};
        if(n)bn[n]={...(bn[n]||{}),...it.sales};
      });
    }
    return {bc,bn};
  };
  const sortedDates=Array.from(uploadedDates).sort();
  const minDate=sortedDates[0]||"";
  const maxDate=sortedDates[sortedDates.length-1]||"";
  const affectedMonths=new Set([...uploadedMonths,...listMonthsBetween(minDate,maxDate)]);
if(preview){
 if(!affectedMonths.size&&mode!=='REPLACE_ALL')throw Error('반영할 월별 수량이 없습니다.');
 if(hasAnyMonthlyCols&&minDate)throw Error('일별 표와 월별 표는 별도로 반영해 주세요.');
 return validCount+'건 · '+(minDate?minDate+' ~ '+maxDate:[...affectedMonths].sort().join(', ')||selectedYear+'년');
}
  const mergeDailyRange=(oldM,oldD,incM,incD)=>{
    const resM=cloneNested(oldM);
    const resD=cloneNested(oldD);
    if(minDate&&maxDate){
      Object.keys(resD).forEach(k=>{
        Object.keys(resD[k]).forEach(dt=>{if(dt>=minDate&&dt<=maxDate)delete resD[k][dt];});
      });
      Object.keys(incD).forEach(k=>{
        if(!resD[k])resD[k]={};
        Object.keys(incD[k]).forEach(dt=>{resD[k][dt]=incD[k][dt];});
      });
      const allKeys=new Set([...Object.keys(resM),...Object.keys(resD),...Object.keys(incM)]);
      allKeys.forEach(k=>{
        affectedMonths.forEach(ym=>{
          let sum=0,hasDay=false;
          if(resD[k]){
            Object.keys(resD[k]).forEach(dt=>{if(dt.startsWith(ym+"-")){sum+=Number(resD[k][dt])||0;hasDay=true;}});
          }
          if(hasDay){
            if(!resM[k])resM[k]={};
            if(sum!==0)resM[k][ym]=sum;
            else delete resM[k][ym];
          }else if(incM[k]&&incM[k][ym]!==undefined){
            if(!resM[k])resM[k]={};
            if(incM[k][ym]!==0)resM[k][ym]=incM[k][ym];
            else delete resM[k][ym];
          }else if(resM[k]&&resM[k][ym]!==undefined){
            const mStart=ym+"-01";
            if(minDate<=mStart)delete resM[k][ym];
          }
        });
      });
    }else{
      Object.keys(resM).forEach(k=>{affectedMonths.forEach(ym=>{if(resM[k])delete resM[k][ym];});});
      Object.keys(incM).forEach(k=>{resM[k]=Object.assign(resM[k]||{},incM[k]);});
    }
    return {resM,resD};
  };
  const addSumMap=(oldM,oldD,incM,incD)=>{
    const resM=cloneNested(oldM),resD=cloneNested(oldD);
    Object.keys(incM).forEach(k=>{if(!resM[k])resM[k]={};Object.keys(incM[k]).forEach(ym=>{resM[k][ym]=(resM[k][ym]||0)+incM[k][ym];});});
    Object.keys(incD).forEach(k=>{if(!resD[k])resD[k]={};Object.keys(incD[k]).forEach(dt=>{resD[k][dt]=(resD[k][dt]||0)+incD[k][dt];});});
    return {resM,resD};
  };
  const prevCovered=new Set(Array.isArray(savedSalesState&&savedSalesState.coveredMonths)?savedSalesState.coveredMonths:[]);
  affectedMonths.forEach(ym=>prevCovered.add(ym));
  if(mode==="REPLACE_ALL"){
    savedSalesState={updatedAt:formatNowStr(),fileName,rowCount:validCount,byCode:incMonthlyByCode,byName:incMonthlyByName,dailyByCode:incDailyByCode,dailyByName:incDailyByName,coveredMonths:Array.from(affectedMonths),lastDateRange:minDate?`${minDate} ~ ${maxDate}`:""};
  }else if(mode==="ADD_SUM"){
    const base=seedBaseFromExisting();
    const cRes=addSumMap(base.bc,savedSalesState&&savedSalesState.dailyByCode,incMonthlyByCode,incDailyByCode);
    const nRes=addSumMap(base.bn,savedSalesState&&savedSalesState.dailyByName,incMonthlyByName,incDailyByName);
    savedSalesState={updatedAt:formatNowStr(),fileName,rowCount:(savedSalesState&&savedSalesState.rowCount||0)+validCount,byCode:cRes.resM,byName:nRes.resM,dailyByCode:cRes.resD,dailyByName:nRes.resD,coveredMonths:Array.from(prevCovered),lastDateRange:minDate?`${minDate} ~ ${maxDate}`:""};
  }else{
    const base=seedBaseFromExisting();
    const cRes=mergeDailyRange(base.bc,savedSalesState&&savedSalesState.dailyByCode,incMonthlyByCode,incDailyByCode);
    const nRes=mergeDailyRange(base.bn,savedSalesState&&savedSalesState.dailyByName,incMonthlyByName,incDailyByName);
    savedSalesState={updatedAt:formatNowStr(),fileName,rowCount:validCount,byCode:cRes.resM,byName:nRes.resM,dailyByCode:cRes.resD,dailyByName:nRes.resD,coveredMonths:Array.from(prevCovered),lastDateRange:minDate?`${minDate} ~ ${maxDate}`:""};
  }
  SafeStorage.set(STORAGE_KEY_SALES,savedSalesState);
  if(mode==='REPLACE_ALL'){
    $id('outUploadMode').value='MERGE_MONTH';
    $id('outUploadMode').dispatchEvent(new Event('change'));
  }
  const firstYm=Array.from(affectedMonths).sort()[0];
  if(firstYm)syncYearSelectOptions(firstYm.substring(0,4));
  const rangeMsg=minDate?` (${minDate} ~ ${maxDate} 구간 덮어쓰기 · 기존 타기간 유지)`:" (업로드 월만 갱신 · 기존 타월 유지)";
  showToast(`출고리스트 [${fileName}] ${validCount.toLocaleString()}건 반영 완료!${mode==="REPLACE_ALL"?" (전체 교체)":rangeMsg}`,"success");
}
