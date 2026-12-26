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
 if(req.method==='GET')return res.end(readFileSync('index.html','utf8').replace('https://YOUR-WORKER.workers.dev','/api'))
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
 const cell=s.turn.kind==='hide'?Math.floor(s.n*s.n/2)+1:s.heli[s.turn.h]
 const move={cell,step:s.step}
 s=await api(i,'act',move)
 assert.ok(!s.error,s.error)
 assert.ok((await api(i,'act',move)).error)
 }
 assert.equal(s.winner,'犯人')
 await api(0,'reset')
 for(let i=0;i<n;i++)await api(i,'ready',{ready:true,pref:i?'any':'red'})
 s=await api(0,'start',{two})
 while(s.phase==='play'){
 const i=s.users.findIndex(u=>u.uid===s.turn.uid)
 s=await api(i,'act',{cell:s.turn.kind==='fly'?0:1,step:s.step})
 assert.ok(!s.error)
 }
 assert.equal(s.winner,'警察')
 console.log('OK',n,two)
}
