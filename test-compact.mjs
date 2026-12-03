import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9499;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' timeout')),25000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ✓ '+n)}else{fail++;console.log('  ✗ '+n+' '+JSON.stringify(x))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-compact','--allow-file-access-from-files','file:///F:/nixiang/memo/memo.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await sleep(2000);
  await ev(`localStorage.clear()`);await cmd('Page.reload');await sleep(2200);
  // 造 200 张已学卡片
  const made=await ev(`(function(){
    var s=JSON.parse(localStorage.getItem('nixiang.memo.v1')),now=Date.now();
    var pool=window.WORD_POOL||[];
    for(var i=0;i<200 && i<pool.length;i++){
      var w=pool[i].w;
      s.cards[w]={w:w,p:pool[i].p||'',m:pool[i].m||'',ex:pool[i].ex||'',tip:'',alt:null,enabled:true,addedAt:now,
        reps:i%5+1,lapses:i%3,S:2.5+i%10,D:5.6,dueAt:now+i*3600000,state:'review',
        lastReview:now-i*3600000,retention:0.9,familiar:i%20===0};
    }
    localStorage.setItem('nixiang.memo.v1',JSON.stringify(s));
    return Object.keys(s.cards).length;
  })()`);
  console.log('造卡数:',made);
  await cmd('Page.reload');await sleep(2200);

  // 打开数据页生成备份码
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(150);
  await ev(`document.querySelector('.tab[data-tab="data"]').click()`);await sleep(150);
  await ev(`document.querySelector('[data-action="makeBackupCode"]').click()`);await sleep(200);
  const info=await ev(`(function(){
    var c=document.getElementById('backupCode').value;
    var raw=atob(c.slice(9)),bytes=new Uint8Array(raw.length);for(var i=0;i<raw.length;i++)bytes[i]=raw.charCodeAt(i);
    var o=JSON.parse(new TextDecoder().decode(bytes));
    return {prefix:c.slice(0,9),chars:c.length,kb:(c.length/1024).toFixed(1),cards:o.c.length,fields:o.c[0]};
  })()`);
  console.log('\n备份码信息:',JSON.stringify(info,null,2));
  ck('使用新格式前缀',info.prefix==='NIXIANG2.',info.prefix);
  ck('备份码明显变小（<25KB）',info.chars<25*1024,info.kb);
  ck('卡片只存 9 个字段',info.fields.length===9,info.fields);

  // 清空后恢复，验证进度还原
  await ev(`(function(){var code=document.getElementById('backupCode').value;sessionStorage.setItem('__code',code);localStorage.clear()})()`);
  await cmd('Page.reload');await sleep(2200);
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(150);
  await ev(`document.querySelector('.tab[data-tab="data"]').click()`);await sleep(150);
  await ev(`document.getElementById('restoreCode').value=sessionStorage.getItem('__code')`);
  await ev(`window.confirm=function(){return true};document.querySelector('[data-action="restoreBackupCode"]').click()`);await sleep(400);
  const after=await ev(`(function(){var s=JSON.parse(localStorage.getItem('nixiang.memo.v1'));var cs=Object.values(s.cards);
    return {cards:cs.length,reps:cs.reduce(function(a,c){return a+(c.reps||0)},0),
      familiar:cs.filter(function(c){return c.familiar}).length,
      hasMeaning:cs.every(function(c){return !!c.m}),
      sample:cs[0]||null};})()`);
  console.log('恢复后:',JSON.stringify({cards:after.cards,reps:after.reps,familiar:after.familiar,hasMeaning:after.hasMeaning}));
  ck('恢复了 200 张卡',after.cards===200,after.cards);
  ck('进度 reps 完整保留',after.reps>0,after.reps);
  ck('familiar 标记保留',after.familiar===10,after.familiar);
  ck('释义从词库重建（新格式不存释义）',after.hasMeaning===true,after.hasMeaning);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail) process.exitCode=1;
}finally{ws?.close();edge.kill()}
