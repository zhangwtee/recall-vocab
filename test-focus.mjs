// 输入框不自动抢焦点：打开、下一词、切换模式都不弹键盘，点输入框才聚焦。node test-focus.mjs
import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9378;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),15000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ok   '+n)}else{fail++;console.log('  FAIL '+n+(x!==undefined?'  → '+JSON.stringify(x):''))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-focus','--allow-file-access-from-files','file:///F:/nixiang/memo/index.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await sleep(1600);
  await ev(`localStorage.clear()`);await cmd('Page.reload');await sleep(2000);

  console.log('\n[1] 打开时不自动进入输入框');
  let s=await ev(`({hasInput:!!document.getElementById('typeInput'),active:document.activeElement&&document.activeElement.id})`);
  ck('页面有输入框',s.hasInput===true,s);
  ck('打开后焦点不在输入框',s.active!=='typeInput',s);

  console.log('\n[2] 下一词时不自动进入输入框');
  await ev(`document.querySelector('[data-action="quickRate"][data-g="2"]').click()`);await sleep(200);
  await ev(`document.querySelector('[data-action="confirm"]').click()`);await sleep(250);
  s=await ev(`({hasInput:!!document.getElementById('typeInput'),active:document.activeElement&&document.activeElement.id})`);
  ck('已到下一词',s.hasInput===true,s);
  ck('下一词后焦点不在输入框',s.active!=='typeInput',s);

  console.log('\n[3] 切换写中文/拼英文不抢焦点');
  await ev(`document.querySelector('[data-action="setInputMode"][data-mode="en"]').click()`);await sleep(200);
  s=await ev(`({placeholder:document.getElementById('typeInput').placeholder,active:document.activeElement&&document.activeElement.id})`);
  ck('模式已切换',s.placeholder==='输入英文拼写',s);
  ck('切换后焦点不在输入框',s.active!=='typeInput',s);

  console.log('\n[4] 手点输入框才聚焦');
  await ev(`document.getElementById('typeInput').scrollIntoView({block:'center'})`);await sleep(100);
  const r=await ev(`(()=>{const b=document.getElementById('typeInput').getBoundingClientRect();return {x:b.x+b.width/2,y:b.y+b.height/2}})()`);
  await cmd('Input.dispatchMouseEvent',{type:'mousePressed',x:r.x,y:r.y,button:'left',clickCount:1});
  await cmd('Input.dispatchMouseEvent',{type:'mouseReleased',x:r.x,y:r.y,button:'left',clickCount:1});
  await sleep(200);
  s=await ev(`document.activeElement&&document.activeElement.id`);
  ck('点击后焦点进入输入框',s==='typeInput',s);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail)process.exitCode=1;
}catch(e){console.error('中断:',e.message);process.exitCode=1}finally{ws?.close();edge.kill()}
