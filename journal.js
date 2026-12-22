const journalView={}

function resetJournal(){
  Object.assign(journalView,{staffMode:'grid',order:'name',search:'',lid:0,expanded:false,undo:null,filter:''})
  Object.assign(journalView,{courseId:0,tab:'history',month:'',mode:'subjects',turn:'open',query:'',grade:''})
}
resetJournal()

function makeupTicket(lid){
  return data.tickets.find(t=>t.lid===lid&&!['Отозвано','Отклонено'].includes(t.status))
}
function withinPeriod(date,period){
  if(period==='week'||period==='rolling'){
    return date<=data.today&&date>=offset(data.today,period==='week'?-6:-29)
  }
  return !period||date.startsWith(period)
}
function selectedMonth(date){
  return withinPeriod(date,journalView.month)
}
function journalLessons(){
  return data.lessons.filter(l=>l.date<=data.today&&selectedMonth(l.date)).reverse()
}
function journalMonthPicker(period=journalView.month,key='period'){
  const dates=data.lessons.filter(l=>l.date<=data.today).map(l=>l.date)
  if(me.role==='student'){
    dates.push(...data.results.map(r=>r.date),...data.tasks.map(t=>t.due))
  }
  const months=[...new Set(dates.map(d=>d.slice(0,7)))].sort().reverse()
  const labels=months.map(m=>{
    const title=displayDate(m+'-01',{month:'long',year:'numeric'})
    return [m,title[0].toUpperCase()+title.slice(1)]
  })
  const periods=[['','За всё время'],['week','За 7 дней'],['rolling','За 30 дней'],...labels]
  return select('',key,periods,period,'aria-label="Период" data-change="'+key+'"')
}
function subjectData(){
  const marks=new Map(data.marks.map(m=>[m.lid,m]))
  const grouped=new Map(data.courses.map(c=>[c.id,[]]))
  for(const l of journalLessons())grouped.get(l.cid).push({lesson:l,mark:marks.get(l.id)})
  return data.courses.map(c=>{
    const entries=grouped.get(c.id)
    const registered=entries.filter(x=>x.mark)
    const grades=registered.filter(x=>x.mark.grade)
    const missed=registered.filter(x=>x.mark.attendance!=='П')
    const [average,attendance]=performance(registered.map(x=>x.mark))
    const tasks=data.tasks.filter(t=>t.cid===c.id&&selectedMonth(t.due))
    const results=data.results.filter(r=>r.cid===c.id&&selectedMonth(r.date))
    return {c,entries,registered,grades,missed,average,attendance,tasks,results}
  })
}
function subjectIcon(c){
  const rules=[[/баз[ыа] данных/i,'database'],[/математ/i,'calculator'],[/алгоритм|программ/i,'code-xml'],
    [/язык/i,'languages'],[/сет[ие]/i,'network'],[/физик/i,'atom'],[/дизайн/i,'palette'],
    [/фотог/i,'camera'],[/истори/i,'landmark'],[/информат/i,'monitor']]
  const glyph=rules.find(([re])=>re.test(c.name))?.[1]||'book-open'
  return '<span class="subject-icon tone-'+(c.id-1)%6+'">'+icon(glyph)+'</span>'
}
function journalCover(){
  return `<div class="cover-stage">
    <button class="journal-cover" data-act="journalMode:subjects">
      <span class="cover-logo">${academyMark} ИМСИТ</span>
      <span class="cover-title">Учебный<br>журнал</span>
      <span class="cover-owner">${esc(me.name)}<br>${group(me.gid)}</span>
      <span class="cover-open">Открыть журнал ${icon('arrow-right')}</span>
    </button>
  </div>`
}
function subjectMenu(items,current){
  const rows=items.map(x=>`<button class="subject-row" aria-pressed="${x===current}" data-act="subject:${x.c.id}">
    ${subjectIcon(x.c)}<span class="subject-title">${esc(x.c.name)}<small>${x.attendance==='—'?'Нет отметок':'Посещение '+x.attendance}</small></span>
    <b title="Средний балл за пары">${x.average}</b></button>`).join('')
  return `<div class="journal-index">
    <div class="index-head"><h2>Предметы</h2><span>${items.length}</span></div>
    <label class="subject-search">${icon('search')}<input type="search" aria-label="Поиск предмета" placeholder="Найти предмет" value="${esc(journalView.query)}"></label>
    <div class="subject-list">${rows}</div>
    <small class="nothing-found" hidden>Предметов не найдено</small>
    <button class="close-book" data-act="journalMode:cover">${icon('book')}Закрыть журнал</button>
  </div>`
}
function journalMetrics(x){
  const visited=x.registered.length-x.missed.length
  const madeUp=x.missed.filter(({lesson})=>makeupTicket(lesson.id)?.status==='Исполнено').length
  const items=[
    ['Средний балл',x.average,'Оценок за пары · '+x.grades.length,'star','grades'],
    ['Посещаемость',x.attendance,'Посещено · '+visited+' из '+x.registered.length,'calendar-check','attendance'],
    ['Пропуски',x.missed.length,'Отработано · '+madeUp,'calendar-x','missed']
  ]
  return '<div class="journal-metrics">'+items.map(([name,value,hint,glyph,action])=>
    `<button data-act="journalTab:${action}"><span>${icon(glyph)}${name}</span><b>${value}</b><small>${hint}</small></button>`).join('')+'</div>'
}
function shortDay(date){
  return date.slice(8)+'.'+date.slice(5,7)
}
function gradeGraph(x){
  const points=x.grades.slice(0,10).reverse()
  if(!points.length){
    const text=x.registered.length?'За отмеченные занятия пока нет числовых оценок.':'За этот период ещё нет отметок в журнале.'
    return '<div class="no-grades">'+icon('chart-line')+text+'</div>'
  }
  const markers=points.map(({mark,lesson},i)=>({
    x:points.length===1?50:100*i/(points.length-1),
    y:(5-mark.grade)*30+5,grade:mark.grade,lesson
  }))
  const line=markers.map(m=>m.x+','+m.y).join(' ')
  const buttons=markers.map(({x,y,lesson,grade})=>{
    const title=esc(shortDay(lesson.date)+' · '+lesson.time+' · '+lesson.topic+' · Оценка '+grade)
    return `<button class="plot-mark grade-${grade}" data-act="lesson:${lesson.id}" style="left:${x}%;top:${y}%" title="${title}" aria-label="${title}">${grade}</button>
      <span class="plot-date" style="left:${x}%">${shortDay(lesson.date)}</span>`
  }).join('')
  return `<div class="chart-heading"><h3>Динамика оценок</h3>${x.grades.length>10?'<small>Последние 10 оценок</small>':''}</div>
  <div class="chart-scroll"><div class="grade-graph" style="min-width:${Math.max(1,points.length-1)*46}px">
    <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
      <defs><linearGradient id="chartFill" x1="0" x2="0" y1="0" y2="1"><stop stop-color="#4898ff" stop-opacity=".24"/><stop offset="1" stop-color="#4898ff" stop-opacity=".02"/></linearGradient></defs>
      ${markers.length>1?'<polygon points="0,100 '+line+' 100,100" fill="url(#chartFill)"/><polyline points="'+line+'" fill="none" stroke="#4689ed" stroke-width="2.5" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>':''}
    </svg>${buttons}
  </div></div>`
}
function gradeIndicator(m){
  if(!m)return span('Не заполнено','gray')
  if(m.attendance!=='П')return span(m.attendance==='Н'?'Пропуск':'Уваж.','orange')
  const ex=extraFor(m.lid,m.student)
  if(ex?.credit)return span(ex.credit==='ЗЧ'?'Зачёт':'Незачёт',ex.credit==='ЗЧ'?'green':'orange')
  if(!m.grade)return span(ex?.late?'Опоздал':'Был','green')
  return '<b class="grade-square grade-'+m.grade+'">'+m.grade+'</b>'
}
function studentLessonRow({lesson:l,mark:m},withCourse=false){
  const ticket=m&&m.attendance!=='П'?makeupTicket(l.id):null
  const status=ticket?.status==='Исполнено'?'Отработано':ticket?.status
  const title=withCourse?course(l.cid).name:l.topic
  return `<button class="journal-row" data-act="lesson:${l.id}">
    <span class="journal-date">${shortDay(l.date)}<small>${l.time}</small></span>
    <span class="journal-topic">${esc(title)}<small>${esc(l.kind)} · ${esc(withCourse?l.topic:'ауд. '+l.room)}${status?' · '+esc(status):''}</small></span>
    ${extraFor(l.id,me.id)?.comment?icon('message-square-text'):''}${gradeIndicator(m)}${icon('chevron-right')}</button>`
}
function gradeBreakdown(x){
  const filters=[['','Все',x.grades.length],...[5,4,3,2].map(value=>[
    String(value),String(value),x.grades.filter(entry=>entry.mark.grade===value).length
  ])]
  return '<div class="grade-counts">'+filters.map(([grade,label,count])=>
    '<button aria-pressed="'+(journalView.grade===grade)+'" data-act="gradeFilter:'+grade+'">'+label+' <span>× '+count+'</span></button>').join('')+'</div>'
}
function journalTabs(x){
  const tabs=[['history','Занятия'],['grades','Оценки'],['missed','Пропуски'],['tasks','Задания'],['results','Итоги']]
  const active=journalView.tab
  let body
  if(active==='tasks'){
    const done=x.tasks.filter(t=>data.answers.some(a=>a.tid===t.id)).length
    body='<small>Сдано · '+done+' из '+x.tasks.length+' по сроку сдачи</small>'+taskList(x.tasks)
  }else if(active==='results'){
    body=x.results.map(r=>'<button class="journal-row" data-act="book:'+r.term+'"><span class="journal-topic">'+r.term+' семестр · '+esc(r.kind)+'<small>'+displayDate(r.date,{day:'numeric',month:'long',year:'numeric'})+'</small></span>'+span(r.score,isPassed(r)?'green':'orange')+icon('chevron-right')+'</button>').join('')||empty('Итоги аттестации пока не внесены')
  }else{
    const grades=x.grades.filter(entry=>!journalView.grade||String(entry.mark.grade)===journalView.grade)
    const list=active==='grades'?grades:active==='missed'?x.missed:x.entries
    const hint=active==='missed'?'Пропусков нет':active==='grades'?'Нет оценок за пары':'Занятий за этот период нет'
    body=list.map(row=>studentLessonRow(row)).join('')||empty(hint)
    if(active==='grades'&&x.grades.length)body=gradeBreakdown(x)+body
  }
  const nav=tabs.map(([key,label])=>'<button aria-pressed="'+(key===active)+'" data-act="journalTab:'+key+'">'+label+'</button>').join('')
  return '<div class="journal-tabs">'+nav+'</div><div class="journal-history">'+body+'</div>'
}
function attendanceDetails(){
  const x=subjectData().find(item=>item.c.id===journalView.courseId)
  const kinds=[...new Set(x.registered.map(row=>row.lesson.kind))]
  const rows=kinds.map(k=>{
    const marks=x.registered.filter(row=>row.lesson.kind===k).map(row=>row.mark)
    const [avg,pct,missed]=performance(marks)
    return [esc(k),marks.length-missed+' из '+marks.length,pct,avg]
  })
  modal(x.c.name,table(['Занятия','Посещено','Доля','Ср. балл'],rows)+'<p>Учитываются пары с отметкой преподавателя. Отработка закрывает задолженность, а исходная отметка о пропуске сохраняется.</p>')
}
function studentJournal(){
  const items=subjectData()
  if(!items.length)return empty('Группе ещё не назначили дисциплины')
  const current=items.find(x=>x.c.id===journalView.courseId)||items[0]
  journalView.courseId=current.c.id
  const index=items.indexOf(current)
  const adjacent=delta=>items[(index+delta+items.length)%items.length].c.id
  const arrows=items.length>1?btnIcon('chevron-left','subject:'+adjacent(-1),'Предыдущий предмет')+btnIcon('chevron-right','subject:'+adjacent(1),'Следующий предмет'):''
  const pick=select('','subject',items.map(x=>[x.c.id,x.c.name]),current.c.id,'aria-label="Выбрать предмет" data-change="subject"')
  return `<div class="journal-binding ${journalView.turn}">
    ${subjectMenu(items,current)}
    <div class="journal-rings" aria-hidden="true"></div>
    <div class="journal-sheet">
      <div class="mobile-subject">${pick}${btnIcon('book','journalMode:cover','Закрыть журнал')}</div>
      <div class="sheet-heading">
        <div><h2>${esc(current.c.name)}</h2><small>${icon('user-round')}${studentName(current.c.teacher)} · ${group(current.c.gid)}</small></div>
        <div class="turn-buttons">${arrows}</div>
      </div>
      ${journalMetrics(current)}
      ${gradeGraph(current)}
      ${journalTabs(current)}
    </div>
  </div>`
}

function staffGrid(c,list){
  const students=data.users.filter(x=>x.gid===c.gid)
  const marks=new Map(data.marks.map(m=>[m.student+'-'+m.lid,m]))
  const headers=list.map(l=>'<th scope="col"><button data-act="lesson:'+l.id+'" title="'+esc(l.topic)+'">'+shortDay(l.date)+'<small>'+l.time+'</small></button></th>').join('')
  const rows=students.map(s=>{
    const row=list.map(l=>marks.get(s.id+'-'+l.id))
    const [avg,pct]=performance(row.filter(Boolean))
    const cells=row.map((m,i)=>{
      const label=m?.grade||({П:'Был',Н:'НБ',У:'Ув.'})[m?.attendance]||'—'
      const day=list[i]
      const title=esc(s.name+' · '+shortDay(day.date)+' · '+day.topic)
      return '<td><button class="grade-square grade-'+(m?.grade||m?.attendance||'none')+'" data-act="lesson:'+day.id+'" title="'+title+'" aria-label="'+title+' · '+label+'">'+label+'</button></td>'
    }).join('')
    return '<tr><th scope="row">'+esc(s.name)+'</th><td>'+avg+'</td><td>'+pct+'</td>'+cells+'</tr>'
  })
  const matrix='<div class="scroll"><table class="subject-grid"><thead><tr><th>Ученик</th><th>Ср. балл</th><th>Посещение</th>'+headers+'</tr></thead><tbody>'+rows.join('')+'</tbody></table></div>'
  return panel(c.name+' · '+group(c.gid),students.length&&list.length?matrix:empty('Нет учеников или занятий за период'))
}
function staffJournal(){
  const list=journalLessons().filter(matches)
  const rows=list.map(l=>{
    const c=course(l.cid)
    return [displayDate(l.date)+'<small>'+l.time+'</small>',esc(c.name)+'<small>'+esc(l.topic)+'</small>',group(c.gid),l.closed?span('Проведено','green'):span('Не заполнено','orange'),btnIcon('arrow-up-right','lesson:'+l.id,'Открыть занятие')]
  })
  const filters='<div class="journal-controls">'+coursesSelect()+journalMonthPicker()+'</div>'
  const matrix=course(cid)?staffGrid(course(cid),list):''
  return heading('Журнал',filters)+matrix+panel('Занятия',table(['Дата','Дисциплина','Группа','Состояние',''],rows))
}
function journal(){
  if(me.role==='teacher')return teacherJournal()
  if(me.role!=='student')return staffJournal()
  if(journalView.mode==='cover')return journalCover()
  const bySubject=journalView.mode==='subjects'
  const controls='<div class="journal-controls">'+journalMonthPicker()+
    button(bySubject?'Все занятия':'По предметам',bySubject?'journalMode:all':'journalMode:subjects',bySubject?'list':'book-open','soft')+'</div>'
  const body=bySubject?studentJournal():panel('Все занятия',journalLessons().map(l=>studentLessonRow({lesson:l,mark:markOf(l,me.id)},true)).join('')||empty())
  return heading('Мой журнал',controls)+body
}
function filterSubjects(){
  const query=journalView.query.trim().toLocaleLowerCase('ru')
  const rows=document.querySelectorAll('.subject-row')
  for(const row of rows)row.hidden=!row.querySelector('.subject-title').firstChild.textContent.toLocaleLowerCase('ru').includes(query)
  $('.nothing-found').hidden=Array.from(rows).some(row=>!row.hidden)
}
function activateJournal(){
  if(me.role==='teacher')return bindTeacherJournal()
  journalView.turn=''
  const search=$('.subject-search input')
  if(!search)return
  search.addEventListener('input',()=>{
    journalView.query=search.value
    filterSubjects()
  })
  filterSubjects()
  const selected=$('.subject-row[aria-pressed=true]')
  if(selected&&!selected.hidden){
    const list=$('.subject-list')
    list.scrollTop=selected.offsetTop-list.clientHeight/2+selected.offsetHeight/2
  }
  const activeTab=$('.journal-tabs [aria-pressed=true]')
  if(activeTab)activeTab.parentElement.scrollLeft=activeTab.offsetLeft-activeTab.parentElement.clientWidth/2+activeTab.offsetWidth/2
  const graph=$('.chart-scroll')
  if(graph)graph.scrollLeft=graph.scrollWidth
}
function chooseSubject(id){
  if(page!=='journal'){
    resetJournal()
    page='journal'
    dialog.close()
    window.scrollTo(0,0)
  }
  Object.assign(journalView,{courseId:Number(id),query:'',grade:'',mode:'subjects',turn:'turn-page',tab:'history'})
  render()
}
function journalChange(x){
  if(x.dataset.change==='subject'){chooseSubject(x.value);return true}
  if(x.dataset.change!=='period')return false
  journalView.grade=''
  journalView.month=x.value
  render()
  return true
}
function journalAction(action,id){
  switch(action){
    case 'teach':teacherAction(id);return true
    case 'subject':chooseSubject(id);return true
    case 'journalMode':
      journalView.mode=id
      journalView.turn='open'
      break
    case 'gradeFilter':journalView.grade=id;break
    case 'journalTab':
      if(id==='attendance'){attendanceDetails();return true}
      journalView.grade=''
      journalView.tab=id
      break
    default:return false
  }
  render()
  return true
}