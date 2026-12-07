// 朗读不重复：有英文语音包时即使浏览器不派发 onstart，点一次也只读一遍。
// 用加载前注入 mock 语音引擎，避开 speechSynthesis 只读 getter 与真实引擎的不确定性。
// node test-nodouble.mjs
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';

const EDGE = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const PORT = 9422;
let seq = 0, ws;
const pending = new Map();
function cmd(method, params = {}) {
  return new Promise((res, rej) => {
    const id = ++seq;
    const t = setTimeout(() => rej(new Error(method + ' timeout')), 20000);
    pending.set(id, v => { clearTimeout(t); res(v); });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
async function ev(expr) {
  const r = await cmd('Runtime.evaluate', { expression: expr, returnByValue: true, awaitPromise: true });
  if (r.exceptionDetails) throw new Error(r.exceptionDetails.text || 'eval error');
  return r.result.value;
}
let pass = 0, fail = 0;
function ck(name, cond, extra) {
  if (cond) { pass++; console.log('  [ok] ' + name); }
  else { fail++; console.log('  [FAIL] ' + name + (extra !== undefined ? ' → ' + JSON.stringify(extra) : '')); }
}

const edge = spawn(EDGE, [
  '--headless=new', '--disable-gpu', '--no-first-run',
  `--remote-debugging-port=${PORT}`,
  '--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-nodouble3',
  '--allow-file-access-from-files',
  'file:///F:/nixiang/memo/memo.html'
], { stdio: 'ignore' });

try {
  let url;
  for (let i = 0; i < 80; i++) {
    try {
      const r = await fetch(`http://127.0.0.1:${PORT}/json/list`);
      const p = (await r.json()).find(x => x.type === 'page');
      if (p) { url = p.webSocketDebuggerUrl; break; }
    } catch {}
    await sleep(250);
  }
  ws = new WebSocket(url);
  await new Promise((r, j) => { ws.onopen = r; ws.onerror = j; });
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id && pending.has(m.id)) { pending.get(m.id)(m.result); pending.delete(m.id); }
  };
  await cmd('Runtime.enable');

  let ready = false;
  for (let i = 0; i < 120; i++) {
    ready = await ev(`!!(document.querySelector('[data-action="speak"]') &&
      document.getElementById('boot') && document.getElementById('boot').classList.contains('hidden'))`);
    if (ready) break;
    await sleep(250);
  }
  ck('页面启动并有喇叭按钮', ready);

  // 加载后注入 mock（speechSynthesis 只读，用 defineProperty 覆盖）
  await ev(`(function(){
    window.__nSpeak=0; window.__nAudio=0; window.__urls=[];
    window.SpeechSynthesisUtterance=function(t){this.text=t};
    Object.defineProperty(window,'speechSynthesis',{configurable:true,value:{
      cancel:function(){},
      speak:function(){ window.__nSpeak++; /* 出声但不派发 onstart */ },
      getVoices:function(){ return [{lang:'en-US'}]; },
      speaking:false, pending:false
    }});
    window.Audio=function(u){ window.__nAudio++; window.__urls.push(String(u));
      this.play=function(){ return Promise.resolve(); }; };
  })()`);

  // 清零自动朗读的计数，再点一次
  await ev(`window.__nSpeak=0; window.__nAudio=0; window.__urls=[]`);
  await ev(`(function(){ var b=document.querySelector('[data-action="speak"]'); if(b) b.click(); })()`);
  await sleep(1600);
  const r = await ev(`({nSpeak:window.__nSpeak, nAudio:window.__nAudio, urls:window.__urls})`);
  ck('本机引擎调用一次', r.nSpeak === 1, r);
  ck('不派发 onstart 时不再降级到在线音频（只读一遍）', r.nAudio === 0, r);

  console.log('\n总结：通过 ' + pass + '，失败 ' + fail);
  if (fail) process.exitCode = 1;
} finally {
  try { ws && ws.close(); } catch {}
  edge.kill();
}
