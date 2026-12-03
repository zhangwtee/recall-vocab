// 回归：离线版 file:// 不是安全上下文，复制备份码必须以 execCommand('copy') 为主路径，
// 在点击同步栈内执行；失败才退到系统分享 / clipboard API / 长按手动。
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
  // 模拟手机浏览器，且没有 clipboard API / share，覆盖 execCommand 主路径
  await ev(`Object.defineProperty(navigator,'userAgent',{value:'Mozilla/5.0 (Linux; Android 13) Mobile Safari/537.36',configurable:true});Object.defineProperty(navigator,'share',{value:undefined,configurable:true});Object.defineProperty(navigator,'clipboard',{value:undefined,configurable:true})`);

  // 打开数据页并生成备份码
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(180);
  await ev(`document.querySelector('.tab[data-tab="data"]').click()`);await sleep(180);
  await ev(`document.querySelector('[data-action="makeBackupCode"]').click()`);await sleep(180);
  const hasCode=await ev(`document.getElementById('backupCode').value.startsWith('NIXIANG2.')`);
  ck('备份码已生成',hasCode===true,hasCode);
  const toastText=()=>ev(`document.getElementById('toast').textContent`);

  console.log('\n[1] execCommand 成功（file:// 主路径）→ 报已复制');
  await ev(`document.execCommand=function(c){window.__cmd=c;return true}`);
  await ev(`document.querySelector('[data-action="copyBackupCode"]').click()`);await sleep(200);
  let t=await toastText();
  ck('调用的是 copy 命令',(await ev(`window.__cmd`))==='copy',await ev(`window.__cmd`));
  ck('提示已复制',/已复制/.test(t),t);

  console.log('\n[2] execCommand 成功时文本框已全选且可编辑');
  const sel=await ev(`(function(){var ta=document.getElementById('backupCode');return {start:ta.selectionStart,end:ta.selectionEnd,len:ta.value.length,readonly:ta.readOnly}})()`);
  ck('文本框内容被全选',sel.start===0&&sel.end===sel.len,sel);
  ck('文本框不是 readonly',sel.readonly===false,sel);

  console.log('\n[3] execCommand 失败 + 有系统分享 → 走分享');
  await ev(`document.execCommand=function(){return false};Object.defineProperty(navigator,'share',{value:function(o){window.__shared=o;return Promise.resolve()},configurable:true})`);
  await ev(`document.querySelector('[data-action="copyBackupCode"]').click()`);await sleep(200);
  const shared=await ev(`window.__shared`);
  ck('调用系统分享',!!shared,shared);
  ck('分享的是完整备份码',typeof shared?.text==='string'&&shared.text.startsWith('NIXIANG2.'),shared);

  console.log('\n[4] execCommand 失败且无分享 → 提示长按，不谎报已复制');
  await ev(`Object.defineProperty(navigator,'share',{value:undefined,configurable:true})`);
  await ev(`document.querySelector('[data-action="copyBackupCode"]').click()`);await sleep(200);
  t=await toastText();
  ck('提示长按复制',/长按/.test(t),t);
  ck('没有谎报已复制',!/已复制/.test(t),t);

  console.log('\n[5] 分享备份文件按钮存在且可用');
  const hasShareFile=await ev(`!!document.querySelector('[data-action="shareBackupFile"]')`);
  ck('分享备份文件按钮存在',hasShareFile,hasShareFile);
  await ev(`Object.defineProperty(navigator,'share',{value:function(o){window.__shared=o;return Promise.resolve()},configurable:true});Object.defineProperty(navigator,'canShare',{value:function(){return true},configurable:true})`);
  await ev(`window.__shared=undefined;document.querySelector('[data-action="shareBackupFile"]').click()`);await sleep(250);
  const fileShared=await ev(`window.__shared`);
  ck('文件分享被调起',!!fileShared&&Array.isArray(fileShared.files)&&fileShared.files.length===1,fileShared&&{title:fileShared.title,files:fileShared.files?.length});

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail) process.exitCode=1;
}finally{ws?.close();edge.kill()}
