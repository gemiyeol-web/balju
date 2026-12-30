function showToast(message,type,options){
 const raw=String(message??'').trim()
 if(!raw||!document.body)return
 const kind=({danger:'error',error:'error',warn:'warning',warning:'warning',success:'success'})[type]||
 (/^(❌|🚫)|실패|오류|하지 못했/.test(raw)?'error':/^⚠|없습니다|해 주세요|해주세요/.test(raw)?'warning':/^✅|완료|되었습니다|했습니다|복사됨/.test(raw)?'success':'info')
 const msg=raw.replace(/^(?:✅|❌|⚠|ℹ|🚫|✔|📋|📂|💾|🎉|⏳|🔄|📥|📤|📝|📁|❗)\uFE0F?\s*/u,'')||raw
 // The launcher reports the actual save outcome after the file dialog closes.
 if(window.__zdRelayUntil>performance.now()&&kind!=='error'&&kind!=='warning'&&/다운로드/.test(msg)&&!/취소|실패/.test(msg))return
 const actions=Array.isArray(options?.actions)?options.actions:null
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
   .download{gap:7px;pointer-events:auto;padding:9px 10px 9px 12px}
   .download span{display:grid;gap:1px;flex:1;min-width:0;line-height:1.35;color:var(--tone)}
   .download small{overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:#475c72;font-size:11px;font-weight:500}
   :host([data-night]) .download small{color:#cbd9ec}
   button{flex:none;cursor:pointer;min-height:30px;padding:5px 11px;line-height:1.3;font-family:inherit;font-size:12px;font-weight:650;border:1px solid #ffffff91;border-radius:16px;background:#23394a0d;color:inherit;white-space:nowrap}
   button.primary{background:#16273c;color:white;border-color:transparent}
   button.dismiss{background:none;border:none;font-size:18px;font-weight:400;padding:0;width:28px}
   :host([data-night]) button:not(.dismiss){background:#ffffff19;border-color:#ffffff40}
   :host([data-night]) button.primary{background:#e7f2ff;color:#172941}
   button:hover{box-shadow:inset 0 0 0 50px #6098dc2e}
   button:focus-visible{outline:2px solid var(--tone);outline-offset:1px}
   @media(max-width:440px){.download{flex-wrap:wrap;justify-content:center}.download span{flex-basis:70%}.download .dismiss{order:-1}.download svg,.download span{order:-2}}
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
 if(host.showPopover&&!host.matches(':popover-open')){
  host.popover='manual'
  host.showPopover()
 }
 const note=document.createElement('div')
 note.className='note '+kind
 note.setAttribute('role',kind==='error'?'alert':'status')
 const path={success:'M5 12l5 5L20 7',warning:'M12 7v6m0 4v.1',info:'M12 11v6m0-10v.1',error:'M7 7l10 10M7 17 17 7'}[kind]
 note.innerHTML=`<svg viewBox="0 0 24 24" aria-hidden="true" stroke="currentColor" fill="none" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg><span></span>`
 note.lastChild.textContent=msg
 const key=actions?options.key:msg
 for(const old of root.querySelectorAll('.note'))if(old.noticeKey===key)old.dispose()
 note.noticeKey=key
 let timer
 note.dispose=()=>{clearTimeout(timer);note.remove()}
 const close=()=>{
   note.dispose()
   if(!root.querySelector('.note'))host.dispose()
 }
 if(actions){
  note.classList.add('download')
  if(options.compact)note.style.maxWidth='min(100%,390px)'
  const detail=document.createElement('small')
  detail.textContent=options.detail
  detail.title=options.key
  note.lastChild.append(detail)
  for(const {label,run,style} of [...actions,{label:'×',style:'dismiss',run:close}]){
   const button=document.createElement('button')
   button.type='button'
   button.textContent=label
   button.className=style||''
   if(style==='dismiss')button.setAttribute('aria-label','알림 닫기')
   button.onclick=async()=>{
    if(button.dataset.busy)return
    button.dataset.busy='1'
    try{if(await run())close()}finally{delete button.dataset.busy}
   }
   note.append(button)
  }
 }
 root.append(note)
 while(root.childElementCount>4||root.childElementCount>2&&host.offsetHeight>innerHeight*.55)root.children[1].dispose()
 const start=()=>{
  clearTimeout(timer)
  if(!note.isConnected||note.matches(':hover,:focus-within'))return
  timer=setTimeout(()=>{
   note.classList.add('out')
   timer=setTimeout(close,170)
 },actions?(options.durationMs??8500):Math.min(12000,Math.max(kind==='error'?5000:3200,msg.length*75)))}
 note.onmouseenter=note.onfocusin=()=>{clearTimeout(timer);note.classList.remove('out')}
 note.onmouseleave=start
 note.onfocusout=()=>queueMicrotask(start)
 start()
}