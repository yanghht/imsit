const cardNumber=id=>'ИМ-'+String(id).padStart(6,'0')
const programsByGroup=gid=>data.programs.find(p=>p.gid===gid)
const isPassed=r=>!['2','Не зачтено'].includes(r.score)
const accents={sea:'Кобальт',sky:'Лазурь',violet:'Ирис',mint:'Малахит'}
const termOptions=n=>Array.from({length:n},(_,i)=>[i+1,(i+1)+' семестр'])
function currentTerm(p){
  if(!p)return 1
  const month=Number(data.today.slice(5,7))
  const elapsed=Number(data.today.slice(0,4))-p.admission
  return Math.min(p.semesters,Math.max(1,elapsed*2+(month>=9?1:month===1?-1:0)))
}
function schoolYear(p,term){
  if(!p)return ''
  const year=p.admission+Math.floor((term-1)/2)
  return year+' / '+(year+1)
}
function studentProgress(){
  const marks=data.marks
  const attended=marks.filter(m=>m.attendance==='П').length
  const rate=marks.length?100*attended/marks.length:0
  const passed=data.results.filter(isPassed)
  const open=marks.filter(m=>m.attendance!=='П'&&!data.tickets.some(t=>t.lid===m.lid&&t.status==='Исполнено'))
  return {attended,rate,passed,open}
}
function profile(){
  if(me.role!=='student')return accountSettings()
  const p=programsByGroup(me.gid)
  const term=currentTerm(p)
  const {rate,passed,open,attended}=studentProgress()
  const [avg,pct]=performance(data.marks)
  const goal=data.prefs.goal
  const awards=[
    ['graduation-cap','Первая сессия','Сдать первую дисциплину',passed.length>0],
    ['star','На отлично','Получить пятёрку за экзамен',passed.some(r=>r.score==='5'&&r.kind==='Экзамен')],
    ['calendar-check','В ритме','Посетить не менее 90% из 10 и более занятий',rate>=90&&data.marks.length>=10],
    ['notebook-pen','Первый ответ','Сдать задание в кабинете',data.answers.length>0],
    ['award','Полный комплект','Сдать 10 дисциплин',passed.length>=10]
  ]
  const nextTask=data.tasks.find(t=>!data.answers.some(a=>a.tid===t.id)&&t.due>=data.today)
  return `<div class="student-profile ${data.prefs.accent}">
    <div class="identity">
      <div class="portrait">${initials(me.name)}</div>
      <div class="student-name">
        <div class="subline">Академический колледж · ${group(me.gid)}</div>
        <h1>${esc(me.name)}</h1>
        <p>${esc(p?.name||'Программа пока не указана')}</p>
        <div class="facts">${p?'<span>'+Math.ceil(term/2)+' курс</span><span>'+term+' семестр</span><span>'+esc(p.mode)+' форма</span>':''}</div>
      </div>
      ${btnIcon('sliders-horizontal','preferences','Настроить профиль')}
    </div>
    <div class="wallet">
      <button data-act="pass" class="wallet-card">
        <span class="mini-card"><i></i>${academyMark}<b>ИМСИТ</b><em></em></span>
        <div>Студенческий билет<small>${cardNumber(me.id)} · Показать QR</small></div>${icon('arrow-up-right')}
      </button>
      <button data-act="book" class="wallet-card">
        <span class="mini-book">${icon('landmark')}<b>ЗАЧЁТНАЯ<br>КНИЖКА</b></span>
        <div>Зачётная книжка<small>Сдано аттестаций · ${passed.length} из ${data.results.length}</small></div>${icon('arrow-up-right')}
      </button>
    </div>
    <div class="progress-columns">
      <div>
        <section>
          <div class="between"><h2>Моя учёба</h2>${button('По предметам','page:reports','arrow-right','link')}</div>
          <div class="meter-row">
            <div class="ring" style="--pct:${rate}%"><b>${pct}</b></div>
            <div class="grow"><h3>Посещаемость</h3><small>Посещено занятий · ${attended} из ${data.marks.length}</small>
            ${button('Цель '+goal+'%'+(data.marks.length&&rate>=goal?' достигнута':''),'preferences','pencil','link')}</div>
            <div class="average"><strong>${avg}</strong><small>Средний балл<br>за пары</small></div>
          </div>
          <div class="trend-title">Последние 7 учебных дней</div>
          ${attendanceTrend()}
        </section>
        ${panel('Достижения','<div class="awards">'+awards.map(([i,title,hint,earned],n)=>'<button data-act="award:'+n+'" class="'+(earned?'earned':'locked')+'" data-hint="'+esc(hint)+'" aria-label="'+esc(title+'. '+hint)+'"><span class="medal">'+icon(i)+'</span>'+title+'</button>').join('')+'</div>',span(awards.filter(a=>a[3]).length+' из '+awards.length))}
      </div>
      <div>
        ${panel('На контроле',profileLink('calendar-clock','Пропуски без отработки','Открыто · '+open.length,'missed')+
          profileLink('clipboard-list','Ближайшее задание',nextTask?nextTask.title+' · '+displayDate(nextTask.due):'Нет ближайших сроков',nextTask?'task:'+nextTask.id:'page:tasks')+
          profileLink('files','Мои заявления','В обработке · '+data.tickets.filter(t=>['Подано','В работе','Назначено'].includes(t.status)).length,'page:tickets'))}
        ${panel('Быстрые действия',profileLink('file-plus-2','Заказать справку','Об обучении в колледже','certificate')+
          profileLink('calendar-plus','Календарь занятий','Скачать расписание на 7 дней','calendarFile')+
          profileLink('settings-2','Учётная запись',me.login,'account'))}
      </div>
    </div>
  </div>`
}
function profileLink(i,title,hint,action){
  return '<button class="row" data-act="'+action+'"><span class="tile t0">'+icon(i)+'</span><div class="grow">'+esc(title)+'<small>'+esc(hint)+'</small></div>'+icon('chevron-right')+'</button>'
}
function attendanceTrend(){
  const days=[...new Set(data.lessons.filter(l=>markOf(l,me.id)).map(l=>l.date))].slice(-7)
  return days.length?'<div class="trend">'+days.map(d=>{
    const rows=data.lessons.filter(l=>l.date===d).map(l=>markOf(l,me.id)).filter(Boolean)
    const n=rows.filter(m=>m.attendance==='П').length
    return '<button data-act="dayView:'+d+'"><small>'+n+'/'+rows.length+'</small><div><i style="height:'+100*n/rows.length+'%"></i></div>'+d.slice(8)+'.'+d.slice(5,7)+'</button>'
  }).join('')+'</div>':empty('Пока нет отметок')
}
function missed(){
  const rows=studentProgress().open.map(m=>byId(data.lessons,m.lid)).filter(Boolean).reverse()
  modal('Пропуски без отработки',rows.map(l=>{
    const t=data.tickets.find(t=>t.lid===l.id&&!['Отклонено','Отозвано'].includes(t.status))
    return profileLink('calendar-days',course(l.cid).name,displayDate(l.date)+' · '+(t?t.status:'Открыть занятие'),t?'ticket:'+t.id:'lesson:'+l.id)
  }).join('')||empty('Все пропуски закрыты'))
}
function preferences(){
  const palette=Object.entries(accents).map(([k,v])=>'<label class="choice '+k+'"><input type="radio" name="accent" value="'+k+'" '+(data.prefs.accent===k?'checked':'')+'><span></span>'+v+'</label>').join('')
  modal('Настроить профиль',form('preferences','<b>Цвет обложки и билета</b><div class="colors">'+palette+'</div>'+input('Цель посещаемости, %','goal','number',data.prefs.goal,'min="50" max="100"')+'<small>Цель видна только вам. Она помогает следить за прогрессом.</small>','Сохранить'))
}
function studentPass(side='front'){
  const p=programsByGroup(me.gid)
  const front=side==='front'
  const details=p?esc(p.name)+'<small>'+esc(p.mode)+' форма · '+p.admission+' год поступления</small>':'Программа пока не указана'
  const card=`<div class="campus-card ${data.prefs.accent} ${front?'':'reverse'}">
    <div class="card-top">${academyMark} ИМСИТ <span>${data.demo?'ДЕМО':'ИМСИТ'}</span></div>
    ${front?`<div class="card-owner"><span class="portrait">${initials(me.name)}</span><div><small>Академический колледж</small><h2>${esc(me.name)}</h2>Группа ${group(me.gid)}</div></div>`:
      `<div class="back-text">${details}<small>${p?schoolYear(p,currentTerm(p))+' · '+currentTerm(p)+' семестр':''}</small></div>`}
    <div class="card-base">${cardNumber(me.id)} ${icon(front?'contact-round':'school')}</div>
  </div>`
  modal('Студенческий билет',card+'<div class="card-buttons">'+button('Перевернуть','pass:'+(front?'back':'front'),'rotate-3d','soft')+button('Показать QR','qr','qr-code')+'</div><small class="caption">Внутренняя карточка ИМСИТ. Для официального подтверждения используйте выданный колледжем документ.</small>')
  dialog.classList.add('pass-dialog')
}
let codeTimer
async function showCode(){
  const start=Date.now()
  const {code}=await request({action:'issueCode',actor:me.id})
  if(!dialog.open||!dialog.classList.contains('pass-dialog'))return
  const qr=qrcode(0,'M')
  qr.addData(code,'Numeric')
  qr.make()
  modal('Проверка студенческого','<div class="code">'+qr.createSvgTag(6,12)+'<strong>'+code.slice(0,4)+' '+code.slice(4)+'</strong><p id="countdown"></p><small>Преподаватель или деканат может ввести этот одноразовый код в разделе «Проверить студенческий».</small></div><div class="card-buttons">'+button('К билету','pass','arrow-left','soft')+button('Новый код','qr','refresh-cw')+'</div>')
  dialog.classList.add('pass-dialog')
  clearInterval(codeTimer)
  function tick(){
    const node=document.getElementById('countdown')
    if(!node||!dialog.open){clearInterval(codeTimer);return}
    const left=Math.ceil((start+90000-Date.now())/1000)
    if(left>0)node.textContent='Действует до первого использования · '+left+' с'
    else {node.parentElement.innerHTML='<p>Время истекло. Получите новый код.</p>';clearInterval(codeTimer)}
  }
  codeTimer=setInterval(tick,500)
  tick()
}
function gradeBook(term){
  const p=programsByGroup(me.gid)
  const last=p?.semesters||Math.max(1,...data.results.map(x=>x.term))
  const current=currentTerm(p)
  const selected=Number(term)||data.results[0]?.term||current
  const records=data.results.filter(r=>r.term===selected)
  const numeric=records.map(x=>Number(x.score)).filter(Number.isFinite)
  const avg=numeric.length?(numeric.reduce((s,n)=>s+n,0)/numeric.length).toFixed(2).replace('.',','):'—'
  const entries=records.map(r=>'<div class="book-entry"><div>'+esc(course(r.cid).name)+'<small>'+esc(r.kind)+' · '+displayDate(r.date,{day:'numeric',month:'short',year:'numeric'})+'</small></div>'+span(r.score,isPassed(r)?'green':'orange')+'</div>').join('')
  modal('Зачётная книжка',`<div class="book-nav">
    ${selected>1?btnIcon('chevron-left','book:'+(selected-1),'Предыдущий семестр'):'<span></span>'}
    ${select('','term',termOptions(last),selected,'aria-label="Семестр" data-change="term"')}
    ${selected<last?btnIcon('chevron-right','book:'+(selected+1),'Следующий семестр'):'<span></span>'}
    </div><div class="spread"><div class="book-left">
    ${icon('landmark')}<small>ИМСИТ · ${data.demo?'ДЕМО':'КОЛЛЕДЖ'}</small><h2>${esc(me.name)}</h2><p>${group(me.gid)} · ${cardNumber(me.id)}</p>
    <div class="sheet-term">${selected} семестр</div>${schoolYear(p,selected)}
    <div class="book-summary">Сдано <b>${records.filter(isPassed).length} из ${records.length}</b><br>Средний балл <b>${avg}</b></div>
    </div><div class="book-right"><h3>Итоги аттестации</h3>
    ${entries||empty(selected>current?'Семестр впереди':'Деканат пока не внёс итоги')}</div></div>
    <div class="card-buttons">${button('Печать семестра','printBook','printer','soft')}${button('Все результаты CSV','saveBook','download','soft')}</div>`)
  dialog.classList.add('book-dialog')
}
function saveBook(){
  const rows=data.results.map(r=>[r.term,course(r.cid).name,r.kind,r.date,r.score])
  if(!rows.length){modal('Зачётная книжка',empty('Пока нет результатов')+button('К семестрам','book'));return}
  downloadRows([['Семестр','Дисциплина','Контроль','Дата','Результат'],...rows],'Зачётка-'+cardNumber(me.id))
}
function calendarFile(list=data.lessons.filter(l=>l.date>=data.today&&l.date<offset(data.today,7)),start=data.today){
  if(!list.length){toast('На ближайшую неделю пар нет');return}
  const clean=s=>s.replaceAll('\\','\\\\').replace(/\r?\n/g,'\\n').replace(/[,;]/g,v=>'\\'+v)
  const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//IMSIT Campus//Schedule//RU']
  const stamp=d=>d.toISOString().replace(/[-:]/g,'').slice(0,15)+'Z'
  for(const l of list){
    const time=Date.parse(l.date+'T'+l.time+':00+03:00')
    lines.push('BEGIN:VEVENT','UID:lesson-'+l.id+'-'+me.id+'@imsit-campus.local','DTSTAMP:'+stamp(new Date()),
      'DTSTART:'+stamp(new Date(time)),'DTEND:'+stamp(new Date(time+5400000)),
      'SUMMARY:'+clean(course(l.cid).name),'LOCATION:'+clean('Ауд. '+l.room),'DESCRIPTION:'+clean(l.topic),'END:VEVENT')
  }
  lines.push('END:VCALENDAR','')
  const folded=lines.map(line=>line.match(/.{1,18}/gu)?.join('\r\n ')||'')
  downloadFile(folded.join('\r\n'),'text/calendar;charset=utf-8','Расписание-'+start+'.ics')
}

let recordGroup='',recordStudent=''
function resetRecordFilters(){recordGroup=recordStudent=''}
function recordUsers(){
  return data.users.filter(x=>x.gid===Number(recordGroup)&&x.role==='student')
}
function deanRecords(){
  if(!byId(data.groups,recordGroup))recordGroup=String(data.groups[0]?.id||'')
  if(!recordGroup)return empty('Сначала администратор должен создать группу')
  const users=recordUsers()
  if(!byId(users,recordStudent))recordStudent=String(users[0]?.id||'')
  const program=programsByGroup(Number(recordGroup))
  const list=data.results.filter(r=>r.student===Number(recordStudent))
  const rows=list.map(r=>[r.term,esc(course(r.cid).name),esc(r.kind),esc(r.score),displayDate(r.date,{day:'numeric',month:'numeric',year:'numeric'}),btnIcon('pencil','editResult:'+r.id,'Исправить запись')])
  const filter=select('Группа','gid',groupPairs(),recordGroup,'data-change="recordGroup"')+select('Ученик','sid',users.map(x=>[x.id,x.name]),recordStudent,'data-change="recordStudent"')
  return heading('Зачётные книжки',button('Проверить студенческий','verify','scan-line','soft'))+
    panel('Программа группы','<div class="record-filters">'+filter+'</div><p>'+(program?esc(program.name)+' · '+program.admission+' г. · '+program.semesters+' сем. · '+esc(program.mode):'Заполните программу группы, чтобы вносить оценки.')+'</p>',button('Настроить','program','settings-2','soft'))+
    panel('Итоги аттестации',table(['Семестр','Предмет','Контроль','Итог','Дата',''],rows),program&&recordStudent?button('Добавить результат','editResult','plus'):'')
}
function programForm(){
  const p=programsByGroup(Number(recordGroup))
  const fields=hidden('gid',recordGroup)+input('Специальность и код','name','text',p?.name)+
    input('Год поступления','admission','number',p?.admission||data.today.slice(0,4),'min="1990"')+
    input('Всего семестров','semesters','number',p?.semesters||8,'min="1" max="12"')+
    select('Форма обучения','mode',['Очная','Очно-заочная','Заочная'].map(x=>[x,x]),p?.mode)
  modal('Программа · '+byId(data.groups,recordGroup).name,form('program',fields,'Сохранить для группы'))
}
function scoreOptions(kind){
  return (kind==='Зачёт'?['Зачтено','Не зачтено']:['5','4','3','2']).map(x=>[x,x])
}
function resultForm(id){
  const r=byId(data.results,id)
  const p=programsByGroup(Number(recordGroup))
  const pairs=data.courses.filter(c=>c.gid===Number(recordGroup)).map(c=>[c.id,c.name])
  if(!pairs.length)return modal('Нет дисциплин','Попросите администратора назначить дисциплины группе.')
  const base=hidden('student',recordStudent)+hidden('version',r?.version||0)
  const fields=r?hidden('cid',r.cid)+hidden('term',r.term)+'<b>'+esc(course(r.cid).name)+' · '+r.term+' семестр</b>':
    select('Семестр','term',termOptions(p.semesters),currentTerm(p))+select('Дисциплина','cid',pairs)
  const controls=select('Контроль','kind',['Экзамен','Зачёт','Дифф. зачёт','Практика'].map(x=>[x,x]),r?.kind,'data-change="kind"')+
    select('Результат','score',[['','Выберите'],...scoreOptions(r?.kind)],r?.score,'required')+
    input('Дата','date','date',r?.date||data.today,'max="'+data.today+'"')+(r?input('Причина исправления','reason'):'')
  modal(byId(data.users,recordStudent).name,form('result',base+fields+controls,r?'Исправить результат':'Внести в зачётку'))
}
function studentChange(x){
  switch(x.dataset.change){
    case 'term':gradeBook(x.value);return true
    case 'kind':x.form.elements.score.innerHTML=options([['','Выберите'],...scoreOptions(x.value)],'');return true
    case 'recordGroup':recordGroup=x.value;render();return true
    case 'recordStudent':recordStudent=x.value;render();return true
    default:return false
  }
}
async function studentAction(action,id){
  switch(action){
    case 'verify':modal('Проверить студенческий',form('verifyCode',input('Одноразовый код с билета','code','text','','inputmode="numeric" pattern="[0-9 ]{8,9}"'),'Проверить'));break
    case 'program':programForm();break
    case 'editResult':resultForm(id);break
    case 'award':{
      const a=document.querySelector('[data-act="award:'+id+'"]')
      modal(a.textContent,span(a.classList.contains('earned')?'Получено':'Ещё не получено')+'<p>'+esc(a.dataset.hint)+'</p>');break
    }
    case 'pass':studentPass(id);break
    case 'qr':await showCode();break
    case 'book':gradeBook(id);break
    case 'saveBook':saveBook();break
    case 'printBook':window.print();break
    case 'preferences':preferences();break
    case 'calendarFile':calendarFile();break
    case 'certificate':modal('Справка об обучении',form('ticket',hidden('type','Справка об обучении')+area('Куда нужна справка и сколько экземпляров','body'),'Подать в деканат'));break
    case 'missed':missed();break
    case 'account':modal('Учётная запись',accountSettings());break
    case 'dayView':resetSchedule('day');selectedDate=id;cid='';page='schedule';render();window.scrollTo(0,0);break
    default:return false
  }
  return true
}

