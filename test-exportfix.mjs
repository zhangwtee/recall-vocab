// 验证「导出我的释义修正」：只导出改过主释义的词，格式为 meaning-fix.json 可直接合并
import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9357;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m)),10000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ok   '+n)}else{fail++;console.log('  FAIL '+n+(x!==undefined?'  → '+JSON.stringify(x):''))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-fixexp','--allow-file-access-from-files','file:///F:/nixiang/memo/index.html'],{stdio:'ignore'});
try{let u;for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
await cmd('Runtime.enable');await sleep(2000);await ev(`localStorage.removeItem('nixiang.memo.v1')`);await cmd('Page.reload');await sleep(2000);

console.log('\n[1] 没改过释义时提示无可导出');
await ev(`document.querySelector('[data-action="quickRate"][data-g="3"]').click()`);await sleep(150);
await ev(`document.querySelector('[data-action="wordInfo"]').click()`);await sleep(150);
let s=await ev(`({btn:!!document.querySelector('[data-action="exportMeaningFixes"]'),toast:''})`);
ck('档案里有导出按钮',s.btn,s);
await ev(`document.getElementById('toast').textContent='';document.querySelector('[data-action="exportMeaningFixes"]').click()`);await sleep(150);
s=await ev(`document.getElementById('toast').textContent`);
ck('无修正时给出提示',/没有可导出/.test(s),s);

console.log('\n[2] 改过主释义后可导出正确格式');
await ev(`(function(){var st=JSON.parse(localStorage.getItem('nixiang.memo.v1'));
  st.overrides=st.overrides||{};
  st.overrides.sodium={origM:'n. 车内',m:'n. 钠（11号元素）',alt:[]};
  st.overrides.view={origM:'n.看',m:'n.看',alt:['观点']};
  localStorage.setItem('nixiang.memo.v1',JSON.stringify(st));})()`);
await cmd('Page.reload');await sleep(2200);
await ev(`document.querySelector('[data-action="quickRate"][data-g="3"]').click()`);await sleep(150);
await ev(`document.querySelector('[data-action="wordInfo"]').click()`);await sleep(150);
await ev(`document.getElementById('toast').textContent='';document.querySelector('[data-action="exportMeaningFixes"]').click()`);await sleep(200);
s=await ev(`(function(){var ta=document.getElementById('fixExport');
  return {exists:!!ta,val:ta?ta.value:'',toast:document.getElementById('toast').textContent}})()`);
ck('导出框已创建',s.exists,s);
let obj=null;try{obj=JSON.parse(s.val)}catch(e){}
ck('导出内容是合法 JSON',!!obj,s.val);
ck('只导出改过主释义的词',obj && JSON.stringify(Object.keys(obj))===JSON.stringify(['sodium']),obj);
ck('导出值是修正后的释义',obj && obj.sodium==='n. 钠（11号元素）',obj);
// 无头浏览器里 execCommand('copy') 可能返回 false 走手动复制提示，两种提示都算成功
ck('给出复制提示',/1 条修正|文本已全选/.test(s.toast),s.toast);

console.log('\n[3] 重开档案后导出框仍可用（不被 innerHTML 冲掉）');
await ev(`document.querySelector('[data-action="closeWordInfo"]').click()`);await sleep(100);
await ev(`document.querySelector('[data-action="wordInfo"]').click()`);await sleep(150);
await ev(`document.querySelector('[data-action="exportMeaningFixes"]').click()`);await sleep(150);
s=await ev(`(function(){var ta=document.getElementById('fixExport');return {exists:!!ta,val:ta?ta.value:''}})()`);
ck('导出框仍在且内容有效',s.exists && /sodium/.test(s.val),s);

console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
if(fail)process.exitCode=1;
}catch(e){console.error('中断:',e.message);process.exitCode=1}finally{ws?.close();edge.kill()}
