  busy=apply.disabled=cancel.disabled=area.readOnly=true;
  const done=plan;
  await done.commit();box.close();
  if(done.shared&&window.parent!==window&&window.__ZALNET_INITIAL_THEME__){
   try{sharePaste(done.shared,kind)}catch(e){showToast('이 앱에는 반영했지만 공용 엑셀 전송 실패 · '+e.message,'warning')}
  }
 }catch(e){reset();info.dataset.error='true';info.textContent=e.message||'표를 처리하지 못했습니다.'}
 finally{busy=apply.disabled=cancel.disabled=area.readOnly=false}
};
