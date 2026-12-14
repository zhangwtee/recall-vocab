// 验证单词档案里的「核对释义」外链入口。node test-dictlinks.mjs
import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9357;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m)),10000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ok   '+n)}else{fail++;console.log('  FAIL '+n+(x!==undefined?'  → '+JSON.stringify(x):''))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-dict','--allow-file-access-from-files','file:///F:/nixiang/memo/index.html'],{stdio:'ignore'});
try{let u;for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
await cmd('Runtime.enable');await sleep(2000);await ev(`localStorage.removeItem('nixiang.memo.v1')`);await cmd('Page.reload');await sleep(2000);

console.log('\n[1] 作答后可点单词进档案');
await ev(`document.querySelector('[data-action="quickRate"][data-g="3"]').click()`);await sleep(180);
await ev(`document.querySelector('[data-action="wordInfo"]').click()`);await sleep(150);
let s=await ev(`({open:!document.getElementById('wordPanel').classList.contains('hidden'),
  word:(document.querySelector('#wordCard .wc-word')||{}).textContent||'',
  links:[...document.querySelectorAll('#wordCard .dict-btn')].map(a=>({t:a.textContent,h:a.getAttribute('href'),target:a.getAttribute('target'),rel:a.getAttribute('rel')})),
  section:document.getElementById('wordCard').textContent.includes('核对释义')})`);
ck('档案面板打开',s.open===true);
ck('显示核对释义区块',s.section===true);
ck('四个词典入口',s.links.length===4,s.links);
ck('含中文词典名',s.links.map(x=>x.t).join('|').includes('有道')&&s.links.map(x=>x.t).join('|').includes('海词'),s.links.map(x=>x.t));
ck('全部新标签打开',s.links.every(x=>x.target==='_blank'),s.links.map(x=>x.target));
ck('带 noopener 安全属性',s.links.every(x=>/noopener/.test(x.rel||'')),s.links.map(x=>x.rel));
ck('链接指向词典域名',s.links.every(x=>/youdao|dict\.cn|iciba|bing/.test(x.h)),s.links.map(x=>x.h));
ck('URL 含当前单词',s.links.every(x=>x.h.includes(encodeURIComponent(s.word.trim()))),{word:s.word,hrefs:s.links.map(x=>x.h)});

console.log('\n[2] 含义写错时可直接改，外链与修正区共存');
s=await ev(`({mean:!!document.getElementById('meanInput'),alt:!!document.getElementById('altInput'),
  export:!!document.querySelector('[data-action="exportMeaningFixes"]'),
  links:document.querySelectorAll('#wordCard .dict-btn').length,
  order:(function(){var c=document.getElementById('wordCard').innerHTML;return c.indexOf('dict-links')<c.indexOf('meanInput')})()})`);
ck('修正释义输入框仍在',s.mean&&s.alt,s);
ck('导出修正按钮仍在',s.export===true,s);
ck('外链与修正区共存',s.links===4,s.links);
ck('外链在修正区之前',s.order===true,s.order);

console.log('\n[3] 关闭重开不重复');
await ev(`document.querySelector('[data-action="closeWordInfo"]').click()`);await sleep(100);
await ev(`document.querySelector('[data-action="wordInfo"]').click()`);await sleep(120);
s=await ev(`({links:document.querySelectorAll('#wordCard .dict-btn').length})`);
ck('重开后仍是 4 个链接',s.links===4,s.links);

console.log('\n[4] 单文件版也带同样入口');
const fs=await import('node:fs');
const single=fs.readFileSync('F:/nixiang/memo/memo.html','utf8');
ck('单文件含核对释义区块',single.includes('核对释义')&&single.includes('dict-links'),single.length);
ck('单文件含四个词典域名',['youdao.com','dict.cn','iciba.com','bing.com/dict'].every(d=>single.includes(d)));

console.log('\n[5] 含空格/连字符的词正确编码（从模板提取函数验证）');
const tpl=fs.readFileSync('F:/nixiang/memo/app-template.html','utf8');
const fn=tpl.match(/function renderDictLinks\(word\)\{[\s\S]*?\n\}/)[0];
const make=w=>new Function(fn+'; return renderDictLinks(arguments[0]);')(w);
const hyphen=make('well-being'), space=make('ice cream');
ck('连字符原样编码',hyphen.includes('well-being'),hyphen.slice(0,200));
ck('空格编码为 %20',space.includes('ice%20cream')&&!space.includes('word=ice cream'),space.slice(0,200));

console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
if(fail)process.exitCode=1;
}catch(e){console.error('中断:',e.message);process.exitCode=1}finally{ws?.close();edge.kill()}
