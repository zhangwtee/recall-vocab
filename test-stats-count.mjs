// 回归：清空记录后只学 1 个词，数据页与计划面板不应把未学新卡算进「已学」和「待复习」
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9496;
const LS='nixiang.memo.v1';
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),25000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ✓ '+n)}else{fail++;console.log('  ✗ '+n+' '+JSON.stringify(x))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--window-size=390,844','--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-statscount','--allow-file-access-from-files','file:///F:/nixiang/memo/memo.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});

  console.log('\n[1] 清空后设为每日 200，只学 1 个');
  await ev(`localStorage.clear()`);await cmd('Page.reload');await sleep(2200);
  await ev(`(function(){var s=JSON.parse(localStorage.getItem('${LS}'));s.settings.dailyNew=200;localStorage.setItem('${LS}',JSON.stringify(s));})()`);
  await cmd('Page.reload');await sleep(2200);
  const built=await ev(`(function(){var s=JSON.parse(localStorage.getItem('${LS}'));return {cards:Object.keys(s.cards).length,reps:Object.values(s.cards).filter(c=>c.reps>0).length,intro:s.dailyLog[Object.keys(s.dailyLog)[0]]?.intro||0}})()`);
  ck('一次性建了 200 张新卡',built.cards===200,built);
  ck('此时还没有任何词真正学过',built.reps===0,built);

  // 只答一个词：选「认识」快速评分，再点「下一词」确认写入进度
  await ev(`document.querySelector('[data-action="quickRate"][data-g="3"]')?.click()`);await sleep(300);
  await ev(`document.querySelector('[data-action="confirm"]')?.click()`);await sleep(400);
  const one=await ev(`(function(){var s=JSON.parse(localStorage.getItem('${LS}'));return {cards:Object.keys(s.cards).length,reps:Object.values(s.cards).filter(c=>c.reps>0).length}})()`);
  ck('只学了 1 个词',one.reps===1,one);

  console.log('\n[2] 数据页数字');
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(200);
  await ev(`document.querySelector('.tab[data-tab="data"]').click()`);await sleep(220);
  const data=await ev(`(function(){var ns=[...document.querySelectorAll('#sheetBody .stat .n')];return {nums:ns.map(n=>n.textContent.trim()),labels:ns.map(n=>n.parentElement.querySelector('.t')?.textContent.trim())}})()`);
  const iLearned=data.labels.indexOf('已学词数'),iDue=data.labels.indexOf('待复习');
  ck('数据页「已学词数」为 1',data.nums[iLearned]==='1',data);
  ck('数据页「待复习」为 0',data.nums[iDue]==='0',data);

  console.log('\n[3] 计划面板数字');
  await ev(`document.getElementById('pill').click()`);await sleep(220);
  const plan=await ev(`({due:document.getElementById('planDue').textContent,learned:document.getElementById('planLearned').textContent})`);
  ck('计划面板「当前待复习」为 0',plan.due==='0',plan);
  ck('计划面板「累计已学」为 1',plan.learned==='1',plan);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail) process.exitCode=1;
}finally{ws?.close();edge.kill()}
