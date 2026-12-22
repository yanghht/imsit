// Dean's office. Operations run inside the application's SQLite transaction.
export function office({db,one,all,run,check,valid,day,note,addUser,minutes,demo}){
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
