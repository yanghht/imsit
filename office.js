// Shared controls for the administrator and the student / teacher feed.
let officeTemp=null
function oReset(){officeTemp=null}
const os=()=>data.office
const ob=(title,act,i='',cls='soft')=>button(title,'office:'+act,i,cls)
const oField=(label,key,value='',type='text',extra='')=>'<label>'+label+'<input type="'+type+'" name="'+key+'" value="'+esc(value)+'" '+extra+'></label>'
const oFlex=(...v)=>'<div class="o-flex">'+v.join('')+'</div>'
const oMatch=(s,q)=>String(s).toLowerCase().replace(/ё/g,'е').includes((q||'').trim().toLowerCase().replace(/ё/g,'е'))
const oRow=(title,sub,act,tail='',symbol='chevron-right')=>'<button class="row" data-act="office:'+act+'"><span class="grow">'+esc(title)+'<small>'+esc(sub)+'</small></span>'+tail+icon(symbol)+'</button>'
const oPairs=xs=>xs.map(x=>[x,x])
const oDocumentList=ls=>ls.map(x=>oRow(x.kind+' № '+x.id,x.created,'doc_'+x.id,'','file-text')).join('')||empty('Документов пока нет')
function campusFeed(home=false){
 const ls=os().posts,docs=os().documents
 return (ls.length?panel('Объявления',ls.slice(0,home?3:ls.length).map(x=>oRow(x.title,x.start,'post_'+x.id,x.read?span('Ознакомлен','green'):span('Новое'),x.pinned?'pin':'megaphone')).join('')):'')+(!home&&docs.length?panel('Мои документы',oDocumentList(docs)):'')
}
async function officeAction(id,b){
 const [a,n,k]=id.split('_'),v=Number(n)
 if(a==='post'){
   const post=byId(os().posts,v)
   return modal(post.title,'<small>'+post.start+'</small><p>'+esc(post.body)+'</p>'+(post.filename?ob(post.filename,'download_'+v,'download'):'')+(post.read?span('Ознакомлен','green'):form('oRead',hidden('id',v),'Ознакомлен')))
 }
 if(a==='download'){
   const d=await request({action:'oDownload',id:v,actor:me.id})
   return downloadFile(Uint8Array.from(atob(d.file),ch=>ch.charCodeAt(0)),'application/octet-stream',d.name)
 }
 if(a==='doc'){
   const d=byId(os().documents,v)
   officeTemp=[d]
   return modal(d.kind+' № '+d.id,'<small>Проект · '+d.created+'</small><p>'+esc(d.body)+'</p>'+oFlex(ob('Word','word','download'),ob('Печать / PDF','print','printer')))
 }
 if(a==='word')return oExport(officeTemp.map(r=>[r.body]),'ИМСИТ · Проект · '+dialog.querySelector('h2').textContent,true)
 if(a==='print')return window.print()
}

function officeRender(){
 app.innerHTML='<div class="shell dean-empty"><main><header>'+logo+
 '<div class="tools">'+button('Выйти','logout','log-out','soft')+'</div></header>'+
 '<div class="dean-body"><section>'+icon('landmark')+
 '<h1>Деканат</h1><p>'+esc(me.name)+'</p><small>Пока нет доступных разделов.</small></section></div></main></div>'
}
