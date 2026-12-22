const progressView={}
const gradeColors={5:'#11aa8a',4:'#2878ec',3:'#f5af39',2:'#ed6380'}
function resetProgress(){
  Object.assign(progressView,{period:'',metric:'grades',sort:'average',subject:''})
}
resetProgress()

function summarizeProgress(entries,tasks){
  const marks=entries.map(e=>e.mark)
  const grades=marks.filter(m=>m.grade!==null)
  const missed=entries.filter(e=>e.mark.attendance!=='П')
  const pending=missed.filter(e=>makeupTicket(e.lesson.id)?.status!=='Исполнено')
  const submitted=tasks.filter(t=>data.answers.some(a=>a.tid===t.id))
  const [average,attendance]=performance(marks)
  const attended=entries.length-missed.length
  const mean=grades.length?grades.reduce((sum,m)=>sum+m.grade,0)/grades.length:null
  const rate=entries.length?100*attended/entries.length:null
  return {entries,grades,missed,pending,attended,average,attendance,mean,rate,tasks,submitted}
}
function progressData(){
  const period=progressView.period
  const courses=data.courses.filter(c=>!progressView.subject||c.id===Number(progressView.subject))
  const marks=new Map(data.marks.filter(m=>m.student===me.id).map(m=>[m.lid,m]))
  const grouped=new Map(courses.map(c=>[c.id,[]]))
  const entries=[]
  for(const lesson of data.lessons){
    const mark=marks.get(lesson.id)
    if(!mark||!lesson.closed||!grouped.has(lesson.cid)||!withinPeriod(lesson.date,period))continue
    const item={lesson,mark}
    grouped.get(lesson.cid).push(item)
    entries.push(item)
  }
  const tasks=data.tasks.filter(t=>grouped.has(t.cid)&&withinPeriod(t.due,period))
  const subjects=courses.map(c=>({course:c,...summarizeProgress(grouped.get(c.id),tasks.filter(t=>t.cid===c.id))}))
  return {...summarizeProgress(entries,tasks),subjects}
}
function progressCards(s){
  const cards=[
    ['Средний балл',s.average,'Оценок за пары · '+s.grades.length,'star','marks'],
    ['Посещаемость',s.attendance,'Посещено · '+s.attended+' из '+s.entries.length,'calendar-check','attendance'],
    ['Пропуски',s.missed.length,'Без отработки · '+s.pending.length,'calendar-x','missed'],
    ['Сдано заданий',s.submitted.length+' / '+s.tasks.length,'По сроку сдачи','notebook-pen','tasks']
  ]
  return '<div class="progress-kpis">'+cards.map(([title,value,detail,glyph,key])=>
    `<button data-act="progressList:${key}"><span>${icon(glyph)}${title}</span><b>${value}</b><small>${detail}</small></button>`
  ).join('')+'</div>'
}
// Короткие интервалы показываем по учебным дням, длинные объединяем по неделям или месяцам.
function progressSeries(entries){
  const attendance=progressView.metric==='attendance'
  const source=attendance?entries:entries.filter(e=>e.mark.grade!==null)
  const groups=new Map()
  const dayCount=new Set(source.map(e=>e.lesson.date)).size
  const spanDays=source.length?(Date.parse(source.at(-1).lesson.date)-Date.parse(source[0].lesson.date))/86400000:0
  const interval=dayCount<=14?'day':spanDays<90?'week':spanDays<390?'month':'year'
  for(const entry of source){
    const date=entry.lesson.date
    let key=date
    if(interval==='week')key=offset(date,-((new Date(date+'T12:00').getDay()+6)%7))
    if(interval==='month')key=date.slice(0,7)+'-01'
    if(interval==='year')key=date.slice(0,4)+'-01-01'
    if(!groups.has(key))groups.set(key,[])
    groups.get(key).push(entry)
  }
  const points=Array.from(groups,([key,rows])=>{
    const v=summarizeProgress(rows,[])
    let label=interval==='month'?key.slice(5,7)+'.'+key.slice(2,4):shortDay(key)
    if(interval==='year')label=key.slice(0,4)
    let dateLabel=displayDate(key,{day:'numeric',month:'long',year:'numeric'})
    if(interval==='month')dateLabel=displayDate(key,{month:'long',year:'numeric'})
    if(interval==='year')dateLabel=label+' г.'
    if(interval==='week')dateLabel='Неделя с '+dateLabel
    return {key,label,dateLabel,rows,value:attendance?v.rate:v.mean,text:attendance?v.attendance:v.average}
  })
  return {interval,points}
}
function progressChart(s){
  const attendance=progressView.metric==='attendance'
  const {points,interval}=progressSeries(s.entries)
  const switches=[['grades','Балл'],['attendance','Посещение']].map(([key,title])=>
    '<button data-act="progressMetric:'+key+'" aria-pressed="'+(key===progressView.metric)+'">'+title+'</button>').join('')
  const header='<div class="between"><h2>Динамика</h2><div class="metric-switch">'+switches+'</div></div>'
  if(!points.length)return '<section class="progress-chart">'+header+empty(attendance?'Пока нет отметок посещения':'Нет оценок за пары')+'</section>'
  const labels=attendance?['100%','75%','50%','25%','0%']:['5','4','3','2']
  const unit={day:'по дням',week:'по неделям',month:'по месяцам',year:'по годам'}[interval]
  const coords=points.map((p,i)=>({
    ...p,x:points.length===1?50:i*100/(points.length-1),
    y:attendance?100-p.value:(5-p.value)*100/3
  }))
  const line=coords.map(p=>p.x+','+p.y).join(' ')
  const dots=coords.map((p,i)=>{
    const tooltip=p.dateLabel+' · '+p.text
    return `<button class="trend-dot" data-act="progressPoint:${i}" style="left:${p.x}%;top:${p.y}%" aria-label="${esc(tooltip)}">
      <span class="${p.x<25?'near-left':p.x>75?'near-right':''}">${esc(tooltip)}</span>
      </button><span class="trend-date" style="left:${p.x}%">${p.label}</span>`
  }).join('')
  const goal=data.prefs.goal
  const target=attendance?'<div class="goal-line" style="top:'+(100-goal)+'%"></div>':''
  const guide=labels.map((v,i)=>'<div class="chart-gridline" style="top:'+100*i/(labels.length-1)+'%"><span>'+v+'</span></div>').join('')
  const artwork=points.length<2?'':`<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
    <defs><linearGradient id="tintBelow" x1="0" x2="0" y1="0" y2="1">
      <stop stop-color="currentColor" stop-opacity=".22"/><stop offset="1" stop-color="currentColor" stop-opacity=".015"/>
    </linearGradient></defs>
    <polygon points="0,100 ${line} 100,100" fill="url(#tintBelow)"/>
    <polyline points="${line}" stroke="currentColor" fill="none" stroke-width="3" vector-effect="non-scaling-stroke" stroke-linejoin="round"/>
  </svg>`
  return `<section class="progress-chart ${attendance?'rate-mode':''}">${header}
    <div class="trend-key"><span>${attendance?'Посещаемость':'Средний балл'} ${unit}</span>${attendance?'<span>Цель '+goal+'%</span>':''}</div>
    <div class="trend-scroll"><div class="progress-plot" style="min-width:${(points.length-1)*18}px">
      ${guide}${artwork}${target}${dots}
    </div></div>
  </section>`
}
function gradeDonut(s){
  let start=0
  const parts=[]
  const total=s.grades.length
  const legend=[5,4,3,2].map((grade,i)=>{
    const n=s.grades.filter(m=>m.grade===grade).length
    const share=total?100*n/total:0
    const gap=Math.min(0.45,share/6)
    if(n){
      parts.push(gradeColors[grade]+' '+start+'% '+(start+share-gap)+'%', 'white '+(start+share-gap)+'% '+(start+share)+'%')
      start+=share
    }
    const label=['Отлично','Хорошо','Удовл.','Неудовл.'][i]
    return `<button data-act="progressGrade:${grade}" ${n?'':'disabled'} style="--swatch:${gradeColors[grade]}">
      <span>${grade}</span><span>${label}</span><b>${n}</b><small>${total?Math.round(share)+'%':'—'}</small></button>`
  }).join('')
  const fill=total?'conic-gradient('+parts.join(',')+')':'#eaf0f6'
  return `<section class="grade-mix"><h2>Распределение оценок</h2>
    <div class="donut-content"><button class="grade-donut" data-act="progressList:marks" style="background:${fill}" aria-label="Все оценки за пары">
      <span><b>${total}</b>Всего оценок</span></button>
      <div class="grade-legend">${legend}</div>
    </div></section>`
}
function sortedProgress(s){
  return s.subjects.slice().sort((a,b)=>{
    if(progressView.sort==='name')return a.course.name.localeCompare(b.course.name,'ru')
    if(progressView.sort==='attendance')return (b.rate??-1)-(a.rate??-1)
    if(progressView.sort==='missed')return b.pending.length-a.pending.length
    return (b.mean??-1)-(a.mean??-1)
  })
}
function subjectComparison(s){
  const sort=select('','ranking',[['average','По среднему баллу'],['attendance','По посещаемости'],['missed','По неотработанным'],['name','По названию']],progressView.sort,'data-change="progressSort" aria-label="Сортировка предметов"')
  const rows=sortedProgress(s).map(x=>{
    const marks=x.grades.slice(-5).map(m=>'<span class="grade-square grade-'+m.grade+'">'+m.grade+'</span>').join('')
    const rate=x.rate===null?'':`<span class="att-track"><i style="width:${x.rate}%"></i></span>`
    return `<button class="subject-compare" data-act="progressCourse:${x.course.id}">
      <span class="compare-name">${subjectIcon(x.course)}<span>${esc(x.course.name)}${x.pending.length?'<small>Без отработки · '+x.pending.length+'</small>':''}</span></span>
      <span class="recent">${marks||'—'}</span>
      <b class="compare-score">${x.average}</b>
      <span class="compare-rate">${rate}${x.attendance}</span>
      <span class="compare-missed">${x.missed.length}</span>
      <span class="compare-open">${x.pending.length?span(x.pending.length,'orange'):'0'}</span>
      ${icon('chevron-right')}</button>`
  }).join('')
  const header='<div class="subject-compare compare-head"><span>Предмет</span><span class="recent">Последние оценки</span><span>Ср. балл</span><span>Посещение</span><span class="compare-missed">Пропуски</span><span class="compare-open">Без отработки</span></div>'
  return panel('По предметам',rows?header+rows:empty('Нет назначенных дисциплин'),sort)
}
function progressPage(){
  const s=progressData()
  const subjects=select('','progressSubject',[['','Все предметы'],...data.courses.map(c=>[c.id,c.name])],progressView.subject,'data-change="progressSubject" aria-label="Предмет"')
  const controls='<div class="progress-controls">'+subjects+journalMonthPicker(progressView.period,'progressPeriod')+button('CSV','csv','download','soft')+'</div>'
  return '<div class="progress-page">'+heading('Успеваемость',controls)+progressCards(s)+
    '<div class="progress-charts">'+progressChart(s)+gradeDonut(s)+'</div>'+subjectComparison(s)+
    '<small class="progress-note">Средний балл учитывает числовые оценки за пары. Посещаемость рассчитывается по отметкам преподавателей. Отработанные пропуски остаются в истории.</small></div>'
}
const progressObserver=new ResizeObserver(entries=>{
  for(const entry of entries){
    const labels=entry.target.querySelectorAll('.trend-date')
    const last=labels.length-1
    const step=Math.max(1,Math.ceil(last*42/entry.contentRect.width))
    labels.forEach((label,i)=>{
      label.hidden=i!==last&&(i%step!==0||last-i<step)
    })
  }
})
function activateProgress(){
  const chart=$('.progress-plot')
  if(chart)progressObserver.observe(chart)
  const donut=$('.grade-donut')
  if(!donut)return
  donut.addEventListener('click',event=>{
    if(event.detail===0)return
    const rect=donut.getBoundingClientRect()
    const dx=event.clientX-rect.left-rect.width/2
    const dy=event.clientY-rect.top-rect.height/2
    if(Math.hypot(dx,dy)<rect.width*0.375)return
    const fraction=(Math.atan2(dx,-dy)/(2*Math.PI)+1)%1
    const grades=progressData().grades
    let cumulative=0
    for(const value of [5,4,3,2]){
      cumulative+=grades.filter(m=>m.grade===value).length
      if(fraction*grades.length<cumulative){
        event.stopPropagation()
        progressAction('progressGrade',String(value))
        return
      }
    }
  })
}
function exportProgress(){
  const s=progressData()
  const rows=sortedProgress(s).map(x=>[me.name,byId(data.groups,me.gid).name,x.course.name,x.entries.length,x.average,x.attendance,x.missed.length,
    x.pending.length,x.grades.length,...[5,4,3,2].map(v=>x.grades.filter(m=>m.grade===v).length),x.submitted.length,x.tasks.length])
  const header=['Ученик','Группа','Дисциплина','Записей','Ср. балл','Посещение','Пропуски','Без отработки','Оценок','Пятёрки','Четвёрки','Тройки','Двойки','Сдано заданий','Всего заданий']
  const period=$('[data-change="progressPeriod"]').selectedOptions[0].text
  downloadRows([header,...rows],'ИМСИТ-успеваемость-'+period+'-'+data.today)
}
function progressChange(x){
  const key={progressPeriod:'period',progressSubject:'subject',progressSort:'sort'}[x.dataset.change]
  if(!key)return false
  progressView[key]=x.value
  render()
  return true
}
function showProgressEntries(title,rows){
  const body=rows.slice().reverse().map(entry=>studentLessonRow(entry,true)).join('')
  modal(title,body||empty('Нет записей за этот период'))
}
function progressAction(action,id){
  if(page!=='reports'||me.role!=='student'||!action.startsWith('progress'))return false
  if(action==='progressMetric'){
    progressView.metric=id
    render()
    return true
  }
  if(action==='progressCourse'){
    resetJournal()
    journalView.month=progressView.period
    page='journal'
    chooseSubject(id)
    window.scrollTo(0,0)
    return true
  }
  const s=progressData()
  if(action==='progressGrade'){
    showProgressEntries('Оценка «'+id+'»',s.entries.filter(e=>e.mark.grade===Number(id)))
  }else if(action==='progressPoint'){
    const point=progressSeries(s.entries).points[Number(id)]
    showProgressEntries(point.dateLabel+' · '+point.text,point.rows)
  }else if(id==='marks'){
    showProgressEntries('Оценки за пары',s.entries.filter(e=>e.mark.grade!==null))
  }else if(id==='attendance'){
    showProgressEntries('Посещено '+s.attended+' из '+s.entries.length,s.entries)
  }else if(id==='missed'){
    showProgressEntries('Пропуски · без отработки '+s.pending.length,s.missed)
  }else if(id==='tasks'){
    modal('Задания по сроку сдачи',taskList(s.tasks))
  }
  return true
}
