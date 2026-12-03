// 回归：复制备份码的提示必须诚实 —— 只有 clipboard API 真正成功才说「已复制」，
// execCommand('copy') 假成功不能再误报。
import {spawn} from 'node:child_process';
import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9497;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),25000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ✓ '+n)}else{fail++;console.log('  ✗ '+n+' '+JSON.stringify(x))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--window-size=390,844','--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-copy','--allow-file-access-from-files','file:///F:/nixiang/memo/memo.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<80;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await cmd('Emulation.setDeviceMetricsOverride',{width:390,height:844,deviceScaleFactor:2,mobile:true});
  await ev(`localStorage.clear()`);await cmd('Page.reload');await sleep(2200);
  // 模拟手机浏览器，先关掉系统分享以覆盖长按复制兜底分支
  await ev(`Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (Linux; Android 13) Mobile Safari/537.36',configurable:true});Object.defineProperty(navigator,'share',{value:undefined,configurable:true})`);

  // 打开数据页并生成备份码
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(180);
  await ev(`document.querySelector('.tab[data-tab="data"]').click()`);await sleep(180);
  await ev(`document.querySelector('[data-action="makeBackupCode"]').click()`);await sleep(180);
  const hasCode=await ev(`document.getElementById('backupCode').value.startsWith('NIXIANG1.')`);
  ck('备份码已生成',hasCode===true,hasCode);

  const toastText=()=>ev(`document.getElementById('toast').textContent`);

  console.log('\n[1] clipboard.writeText 成功 → 提示已复制');
  await ev(`Object.defineProperty(navigator,'clipboard',{value:{writeText:function(v){window.__copied=v;return Promise.resolve()}},configurable:true})`);
  await ev(`document.querySelector('[data-action="copyBackupCode"]').click()`);await sleep(250);
  let t=await toastText();
  ck('提示已复制',/已复制/.test(t),t);
  const copied=await ev(`window.__copied`);
  ck('写入的是完整备份码',typeof copied==='string'&&copied.startsWith('NIXIANG1.'),{len:copied?.length});

  console.log('\n[2] clipboard.writeText 失败 → 提示长按，不谎报已复制');
  await ev(`Object.defineProperty(navigator,'clipboard',{value:{writeText:function(){return Promise.reject(new Error('denied'))}},configurable:true})`);
  await ev(`document.querySelector('[data-action="copyBackupCode"]').click()`);await sleep(250);
  t=await toastText();
  ck('提示长按复制',/长按/.test(t),t);
  ck('没有谎报已复制',!/已复制/.test(t),t);

  console.log('\n[3] 没有 clipboard API → 提示长按，不谎报已复制');
  await ev(`Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true})`);
  await ev(`document.querySelector('[data-action="copyBackupCode"]').click()`);await sleep(200);
  t=await toastText();
  ck('提示长按复制',/长按/.test(t),t);
  ck('没有谎报已复制',!/已复制/.test(t),t);

  console.log('\n[4] 失败时文本已全选，且文本框可编辑');
  const sel=await ev(`(function(){var ta=document.getElementById('backupCode');return {start:ta.selectionStart,end:ta.selectionEnd,len:ta.value.length,readonly:ta.readOnly}})()`);
  ck('文本框内容被全选',sel.start===0&&sel.end===sel.len,sel);
  ck('文本框不是 readonly，长按能弹出复制菜单',sel.readonly===false,sel);

  console.log('\n[5] 手机端有系统分享时直接导出备份码');
  await ev(`Object.defineProperty(navigator,'share',{value:function(o){window.__shared=o;return Promise.resolve()},configurable:true})`);
  await ev(`document.querySelector('[data-action="copyBackupCode"]').click()`);await sleep(250);
  const shared=await ev(`window.__shared`);
  ck('调用系统分享',!!shared,shared);
  ck('分享内容是完整备份码',typeof shared?.text==='string'&&shared.text.startsWith('NIXIANG1.'),shared);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail) process.exitCode=1;
}finally{ws?.close();edge.kill()}
