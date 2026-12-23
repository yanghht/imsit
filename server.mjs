import {newsCovers} from './news.mjs'
import {administration} from './admin.mjs'
import {office} from './office.mjs'
import http from 'node:http'
import { DatabaseSync } from 'node:sqlite'
import { randomInt, randomBytes, scryptSync, timingSafeEqual, createHash } from 'node:crypto'
import { readFileSync, mkdirSync, existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

process.chdir(fileURLToPath(new URL('.', import.meta.url)))
process.env.TZ = 'Europe/Moscow'
const port = Number(process.env.PORT || 4187)
const demo = process.env.CAMPUS_MODE !== 'private'
mkdirSync('data',{recursive:true})
const db = new DatabaseSync(demo ? 'data/demo.sqlite' : 'data/campus.sqlite')
const all = (sql,...args)=>db.prepare(sql).all(...args)
const one = (sql,...args)=>db.prepare(sql).get(...args)
const run = (sql,...args)=>db.prepare(sql).run(...args)
const token = ()=> randomBytes(32).toString('hex')
const digest = s=>createHash('sha256').update(s).digest('hex')
function password(s, salt=token()){
  return salt+':'+scryptSync(s,salt,64).toString('hex')
}
// Только для локального демосервера. Файл data/ не входит в сборку Pages.
const demoProfile=demo&&existsSync('data/demo-profile.json')
  ? JSON.parse(readFileSync('data/demo-profile.json','utf8')) : null
function check(condition,message='Нет доступа',status=403){
  if(!condition) throw Object.assign(new Error(message),{status})
}
function transaction(fn){
  db.exec('BEGIN IMMEDIATE')
  try {
    const value=fn()
    db.exec('COMMIT')
    return value
  } catch(e) {
    db.exec('ROLLBACK')
    throw e
  }
}
function day(delta=0){
  const d=new Date()
  d.setDate(d.getDate()+delta)
  return [d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-')
}
db.exec(`
PRAGMA foreign_keys=ON;
PRAGMA journal_mode=WAL;
PRAGMA busy_timeout=5000;
CREATE TABLE IF NOT EXISTS groups(id INTEGER PRIMARY KEY,name TEXT UNIQUE NOT NULL);
CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY,login TEXT UNIQUE,name TEXT,role TEXT,gid INTEGER REFERENCES groups,hash TEXT,active INTEGER DEFAULT 1,seen INTEGER DEFAULT 0);
CREATE TABLE IF NOT EXISTS sessions(key TEXT PRIMARY KEY,uid INTEGER REFERENCES users,expires INTEGER);
CREATE TABLE IF NOT EXISTS courses(id INTEGER PRIMARY KEY,name TEXT,gid INTEGER REFERENCES groups,teacher INTEGER REFERENCES users,UNIQUE(name,gid));
CREATE TABLE IF NOT EXISTS lessons(id INTEGER PRIMARY KEY,cid INTEGER REFERENCES courses,date TEXT,time TEXT,room TEXT,kind TEXT,topic TEXT,closed INTEGER DEFAULT 0,version INTEGER DEFAULT 0,UNIQUE(cid,date,time));
CREATE TABLE IF NOT EXISTS marks(lid INTEGER REFERENCES lessons,student INTEGER REFERENCES users,attendance TEXT,grade INTEGER,PRIMARY KEY(lid,student));
CREATE TABLE IF NOT EXISTS tasks(id INTEGER PRIMARY KEY,cid INTEGER REFERENCES courses,title TEXT,body TEXT,due TEXT);
CREATE TABLE IF NOT EXISTS answers(tid INTEGER REFERENCES tasks,student INTEGER REFERENCES users,body TEXT,grade INTEGER,feedback TEXT,PRIMARY KEY(tid,student));
CREATE TABLE IF NOT EXISTS tickets(id INTEGER PRIMARY KEY,student INTEGER REFERENCES users,lid INTEGER REFERENCES lessons,type TEXT,body TEXT,status TEXT,response TEXT DEFAULT '',created TEXT);
CREATE TABLE IF NOT EXISTS notes(id INTEGER PRIMARY KEY,uid INTEGER REFERENCES users,body TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS faculty_specialties(name TEXT PRIMARY KEY NOT NULL,faculty INTEGER NOT NULL CHECK(faculty BETWEEN 1 AND 4));
CREATE TABLE IF NOT EXISTS specialties(name TEXT PRIMARY KEY NOT NULL);
CREATE TABLE IF NOT EXISTS programs(
  gid INTEGER PRIMARY KEY REFERENCES groups, name TEXT NOT NULL, admission INTEGER NOT NULL,
  semesters INTEGER NOT NULL, mode TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS preferences(
  student INTEGER PRIMARY KEY REFERENCES users, accent TEXT NOT NULL, goal INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS results(
  id INTEGER PRIMARY KEY,student INTEGER NOT NULL REFERENCES users, cid INTEGER NOT NULL REFERENCES courses,
  term INTEGER NOT NULL, kind TEXT NOT NULL, score TEXT NOT NULL,date TEXT NOT NULL,version INTEGER DEFAULT 1,
  UNIQUE(student,cid,term));
CREATE TABLE IF NOT EXISTS lesson_details(lid INTEGER PRIMARY KEY REFERENCES lessons,homework TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS journal_extra(
  lid INTEGER REFERENCES lessons,student INTEGER REFERENCES users,late INTEGER,credit TEXT,
  comment TEXT,shared INTEGER,PRIMARY KEY(lid,student));
CREATE TABLE IF NOT EXISTS teacher_tags(
  teacher INTEGER REFERENCES users,student INTEGER REFERENCES users,tags TEXT,version INTEGER,PRIMARY KEY(teacher,student));
CREATE TABLE IF NOT EXISTS journal_log(
  id INTEGER PRIMARY KEY,teacher INTEGER REFERENCES users,lid INTEGER REFERENCES lessons,student INTEGER REFERENCES users,
  detail TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS faculty_profile(uid INTEGER PRIMARY KEY REFERENCES users,body TEXT NOT NULL);
CREATE TABLE IF NOT EXISTS faculty_hours(cid INTEGER PRIMARY KEY REFERENCES courses,hours INTEGER NOT NULL);
CREATE TABLE IF NOT EXISTS faculty_material(id INTEGER PRIMARY KEY,cid INTEGER REFERENCES courses,title TEXT,body TEXT,kind TEXT,created TEXT);
CREATE TABLE IF NOT EXISTS faculty_sheet(id INTEGER PRIMARY KEY,cid INTEGER REFERENCES courses,term INTEGER,kind TEXT,date TEXT,body TEXT,status TEXT,version INTEGER,teacher INTEGER REFERENCES users,UNIQUE(cid,term));
CREATE TABLE IF NOT EXISTS migrations(name TEXT PRIMARY KEY);
CREATE TABLE IF NOT EXISTS audit(id INTEGER PRIMARY KEY,actor INTEGER REFERENCES users,event TEXT,detail TEXT,created TEXT);
`)
const roles=['student','teacher','dean','admin']
function addUser(login,name,role,gid,pass){
  return run('INSERT INTO users(login,name,role,gid,hash) VALUES(?,?,?,?,?)',login,name,role,gid,password(pass)).lastInsertRowid
}
function note(uid,body){
  run('INSERT INTO notes(uid,body,created) VALUES(?,?,?)',uid,body,day())
}
// Шифры из графика ФЭП и программ конференций ИМСИТ (см. GROUPS.md).
const collegeGroups=[
  '25-СПО-ИСИП-01','25-СПО-ИСИП-03','23-СПО-ИСИП-06',
  '23-СПО-ДН-02','23-СПО-Дн-03','25-СПО-ТИК-01',
  '25-СПО-ПД-01','25-СПО-ПД-02','25-СПО-ПД-03','25-СПО-ПД-04','25-СПО-ПД-05',
  '24-СПО-ПД-01','24-СПО-ПД-02','24-СПО-ПД-03','24-СПО-ПД-04','24-СПО-ПД-05',
  '25-СПО-Ф-01','25-СПО-Ф-02','24-СПО-Ф-01','24-СПО-Ф-02',
  '25-СПО-ЭБУ-01','24-СПО-ЭБУ-01',
  '25-СПО-ОДЛ-01','25-СПО-ОДЛ-02','25-СПО-ОДЛ-03','25-СПО-ОДЛ-04','24-СПО-ОДЛ-01',
  '25-СПО-Ю-01','25-СПО-Ю-02','25-СПО-Ю-03',
  '25-СПО-БД-01','25-СПО-БД-02','24-СПО-БД-01'
]
const collegeFaculties=[
  {id:1,title:'Факультет цифровых технологий и кибербезопасности',dean:'Бочарова Ирина Михайловна',url:'https://imsit.ru/fspo/iio/',programs:[
    '09.02.06 · Сетевое и системное администрирование',
    '09.02.07 · Информационные системы и программирование',
    '09.02.09 · Веб-разработка',
    '09.02.10 · Разработка компьютерных игр, дополненной и виртуальной реальности',
    '09.02.11 · Разработка и управление программным обеспечением',
    '09.02.12 · Техническая эксплуатация и сопровождение информационных систем',
    '09.02.13 · Интеграция решений с применением технологий искусственного интеллекта',
    '25.02.08 · Эксплуатация беспилотных авиационных систем'
  ]},
  {id:2,title:'Факультет педагогики и социальных технологий',dean:'Авгайтис Лариса Сергеевна',url:'https://imsit.ru/fspo/pedigum/',programs:[
    '21.02.19 · Землеустройство',
    '42.02.01 · Реклама',
    '43.02.16 · Туризм и гостеприимство',
    '44.02.02 · Преподавание в начальных классах',
    '44.02.05 · Коррекционная педагогика в начальном образовании'
  ]},
  {id:3,title:'Факультет экономики и права',dean:'Годяева Марина Анатольевна',url:'https://imsit.ru/fspo/ecoipravo/',programs:[
    '38.02.01 · Экономика и бухгалтерский учет (по отраслям)',
    '38.02.03 · Операционная деятельность в логистике',
    '38.02.07 · Банковское дело',
    '38.02.06 · Финансы',
    '40.02.02 · Правоохранительная деятельность',
    '40.02.04 · Юриспруденция'
  ]},
  {id:4,title:'Факультет графики и дизайна',dean:'Дидик Сергей Анатольевич',url:'https://imsit.ru/fspo/hudtvor/',programs:[
    '43.02.17 · Технологии индустрии красоты',
    '54.02.01 · Дизайн (по отраслям)',
    '54.02.08 · Техника и искусство фотографии',
    '54.02.20 · Графический дизайнер'
  ]}
]
const catalogPrograms=collegeFaculties.flatMap(f=>f.programs)
const facultyFor=name=>collegeFaculties.find(f=>f.programs.some(s=>s.slice(0,8)===name.slice(0,8)))?.id
// Связи из шифров СПО не определяют форму обучения и продолжительность программы.
const groupCodes={ИСИП:'09.02.07',ДН:'54.02.01',ТИК:'43.02.17',ПД:'40.02.02',Ф:'38.02.06',ЭБУ:'38.02.01',ОДЛ:'38.02.03',Ю:'40.02.04',БД:'38.02.07'}
function facultyCatalog(){
  const custom=all('SELECT name,faculty FROM faculty_specialties')
  const legacy=all('SELECT name FROM specialties UNION SELECT name FROM programs')
  const faculties=collegeFaculties.map(f=>({...f,programs:[...f.programs,...custom.filter(s=>s.faculty===f.id).map(s=>s.name)].sort()}))
  const unassigned=legacy.filter(x=>!facultyFor(x.name)&&!custom.some(s=>s.name===x.name)).map(x=>x.name)
  const groups=all('SELECT g.*,p.name AS program FROM groups g LEFT JOIN programs p ON p.gid=g.id ORDER BY g.name')
  for(const g of groups){
    if(!g.program&&demo&&collegeGroups.includes(g.name)){
      const code=groupCodes[g.name.split('-')[2].toUpperCase()]
      g.program=catalogPrograms.find(s=>s.startsWith(code+' '))
    }
    const match=g.program&&faculties.find(f=>f.programs.some(s=>s.slice(0,8)===g.program.slice(0,8)))
    g.faculty=match?.id||0
    if(match)g.program=match.programs.find(s=>s.slice(0,8)===g.program.slice(0,8))
  }
  return {faculties,groups,unassigned}
}
const sampleName=demoProfile?.name||'Студент ИМСИТ'
const sampleGroup=demoProfile?.group||collegeGroups[0]
const designGroup='23-СПО-Дн-03'
function seed(){
  if(!demo){
    check(process.env.ADMIN_PASSWORD?.length>=10,'Задайте ADMIN_PASSWORD от 10 символов при первом запуске')
    addUser('admin','Администратор','admin',null,process.env.ADMIN_PASSWORD)
    return
  }
  run('INSERT INTO groups VALUES (1,?),(2,?)',sampleGroup,designGroup)
  const names=[sampleName,'Мария Соколова','Елена Белова','Андрей Крылов','Алина Власова','Даниил Лебедев','Анна Миронова','Артём Горин','Валерия Ким','Игорь Новиков','Полина Котова','Максим Орлов','Наталья Зорина']
  names.forEach((name,i)=>addUser(roles[i]||'user'+i,name,roles[i]||(i===12?'teacher':'student'),i===0||i>=4&&i<10?1:i===10||i===11?2:null,'Campus2026'))
  const courses=['Базы данных','Математика','Основы алгоритмизации','Английский язык','Компьютерные сети','Физика','Информатика']
  courses.forEach((name,i)=>run('INSERT INTO courses VALUES(?,?,?,?)',i+1,name,i===6?2:1,[1,3,5].includes(i)?13:2))
  const topics=['Связи между таблицами','Производная функции','Алгоритмы сортировки','IT professions','Сетевые протоколы','Электрическое поле','Графические редакторы']
  const times=['08:30','10:10','12:20','14:00']
  for(let n=-12;n<=10;n++){
    if(new Date(day(n)+'T12:00').getDay()===0)continue
    for(let i=0;i<4;i++){
      const c=(n*2+i+30)%6
      const lid=run('INSERT INTO lessons(cid,date,time,room,kind,topic,closed) VALUES(?,?,?,?,?,?,?)',c+1,day(n),times[i],String(201+c*12),['Практика','Лекция','Лабораторная','Практика'][i],topics[c],Number(n<0)).lastInsertRowid
      if(n<0)for(const sid of [1,5,6,7,8,9,10]){
        const missed=(lid+sid)%19===0
        run('INSERT INTO marks VALUES(?,?,?,?)',lid,sid,missed?'Н':'П',missed||i===1?null:3+(lid+sid)%3)
      }
    }
  }
  run("INSERT INTO lessons(cid,date,time,room,kind,topic) VALUES(7,?,'15:40','305','Практика','Компьютерная графика')",day())
}
if(!one('SELECT id FROM users LIMIT 1'))transaction(seed)
delete process.env.ADMIN_PASSWORD
// Новые демоданные добавляются один раз и только для исходных групп.
if(demo&&!one("SELECT 1 FROM migrations WHERE name='profile'"))transaction(()=>{
  const year=Number(day().slice(0,4))-(day().slice(5,7)<'09'?1:0)
  run("INSERT OR IGNORE INTO programs VALUES(1,?,?,8,'Очная')",'09.02.07 · Информационные системы и программирование',year-1)
  run("INSERT OR IGNORE INTO programs VALUES(2,?,?,8,'Очная')",'54.02.01 · Дизайн (по отраслям)',2023)
  for(const sid of [1,5,6,7,8,9,10]){
    for(const term of [1,2]){
      for(const cid of [1,2,3,4,5,6]){
        const standard=cid%3===0
        const score=standard?'Зачтено':String(4+(sid+term+cid)%2)
        const examDay=(term===1?year-1+'-12-':year+'-06-')+(13+cid*2)
        run('INSERT OR IGNORE INTO results(student,cid,term,kind,score,date) VALUES(?,?,?,?,?,?)',
          sid,cid,term,standard?'Зачёт':'Экзамен',score,examDay)
      }
    }
  }
  run("INSERT INTO migrations VALUES('profile')")
})
if(demo&&!one("SELECT 1 FROM migrations WHERE name='college-groups-2026'"))transaction(()=>{
  // Сохраняем идентификаторы для журналов и не меняем переименованные вручную записи.
  run("UPDATE users SET name=? WHERE id=1 AND role='student' AND login='student' AND name='Александр Волков'",sampleName)
  run("UPDATE groups SET name=? WHERE id=1 AND name='ИС-21'",sampleGroup)
  if(run("UPDATE groups SET name=? WHERE id=2 AND name='РК-12'",designGroup).changes){
    run("UPDATE programs SET name='54.02.01 · Дизайн (по отраслям)', admission=2023, semesters=8 WHERE gid=2 AND name='42.02.01 · Реклама'")
  }
  for(const name of collegeGroups)run('INSERT OR IGNORE INTO groups(name) VALUES(?)',name)
  run("INSERT INTO migrations VALUES('college-groups-2026')")
})
const bellTimes=['08:30','10:10','12:20','14:00','15:40','17:20']
function minutes(time){
  return Number(time.slice(0,2))*60+Number(time.slice(3))
}
function slotTaken(c,date,time,room,exclude=0){
  const busy=all(`SELECT l.time FROM lessons l JOIN courses c ON c.id=l.cid
    WHERE l.date=? AND l.id<>? AND (c.teacher=? OR c.gid=? OR lower(trim(l.room))=lower(?))`,date,exclude,c.teacher,c.gid,room)
  return busy.some(x=>Math.abs(minutes(x.time)-minutes(time))<90)
}
// Заполняем только свободные дни исходных демогрупп. Рабочая база не затрагивается.
function fillDemoCalendar(){
  const extra=[
    ['Основы дизайна',2,'Композиция плаката','Цвет и контраст'],
    ['Русский язык',13,'Деловая переписка','Редактирование текста'],
    ['Маркетинг',13,'Целевая аудитория','Позиционирование продукта'],
    ['Фотография',2,'Студийный свет','Обработка снимков'],
    ['История',13,'Города России','История Кубани']
  ]
  const design=[{...one('SELECT * FROM courses WHERE id=7'),topics:['Векторная графика','Основы типографики']}]
  for(const [name,teacher,...topics] of extra){
    run('INSERT OR IGNORE INTO courses(name,gid,teacher) VALUES(?,2,?)',name,teacher)
    design.push({...one('SELECT * FROM courses WHERE gid=2 AND name=?',name),topics})
  }
  const topics=[
    ['Ключи и индексы','Запросы к данным'],['Исследование функций','Применение производной'],
    ['Обработка строк','Поиск в массиве'],['Teamwork','Project presentation'],
    ['Маршрутизация','Локальные сети'],['Законы механики','Оптика']
  ]
  const systems=all('SELECT * FROM courses WHERE id BETWEEN 1 AND 6 ORDER BY id').map((c,i)=>({...c,topics:topics[i]}))
  const start=(new Date(day()+'T12:00').getDay()+6)%7
  for(let n=-start;n<42-start;n++){
    const d=day(n),weekday=(start+n)%7
    if(weekday===6)continue
    for(const pool of [systems,design]){
      const groupId=pool[0].gid
      const existing=all('SELECT cid FROM lessons l JOIN courses c ON c.id=l.cid WHERE c.gid=? AND l.date=?',groupId,d)
      if(existing.length&&!(groupId===2&&existing.length===1&&existing[0].cid===7))continue
      const used=new Set(existing.map(l=>l.cid))
      const slots=weekday===5?[0,1,2]:[[0,1,2,3],[1,2,3,4],[0,1,2],[0,1,2,3,4],[0,1,2,3]][weekday]
      for(const slot of slots){
        const room=String((groupId===1?200:300)+slot*4+weekday+1)
        const time=bellTimes[slot]
        const index=(n+slot+6*4)%pool.length
        const c=pool.slice(index).concat(pool.slice(0,index)).find(item=>!used.has(item.id)&&!slotTaken(item,d,time,room))
        if(!c)continue
        used.add(c.id)
        const kind=['Лекция','Практика','Лабораторная','Семинар'][(slot+weekday)%4]
        run('INSERT INTO lessons(cid,date,time,room,kind,topic) VALUES(?,?,?,?,?,?)',c.id,d,time,room,kind,c.topics[(n+slot+8)%2])
      }
    }
  }
  run("INSERT INTO migrations VALUES('calendar-1.2')")
}
if(demo&&!one("SELECT 1 FROM migrations WHERE name='calendar-1.2'"))transaction(fillDemoCalendar)
const cardCodes=new Map()
function cardAction(u,p){
  if(p.action==='issueCode'){
    check(u.role==='student')
    for(const [code,item] of cardCodes){
      if(item.id===u.id||item.until<=Date.now())cardCodes.delete(code)
    }
    let code
    do {code=String(randomInt(10000000,100000000))} while(cardCodes.has(code))
    cardCodes.set(code,{id:u.id,key:u.key,until:Date.now()+90000})
    return {code}
  }
  check(u.role==='dean'||u.role==='teacher')
  const k='verify:'+u.id
  const tries=(failures.get(k)||[]).filter(t=>t>Date.now()-60000)
  check(tries.length<10,'Повторите через минуту',429)
  failures.set(k,[...tries,Date.now()])
  const code=String(p.code).trim()
  const item=cardCodes.get(code)
  check(item&&item.until>Date.now(),'Код истёк или неверен',400)
  const student=one(`SELECT users.id,users.name,groups.name AS team FROM users
    JOIN groups ON groups.id=users.gid JOIN sessions ON sessions.uid=users.id
    WHERE users.id=? AND users.active=1 AND sessions.key=? AND sessions.expires>?`,item.id,item.key,Date.now())
  check(student,'Билет недоступен',400)
  cardCodes.delete(code)
  return student
}
db.exec('CREATE TABLE IF NOT EXISTS ui_theme(uid INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,name TEXT NOT NULL)')
const adminConsole=administration({db,one,all,run,check,valid})
const deanOffice=office({db,one,all,run,check,valid,day,note,addUser,minutes,demo})
const publicFields='id,name,role,gid,active'
db.exec(`
 CREATE TABLE IF NOT EXISTS correspondence(
 id INTEGER PRIMARY KEY, sender INTEGER NOT NULL REFERENCES users(id),
 recipient INTEGER NOT NULL REFERENCES users(id), body TEXT NOT NULL,
 created INTEGER NOT NULL, opened INTEGER NOT NULL DEFAULT 0);
 CREATE INDEX IF NOT EXISTS correspondence_pair ON correspondence(sender,recipient,id);
 CREATE INDEX IF NOT EXISTS correspondence_inbox ON correspondence(recipient,opened,sender);
`)
function contactsFor(u){
 if(!['student','teacher'].includes(u.role))return []
 const student=u.role==='student'
 const peers=student?
  all("SELECT DISTINCT p.id,p.name,p.gid FROM users p JOIN courses c ON c.teacher=p.id WHERE p.active=1 AND p.role='teacher' AND c.gid=?",u.gid):
  all("SELECT DISTINCT p.id,p.name,p.gid FROM users p JOIN courses c ON c.gid=p.gid WHERE p.active=1 AND p.role='student' AND c.teacher=?",u.id)
 const last=all(`SELECT m.id,m.body,m.sender,m.created,x.peer,x.unread FROM correspondence m JOIN
 (SELECT CASE WHEN sender=? THEN recipient ELSE sender END peer,max(id) latest,
 sum(CASE WHEN recipient=? AND opened=0 THEN 1 ELSE 0 END) unread FROM correspondence
 WHERE sender=? OR recipient=? GROUP BY peer) x ON m.id=x.latest`,u.id,u.id,u.id,u.id)
 const map=new Map(last.map(m=>[m.peer,m]))
 return peers.map(p=>{const m=map.get(p.id);return {...p,latest:m?.id||0,preview:m?.body.slice(0,100)||'',unread:m?.unread||0}})
 .sort((a,b)=>b.latest-a.latest||a.name.localeCompare(b.name,'ru'))
}
function correspondence(u,p){
 check(['student','teacher'].includes(u.role))
 const peers=contactsFor(u)
 if(!p.peer&&p.action==='inbox')return {peers}
 check(peers.some(x=>x.id===p.peer),'Собеседник недоступен')
 const peer=p.peer
 if(p.action==='message'){
   valid(typeof p.body==='string'&&p.body.trim().length>0&&p.body.length<=2000,'Введите от 1 до 2000 символов')
   run('INSERT INTO correspondence(sender,recipient,body,created) VALUES(?,?,?,?)',u.id,peer,p.body.trim(),Date.now())
 }
 const before=p.before||Number.MAX_SAFE_INTEGER
 valid(Number.isSafeInteger(before)&&before>0)
 const rows=all(`SELECT * FROM correspondence WHERE id<? AND ((sender=? AND recipient=?) OR (sender=? AND recipient=?)) ORDER BY id DESC LIMIT 61`,before,u.id,peer,peer,u.id)
 let changed=p.action==='message'
 if(p.read&&rows.length){
   const count=run('UPDATE correspondence SET opened=1 WHERE recipient=? AND sender=? AND opened=0 AND id BETWEEN ? AND ?',u.id,peer,rows[Math.min(59,rows.length-1)].id,rows[0].id).changes
   if(count)changed=true
 }
 return {peers:changed?contactsFor(u):peers,rows:rows.slice(0,60).reverse(),older:rows.length>60,changed}
}


function checkCabinetAccess(u,p){
  if(u.role==='dean')check(['setTheme','scheduleDirectory','scheduleDay','user','editPerson','toggle',
    'group','specialty','program','course','lesson','reschedule','password'].includes(p.action))
}
function state(u){
  const dean=u.role==='dean'
  const catalog=dean?facultyCatalog():null
  const student=u.role==='student', teacher=u.role==='teacher', admin=u.role==='admin'
  const courses=admin||u.role==='dean'?all('SELECT * FROM courses'):all('SELECT * FROM courses WHERE '+(teacher?'teacher=?':'gid=?'),teacher?u.id:u.gid)
  const ids=courses.map(c=>c.id).join(',')||'0'
  const fields=admin||dean?publicFields+',login':publicFields
  let users=all('SELECT '+fields+' FROM users')
  if(dean)users=users.filter(x=>['teacher','student'].includes(x.role))
  if(student)users=users.filter(x=>x.id===u.id||courses.some(c=>c.teacher===x.id))
  if(teacher)users=users.filter(x=>x.id===u.id||courses.some(c=>c.gid===x.gid))
  const mine=student?' AND student='+u.id:''
  const lessons=admin?[]:all('SELECT l.*,d.homework FROM lessons l LEFT JOIN lesson_details d ON d.lid=l.id WHERE cid IN ('+ids+') ORDER BY date,time')
  const tickets=student?all("SELECT lid,status FROM tickets WHERE student=? AND lid IS NOT NULL AND status='Исполнено'",u.id):[]
  return {theme:one('SELECT name FROM ui_theme WHERE uid=?',u.id)?.name,faculties:catalog?.faculties,unassigned:catalog?.unassigned,
    office:dean?{posts:[],archivedCourses:[]}:deanOffice.state(u),me:{id:u.id,name:u.name,login:u.login,role:u.role,gid:u.gid,seen:u.seen},today:day(),demo,users,courses,
    groups:catalog?.groups||all('SELECT * FROM groups').filter(g=>admin||courses.some(c=>c.gid===g.id)||g.id===u.gid),
    lessons,peers:contactsFor(u),tickets,bellTimes,
    faculty:teacher?JSON.parse(one('SELECT body FROM faculty_profile WHERE uid=?',u.id)?.body||'null'):null,
    hours:teacher?all('SELECT * FROM faculty_hours WHERE cid IN ('+ids+')'):[],
    materials:teacher||student?all('SELECT * FROM faculty_material WHERE cid IN ('+ids+') ORDER BY id DESC'):[],
    sheets:teacher?all('SELECT * FROM faculty_sheet WHERE cid IN ('+ids+') ORDER BY id DESC').map(x=>({...x,rows:JSON.parse(x.body),body:undefined})):[],
    extras:admin?[]:all(`SELECT e.lid,e.student,e.late,e.credit,
      CASE WHEN ? OR (? AND e.shared) THEN e.comment ELSE '' END AS comment,e.shared
      FROM journal_extra e JOIN lessons l ON l.id=e.lid WHERE l.cid IN (${ids})${mine}
      AND (? OR e.late OR e.credit<>'' OR (? AND e.shared))`,+teacher,+student,+teacher,+student),
    tags:teacher?all('SELECT student,tags,version FROM teacher_tags WHERE teacher=?',u.id).map(t=>({...t,tags:JSON.parse(t.tags)})):[],
    journalLog:teacher?all('SELECT lid,student,detail,created FROM journal_log WHERE teacher=? ORDER BY id DESC LIMIT 300',u.id):[],
    programs:teacher?all('SELECT * FROM programs WHERE gid IN (SELECT gid FROM courses WHERE teacher=?)',u.id):student?all('SELECT * FROM programs WHERE gid=?',u.gid):u.role==='dean'?all('SELECT * FROM programs'):[],
    prefs:student?one('SELECT accent,goal FROM preferences WHERE student=?',u.id)||{accent:'sea',goal:90}:null,
    results:student||u.role==='dean'?all('SELECT * FROM results WHERE 1=1'+mine+' ORDER BY term DESC,date DESC,id DESC'):[],
    marks:admin?[]:all('SELECT * FROM marks WHERE lid IN (SELECT id FROM lessons WHERE cid IN ('+ids+'))'+mine),
    notes:all("SELECT * FROM notes WHERE uid=? AND body NOT LIKE 'Новое задание%' AND body NOT LIKE 'Задание проверено%' AND body NOT LIKE 'Ответ на задание%' AND body NOT LIKE 'Заявление №%' ORDER BY id DESC LIMIT 60",u.id),
    admin:admin?adminConsole.state(u):undefined,audit:[]}
}
function valid(value,message='Проверьте заполнение полей'){
  check(value,message,400)
}
function scheduleLookup(u,p){
  check(['student','teacher','dean'].includes(u.role))
  if(p.action==='scheduleDirectory')return {
    group:all('SELECT id,name FROM groups ORDER BY name'),
    teacher:all("SELECT id,name FROM users WHERE role='teacher' AND active=1 ORDER BY name")
  }
  valid(['group','teacher'].includes(p.kind)&&Number.isSafeInteger(p.id)&&p.id>0)
  const d=p.date
  valid(typeof d==='string'&&/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d))
  const column=p.kind==='group'?'c.gid':'c.teacher'
  return all(`SELECT l.time,l.kind,l.room,c.name,g.name AS team,t.name AS teacher
    FROM lessons l JOIN courses c ON c.id=l.cid JOIN groups g ON g.id=c.gid
    JOIN users t ON t.id=c.teacher AND t.role='teacher'
    WHERE l.date=? AND ${column}=? ORDER BY l.time,g.name`,d,p.id)
}
function change(u,p){
  if(p.action==='setTheme'){
    valid(['light','dark','mint','lilac','peach','aurora'].includes(p.theme),'Неизвестная тема')
    run('INSERT OR REPLACE INTO ui_theme(uid,name) VALUES(?,?)',u.id,p.theme)
    return
  }
  if(/^o[A-Z]/.test(p.action))return deanOffice.edit(u,p)
  const allow=(...roles)=>check(roles.includes(u.role))
  const field=(k,max=150)=>{
    valid(typeof p[k]==='string'&&p[k].trim()&&p[k].length<=max)
    return p[k].trim()
  }
  const id=k=>{const n=Number(p[k]);valid(Number.isSafeInteger(n)&&n>0);return n}
  const date=k=>{
    const d=field(k)
    valid(/^\d{4}-\d\d-\d\d$/.test(d)&&Number.isFinite(Date.parse(d))&&new Date(d).toISOString().startsWith(d))
    return d
  }
  const course=cid=>{
    const c=one('SELECT * FROM courses WHERE id=?',cid)
    check(c&&(u.role==='dean'||u.role==='teacher'&&c.teacher===u.id||u.role==='student'&&c.gid===u.gid))
    return c
  }
  const students=gid=>all("SELECT id FROM users WHERE gid=? AND role='student' AND active=1",gid)
  const audit=(event,detail)=>run('INSERT INTO audit(actor,event,detail,created) VALUES(?,?,?,?)',u.id,event,detail,new Date().toISOString())
  const grade=g=>{valid(['2','3','4','5'].includes(String(g)));return Number(g)}
  switch(p.action){
    case 'facultyProfile':{
      allow('teacher')
      const body={}
      for(const key of ['department','position','email','office','consultation','about','education','accent','start']){
        valid(typeof p[key]==='string'&&p[key].length<=(key==='about'?600:140))
        body[key]=p[key].trim()
      }
      valid(!body.email||/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email),'Проверьте адрес почты')
      valid(['sea','violet','mint','sky'].includes(body.accent)&&['home','schedule','journal'].includes(body.start))
      run('INSERT OR REPLACE INTO faculty_profile VALUES(?,?)',u.id,JSON.stringify(body))
      break
    }
    case 'facultyHours':{
      allow('teacher')
      const c=course(id('cid')),hours=id('hours')
      valid(hours<=5000)
      run('INSERT OR REPLACE INTO faculty_hours VALUES(?,?)',c.id,hours)
      break
    }
    case 'facultyMaterial':{
      allow('teacher')
      const c=course(id('cid')),kind=field('kind',30)
      valid(['Лекция','Практикум','Памятка'].includes(kind))
      run('INSERT INTO faculty_material(cid,title,body,kind,created) VALUES(?,?,?,?,?)',c.id,field('title'),field('body',6000),kind,day())
      break
    }
    case 'facultyPlan':{
      allow('teacher')
      const l=one('SELECT * FROM lessons WHERE id=?',id('lid'))
      check(l)
      course(l.cid)
      valid(Number(p.version)===l.version,'Занятие уже изменено. Обновите страницу.')
      valid(typeof p.homework==='string'&&p.homework.length<=1500)
      run('UPDATE lessons SET topic=?,version=version+1 WHERE id=?',field('topic',300),l.id)
      run('INSERT OR REPLACE INTO lesson_details VALUES(?,?)',l.id,p.homework.trim())
      audit('КТП','Тема занятия № '+l.id)
      break
    }
    case 'facultySheet':{
      allow('teacher')
      const c=course(id('cid')),term=id('term'),kind=field('kind'),d=date('date')
      const program=one('SELECT * FROM programs WHERE gid=?',c.gid)
      valid(program&&term<=program.semesters&&d>=program.admission+'-09-01'&&d<=day(),'Проверьте семестр и дату')
      valid(['Экзамен','Зачёт','Дифф. зачёт','Практика'].includes(kind))
      const old=one('SELECT * FROM faculty_sheet WHERE cid=? AND term=?',c.id,term)
      valid(!old||!deanOffice.get('locked',old.id).date,'Ведомость закрыта')
      valid((old?.version||0)===Number(p.version)&&old?.status!=='На проверке','Ведомость уже изменена или передана')
      const rows=students(c.gid).map(({id:student})=>{
        const score=p['result'+student]||''
        valid(!score||(kind==='Зачёт'?['Зачтено','Не зачтено']:['2','3','4','5']).includes(score))
        const version=one('SELECT version FROM results WHERE cid=? AND term=? AND student=?',c.id,term,student)?.version||0
        return {student,score,version}
      }).filter(x=>x.score)
      valid(rows.length,'Укажите хотя бы один результат')
      const status=p.send==='on'?'На проверке':'Черновик'
      run(`INSERT INTO faculty_sheet(cid,term,kind,date,body,status,version,teacher) VALUES(?,?,?,?,?,?,1,?)
          ON CONFLICT(cid,term) DO UPDATE SET kind=excluded.kind,date=excluded.date,body=excluded.body,status=excluded.status,version=version+1,teacher=excluded.teacher`,
          c.id,term,kind,d,JSON.stringify(rows),status,u.id)
      if(status==='На проверке')for(const x of all("SELECT id FROM users WHERE role='dean' AND active=1"))note(x.id,'На проверке ведомость · '+c.name)
      audit('Ведомость',c.name+' · '+term+' · '+status)
      break
    }
    case 'facultyDecision':{
      allow('dean')
      const sheet=one('SELECT * FROM faculty_sheet WHERE id=?',id('id'))
      valid(sheet&&sheet.status==='На проверке'&&sheet.version===Number(p.version),'Обновите список ведомостей')
      valid(['Вернуть','Утвердить'].includes(p.decision))
      const approve=p.decision==='Утвердить'
      if(approve)for(const r of JSON.parse(sheet.body)){
        change(u,{action:'result',cid:sheet.cid,term:sheet.term,date:sheet.date,kind:sheet.kind,...r,reason:'Ведомость № '+sheet.id})
      }
      const status=approve?'Утверждена':'Возвращена'
      run('UPDATE faculty_sheet SET status=?,version=version+1 WHERE id=?',status,sheet.id)
      note(sheet.teacher,'Ведомость № '+sheet.id+' · '+status)
      audit('Ведомость','№ '+sheet.id+' · '+status)
      break
    }
    case 'preferences':{
      allow('student')
      const goal=id('goal')
      valid(goal>=50&&goal<=100&&['sea','sky','violet','mint'].includes(p.accent))
      run('INSERT OR REPLACE INTO preferences VALUES(?,?,?)',u.id,p.accent,goal)
      break
    }
    case 'specialty':{
      allow('dean')
      const code=field('code',8),name=field('name',140)
      valid(/^\d{2}\.\d{2}\.\d{2}$/.test(code),'Укажите код в формате 09.02.07')
      const full=code+' · '+name,faculty=id('faculty')
      valid(collegeFaculties.some(f=>f.id===faculty),'Выберите факультет')
      valid(!facultyFor(full),'Такой код уже зарегистрирован')
      valid(!one('SELECT 1 FROM specialties WHERE name LIKE ? UNION SELECT 1 FROM programs WHERE name LIKE ?',code+' %',code+' %'),'Такой код уже зарегистрирован')
      run('INSERT INTO specialties VALUES(?)',full)
      run('INSERT INTO faculty_specialties VALUES(?,?)',full,faculty)
      audit('Добавлена специальность',full)
      break
    }
    case 'program':{
      allow('dean')
      const gid=id('gid'),admission=id('admission'),semesters=id('semesters')
      valid(admission>=1990&&admission<=Number(day().slice(0,4))+1&&semesters>=1&&semesters<=12)
      valid(['Очная','Заочная','Очно-заочная'].includes(p.mode))
      valid(!one('SELECT 1 FROM results r JOIN courses c ON c.id=r.cid WHERE c.gid=? AND term>?',gid,semesters),'В зачётках уже есть результаты следующих семестров')
      const program=field('name',160)
      const faculty=id('faculty')
      valid(collegeFaculties.find(f=>f.id===faculty)?.programs.includes(program)||
        one('SELECT 1 FROM faculty_specialties WHERE name=? AND faculty=?',program,faculty),'Выберите программу факультета')
      run('INSERT OR IGNORE INTO specialties SELECT name FROM programs WHERE gid=?',gid)
      run('INSERT OR REPLACE INTO programs VALUES(?,?,?,?,?)',gid,program,admission,semesters,p.mode)
      audit('Программа группы','№ '+gid+' · '+field('name'))
      break
    }
    case 'result':{
      allow('dean')
      const c=course(id('cid')),sid=id('student'),term=id('term')
      check(one("SELECT id FROM users WHERE id=? AND gid=? AND role='student' AND active=1",sid,c.gid))
      const program=one('SELECT * FROM programs WHERE gid=?',c.gid)
      valid(program&&term<=program.semesters,'Уточните программу группы и номер семестра')
      const kind=field('kind'),score=field('score'),d=date('date')
      valid(['Экзамен','Зачёт','Дифф. зачёт','Практика'].includes(kind))
      valid(kind==='Зачёт'?['Зачтено','Не зачтено'].includes(score):['2','3','4','5'].includes(score),'Проверьте вид аттестации и оценку')
      valid(d<=day()&&d>=program.admission+'-09-01','Дата должна быть в период обучения и не позднее сегодняшней')
      const sheet=one('SELECT id FROM faculty_sheet WHERE cid=? AND term=?',c.id,term)
      valid(!sheet||!deanOffice.get('locked',sheet.id).date,'Ведомость закрыта')
      const old=one('SELECT * FROM results WHERE student=? AND cid=? AND term=?',sid,c.id,term)
      valid(Number(p.version)===(old?.version||0),'Такая запись уже есть или была изменена. Обновите список.')
      const reason=old?field('reason',300):''
      run(`INSERT INTO results(student,cid,term,kind,score,date) VALUES(?,?,?,?,?,?)
        ON CONFLICT(student,cid,term) DO UPDATE SET kind=excluded.kind,score=excluded.score,date=excluded.date,version=version+1`,
        sid,c.id,term,kind,score,d)
      audit('Зачётная книжка','Ученик № '+sid+' · '+c.name+' · семестр '+term+' · '+(old?old.score+' → ':'')+score+' '+reason)
      note(sid,'Зачётка · '+c.name+' · '+score)
      break
    }
    case 'seen':
      run('UPDATE users SET seen=? WHERE id=?',one('SELECT coalesce(max(id),0) n FROM notes WHERE uid=?',u.id).n,u.id)
      break
    case 'password':{
      check(!demo||u.id>4,'Для демонстрационной роли пароль фиксирован')
      const current=field('current')
      check(password(current,u.hash.split(':')[0])===u.hash,'Текущий пароль неверен')
      const pass=field('pass')
      valid(pass.length>=10,'Минимум 10 символов')
      run('UPDATE users SET hash=? WHERE id=?',password(pass),u.id)
      run('DELETE FROM sessions WHERE uid=? AND key<>?',u.id,u.key)
      audit('Смена пароля',u.login)
      break
    }
    case 'group':{
      allow('admin','dean')
      const name=field('name',40)
      valid(!all('SELECT name FROM groups').some(g=>g.name.toLowerCase()===name.toLowerCase()),'Такая группа уже есть')
      const gid=run('INSERT INTO groups(name) VALUES(?)',name).lastInsertRowid
      if(u.role==='dean')change(u,{...p,action:'program',name:p.program,gid})
      audit('Создана группа',name)
      break
    }
    case 'user':{
      check(u.role==='admin'||u.role==='dean'&&['student','teacher'].includes(p.role))
      const login=field('login',40).toLowerCase(),role=field('role'),pass=field('pass')
      valid(roles.includes(role)&&/^[a-z0-9._-]{3,40}$/.test(login)&&pass.length>=10,'Логин от 3 латинских символов, пароль от 10 символов')
      addUser(login,field('name',80),role,role==='student'?id('gid'):null,pass)
      audit('Создан пользователь',login+' · '+role)
      break
    }
    case 'editPerson':{
      allow('dean')
      const uid=id('id'),person=one("SELECT role,login,gid FROM users WHERE id=? AND role IN ('student','teacher')",uid)
      check(person)
      const gid=person.role==='student'?id('gid'):null
      const login=field('login',40).toLowerCase()
      valid(/^[a-z0-9._-]{3,40}$/.test(login),'Проверьте логин')
      check(!demo||uid>4||login===person.login,'Логин демонстрационной роли фиксирован')
      run('UPDATE users SET name=?,login=?,gid=? WHERE id=?',field('name',80),login,gid,uid)
      if(gid!==person.gid||login!==person.login)run('DELETE FROM sessions WHERE uid=?',uid)
      audit('Изменён профиль','№ '+uid+' · '+login)
      break
    }
    case 'toggle':{
      allow('admin','dean')
      if(u.role==='dean')check(one("SELECT id FROM users WHERE id=? AND role IN ('teacher','student')",id('id')))
      const uid=id('id')
      check(!demo||uid>4,'Демонстрационные роли всегда доступны')
      check(uid!==u.id&&one('SELECT id FROM users WHERE id=?',uid))
      run('UPDATE users SET active=1-active WHERE id=?',uid)
      run('DELETE FROM sessions WHERE uid=?',uid)
      audit('Изменён доступ','Пользователь № '+uid)
      break
    }
    case 'course':
      allow('admin','dean')
      valid(one("SELECT id FROM users WHERE id=? AND role='teacher' AND active=1",id('teacher')))
      run('INSERT INTO courses(name,gid,teacher) VALUES(?,?,?)',field('name'),id('gid'),id('teacher'))
      audit('Назначена дисциплина',field('name'))
      break
    case 'reschedule':
    case 'lesson':{
      allow('dean')
      const c=course(id('cid')),d=date('date'),t=field('time'),room=field('room',30)
      valid(one("SELECT 1 FROM users WHERE id=? AND active=1 AND role='teacher'",c.teacher),'Преподаватель отключён')
      const info=deanOffice.get('room',room.toUpperCase())
      valid(!info.capacity||students(c.gid).length<=info.capacity,'Недостаточно мест в аудитории')
      valid(/^([01]\d|2[0-3]):[0-5]\d$/.test(t))
      const lid=p.action==='reschedule'?id('lid'):0
      valid(!slotTaken(c,d,t,room,lid),'На это время уже заняты группа, преподаватель или аудитория')
      const topic=field('topic'),kind=field('kind',30)
      if(lid){
        const prev=one('SELECT * FROM lessons WHERE id=?',lid)
        valid(prev&&!prev.closed&&!one('SELECT 1 FROM marks WHERE lid=? UNION SELECT 1 FROM journal_extra WHERE lid=?',lid,lid),'Занятие уже проведено или содержит отметки')
        valid(prev.version===Number(p.version),'Пара уже изменена. Обновите расписание.')
        valid(prev.cid===c.id,'Дисциплина не совпадает')
        run('UPDATE lessons SET date=?,time=?,room=?,topic=?,kind=?,version=version+1 WHERE id=?',d,t,room,topic,kind,lid)
        for(const x of [...students(c.gid),{id:c.teacher}])note(x.id,'Изменена пара · '+c.name+' · '+d+' '+t+' · ауд. '+room)
        audit('Изменена пара',c.name+' · '+prev.date+' '+prev.time+' → '+d+' '+t)
        break
      }
      run('INSERT INTO lessons(cid,date,time,room,topic,kind) VALUES(?,?,?,?,?,?)',c.id,d,t,room,topic,kind)
      for(const x of [...students(c.gid),{id:c.teacher}])note(x.id,'Новая пара · '+c.name+' · '+d+' '+t)
      audit('Добавлена пара',c.name+' '+d+' '+t)
      break
    }
    case 'teacherTags':{
      allow('teacher')
      const sid=id('student')
      check(students(course(id('cid')).gid).some(x=>x.id===sid))
      valid(Array.isArray(p.tags)&&p.tags.length<=12&&p.tags.every(t=>t&&typeof t.text==='string'&&t.text.trim()&&t.text.length<=80&&Number.isInteger(t.color)&&t.color>=0&&t.color<5))
      const ver=one('SELECT version FROM teacher_tags WHERE teacher=? AND student=?',u.id,sid)?.version||0
      valid(p.version===ver,'Пометки изменились. Обновите журнал.')
      run('INSERT OR REPLACE INTO teacher_tags VALUES(?,?,?,?)',u.id,sid,JSON.stringify(p.tags.map(t=>({text:t.text.trim(),color:t.color}))),ver+1)
      break
    }
    case 'journal':{
      allow('teacher')
      const l=one('SELECT * FROM lessons WHERE id=?',id('lid'))
      check(l)
      const c=course(l.cid), roster=new Set(students(c.gid).map(x=>x.id))
      valid(l.date<=day(),'Нельзя провести занятие будущей датой')
      valid(l.version===p.version,'Пара изменена в другом окне. Обновите журнал.')
      valid(Array.isArray(p.rows)&&p.rows.length<=roster.size)
      function record(sid,detail){
        run('INSERT INTO journal_log(teacher,lid,student,detail,created) VALUES(?,?,?,?,?)',u.id,l.id,sid,detail,new Date().toISOString())
        audit('Запись журнала','Пара № '+l.id+(sid?' · учащийся № '+sid:'')+' · '+detail)
      }
      if(p.topic!==undefined){
        const topic=field('topic',300)
        valid(typeof p.homework==='string'&&p.homework.length<=1500)
        run('UPDATE lessons SET topic=? WHERE id=?',topic,l.id)
        run('INSERT OR REPLACE INTO lesson_details VALUES(?,?)',l.id,p.homework.trim())
        record(null,'Обновлены тема и домашнее задание')
      }
      for(const row of p.rows){
        valid(row&&roster.delete(row.student))
        const sid=row.student
        const old=one('SELECT * FROM marks WHERE lid=? AND student=?',l.id,sid)
        const extra=one('SELECT * FROM journal_extra WHERE lid=? AND student=?',l.id,sid)
        const att=row.attendance, late=Number(att==='ОП')
        valid(['','П','Н','У','ОП'].includes(att))
        const attending=att==='П'||late
        const credit=['ЗЧ','НЗ'].includes(row.grade)?row.grade:''
        const g=row.grade===''||credit?null:grade(row.grade)
        valid(!(g||credit)||attending,'Оценку можно поставить только присутствующему')
        valid(typeof row.comment==='string'&&row.comment.length<=600&&typeof row.shared==='boolean')
        const comment=row.comment.trim(),shared=Number(comment!==''&&row.shared)
        const before=[extra?.late?'ОП':old?.attendance||'',old?.grade||extra?.credit||'']
        const after=[att,g||credit]
        const changed=before[0]!==after[0]||before[1]!==after[1]
        const notesChanged=(extra?.comment||'')!==comment||(extra?.shared||0)!==shared
        if(!changed&&!notesChanged)continue
        if(attending)run("UPDATE tickets SET status='Отозвано',response='Посещение исправлено' WHERE lid=? AND student=? AND status NOT IN ('Исполнено','Отклонено','Отозвано')",l.id,sid)
        if(att)run('INSERT OR REPLACE INTO marks VALUES(?,?,?,?)',l.id,sid,late?'П':att,g)
        else run('DELETE FROM marks WHERE lid=? AND student=?',l.id,sid)
        if(credit||late||comment)run('INSERT OR REPLACE INTO journal_extra VALUES(?,?,?,?,?,?)',l.id,sid,late,credit,comment,shared)
        else run('DELETE FROM journal_extra WHERE lid=? AND student=?',l.id,sid)
        const label=pair=>pair.filter(Boolean).join(' ')||'—'
        if(changed||shared)note(sid,'Журнал · '+c.name+' · '+l.date+' · '+label(after)+(shared?' · Комментарий':''))
        record(sid,[changed?label(before)+' → '+label(after):'',notesChanged?'Комментарий '+(comment?'обновлён':'удалён'):''].filter(Boolean).join(' · '))
      }
      const filled=one("SELECT count(*) n FROM marks m JOIN users s ON s.id=m.student WHERE lid=? AND s.active=1 AND s.gid=? AND s.role='student'",l.id,c.gid).n
      const count=students(c.gid).length
      run('UPDATE lessons SET closed=?,version=version+1 WHERE id=?',Number(count>0&&filled===count),l.id)
      break
    }
    default:valid(false)
  }
}

const assets={
  '/connect.js':['connect.js','text/javascript; charset=utf-8'],
  '/connect.css':['connect.css','text/css; charset=utf-8'],
  '/themes.css':['themes.css','text/css; charset=utf-8'],
  '/admin.js':['admin.js','text/javascript; charset=utf-8'],
  '/admin.css':['admin.css','text/css; charset=utf-8'],
  '/office.css':['office.css','text/css; charset=utf-8'],
  '/office.js':['office.js','text/javascript; charset=utf-8'],
  '/files.js':['files.js','text/javascript; charset=utf-8'],
  '/fflate.js':['fflate.js','text/javascript; charset=utf-8'],
  '/':['local.html','text/html; charset=utf-8'],
  '/qr.js':['node_modules/qrcode-generator/qrcode.js','text/javascript'],
  '/progress.js':['progress.js','text/javascript; charset=utf-8'],
  '/progress.css':['progress.css','text/css; charset=utf-8'],
  '/faculty.js':['faculty.js','text/javascript; charset=utf-8'],
  '/faculty.css':['faculty.css','text/css; charset=utf-8'],
  '/desk.js':['desk.js','text/javascript; charset=utf-8'],
  '/desk.css':['desk.css','text/css; charset=utf-8'],
  '/journal.js':['journal.js','text/javascript; charset=utf-8'],
  '/journal.css':['journal.css','text/css; charset=utf-8'],
  '/schedule.js':['schedule.js','text/javascript; charset=utf-8'],
  '/schedule.css':['schedule.css','text/css; charset=utf-8'],
  '/student.js':['student.js','text/javascript; charset=utf-8'],
  '/student.css':['student.css','text/css; charset=utf-8'],
  '/app.js':['app.js','text/javascript; charset=utf-8'],
  '/style.css':['style.css','text/css; charset=utf-8'],
  '/icons.js':['node_modules/lucide/dist/umd/lucide.min.js','text/javascript'],
  '/favicon.ico':['favicon.ico','image/x-icon'],
  '/imsit-svg.svg':['imsit-svg.svg','image/svg+xml'],
  '/imsit-svg-2.svg':['imsit-svg-2.svg','image/svg+xml'],
  '/campus.svg':['campus.svg','image/svg+xml'],
  ...Object.fromEntries(['cyrillic','latin'].map(lang=>['/'+lang+'.woff2',['node_modules/@fontsource-variable/manrope/files/manrope-'+lang+'-wght-normal.woff2','font/woff2']]))
}
const failures=new Map()
http.createServer(async(req,res)=>{
  res.setHeader('Cache-Control','no-store')
  res.setHeader('X-Content-Type-Options','nosniff')
  res.setHeader('Content-Security-Policy',"default-src 'self'; connect-src 'self' https://imsit.ru; img-src 'self' data: https://imsit.ru; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'")
  const send=(data,status=200)=>{
    res.writeHead(status,{'Content-Type':'application/json; charset=utf-8'})
    res.end(JSON.stringify(data))
  }
  try{
    check(['127.0.0.1:'+port,'localhost:'+port].includes(req.headers.host))
    if(req.method==='GET'&&req.url==='/news-covers')return send(await newsCovers())
    if(req.method==='GET'&&Object.hasOwn(assets,req.url)){
      const [path,type]=assets[req.url]
      res.setHeader('Content-Type',type)
      return res.end(readFileSync(path))
    }
    check(req.url==='/api'&&req.method==='POST'&&req.headers['content-type']==='application/json'&&req.headers.origin==='http://'+req.headers.host)
    let raw=''
    req.setEncoding('utf8')
    for await(const part of req){raw+=part;valid(raw.length<3200000)}
    const p=JSON.parse(raw)
    valid(p&&typeof p==='object')
    const key=digest(req.headers.cookie?.match(/(?:^|; )imsit_cabinet=([a-f0-9]+)/)?.[1]||'')
    const u=one('SELECT users.*,sessions.key FROM users JOIN sessions ON users.id=sessions.uid WHERE key=? AND expires>? AND active=1',key,Date.now())
    if(p.action==='login'){
      const login=String(p.login).trim().toLowerCase().slice(0,40)
      const now=Date.now()
      const tries=(failures.get(login)||[]).filter(t=>t>now-60000)
      if(tries.length>=8)adminConsole.record(req,null,'Лимит попыток',login)
      check(tries.length<8,'Повторите через минуту',429)
      const user=one('SELECT * FROM users WHERE login=?',login)
      if(!user?.active||!timingSafeEqual(Buffer.from(user.hash),Buffer.from(password(String(p.pass).trim(),user.hash.split(':')[0])))){
        adminConsole.record(req,user,'Отказ',login)
        failures.set(login,[...tries,now])
        check(false,'Неверный логин или пароль',401)
      }
      failures.delete(login)
      const sid=token()
      user.key=digest(sid)
      transaction(()=>{
        run('DELETE FROM sessions WHERE key=? OR expires<=?',key,now)
        run('INSERT INTO sessions VALUES(?,?,?)',user.key,user.id,now+43200000)
        adminConsole.open(req,user,user.key)
      })
      res.setHeader('Set-Cookie','imsit_cabinet='+sid+'; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200')
      return send(state(user))
    }
    if(p.action==='logout'){
      if(u)adminConsole.record(req,u,'Выход')
      run('DELETE FROM sessions WHERE key=?',key)
      res.setHeader('Set-Cookie','imsit_cabinet=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0')
      return send({demo})
    }
    if(!u&&p.action==='state')return send({demo})
    check(u,'Войдите снова',401)
    adminConsole.touch(req,key)
    if(p.action!=='state'){
      check(p.actor===u.id,'Учётная запись изменилась. Обновите страницу.')
      checkCabinetAccess(u,p)
      if(['inbox','message'].includes(p.action))return send(correspondence(u,p))
      if(['scheduleDirectory','scheduleDay'].includes(p.action))return send(scheduleLookup(u,p))
      if(['issueCode','verifyCode'].includes(p.action))return send(cardAction(u,p))
      if(p.action==='oDownload')return send(deanOffice.attachment(u,p.id))
      transaction(()=>adminConsole.track(req,u,p,change))
    }
    send(state(u))
  }catch(err){
    if(err.message.includes('constraint failed'))return send({error:'Такая запись уже существует или связанный объект недоступен'},409)
    if(!err.status)console.error(err.message)
    send({error:err.status?err.message:'Ошибка обработки запроса'},err.status||500)
  }
}).listen(port,'127.0.0.1',()=>console.log('Цифровой кабинет ИМСИТ · http://127.0.0.1:'+port))
