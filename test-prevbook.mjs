// 换词书后「复习上一本」：旧书未到期的词也能手动插到队首。node test-prevbook.mjs
import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9397;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),15000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ok   '+n)}else{fail++;console.log('  FAIL '+n+(x!==undefined?'  → '+JSON.stringify(x):''))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-prevbook','--allow-file-access-from-files','file:///F:/nixiang/memo/index.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await sleep(1800);
  await ev(`localStorage.clear()`);await cmd('Page.reload');await sleep(2200);

  // 旧书 3 个词已学，但排到 30 天后：正常情况下不该出现在今天的队列
  await ev(`(function(){
    var s=JSON.parse(localStorage.getItem('nixiang.memo.v1')),now=Date.now();
    var b=window.WORD_BOOKS.find(function(x){return x.id==='cet4high'});
    s.settings.bookId='cet4high'; s.settings.dailyNew=3; s.cards={}; s.dailyLog={};
    for(var i=0;i<3;i++) s.cards[b.words[i].w.toLowerCase()]={w:b.words[i].w,p:'',m:b.words[i].m,
      ex:'',tip:'',alt:null,enabled:true,addedAt:now-86400000,state:'review',
      stability:30,difficulty:5,reps:3,lapses:0,dueAt:now+30*86400000,lastReview:now-86400000};
    localStorage.setItem('nixiang.memo.v1',JSON.stringify(s));
  })()`);
  await cmd('Page.reload');await sleep(2200);
  const oldWords=await ev(`window.WORD_BOOKS.find(function(x){return x.id==='cet4high'}).words.slice(0,3).map(function(x){return x.w.toLowerCase()})`);
  let w=await ev(`document.querySelector('.word')&&document.querySelector('.word').textContent`);
  ck('旧书未到期词不自动出现',oldWords.indexOf((w||'').toLowerCase())<0,{w,oldWords});

  console.log('\n[1] 切书后记住上一本');
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(150);
  await ev(`document.querySelector('[data-tab="words"]').click()`);await sleep(200);
  await ev(`document.querySelector('#sheetBody [data-book="cet6high"]').click()`);await sleep(300);
  await ev(`document.querySelector('[data-action="closePanel"]').click()`);await sleep(150);
  let s=await ev(`(function(){var d=JSON.parse(localStorage.getItem('nixiang.memo.v1'));
    return {book:d.settings.bookId,prev:d.prevBookId,label:document.getElementById('bookLabel').textContent}})()`);
  ck('当前书是六级高频',s.book==='cet6high',s);
  ck('上一本记成四级高频',s.prev==='cet4high',s);
  w=await ev(`document.querySelector('.word')&&document.querySelector('.word').textContent`);
  ck('切书后先出新书词',oldWords.indexOf((w||'').toLowerCase())<0,{w,oldWords});

  console.log('\n[2] 复习页显示复习旧书按钮');
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(150);
  await ev(`document.querySelector('[data-tab="review"]').click()`);await sleep(200);
  s=await ev(`(function(){var b=document.getElementById('reviewPrevBook');
    return {visible:b.style.display!=='none',text:b.textContent}})()`);
  ck('按钮可见',s.visible===true,s);
  ck('按钮带旧书书名',s.text.indexOf('四级高频700词')>=0,s);

  console.log('\n[3] 点按钮把旧书词插到队首');
  await ev(`document.getElementById('reviewPrevBook').click()`);await sleep(250);
  w=await ev(`document.querySelector('.word')&&document.querySelector('.word').textContent`);
  ck('当前词来自上一本书',oldWords.indexOf((w||'').toLowerCase())>=0,{w,oldWords});
  await ev(`document.querySelector('[data-action="quickRate"][data-g="2"]').click()`);await sleep(150);
  await ev(`document.querySelector('[data-action="confirm"]').click()`);await sleep(220);
  w=await ev(`document.querySelector('.word')&&document.querySelector('.word').textContent`);
  ck('继续出上一本书的词',oldWords.indexOf((w||'').toLowerCase())>=0,{w,oldWords});

  console.log('\n[4] 备份码带上一本词书');
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(150);
  await ev(`document.querySelector('[data-tab="data"]').click()`);await sleep(200);
  await ev(`document.querySelector('[data-action="makeBackupCode"]').click()`);await sleep(200);
  s=await ev(`(function(){var c=document.getElementById('backupCode').value;
    var bin=atob(c.slice(9)),b=new Uint8Array(bin.length);
    for(var i=0;i<bin.length;i++)b[i]=bin.charCodeAt(i);
    return JSON.parse(new TextDecoder().decode(b)).pb})()`);
  ck('紧凑备份码含 prevBookId',s==='cet4high',s);

  console.log('\n[5] 没有上一本时按钮隐藏');
  await ev(`(function(){var s=JSON.parse(localStorage.getItem('nixiang.memo.v1'));s.prevBookId='';
    localStorage.setItem('nixiang.memo.v1',JSON.stringify(s))})()`);
  await cmd('Page.reload');await sleep(2200);
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(150);
  await ev(`document.querySelector('[data-tab="review"]').click()`);await sleep(200);
  s=await ev(`!!document.getElementById('reviewPrevBook')`);
  ck('按钮隐藏',s===false,s);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail)process.exitCode=1;
}catch(e){console.error('中断:',e.message);process.exitCode=1}finally{ws?.close();edge.kill()}
