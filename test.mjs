import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import assert from 'node:assert/strict'
import worker from './workers.js'
const db=new DatabaseSync(':memory:')
db.exec(readFileSync('schema.sql','utf8'))
const env={DB:{prepare:q=>({bind:(...a)=>({first:()=>db.prepare(q).get(...a),run:()=>({meta:db.prepare(q).run(...a)})})})}}
if(process.argv.includes('--serve')){
 createServer(async(req,res)=>{
 if(req.url==='/background.webp'){res.setHeader('Content-Type','image/webp');return res.end(readFileSync('background.webp'))}
 if(req.url.startsWith('/icon/')){res.writeHead(404);return res.end()}
 if(req.method==='GET')return res.end(readFileSync('index.html','utf8').replace('https://hide-hunt-api.jinchyo-hiromi.workers.dev','/api'))
 let body='';for await(const c of req)body+=c
 res.end(await (await worker.fetch({json:()=>JSON.parse(body)},env)).text())
 }).listen(8998,'127.0.0.1')
}
for(const [n,two] of [[2],[3],[4],[5,false],[5,true],[6]]){
 const keys=Array.from({length:22},()=>crypto.randomUUID())
 let code
 const api=async(i,op,x={})=>(await worker.fetch({json:()=>({key:keys[i],op,name:'P'+i,code,...x})},env)).json()
 code=(await api(0,'create')).code
 for(let i=0;i<n;i++){
 if(i)await api(i,'join')
 await api(i,'ready',{ready:true,pref:i===0?'red':'any'})
 }
 let s=await api(0,'start',{two})
 const blue=s.users.findIndex(u=>u.role==='blue')
 assert.equal(s.users.filter(u=>u.role==='red').length,n===6||two?2:1)
 assert.equal(s.heli.length,Math.max(3,n-(n===6||two?2:1)))
 for(let i=n;i<n+15;i++)assert.ok((await api(i,'join',{watch:true})).me)
 assert.ok((await api(n+15,'join',{watch:true})).error)
 await api(0,'chat',{private:true,text:'秘密'})
 assert.equal((await api(blue,'read',{peek:true})).paths,undefined)
 assert.equal((await api(n,'read')).paths,undefined)
 assert.ok((await api(n,'read',{peek:true})).paths)
 assert.equal((await api(n,'read',{peek:true})).chat.length,0)
 assert.ok((await api(blue,'chat',{private:true,text:'x'})).error)
 while(s.phase==='play'){
 const i=s.users.findIndex(u=>u.uid===s.turn.uid)
 s=await api(i,'read')
 const route=Array.from({length:12},(_,k)=>s.n*(1+Math.floor(k/4))+(Math.floor(k/4)%2?3-k%4:k%4))
 const cell=s.turn.kind==='hide'?route[s.round-1]:s.heli[s.turn.h]
 if(s.turn.kind==='hide'&&s.round>1)assert.ok(!s.options.includes(route[s.round-2]))
 const move={cell,action:'fly',step:s.step}
 if(n===2&&s.turn.h===0){
  if([2,3,7].includes(s.round)){move.action='scan';move.cell=({2:5,3:6,7:12})[s.round]}
  if(s.round===1)move.cell=5
  if(s.round===6){move.action='scan';move.cell=7}
  if(s.round===5)move.cell=7
 }
 s=await api(i,'act',move)
 assert.ok(!s.error,s.error)
 assert.ok(!s.logs.some(x=>/電波傍受|地区|隣接/.test(x)))
 assert.ok((await api(i,'act',move)).error)
 }
 assert.equal(s.winner,'犯人');assert.equal(s.round,12);assert.equal(s.step,12*(s.heli.length+Object.keys(s.paths).length))
 const events=(await api(0,'read')).moves
 assert.equal(events.length,s.heli.length*12)
 assert.ok(events.every(x=>['scan','fly'].includes(x.action)&&Number.isInteger(x.from)&&Number.isInteger(x.to)))
 if(n===2){
  assert.equal(events[3].result,'痕跡発見')
  assert.ok(s.logs.includes('R6 C2 捜索 ・ 何も見つからなかった'))
  for(const j of [0,blue,n])assert.deepEqual((await api(j,'read')).searched,{5:2,6:3,7:6,12:7})
  assert.deepEqual(s.traces,{5:['gold'],6:['normal'],12:['orange']})
  assert.ok(s.logs.some(x=>x==='R2 A2 捜索 ・ 痕跡発見'))
  assert.deepEqual((await api(n,'read')).traces,s.traces)
 }
 assert.deepEqual((await api(0,'reset')).traces,{})
 assert.deepEqual((await api(0,'read')).searched,{})
 for(let i=0;i<n;i++)await api(i,'ready',{ready:true,pref:i?'any':'red'})
 s=await api(0,'start',{two})
 while(s.phase==='play'){
 const i=s.users.findIndex(u=>u.uid===s.turn.uid)
 const cell=s.turn.kind==='hide'?(i===0?1:s.n-2):(s.turn.h===0?1:s.n-2)
 s=await api(i,'act',{cell,action:'scan',step:s.step})
 if(s.phase==='play'&&s.caught?.length)assert.deepEqual(Object.keys((await api(s.users.findIndex(u=>u.role==='blue'),'read')).paths),s.caught)
 assert.ok(!s.error)
 }
 assert.equal(s.winner,'警察')
 console.log('OK',n,two)
}
