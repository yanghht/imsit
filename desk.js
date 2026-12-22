function scheduledLesson(lessons,now=new Date()){
  const time=new Intl.DateTimeFormat('ru-RU',{timeZone:'Europe/Moscow',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(now)
  const today=lessons.filter(l=>l.date===data.today)
  return today.find(l=>l.time<=time&&time<endTime(l.time))||
    today.find(l=>l.time>time)||lessons.at(-1)
}

// The teacher grid uses the same lesson versions and marks as the schedule.
function teacherSheet(){
  const lessons=data.lessons.filter(l=>l.date<=data.today)
  const scheduled=scheduledLesson(lessons)
  const c=course(cid)||course(scheduled?.cid)||data.courses[0]
  if(!c)return
  cid=String(c.id)
  const cols=lessons.filter(l=>l.cid===c.id&&selectedMonth(l.date))
  const marks=new Map(data.marks.map(m=>[m.lid+'-'+m.student,m]))
  const rows=data.users.filter(x=>x.role==='student'&&x.gid===c.gid).map(s=>{
    const cells=cols.map(l=>marks.get(l.id+'-'+s.id))
    const [avg,,miss]=performance(cells.filter(Boolean))
    return {s,cells,avg,miss}
  }).filter(r=>r.s.active||r.cells.some(Boolean))
  const score=r=>Number(r.avg.replace(',','.'))||0
  rows.sort((a,b)=>(journalView.order==='grade'?score(b)-score(a):journalView.order==='low'?(score(a)||9)-(score(b)||9):journalView.order==='miss'?b.miss-a.miss:journalView.order==='few'?a.miss-b.miss:0)||a.s.name.localeCompare(b.s.name,'ru'))
  return {c,cols,rows,scheduled}
}

let deskClock
const dj=journalView
const extraFor=(lid,sid)=>data.extras?.find(e=>e.lid===lid&&e.student===sid)
const tagRecord=sid=>data.tags.find(r=>r.student===sid)||{tags:[],version:0}
const deskDate=l=>l.date.slice(8)+'.'+l.date.slice(5,7)
const deskSlot=l=>data.bellTimes.includes(l.time)?(data.bellTimes.indexOf(l.time)+1)+' пара':l.time
const attendanceLabels={'':'Без отметки','П':'Был','Н':'Пропуск','У':'Уважительная причина','ОП':'Опоздал'}
const deskGrades=['2','3','4','5','ЗЧ','НЗ']
const deskGradeLabel=v=>({'ЗЧ':'Зачёт','НЗ':'Незачёт','У':'УП'})[v]||v
function readCell(l,sid,m=markOf(l,sid)){
  const e=extraFor(l.id,sid)
  return {student:sid,attendance:e?.late?'ОП':m?.attendance||'',grade:String(m?.grade||e?.credit||''),comment:e?.comment||'',shared:!!e?.shared}
}
function setCell(r,v){
  if(v==='clear')Object.assign(r,{attendance:'',grade:''})
  else if(deskGrades.includes(v)){
    if(r.attendance!=='ОП')r.attendance='П'
    r.grade=v
  }else if(v==='none')r.grade=''
  else{
    r.attendance=v
    if(!['П','ОП'].includes(v))r.grade=''
  }
}
function deskBtn(label,act,i='',cls=''){
  return button(label,'teach:'+act,i,cls)
}
const deskIcon=(i,act,title)=>btnIcon(i,'teach:'+act,title)
const deskSelect=(key,label,pairs,value)=>select('',key,pairs,value,'data-desk="'+key+'" aria-label="'+label+'"')
function activePair(sheet){
  const {cols,scheduled}=sheet
  return byId(cols,dj.lid)||(cols.includes(scheduled)?scheduled:cols.findLast(l=>!l.closed)||cols.at(-1))
}
function updateDeskClock(){
  const target=$('.dj-clock')
  if(!target)return
  const time=new Date().toLocaleTimeString('ru-RU',{timeZone:'Europe/Moscow',hour12:false})
  const secs=t=>t.split(':').reduce((n,x)=>n*60+Number(x),0)
  const today=data.lessons.filter(l=>l.date===data.today)
  const l=today.find(x=>endTime(x.time)>time)
  const left=l?secs(l.time+':00')-secs(time):0
  const diff=left>0?left:5400+left
  const countdown=Math.floor(diff/60)+':'+String(diff%60).padStart(2,'0')
  target.querySelector('b').textContent=time.slice(0,5)
  target.querySelector('small').textContent=!l?(today.length?'Пары завершены':'Сегодня пар нет'):(left>0?'До пары ':'До конца ')+countdown
  target.style.setProperty('--arc',(!l||left>0?secs(time)%3600/3600:1-diff/5400)*360+'deg')
}
function deskBanner(sheet,active){
  const {c,cols,rows}=sheet
  const groups=data.groups.filter(g=>data.courses.some(a=>a.gid===g.id))
  const courses=data.courses.filter(x=>x.gid===c.gid)
  const [avg,att]=performance(rows.flatMap(r=>r.cells.filter(Boolean)))
  const waves=Array.from({length:20},(_,i)=>'<path d="M0 '+(72+i*6)+' C180 '+(220-i*10)+' 210 '+(-160+i*18)+' 495 '+(84+i*4)+' S720 '+(120-i*8)+' 820 '+(15+i*5)+'"/>').join('')
  return `<div class="dj-banner">
    <svg class="dj-waves" aria-hidden="true" viewBox="0 0 820 160" preserveAspectRatio="none">${waves}</svg>
    <div class="dj-picks"><div>${icon('users')}${deskSelect('group','Группа',groups.map(g=>[g.id,g.name]),c.gid)}${icon('chevron-down')}</div>
    <div>${deskSelect('course','Предмет',courses.map(a=>[a.id,a.name]),c.id)}${icon('chevron-down')}</div></div>
    <button class="dj-clock" data-act="teach:now" title="Перейти к паре по расписанию"><i>${icon('clock-3')}</i><span><b></b> МСК<small></small></span></button>
    <div class="dj-stats"><span>Проведено <b>${cols.filter(l=>l.closed).length} / ${cols.length}</b></span><span>Средний балл <b>${avg}</b></span><span>Посещаемость <b>${att}</b></span></div>
    ${active?deskBtn((active.closed?'Открыть':'Заполнить')+' · '+deskDate(active)+' в '+active.time,'pair-'+active.id,'arrow-up-right','dj-open'):''}
  </div>`
}
function teacherJournal(){
  const sheet=teacherSheet()
  if(!sheet)return heading('Журнал')+empty('Пока нет назначенных дисциплин')
  const {rows,cols}=sheet,active=activePair(sheet)
  const grid=dj.staffMode==='grid'
  if(!grid&&active)dj.lid=active.id
  const modes='<div class="view-tabs">'+deskBtn('Таблица','grid','table-2',grid?'selected':'')+deskBtn('Одна пара','single','list-checks',grid?'':'selected')+'</div>'
  const actions=`<div class="dj-actions">${journalMonthPicker()}${deskIcon('calendar-clock','now','По расписанию')}
    ${deskIcon('history','history','История изменений')}${deskIcon('download','csv','Выгрузить видимые строки в CSV')}
    ${deskIcon(dj.expanded?'minimize':'maximize','expand',dj.expanded?'Свернуть':'На весь экран')}</div>`
  return `<div class="dj ${dj.expanded?'dj-full':''}">
    <div class="dj-top"><h1>Журнал</h1>${modes}${actions}</div>
    ${deskBanner(sheet,active)}
    <section class="dj-paper">
    ${!cols.length?empty('За выбранный период занятий нет'):!rows.length?empty('В группе пока нет студентов'):`
    <div class="dj-tools">
      <label>${icon('search')}<input type="search" aria-label="Поиск по ФИО" value="${esc(dj.search)}" placeholder="Найти студента"></label>
      ${deskSelect('sort','Сортировка',[['name','По ФИО'],['low','Сначала низкий балл'],['grade','Сначала высокий балл'],['miss','Больше пропусков'],['few','Меньше пропусков']],dj.order)}
      ${deskBtn('Без оценки','missing','list-filter','soft')}
      ${deskSelect('filter','Фильтр',[['','Все студенты'],['tags','С пометками'],['absent','С пропусками'],['two','С двойками']],dj.filter)}
      ${dj.undo?deskBtn('Отменить','undo','undo-2','soft'):''}
    </div>
    ${grid?deskGrid(sheet,active):deskSingle(sheet,active)}
    <div class="dj-none" hidden>По вашему запросу никто не найден</div>
    <div class="dj-foot"><span>${icon('check-check')} Автосохранение</span>
      <span>· Был &nbsp; Н Пропуск &nbsp; УП Уваж. &nbsp; ОП Опоздал</span>
      <span>${grid?'Enter ↓ · 2–5, П, Н, У, О для ввода':'Нажмите на отметку, чтобы снять её'}</span>
    </div>`}
    </section></div>`
}
function personCell(s){
  const tags=tagRecord(s.id).tags
  return `<th scope="row"><div class="dj-person">
    <button data-act="teach:person-${s.id}" title="${esc(s.name)}"><i class="dj-tone${s.id%5}">${initials(s.name)}</i><span>${esc(s.name)}
    ${tags.length?'<small>'+tags.map(t=>'<em class="dj-tone'+t.color+'">'+esc(t.text)+'</em>').join('')+'</small>':''}</span></button>
    ${s.active?deskIcon('tag','tag-'+s.id,'Личные пометки · '+esc(s.name)):''}</div></th>`
}
function deskGrid({cols,rows},active){
  const head=cols.map(l=>`<th class="${l===active?'dj-today':''}"><button data-act="teach:pair-${l.id}" title="${esc(l.kind+' · '+l.topic+' · '+l.time)}">
    ${deskDate(l)}<small>${deskSlot(l)}</small><em class="dj-kind-${typeColor(l.kind)}">${esc(l.kind.slice(0,3))}</em></button></th>`).join('')
  const body=rows.map(({s,cells,avg,miss})=>`<tr data-person="${s.id}">${personCell(s)}
    ${cols.map((l,i)=>{
      const r=readCell(l,s.id,cells[i]||null)
      const value=r.grade||r.attendance
      const title=[s.name,deskDate(l),l.time,l.topic,attendanceLabels[r.attendance],deskGradeLabel(r.grade),r.comment?(r.shared?'Видно студенту · ':'Личное · ')+r.comment:''].filter(Boolean).join(' · ')
      return `<td class="${l===active?'dj-today':''}"><button class="dj-cell" data-v="${value}" data-act="teach:cell-${l.id}-${s.id}" title="${esc(title)}" aria-label="${esc(title)}" ${s.active?'':'disabled'}>
        ${value==='П'?'•':deskGradeLabel(value)||'+'}${r.comment?'<i class="'+(r.shared?'shared':'')+'">'+(r.comment.length===1?esc(r.comment):'')+'</i>':''}${r.grade&&r.attendance==='ОП'?'<sup>ОП</sup>':''}</button></td>`
    }).join('')}
    <td class="dj-avg">${avg}</td><td title="Уважительных пропусков: ${cells.filter(m=>m?.attendance==='У').length}">${miss||'–'}</td></tr>`).join('')
  return `<div class="dj-scroll"><table><thead><tr><th>Студенты <b class="dj-count">${rows.length}</b></th>${head}<th>Балл</th><th>Проп.</th></tr></thead><tbody>${body}</tbody></table></div>`
}
function deskSingle({cols,rows},l){
  const att=['П','Н','У','ОП']
  const body=rows.map(({s})=>{
    const r=readCell(l,s.id)
    return `<tr data-person="${s.id}">${personCell(s)}
      <td>${s.active?att.map(v=>deskBtn(deskGradeLabel(v),'quick-'+s.id+'-'+v,'',r.attendance===v?'dj-picked':'')).join(''):attendanceLabels[r.attendance]}</td>
      <td>${s.active?deskSelect('grade'+s.id,'Оценка · '+s.name,[['','—'],...deskGrades.map(v=>[v,deskGradeLabel(v)])],r.grade):deskGradeLabel(r.grade)}</td>
      <td>${s.active?deskBtn(r.comment||'Заметка','cell-'+l.id+'-'+s.id,r.shared?'eye':'message-square','dj-note'):''}</td></tr>`
  }).join('')
  return `<div class="dj-pair">
    ${deskSelect('pair','Занятие',cols.map(x=>[x.id,displayDate(x.date)+' · '+x.time+' · '+x.kind]),l.id)}
    ${deskBtn('Тема и задание','topic-'+l.id,'pencil-line','soft')}
    <strong>${esc(l.topic)}<small>${esc(l.homework||'Домашнее задание не задано')}</small></strong>
    <div>${deskBtn('Все присутствуют','present','check-check','soft')}${deskBtn('Неотмеченным — Н','absent','user-minus','soft')}</div>
  </div><div class="dj-scroll dj-single"><table><thead><tr><th>Студенты <b class="dj-count"></b></th><th>Посещение</th><th>Оценка</th><th>Комментарий</th></tr></thead><tbody>${body}</tbody></table></div>`
}

function teacherLesson(l){
  if(page!=='journal'||Number(cid)!==l.cid){
    resetJournal()
    cid=String(l.cid)
    page='journal'
  }
  dj.staffMode='single'
  dj.lid=l.id
  dialog.close()
  render()
}
function visibleStudents(){
  return new Set([...document.querySelectorAll('.dj tr[data-person]:not([hidden])')].map(tr=>Number(tr.dataset.person)))
}
function bindTeacherJournal(){
  const root=$('.dj')
  if(!root)return
  updateDeskClock()
  deskClock=setInterval(updateDeskClock,1000)
  root.querySelectorAll('[data-desk]').forEach(x=>x.onchange=()=>{
    if(busy)return
    const name=x.dataset.desk
    if(name.startsWith('grade')){
      const sid=Number(name.slice(5)),l=activePair(teacherSheet()),r=readCell(l,sid)
      setCell(r,x.value||'none')
      return saveMarks(l,[r])
    }
    if(name==='sort')dj.order=x.value
    if(name==='filter')dj.filter=x.value
    if(name==='pair')dj.lid=Number(x.value)
    if(name==='course'||name==='group'){
      cid=name==='group'?String(data.courses.find(c=>c.gid===Number(x.value)).id):x.value
      Object.assign(dj,{search:'',filter:'',lid:0,undo:null})
    }
    render()
  })
  const input=root.querySelector('input[type=search]')
  if(!input)return
  const {rows}=teacherSheet()
  input.oninput=()=>{
    dj.search=input.value
    const norm=s=>s.toLowerCase().replaceAll('ё','е').trim()
    let count=0
    for(const {s,miss,cells} of rows){
      const tr=root.querySelector('[data-person="'+s.id+'"]')
      const matches=!dj.filter||({absent:miss,tags:tagRecord(s.id).tags.length,two:cells.some(m=>m?.grade===2)})[dj.filter]
      tr.hidden=!matches||!norm(s.name).includes(norm(input.value))
      if(!tr.hidden)count++
    }
    root.querySelector('.dj-count').textContent=count
    root.querySelector('.dj-none').hidden=!!count
  }
  input.oninput()
  const wrap=root.querySelector('.dj-scroll')
  const target=wrap.querySelector('thead .dj-today')
  if(target)wrap.scrollLeft=target.offsetLeft-(wrap.clientWidth+wrap.querySelector('th').offsetWidth)/2+target.offsetWidth/2
  wrap.onmouseover=e=>{
    const col=e.target.closest('td')?.cellIndex
    wrap.querySelectorAll('.dj-cross').forEach(el=>el.classList.remove('dj-cross'))
    if(col)wrap.querySelectorAll('tr > :nth-child('+(col+1)+')').forEach(el=>el.classList.add('dj-cross'))
  }
  wrap.onmouseleave=()=>wrap.querySelectorAll('.dj-cross').forEach(el=>el.classList.remove('dj-cross'))
  wrap.onkeydown=e=>{
    const cell=e.target.closest('.dj-cell')
    if(!cell||e.altKey||e.ctrlKey||e.metaKey||busy)return
    const tr=cell.closest('tr'),idx=cell.closest('td').cellIndex
    const lines=[...wrap.querySelectorAll('tbody tr:not([hidden])')]
    const step={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[e.key]
    if(step){
      e.preventDefault()
      lines[lines.indexOf(tr)+step[0]]?.cells[idx+step[1]]?.querySelector('button')?.focus()
      return
    }
    if(e.key==='Enter'){
      e.preventDefault()
      lines[lines.indexOf(tr)+1]?.cells[idx].querySelector('button')?.focus()
      return
    }
    if(!/^[2-5пнуо]$/i.test(e.key)||e.repeat)return
    e.preventDefault()
    const [,lid,sid]=cell.dataset.act.split('-')
    const l=byId(data.lessons,lid),r=readCell(l,Number(sid))
    const v=e.key.toUpperCase()
    setCell(r,v==='О'?'ОП':v)
    const next=lines[lines.indexOf(tr)+1]?.cells[idx].querySelector('button')
    saveMarks(l,[r],{},next?.dataset.act||cell.dataset.act)
  }
}
function deskFail(err){
  const error=dialog.open&&dialog.querySelector('.error')
  if(error)error.textContent=err.message
  else toast(err.message)
}
async function deskSave(payload,undo,focus){
  if(busy)return
  const wrap=$('.dj-scroll'),x=wrap?.scrollLeft,y=wrap?.scrollTop
  const active=document.activeElement
  const target=focus||active?.dataset.act
  busy=true
  try{
    data=await request({...payload,actor:me.id})
    if(dialog.open)dialog.close()
    if(undo!==undefined)dj.undo=undo
    render()
    const scroll=$('.dj-scroll')
    if(scroll){scroll.scrollLeft=x||0;scroll.scrollTop=y||0}
    if(target&&/^teach:[\w-]+$/.test(target))$('.dj [data-act="'+target+'"]')?.focus()
    const status=$('.dj-foot span')
    if(status)status.textContent='✓ Сохранено'
  }catch(err){
    if(!dialog.open&&page==='journal')render()
    deskFail(err)
  }finally{busy=false}
}
function saveMarks(l,rows,meta={},focus){
  const previous=rows.map(r=>readCell(l,r.student))
  const undo={action:'journal',lid:l.id,version:l.version+1,rows:previous}
  if(meta.topic!==undefined)Object.assign(undo,{topic:l.topic,homework:l.homework||''})
  return deskSave({action:'journal',lid:l.id,version:l.version,rows,...meta},undo,focus)
}
function deskModal(title,body,save,label='Сохранить'){
  modal(title,'<div class="dj-dialog">'+body+'<div role="alert" class="error"></div>'+
    (save?'<div class="dj-buttons">'+button('Отмена','close','','soft')+'<button type="button" class="primary">'+esc(label)+'</button></div>':'')+'</div>')
  if(save)dialog.querySelector('.dj-buttons .primary').onclick=()=>{if(!busy)save()}
}
function cellEditor(l,sid){
  const r=readCell(l,sid)
  const origin='teach:cell-'+l.id+'-'+sid
  const anchor=$('.dj [data-act="'+origin+'"]')
  const choices=(values,key)=>'<div class="dj-options">'+values.map(v=>'<button type="button" data-choice="'+key+'" data-v="'+v+'" title="'+esc(attendanceLabels[v]||deskGradeLabel(v))+'">'+(v==='П'?'Был':deskGradeLabel(v))+'</button>').join('')+'</div>'
  deskModal(byId(data.users,sid).name,`<div class="dj-editor">
    <small>${displayDate(l.date)} · ${l.time} · ${esc(l.kind)}</small><b>${esc(l.topic)}</b>
    <h3>Посещение</h3>${choices(['П','Н','У','ОП'],'attendance')}
    <h3>Оценка</h3>${choices(deskGrades,'grade')}
    <label>Комментарий<textarea maxlength="600" rows="2" placeholder="Например, доработать вторую задачу">${esc(r.comment)}</textarea></label>
    <label class="dj-share"><input type="checkbox" ${r.shared?'checked':''}>Показать студенту</label>
    <button class="dj-clear" type="button">${icon('eraser')}Очистить отметку</button>
    </div>`,()=>{
      r.comment=dialog.querySelector('textarea').value
      r.shared=dialog.querySelector('[type=checkbox]').checked
      saveMarks(l,[r],{},origin)
    })
  const choicesList=dialog.querySelectorAll('[data-choice]')
  function paint(){
    choicesList.forEach(b=>b.setAttribute('aria-pressed',String(r[b.dataset.choice]===b.dataset.v)))
  }
  choicesList.forEach(b=>b.onclick=()=>{
    const v=b.dataset.v
    setCell(r,r[b.dataset.choice]===v?(b.dataset.choice==='grade'?'none':'clear'):v)
    paint()
  })
  dialog.querySelector('.dj-clear').onclick=()=>{setCell(r,'clear');paint()}
  paint()
  if(anchor&&innerWidth>760){
    const a=anchor.getBoundingClientRect(),width=dialog.offsetWidth
    const left=a.right+12+width<innerWidth?a.right+12:Math.max(12,a.left-width-12)
    dialog.style.setProperty('--dj-x',left+'px')
    dialog.style.setProperty('--dj-y',Math.max(12,Math.min(innerHeight-dialog.offsetHeight-12,a.top-120))+'px')
  }
}
function tagEditor(sid){
  const record=tagRecord(sid), tags=record.tags.slice()
  const colors=['Красный','Оранжевый','Зелёный','Синий','Сиреневый']
  const presets=['Связаться','Есть долги','Работа сдана','Индивидуально']
  let color=4
  deskModal('Личные пометки',`<b>${studentName(sid)}</b><p>Видны только вам во всех ваших дисциплинах.</p>
    <div class="dj-tags"></div>
    <div class="dj-presets">${presets.map((t,i)=>'<button data-pre="'+i+'" class="dj-tone'+i+'">'+t+'</button>').join('')}</div>
    <label>Своя пометка<input maxlength="80" placeholder="Текст пометки"></label>
    <div class="dj-colors">${colors.map((t,i)=>'<button aria-label="'+t+'" data-color="'+i+'" class="dj-tone'+i+'"></button>').join('')}
    <button class="soft">Добавить</button></div>`,()=>{
      if(field.value.trim()&&!add(field.value,color))return
      deskSave({action:'teacherTags',cid,student:sid,tags,version:record.version})
    })
  const field=dialog.querySelector('input'),container=dialog.querySelector('.dj-tags')
  function paint(){
    container.innerHTML=tags.map((t,i)=>'<span class="dj-tone'+t.color+'"><button data-edit="'+i+'" title="Изменить">'+esc(t.text)+'</button><button aria-label="Удалить" data-drop="'+i+'">×</button></span>').join('')
    dialog.querySelectorAll('[data-color]').forEach(b=>b.setAttribute('aria-pressed',String(Number(b.dataset.color)===color)))
  }
  function add(text,i){
    if(!text.trim())return false
    if(tags.length>=12){deskFail(Error('Можно добавить до 12 пометок'));return false}
    if(!tags.some(t=>t.text===text.trim()))tags.push({text:text.trim(),color:i})
    paint()
    return true
  }
  container.onclick=e=>{
    const d=e.target.dataset
    if(d.drop!==undefined)tags.splice(Number(d.drop),1)
    if(d.edit!==undefined){
      const t=tags.splice(Number(d.edit),1)[0]
      color=t.color;field.value=t.text;field.focus()
    }
    paint()
  }
  dialog.querySelectorAll('[data-color]').forEach(b=>b.onclick=()=>{color=Number(b.dataset.color);paint()})
  dialog.querySelectorAll('[data-pre]').forEach(b=>b.onclick=()=>add(b.textContent,Number(b.dataset.pre)))
  const plus=dialog.querySelector('.dj-colors .soft')
  plus.onclick=()=>{if(add(field.value,color))field.value=''}
  field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();plus.click()}}
  paint()
}

function teacherAction(id){
  const [op,n,k]=id.split('-')
  const sheet=teacherSheet()
  if(!sheet)return
  const {c,rows,cols}=sheet,active=activePair(sheet)
  const l=byId(cols,n)
  const visible=visibleStudents(),shown=rows.filter(r=>visible.has(r.s.id))
  switch(op){
    case 'pair':return teacherLesson(l)
    case 'cell':return cellEditor(l,Number(k))
    case 'tag':return tagEditor(Number(n))
    case 'grid':case 'single':dj.staffMode=op;break
    case 'expand':dj.expanded=!dj.expanded;break
    case 'now':
      cid=''
      Object.assign(dj,{month:'',lid:0,search:'',filter:'',undo:null})
      break
    case 'undo':if(dj.undo)deskSave(dj.undo,null);return
    case 'quick':{
      const r=readCell(active,Number(n))
      setCell(r,r.attendance===k?'clear':k)
      return saveMarks(active,[r])
    }
    case 'present':case 'absent':{
      const present=op==='present'
      const updates=rows.filter(({s})=>s.active).map(({s})=>readCell(active,s.id))
        .filter(r=>present?!['П','ОП'].includes(r.attendance):!r.attendance)
      if(!updates.length)return toast('Нет отметок для изменения')
      for(const row of updates)setCell(row,present?'П':'Н')
      return deskModal(present?'Все присутствуют':'Пропуск неотмеченным',
        '<p>'+group(c.gid)+' · '+displayDate(active.date)+' · '+active.time+'</p>Для всей группы, включая скрытые строки. Изменится отметок — <b>'+updates.length+'</b>.'+
        (present?'<p>Пропуски будут заменены на «П». Опоздания и оценки сохранятся.</p>':'<p>«Н» получат только студенты без отметки о посещении.</p>'),
        ()=>saveMarks(active,updates),'Применить')
    }
    case 'topic':return deskModal('Тема и задание',
      input('Тема занятия','topic','text',l.topic,'maxlength="300"')+'<label>Домашнее задание<textarea rows="4" maxlength="1500">'+esc(l.homework||'')+'</textarea></label><small>Студенты увидят задание в карточке пары.</small>',()=>{
        const topic=dialog.querySelector('input').value.trim()
        if(!topic)return deskFail(Error('Укажите тему'))
        saveMarks(l,[],{topic,homework:dialog.querySelector('textarea').value})
      })
    case 'missing':{
      const practices=cols.filter(x=>['Практика','Лабораторная'].includes(x.kind))
      const list=shown.filter(r=>r.s.active).map(({s})=>{
        const pending=practices.filter(x=>!readCell(x,s.id).grade)
        return pending.length?'<article><b>'+esc(s.name)+'</b><div>'+pending.map(x=>deskBtn(deskDate(x)+' · '+deskSlot(x),'cell-'+x.id+'-'+s.id,'','soft')).join('')+'</div></article>':''
      }).join('')
      return deskModal('Без оценки','<p>Практики и лабораторные за выбранный период. Отсутствие оценки само по себе не означает долг.</p>'+ (list||empty('Нет занятий без оценки')))
    }
    case 'person':{
      const r=rows.find(x=>x.s.id===Number(n))
      const history=cols.map(l=>{
        const v=readCell(l,r.s.id)
        return '<article><small>'+displayDate(l.date)+' · '+l.time+' · '+esc(l.kind)+'</small><b>'+esc(l.topic)+'</b><div>'+attendanceLabels[v.attendance]+' · '+(deskGradeLabel(v.grade)||'Без оценки')+'</div>'+(v.comment?'<p>'+esc(v.comment)+'</p>':'')+'</article>'
      })
      const trend=r.cells.filter(m=>m?.grade).map(m=>'<i data-v="'+m.grade+'" style="height:'+m.grade*12+'px">'+m.grade+'</i>').join('')
      return deskModal(r.s.name,esc(c.name)+' · Средний балл '+r.avg+' · Пропуски '+r.miss+(trend?'<div class="dj-trend">'+trend+'</div>':'')+history.reverse().join(''))
    }
    case 'history':{
      const log=data.journalLog.filter(x=>byId(cols,x.lid)).map(x=>{
        const l=byId(cols,x.lid)
        return '<article><small>'+new Date(x.created).toLocaleString('ru-RU',{timeZone:'Europe/Moscow'})+' МСК · пара '+deskDate(l)+' в '+l.time+'</small><b>'+(x.student?studentName(x.student):esc(c.name))+'</b> · '+esc(x.detail)+'</article>'
      })
      return deskModal('История изменений','<small>Выбранная дисциплина и период · из последних 300 изменений преподавателя</small>'+ (log.join('')||empty('Изменений пока нет')))
    }
    case 'csv':{
      if(!shown.length)return toast('Нет студентов для выгрузки')
      const list=dj.staffMode==='grid'?cols:[active]
      return downloadRows([['Группа','Предмет','Студент',...list.map(l=>l.date+' '+l.time+' '+l.kind),'Средний балл за период','Пропуски за период'],
        ...shown.map(({s,avg,miss})=>[byId(data.groups,c.gid).name,c.name,s.name,...list.map(l=>{
          const v=readCell(l,s.id)
          return [v.attendance,v.grade].filter(Boolean).join(' ')
        }),avg,miss])],'Журнал-'+c.id+'-'+data.today)
    }
    default:return
  }
  render()
}
document.addEventListener('keydown',e=>{
  if(me?.role!=='teacher'||page!=='journal'||dialog.open||busy)return
  if(e.key==='Escape'&&dj.expanded)teacherAction('expand')
  if((e.ctrlKey||e.metaKey)&&e.code==='KeyZ'&&dj.undo&&!e.target.matches('input,textarea')){
    e.preventDefault()
    teacherAction('undo')
  }
})
