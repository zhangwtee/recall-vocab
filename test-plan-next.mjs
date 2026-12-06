// 跨天新词计划显示回归：设 200 时顶栏和计划面板不能停在旧的 planNew（0 / 100）。node test-plan-next.mjs
import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9371;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),15000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ok   '+n)}else{fail++;console.log('  FAIL '+n+(x!==undefined?'  → '+JSON.stringify(x):''))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-plannext','--allow-file-access-from-files','file:///F:/nixiang/memo/index.html'],{stdio:'ignore'});
const view=`(function(){var s=JSON.parse(localStorage.getItem('nixiang.memo.v1'));
  var d=new Date(),k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  var l=s.dailyLog[k]||{};
  return {daily:s.settings.dailyNew,cards:Object.keys(s.cards).length,neu:l.neu,intro:l.intro,
    planNew:l.planNew,pill:document.getElementById('pillText').textContent,
    br:document.getElementById('planBreak').textContent}})()`;
async function reload(){await cmd('Page.reload');await sleep(2100)}
// 造一个「当天已背 22、但 planNew 停在 3（词池不足时首次引入数）」的日志，复现用户截图
const seed=(daily,intro,neu,cap)=>`(function(){
  var s=JSON.parse(localStorage.getItem('nixiang.memo.v1'));
  var d=new Date(),k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
  s.settings.dailyNew=${daily}; s.cards={};
  s.dailyLog={}; s.dailyLog[k]={neu:${neu},intro:${intro},rev:1,again:0,hard:0,good:${neu},
    planNew:${intro},planRev:1,plan:${intro+1},sec:0${cap==null?'':',cap:'+cap}};
  localStorage.setItem('nixiang.memo.v1',JSON.stringify(s));})()`;
try{
  let u;for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await sleep(1800);

  console.log('\n[1] 复现截图：设 200，计划日志却停在 22 / 3');
  await ev(`localStorage.clear()`);await reload();
  await ev(seed(200,3,22));await reload();
  let s=await ev(view);
  ck('planNew 确实停在旧值 3',s.planNew===3,s.planNew);
  ck('顶栏分母按设置显示 200',/\/ 200$/.test(s.pill),s.pill);
  ck('顶栏已背 22',/新词 22 \//.test(s.pill),s.pill);
  await ev(`document.getElementById('pill').click()`);await sleep(200);
  s=await ev(view);
  ck('计划面板分母 200',s.br.indexOf('今日计划 200')>=0,s.br);

  console.log('\n[2] 第二天 topbar 不显示 0 / 0');
  await ev(seed(200,0,0));await reload();
  s=await ev(view);
  ck('planNew 为 0 时顶栏仍 200',/\/ 200$/.test(s.pill),s.pill);
  ck('不是 0 / 0',s.pill.indexOf('0 / 0')<0,s.pill);

  console.log('\n[3] 第二天把设置改成 100，当天已引入的 200 不撤回');
  await ev(`document.getElementById('pill').click()`);await sleep(150);
  await ev(`(function(){var i=document.getElementById('planInput');i.value='100';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await ev(`document.querySelector('[data-action="savePlan"]').click()`);await sleep(350);
  await ev(`document.getElementById('pill').click()`);await sleep(150);
  s=await ev(view);
  ck('当天已引入 200 时分母不倒退',/\/ 200$/.test(s.pill),s.pill);
  ck('设置存为 100',s.daily===100,s.daily);

  console.log('\n[4] 改小但当天已引入更多时不倒退');
  await ev(seed(200,60,10,60));await reload();
  await ev(`document.getElementById('pill').click()`);await sleep(150);
  await ev(`(function(){var i=document.getElementById('planInput');i.value='30';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);
  await ev(`document.querySelector('[data-action="savePlan"]').click()`);await sleep(350);
  s=await ev(view);
  ck('已引入 60 时分母不倒退到 30',/\/ 60$/.test(s.pill),s.pill);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail)process.exitCode=1;
}catch(e){console.error('中断:',e.message);process.exitCode=1}finally{ws?.close();edge.kill()}
