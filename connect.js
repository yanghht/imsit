// Official WordPress category 1 is the /news/ archive.
const newsURL='https://imsit.ru/news/'
const newsAPI='https://imsit.ru/wp-json/wp/v2/posts?categories=1&per_page=12&_fields=id,date,title,link'
const archiveNews=[{"date":"2026-12-21T19:58:00","title":{"rendered":"Скажи наркотикам «НЕТ»"},"link":"https://imsit.ru/news/skazhi-narkotikam-net-2/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-47.jpg"},{"date":"2026-12-21T19:57:00","title":{"rendered":"Профилактика вредных зависимостей в молодежной среде"},"link":"https://imsit.ru/news/profilaktika-vrednyh-zavisimostej-v-molodezhnoj-srede-4/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-46.jpg"},{"date":"2026-12-21T19:55:00","title":{"rendered":"Предновогодняя встреча Студенческого совета Краснодара"},"link":"https://imsit.ru/news/prednovogodnyaya-vstrecha-studencheskogo-soveta-krasnodara/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-45.jpg"},{"date":"2026-12-21T19:54:00","title":{"rendered":"Поезд Победы"},"link":"https://imsit.ru/news/poezd-pobedy/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titiul.jpg"},{"date":"2026-12-21T19:52:00","title":{"rendered":"От Героев Великой Отечественной войны к Героям нашего времени. Диалог поколений"},"link":"https://imsit.ru/news/ot-geroev-velikoj-otechestvennoj-vojny-k-geroyam-nashego-vremeni-dialog-pokolenij/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-44.jpg"},{"date":"2026-12-21T19:51:00","title":{"rendered":"О законопослушном поведении во время зимних каникул"},"link":"https://imsit.ru/news/o-zakonoposlushnom-povedenii-vo-vremya-zimnih-kanikul/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-43.jpg"},{"date":"2026-12-21T19:50:00","title":{"rendered":"На краевом форуме добровольцев"},"link":"https://imsit.ru/news/na-kraevom-forume-dobrovolczev/","cover":"https://imsit.ru/wp-content/uploads/2026/12/tiitul.jpg"},{"date":"2026-12-21T19:45:00","title":{"rendered":"Мой регион"},"link":"https://imsit.ru/news/moj-region/","cover":"https://imsit.ru/wp-content/uploads/2026/12/89dcff60-9318-47c4-96f1-74c5906b986e.jpg"},{"date":"2026-12-21T19:38:00","title":{"rendered":"День памяти погибших в вооруженном конфликте в Чеченской Республике"},"link":"https://imsit.ru/news/den-pamyati-pogibshih-v-vooruzhennom-konflikte-v-chechenskoj-respublike/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-42.jpg"},{"date":"2026-12-21T19:36:00","title":{"rendered":"Безопасный интернет"},"link":"https://imsit.ru/news/bezopasnyj-internet/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-41.jpg"},{"date":"2026-12-21T19:30:00","title":{"rendered":"«Галерея юбиляров» в Информационно-библитечном центре"},"link":"https://imsit.ru/news/galereya-yubilyarov-v-informaczionno-biblitechnom-czentre/","cover":"https://imsit.ru/wp-content/uploads/2026/12/titul-40.jpg"},{"date":"2026-12-18T15:29:56","title":{"rendered":"БИТВа ученых!"},"link":"https://imsit.ru/news/bitva-uchenyh/","cover":"https://imsit.ru/wp-content/uploads/2026/12/218baa87-415f-45df-8f02-331cb7eca397.jpg"}]
let feedCache,feedJob,staticNews
const previewFiles=new Map()
async function savedPhotos(){
 if(!window.imsitPreview)return []
 if(!staticNews)staticNews=fetch('news-index.json?v=2',{signal:AbortSignal.timeout(4500)})
  .then(r=>r.ok?r.json():[]).then(rows=>{
   for(const n of rows)if(Number.isSafeInteger(n.id))previewFiles.set(n.link,'preview-'+n.id+'.jpg')
   return cleanNews(rows)
  }).catch(()=>[])
 return staticNews
}
function newsPage(){
 return '<div class="between"><h1>Новости</h1><a class="source" href="'+newsURL+'" target="_blank" rel="noopener noreferrer">Сайт ИМСИТ ↗</a></div><div class="feed" aria-live="polite"></div>'
}
function cleanNews(rows){
 const decoder=document.createElement('textarea')
 return rows.filter(x=>x.title?.rendered&&/^https:\/\/imsit\.ru\/news\/[^/?#]+\/?$/.test(x.link)&&/^\d{4}-\d\d-\d\d/.test(x.date))
 .map(x=>{
   decoder.innerHTML=x.title.rendered.replace(/<[^>]*>/g,'').replaceAll('<','&lt;')
   return {id:x.id,cover:newsImage(archiveNews.find(n=>n.link===x.link)?.cover),title:decoder.value,url:x.link,date:x.date.slice(0,10)}
 })
}
function newsImage(url){
 return typeof url==='string'&&/^https:\/\/imsit\.ru\/wp-content\/uploads\/[^?#]+?\.(?:png|webp|gif|jpe?g|avif)$/i.test(url)?url:''
}
async function newsPhotos(list){
 const ids=list.filter(n=>!previewFiles.has(n.url)).map(n=>n.id).filter(Number.isSafeInteger)
 if(!ids.length)return list
 const api='https://imsit.ru/wp-json/wp/v2/media?per_page=100&media_type=image&_fields=post,source_url,media_details&parent='+ids.join(',')
 const [media,covers]=await Promise.all([
   fetch(api,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(7000)})
    .then(r=>r.ok?r.json():[]).catch(()=>[]),
   window.imsitPreview?{}:fetch('/news-covers',{credentials:'omit',signal:AbortSignal.timeout(7000)}).then(r=>r.ok?r.json():{}).catch(()=>({}))
 ])
 for(const n of list){
  const files=Array.isArray(media)?media.filter(m=>m.post===n.id&&newsImage(m.source_url)):[]
  const cover=newsImage(covers[n.url])||n.cover
  const image=files.find(m=>m.source_url===cover)||(!cover&&(files.find(m=>/\/ti+tu?i?ul(?:[.-]|$)/i.test(m.source_url))||files[0]))
  const sizes=image?.media_details?.sizes
  n.cover=cover||newsImage(image?.source_url)
  n.preview=newsImage(sizes?.medium_large?.source_url)||n.cover
  n.thumb=newsImage(sizes?.medium?.source_url)||n.preview
 }
 return list
}
function photoCard(n,compact,i){
 const cover=newsImage(n.cover)||newsImage(archiveNews.find(x=>x.link===n.url)?.cover)
 const sources=[...new Set([previewFiles.get(n.url),newsImage(compact?n.thumb:n.preview),cover].filter(Boolean))]
 const img=sources.length?'<img alt="" referrerpolicy="no-referrer" decoding="async" loading="'+(i<3?'eager':'lazy')+'" src="'+esc(sources[0])+'" data-backup="'+esc(JSON.stringify(sources.slice(1)))+'">':''
 return '<a target="_blank" rel="noopener noreferrer" href="'+esc(n.url)+'">'+
   '<span class="news-photo">'+img+'</span><span class="news-caption"><time>'+displayDate(n.date,{day:'numeric',month:'long',year:'numeric'})+'</time><strong>'+esc(n.title)+'</strong></span>'+icon('arrow-up-right')+'</a>'
}


async function loadNews(){
 const block=$('.feed')
 if(!block)return
 const compact=block.classList.contains('compact')
 function draw(list,offline){
  if(!block.isConnected)return
  const rows=list.slice(0,compact?3:12)
  block.innerHTML=(offline?'<small>Показана сохранённая лента. <button class="link retry">Повторить</button></small>':'')+
   rows.map((n,i)=>photoCard(n,compact,i)).join('')
  block.querySelectorAll('.news-photo img').forEach(img=>{
   const backups=JSON.parse(img.dataset.backup)
   const fallback=()=>{
    if(backups.length)img.src=backups.shift()
    else img.remove()
   }
   img.onerror=fallback
   if(img.complete&&!img.naturalWidth)fallback()
  })
  if(offline)block.querySelector('.retry').onclick=loadNews
  icons()
 }
 if(feedCache&&Date.now()-feedCache.at<600000)return draw(feedCache.list)
 block.innerHTML='<small>Загружаем новости ИМСИТ…</small>'
 const savedRows=await savedPhotos()
 if(!block.isConnected)return
 if(savedRows.length)draw(savedRows,false)
 try{
  if(!feedJob)feedJob=fetch(newsAPI,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(9000)})
   .then(r=>{if(!r.ok)throw Error();return r.json()}).then(cleanNews).then(newsPhotos).then(list=>{
    if(!list.length)throw Error()
    feedCache={list,at:Date.now()}
    try{localStorage.setItem('imsit.news.v2',JSON.stringify(list))}catch{}
    return list
   }).finally(()=>{feedJob=null})
  const fresh=await feedJob
  if(!savedRows.length||JSON.stringify(fresh)!==JSON.stringify(savedRows))draw(fresh,false)
 }catch{
  let saved=feedCache?.list
  try{saved??=JSON.parse(localStorage.getItem('imsit.news.v2'))?.filter(n=>typeof n.url==='string'&&n.url.startsWith(newsURL)&&typeof n.date==='string'&&typeof n.title==='string')}catch{}
  draw(saved?.length?saved:savedRows.length?savedRows:cleanNews(archiveNews),true)
 }
}

let chatPeer=0,chatOwner=0,chatTimer
const drafts=new Map()
const unreadCount=()=>data.peers?.reduce((n,p)=>n+p.unread,0)||0
function peerLine(p){
 const names=data.courses.filter(c=>me.role==='student'?c.teacher===p.id:c.gid===p.gid).map(c=>c.name)
 return (me.role==='teacher'?group(p.gid)+' · ':'')+names.join(', ')
}
function chatPage(){
 const peer=data.peers.find(p=>p.id===chatPeer)
 return `<div class="between"><h1>Обращения</h1><small>${window.imsitPreview?'Демо · переписка только в этом браузере':'Внутренний чат'}</small></div>
 <section class="inbox ${peer?'opened-chat':''}">
 <div class="directory"><h2>${me.role==='student'?'Преподаватели':'Ученики'}</h2>
 <input type="search" aria-label="Поиск собеседника" placeholder="Имя, ${me.role==='student'?'предмет':'группа'}…">
 <div class="peers"></div></div>
 <div class="conversation">${peer?`<div class="chat-head">${btnIcon('arrow-left','chat:0','К списку')}<div><b>${esc(peer.name)}</b><small>${esc(peerLine(peer))}</small></div></div>
 <div class="thread" role="log" aria-label="Переписка"></div>
 <div class="compose"><textarea rows="2" maxlength="2000" aria-label="Сообщение" placeholder="Напишите сообщение…"></textarea>
 <button class="primary" aria-label="Отправить" title="Отправить">${icon('send')}</button></div>`:
 '<div class="chat-start">'+icon('messages-square')+'<h2>Выберите собеседника</h2><p>Здесь появится ваша переписка.</p></div>'}
 </div></section><small class="chat-status" role="status"></small>`
}
function updateCount(){
 const count=unreadCount()
 const nav=$('nav [data-act="page:chat"]')
 if(nav){
  nav.querySelector('.unread')?.remove()
  if(count)nav.insertAdjacentHTML('beforeend','<b class="unread">'+count+'</b>')
 }
 document.querySelectorAll('.stats [data-act="page:chat"] strong,.f-kpis [data-act="page:chat"] span>b').forEach(x=>x.textContent=count)
}
function connectPages(){
 clearInterval(chatTimer)
 if(chatOwner!==me?.id){chatPeer=0;drafts.clear();chatOwner=me?.id}
 if(!['student','teacher'].includes(me?.role))return
 if(page==='home'||page==='news')loadNews()
 updateCount()
 const root=$('.inbox'),who=me.id,peer=chatPeer
 const list=root?.querySelector('.peers'),search=root?.querySelector('input'),thread=root?.querySelector('.thread')
 const input=root?.querySelector('textarea'),send=root?.querySelector('.compose button'),status=$('.chat-status')
 const active=()=>me?.id===who&&(!root||root.isConnected)
 let last='',seq=0,older=false,messages=[],sending=false
 function directory(){
  if(!list)return
  const query=search.value.toLowerCase().trim()
  list.innerHTML=data.peers.filter(p=>(p.name+' '+peerLine(p)).toLowerCase().includes(query)).map(p=>
   '<button data-act="chat:'+p.id+'" class="'+(p.id===peer?'active':'')+'"><span class="avatar">'+esc(initials(p.name))+'</span><span><b>'+esc(p.name)+'</b><small>'+esc(p.preview||peerLine(p))+'</small></span>'+(p.unread?'<b class="unread">'+p.unread+'</b>':'')+'</button>').join('')||empty(query?'Ничего не найдено':'Нет доступных собеседников')
 }
 function show(r,previous,sent){
  const stay=thread.scrollHeight-thread.scrollTop-thread.clientHeight<70
  const height=thread.scrollHeight
  const first=!messages.length
  const byId=new Map((previous?[...r.rows,...messages]:[...messages,...r.rows]).map(m=>[m.id,m]))
  messages=Array.from(byId.values()).sort((a,b)=>a.id-b.id)
  if(previous||first)older=r.older
  const key=JSON.stringify(messages)
  if(key===last)return
  last=key
  thread.innerHTML=(older?'<button class="link earlier">Показать предыдущие</button>':'')+(messages.map(m=>{
   const mine=m.sender===who
   const stamp=new Date(m.created).toLocaleString('ru-RU',{timeZone:'Europe/Moscow',day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})
   return '<div class="bubble '+(mine?'mine':'')+'">'+esc(m.body)+'<small>'+stamp+(mine?' · '+(m.opened?'Прочитано':'Отправлено'):'')+'</small></div>'
  }).join('')||'<small class="start-text">Начните переписку с первого сообщения</small>')
  if(older)thread.querySelector('.earlier').onclick=()=>sync('older')
  if(previous)thread.scrollTop+=thread.scrollHeight-height
  else if(stay||first||sent)thread.scrollTop=thread.scrollHeight
 }
 async function sync(mode='poll'){
  if(!active()||document.hidden||sending)return
  const sent=mode==='message',previous=mode==='older'
  const text=input?.value.trim()
  if(sent&&!text)return
  if(sent){sending=true;send.disabled=true}
  const n=++seq
  try{
   const r=await request({action:sent?'message':'inbox',actor:who,peer:thread?peer:0,body:sent?text:undefined,read:!!thread&&document.hasFocus(),before:previous?messages[0].id:undefined})
   if(sent&&chatOwner===who&&drafts.get(peer)?.trim()===text)drafts.delete(peer)
   if(!active()||n!==seq)return
   if(sent&&input.value.trim()===text)input.value=''
   if(status)status.textContent=''
   if(JSON.stringify(data.peers)!==JSON.stringify(r.peers)){data.peers=r.peers;directory();updateCount()}
   if(thread)show(r,previous,sent)
  }catch(e){if(active()&&status)status.textContent=sent?'Не удалось отправить. '+e.message:'Не удалось обновить чат. '+e.message}
  finally{if(sent){sending=false;send.disabled=false;input.focus()}}
 }
 if(root){
  directory();search.oninput=directory
  if(thread){
   input.value=drafts.get(peer)||''
   input.oninput=()=>drafts.set(peer,input.value)
   send.onclick=()=>sync('message')
   input.onkeydown=e=>{if(e.key==='Enter'&&!e.shiftKey&&!e.isComposing){e.preventDefault();sync('message')}}
   sync()
  }
 }
 if(!window.imsitPreview)chatTimer=setInterval(()=>sync(),root?4000:20000)
}

