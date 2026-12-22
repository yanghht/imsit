// Teacher workspace. Course IDs always refer to the current teacher's assignments.
const facultyViews={home:facultyHome,groups:facultyGroups,tasks:facultyCourses,hours:facultyHours,plan:facultyPlan,exam:facultyExam,reports:facultyStats,profile:facultyCard}
const fv={}
function resetFaculty(){Object.assign(fv,{group:0,tab:'',term:0,day:'',period:''})}
resetFaculty()
const facultyTitle=k=>({tasks:'Дисциплины',reports:'Аналитика'})[k]||pages[k][0]
const fbtn=(title,act,i='',cls='soft')=>button(title,'faculty:'+act,i,cls)
const ficon=(i,act,title)=>btnIcon(i,'faculty:'+act,title)
const fstudents=gid=>data.users.filter(x=>x.role==='student'&&x.active&&(!gid||x.gid===gid)).sort((a,b)=>a.name.localeCompare(b.name,'ru'))
const fcourses=gid=>data.courses.filter(c=>!gid||gid===c.gid)
const flessons=c=>data.lessons.filter(l=>!c||l.cid===c.id)
const fgroups=()=>data.groups.filter(g=>fcourses(g.id).length)
const fselect=(name,label,pairs,current)=>select('',name,pairs,current,'aria-label="'+label+'" data-fselect="'+name+'"')
const fcoursePick=(c,all=false)=>fselect('subject','Дисциплина и группа',[...(all?[['','Все дисциплины']]:[]),...coursePairs()],c?.id||'')
const fpending=()=>data.answers.filter(a=>!a.grade)
const fdate=d=>displayDate(d,{weekday:'short',day:'numeric',month:'short'})
const fshort=d=>displayDate(d,{day:'numeric',month:'short'})
const fcount=(value,caption)=>'<span><b>'+value+'</b><small>'+caption+'</small></span>'
function facultyProfile(){
  if(!data.faculty&&data.demo&&me.id===2)return {position:'Преподаватель СПО',department:'Академический колледж ИМСИТ',email:'teacher@example.org',office:'Аудитория 201',consultation:'Среда · 15:40–17:10',education:'Информационные системы и технологии',about:'Преподаю базы данных, алгоритмы и компьютерные сети. На консультациях разбираем практические задания и проекты.',accent:'sea',start:'home'}
  return data.faculty||{position:'Преподаватель',department:'Академический колледж ИМСИТ',email:'',office:'',consultation:'',education:'',about:'',accent:'sea',start:'home'}
}
function facultyNav(){
  const titles={home:'Рабочее пространство',tasks:'Учебный процесс',hours:'Контроль'}
  return menus.teacher.map(k=>(titles[k]?'<div class="f-nav">'+titles[k]+'</div>':'')+button(facultyTitle(k),'page:'+k,pages[k][1],page===k?'active':'')).join('')
}
function fsummary(courses,student,period=''){
  const ids=new Set(courses.map(c=>c.id))
  const lessons=data.lessons.filter(l=>ids.has(l.cid)&&l.date<=data.today&&withinPeriod(l.date,period))
  const lids=new Set(lessons.map(l=>l.id))
  const marks=data.marks.filter(m=>lids.has(m.lid)&&(!student||m.student===student))
  const [avg,att,miss]=performance(marks)
  return {avg,att,miss,lessons,marks,done:lessons.filter(l=>l.closed).length}
}
function hoursOf(c){
  const lessons=flessons(c),done=lessons.filter(l=>l.closed).length*2
  const manual=data.hours.find(x=>x.cid===c.id)?.hours
  const official=data.office.official.find(x=>+x.ref===c.id)?.hours
  const total=manual||lessons.length*2
  return {total,done,manual,official,percent:total?Math.round(done/total*100):0}
}
function fbar(percent){
  return '<div class="f-bar"><i style="width:'+Math.min(percent,100)+'%"></i></div>'
}
function fArt(){
  const pillars=Array.from({length:7},(_,i)=>'<path d="M87 102h16v6h-2v57h3v7H86v-7h3v-57h-2Z" transform="translate('+(i*34)+' 0)"/>').join('')
  return `<svg aria-hidden="true" class="f-art" viewBox="0 0 400 220">
    <circle cx="273" cy="106" r="95" fill="#ffffff0e"/><circle cx="273" cy="106" r="76" fill="#ffffff17"/>
    <circle cx="273" cy="106" r="59" fill="#ffda91"/>
    <path d="M0 205Q115 97 208 151T400 107V220H0" fill="#64d9ed" opacity=".3"/>
    <g transform="translate(21 7)" fill="#bfebff">
    <path d="M76 90L197 24L320 90V100H76Z"/><path d="M92 86L197 33L302 86Z" fill="#4766c6"/>
    <circle cx="197" cy="65" r="11" fill="#fff"/><path d="M197 57v9l6 3" fill="none" stroke="#1b458d" stroke-width="2.5"/>
    <path d="M87 100H307V172H87Z" fill="#243f92"/>
    ${pillars}
    <path d="M72 172H322V179H333V186H350V196H54V186H62V179H72Z" fill="#87cafa"/>
    <path d="M76 93H320M72 177H322M62 185H333" stroke="#fff" stroke-width="3"/>
    </g><path d="M0 196Q120 214 244 197T400 171V220H0" fill="#152e77" opacity=".8"/>
    <path d="M52 56q8-2 14 6 3-10 13-9M326 45q9-2 14 5 5-11 16-10" fill="none" stroke="#fff" stroke-width="2.4" stroke-linecap="round"/>
  </svg>`
}
function facultyHome(){
  const date=fv.day||data.today
  const monday=offset(date,-((new Date(date+'T12:00').getDay()+6)%7))
  const dayList=data.lessons.filter(l=>l.date===date)
  const pending=fpending().length
  const unfinished=data.lessons.filter(l=>!l.closed&&l.date<=data.today)
  const soon=data.lessons.find(l=>l.date>data.today)
  const stats=fsummary(data.courses)
  const items=[['users','Группы',fgroups().length,'groups'],['timer','Проведено часов',stats.done*2,'hours'],['notebook-pen','На проверке',pending,'tasks'],['chart-no-axes-combined','Посещаемость',stats.att,'reports']]
  const week=Array.from({length:7},(_,i)=>{
    const d=offset(monday,i)
    return '<button class="'+(date===d?'chosen':'')+'" data-act="faculty:date_'+d+'">'+displayDate(d,{weekday:'short'})+'<b>'+Number(d.slice(8))+'</b><i class="'+(data.lessons.some(l=>l.date===d)?'dot':'')+'"></i></button>'
  }).join('')
  return `<div class="fw">
    <div class="f-hero">${fArt()}<div>
      <span class="f-over">${icon('calendar-days')}${displayDate(data.today,{weekday:'long',day:'numeric',month:'long'})}</span>
      <h1>Здравствуйте, ${esc(me.name.split(' ')[0])}!</h1>
      <p class="f-live" aria-live="off"></p>
      ${button('Открыть журнал','page:journal','book-open','f-light')}${button('Расписание','page:schedule','calendar-days','f-glass')}
    </div></div>
    <div class="f-kpis">${items.map(([i,t,v,k],n)=>'<button data-act="'+(k==='tasks'&&pending?'faculty:queue':'page:'+k)+'"><i class="dj-tone'+[3,4,1,2][n]+'">'+icon(i)+'</i>'+fcount(v,t)+'</button>').join('')}</div>
    <div class="f-columns"><section>
      <div class="between"><h2>${date===data.today?'Сегодня':fdate(date)}</h2><div class="f-flex">${ficon('chevron-left','back','Предыдущая неделя')}${fbtn(date===data.today?fshort(date):'Сегодня','today')}${ficon('chevron-right','next','Следующая неделя')}</div></div>
      <div class="f-week">${week}</div>
      ${dayList.map(l=>`<button class="f-event" data-act="lesson:${l.id}"><span>${l.time}<small>${endTime(l.time)}</small></span><i class="f-pin-${typeColor(l.kind)}"></i><span>${esc(course(l.cid).name)}<small>${group(course(l.cid).gid)} · ${esc(l.kind)} · ауд. ${esc(l.room)}</small></span>${icon('chevron-right')}</button>`).join('')||'<div class="f-rest">'+icon('coffee')+'<b>На этот день пар нет</b>'+(soon&&date===data.today?fbtn('Ближайшая · '+fdate(soon.date),'date_'+soon.date):'')+'</div>'}
    </section><div>
      ${panel('Требуют внимания',fbtn('Работы на проверке · '+pending,'queue','inbox','row')+fbtn('Незаполненные пары · '+unfinished.length,'unfinished','notebook-pen','row')+fbtn('Ведомости на доработке · '+data.sheets.filter(x=>x.status==='Возвращена').length,'returned','file-check','row'))}
      ${panel('Быстрые действия','<div class="f-flex">'+button('Задание','newTask','plus','soft')+fbtn('Материал','material','library')+button('КТП','page:plan','notebook-tabs','soft')+'</div>')}
    </div></div></div>`
}
function fLive(){
  const target=$('.f-live')
  if(!target)return
  const now=new Date().toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour12:false})
  const list=data.lessons.filter(l=>l.date===data.today)
  const next=list.find(l=>endTime(l.time)>now)
  if(!next){target.textContent=list.length?'На сегодня все пары закончились':'Сегодня нет занятий по расписанию';return}
  const current=next.time<=now
  const sec=s=>s.split(':').reduce((n,x)=>n*60+Number(x),0)
  const left=sec((current?endTime(next.time):next.time)+':00')-sec(now)
  target.textContent=course(next.cid).name+' · '+byId(data.groups,course(next.cid).gid).name+' · '+(current?'до конца ':'до начала ')+Math.floor(left/60)+':'+String(left%60).padStart(2,'0')
}
function fRoster(g){
  const list=fstudents(g.id),cs=fcourses(g.id)
  return panel(g.name+' · '+list.length,'<div class="f-flex">'+cs.map(c=>fbtn(c.name,'journal_'+c.id,'book-open')).join('')+'</div>'+
    table(['Студент','Личные пометки','Балл','Посещение','Пропуски'],list.map(s=>{
      const r=fsummary(cs,s.id)
      return [fbtn(s.name,'student_'+s.id,'','link'),tagRecord(s.id).tags.map(t=>'<span class="f-tag dj-tone'+t.color+'">'+esc(t.text)+'</span>').join(' ')||'—',r.avg,r.att,r.miss]
    })),fbtn('Все группы','groups','arrow-left'))
}
function facultyGroups(){
  const g=byId(data.groups,fv.group)
  return '<div class="fw">'+heading('Мои группы',span(fstudents().length+' студентов'))+(g?fRoster(g):'<div class="f-cards">'+(fgroups().map((g,i)=>{
    const cs=fcourses(g.id),r=fsummary(cs),students=fstudents(g.id)
    return `<section class="f-group"><div class="between"><h2>${esc(g.name)}</h2><i class="dj-tone${[3,4,2,1][i%4]}">${icon('users')}</i></div>
      <p>${esc(programsByGroup(g.id)?.name||'Программа не указана')}</p>
      <div class="f-stack">${students.slice(0,5).map(s=>'<i class="dj-tone'+s.id%5+'">'+initials(s.name)+'</i>').join('')}<small>${students.length} чел.</small></div>
      <div class="f-numbers">${fcount(r.avg,'Средний балл')}${fcount(r.att,'Посещение')}${fcount(cs.length,'Предметов')}</div>
      <div class="f-flex">${fbtn('Список группы','group_'+g.id,'users','primary')}${fbtn('Журнал','journal_'+cs[0].id,'book-open')}</div></section>`
  }).join('')||empty('Нет назначенных групп'))+'</div>')+'</div>'
}
function fMaterials(list){
  return list.map(m=>'<button class="row" data-act="faculty:read_'+m.id+'">'+icon('book-open-text')+'<span class="grow">'+esc(m.title)+'<small>'+esc(course(m.cid).name)+' · '+displayDate(m.created)+'</small></span>'+span(m.kind)+'</button>').join('')||empty('Пока нет материалов')
}
function studentMaterials(){
  return me.role==='student'&&data.materials.length?panel('Учебные материалы',fMaterials(data.materials.filter(matches))):''
}
function facultyCourses(){
  const c=course(cid)
  const queue=fv.tab==='queue'
  const tasks=data.tasks.filter(t=>queue?fpending().some(a=>a.tid===t.id):!c||t.cid===c.id)
  const top=heading('Дисциплины','<div class="f-flex">'+fbtn('На проверке · '+fpending().length,'queue','inbox')+button('Задание','newTask','plus')+'</div>')
  const cards=data.courses.map((c,i)=>{
    const t=data.tasks.filter(x=>x.cid===c.id)
    return `<button class="f-book book${i%4}" data-act="faculty:course_${c.id}">
      <span>${icon(['database','code-xml','network','monitor','book-open'][i%5])}${group(c.gid)}</span><strong>${esc(c.name)}</strong>
      <span>Материалы · ${data.materials.filter(x=>x.cid===c.id).length} &nbsp; Задания · ${t.length} ${icon('arrow-up-right')}</span></button>`
  }).join('')
  return '<div class="fw">'+top+(!c&&!queue?'<div class="f-books">'+(cards||empty('Дисциплины ещё не назначены'))+'</div>':
    '<div class="between">'+fbtn('Все дисциплины','courses','arrow-left')+(queue?'':fcoursePick(c))+'</div>')+
    (c?panel('Материалы · '+c.name,fMaterials(data.materials.filter(m=>m.cid===c.id)),fbtn('Добавить','material','plus')):'')+
    panel(queue?'Работы на проверке':'Задания',tasks.map(t=>{
      const answers=data.answers.filter(a=>a.tid===t.id)
      return '<button class="row" data-act="task:'+t.id+'">'+icon('notebook-pen')+'<span class="grow">'+esc(t.title)+'<small>'+esc(course(t.cid).name)+' · '+group(course(t.cid).gid)+' · до '+displayDate(t.due)+'</small></span>'+span('Проверить · '+answers.filter(a=>!a.grade).length,'blue')+'</button>'
    }).join('')||empty(queue?'Все работы проверены':'Пока нет заданий'))+'</div>'
}
function facultyHours(){
  const rows=data.courses.map(c=>({c,...hoursOf(c)}))
  const total=rows.reduce((a,x)=>a+x.total,0),done=rows.reduce((a,x)=>a+x.done,0)
  const percent=total?Math.round(done/total*100):0
  const types=[...new Set(data.lessons.map(l=>l.kind))]
  const breakdown=types.map(t=>{
    const n=data.lessons.filter(l=>l.closed&&l.kind===t).length*2
    return '<div><div class="between"><b>'+esc(t)+'</b>'+n+' ч</div>'+fbar(done?n/done*100:0)+'</div>'
  }).join('')
  return `<div class="fw">${heading('Учебная нагрузка',fbtn('Скачать CSV','exportHours','download'))}
    <section class="f-load"><div class="f-donut" style="--pct:${Math.min(percent,100)}%"><span><b>${percent}%</b><small>выполнено</small></span></div>
    <div><h2>${done} из ${total} ак. часов</h2><p>${done>total?'Сверх плана · '+(done-total):'Осталось · '+(total-done)} ч</p><small>Одна проведённая пара — 2 ак. часа. Пока план не задан, используем все пары в расписании.</small></div>
    <div class="f-types">${breakdown}</div></section>
    ${panel('По дисциплинам',table(['Дисциплина','План деканата','Личный план','Факт','Осталось','Выполнение',''],rows.map(x=>[
      esc(x.c.name)+'<small>'+group(x.c.gid)+'</small>',x.official||'—',x.total+'<small>'+(x.manual?'Вручную':'Расписание')+'</small>',x.done,Math.max(x.total-x.done,0),x.percent+'%'+fbar(x.percent),fbtn('План','hours_'+x.c.id,'pencil')])))} </div>`
}
function facultyPlan(){
  const c=course(cid)||data.courses[0]
  if(!c)return heading('КТП')+empty('Нет дисциплин')
  const ls=flessons(c)
  return `<div class="fw">${heading('Календарно-тематический план',fcoursePick(c))}
    <section class="f-plan"><div class="between"><h2>${esc(c.name)} · ${group(c.gid)}</h2>${fbtn('Скачать CSV','exportPlan','download')}</div>
    <p>Проведено ${ls.filter(l=>l.closed).length} из ${ls.length} пар. Темы и задания синхронизированы с журналом.</p>
    ${ls.map((l,i)=>`<button class="f-step" data-act="faculty:topic_${l.id}"><span>${fshort(l.date)}<small>${l.time}</small></span>
    <i class="${l.closed?'complete':''}">${l.closed?icon('check'):i+1}</i><span>${esc(l.topic)}<small>${esc(l.kind)} · 2 ак. ч ${l.homework?' · '+esc(l.homework):''}</small></span>
    ${span(l.closed?'Проведено':l.date>data.today?'В плане':'Не заполнено',l.closed?'green':l.date>data.today?'blue':'orange')}${icon('pencil')}</button>`).join('')||empty('В расписании нет пар')}</section></div>`
}
const fSheetStatus=s=>span(s.status,s.status==='Утверждена'?'green':s.status==='Возвращена'?'orange':'blue')
function facultyExam(){
  const c=course(cid)||data.courses[0]
  if(!c)return heading('Аттестация')+empty('Нет дисциплин')
  const program=programsByGroup(c.gid)
  const top=heading('Аттестация',fcoursePick(c))
  if(!program)return top+empty('Деканату нужно заполнить программу группы')
  const term=fv.term||currentTerm(program),sheet=data.sheets.find(s=>s.term===term&&s.cid===c.id)
  const kind=sheet?.kind||'Экзамен'
  const sealed=sheet&&data.office.locked.some(x=>+x.ref===sheet.id)
  const locked=sealed||sheet?.status==='На проверке'
  const rows=fstudents(c.gid).map((s,i)=>{
    const score=sheet?.rows.find(r=>r.student===s.id)?.score
    const stats=fsummary([c],s.id)
    return [i+1,esc(s.name),stats.avg,stats.att,locked?esc(score||'—'):select('','result'+s.id,[['','—'],...scoreOptions(kind)],score,'aria-label="Итог · '+esc(s.name)+'" data-final')]
  })
  const fields=hidden('cid',c.id)+hidden('term',term)+hidden('version',sheet?.version||0)+
    '<div class="f-flex">'+select('Контроль','kind',['Экзамен','Зачёт','Дифф. зачёт','Практика'].map(v=>[v,v]),kind,'data-fselect="kind"')+
    input('Дата','date','date',sheet?.date||data.today,'max="'+data.today+'"')+'</div>'
  const marks=table(['№','Студент','Балл','Посещение','Итог'],rows)
  const send='<label class="f-send"><input type="checkbox" name="send">Передать заполненные строки в деканат на утверждение</label>'
  return `<div class="fw">${top}<section class="f-exam">
    <div class="between"><h2>Ведомость · ${group(c.gid)}</h2>${fselect('term','Семестр',termOptions(program.semesters),term)}${sealed?span('Закрыта'):sheet?fSheetStatus(sheet):span('Новая')}</div>
    <p>Балл и посещаемость по предмету показаны за всё время. Итог за семестр выставляет преподаватель. Запись в зачётку вносит деканат после проверки.</p>
    ${locked?'<b>'+esc(kind)+' · '+displayDate(sheet.date)+'</b>'+marks:form('facultySheet',fields+marks+send,'Сохранить ведомость')}</section></div>`
}
function deanInbox(){
  const sheets=data.sheets.filter(x=>x.status==='На проверке')
  return sheets.length?panel('Ведомости на проверке',sheets.map(s=>fbtn(course(s.cid).name+' · '+byId(data.groups,course(s.cid).gid).name+' · '+s.term+' сем.','decision_'+s.id,'file-check','row')).join('')):''
}
function fAnalyticsRows(){
  return (course(cid)?[course(cid)]:data.courses).flatMap(c=>fstudents(c.gid).map(s=>{
    const r=fsummary([c],s.id,fv.period)
    return [s.name,byId(data.groups,c.gid).name,c.name,r.marks.length,r.avg,r.att,r.miss]
  }))
}
function facultyStats(){
  const cs=course(cid)?[course(cid)]:data.courses
  const r=fsummary(cs,null,fv.period)
  const grades=r.marks.filter(m=>m.grade)
  const bars=[5,4,3,2].map(n=>{
    const count=grades.filter(m=>m.grade===n).length
    return '<div><b>'+count+'</b><i data-v="'+n+'" style="height:'+Math.max(3,grades.length?count/grades.length*150:0)+'px"></i>'+n+'</div>'
  }).join('')
  const compare=cs.map(c=>{
    const stats=fsummary([c],null,fv.period)
    return '<div class="f-compare"><span>'+esc(c.name)+' · '+group(c.gid)+'</span><b>'+stats.att+'</b>'+fbar(parseInt(stats.att)||0)+'</div>'
  }).join('')
  return `<div class="fw">${heading('Аналитика','<div class="f-flex">'+fcoursePick(course(cid),true)+journalMonthPicker(fv.period,'analytics')+fbtn('CSV','exportStats','download')+ficon('printer','print','Печать или сохранение в PDF')+'</div>')}
    <div class="f-columns"><section><div class="between"><h2>Распределение оценок</h2>${span('Балл · '+r.avg)}</div>
      <div class="f-chart">${bars}</div><div class="f-numbers">${fcount(r.done,'Проведено пар')}${fcount(grades.length,'Оценок')}${fcount(r.miss,'Пропусков')}</div></section>
      ${panel('Посещаемость',compare||empty(),span(r.att,'green'))}</div>
    ${fTrend(r)}
    ${panel('Результаты студентов',table(['Студент','Группа','Дисциплина','Отметки','Балл','Посещение','Пропуски'],fAnalyticsRows().map(r=>r.map(esc))))}</div>`
}
function facultyCard(){
  const p=facultyProfile(),cs=data.courses
  const info=(i,title,value)=>'<div class="f-detail">'+icon(i)+'<div><small>'+title+'</small>'+esc(value||'Не указано')+'</div></div>'
  const summary=fsummary(cs)
  return `<div class="fw">${heading('Мой профиль',fbtn('Редактировать','profile','pencil','primary'))}
    <div class="f-id"><span class="f-seal">${academyMark}<b>ИМСИТ</b></span><i>${initials(me.name)}</i><div><span class="f-over">ИМСИТ · ${esc(p.position||roles.teacher)}</span><h1>${esc(me.name)}</h1><p>${esc(p.department)}</p><small>ID профиля · ${String(me.id).padStart(5,'0')} · ${esc(me.login)}</small></div></div>
    <div class="f-numbers f-profile-stats">${fcount(fgroups().length,'Группы')}${fcount(fstudents().length,'Студенты')}${fcount(new Set(cs.map(c=>c.name)).size,'Дисциплины')}${fcount(summary.done*2,'Проведено часов')}</div>
    <div class="f-columns"><div>
      ${panel('О преподавателе','<p>'+esc(p.about||'Веду занятия по направлениям: '+([...new Set(cs.map(c=>c.name))].join(', ')||'пока нет назначений'))+'</p>'+info('graduation-cap','Образование и квалификация',p.education))}
      ${panel('Мои дисциплины',cs.map(c=>fbtn(c.name+' · '+byId(data.groups,c.gid).name,'course_'+c.id,'book-marked','row')).join('')||empty())}
    </div><div>
      ${panel('Контакты и консультации',info('mail','Рабочая почта',p.email)+info('map-pin','Кабинет',p.office)+info('clock','Часы консультаций',p.consultation)+'<small>'+(data.demo&&me.id===2&&!data.faculty?'Пример для демо-профиля. ':'')+'Эти сведения видны только вам.</small>')}
      ${panel('Настройки',info('palette','Оформление',accents[p.accent])+info('layout-dashboard','При входе',facultyTitle(p.start))+fbtn('Настроить','profile','settings-2')+(data.demo&&me.id<=4?'':fbtn('Пароль','password','lock-keyhole')))}
    </div></div></div>`
}
function bindFaculty(){
  if(page==='home'){
    fLive()
    deskClock=setInterval(fLive,1000)
  }
  document.querySelectorAll('[data-fselect],[data-change="analytics"]').forEach(x=>x.onchange=()=>{
    if(x.name==='kind'){
      document.querySelectorAll('[data-final]').forEach(s=>s.innerHTML=options([['','—'],...scoreOptions(x.value)],s.value))
      return
    }
    if(x.name==='subject'){cid=x.value;fv.term=0}
    if(x.name==='term')fv.term=Number(x.value)
    if(x.name==='analytics')fv.period=x.value
    render()
  })
  document.querySelectorAll('.fw table').forEach(t=>{
    const names=[...t.querySelectorAll('th')].map(th=>th.textContent)
    for(const row of t.querySelectorAll('tbody tr'))[...row.cells].forEach((td,i)=>td.dataset.label=names[i])
  })
  const send=$('.f-send input')
  if(send)send.onchange=()=>send.form.querySelector('.primary').textContent=send.checked?'Передать в деканат':'Сохранить ведомость'
}
function fEdit(){
  const p=facultyProfile()
  const field=(title,key,type='text')=>'<label>'+title+'<input maxlength="140" type="'+type+'" name="'+key+'" value="'+esc(p[key])+'"></label>'
  modal('Профиль преподавателя',form('facultyProfile','<div class="f-fields">'+field('Должность','position')+field('Подразделение','department')+field('Рабочая почта','email','email')+field('Кабинет','office')+field('Часы консультаций','consultation')+field('Квалификация','education')+
    select('Оформление','accent',Object.entries(accents),p.accent)+select('При входе','start',['home','schedule','journal'].map(k=>[k,facultyTitle(k)]),p.start)+'</div><label>О себе<textarea name="about" maxlength="600">'+esc(p.about)+'</textarea></label>','Сохранить профиль'))
}
function facultyAction(id){
  const [action,n]=id.split('_'),num=Number(n)
  if(action==='read'){
    const m=byId(data.materials,num)
    return modal(m.title,span(m.kind)+'<p>'+esc(m.body)+'</p>'+(me.role==='teacher'?fbtn('Скопировать в другую группу','copy_'+m.id,'copy'):''))
  }
  if(action==='decision'&&me.role==='dean'){
    const s=byId(data.sheets,num),c=course(s.cid)
    return modal('Ведомость № '+s.id,'<p>'+esc(c.name)+' · '+group(c.gid)+' · '+s.term+' семестр · '+esc(s.kind)+' · '+displayDate(s.date)+'</p>'+studentName(s.teacher)+
      table(['Студент','Итог','В зачётке'],s.rows.map(r=>[studentName(r.student),esc(r.score),esc(data.results.find(t=>t.cid===c.id&&t.student===r.student&&t.term===s.term)?.score||'—')]))+
      form('facultyDecision',hidden('id',s.id)+hidden('version',s.version)+select('Решение','decision',[['','Выберите'],['Утвердить','Утвердить и внести в зачётки'],['Вернуть','Вернуть на доработку']],'','required')+'<small>При утверждении указанные итоги заменят прежние результаты за этот семестр.</small>','Подтвердить решение'))
  }
  if(me.role!=='teacher')return
  const c=course(cid)||data.courses[0]
  switch(action){
    case 'profile':return fEdit()
    case 'password':return modal('Сменить пароль',form('password',input('Текущий пароль','current','password')+input('Новый пароль','pass','password','','minlength="10"'),'Сохранить пароль'))
    case 'next':case 'back':fv.day=offset(fv.day||data.today,action==='next'?7:-7);break
    case 'today':fv.day=data.today;break
    case 'date':fv.day=n;break
    case 'unfinished':return modal('Незаполненные пары',data.lessons.filter(l=>!l.closed&&l.date<=data.today).reverse().map(l=>button(fshort(l.date)+' · '+l.time+' · '+course(l.cid).name+' · '+byId(data.groups,course(l.cid).gid).name,'lesson:'+l.id,'book-open','row')).join('')||empty('Все пары заполнены'))
    case 'returned':return modal('На доработке',data.sheets.filter(s=>s.status==='Возвращена').map(s=>fbtn(course(s.cid).name+' · '+s.term+' семестр','sheet_'+s.id,'file-check','row')).join('')||empty('Нет возвращённых ведомостей'))
    case 'sheet':{
      const s=byId(data.sheets,num)
      page='exam';cid=String(s.cid);fv.term=s.term;break
    }
    case 'group':fv.group=num;break
    case 'groups':fv.group=0;break
    case 'student':{
      const s=byId(data.users,num)
      return modal(s.name,group(s.gid)+'<p>Результаты по вашим дисциплинам</p>'+table(['Предмет','Балл','Посещение','Пропуски'],fcourses(s.gid).map(c=>{
        const r=fsummary([c],s.id)
        return [fbtn(c.name,'journal_'+c.id,'','link'),r.avg,r.att,r.miss]
      }))+fbtn('Личные пометки','tags_'+num,'tag'))
    }
    case 'tags':cid=String(fcourses(byId(data.users,num).gid)[0].id);return tagEditor(num)
    case 'journal':resetJournal();page='journal';cid=n;break
    case 'queue':case 'courses':case 'course':page='tasks';cid=n||'';fv.tab=action;break
    case 'copy':{
      const m=byId(data.materials,num)
      const choices=coursePairs().filter(([key])=>key!==m.cid)
      if(!choices.length)return toast('Нет других дисциплин')
      return modal('Копия материала',form('facultyMaterial',select('Предмет и группа','cid',choices)+hidden('kind',m.kind)+input('Название','title','text',m.title)+'<label>Текст<textarea name="body" maxlength="6000" required>'+esc(m.body)+'</textarea></label>','Опубликовать копию'))
    }
    case 'material':
      if(!c)return toast('Нет назначенных дисциплин')
      return modal('Новый материал',form('facultyMaterial',select('Предмет и группа','cid',coursePairs(),cid)+select('Вид','kind',['Лекция','Практикум','Памятка'].map(t=>[t,t]))+input('Название','title')+area('Текст или ссылка','body',6000)+'<small>После публикации материал увидят студенты выбранной группы.</small>','Опубликовать'))
    case 'hours':{
      const subject=course(num)
      return modal(subject.name,form('facultyHours',hidden('cid',num)+input('План в академических часах','hours','number',hoursOf(subject).total||'','min="1" max="5000"')+'<small>Личный план по предмету для группы '+group(subject.gid)+'. Используется вместо суммы часов расписания.</small>','Сохранить план'))
    }
    case 'topic':{
      const l=byId(data.lessons,num)
      return modal(fdate(l.date)+' · '+l.time,form('facultyPlan',hidden('lid',num)+hidden('version',l.version)+input('Тема','topic','text',l.topic,'maxlength="300"')+'<label>Домашнее задание<textarea name="homework" maxlength="1500">'+esc(l.homework||'')+'</textarea></label><small>Изменения будут видны студентам в карточке пары.</small>','Обновить занятие'))
    }
    case 'print':return window.print()
    case 'exportStats':return downloadRows([['Студент','Группа','Дисциплина','Отметки','Баллы','Посещаемость','Пропуски'],...fAnalyticsRows()],'Аналитика-'+data.today)
    case 'exportHours':return downloadRows([['Дисциплина','Группа','План','Факт','Осталось'],...data.courses.map(c=>{
      const r=hoursOf(c)
      return [c.name,byId(data.groups,c.gid).name,r.total,r.done,Math.max(0,r.total-r.done)]
    })],'Нагрузка-'+data.today)
    case 'exportPlan':return downloadRows([['Предмет','Группа','Дата','Время','Вид','Тема','Часы','Задание','Проведено'],...flessons(c).map(l=>[c.name,byId(data.groups,c.gid).name,l.date,l.time,l.kind,l.topic,2,l.homework||'',l.closed?'Да':'Нет'])],'КТП-'+c.id)
  }
  dialog.close()
  render()
  window.scrollTo(0,0)
}

function fReview(t,sid){
  const lessons=flessons(course(t.cid)).filter(l=>{
    const m=markOf(l,sid)
    return l.date<=data.today&&m?.attendance==='П'&&!m.grade&&!extraFor(l.id,sid)?.credit
  })
  return select('Перенести оценку в журнал','transfer',[['','Только проверить работу'],...lessons.map(l=>[l.id+'-'+l.version,displayDate(l.date)+' · '+l.time+' · '+l.topic])])+
    '<small>Для переноса доступны занятия с присутствием и без оценки.</small>'
}

function fTrend(r){
  const days=[...new Set(r.lessons.filter(l=>r.marks.some(m=>m.lid===l.id&&m.grade)).map(l=>l.date))].slice(-12)
  if(days.length<2)return ''
  const points=days.map((d,i)=>{
    const ids=new Set(r.lessons.filter(l=>l.date===d).map(l=>l.id))
    const grades=r.marks.filter(m=>ids.has(m.lid)&&m.grade)
    const n=grades.reduce((sum,m)=>sum+m.grade,0)/grades.length
    return {x:38+820*i/(days.length-1),y:26+(5-n)*36,d:deskDate({date:d}),value:n.toFixed(2).replace('.',',')}
  })
  const line=points.map(t=>t.x+','+t.y).join(' ')
  return panel('Средний балл по дням','<small>Последние '+days.length+' учебных дней с числовыми оценками за выбранный период</small><div class="scroll"><svg class="f-trend" viewBox="0 0 900 174" role="img" aria-label="Динамика среднего балла">'+
    [26,62,98,134].map(y=>'<path d="M25 '+y+'H875" stroke="#e8eef9"/>').join('')+
    '<polygon points="38,134 '+line+' 858,134" fill="var(--pale)"/><polyline fill="none" stroke="var(--water)" stroke-width="3" points="'+line+'"/>'+
    points.map(t=>'<circle cx="'+t.x+'" cy="'+t.y+'" r="5" stroke="white" stroke-width="2" fill="var(--water)"/><text x="'+t.x+'" y="'+(t.y-12)+'">'+t.value+'</text><text x="'+t.x+'" y="158">'+t.d+'</text>').join('')+'</svg></div>')
}
