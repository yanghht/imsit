export function administration({db,one,all,run,check,valid}){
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
