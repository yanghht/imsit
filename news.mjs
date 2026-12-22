// Public archive order and cover choices are managed by IMSIT.
let covers,expires=0
export function newsCovers(){
 if(covers&&Date.now()<expires)return covers
 expires=Date.now()+600000
 covers=fetch('https://imsit.ru/news/',{redirect:'error',signal:AbortSignal.timeout(6000)})
 .then(async response=>{
   if(!response.ok)throw Error()
   const html=await response.text(),result={}
   for(const [,url,card] of html.matchAll(/<a\s+href="(https:\/\/imsit\.ru\/news\/[\w%-]+\/)"\s+class="newspage__news-link"[^>]*>([\s\S]*?)<\/a>/gi)){
     const image=card.match(/<img\b[^>]*?\bsrc="(https:\/\/imsit\.ru\/wp-content\/uploads\/[^"]+)"/i)?.[1]
     if(image)result[url]=image
   }
   return result
 }).catch(()=>{expires=Date.now()+60000;return {}})
 return covers
}

