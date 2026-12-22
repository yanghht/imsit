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
 /* INSERT DOMAIN LOGIC */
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

