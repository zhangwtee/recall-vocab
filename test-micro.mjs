// 微交互图鉴融入：潮汐进度、数字滚轮、触点涟漪、卵石评分、翻卡、朗读波形、统计页签、主题过渡
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
import fs from 'node:fs';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9491;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),25000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;
function ck(n,c,x){if(c){pass++;console.log('  ✓ '+n)}else{fail++;console.log('  ✗ '+n,JSON.stringify(x))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--window-size=390,844','--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-testmicro','--allow-file-access-from-files','file:///F:/nixiang/memo/memo.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await ev(`localStorage.clear()`);await cmd('Page.reload');await sleep(2200);

  console.log('\n[1] 顶栏潮汐进度环');
  let s=await ev(`({ring:!!document.getElementById('pillTide'),
    dash:document.getElementById('pillTide')?.getAttribute('stroke-dasharray'),
    off:document.getElementById('pillTide')?.getAttribute('stroke-dashoffset'),
    txt:document.getElementById('pill').textContent})`);
  ck('环形进度元素存在',s.ring===true,s);
  ck('环有 dasharray/offset',!!s.dash&&!!s.off,s);
  ck('pill 文本仍含新词进度',/新词/.test(s.txt),s);

  console.log('\n[2] 数字滚轮');
  await ev(`document.getElementById('pill').click()`);await sleep(160);
  s=await ev(`({wheel:!!document.querySelector('.plan-big .num-wheel'),
    minus:!!document.querySelector('.plan-big [data-action="wheel"][data-dir="-1"]'),
    plus:!!document.querySelector('.plan-big [data-action="wheel"][data-dir="1"]')})`);
  ck('计划面板有滚轮容器',s.wheel===true,s);
  ck('有加减按钮',s.minus===true&&s.plus===true,s);
  await ev(`document.querySelector('.plan-big [data-dir="1"]').click()`);await sleep(120);
  s=await ev(`({v:document.getElementById('planInput').value,roll:document.getElementById('planInput').className})`);
  ck('点加号改数值',parseInt(s.v,10)>0,s);
  ck('触发滚动动画 class',/rolling/.test(s.roll),s);

  console.log('\n[3] 触点涟漪');
  await ev(`document.getElementById('planPanel').click()`);await sleep(120);
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(160);
  await ev(`document.querySelector('.tab[data-tab="general"]').click()`);await sleep(140);
  s=await ev(`!!document.getElementById('setDailyNew')`);
  ck('设置页滚轮输入框仍在',s===true,s);
  // 触发一次点击后立即检查涟漪
  await ev(`document.querySelector('[data-action="wheel"][data-target="setDailyNew"]').click()`);
  s=await ev(`!!document.querySelector('#panel .ripple')`);
  ck('点击生成涟漪',s===true,s);
  await sleep(650);
  s=await ev(`!document.querySelector('#panel .ripple')`);
  ck('涟漪自动消失',s===true,s);

  console.log('\n[4] 统计页签');
  await ev(`document.querySelector('.tab[data-tab="stats"]').click()`);await sleep(180);
  s=await ev(`({tabs:document.querySelectorAll('[data-stat-tab]').length,
    all:document.querySelectorAll('.chart-card').length,
    hidden:document.querySelectorAll('.chart-card.stat-grp-hidden').length})`);
  ck('三个页签存在',s.tabs===3,s);
  ck('全部图表仍在 DOM',s.all>=8,s);
  ck('默认只显示一组（其余隐藏）',s.hidden>0&&s.hidden<s.all,s);
  await ev(`document.querySelector('[data-stat-tab="dist"]').click()`);await sleep(120);
  s=await ev(`({on:document.querySelector('[data-stat-tab="dist"]').classList.contains('on'),
    distShown:[...document.querySelectorAll('.g-dist')].every(x=>!x.classList.contains('stat-grp-hidden'))})`);
  ck('切到分布页签生效',s.on===true&&s.distShown===true,s);

  console.log('\n[5] 主题明暗过渡');
  await ev(`document.querySelector('.tab[data-tab="general"]').click()`);await sleep(140);
  await ev(`document.querySelector('[data-seg="theme"] [data-val="light"]').click()`);
  s=await ev(`({sweep:!!document.querySelector('.theme-sweep'),theme:document.documentElement.dataset.theme})`);
  ck('切换主题生成扫过层',s.sweep===true,s);
  ck('主题切到浅色',s.theme==='light',s);
  await sleep(760);
  s=await ev(`!document.querySelector('.theme-sweep')`);
  ck('扫过层自动移除',s===true,s);

  console.log('\n[6] 评分卵石 + 翻卡');
  await ev(`document.querySelector('[data-action="closePanel"]').click()`);await sleep(140);
  // 走到反馈页：输入错误答案
  await ev(`(function(){var i=document.getElementById('typeInput');i.value='完全不对';i.dispatchEvent(new Event('input',{bubbles:true}))})()`);await sleep(100);
  await ev(`document.querySelector('[data-action="submitInput"]').click()`);await sleep(300);
  s=await ev(`({peb:document.querySelectorAll('.verdict .pebbles i').length,
    flip:!!document.querySelector('#stage .card.flip-in')})`);
  ck('判定条有三颗卵石',s.peb===3,s);
  ck('反馈卡带翻卡动画 class',s.flip===true,s);

  console.log('\n[7] 朗读波形');
  await ev(`(function(){var b=document.querySelector('#stage .speak');if(b)b.click()})()`);await sleep(140);
  s=await ev(`!!document.querySelector('#stage .speak.is-speaking')`);
  ck('点朗读加波形 class',s===true,s);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail) process.exitCode=1;
}finally{ws?.close();edge.kill()}
