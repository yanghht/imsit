import {spawn} from 'node:child_process'
import {setTimeout as delay} from 'node:timers/promises'

const privateMode = process.env.CAMPUS_MODE==='private'
const port=privateMode?4188:4187
const url='http://127.0.0.1:'+port
async function ready(){
  try{
    const response=await fetch(url+'/api',{method:'POST',headers:{Origin:url,'Content-Type':'application/json'},body:'{"action":"state"}',signal:AbortSignal.timeout(1000)})
    return response.ok && (await response.json()).demo===!privateMode
  }catch{return false}
}
if(!await ready()){
  const server=spawn(process.execPath,['server.mjs'],{stdio:'inherit',env:{...process.env,PORT:String(port)}})
  delete process.env.ADMIN_PASSWORD
  server.on('exit',code=>{process.exitCode=code||0})
  while(!await ready()){
    if(server.exitCode!==null)process.exit(server.exitCode||1)
    await delay(250)
  }
}
spawn('explorer.exe',[url],{stdio:'ignore',detached:true}).unref()

