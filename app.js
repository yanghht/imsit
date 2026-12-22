const $=s=>document.querySelector(s)
const app=$('#app'), dialog=$('#dialog')
const roles={student:'Ученик',teacher:'Преподаватель',dean:'Деканат',admin:'Админ'}
const roleIcons=['graduation-cap','presentation','landmark','shield-check']
const pages={
  groups:['Мои группы','users'],plan:['КТП','notebook-tabs'],hours:['Нагрузка','timer'],exam:['Аттестация','graduation-cap'],
  records:['Зачётки','book-marked'],home:['Главная','layout-dashboard'],schedule:['Расписание','calendar-days'],journal:['Журнал','book-open'],
  tasks:['Задания','clipboard-list'],tickets:['Заявления','files'],reports:['Отчёты','chart-column'],
  people:['Пользователи','users'],courses:['Группы и предметы','library-big'],audit:['История действий','history'],
  profile:['Профиль','circle-user-round'],notes:['Уведомления','bell']
}
const menus={student:['home','profile','schedule','journal','tasks','tickets','reports'],teacher:['home','schedule','journal','groups','tasks','plan','exam','hours','reports'],dean:[],admin:['home','people','courses','audit']}
let data,me,page='home',selectedDate='',cid='',filter='',busy=false,timer
const esc=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;')
const icon=n=>'<i data-lucide="'+n+'"></i>'
const academyMark='<span class="academy-mark" aria-hidden="true"></span>'
const logo='<div class="brand">'+academyMark+'ИМСИТ</div>'
const icons=()=>lucide.createIcons()
const byId=(list,id)=>list.find(x=>x.id===Number(id))
const course=id=>byId(data.courses,id)||byId(data.office?.archivedCourses||[],id)
const studentName=id=>esc(byId(data.users,id)?.name||'—')
const group=id=>esc(byId(data.groups,id)?.name||'—')
const initials=name=>esc(name.split(' ').map(x=>x[0]).join('').slice(0,2))
const displayDate=(s,opts={day:'numeric',month:'long'})=>new Date(s+'T12:00:00').toLocaleDateString('ru-RU',opts)
const offset=(s,n)=>{
  const d=new Date(s+'T12:00:00Z')
  d.setUTCDate(d.getUTCDate()+n)
  return d.toISOString().slice(0,10)
}
const span=(t,color='blue')=>'<span class="badge '+color+'">'+esc(t)+'</span>'
const empty=(text='Пока нет записей')=>'<div class="empty">'+icon('inbox')+esc(text)+'</div>'
const button=(text,action,i='',cls='primary')=>'<button type="button" class="'+cls+'" data-act="'+action+'">'+(i?icon(i):'')+esc(text)+'</button>'
const btnIcon=(i,action,label)=>'<button type="button" data-act="'+action+'" class="icon" aria-label="'+label+'" title="'+label+'">'+icon(i)+'</button>'
const input=(title,name,type='text',value='',extra='')=>'<label>'+title+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" required '+extra+'></label>'
const area=(title,name,max=3000,required=true)=>'<label>'+title+'<textarea name="'+name+'" maxlength="'+max+'" '+(required?'required':'')+'></textarea></label>'
const options=(pairs,v)=>pairs.map(([value,label])=>'<option value="'+esc(value)+'" '+(String(value)===String(v)?'selected':'')+'>'+esc(label)+'</option>').join('')
const select=(title,name,pairs,value='',extra='')=>'<label>'+title+'<select name="'+name+'" '+extra+'>'+options(pairs,value)+'</select></label>'
const hidden=(name,value)=>'<input type="hidden" name="'+name+'" value="'+esc(value)+'">'
const form=(action,fields,label)=>'<form data-action="'+action+'">'+fields+'<div class="error" role="alert"></div><button class="primary">'+esc(label)+'</button></form>'
const table=(heads,rows)=>rows.length?'<div class="scroll"><table><thead><tr>'+heads.map(h=>'<th>'+h+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>':empty()
const panel=(title,body,more='')=>'<section><div class="between"><h2>'+esc(title)+'</h2>'+more+'</div>'+body+'</section>'
const heading=(title,extra='')=>'<div class="between title"><h1>'+esc(title)+'</h1>'+extra+'</div>'
const coursePairs=()=>data.courses.map(c=>[c.id,c.name+' · '+byId(data.groups,c.gid)?.name])
const coursesSelect=()=>select('','cid',[['','Все дисциплины'],...coursePairs()],cid,'aria-label="Фильтр дисциплин" data-change="course"')
const matches=x=>!cid||x.cid===Number(cid)
function modal(title,html){
  dialog.classList.remove('book-dialog','pass-dialog')
  dialog.innerHTML='<div class="between"><h2>'+esc(title)+'</h2>'+btnIcon('x','close','Закрыть')+'</div>'+html
  if(!dialog.open)dialog.showModal()
  icons()
}
function toast(text){
  clearTimeout(timer)
  $('#toast').textContent=text
  timer=setTimeout(()=>$('#toast').textContent='',3500)
}
async function request(payload){
  if(window.imsitPreview)return window.imsitPreview(payload)
  const res=await fetch('/api',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(payload)})
  const result=await res.json()
  if(!res.ok){
    if(res.status===401&&me){dialog.close();await refresh()}
    throw Error(result.error)
  }
  return result
}

// The sign-in view owns the scene and all its event handlers.
function mountCampus(){
 const sky=app.querySelector('.login .illustration')
 if(!sky)return
 sky.className='campus-sky'
 sky.id='sky'
 const stars=Array.from({length:82},(_,i)=>'<i style="left:'+(i*37.34%99)+'%;top:'+(i*19.84%76)+'%;animation-delay:-'+i%7+'s"></i>').join('')
 const weather=Array.from({length:44},(_,i)=>'<i style="left:'+((i*37)%99)+'%;--size:'+(3+i%6)+'px;animation-delay:-'+(i*.89)+'s;animation-duration:'+(7+i%9)+'s"></i>').join('')
 sky.innerHTML=`
<div id="stars" aria-hidden="true">${stars}</div>
<div class="top">${logo}
<div class="sky-tools"><button id="time" title="Время суток"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16.5 12"/></svg><span></span></button><button id="season" title="Время года"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M11 20A7 7 0 0 1 9.8 6.1C15.5 5 17 4.48 19 2c1 2 2 4.18 2 8 0 5.5-4.78 10-10 10Z"/><path d="M2 21c0-3 1.85-5.36 5.08-6C9.5 14.52 12 13 13 12"/></svg><span></span></button><button id="pause" aria-label="Пауза"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="14" y="4" width="4" height="16" rx="1"/><rect x="6" y="4" width="4" height="16" rx="1"/></svg><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polygon points="6 3 20 12 6 21 6 3"/></svg></button></div></div>
<div class="headline"><h1>Цифровой кабинет</h1><p>Академический колледж ИМСИТ</p></div>
<div class="scene"><button id="sun" aria-label="Сменить день и ночь"></button><svg id="campus" aria-hidden="true" preserveAspectRatio="none" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 840 620" fill="none">
<defs>
 <linearGradient id="glass" x2=".8" y2="1"><stop stop-color="#133d97"/><stop offset="1" stop-color="#278ee0"/></linearGradient>
 <linearGradient id="wall" x2=".3" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#9cdaf6"/></linearGradient>
 <linearGradient id="leaf" x2=".4" y2="1"><stop stop-color="#42d4c6"/><stop offset="1" stop-color="#087fa3"/></linearGradient>
 <pattern id="win" width="48" height="58" patternUnits="userSpaceOnUse"><path fill="url(#glass)" d="M7 4h31v43H7z"/><path fill="#9adfff" d="M21 4h2v43h-2zM7 17h31v2H7z"/><path fill="#1a559e" d="M4 47h38v3H4z"/><path fill="#fff" opacity=".18" d="M7 4h31L7 36z"/></pattern>
 <g id="wing">
 <path fill="url(#wall)" d="M0 0h290v235H0z"/><path fill="url(#win)" d="M0 0h290v231H0z"/>
 <path stroke="#effcff" stroke-width="8" d="M-5-5h300M-5 112h300M-5 229h300"/>
 <path fill="#6ba6de" d="M0 0h290v6H0zM0 116h290v4H0z"/>
<rect class="lit" x="8" y="5" width="29" height="41" fill="url(#light)" style="transition-delay:0s"/><rect class="lit" x="152" y="5" width="29" height="41" fill="url(#light)" style="transition-delay:0.04s"/><rect class="lit" x="56" y="63" width="29" height="41" fill="url(#light)" style="transition-delay:0.08s"/><rect class="lit" x="248" y="63" width="29" height="41" fill="url(#light)" style="transition-delay:0.12s"/><rect class="lit" x="200" y="121" width="29" height="41" fill="url(#light)" style="transition-delay:0.16s"/><rect class="lit" x="8" y="121" width="29" height="41" fill="url(#light)" style="transition-delay:0.2s"/><rect class="lit" x="104" y="179" width="29" height="41" fill="url(#light)" style="transition-delay:0.24s"/><rect class="lit" x="200" y="179" width="29" height="41" fill="url(#light)" style="transition-delay:0.28s"/> </g>
 <g id="column">
 <path fill="url(#wall)" d="M-11 0h22l4 211h-30z"/><path fill="#75b7eb" d="M6 0h6l4 211H8z"/>
 <path fill="#fff" d="M-17 0h34v9h-34zM-15 9h30v6h-30zM-17 206h34v9h-34z"/>
 </g>
 <g id="tree"><path fill="url(#leaf)" d="M-8-26C-70-38-27-140-9-159Q0-171 11-156C38-112 65-19-8-26"/>
 <path stroke="#095391" stroke-width="4" d="M0 0v-122M0-48l24-35M0-76l-18-25"/></g>
 <g id="round"><path fill="#1288a6" d="M0-29c-45 0-68-47-39-69 1-40 61-40 68-7 41 16 28 76-29 76"/>
 <circle cx="-16" cy="-87" r="32" fill="#22bcbc"/><path stroke="#0a488e" stroke-width="5" d="M0 0v-97M0-45l23-30M0-65l-22-21"/></g>
 <g id="lamp"><path stroke="#12498d" stroke-width="5" d="M0 0v-95"/><path fill="#164986" d="M-8 0h16l-4-23h-8zM-9-91H9v8H-9z"/><circle class="lit" cy="-101" r="52" fill="url(#glow)"/><circle cy="-101" r="12" fill="#ffefb5"/></g>
<radialGradient id="glow"><stop stop-color="#fff5aa" stop-opacity=".85"/><stop offset="1" stop-color="#ffd36a" stop-opacity="0"/></radialGradient>
<linearGradient id="light" x2="0" y2="1"><stop stop-color="#ffe4a3"/><stop offset="1" stop-color="#ffad66"/></linearGradient>
<clipPath id="door"><rect x="389" y="428" width="65" height="64"/></clipPath>
</defs>
<circle cx="435" cy="320" r="260" fill="#a5e6ff" opacity=".19"/>
<circle cx="435" cy="320" r="291" stroke="#fff" stroke-dasharray="4 10" opacity=".3"/>

<g class="float">
<g class="clouds" fill="white" opacity=".66">
<path d="M48 154q9-22 40-20c24-53 77-37 84-10q44-4 49 30z"/>
<path d="M563 188q9-22 39-16c11-32 58-43 76-7 25-2 47 7 52 23z"/>
<path opacity=".6" d="M197 74q8-11 26-9 27-43 57 0 19-4 26 9z"/></g>
<g class="birds" stroke="#fff" stroke-width="3.6" stroke-linecap="round"><g transform="translate(280 144) scale(1)"><path d="M-16 -5Q-6 -7 0 2Q5 -8 16 -10"/></g><g transform="translate(321 116) scale(1.15)"><path d="M-16 -5Q-6 -7 0 2Q5 -8 16 -10"/></g><g transform="translate(225 186) scale(0.81)"><path d="M-16 -5Q-6 -7 0 2Q5 -8 16 -10"/></g></g></g><g class="fringe"><path fill="#2479ca" d="M-700 400Q-420 220 -240 362T0 370L100 480V620H-700ZM770 380Q880 259 992 353T1540 291V620H770Z"/><path fill="#104393" d="M-700 445Q-370 331 -260 458T20 490V620H-700ZM820 470Q1010 360 1270 474T1540 380V620H820Z"/></g><g class="building"><path fill="#84c9f8" opacity=".65" d="M0 360v-96h36v46h22v-75h52v40h51v80h504v-60h48v-53h58v72h18v-37h51v230H0"/>
<path fill="#2479ca" d="M0 412q32-75 79-43 23-58 79-17l566 8q28-37 63-4 22-65 53-32v214H0"/>
<path fill="#1866b4" d="M0 500h840v120H0z"/>
<path fill="#79c1ee" d="M0 507h840v28H0zM335 518h191l192 102H132z"/>
<use href="#wing" transform="translate(40 283) skewY(-6)"/>
<use href="#wing" transform="translate(511 253) skewY(6)"/>
<path fill="#4689d2" d="M41 282l44-26 236-28-3 25zM801 282l-45-26-235-28-2 25z"/>
<path fill="#113b81" d="M265 224h312v271H265z"/>
<path fill="url(#win)" d="M272 247h293v170H272z"/>
<path fill="#448ec9" d="M339 419h163v76H339z"/>
<path fill="url(#glass)" stroke="#eeeaff" stroke-width="3" d="M350 427h141v65H350zM420 427v65M387 427v65M455 427v65"/>
<g clip-path="url(#door)"><rect x="389" y="428" width="65" height="64" fill="#fff5c9"/><rect class="doorL" x="388" y="426" width="33" height="68" fill="url(#glass)" stroke="white"/><rect class="doorR" x="421" y="426" width="33" height="68" fill="url(#glass)" stroke="white"/></g><path fill="#fff" d="M419 158h3V59h-3z"/><g class="flag"><path fill="#fff" d="M422 59c23-12 44 12 77-1v40c-26 15-53-11-77 0z"/>
<path fill="#299be1" d="M422 72c23-12 44 12 77-1v14c-26 15-53-11-77 0z"/>
<path fill="#0b589c" d="M422 86c23-12 44 12 77-1v14c-26 15-53-11-77 0z"/>
</g><path fill="url(#wall)" d="M247 233l174-95 174 95v20H247z"/>
<path fill="#1764b3" d="M277 228l144-77 144 77z"/>
<path stroke="#d4f4ff" stroke-width="4" d="M295 225l126-66 126 66z"/>
<path fill="#ffda87" d="M390 195l31-13 31 13-31 13zM401 204l20 9 20-9v9q-19 11-40 0z"/>
<path fill="#fff" d="M256 240h330v38H256z"/>
<text x="424" y="269" font-family="Arial" font-weight="bold" font-size="29" letter-spacing="9" fill="#1554a3" text-anchor="middle">ИМСИТ</text>
<path stroke="#70b5e3" stroke-width="6" d="M251 239h340M251 279h340"/>
<use href="#column" x="281" y="281"/>
<use href="#column" x="334" y="281"/>
<use href="#column" x="388" y="281"/>
<use href="#column" x="454" y="281"/>
<use href="#column" x="508" y="281"/>
<use href="#column" x="561" y="281"/>
<path fill="#d5f1ff" d="M250 494h341v8H250zM238 506h365v8H238zM226 518h389v8H226z"/>
</g><g class="grove"><g class="tree"><use href="#tree" transform="translate(118 523) scale(1.3)"/></g><g class="tree"><use href="#tree" x="195" y="520"/></g><g class="tree"><use href="#round" transform="translate(41 540) scale(1.7)"/></g>
<g class="tree"><use href="#tree" transform="translate(744 525) scale(1.4)"/></g><g class="tree"><use href="#round" transform="translate(660 519) scale(1.15)"/></g><g class="tree"><use href="#round" transform="translate(808 541) scale(1.53)"/></g>
</g><use href="#lamp" x="239" y="554"/><use href="#lamp" x="607" y="554"/>
<g class="hedges"><path fill="#104393" d="M0 620V497q40-36 79 9 39-24 63 18 30-7 43 15 74 5 120 81zM840 620V483q-48-34-79 22-31-22-53 18-61-14-73 33-72 0-108 64z"/>
<path fill="#0d337c" d="M0 620v-60q42-31 78 7 63-18 126 53zM840 620v-64q-38-30-85 9-74-17-114 55z"/>
</g><g class="fringe"><path fill="#0d337c" d="M-700 510Q-502 344 -276 468T82 581L100 620H-700ZM753 620Q875 494 962 500T1540 372V620Z"/><use href="#tree" transform="translate(-104 540) scale(1.3)"/><use href="#round" transform="translate(957 534) scale(1.6)"/></g></svg>
</div>
<div class="weather" aria-hidden="true">${weather}</div>`
 const $=selector=>sky.querySelector(selector),pause=$('#pause')
 const date=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/Moscow',month:'numeric',hour:'numeric',hourCycle:'h23'}).formatToParts(new Date())
const part=k=>+date.find(x=>x.type===k).value
let hour=part('hour'),t=hour<6||hour>=20?3:hour<9?0:hour<17?1:2,s=Math.floor(part('month')%12/3)
function paint(){
 sky.dataset.t=t;sky.dataset.s=s
 for(const [id,title,value] of [['time','Сменить время суток',['Рассвет','День','Закат','Ночь'][t]],['season','Сменить сезон',['Зима','Весна','Лето','Осень'][s]]]){
 const b=$('#'+id);b.lastElementChild.textContent=value;b.title=title;b.setAttribute('aria-label',title+'. Сейчас '+value)
 }}
paint()
$('#time').onclick=()=>{t=(t+1)%4;paint()}
$('#season').onclick=()=>{s=(s+1)%4;paint()}
$('#sun').onclick=()=>{t=t===3?1:3;paint()}
const body=sky.parentElement
function stop(flag){
 body.classList.toggle('still',flag)
 pause.title=flag?'Продолжить':'Пауза';pause.setAttribute('aria-label',pause.title)
 if(flag)reset()
}
pause.onclick=()=>{body.classList.add('allow');stop(!body.classList.contains('still'))}
function reset(){sky.style.setProperty('--dx','0px');sky.style.setProperty('--dy','0px')}
stop(matchMedia('(prefers-reduced-motion: reduce)').matches)
sky.onpointermove=e=>{if(e.pointerType!='mouse'||body.classList.contains('still'))return
 sky.style.setProperty('--dx',((e.clientX/sky.clientWidth-.5)*18)+'px')
 sky.style.setProperty('--dy',((e.clientY/sky.clientHeight-.5)*9)+'px')}
sky.onpointerleave=reset

}
async function enterCampus(role){
 const login=app.querySelector('.login')
 if(!login||login.classList.contains('still')||!login.querySelector('#sky')||document.hidden)return
 login.querySelectorAll('.demo button').forEach(button=>button.classList.toggle('chosen',button.dataset.act==='demo:'+role))
 login.inert=true
 login.classList.add('enter')
 window.scrollTo({top:0,behavior:'instant'})
 await new Promise(done=>setTimeout(done,1120))
}

function login(){
  if(window.imsitPreview)return previewLogin()
  app.innerHTML=`<div class="login">
    <div class="illustration">${logo}<div class="claim"><h1>Цифровой кабинет</h1><p>Академический колледж ИМСИТ</p></div><img src="campus.svg" alt="Иллюстрация академии"></div>
    <div class="auth"><div class="box"><h1>Вход в систему</h1><p>Введите данные учётной записи</p>
    <form data-action="login"><label>Логин<div class="field">${icon('user')}<input name="login" placeholder="Ваш логин" autocomplete="username" required></div></label>
    <label>Пароль<div class="field">${icon('lock-keyhole')}<input type="password" name="pass" autocomplete="current-password" placeholder="Ваш пароль" required>${btnIcon('eye','eye','Показать пароль')}</div></label>
    <div class="error" role="alert"></div><button class="primary">Войти ${icon('arrow-right')}</button></form>
    ${data.demo?'<div class="divider">Демо-доступ</div><div class="demo">'+Object.entries(roles).map(([k,v],i)=>'<button data-act="demo:'+k+'"><span class="tile t'+i+'">'+icon(roleIcons[i])+'</span>'+v+'</button>').join('')+'</div>':''}
    </div><small>Цифровой кабинет ИМСИТ · Версия 1.5</small></div></div>`
}
// Theme preferences are scoped to the signed-in user.
const themeLabels={light:'Светлая',dark:'Тёмная',mint:'Мята',lilac:'Лаванда',peach:'Персик',aurora:'Северное сияние'}
function currentTheme(){
 return Object.hasOwn(themeLabels,data?.theme)?data.theme:'light'
}
function paintTheme(name){
 const root=document.documentElement
 if(!name){delete root.dataset.theme;return}
 root.dataset.theme=name
}
function render(){
 paintTheme(data?.me?currentTheme():null)
 renderCampus()
 const tools=app.querySelector('main>header .tools')
 if(tools&&me){
  tools.insertAdjacentHTML('afterbegin',btnIcon('palette','chooseTheme','Выбрать тему'))
  icons()
 }
}
function chooseTheme(){
 const selected=currentTheme()
 const choices=Object.entries(themeLabels).map(([id,title])=>
  '<label class="theme-choice" data-swatch="'+id+'">'+
  '<input type="radio" name="theme" value="'+id+'" '+(id===selected?'checked':'')+'>'+
  '<span class="theme-preview" aria-hidden="true"><i></i><b></b><em></em></span>'+
  '<span>'+title+'</span></label>').join('')
 modal('Тема интерфейса','<form data-action="setTheme"><div class="theme-grid">'+choices+'</div><small>Выберите тему для предпросмотра. Она сохранится для вашей учётной записи'+(window.imsitPreview?' в этом браузере':'')+'.</small><div class="error" role="alert"></div><div class="theme-buttons">'+button('Отмена','close','','soft')+'<button type="submit" class="primary">Применить</button></div></form>')
 const picker=dialog.querySelector('form')
 picker.onchange=()=>paintTheme(picker.elements.theme.value)
 picker.querySelector('input:checked').focus({preventScroll:true})
 dialog.addEventListener('close',()=>paintTheme(data?.me?currentTheme():null),{once:true})
}
async function saveTheme(p,f){
 if(busy)return
 busy=true
 try{
  const updated=await request({action:'setTheme',actor:me.id,theme:p.theme})
  data.theme=updated.theme
  paintTheme(currentTheme())
  dialog.close()
  toast('Тема «'+themeLabels[data.theme]+'» сохранена')
 }catch(e){f.querySelector('.error').textContent=e.message}
 finally{busy=false}
}


function renderCampus(){
  clearInterval(deskClock)
  progressObserver.disconnect()
  document.body.classList.remove('opened')
  me=data.me
  if(!me){adminReset();oReset();resetProgress();resetJournal();resetRecordFilters();resetSchedule();login();mountCampus();icons();return}
  if(!selectedDate)selectedDate=data.today
  if(me.role==='dean')return officeRender()
  if(me.role==='admin')return adminRender()
  const faculty=me.role==='teacher'
  const nav=faculty?facultyNav():menus[me.role].map(k=>button(k==='reports'&&me.role==='student'?'Успеваемость':pages[k][0],'page:'+k,pages[k][1],page===k?'active':'')).join('')
  app.innerHTML=`<div class="shell ${faculty?'faculty f-'+facultyProfile().accent:''}"><aside>${logo}<small>Академический колледж</small><nav>${nav}</nav>
  <div class="bottom">${me.role==='student'?'':button('Профиль','page:profile','circle-user-round',page==='profile'?'active':'')}${button('Выйти','logout','log-out','')}</div></aside>
  <div class="shade" data-act="menu"></div><main><header>${btnIcon('menu','menu','Меню')}<strong>${faculty?facultyTitle(page):page==='reports'&&me.role==='student'?'Успеваемость':pages[page][0]}</strong>${data.demo?span('Демо','gray'):''}
  <div class="tools">${btnIcon('refresh-cw','refresh','Обновить')}<div class="bell">${btnIcon('bell','page:notes','Уведомления')}${(data.notes.some(n=>n.id>me.seen)||data.office.posts.some(x=>!x.read))?'<b></b>':''}</div>
  <button class="user" data-act="page:profile"><span class="avatar">${initials(me.name)}</span><div>${esc(me.name)}<small>${roles[me.role]}${me.gid?' · '+group(me.gid):''}</small></div></button></div></header>
  <div class="content">${faculty&&facultyViews[page]?facultyViews[page]():views[page]()}</div></main></div>`
  icons()
  if(page==='home'&&data.office.posts.length){$('.content').insertAdjacentHTML('beforeend',campusFeed(true));icons()}
  if(faculty)bindFaculty()
  if(page==='schedule')positionTimetable()
  if(page==='journal')activateJournal()
  if(page==='reports'&&me.role==='student')activateProgress()
}
function stats(items){
  return '<div class="stats">'+items.map(([name,value,i,target],n)=>'<button data-act="page:'+target+'"><span class="tile t'+n+'">'+icon(i)+'</span><div><small>'+name+'</small><strong>'+value+'</strong></div></button>').join('')+'</div>'
}
function performance(rows){
  const grades=rows.map(x=>x.grade).filter(Boolean)
  const average=grades.length?(grades.reduce((a,b)=>a+b,0)/grades.length).toFixed(2).replace('.',','):'—'
  const attendance=rows.length?Math.round(rows.filter(x=>x.attendance==='П').length/rows.length*100)+'%':'—'
  return [average,attendance,rows.filter(x=>x.attendance!=='П').length]
}
function dashboard(){
  const greet=me.role==='student'?'Привет, '+me.name.split(' ')[0]+'!':'Здравствуйте, '+me.name.split(' ')[0]+'!'
  let html='<div class="hero"><div><div class="eyebrow">'+icon('calendar-days')+displayDate(data.today,{weekday:'long',day:'numeric',month:'long'})+'</div><h1>'+esc(greet)+'</h1><p>'+roles[me.role]+' · '+(me.gid?'Группа '+group(me.gid):'Академический колледж')+'</p></div><img src="campus.svg" alt=""></div>'
  if(me.role==='admin')return html+stats([['Пользователи',data.users.length,'users','people'],['Группы',data.groups.length,'graduation-cap','courses'],['Дисциплины',data.courses.length,'library','courses'],['События',data.audit.length,'history','audit']])+panel('Последние действия',auditList(data.audit.slice(0,6)),more('audit'))
  if(me.role==='student')html+='<div class="student-links">'+button('Студенческий','pass','contact-round','soft')+button('Зачётка','book','book-marked','soft')+button('Мой профиль','page:profile','circle-user-round','soft')+'</div>'
  if(['dean','teacher'].includes(me.role))html+='<div class="student-links">'+button('Проверить студенческий','verify','scan-line','soft')+'</div>'
  const today=data.lessons.filter(x=>x.date===data.today)
  const [avg,att]=performance(data.marks)
  const tasks=data.tasks.filter(t=>me.role!=='student'||!data.answers.some(a=>a.tid===t.id))
  const pending=data.tickets.filter(t=>['Подано','В работе','Назначено'].includes(t.status))
  const items=[['Пары сегодня',today.length,'calendar-days','schedule']]
  if(me.role==='student')items.push(['Средний балл',avg,'star','journal'],['Посещаемость',att,'chart-no-axes-combined','reports'],['Задания',tasks.length,'clipboard-list','tasks'])
  else items.push(['Дисциплины',data.courses.length,'book-open','journal'],['Посещаемость',att,'chart-no-axes-combined','reports'],['Заявления',pending.length,'files','tickets'])
  return html+stats(items)+'<div class="columns">'+panel('Сегодня',lessonList(today),more('schedule'))+'<div>'+panel(me.role==='dean'?'Заявления':'Задания',me.role==='dean'?ticketList(pending.slice(0,4)):taskList(tasks.slice(0,4)),more(me.role==='dean'?'tickets':'tasks'))+panel('Уведомления',notesList(data.notes.slice(0,2)),more('notes'))+'</div></div>'
}
const more=k=>button('Все','page:'+k,'arrow-right','link')
function lessonList(list){
  return list.map(l=>{
    const c=course(l.cid)
    return '<button class="row lesson" data-act="lesson:'+l.id+'"><div class="time">'+l.time+'<small>'+endTime(l.time)+'</small></div><div class="grow">'+esc(c.name)+'<small>'+esc(l.kind)+' · '+(me.role==='student'?studentName(c.teacher):group(c.gid))+'</small></div>'+span('ауд. '+l.room,'gray')+icon('chevron-right')+'</button>'
  }).join('')||empty('На этот день занятий нет')
}
function markLabel(m){
  if(!m)return '—'
  return span(({П:'Был',Н:'Пропуск',У:'По уваж.'})[m.attendance],m.attendance==='П'?'green':'orange')
}
const markOf=(l,id)=>data.marks.find(m=>m.lid===l.id&&m.student===id)
const canMakeUp=l=>markOf(l,me.id)&&markOf(l,me.id).attendance!=='П'&&!data.tickets.some(t=>t.lid===l.id&&!['Отклонено','Отозвано'].includes(t.status))
function openLesson(l){
  if(me.role==='teacher'&&l.date<=data.today)return teacherLesson(l)
  const c=course(l.cid)
  let html='<p>'+displayDate(l.date)+' · '+l.time+'–'+endTime(l.time)+' · ауд. '+esc(l.room)+' · '+group(c.gid)+'</p><div class="info">'+esc(l.kind)+' · '+esc(l.topic)+'<small>'+studentName(c.teacher)+'</small></div>'
  if(me.role==='student'){
    const m=markOf(l,me.id)
    html+=m?'<p>'+markLabel(m)+(extraFor(l.id,me.id)?.credit?'':' · Оценка: '+(m.grade||'—'))+'</p>':'<p>Результаты ещё не внесены</p>'
    const ex=extraFor(l.id,me.id)
    if(ex?.late)html+=span('Опоздание','orange')
    if(ex?.credit)html+='<p>'+(ex.credit==='ЗЧ'?'Зачёт':'Незачёт')+'</p>'
    if(ex?.comment)html+='<div class="info"><b>Комментарий преподавателя</b><p>'+esc(ex.comment)+'</p></div>'
    if(l.homework)html+='<div class="info"><b>Домашнее задание</b><p>'+esc(l.homework)+'</p></div>'
    if(canMakeUp(l))html+=button('Запросить отработку','makeup:'+l.id,'send')
    else if(m&&m.attendance!=='П'){
      const ticket=makeupTicket(l.id)
      if(ticket)html+=button('Отработка · '+ticket.status,'ticket:'+ticket.id,'files')
    }
    if(page!=='journal')html+=button('Статистика по предмету','subject:'+l.cid,'chart-column','soft')
  }else{
    const list=data.users.filter(x=>x.gid===c.gid&&(x.active||markOf(l,x.id)))
    html+=table(['Ученик','Посещение','Балл'],list.map(x=>{
      const m=markOf(l,x.id)
      return [esc(x.name),markLabel(m),m?.grade||'—']
    }))
  }
  modal(c.name,html)
}
function taskList(tasks){
  return tasks.map(t=>{
    const a=data.answers.find(a=>a.tid===t.id&&a.student===me.id)
    const status=a?(a.grade?'Оценка '+a.grade:'Сдано'):(t.due<data.today?'Срок истёк':'до '+displayDate(t.due))
    return '<button class="row" data-act="task:'+t.id+'"><span class="tile t0">'+icon('notebook-text')+'</span><div class="grow">'+esc(t.title)+'<small>'+esc(course(t.cid).name)+' · '+group(course(t.cid).gid)+'</small></div>'+span(status,a?'green':'gray')+'</button>'
  }).join('')||empty('Заданий нет')
}
function openTask(t){
  let html='<p>'+esc(course(t.cid).name)+' · до '+displayDate(t.due)+'</p><div class="info">'+esc(t.body)+'</div>'
  const answers=data.answers.filter(a=>a.tid===t.id)
  if(me.role==='student'&&!answers.length)html+=t.due<data.today?'<p>Срок сдачи истёк</p>':form('answer',hidden('tid',t.id)+area('Ответ','body',8000),'Сдать задание')
  else {
    html+='<h3>Ответы</h3>'
    html+=answers.map(a=>'<article><b>'+studentName(a.student)+'</b><p>'+esc(a.body)+'</p>'+(a.grade?span('Оценка '+a.grade,'green')+' '+esc(a.feedback):me.role==='teacher'?form('review',hidden('tid',t.id)+hidden('student',a.student)+select('Балл','grade',[2,3,4,5].map(v=>[v,v]))+area('Комментарий','feedback',1000,false)+fReview(t,a.student),'Проверить'):span('На проверке'))+'</article>').join('')||empty('Ответов пока нет')
  }
  modal(t.title,html)
}
function tasks(){
  return studentMaterials()+heading('Задания',me.role==='teacher'?button('Новое задание','newTask','plus'):'')+panel('По сроку сдачи',taskList(data.tasks.filter(matches)),coursesSelect())
}
function ticketList(list){
  return list.map(x=>'<button class="row" data-act="ticket:'+x.id+'"><div class="grow">№ '+x.id+' · '+esc(x.type)+'<small>'+displayDate(x.created)+' · '+studentName(x.student)+'</small></div>'+span(x.status,x.status==='Исполнено'?'green':'blue')+icon('chevron-right')+'</button>').join('')||empty('Заявлений нет')
}
function openTicket(x){
  const l=byId(data.lessons,x.lid)
  let html=span(x.status)+'<p>'+studentName(x.student)+' · '+displayDate(x.created)+'</p>'
  if(l)html+='<b>'+esc(course(l.cid).name)+' · '+displayDate(l.date)+' · '+l.time+'</b>'
  html+='<div class="info">'+esc(x.body)+'</div>'
  if(x.response)html+='<h3>Ответ</h3><p>'+esc(x.response)+'</p>'
  const base=hidden('id',x.id)
  if(me.role==='student'&&x.status==='Подано')html+=form('status',base+hidden('status','Отозвано'),'Отозвать заявление')
  if(me.role==='dean'&&x.status==='Назначено')html+=form('status',base+hidden('status','Исполнено'),'Подтвердить отработку')
  if(me.role==='dean'&&['Подано','В работе'].includes(x.status)){
    const states=[...(x.status==='Подано'?['В работе']:[]),x.lid?'Назначено':'Исполнено','Отклонено']
    html+=form('status',base+select('Решение','status',states.map(v=>[v,v]))+area(x.lid?'Комментарий, дата и место отработки':'Ответ ученику','response',1500),'Передать решение')
  }
  modal('№ '+x.id+' · '+x.type,html)
}
function tickets(){
  return heading('Заявления',me.role==='student'?button('Новое заявление','newTicket','plus'):'')+panel('История',ticketList(data.tickets))
}

function reportRows(){
  const rows=[]
  for(const c of data.courses.filter(c=>!cid||c.id===Number(cid))){
    const lessons=new Set(data.lessons.filter(l=>l.cid===c.id&&l.closed).map(l=>l.id))
    for(const user of data.users.filter(x=>x.gid===c.gid)){
      const marks=data.marks.filter(m=>m.student===user.id&&lessons.has(m.lid))
      rows.push([user.name,byId(data.groups,c.gid).name,c.name,marks.length,...performance(marks)])
    }
  }
  return [['Ученик','Группа','Дисциплина','Записей','Ср. балл','Посещение','Пропуски'],...rows]
}
function reports(){
  if(me.role==='student')return progressPage()
  const [heads,...rows]=reportRows()
  return heading('Успеваемость',button('Скачать CSV','csv','download'))+panel('За всё время',table(heads,rows.map(r=>r.map(esc)))+'<p>Среднее по оценкам за пары. Посещаемость учитывает фактическое присутствие на занятиях, в том числе после отработки.</p>',coursesSelect())
}
function csv(){
  if(me.role==='student')return exportProgress()
  downloadRows(reportRows(),'ИМСИТ-успеваемость-'+data.today)
}
function downloadRows(rows,name){
  const text=rows.map(r=>r.map(cell=>{
    let s=String(cell).replaceAll('"','""')
    if(/^[=+@-]/.test(s))s="'"+s
    return '"'+s+'"'
  }).join(';')).join('\r\n')
  downloadFile('\ufeff'+text,'text/csv;charset=utf-8',name+'.csv')
}
function downloadFile(text,type,name){
  const a=document.createElement('a')
  a.href=URL.createObjectURL(new Blob([text],{type}))
  a.download=name
  a.click()
  setTimeout(()=>URL.revokeObjectURL(a.href),1000)
}
function people(){
  const rows=data.users.filter(x=>!filter||x.role===filter).map(x=>[esc(x.name)+'<small>'+esc(x.login)+'</small>',roles[x.role],group(x.gid),x.active?span('Активен','green'):span('Отключён','orange'),x.id===me.id||data.demo&&x.id<=4?'':button(x.active?'Отключить':'Включить','toggle:'+x.id,'','soft')])
  return heading('Пользователи',button('Создать','newUser','user-plus'))+panel('Учётные записи',table(['Имя','Роль','Группа','Доступ',''],rows),select('','filter',[['','Все роли'],...Object.entries(roles)],filter,'data-change="filter" aria-label="Роль"'))
}
function courses(){
  return heading('Учебная структура')+panel('Группы',data.groups.map(g=>span(g.name+' · '+data.users.filter(x=>x.gid===g.id).length+' чел.')).join(' ')||empty(),button('Группа','newGroup','plus'))+panel('Дисциплины',table(['Предмет','Группа','Преподаватель'],data.courses.map(c=>[esc(c.name),group(c.gid),studentName(c.teacher)])),button('Дисциплина','newCourse','plus'))
}
function auditList(items){
  return table(['Дата','Пользователь','Событие'],items.map(x=>[new Date(x.created).toLocaleString('ru-RU'),studentName(x.actor),esc(x.event)+'<small>'+esc(x.detail)+'</small>']))
}
function notesList(list){
  return list.map(x=>'<article>'+esc(x.body)+'<small>'+displayDate(x.created)+'</small></article>').join('')||empty('Уведомлений нет')
}
function accountSettings(){
  return heading('Профиль')+panel(me.name,'<p>'+roles[me.role]+' · '+esc(me.login)+(me.gid?' · '+group(me.gid):'')+'</p>'+button('Выйти из системы','logout','log-out','soft'))+(data.demo&&me.id<=4?'':panel('Сменить пароль',form('password',input('Текущий пароль','current','password')+input('Новый пароль','pass','password','','minlength="10"'),'Сохранить пароль')))
}
const views={records:()=>deanInbox()+deanRecords(),home:dashboard,schedule,journal,tasks,tickets,reports,people,courses,profile,
  audit:()=>heading('История действий')+panel('Последние 150 записей',auditList(data.audit)),
  notes:()=>heading('Уведомления')+campusFeed()+panel('События',notesList(data.notes))}
const groupPairs=()=>data.groups.map(g=>[g.id,g.name])
function newRecord(action,id){
  const courses=select('Дисциплина и группа','cid',coursePairs(),cid,'required')
  if(['newLesson','newTask'].includes(action)&&!data.courses.length)return modal('Нет дисциплин','<p>Администратор должен назначить дисциплину группе и преподавателю.</p>')
  switch(action){
    case 'newGroup':return modal('Новая группа',form('group',input('Название','name'),'Добавить группу'))
    case 'newCourse':return modal('Новая дисциплина',form('course',input('Название','name')+select('Группа','gid',groupPairs(),'','required')+select('Преподаватель','teacher',data.users.filter(x=>x.role==='teacher'&&x.active).map(x=>[x.id,x.name]),'','required'),'Назначить'))
    case 'newUser':return modal('Новый пользователь',form('user',input('Имя и фамилия','name')+input('Логин','login','text','','pattern="[a-zA-Z0-9._\\-]{3,40}"')+input('Пароль от 10 символов','pass','password','','minlength="10"')+select('Роль','role',Object.entries(roles),'','data-change="role"')+select('Группа','gid',groupPairs(),'','required'),'Создать'))
    case 'newTask':return modal('Новое задание',form('task',courses+input('Название','title')+area('Условие и материалы','body',4000)+input('Срок сдачи','due','date',data.today,'min="'+data.today+'"'),'Опубликовать'))
    case 'newLesson':return modal('Добавить пару',form('lesson',scheduleCourseField()+input('Тема','topic')+select('Вид занятия','kind',['Лекция','Практика','Лабораторная','Семинар','Экзамен'].map(x=>[x,x]))+input('Дата','date','date',selectedDate)+input('Начало · длительность 90 минут','time','time',id||'08:30')+input('Аудитория','room'),'Добавить в расписание'))
    case 'newTicket':return modal('Новое заявление',form('ticket',select('Услуга','type',['Справка об обучении','Обращение','Пересдача','Индивидуальный график'].map(x=>[x,x]))+area('Текст заявления','body')+'<small>Отработку можно запросить из карточки пропущенного занятия в журнале.</small>','Подать в деканат'))
    case 'makeup':return modal('Запросить отработку',form('ticket',hidden('type','Отработка')+hidden('lid',id)+area('Предпочтительное время и комментарий','body'),'Подать в деканат'))
    case 'toggle':return modal('Доступ · '+byId(data.users,id).name,form('toggle',hidden('id',id)+'<p>Текущие сеансы пользователя будут завершены.</p>',byId(data.users,id).active?'Отключить доступ':'Включить доступ'))
  }
}
async function refresh(){
  data=await request({action:'state'})
  if(me?.id!==data.me?.id){resetJournal();resetFaculty();page=data.faculty?.start||'home';cid=filter=selectedDate=''}
  render()
}
async function submit(p){
  if(busy)return
  busy=true
  try{
    data=await request({...p,actor:me?.id})
    if(p.action==='login'&&data.me)await enterCampus(data.me.role)
    dialog.close()
    if(['login','logout'].includes(p.action)){
      resetFaculty();resetJournal();resetSchedule()
      page=data.faculty?.start||'home'
      selectedDate=cid=filter=''
    }
    if(p.action==='lesson'){selectedDate=p.date;cid='';clearScheduleFilters()}
    if(['task','facultyMaterial'].includes(p.action)){cid=String(p.cid);page='tasks';fv.tab='course'}
    if(p.action==='user')filter=''
    if(p.action==='ticket')page='tickets'
    render()
    if(!['login','logout','seen'].includes(p.action))toast('Сохранено')
  }finally{busy=false}
}
document.addEventListener('submit',async e=>{
  e.preventDefault()
  const f=e.target
  const p={action:f.dataset.action,...Object.fromEntries(new FormData(f))}
  if(p.action==='setTheme')return saveTheme(p,f)
  if(p.action==='verifyCode'){
    try{
      const info=await request({...p,code:p.code.replaceAll(' ',''),actor:me.id})
      modal('Проверка билета','<div class="info">'+span('Код подтверждён','green')+'<h3>'+esc(info.name)+'</h3>Группа '+esc(info.team)+' · '+cardNumber(info.id)+'</div><p>Код использован. '+(data.demo?'Демонстрационная запись.':'Подтверждена активная учётная запись в кабинете.')+'</p>')
    }catch(err){f.querySelector('.error').textContent=err.message}
    return
  }
  try{await submit(p)}catch(err){f.querySelector('.error').textContent=err.message}
})
document.addEventListener('change',e=>{
  const x=e.target
  if(progressChange(x)||journalChange(x)||scheduleChange(x)||studentChange(x))return
  switch(x.dataset.change){
    case 'role':{
      const group=x.form.elements.gid
      group.disabled=group.parentElement.hidden=x.value!=='student'
      return
    }
    case 'course':cid=x.value;break
    case 'date':if(!x.value)return;selectedDate=x.value;break
    case 'filter':filter=x.value;break
    default:return
  }
  render()
})
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-act]')
  if(!b||busy)return
  const [action,id]=b.dataset.act.split(':')
  if(me?.role==='dean'&&!['logout','chooseTheme','close'].includes(action))return
  try{
    switch(action){
      case 'chooseTheme':return chooseTheme()
      case 'eye':{
        const x=b.closest('form').elements.pass
        x.type=x.type==='text'?'password':'text'
        b.innerHTML=icon(x.type==='text'?'eye-off':'eye')
        b.title=x.type==='text'?'Скрыть пароль':'Показать пароль'
        icons();return
      }
      case 'adm':return adminAction(id)
      case 'office':return await officeAction(id,b)
      case 'faculty':return facultyAction(id)
      case 'demo':return await submit({action:'login',login:id,pass:'Campus2026'})
      case 'logout':return await submit({action:'logout'})
      case 'menu':document.body.classList.toggle('opened');return
      case 'close':dialog.close();return
      case 'refresh':await refresh();toast('Данные обновлены');return
      case 'page':
        dialog.close()
        resetFaculty()
        if(me.role==='admin')adminReset()

        if(id==='journal')resetJournal()
        if(id==='reports')resetProgress()
        if(id==='schedule'){
          resetSchedule(b.closest('.stats')?'day':'week')
          selectedDate=data.today
        }
        page=id
        cid=filter=''
        window.scrollTo(0,0)
        if(id==='notes')return await submit({action:'seen'})
        return await refresh()
      case 'day':selectedDate=id;calendarView.mode='day';break
      case 'today':selectedDate=data.today;break
      case 'week':selectedDate=offset(selectedDate,Number(id));break
      case 'lesson':return openLesson(byId(data.lessons,id))
      case 'ticket':return openTicket(byId(data.tickets,id))
      case 'task':return openTask(byId(data.tasks,id))
      case 'csv':return csv()
      default:if(!progressAction(action,id)&&!journalAction(action,id)&&!scheduleAction(action,id)&&!await studentAction(action,id))return newRecord(action,id)
    }
    render()
  }catch(err){if(dialog.open)modal('Не удалось выполнить действие','<p>'+esc(err.message)+'</p>');else toast(err.message)}
})
refresh().catch(e=>toast(e.message))
