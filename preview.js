// Standalone demonstration. No network API, real authentication or live data.
function previewLogin(){
 const info=window.previewTemporary?'Браузер ограничил хранение. Изменения действуют до перезагрузки.':'Изменения остаются в этом браузере. Для смены роли нажмите «Выйти».'
 app.innerHTML='<div class="login"><div class="illustration">'+logo+'<div class="claim"><h1>Цифровой кабинет</h1><p>Академический колледж ИМСИТ</p></div><img src="campus.svg" alt="Иллюстрация академии"></div>'+
 '<div class="auth"><div class="box">'+span('Демонстрационная версия')+'<h1 style="margin-top:16px">Выберите роль</h1><p>Откройте кабинет и попробуйте его функции на учебных примерах.</p><div class="demo">'+
 Object.entries(roles).map(([k,v],i)=>'<button data-act="demo:'+k+'"><span class="tile t'+i+'">'+icon(roleIcons[i])+'</span>'+v+'</button>').join('')+
 '</div><p style="font-size:14px;margin-top:24px">'+info+'</p><small>Публичная демонстрация. Не вводите личные данные и настоящие пароли.</small></div><small>Цифровой кабинет ИМСИТ · GitHub Pages</small></div></div>'
}
const previewReady=(async()=>{
 const SQL=await initSqlJs({locateFile:n=>new URL(n,document.baseURI).href})
 const demo=true, demoProfile=null
 const key='imsit-cabinet-demo-v1'
 let storage,bytes
 try{
  storage=await new Promise((ok,no)=>{
   const q=indexedDB.open(key,1)
   q.onupgradeneeded=()=>q.result.createObjectStore('db')
   q.onerror=()=>no(q.error)
   q.onsuccess=()=>ok(q.result)
  })
  bytes=await new Promise((ok,no)=>{
   const q=storage.transaction('db').objectStore('db').get('sample')
   q.onsuccess=()=>ok(q.result)
   q.onerror=()=>no(q.error)
  })
 }catch{window.previewTemporary=true}
 const db=new SQL.Database(bytes)
 const all=(sql,...args)=>{
   const statement=db.prepare(sql)
   try{statement.bind(args);const rows=[];while(statement.step())rows.push(statement.getAsObject());return rows}
   finally{statement.free()}
 }
 const one=(sql,...args)=>all(sql,...args)[0]
 const run=(sql,...args)=>{
   db.run(sql,args)
   return {changes:db.getRowsModified(),lastInsertRowid:one('SELECT last_insert_rowid() AS id').id}
 }
 // No passwords or tokens from the server are used in this role simulator.
 const password=()=> 'demo'
 const randomInt=(a,b)=>a+Math.floor(Math.random()*(b-a))
 function administration({db,one,all,run,check,valid}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS access_log(id INTEGER PRIMARY KEY,uid INTEGER,login TEXT,result TEXT,created TEXT,ip TEXT,device TEXT);
 CREATE TABLE IF NOT EXISTS session_info(id INTEGER PRIMARY KEY AUTOINCREMENT,session TEXT UNIQUE REFERENCES sessions(key) ON DELETE CASCADE,started TEXT,last TEXT,ip TEXT,device TEXT);
 CREATE TABLE IF NOT EXISTS action_origin(id INTEGER PRIMARY KEY REFERENCES audit(id) ON DELETE CASCADE,ip TEXT,device TEXT);
 INSERT OR IGNORE INTO session_info(session) SELECT key FROM sessions WHERE key NOT IN (SELECT session FROM session_info);
 `)
 function source(req){
   const ua=req.headers['user-agent']||''
   const browser=/Edg[eiA]*\//.test(ua)?'Edge':/OPR\//.test(ua)?'Opera':/Firefox|FxiOS/.test(ua)?'Firefox':/Chrome|CriOS/.test(ua)?'Chrome':/Safari/.test(ua)?'Safari':'Другой клиент'
   const os=/Android/.test(ua)?'Android':/iPhone|iPad/.test(ua)?'iOS':/Windows/.test(ua)?'Windows':/Macintosh/.test(ua)?'macOS':/Linux/.test(ua)?'Linux':'ОС неизвестна'
   return [req.socket.remoteAddress?.replace(/^::ffff:/,'')||'',browser+' · '+os]
 }
 const now=()=>new Date().toISOString()
 function record(req,user,result,login){
   run('INSERT INTO access_log(uid,login,result,created,ip,device) VALUES(?,?,?,?,?,?)',user?.id??null,user?.login||login||'—',result,now(),...source(req))
 }
 function open(req,user,key){
   run('INSERT INTO session_info(session,started,last,ip,device) VALUES(?,?,?,?,?)',key,now(),now(),...source(req))
   record(req,user,'Вход')
 }
 function touch(req,key){
   run('UPDATE session_info SET last=?,ip=coalesce(ip,?),device=coalesce(device,?) WHERE session=?',now(),...source(req),key)
 }
 function track(req,u,p,change){
   const before=one('SELECT coalesce(max(id),0) n FROM audit').n
   if(p.action==='revokeSession'){
     check(u.role==='admin')
     const target=one('SELECT i.session,u.id,u.login FROM session_info i JOIN sessions s ON i.session=s.key JOIN users u ON u.id=s.uid WHERE i.id=? AND s.expires>?',Number(p.id),Date.now())
     valid(target&&target.session!==u.key,'Сеанс уже завершён или является текущим')
     run('DELETE FROM sessions WHERE key=?',target.session)
     run('INSERT INTO audit(actor,event,detail,created) VALUES(?,?,?,?)',u.id,'Завершён сеанс',target.login+' · № '+p.id,now())
   }else change(u,p)
   const labels={facultyProfile:'Обновлён профиль преподавателя',facultyHours:'Изменён план нагрузки',facultyMaterial:'Изменены учебные материалы',preferences:'Изменены настройки профиля',answer:'Отправлен ответ на задание',oRead:'Подтверждено ознакомление',oDraft:'Добавлены пары в черновик',oDrop:'Изменён черновик расписания',oSettings:'Настройки деканата'}
   if(Object.hasOwn(labels,p.action)&&!one('SELECT id FROM audit WHERE id>?',before))run('INSERT INTO audit(actor,event,detail,created) VALUES(?,?,?,?)',u.id,labels[p.action],'',now())
   run('INSERT INTO action_origin SELECT id,?,? FROM audit WHERE id>?',...source(req),before)
 }
 function state(u){
   check(u.role==='admin')
   return {
     access:all('SELECT * FROM access_log ORDER BY id DESC LIMIT 1000'),
     sessions:all('SELECT i.id,s.uid,i.started,i.last,i.ip,i.device,s.expires,s.key=? AS mine FROM sessions s JOIN session_info i ON i.session=s.key WHERE s.expires>? ORDER BY i.last DESC',u.key,Date.now()),
     activity:all('SELECT a.*,o.ip,o.device FROM audit a LEFT JOIN action_origin o ON o.id=a.id ORDER BY a.id DESC LIMIT 1000'),
     latest:all("SELECT uid,max(created) AS at FROM access_log WHERE result='Вход' GROUP BY uid")
   }
 }
 return {open,record,touch,track,state}
}

// Dean's office. Operations run inside the application's SQLite transaction.
function office({db,one,all,run,check,valid,day,note,addUser,minutes,demo}){
 db.exec(`
 CREATE TABLE IF NOT EXISTS o_data(kind TEXT,ref TEXT,body TEXT,PRIMARY KEY(kind,ref));
 CREATE TABLE IF NOT EXISTS o_moves(id INTEGER PRIMARY KEY,student INTEGER,actor INTEGER,detail TEXT,created TEXT);
 CREATE TABLE IF NOT EXISTS o_posts(id INTEGER PRIMARY KEY,title TEXT,body TEXT,start TEXT,finish TEXT,pinned INTEGER,scope TEXT,filename TEXT,file TEXT);
 CREATE TABLE IF NOT EXISTS o_inbox(post INTEGER,uid INTEGER,read TEXT,PRIMARY KEY(post,uid));
 CREATE TABLE IF NOT EXISTS o_documents(id INTEGER PRIMARY KEY,student INTEGER,kind TEXT,body TEXT,created TEXT,actor INTEGER);
 CREATE TABLE IF NOT EXISTS o_draft(id INTEGER PRIMARY KEY AUTOINCREMENT,uid INTEGER,body TEXT);
 `)
 const put=(kind,ref,obj)=>run('INSERT OR REPLACE INTO o_data VALUES(?,?,?)',kind,String(ref),JSON.stringify(obj))
 const get=(kind,ref)=>JSON.parse(one('SELECT body FROM o_data WHERE kind=? AND ref=?',kind,String(ref))?.body||'{}')
 const list=kind=>all('SELECT ref,body FROM o_data WHERE kind=?',kind).map(x=>({...JSON.parse(x.body),ref:x.ref}))
 const drafts=u=>all('SELECT * FROM o_draft WHERE uid=? ORDER BY id',u.id).map(x=>({...JSON.parse(x.body),key:x.id}))
 const role=(id,r)=>one('SELECT id,name,gid,active FROM users WHERE id=? AND role=?',Number(id),r)
 const grp=id=>one('SELECT * FROM groups WHERE id=?',Number(id))
 const course=id=>one('SELECT * FROM courses WHERE id=?',Number(id))
 const now=()=>new Date().toISOString()
 const text=(v,n=180,required=true)=>{valid(typeof v==='string'&&v.length<=n&&(!required||v.trim()),'Проверьте текстовые поля');return v.trim()}
 const num=(v,max=10000000)=>{valid(Number.isInteger(+v)&&+v>0&&+v<=max,'Проверьте число');return +v}
 const date=v=>{valid(typeof v==='string'&&/^\d{4}-\d\d-\d\d$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().startsWith(v),'Некорректная дата');return v}
 const roomKey=v=>v.trim().toUpperCase().replace(/\s+/g,' ')
 const items=x=>{valid(Array.isArray(x)&&x.length>0&&x.length<=500,'Выберите от 1 до 500 строк');return x}
 const postFields='p.id,p.title,p.body,p.start,p.finish,p.pinned,p.scope,p.filename'
 function state(u){
   const dean=u.role==='dean'
   const posts=dean?all(`SELECT ${postFields},count(i.uid) audience,count(i.read) opened FROM o_posts p LEFT JOIN o_inbox i ON i.post=p.id GROUP BY p.id ORDER BY p.pinned DESC,p.id DESC`):
    all(`SELECT ${postFields},i.read FROM o_posts p JOIN o_inbox i ON p.id=i.post WHERE i.uid=? AND p.start<=? AND (p.finish='' OR p.finish>=?) ORDER BY p.pinned DESC,p.id DESC`,u.id,day(),day())
   if(!dean)return {posts,locked:u.role==='teacher'?list('locked').filter(v=>one('SELECT id FROM faculty_sheet WHERE id=? AND teacher=?',+v.ref,u.id)):[],official:u.role==='teacher'?list('load').filter(v=>course(v.ref)?.teacher===u.id):[],documents:u.role==='student'?all('SELECT * FROM o_documents WHERE student=? ORDER BY id DESC',u.id):[],
    archivedCourses:u.role==='student'?all('SELECT id,name FROM courses WHERE id IN (SELECT cid FROM results WHERE student=?)',u.id):[]}
   return {posts,documents:all('SELECT * FROM o_documents ORDER BY id DESC'),draft:drafts(u),settings:get('settings',u.id),
    staff:list('staff'),files:list('file'),groups:list('group'),rooms:list('room'),official:list('load'),templates:list('template'),events:list('event'),locked:list('locked'),
    moves:all('SELECT * FROM o_moves ORDER BY id DESC'),logs:all('SELECT * FROM audit ORDER BY id DESC LIMIT 1000'),
    receipts:all('SELECT post,uid,read FROM o_inbox WHERE read IS NOT NULL')}
 }
 function attachment(u,id){
   const p=one("SELECT * FROM o_posts WHERE id=?",num(id))
   check(p&&p.filename&&(u.role==='dean'||(p.start<=day()&&(!p.finish||p.finish>=day())&&one('SELECT 1 FROM o_inbox WHERE post=? AND uid=?',p.id,u.id))))
   return {name:p.filename,file:p.file}
 }
 function validatePlan(rows){
   const replacing=new Set()
   const timetable=all('SELECT l.*,c.gid,c.teacher FROM lessons l JOIN courses c ON c.id=l.cid')
   for(const r of rows)if(r.original){
     const old=timetable.find(x=>x.id===r.original)
     valid(old&&!old.closed&&old.version===r.version&&!replacing.has(old.id),'Занятие уже изменено или проведено')
     valid(!one('SELECT 1 FROM marks WHERE lid=? UNION SELECT 1 FROM journal_extra WHERE lid=? UNION SELECT 1 FROM tickets WHERE lid=? UNION SELECT 1 FROM journal_log WHERE lid=?',old.id,old.id,old.id,old.id),'Занятие с записями журнала защищено от переноса')
     if(r.cancel||r.cid!==old.cid)valid(!one("SELECT 1 FROM lesson_details WHERE lid=? AND trim(homework)<>''",old.id),'Согласуйте с преподавателем снятие домашнего задания перед отменой или заменой дисциплины')
     replacing.add(old.id)
   }
   const used=timetable.filter(x=>!replacing.has(x.id))
   for(const r of rows){
     if(r.cancel)continue
     const c=course(r.cid)
     valid(c&&role(c.teacher,'teacher')?.active,'Не назначен активный преподаватель')
     const info=get('room',roomKey(r.room))
     const size=one("SELECT count(*) n FROM users WHERE gid=? AND role='student' AND active=1",c.gid).n
     valid(!info.capacity||info.capacity>=size,'Недостаточно мест в аудитории '+r.room)
     valid(!r.pc||info.pc,'Нужен компьютерный класс с подтверждённым оснащением')
     const busy=used.find(x=>x.date===r.date&&Math.abs(minutes(x.time)-minutes(r.time))<90&&(c.teacher===x.teacher||c.gid===x.gid||roomKey(x.room)===roomKey(r.room)))
     if(busy)valid(false,r.date+' '+r.time+' · '+(busy.gid===c.gid?'группа занята':busy.teacher===c.teacher?'преподаватель занят':'аудитория занята'))
     used.push({...r,gid:c.gid,teacher:c.teacher})
   }
 }
 function edit(u,p){
   if(p.action==='oRead'){
     check(one("SELECT 1 FROM o_posts WHERE id=? AND start<=? AND (finish='' OR finish>=?)",num(p.id),day(),day()))
     check(run('UPDATE o_inbox SET read=coalesce(read,?) WHERE post=? AND uid=?',now(),+p.id,u.id).changes)
     return
   }
   check(u.role==='dean')
   const audit=(event,detail)=>run('INSERT INTO audit(actor,event,detail,created) VALUES(?,?,?,?)',u.id,event,detail,now())
   const sid=()=>{const s=role(num(p.id),'student');check(s);return s}
   const group=()=>{const g=grp(num(p.gid));check(g);return g}
   const topic=()=>{const c=course(num(p.cid));check(c);return c}
   const targets=g=>all("SELECT id FROM users WHERE role='student' AND gid=? AND active=1",g)
   const ping=(c,msg)=>{for(const x of [...targets(c.gid),{id:c.teacher}])note(x.id,msg+' · '+c.name)}
   const move=(s,detail)=>{run('INSERT INTO o_moves(student,actor,detail,created) VALUES(?,?,?,?)',s.id,u.id,detail,now());audit('Контингент',s.name+' · '+detail)}
   switch(p.action){
    case 'oSettings':{
      const data={name:text(p.name,100,false),job:text(p.job,100,false),mail:text(p.mail,120,false),dark:!!p.dark,mini:!!p.mini}
      for(const k of ['pins','fold','widgets']){valid(Array.isArray(p[k])&&p[k].length<40&&p[k].every(v=>typeof v==='string'&&/^[a-zA-Z][a-zA-Z0-9]*$/.test(v)));data[k]=[...new Set(p[k])]}
      put('settings',u.id,data);break
    }
    case 'oAdmit':{
      for(const x of items(p.rows)){
        const gid=num(x.gid),login=text(x.login,40).toLowerCase()
        valid(grp(gid)&&/^[a-z0-9._-]{3,40}$/.test(login)&&text(x.pass,150).length>=10,'Проверьте группу, логин и пароль от 10 символов')
        const id=addUser(login,text(x.name,100),'student',gid,x.pass.trim())
        const order=text(x.order)
        put('file',id,{order,status:'Обучается',entered:day()})
        move(role(id,'student'),'Зачисление · '+grp(gid).name+' · '+order)
      }break
    }
    case 'oMove':{
      const order=text(p.order)
      for(const id of items(p.ids)){
        const s=role(num(id),'student');check(s)
        const f=get('file',s.id)
        const status=text(p.status)
        valid(['Перевод','Следующий курс','Академический отпуск','Отчислен','Восстановлен'].includes(status))
        const g=status==='Перевод'?group():grp(s.gid)
        if(demo&&s.id===1)check(!['Академический отпуск','Отчислен'].includes(status),'Демонстрационная учётная запись всегда доступна')
        const prev=f.status||'Обучается'
        if(status==='Следующий курс'){
          const program=one('SELECT * FROM programs WHERE gid=?',g.id)
          valid(program&&s.active,'Сначала укажите программу группы')
          const y=Number(day().slice(0,4))-program.admission+(Number(day().slice(5,7))>=9?1:0)
          f.year=(f.year||Math.max(1,y))+1
          valid(f.year<=Math.ceil(program.semesters/2),'Номер курса вне программы')
        }else if(status==='Перевод'){
          valid(s.active&&s.gid!==g.id,'Проверьте исходную и целевую группы')
          delete f.year
          run('UPDATE users SET gid=? WHERE id=?',g.id,s.id)
        }else{
          valid(status==='Восстановлен'?!s.active:s.active,'Статус студента уже изменился')
          f.status=status==='Восстановлен'?'Обучается':status
          run('UPDATE users SET active=? WHERE id=?',Number(status==='Восстановлен'),s.id)
          run('DELETE FROM sessions WHERE uid=?',s.id)
        }
        if(['Перевод','Академический отпуск','Отчислен'].includes(status)){
          const members=get('group',s.gid)
          if(members.head===s.id)put('group',s.gid,{...members,head:0})
        }
        f.order=order
        put('file',s.id,f)
        move(s,prev+' → '+status+' · '+grp(s.gid).name+' → '+g.name+' · '+order)
      }break
    }
    case 'oFile':{
      const s=sid()
      valid(!p.photo||(/^data:image\/(png|jpeg|webp);base64,[a-zA-Z0-9+/=]+$/.test(p.photo)&&p.photo.length<180000),'Размер фото превышен')
      const f=get('file',s.id)
      put('file',s.id,{...f,photo:p.photo||f.photo,email:text(p.email,140,false),phone:text(p.phone,40,false),basis:text(p.basis),info:text(p.info,300,false)})
      move(s,'Обновлена карточка');break
    }
    case 'oStaff':{
      const s=role(num(p.id),'teacher');check(s)
      put('staff',s.id,{position:text(p.position),department:text(p.department),education:text(p.education,200,false),consult:text(p.consult,160,false)})
      audit('Карточка преподавателя',s.name);break
    }
    case 'oGroup':{
      const g=group()
      valid(!p.head||targets(g.id).some(s=>s.id===+p.head))
      valid(!p.curator||role(num(p.curator),'teacher')?.active)
      put('group',g.id,{head:+p.head,curator:+p.curator})
      audit('Состав группы',g.name);break
    }
    case 'oHours':{
      const c=topic()
      put('load',c.id,{hours:num(p.hours,5000),term:num(p.term,12),subgroup:text(p.subgroup,50,false),control:text(p.control,60)})
      audit('Учебный план',c.name+' · '+p.hours+' ч · семестр '+p.term)
      note(c.teacher,'Утверждена нагрузка · '+c.name+' · '+p.hours+' ч');break
    }
    case 'oRemind':{
      const s=role(num(p.id),'teacher');check(s)
      note(s.id,'Деканат · '+text(p.body,500))
      audit('Напоминание',s.name);break
    }
    case 'oLock':{
      const sheet=one("SELECT id FROM faculty_sheet WHERE id=? AND status='Утверждена'",num(p.id))
      check(sheet)
      put('locked',sheet.id,{date:day()})
      audit('Закрыта ведомость','№ '+sheet.id);break
    }
    case 'oRoom':{
      const ref=roomKey(text(p.room,30))
      put('room',ref,{capacity:num(p.capacity,2000),floor:text(p.floor,20),pc:p.pc==='on'})
      audit('Аудитория',ref);break
    }
    case 'oDraft':{
      for(const r of items(p.rows)){
        const original=r.original?num(r.original):0
        const part={original,version:Number(r.version)||0,cancel:!!r.cancel}
        if(original)valid(!drafts(u).some(d=>d.original===original),'Это занятие уже есть в черновике')
        if(!part.cancel){
          Object.assign(part,{cid:num(r.cid),date:date(r.date),time:text(r.time),room:roomKey(text(r.room,30)),topic:text(r.topic,300),kind:text(r.kind,40),pc:!!r.pc})
          valid(/^([01]\d|2[0-2]):[0-5]\d$/.test(part.time)&&minutes(part.time)<=1350,'Проверьте время начала')
        }else valid(original)
        run('INSERT INTO o_draft(uid,body) VALUES(?,?)',u.id,JSON.stringify(part))
      }
      validatePlan(drafts(u));break
    }
    case 'oDrop':run('DELETE FROM o_draft WHERE uid=? AND id=?',u.id,num(p.id));break
    case 'oPublish':{
      const rows=drafts(u)
      valid(rows.length&&rows.map(x=>x.key).join(',')===p.keys,'Обновите предварительный просмотр')
      validatePlan(rows)
      for(const r of rows)if(r.original){
        const old=one('SELECT * FROM lessons WHERE id=?',r.original)
        ping(course(old.cid),(r.cancel?'Отмена':'Перенос или замена')+' · '+old.date+' '+old.time)
        run('UPDATE lessons SET date=? WHERE id=?','draft-'+r.key,old.id)
      }
      for(const r of rows){
        if(r.cancel){
          run('DELETE FROM lesson_details WHERE lid=?',r.original)
          run('DELETE FROM lessons WHERE id=?',r.original)
          audit('Отмена занятия','№ '+r.original)
          continue
        }
        const args=[r.cid,r.date,r.time,r.room,r.kind,r.topic]
        if(r.original)run('UPDATE lessons SET cid=?,date=?,time=?,room=?,kind=?,topic=?,version=version+1 WHERE id=?',...args,r.original)
        else run('INSERT INTO lessons(cid,date,time,room,kind,topic) VALUES(?,?,?,?,?,?)',...args)
        const c=course(r.cid)
        ping(c,'Расписание · '+r.date+' '+r.time+' · ауд. '+r.room)
        audit(r.original?'Изменена пара':'Новая пара',grp(c.gid).name+' · '+c.name+' · '+r.date+' '+r.time+' · '+r.room)
      }
      run('DELETE FROM o_draft WHERE uid=?',u.id);break
    }
    case 'oEvent':{
      const body={title:text(p.title),date:date(p.date),end:date(p.end),type:text(p.type)}
      valid(body.date<=body.end,'Дата окончания раньше начала')
      put('event',now(),body);audit('Календарь',body.title);break
    }
    case 'oTemplate':{
      const kind=text(p.kind,80)
      put('template',kind,{body:text(p.body,5000)})
      audit('Шаблон документа',kind);break
    }
    case 'oDocument':{
      for(const row of items(p.rows)){
        const s=role(num(row.student),'student');check(s)
        const kind=text(p.kind,80)
        run('INSERT INTO o_documents(student,kind,body,created,actor) VALUES(?,?,?,?,?)',s.id,kind,text(row.body,30000),day(),u.id)
        note(s.id,'Документы · '+kind)
        audit('Выдан электронный проект',kind+' · '+s.name)
      }break
    }
    case 'oPost':{
      const start=date(p.start),finish=p.finish?date(p.finish):''
      valid(!finish||finish>=start,'Проверьте срок действия')
      const scope=text(p.scope,280)
      const recipients=all("SELECT id,role,gid FROM users WHERE active=1 AND role IN ('student','teacher')").filter(x=>{
        if(scope==='all'||scope===x.role||scope==='user-'+x.id)return true
        if(!x.gid)return false
        const pr=one('SELECT * FROM programs WHERE gid=?',x.gid)
        const year=get('file',x.id).year||(pr?Math.max(1,+day().slice(0,4)-pr.admission+(+day().slice(5,7)>=9?1:0)):0)
        return scope==='group-'+x.gid||(pr&&scope==='program-'+pr.name)||scope==='year-'+year
      })
      valid(recipients.length,'У выбранной аудитории нет активных получателей')
      if(p.file)valid(typeof p.file==='string'&&p.file.length<2800000&&/^[a-zA-Z0-9+/=]+$/.test(p.file)&&/^[^\\/]+\.(pdf|jpg|jpeg|png|docx|xlsx|txt)$/i.test(text(p.filename,150)),'Вложение до 2 МБ')
      const id=run('INSERT INTO o_posts(title,body,start,finish,pinned,scope,filename,file) VALUES(?,?,?,?,?,?,?,?)',text(p.title),text(p.body,6000),start,finish,Number(p.pinned==='on'),scope,p.file?p.filename:'',p.file||'').lastInsertRowid
      for(const x of recipients)run('INSERT INTO o_inbox(post,uid) VALUES(?,?)',id,x.id)
      audit('Объявление',p.title+' · получателей '+recipients.length);break
    }
    default:valid(false)
   }
 }
 return {state,edit,attachment,get}
}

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


 const req={headers:{'user-agent':navigator.userAgent},socket:{}}
 const session=crypto.randomUUID()
 let current=null
 async function save(){
   if(!storage)return
   try{
     const arr=db.export()
     db.run('PRAGMA foreign_keys=ON')
     await new Promise((ok,no)=>{
       const tx=storage.transaction('db','readwrite')
       tx.oncomplete=ok;tx.onabort=()=>no(tx.error)
       tx.objectStore('db').put(arr,'sample')
     })
   }catch{window.previewTemporary=true;storage=null;toast('Не удалось сохранить изменения на устройстве')}
 }
 run('DELETE FROM sessions')
 return async p=>{
   if(p.action==='state')return current?state(current):{demo}
   if(p.action==='login'){
     const user=one('SELECT * FROM users WHERE login=? AND active=1',p.login)
     check(user&&roles.includes(user.login))
     current={...user,key:session}
     run('DELETE FROM sessions')
     run('INSERT INTO sessions VALUES(?,?,?)',session,user.id,Date.now()+43200000)
     adminConsole.open(req,user,session)
   }else if(p.action==='logout'){
     if(current)adminConsole.record(req,current,'Выход')
     run('DELETE FROM sessions')
     current=null
   }else{
     check(current&&p.actor===current.id)
     const u=current
     checkCabinetAccess(u,p)
     if(['inbox','message'].includes(p.action)){
       const result=correspondence(u,p)
       if(result.changed)await save()
       return result
     }
     if(['scheduleDay','scheduleDirectory'].includes(p.action))return scheduleLookup(u,p)
     if(['verifyCode','issueCode'].includes(p.action))return cardAction(u,p)
     if(p.action==='oDownload')return deanOffice.attachment(u,p.id)
     if(p.action==='password')throw Error('Смена пароля доступна в серверной версии')
     adminConsole.touch(req,session)
     transaction(()=>adminConsole.track(req,u,p,change))
   }
   await save()
   return current?state(current):{demo}
 }
})()
window.imsitPreview=async p=>{
 const run=await previewReady
 return run(p)
}
previewReady.catch(e=>{
 document.getElementById('app').textContent='Не удалось загрузить демонстрацию. Обновите страницу в современном браузере.'
 console.error(e)
})

