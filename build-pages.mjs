import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
process.chdir(fileURLToPath(new URL('.',import.meta.url)))
const read=name=>readFileSync(name,'utf8').replaceAll('\r','')
const src=read('server.mjs')
if(!src.includes('function check(')||!src.includes('const assets='))throw Error('Check server structure')
const logic=src.slice(src.indexOf('function check('),src.indexOf('const assets='))
 .replace(/if\(!demo\)\{[\s\S]*?\n  \}/,'')
 .replace('delete process.env.ADMIN_PASSWORD','')
 .replace('PRAGMA journal_mode=WAL;','')
const modules=['admin.mjs','office.mjs'].map(f=>read(f).replace('export function','function')).join('\n')
writeFileSync('preview.js',read('preview-template.js').replace('/* INSERT DOMAIN LOGIC */',()=>modules+'\n'+logic))
writeFileSync('index.html',read('local.html').replaceAll('href="/','href="').replaceAll('src="/','src="')
 .replace('src="connect.js"','src="connect.js?v=photos2"')
 .replace('href="connect.css"','href="connect.css?v=photos2"')
 .replace('<title>Цифровой кабинет ИМСИТ</title>','<title>Цифровой кабинет ИМСИТ · Демо</title>')
 .replace('<script defer src="app.js">','<script defer src="sql-wasm.js"></script><script defer src="preview.js"></script><script defer src="app.js">')
 .replace('<div id="app"></div>','<div id="app"><p style="padding:2rem">ИМСИТ · Загрузка демоверсии…</p></div>'))

