// Shared controls for the administrator and the student / teacher feed.
let officeTemp=null
function oReset(){officeTemp=null}
const os=()=>data.office
const ob=(title,act,i='',cls='soft')=>button(title,'office:'+act,i,cls)
const oField=(label,key,value='',type='text',extra='')=>'<label>'+label+'<input type="'+type+'" name="'+key+'" value="'+esc(value)+'" '+extra+'></label>'
const oFlex=(...v)=>'<div class="o-flex">'+v.join('')+'</div>'
const oMatch=(s,q)=>String(s).toLowerCase().replace(/ё/g,'е').includes((q||'').trim().toLowerCase().replace(/ё/g,'е'))
const oRow=(title,sub,act,tail='',symbol='chevron-right')=>'<button class="row" data-act="office:'+act+'"><span class="grow">'+esc(title)+'<small>'+esc(sub)+'</small></span>'+tail+icon(symbol)+'</button>'
const oPairs=xs=>xs.map(x=>[x,x])
const oDocumentList=ls=>ls.map(x=>oRow(x.kind+' № '+x.id,x.created,'doc_'+x.id,'','file-text')).join('')||empty('Документов пока нет')
function campusFeed(home=false){
 const ls=os().posts,docs=os().documents
 return (ls.length?panel('Объявления',ls.slice(0,home?3:ls.length).map(x=>oRow(x.title,x.start,'post_'+x.id,x.read?span('Ознакомлен','green'):span('Новое'),x.pinned?'pin':'megaphone')).join('')):'')+(!home&&docs.length?panel('Мои документы',oDocumentList(docs)):'')
}
async function officeAction(id,b){
 const [a,n,k]=id.split('_'),v=Number(n)
 if(a==='post'){
   const post=byId(os().posts,v)
   return modal(post.title,'<small>'+post.start+'</small><p>'+esc(post.body)+'</p>'+(post.filename?ob(post.filename,'download_'+v,'download'):'')+(post.read?span('Ознакомлен','green'):form('oRead',hidden('id',v),'Ознакомлен')))
 }
 if(a==='download'){
   const d=await request({action:'oDownload',id:v,actor:me.id})
   return downloadFile(Uint8Array.from(atob(d.file),ch=>ch.charCodeAt(0)),'application/octet-stream',d.name)
 }
 if(a==='doc'){
   const d=byId(os().documents,v)
   officeTemp=[d]
   return modal(d.kind+' № '+d.id,'<small>Проект · '+d.created+'</small><p>'+esc(d.body)+'</p>'+oFlex(ob('Word','word','download'),ob('Печать / PDF','print','printer')))
 }
 if(a==='word')return oExport(officeTemp.map(r=>[r.body]),'ИМСИТ · Проект · '+dialog.querySelector('h2').textContent,true)
 if(a==='print')return window.print()
}

const deanPages={
 home:['Обзор','layout-dashboard'],people:['Пользователи','users'],catalog:['Группы и специальности','library'],
 schedule:['Расписание','calendar-days'],register:['Журналы','book-open'],scores:['Успеваемость','chart-column']
}
let du={}
function resetDean(){du={}}
const dbtn=(title,act,i='',cls='soft')=>button(title,'dean:'+act,i,cls)
const dfilter=(title,key,pairs)=>select('',key,[['',title],...pairs],du[key]||'','aria-label="'+title+'" data-dfilter')
const dgroup=()=>dfilter('Все группы','gid',groupPairs())
const dstudents=()=>data.users.filter(x=>x.role==='student')
const dprogram=g=>data.programs.find(p=>p.gid===g)
const dstatus=x=>x.active?span('Активен','green'):span('Отключён','gray')
function officeRender(){
 if(!Object.hasOwn(deanPages,page))page='home'
 const nav=Object.entries(deanPages).map(([k,[t,i]])=>button(t,'page:'+k,i,k===page?'active':'')).join('')
 const body={home:deanHome,people:deanPeople,catalog:deanCatalog,schedule,register:deanJournal,scores:deanScores}[page]()
 app.innerHTML='<div class="shell d-office"><aside>'+logo+'<small>Учебная часть</small><nav>'+nav+'</nav><div class="bottom">'+
 button('Выйти','logout','log-out','')+'</div></aside><div class="shade" data-act="menu"></div><main><header>'+btnIcon('menu','menu','Меню')+
 '<strong>'+deanPages[page][0]+'</strong>'+(data.demo?span('Демо','gray'):'')+'<div class="tools">'+btnIcon('refresh-cw','refresh','Обновить')+
 '<div class="user"><span class="avatar">'+initials(me.name)+'</span><div>'+esc(me.name)+'<small>Деканат</small></div></div></div></header><div class="content">'+body+'</div></main></div>'
 icons()
 if(page==='schedule')positionTimetable()
 const search=app.querySelector('[data-dsearch]')
 if(search){
   const heads=app.querySelectorAll('[data-dlist] th')
   for(const tr of app.querySelectorAll('[data-dlist] tbody tr'))[...tr.cells].forEach((cell,i)=>cell.dataset.label=heads[i].textContent)
   search.oninput=()=>{
     du.query=search.value
     let found=0
     for(const row of app.querySelectorAll('[data-dlist] tbody tr')){
       row.hidden=!oMatch(row.textContent,du.query)
       if(!row.hidden)found++
     }
     app.querySelector('[data-nohits]').hidden=!!found
   }
   search.oninput()
 }
 for(const x of app.querySelectorAll('[data-dfilter]'))x.onchange=()=>{
   du[x.name]=x.value
   if(x.name==='gid')du.subject=''
   render()
 }
}
function deanHome(){
 const today=data.lessons.filter(l=>l.date===data.today)
 const pending=data.groups.filter(g=>!g.faculty)
 return '<div class="d-welcome"><div><b>ДЕКАНАТ · '+displayDate(data.today,{day:'numeric',month:'long',weekday:'long'})+'</b><h1>Учебный день</h1>'+
 oFlex(dbtn('Создать пользователя','add','user-plus','primary'),button('К расписанию','page:schedule','calendar-days','soft'))+'</div></div>'+
 stats([['Ученики',dstudents().length,'graduation-cap','scores'],['Преподаватели',data.users.length-dstudents().length,'users','people'],['Группы',data.groups.length,'library','catalog'],['Пары сегодня',today.length,'calendar-days','schedule']])+
 '<div class="columns">'+panel('Сегодня в расписании',today.map(l=>{
   const c=course(l.cid)
   return '<button class="row" data-act="lesson:'+l.id+'"><b>'+l.time+'</b><span class="grow">'+esc(c.name)+'<small>'+group(c.gid)+' · '+studentName(c.teacher)+'</small></span>'+span('ауд. '+l.room)+'</button>'
 }).join('')||empty('Сегодня занятий нет'))+
 '<div>'+panel('Настройка групп','<p>Без факультета — '+pending.length+'</p>'+pending.slice(0,4).map(g=>dbtn(g.name,'program_'+g.id,'plus','link')).join('')+button('Все группы','page:catalog','arrow-right','soft'))+
 panel('Быстрый доступ',oFlex(button('Открыть журнал','page:register','book-open','soft'),button('Найти ученика','page:scores','search','soft')))+'</div></div>'
}
function dlist(title,filters,heads,rows){
 return panel(title,'<div class="d-bar"><input type="search" data-dsearch aria-label="Поиск" placeholder="Поиск по списку" value="'+esc(du.query||'')+'">'+filters+'</div><div data-dlist>'+(rows.length?table(heads,rows):'')+'</div><p data-nohits hidden>Совпадений нет</p>')
}
function deanPeople(){
 const rows=data.users.filter(x=>(!du.role||x.role===du.role)&&(!du.gid||x.gid===+du.gid))
 return heading('Пользователи',dbtn('Создать пользователя','add','user-plus','primary'))+
 dlist('Ученики и преподаватели',dfilter('Все роли','role',[['student','Ученики'],['teacher','Преподаватели']])+dgroup(),
 ['Имя и логин','Роль','Группа','Доступ','Управление'],rows.map(x=>[
 (x.role==='student'?dbtn(x.name,'card_'+x.id,'','link'):esc(x.name))+'<small>'+esc(x.login)+'</small>',roles[x.role],group(x.gid),dstatus(x),
 oFlex(btnIcon('pencil','dean:edit_'+x.id,'Изменить профиль'),data.demo&&x.id<=4?'':btnIcon(x.active?'lock':'lock-open','toggle:'+x.id,x.active?'Отключить доступ':'Включить доступ'))]))
}
function deanCatalog(){
 const f=byId(data.faculties,du.faculty)
 const team=byId(data.groups,du.team)
 const back=dbtn('Факультеты','faculties','arrow-left','link')
 const unlinked=data.groups.filter(g=>!g.faculty)
 if(!f){
   const cards=data.faculties.map(item=>{
     const count=data.groups.filter(g=>g.faculty===item.id).length
     const iconName=['shield-check','book-open','scale','palette'][item.id-1]
     return '<button class="fc-card fc-'+item.id+'" data-act="dean:faculty_'+item.id+'"><span class="fc-sign">'+icon(iconName)+'</span>'+
       '<strong>'+esc(item.title)+'</strong><small>Декан · '+esc(item.dean)+'</small><span class="fc-foot">Групп · '+count+'　Программ · '+item.programs.length+icon('arrow-right')+'</span></button>'
   }).join('')
   return heading('Факультеты',span('Академический колледж'))+'<div class="fc-cards">'+cards+'</div>'+
    (unlinked.length?panel('Группы без факультета',unlinked.map(g=>dbtn(g.name,'program_'+g.id,'plus','link')).join('')):'')+
    (data.unassigned.length?panel('Программы без факультета',data.unassigned.map(s=>'<p>'+esc(s)+'</p>').join('')):'')
 }
 const breadcrumb='<div class="fc-crumb">'+back+(team?dbtn(f.title,'faculty_'+f.id,'chevron-right','link'):'')+'</div>'
 if(team&&team.faculty===f.id){
   const p=dprogram(team.id),cs=data.courses.filter(c=>c.gid===team.id)
   const roster=dstudents().filter(x=>x.gid===team.id)
   return breadcrumb+heading(team.name,dbtn('Настроить группу','program_'+team.id,'pencil'))+
    panel('Программа обучения','<h3>'+esc(team.program)+'</h3><p>'+(p?p.admission+' г. · '+esc(p.mode)+' · семестров '+p.semesters:'Срок и форма обучения ещё не указаны')+'</p>'+
      oFlex(dbtn('Расписание','teamSchedule','calendar-days'),dbtn('Журналы','teamJournal','book-open'),dbtn('Успеваемость','teamScores','chart-column')))+
    panel('Дисциплины',cs.map(c=>'<div class="between">'+dbtn(c.name,'journal_'+c.id,'book-open','link')+'<small>'+studentName(c.teacher)+'</small></div>').join('')||empty('Дисциплины пока не назначены'),dbtn('Назначить','courses_'+team.id,'plus'))+
    panel('Ученики · '+roster.length,roster.map(x=>'<div class="between">'+dbtn(x.name,'card_'+x.id,'user','link')+btnIcon('pencil','dean:edit_'+x.id,'Изменить профиль')+'</div>').join('')||empty('Группа пока не заполнена'),dbtn('Добавить ученика','add','user-plus'))
 }
 const teams=data.groups.filter(g=>g.faculty===f.id)
 const rows=teams.filter(g=>!du.program||g.program===du.program).map(g=>[
   dbtn(g.name,'team_'+g.id,'','link'),esc(g.program),dstudents().filter(x=>x.gid===g.id).length,dbtn('Открыть','team_'+g.id,'arrow-right')])
 return breadcrumb+heading(f.title)+'<div class="fc-banner">'+icon('landmark')+'<div><small>Декан</small><b>'+esc(f.dean)+'</b></div>'+
  oFlex(dbtn('Специальность','specialty','plus'),dbtn('Создать группу','group','plus','primary'))+'</div>'+
  (teams.length?dlist('Группы · '+teams.length,dfilter('Все программы','program',oPairs(f.programs)),['Группа','Программа','Учеников','Действия'],rows):
   panel('Группы',empty('В справочнике пока нет групп этого факультета')))+
  panel('Программы · '+f.programs.length,f.programs.map((s,i)=>'<div class="fc-line"><div>'+esc(s)+
   (s.startsWith('54.02.20')?'<small>Профессия · на сайте факультета указан код 54.01.20</small>':'')+'</div>'+
   dbtn('Группа','group_'+i,'plus','link')+'</div>').join(''))
}
function programFields(g,faculty,selected){
 const p=g&&dprogram(g.id)
 const codeYear=g?.name.match(/^(\d{2})-СПО-/i)?.[1]
 const year=p?.admission||(codeYear?'20'+codeYear:data.today.slice(0,4))
 return select('Факультет','faculty',[['','Выберите факультет'],...data.faculties.map(f=>[f.id,f.title])],faculty?.id,'required')+
   select('Программа','program',[['','Выберите программу'],...oPairs(faculty?.programs||[])],selected,'required')+
   input('Год поступления','admission','number',year,'min="1990"')+
   input('Количество семестров','semesters','number',p?.semesters||'','min="1" max="12"')+
   select('Форма обучения','mode',[['','Выберите форму'],...oPairs(['Очная','Заочная','Очно-заочная'])],p?.mode,'required')
}
function deanScores(){
 if(du.student&&byId(data.users,du.student))return deanCard(byId(data.users,du.student))
 return heading('Успеваемость')+dlist('Ученики',dgroup(),['Ученик','Группа','Средний балл','Посещаемость','Пропуски'],
 dstudents().filter(x=>!du.gid||x.gid===+du.gid).map(x=>[dbtn(x.name,'card_'+x.id,'','link'),group(x.gid),...performance(data.marks.filter(m=>m.student===x.id))]))
}
function deanCard(x){
 const rows=data.marks.filter(m=>m.student===x.id),p=dprogram(x.gid)
 const [avg,rate,miss]=performance(rows)
 const marks=new Map(rows.map(m=>[m.lid,m]))
 const subjects=data.courses.filter(c=>c.gid===x.gid||data.lessons.some(l=>l.cid===c.id&&marks.has(l.id)))
 return heading(x.name,dbtn('К списку','back','arrow-left'))+
 panel('Карточка ученика',oFlex(span(groupText(x.gid)),span(cardNumber(x.id)),dstatus(x))+'<p>Логин · '+esc(x.login)+'</p><p>'+(p?esc(p.name)+' · '+p.admission+' · '+esc(p.mode)+' · '+currentTerm(p)+' семестр':'Программа не назначена')+'</p>'+
 '<div class="d-numbers"><div>Средний балл<b>'+avg+'</b></div><div>Посещаемость<b>'+rate+'</b></div><div>Пропуски<b>'+miss+'</b></div></div>')+
 panel('По дисциплинам',table(['Дисциплина','Оценки','Балл','Посещаемость','Пропуски'],subjects.map(c=>{
   const ms=data.lessons.filter(l=>l.cid===c.id&&marks.has(l.id)).map(l=>marks.get(l.id))
   return [dbtn(c.name,'journal_'+c.id,'','link'),ms.map(m=>m.grade).filter(Boolean).join(' · ')||'—',...performance(ms)]
 })))+panel('Зачётная книжка',table(['Семестр','Дисциплина','Вид','Результат','Дата'],data.results.filter(r=>r.student===x.id).map(r=>[r.term,esc(course(r.cid)?.name||'—'),esc(r.kind),esc(r.score),esc(r.date)])))
}
function groupText(id){return byId(data.groups,id)?.name||'Без группы'}
function deanJournal(){
 const cs=data.courses.filter(c=>!du.gid||c.gid===+du.gid)
 const c=byId(cs,du.subject)||cs[0]
 const controls='<div class="d-bar">'+dgroup()+select('','subject',cs.map(c=>[c.id,c.name+' · '+groupText(c.gid)]),c?.id,'aria-label="Дисциплина" data-dfilter')+'</div>'
 const head=heading('Журналы',span('Только просмотр'))+controls
 if(!c)return head+empty('Для группы пока нет дисциплин')
 const ls=data.lessons.filter(l=>l.cid===c.id)
 const ids=new Set(ls.map(l=>l.id))
 const ms=data.marks.filter(m=>ids.has(m.lid))
 const extras=new Map(data.extras.map(e=>[e.student+'_'+e.lid,e]))
 const marks=new Map(ms.map(m=>[m.student+'_'+m.lid,m]))
 const people=dstudents().filter(x=>x.gid===c.gid||ms.some(m=>m.student===x.id))
 const cells=people.map(x=>[dbtn(x.name,'card_'+x.id,'','link'),...ls.map(l=>{
   const m=marks.get(x.id+'_'+l.id)
   if(!m)return '·'
   const extra=extras.get(x.id+'_'+l.id)
   const grade=m.grade||extra?.credit
   const attendance=extra?.late?'ОП':m.attendance
   return span([grade,attendance!=='П'||!grade?attendance:''].filter(Boolean).join(' '),m.attendance==='П'?'green':'gray')
 }),...performance(ms.filter(m=>m.student===x.id))])
 return head+panel(c.name,'<p>'+group(c.gid)+' · '+studentName(c.teacher)+'</p><small>П — присутствие, Н — пропуск, У — уважительная причина, ОП — опоздание, ЗЧ / НЗ — зачёт / незачёт, точка — нет отметки. Нажмите дату, чтобы увидеть тему.</small>'+
 '<div class="d-grid">'+table(['Ученик',...ls.map(l=>dbtn(displayDate(l.date,{day:'2-digit',month:'2-digit'}),'view_'+l.id,'','link')+'<small>'+l.time+'</small>'),'Балл','Посещаемость','Пропуски'],cells)+'</div>')
}
function deanLesson(id,view=false){
 const l=byId(data.lessons,id),c=course(l.cid)
 const info='<p>'+group(c.gid)+' · '+studentName(c.teacher)+'</p>'
 const locked=l.closed||data.marks.some(m=>m.lid===id)||data.extras.some(m=>m.lid===id)
 if(view||locked)return modal(c.name,info+'<p>'+esc(l.date)+' · '+esc(l.time)+' · ауд. '+esc(l.room)+'</p><p>'+esc(l.kind)+' · '+esc(l.topic)+'</p>'+span('Только просмотр'))
 modal('Изменить пару',info+'<b>'+esc(c.name)+'</b>'+form('reschedule',
   hidden('lid',id)+hidden('version',l.version)+hidden('cid',c.id)+input('Тема','topic','text',l.topic)+
   select('Вид занятия','kind',oPairs([...new Set([...classTypes,l.kind])]),l.kind)+input('Дата','date','date',l.date)+
   input('Начало · длительность 90 минут','time','time',l.time)+input('Аудитория','room','text',l.room),'Сохранить изменения'))
}
function deanAction(id){
 const [a,key]=id.split('_'),n=Number(key)
 const x=byId(data.users,n),g=byId(data.groups,n)
 const show=(next,opts={})=>{dialog.close();page=next;du=opts;window.scrollTo(0,0);render()}
 if(a==='view')return deanLesson(n,true)
 if(a==='journal')return show('register',{gid:course(n).gid,subject:n})
 if(a==='card')return show('scores',{student:n,from:page,previous:du})
 if(a==='back')return show(du.from||'scores',du.previous)
 if(a==='faculties')return show('catalog')
 if(a==='faculty')return show('catalog',{faculty:n})
 if(a==='team')return show('catalog',{faculty:g.faculty,team:n})
 if(a==='teamScores')return show('scores',{gid:du.team})
 if(a==='teamJournal')return show('register',{gid:du.team})
 if(a==='teamSchedule'){
   resetSchedule()
   selectedDate=data.today
   calendarView.group=String(du.team)
   return show('schedule')
 }
 const faculty=byId(data.faculties,du.faculty)
 if(a==='specialty')return modal('Новая специальность',form('specialty',hidden('faculty',faculty.id)+'<b>'+esc(faculty.title)+'</b>'+input('Код','code','text','','placeholder="09.02.07" maxlength="8"')+input('Название','name','text','','maxlength="140"'),'Добавить'))
 if(a==='group'||a==='program'){
   const creating=a==='group',target=creating?null:g
   const f=creating?faculty:byId(data.faculties,g.faculty)
   const fields=programFields(target,f,creating?f.programs[n]:g.program)
   modal(creating?'Новая группа':g.name,form(a,(creating?input('Шифр группы','name','text','','maxlength="40"'):hidden('gid',n))+
     fields,creating?'Создать группу':'Сохранить'))
   const controls=dialog.querySelector('form').elements,program=controls.program
   if(!creating)program.name='name'
   controls.faculty.onchange=()=>{
     const f=byId(data.faculties,controls.faculty.value)
     program.innerHTML=options([['','Выберите программу'],...oPairs(f?.programs||[])],'')
   }
   return
 }
 if(a==='courses'){
   const teachers=data.users.filter(x=>x.role==='teacher'&&x.active).map(x=>[x.id,x.name])
   return modal('Дисциплины · '+g.name,data.courses.filter(c=>c.gid===n).map(c=>'<p>'+esc(c.name)+' · '+studentName(c.teacher)+'</p>').join('')+
   (teachers.length?form('course',hidden('gid',n)+input('Новая дисциплина','name')+select('Преподаватель','teacher',teachers),'Назначить'):empty('Сначала создайте преподавателя')))
 }
 if(a==='add'||a==='edit'){
   const edit=a==='edit',user=edit?x:null
   const locked=data.demo&&edit&&n<=4
   return modal(edit?'Изменить профиль':'Создать пользователя',form(edit?'editPerson':'user',
    (edit?hidden('id',n)+span(roles[x.role]):select('Роль','role',[['student','Ученик'],['teacher','Преподаватель']],'student','data-change="role"'))+
    input('Имя и фамилия','name','text',user?.name||'','maxlength="80"')+
    input('Логин','login','text',user?.login||'',locked?'readonly':'autocomplete="off" minlength="3" maxlength="40"')+
    (edit?'':input('Начальный пароль · от 10 символов','pass','password','','autocomplete="new-password" minlength="10"')+
    (window.imsitPreview?'<small>В демоверсии вход доступен только для четырёх исходных ролей. Используйте вымышленные данные.</small>':''))+
    (user?.role==='teacher'?'':select('Группа','gid',[['','Выберите группу'],...groupPairs()],user?.gid||du.team||'','required')),edit?'Сохранить':'Создать'))
 }
}
