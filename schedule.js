const calendarView={mode:'week',group:'',teacher:'',kind:''}
const classTypes=['Лекция','Практика','Лабораторная','Семинар','Экзамен']
const typeColor=kind=>['blue','green','purple','amber','rose'][classTypes.indexOf(kind)]||'blue'
function clearScheduleFilters(){
  calendarView.group=calendarView.teacher=calendarView.kind=cid=''
}
function resetSchedule(mode='week'){
  clearScheduleFilters()
  calendarView.mode=mode
}
function endTime(time){
  return new Date(Date.parse('2000-01-01T'+time+'Z')+5400000).toISOString().slice(11,16)
}
function datesOfWeek(){
  const start=offset(selectedDate,-((new Date(selectedDate+'T12:00').getDay()+6)%7))
  return Array.from({length:7},(_,i)=>offset(start,i))
}
function dateRange(days){
  const first=days[0],last=days[6]
  if(first.slice(0,7)===last.slice(0,7))return Number(first.slice(-2))+'–'+displayDate(last)+', '+last.slice(0,4)
  const left=displayDate(first)+(first.slice(0,4)===last.slice(0,4)?'':', '+first.slice(0,4))
  return left+' — '+displayDate(last)+', '+last.slice(0,4)
}
function scheduleCourses(){
  return data.courses.filter(c=>(!calendarView.group||c.gid===Number(calendarView.group))&&
    (!calendarView.teacher||c.teacher===Number(calendarView.teacher)))
}
function scheduleCourseField(){
  const list=scheduleCourses()
  const pairs=coursePairs().filter(([id])=>!list.length||list.some(c=>c.id===id))
  return select('Дисциплина и группа','cid',pairs,cid,'required')
}
function weekLessons(days){
  const ids=new Set(scheduleCourses().map(c=>c.id))
  return data.lessons.filter(l=>days.includes(l.date)&&ids.has(l.cid)&&matches(l)&&(!calendarView.kind||l.kind===calendarView.kind))
}
function timetableFilters(){
  const dropdown=(key,caption,list,current)=>select('',key,[['',caption],...list],current,
    'aria-label="'+caption+'" data-change="'+key+'"')
  let html=''
  if(me.role!=='student')html+=dropdown('group','Все группы',groupPairs(),calendarView.group)
  if(me.role==='dean'){
    const teachers=data.users.filter(x=>x.role==='teacher').map(x=>[x.id,x.name])
    html+=dropdown('teacher','Все преподаватели',teachers,calendarView.teacher)
  }
  const pairs=scheduleCourses().map(c=>[c.id,c.name+(me.role==='student'||calendarView.group?'':' · '+byId(data.groups,c.gid).name)])
  html+=dropdown('course','Все дисциплины',pairs,cid)
  const kinds=new Set([...classTypes,...data.lessons.map(l=>l.kind)])
  html+=dropdown('kind','Все виды занятий',[...kinds].map(x=>[x,x]),calendarView.kind)
  if(cid||calendarView.group||calendarView.teacher||calendarView.kind)html+=button('Сбросить','clearFilters','x','link')
  return html
}
function scheduleChange(x){
  if(page!=='schedule'||!x.dataset.change||x.closest('dialog'))return false
  const key=x.dataset.change
  if(!['group','teacher','kind'].includes(key))return false
  calendarView[key]=x.value
  if(key!=='kind')cid=''
  render()
  return true
}
function timetableLesson(l,expanded=false){
  const c=course(l.cid),teacher=byId(data.users,c.teacher)
  const person=teacher?.name||'—'
  const details=me.role==='teacher'?group(c.gid):esc(person)+(me.role==='dean'?' · '+group(c.gid):'')
  const description=[c.name,l.topic,person,'Ауд. '+l.room].join(' · ')
  return `<button class="class-card type-${typeColor(l.kind)}" data-act="lesson:${l.id}" title="${esc(description)}">
    <span class="class-type">${esc(l.kind)}</span>
    <strong>${esc(c.name)}</strong>
    ${expanded?'<span class="topic">'+esc(l.topic)+'</span>':''}
    <span class="instructor">${details}</span>
    <span class="room">${icon('map-pin')}Ауд. ${esc(l.room)}</span>
    ${expanded?icon('chevron-right'):''}
  </button>`
}
function weeklyTable(days,list){
  const slots=[...new Set(list.map(l=>l.time))].sort()
  if(!slots.length)slots.push(...data.bellTimes)
  const columns=days.map(date=>({date,items:list.filter(l=>l.date===date)}))
  const vacantDay=items=>!items.length&&me.role!=='dean'
  const headers=columns.map(({date,items})=>{
    const today=date===data.today
    return `<th scope="col" data-date="${date}" class="${today?'is-today':''}">
      <button data-act="day:${date}" aria-label="Открыть ${displayDate(date)}, занятий: ${items.length}">
        <span>${displayDate(date,{weekday:'short'})}</span><b>${Number(date.slice(8))}</b>
      </button></th>`
  })
  const rows=slots.map((time,i)=>{
    const index=data.bellTimes.indexOf(time)
    const cells=columns.map(({date,items})=>{
      const lessons=items.filter(l=>l.time===time)
      if(vacantDay(items)&&i>0)return ''
      let content
      if(lessons.length)content=lessons.map(l=>timetableLesson(l)).join('')
      else if(me.role==='dean')content='<button class="slot-add" data-act="slot:'+date+'_'+time.replace(':','')+'" aria-label="Добавить пару, '+displayDate(date)+' в '+time+'">'+icon('plus')+'</button>'
      else content=items.length?'<span class="dash">—</span>':'<div class="rest-day">'+icon('coffee')+'<span>Нет пар</span></div>'
      return '<td class="'+(date===data.today?'is-today ':'')+(!items.length?'vacant':'')+'"'+(vacantDay(items)?' rowspan="'+slots.length+'"':'')+'>'+content+'</td>'
    })
    return '<tr><th scope="row"><small>'+(index<0?'Пара':index+1+' пара')+'</small><b>'+time+'</b><span>'+endTime(time)+'</span></th>'+cells.join('')+'</tr>'
  })
  const compact=columns.some(x=>x.items.length)&&columns.filter(x=>!x.items.length).length<=2
  const jump=days.map(d=>'<button data-act="jump:'+d+'" aria-label="Прокрутить к '+displayDate(d)+'" class="'+(d===selectedDate?'focus-day':'')+'">'+displayDate(d,{weekday:'short'})+'</button>').join('')
  return `<div class="jump-days">${jump}</div><div class="week-scroll" tabindex="0" aria-label="Расписание на неделю">
    <table class="week-grid" aria-label="${dateRange(days)}">
      <colgroup><col class="hour-col">${columns.map(c=>'<col class="'+(compact&&!c.items.length?'rest-col':'')+'">').join('')}</colgroup>
      <thead><tr><th scope="col">${icon('clock-3')}Время</th>${headers.join('')}</tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>`
}
function dailyTimeline(days,list){
  const strip=days.map(date=>{
    const n=list.filter(l=>l.date===date).length
    return '<button class="'+(date===selectedDate?'chosen':'')+'" data-act="day:'+date+'">'+displayDate(date,{weekday:'short'})+'<b>'+Number(date.slice(-2))+'</b><span>'+n+'</span></button>'
  }).join('')
  const dayList=list.filter(l=>l.date===selectedDate)
  const timeline=dayList.map(l=>'<div class="event"><div class="event-time">'+l.time+'<small>'+endTime(l.time)+'</small></div>'+timetableLesson(l,true)+'</div>').join('')
  return '<div class="day-strip">'+strip+'</div><div class="timeline">'+(timeline||empty('На этот день занятий нет'))+'</div>'
}
async function findSchedule(){
  const actor=me.id
  let date=selectedDate,kind='group',query=''
  modal('Найти расписание','<div class="lookup timetable">Загрузка…</div>')
  const box=dialog.querySelector('.lookup')
  const active=()=>dialog.open&&box.isConnected&&me?.id===actor
  let directory
  try{directory=await request({action:'scheduleDirectory',actor})}
  catch(e){if(active())box.textContent=e.message;return}
  if(!active())return
  const normalize=s=>s.toLowerCase().replaceAll('ё','е').replace(/[\s.\-–—]/g,'')
  function choose(){
    const groups=kind==='group'
    const hint=groups?'Название группы':'Фамилия или имя преподавателя'
    box.innerHTML=`<div class="view-tabs">
      <button data-kind="group" aria-pressed="${groups}" class="${groups?'selected':''}">${icon('users')}Группа</button>
      <button data-kind="teacher" aria-pressed="${!groups}" class="${groups?'':'selected'}">${icon('user-round')}Преподаватель</button>
      </div><input type="search" autocomplete="off" aria-label="${hint}" placeholder="${hint}" value="${esc(query)}">
      <div class="lookup-list" aria-live="polite"></div>`
    const input=box.querySelector('input'),list=box.querySelector('.lookup-list')
    function filterList(){
      query=input.value
      const prefix=normalize(query)
      list.hidden=!prefix
      if(!prefix){
        list.replaceChildren()
        icons()
        return
      }
      const parts=query.trim().split(/\s+/).map(normalize).filter(Boolean)
      const items=directory[kind].filter(x=>{
        if(groups){
          const short=x.name.replace(/^\d{2}-[^-]+-/,'')
          return normalize(x.name).startsWith(prefix)||normalize(short).startsWith(prefix)
        }
        const words=x.name.trim().split(/\s+/).map(normalize)
        return parts.every(part=>words.some(word=>word.startsWith(part)))
      })
      list.innerHTML=items.map(x=>`<button data-target="${x.id}">
        ${esc(x.name)}${(groups?x.id===me.gid:x.id===actor)?span(groups?'Моя группа':'Я'):''}
        ${icon('chevron-right')}</button>`).join('')||empty('Совпадений нет')
      icons()
    }
    input.oninput=filterList
    input.onkeydown=e=>{if(e.key==='Enter')list.querySelector('button')?.click()}
    box.querySelectorAll('.view-tabs button').forEach(b=>{
      b.onclick=()=>{kind=b.dataset.kind;query='';choose()}
    })
    list.onclick=e=>{
      const target=e.target.closest('[data-target]')
      if(target)showDay(byId(directory[kind],target.dataset.target))
    }
    filterList()
    input.focus()
  }
  function showDay(target){
    box.innerHTML=`<div class="lookup-person">${icon(kind==='group'?'users':'user-round')}
      <strong>${esc(target.name)}</strong><button class="link" data-back>Изменить</button></div>
      <div class="date-switch">
      <button class="icon" aria-label="Предыдущий день" data-step="-1">${icon('chevron-left')}</button>
      <label class="period"><span></span>${icon('chevron-down')}<input type="date" aria-label="Дата занятий" min="0001-01-01" max="9999-12-31"></label>
      <button class="icon" aria-label="Следующий день" data-step="1">${icon('chevron-right')}</button>
      <button class="soft" data-step="0">Сегодня</button></div>
      <div class="lookup-events" aria-live="polite"></div>
      ${button('Вернуться к расписанию','close','arrow-left','soft')}`
    const events=box.querySelector('.lookup-events'),input=box.querySelector('input')
    box.querySelector('[data-back]').onclick=choose
    let revision=0
    async function loadDay(next){
      if(!next||next.length!==10||next<'0001-01-01'){input.value=date;return}
      const current=++revision
      date=input.value=next
      box.querySelector('.period span').textContent=displayDate(date,{weekday:'short',day:'numeric',month:'short',year:'numeric'})
      events.textContent='Загрузка…'
      try{
        const rows=await request({action:'scheduleDay',actor,kind,id:target.id,date})
        if(!active()||!events.isConnected||current!==revision)return
        events.innerHTML=rows.map(l=>`<div class="event">
          <div class="event-time">${esc(l.time)}<small>${endTime(l.time)}</small></div>
          <div class="class-card type-${typeColor(l.kind)}">
            <span class="class-type">${esc(l.kind)}</span><strong>${esc(l.name)}</strong>
            <span class="topic">${esc(kind==='group'?l.teacher:'Группа '+l.team)}</span>
            <span class="room">${icon('map-pin')}Ауд. ${esc(l.room)}</span>
          </div></div>`).join('')||empty('На этот день занятий нет')
        icons()
      }catch(e){if(current===revision)events.textContent=e.message}
    }
    input.onchange=()=>loadDay(input.value)
    box.querySelectorAll('[data-step]').forEach(b=>b.onclick=()=>{
      const step=Number(b.dataset.step)
      loadDay(step?offset(date,step):data.today)
    })
    icons()
    loadDay(date)
  }
  choose()
}
function schedule(){
  const days=datesOfWeek(),list=weekLessons(days),weekly=calendarView.mode==='week'
  const shown=weekly?list:list.filter(l=>l.date===selectedDate)
  const dayCount=new Set(list.map(l=>l.date)).size
  const dayTitle=displayDate(selectedDate,{weekday:'long',day:'numeric',month:'long',year:'numeric'})
  const title=weekly?dateRange(days):dayTitle[0].toUpperCase()+dayTitle.slice(1)
  const navigate=weekly?7:1
  const tabs='<div class="view-tabs">'+button('Неделя','mode:week','table-2',weekly?'selected':'')+button('День','mode:day','list',weekly?'':'selected')+'</div>'
  const actions='<div class="schedule-actions">'+button('Найти','findSchedule','search',me.role==='dean'?'soft':'primary')+btnIcon('printer','printSchedule','Печать расписания')+
    button('В календарь','scheduleExport','calendar-plus','soft')+
    (me.role==='dean'?button('Добавить пару','newLesson','plus'):'')+'</div>'
  const stats='<div class="schedule-counts"><span>'+icon('book-open')+'Занятий <b>'+shown.length+'</b></span><span>'+icon('clock-3')+'Ак. часов <b>'+shown.length*2+'</b></span>'+
    (weekly?'<span>'+icon('calendar-days')+'Учебных дней <b>'+dayCount+'</b></span>':'')+'</div>'
  return `<div class="timetable">${heading('Расписание',actions)}
    <section>
      <div class="schedule-tools">
        <div class="date-switch">
          ${btnIcon('chevron-left','week:-'+navigate,weekly?'Предыдущая неделя':'Предыдущий день')}
          <label class="period">${title}${icon('chevron-down')}<input type="date" data-change="date" value="${selectedDate}" aria-label="Перейти к дате"></label>
          ${btnIcon('chevron-right','week:'+navigate,weekly?'Следующая неделя':'Следующий день')}
          ${button('Сегодня','today','','soft')}
        </div>${tabs}
      </div>
      <div class="filter-line">${me.gid?'<span class="group-pill">'+icon('users')+group(me.gid)+'</span>':''}${timetableFilters()}${stats}</div>
      <div class="print-caption">ИМСИТ · ${me.gid?group(me.gid):esc(me.name)} · ${esc(title)}</div>
      ${weekly?weeklyTable(days,list):dailyTimeline(days,list)}
    </section>
  </div>`
}
function positionTimetable(){
  const scroller=$('.week-scroll')
  if(!scroller)return
  const current=scroller.querySelector('[data-date="'+selectedDate+'"]')
  if(current&&scroller.scrollWidth>scroller.clientWidth){
    if(scroller.dataset.ready){scroller.scrollLeft=current.offsetLeft-scroller.querySelector('th').offsetWidth;return}
    scroller.dataset.ready='true'
    const pinned=scroller.querySelector('th').offsetWidth
    const columns=scroller.querySelectorAll('th[data-date]')
    const buttons=document.querySelectorAll('.jump-days button')
    function markVisibleDays(){
      columns.forEach((column,i)=>{
        const middle=column.offsetLeft+column.offsetWidth/2-scroller.scrollLeft
        buttons[i].classList.toggle('focus-day',middle>=pinned&&middle<scroller.clientWidth)
      })
    }
    scroller.scrollLeft=current.offsetLeft-pinned
    markVisibleDays()
    scroller.addEventListener('scroll',markVisibleDays,{passive:true})
  }
}
function scheduleAction(action,id){
  switch(action){
    case 'findSchedule':findSchedule();return true
    case 'jump':selectedDate=id;positionTimetable();return true
    case 'clearFilters':clearScheduleFilters();break
    case 'mode':calendarView.mode=id;break
    case 'printSchedule':window.print();return true
    case 'scheduleExport':{
      const days=calendarView.mode==='week'?datesOfWeek():[selectedDate]
      const list=weekLessons(days)
      if(list.length)calendarFile(list,days[0])
      else toast('Нет занятий для экспорта')
      return true
    }
    case 'slot':{
      const [date,t]=id.split('_')
      newRecord('newLesson',t.slice(0,2)+':'+t.slice(2))
      dialog.querySelector('[name=date]').value=date
      return true
    }
    default:return false
  }
  render()
  return true
}
