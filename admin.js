const adminLinks={home:['Обзор','layout-dashboard'],people:['Пользователи','users'],courses:['Группы и предметы','library-big'],access:['История входов','fingerprint'],sessions:['Сеансы','monitor'],audit:['История действий','history'],rights:['Права ролей','key-round'],profile:['Профиль','circle-user-round'],notes:['Уведомления','bell']}
let af={}
function adminReset(){af={}}
const adUser=id=>byId(data.users,id)
const adTime=t=>t?new Date(t).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'}):'—'
const adDate=t=>t?new Date(new Date(t).getTime()+10800000).toISOString().slice(0,10):''
const adHost=ip=>ip==='127.0.0.1'||ip==='::1'?'Этот компьютер':ip?'Сетевое подключение':'Источник неизвестен'
const adAddress=r=>'<strong>'+esc(r.ip||'—')+'</strong><small>'+adHost(r.ip)+'</small>'
const adPerson=(id,login)=>adUser(id)?button(adUser(id).name,'adm:person_'+id,'','link')+'<small>'+esc(adUser(id).login)+' · '+roles[adUser(id).role]+'</small>':esc(login||'Система')
const adResult=t=>span(t,t==='Вход'?'green':t==='Выход'?'gray':'orange')
const adFailures=r=>['Отказ','Лимит попыток'].includes(r.result)
function adminRender(){
 const link=k=>button(adminLinks[k][0],'page:'+k,adminLinks[k][1],page===k?'active':'')
 const views={home:adHome,courses,rights:adRights,profile:accountSettings,notes:()=>panel('Уведомления',notesList(data.notes))}
 const view=views[page]||adList
 app.innerHTML='<div class="shell adm"><aside>'+logo+'<small>Администрирование</small><nav>'+['home','people','courses'].map(link).join('')+'<small>Контроль доступа</small>'+['access','sessions','audit','rights'].map(link).join('')+'</nav><div class="bottom">'+link('profile')+button('Выйти','logout','log-out','')+'</div></aside><div class="shade" data-act="menu"></div><main><header>'+btnIcon('menu','menu','Меню')+'<strong>'+adminLinks[page][0]+'</strong>'+(data.demo?span('Демо','gray'):'')+'<div class="tools">'+btnIcon('refresh-cw','refresh','Обновить')+btnIcon('bell','page:notes','Уведомления')+'<button class="user" data-act="page:profile"><span class="avatar">'+initials(me.name)+'</span><div>'+esc(me.name)+'<small>Администратор</small></div></button></div></header><div class="content">'+view()+'</div></main></div>'
 const formEl=$('.ad-filter')
 if(formEl)formEl.onsubmit=e=>{e.preventDefault();e.stopPropagation()}
 if(formEl)formEl.oninput=()=>{af=Object.fromEntries(new FormData(formEl));$('.ad-list').innerHTML=adTable();icons()}
 icons()
}
function adHome(){
 const a=data.admin,recent=a.access.filter(x=>Date.parse(x.created)>Date.now()-86400000),failed=recent.filter(adFailures)
 const cards=[['Учётные записи',data.users.length,'people','users'],['Активные сеансы',a.sessions.length,'sessions','monitor'],['Входы за сутки',recent.filter(x=>x.result==='Вход').length,'access','log-in'],['Отказы за сутки',failed.length,'fail','shield-alert']]
 const days=Array.from({length:7},(_,i)=>offset(data.today,i-6))
 const counts=days.map(d=>a.access.filter(x=>adDate(x.created)===d&&x.result!=='Выход')).map(rows=>[rows.filter(x=>!adFailures(x)).length,rows.filter(adFailures).length])
 const max=Math.max(1,...counts.flat())
 return '<div class="ad-banner"><div><small>ИМСИТ &nbsp; / &nbsp; АДМИНИСТРАТОР</small><h1>Управление доступом</h1><p>Локальный сервер · '+esc(location.hostname)+' · '+adTime(Date.now())+' МСК</p>'+button('Создать пользователя','newUser','user-plus','')+'</div>'+icon('shield-check')+'</div>'+
 '<div class="ad-cards">'+cards.map(([t,v,k,i])=>button(String(v),k==='fail'?'adm:failed':'page:'+k,i,'ad-card').replace('</button>','<small>'+t+'</small></button>')).join('')+'</div>'+
 '<div class="ad-grid">'+panel('Входы за неделю','<div class="ad-bars">'+counts.map((pair,i)=>'<div>'+pair.map(x=>'<i style="height:'+Math.max(3,x*102/max)+'px"><b>'+x+'</b></i>').join('')+'<small>'+days[i].slice(8)+'.'+days[i].slice(5,7)+'</small></div>').join('')+'</div>'+span('Успешные')+' '+span('Отказы','orange'))+
 panel('Состав пользователей',Object.entries(roles).map(([k,t])=>'<button class="row" data-act="adm:role_'+k+'">'+icon('circle-user-round')+'<span class="grow">'+t+'</span><b>'+data.users.filter(x=>x.role===k).length+'</b>'+icon('chevron-right')+'</button>').join(''))+'</div>'+
 panel('Последние входы',adLogTable(a.access.slice(0,6),'access'),button('Все события','page:access','arrow-right','soft'))+'<small>Статистика входов по последним 1 000 событиям доступа. Сеансы показаны на момент обновления.</small>'
}
function adRows(){
 const a=data.admin
 let rows=page==='people'?data.users.map(u=>({uid:u.id,result:u.active?'Активен':'Отключён',created:a.latest.find(x=>x.uid===u.id)?.at})):page==='audit'?a.activity.map(x=>({...x,uid:x.actor})):page==='sessions'?a.sessions.map(x=>({...x,created:x.last})):a.access
 return rows.filter(r=>{
   const user=adUser(r.uid),date=adDate(r.created)
   return (!af.day||Date.parse(r.created)>Date.now()-86400000)&&(!af.role||user?.role===af.role)&&(!af.uid||r.uid===+af.uid)&&(!af.result||(af.result==='failed'?adFailures(r):r.result===af.result))&&(!af.start||date>=af.start)&&(!af.end||date&&date<=af.end)&&oMatch([user?.name,user?.login,r.login,r.ip,r.device,r.event,r.detail,byId(data.groups,user?.gid)?.name].join(' '),af.q)
 })
}
function adList(){
 const people=page==='people',sessions=page==='sessions'
 const states=people?['Активен','Отключён']:['Вход','Выход','Отказ','Лимит попыток']
 return heading(adminLinks[page][0],people?button('Создать','newUser','user-plus'):button('Скачать CSV','adm:csv','download','soft'))+
 '<section><form class="ad-filter">'+oField('Поиск','q',af.q,'search','placeholder="'+(people?'ФИО, логин, группа':'ФИО, логин, IP, событие')+'"')+select('Роль','role',[['','Все роли'],...Object.entries(roles)],af.role)+
 (people||page==='access'?select('Статус','result',[['','Все'],...oPairs(states),...(people?[]:[['failed','Все отказы']])],af.result):'')+
 (!people&&!sessions?oField('С','start',af.start,'date')+oField('По','end',af.end,'date'):'')+
 (af.day?hidden('day','1')+'<b>За сутки</b>':'')+(af.uid?hidden('uid',af.uid)+'<b>'+studentName(af.uid)+'</b>':'')+'<button type="button" class="soft" data-act="adm:reset">Сбросить</button></form></section>'+
 '<section class="ad-list">'+adTable()+'</section>'+
 (page==='access'||sessions?'<small>IP берётся из подключения к серверу. 127.0.0.1 означает локальный вход. Браузер и ОС определяются по данным клиента. Прочерк означает отсутствие данных.</small>':'')
}
function adTable(){
 const rows=adRows()
 const shown=rows.slice((af.index||0)*40,((af.index||0)+1)*40)
 return '<div class="between"><h2>Найдено · '+rows.length+'</h2><small>МСК'+(['audit','access'].includes(page)?' · последние 1 000 событий':'')+'</small></div>'+
 adLogTable(shown,page)+(rows.length>40?oFlex(af.index?button('Назад','adm:prev','chevron-left','soft'):'',String((af.index||0)+1)+' / '+Math.ceil(rows.length/40),((af.index||0)+1)*40<rows.length?button('Далее','adm:next','chevron-right','soft'):''):'')
}
function adLogTable(rows,type){
 if(type==='people')return table(['Пользователь','Группа','Последний вход','Доступ',''],rows.map(r=>{
   const u=adUser(r.uid)
   return [adPerson(u.id),group(u.gid),adTime(r.created),span(r.result,u.active?'green':'orange'),u.id===me.id||data.demo&&u.id<=4?'':button(u.active?'Отключить':'Включить','toggle:'+u.id,'','soft')]
 }))
 if(type==='sessions')return table(['Пользователь','IP','Устройство','Вход','Последний запрос','Истекает',''],rows.map(r=>[adPerson(r.uid),adAddress(r),esc(r.device||'—'),adTime(r.started),adTime(r.last),adTime(r.expires),r.mine?span('Текущий','green'):button('Завершить','adm:end_'+r.id,'','soft')]))
 return table(['Дата и время','Пользователь',type==='audit'?'Действие':'Результат','IP и источник','Клиент'],rows.map(r=>[adTime(r.created),adPerson(r.uid,r.login),type==='audit'?esc(r.event)+'<small>'+esc(r.detail)+'</small>':adResult(r.result),adAddress(r),esc(r.device||'—')]))
}
function adRights(){
 return heading('Права ролей')+panel('Область доступа',table(['Роль','Доступные функции','Границы доступа'],[
 ['Ученик','Профиль, расписание, задания, заявления','Собственные оценки и документы'],
 ['Преподаватель','Журнал, дисциплины, нагрузка, ведомости','Закреплённые предметы и группы'],
 ['Деканат','Вход, выбор темы и выход','Без доступа к разделам и учебным данным'],
 ['Админ','Учётные записи, структура, история, сеансы','Без редактирования оценок и ведомостей']
 ]))+'<p>Права определяются на сервере. Роль назначается при создании учётной записи.</p>'
}
function adminAction(id){
 const [k,v]=id.split('_')
 if(k==='person'){
   const u=adUser(v)
   return modal(u.name,'<p>'+roles[u.role]+' · '+esc(u.login)+' · '+(u.active?'Активен':'Отключён')+'</p>'+oFlex(...['access','sessions','audit'].map(key=>button(adminLinks[key][0],'adm:'+key+'_'+v,adminLinks[key][1],'soft')))+
   '<h3>Последние события доступа</h3>'+data.admin.access.filter(x=>x.uid===u.id).slice(0,5).map(x=>'<article>'+adResult(x.result)+' '+adTime(x.created)+'<small>'+esc(x.ip)+' · '+esc(x.device)+'</small></article>').join(''))
 }
 if(k==='end'){
   const r=byId(data.admin.sessions,v)
   return modal('Завершить сеанс?',form('revokeSession',hidden('id',r.id)+'<p>'+studentName(r.uid)+' · '+esc(r.device)+' · '+esc(r.ip)+'</p><p>При следующем запросе потребуется повторный вход.</p>','Завершить сеанс'))
 }
 if(k==='csv')return downloadRows([['Время МСК','Пользователь','Логин','Событие','Описание','IP','Клиент','Истекает'],...adRows().map(r=>[adTime(r.created),adUser(r.uid)?.name||'',r.login||adUser(r.uid)?.login||'',r.result||r.event||'Сеанс',r.detail||'',r.ip||'',r.device||'',r.expires?adTime(r.expires):''])],adminLinks[page][0])
 dialog.close()
 if(k==='next'||k==='prev')af.index=(af.index||0)+(k==='next'?1:-1)
 else {
  adminReset()
  if(k==='role'){page='people';af.role=v}
  if(k==='failed'){page='access';af.result='failed';af.day='1'}
  if(['access','audit','sessions'].includes(k)){page=k;af.uid=v}
 }
 render();window.scrollTo(0,0)
}

