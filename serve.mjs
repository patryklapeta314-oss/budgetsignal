import http from 'node:http'
import {readFileSync} from 'node:fs'
import {katalog} from './search/katalog.mjs'
const read=name=>readFileSync(new URL(name,import.meta.url),'utf8')
const db=katalog(JSON.parse(read('sample.json')),'2026-12-19')
const html=read('index.html')
http.createServer((req,res)=>{
 const u=new URL(req.url,'http://127.0.0.1:4182')
 const path=u.pathname.replace(/^\/demo\//,'/')
 function send(status,data){
   res.writeHead(status,{'Content-Type':'application/json','Cache-Control':'no-store'})
   res.end(JSON.stringify(data))
 }
 if(req.method!=='GET')return send(403,{})
 if(['/','/index.html','/moje'].includes(path)||/^\/sprawa\/[0-9a-f]{12}$/.test(path)){
   res.writeHead(200,{'Content-Type':'text/html;charset=utf-8','Cache-Control':'no-store','Content-Security-Policy':"default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; connect-src 'self'; img-src data:; frame-ancestors 'none'; base-uri 'none'; form-action 'self'"})
   return res.end(html)
 }
 const decisions=Object.create(null)
 for(const x of (req.headers['x-demo']||'').split(','))if(db.poId.has(x.slice(1)))decisions[x.slice(1)]={decyzja:x[0]==='+'?'biore':'odrzucam'}
 const view=db.widok(decisions)
 if(path==='/api/stan')return send(200,{wersja:'sample',seq:0,dzis:db.dzis})
 if(path==='/api/moje')return send(200,view.moje())
 if(path==='/api/szukaj')return send(200,view.szukaj((u.searchParams.get('q')||'').slice(0,500),u.searchParams.get('region'),u.searchParams.get('sort')))
 if(path.startsWith('/api/sprawa/')){
   const z=view.sprawa(path.slice(12))
   if(z)return send(200,z)
 }
 send(404,{})
}).listen(4182,'127.0.0.1',()=>console.log('BudgetSignal ready at http://127.0.0.1:4182/'))
