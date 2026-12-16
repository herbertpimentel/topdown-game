import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { unlink } from 'node:fs/promises';
import { randomUUID } from 'node:crypto';
import { setTimeout as delay } from 'node:timers/promises';
const id='teste_editor_'+randomUUID().replaceAll('-','');
const port=21000+Math.floor(Math.random()*20000), base=`http://127.0.0.1:${port}`;
const child=spawn(process.execPath,['.build/server/index.js'],{env:{...process.env,PORT:String(port)},stdio:'ignore'});
const request=async(path,options)=>{const r=await fetch(base+path,options);return [r,await r.json()];};
try {
 let ready=false;for(let i=0;i<100;i++){try{const r=await fetch(base+'/health');if(r.ok){ready=true;break;}}catch{}await delay(100);}assert.ok(ready,'servidor iniciou');
 const data={id,name:'Teste',start:{x:0,z:0},exit:{x:3,z:3},place:[['crate',1,1]]};
 const put=(body,overwrite='')=>request(`/api/levels/${id}${overwrite}`,{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)});
 let [r]=await put(data);assert.equal(r.status,200);
 let [,listing]=await request('/api/levels');assert.ok(listing.files.some(x=>x.id===id));
 let [,loaded]=await request('/api/levels/'+id);assert.deepEqual(loaded,data);
 [r]=await put(data);assert.equal(r.status,409);
 [r]=await put({...data,place:[['prefab_inexistente',1,1]]},'?overwrite=true');assert.equal(r.status,400);
 [,loaded]=await request('/api/levels/'+id);assert.deepEqual(loaded,data);
 [r]=await put({...data,name:'Atualizado'},'?overwrite=true');assert.equal(r.status,200);
 [,loaded]=await request('/api/levels/'+id);assert.equal(loaded.name,'Atualizado');
 const socket=new WebSocket(`ws://127.0.0.1:${port}/socket.io/?EIO=4&transport=websocket`);
 const init=await new Promise((resolve,reject)=>{const timeout=setTimeout(()=>reject(Error('tempo esgotado ao entrar')),5000);socket.onerror=reject;socket.onmessage=event=>{const msg=String(event.data);if(msg.startsWith('0'))socket.send('40');else if(msg.startsWith('40'))socket.send('42'+JSON.stringify(['join','Teste',id]));else if(msg.startsWith('42')){const [eventName,data]=JSON.parse(msg.slice(2));if(eventName==='init'){clearTimeout(timeout);resolve(data);}}else if(msg==='2')socket.send('3');};});
 assert.equal(init.level,id);socket.close();
 console.log('API de levels: criar, listar, abrir, atualizar, validar e iniciar partida OK');
} finally { child.kill(); await unlink(new URL(`../../levels/${id}.json`,import.meta.url)).catch(()=>{}); }
