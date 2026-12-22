// Self-contained OOXML import and export. Data cells are always literal strings.
const oXml=s=>esc(s).replace(/[\x00-\x08\x0B\x0C\x0E-\x1F]/g,'')
function oExport(rows,name,word=false){
 const files={},prefix='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>'
 const schema='http://schemas.openxmlformats.org/',rel=schema+'officeDocument/2006/relationships'
 const add=(path,body)=>files[path]=fflate.strToU8(prefix+body)
 const root=word?'word/document.xml':'xl/workbook.xml'
 const types=word?[[root,'wordprocessingml.document.main']]:[[root,'spreadsheetml.sheet.main'],['xl/worksheets/sheet1.xml','spreadsheetml.worksheet']]
 add('[Content_Types].xml',`<Types xmlns="${schema}package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${types.map(([p,t])=>'<Override PartName="/'+p+'" ContentType="application/vnd.openxmlformats-officedocument.'+t+'+xml"/>').join('')}</Types>`)
 const link=(target,kind)=>`<Relationships xmlns="${schema}package/2006/relationships"><Relationship Id="rId1" Type="${rel}/${kind}" Target="${target}"/></Relationships>`
 add('_rels/.rels',link(root,'officeDocument'))
 if(word){
   const lines=[name,'',...rows.flatMap(row=>row.join('    ·    ').split('\n'))]
   add(root,`<w:document xmlns:w="${schema}wordprocessingml/2006/main"><w:body>${lines.map((s,i)=>'<w:p><w:r><w:rPr>'+(i?'':'<w:b/>')+'<w:sz w:val="'+(i?22:30)+'"/></w:rPr><w:t xml:space="preserve">'+oXml(s)+'</w:t></w:r></w:p>').join('')}</w:body></w:document>`)
 }else{
   const ss=schema+'spreadsheetml/2006/main'
   add(root,`<workbook xmlns="${ss}" xmlns:r="${rel}"><sheets><sheet name="ИМСИТ" sheetId="1" r:id="rId1"/></sheets></workbook>`)
   add('xl/_rels/workbook.xml.rels',link('worksheets/sheet1.xml','worksheet'))
   add(types[1][0],`<worksheet xmlns="${ss}"><cols>${rows[0].map((x,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+Math.min(54,Math.max(14,...rows.slice(0,200).map(r=>String(r[i]??'').length+4)))+'" customWidth="1"/>').join('')}</cols><sheetData>${rows.map((r,j)=>'<row r="'+(j+1)+'">'+r.map(v=>typeof v==='number'?'<c><v>'+v+'</v></c>':'<c t="inlineStr"><is><t xml:space="preserve">'+oXml(v)+'</t></is></c>').join('')+'</row>').join('')}</sheetData></worksheet>`)
 }
 downloadFile(fflate.zipSync(files),'application/vnd.openxmlformats-officedocument.'+(word?'wordprocessingml.document':'spreadsheetml.sheet'),name+(word?'.docx':'.xlsx'))
}
async function oExcel(file){
 if(!file||file.size>3000000)throw Error('Выберите XLSX до 3 МБ')
 let sum=0
 const zip=fflate.unzipSync(new Uint8Array(await file.arrayBuffer()),{filter:e=>{
   if(!['xl/worksheets/sheet1.xml','xl/sharedStrings.xml'].includes(e.name))return false
   sum+=e.originalSize
   if(sum>8000000)throw Error('Слишком большая таблица')
   return true
 }})
 function xml(path){
   const doc=new DOMParser().parseFromString(fflate.strFromU8(zip[path]),'application/xml')
   if(doc.querySelector('parsererror'))throw Error('Ошибка XML')
   return doc
 }
 const strings=zip['xl/sharedStrings.xml']?[...xml('xl/sharedStrings.xml').querySelectorAll('si')].map(e=>e.textContent):[]
 return [...xml('xl/worksheets/sheet1.xml').querySelectorAll('row')].map(tr=>{
   const row=[]
   for(const c of tr.querySelectorAll('c')){
     const idx=c.getAttribute('r')?.match(/^([A-Z])/)
     const t=c.getAttribute('t'),v=c.querySelector('v')?.textContent||''
     row[idx?idx[1].charCodeAt(0)-65:row.length]=String(t==='s'?strings[+v]||'':t==='inlineStr'?c.querySelector('is')?.textContent||'':v).trim()
   }
   return row
 }).filter(row=>row.some(Boolean))
}
function oFileBlob(file,photo=false){
 return new Promise((ok,fail)=>{
   if(!file?.size)return ok('')
   if(file.size>2097152)return fail(Error('Размер файла до 2 МБ'))
   const r=new FileReader()
   r.onerror=()=>fail(Error('Файл недоступен'))
   r.onload=()=>{
     if(!photo)return ok(r.result.split(',')[1])
     const img=new Image()
     img.onload=()=>{
       const canvas=document.createElement('canvas'),scale=Math.min(1,320/Math.max(img.width,img.height))
       canvas.width=img.width*scale;canvas.height=img.height*scale
       canvas.getContext('2d').drawImage(img,0,0,canvas.width,canvas.height)
       ok(canvas.toDataURL('image/jpeg',.84))
     }
     img.onerror=()=>fail(Error('Выберите изображение'))
     img.src=r.result
   }
   r.readAsDataURL(file)
 })
}
