function check(ok,msg){if(!ok)throw new Error(msg)}
function readTable(input){
 const rows=[];let row=[],field='',quoted=false;
 const text=input.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n';
  if(quoted){
   if(c!=='"')field+=c;
   else if(text[i+1]==='"'){field+='"';i++}
   else quoted=false;
  }else if(c==='"'&&!field)quoted=true;
  else if(c==='\t'||c==='\n'){
   row.push(field.trim());field='';
   if(c==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
  }else field+=c;
 }
 check(!quoted,'셀의 따옴표가 닫히지 않았습니다. 표 전체를 다시 복사해 주세요.');
 check(rows.length>1&&rows.some(r=>r.length>1),'열 제목과 데이터 행을 포함해 엑셀에서 두 열 이상 복사해 주세요.');
 return rows;
}
const clean=v=>String(v??'').replace(/\s/g,'');
function number(v,label,optional=false){
 let s=clean(v).replace(/[₩원]/g,'').replace(/^\((.*)\)$/,'-$1');
 if(s==='-'||(!s&&optional))return 0;
 check(/^[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?$/.test(s),label+' 값을 숫자로 확인해 주세요.');
 const n=Number(s.replace(/,/g,''));check(Number.isFinite(n),label+' 값이 너무 큽니다.');return n;
}