// Optional static build step for GitHub Pages. Only public preview sizes are cached.
import {writeFile} from 'node:fs/promises'
import {newsCovers} from './news.mjs'
const wp='https://imsit.ru/wp-json/wp/v2/'
async function get(url){
 const r=await fetch(url,{redirect:'error',signal:AbortSignal.timeout(15000)})
 if(!r.ok)throw Error('HTTP '+r.status)
 return r
}
const posts=await (await get(wp+'posts?categories=1&per_page=12&_fields=id,date,title,link')).json()
const covers=await newsCovers()
const rows=[]
for(let i=0;i<posts.length;i+=4){
 const batch=posts.slice(i,i+4)
 const media=await (await get(wp+'media?media_type=image&per_page=100&_fields=post,source_url,media_details&parent='+batch.map(x=>x.id).join(','))).json()
 for(const p of batch){
  const item=media.find(m=>m.post===p.id&&m.source_url===covers[p.link])
  const sizes=item?.media_details?.sizes
  const url=sizes?.medium_large?.source_url||sizes?.medium?.source_url
  if(!url||!/^https:\/\/imsit\.ru\/wp-content\/uploads\/[^?#]+\.jpe?g$/i.test(url))continue
  const response=await get(url)
  const buf=Buffer.from(await response.arrayBuffer())
  if(buf.length>500000||buf[0]!==255||buf[1]!==216)continue
  const file='preview-'+p.id+'.jpg'
  await writeFile(new URL(file,import.meta.url),buf)
  rows.push({...p,cover:item.source_url})
  console.log(file,buf.length)
 }
}
if(!rows.length)throw Error('No matching covers')
await writeFile(new URL('news-index.json',import.meta.url),JSON.stringify(rows,null,2)+'\n')

