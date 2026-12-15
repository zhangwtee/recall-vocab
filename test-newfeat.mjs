// 验证听音辨义、义项分组、用时统计、备份时间、导入快照与草稿恢复。node test-newfeat.mjs
import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9462;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),20000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ok   '+n)}else{fail++;console.log('  FAIL '+n+(x!==undefined?'  → '+JSON.stringify(x):''))}}
const LS='nixiang.memo.v1';
function mk(over={}){return Object.assign({version:1,
  settings:{dailyNew:2,retention:0.9,accent:'en-US',autoSpeak:false,autoSpeakShow:false,hidePh:false,
    bookId:'cet4',customOn:true,dataBase:'',fontScale:1,voiceSource:'auto',theme:'dark',reviewCap:0,
    shuffleNew:false,listenMode:false,senseGroup:false},
  cards:{},customPool:[],dailyLog:{},mistakes:[],overrides:{},createdAt:Date.now()},over)}
async function load(s){
  await ev(`localStorage.removeItem('${LS}.resume')`);
  await ev(`localStorage.setItem('${LS}',${JSON.stringify(JSON.stringify(s))})`);
  await cmd('Page.reload');await sleep(1800);
  await ev(`window.confirm=function(){return true}`);
}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,
  '--window-size=390,844','--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-newfeat',
  '--allow-file-access-from-files','file:///F:/nixiang/memo/index.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<70;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await sleep(1300);

  console.log('\n[1] 听音辨义模式');
  const c1={w:'apple',p:'',m:'n.苹果',alt:null,state:'new',stability:0,difficulty:0,reps:0,lapses:0,
    dueAt:Date.now()-1000,lastReview:0,enabled:true,addedAt:Date.now(),note:''};
  await load(mk({customPool:[{w:'apple',p:'',m:'n.苹果'}],cards:{apple:c1}}));
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(120);
  await ev(`document.querySelector('.tab[data-tab="general"]').click()`);await sleep(120);
  await ev(`document.querySelector('[data-seg="listenMode"] button[data-val="1"]').click()`);await sleep(200);
  let s=await ev(`({word:document.querySelector('.word')?.textContent||null,
    play:!!document.querySelector('.listen-play'),opts:[...document.querySelectorAll('.listen-opt')].map(b=>b.textContent.trim())})`);
  ck('听音模式不显示单词',s.word===null,s);
  ck('有播放按钮与四个选项',s.play&&s.opts.length===4,s);
  // 任选一项产生判定（听音模式不显示单词，且选项来自词池随机组，不能按词名找）
  await ev(`document.querySelector('[data-action="listenChoice"][data-i="0"]').click()`);await sleep(160);
  s=await ev(`({verdict:document.querySelector('.verdict')?.textContent||'',wrong:document.querySelectorAll('.listen-opt').length})`);
  ck('选完出现判定且选项消失',/对上了|接近|没对上/.test(s.verdict)&&s.wrong===0,s);
  // 读出这词的正确释义，下一轮专门挑一个不对的选项，确保记入错义词
  const right=await ev(`(function(){var rows=[...document.querySelectorAll('.compare .line')];
    var r=rows.find(function(x){return x.textContent.indexOf('标准')>=0});
    return r?r.textContent.replace(/^标准/,'').trim():'';})()`);
  await ev(`document.querySelector('[data-action="confirm"]').click()`);await sleep(160);
  s=await ev(`(function(){var bs=[...document.querySelectorAll('.listen-opt')];
    var wrong=bs.find(function(b){var t=b.textContent.trim().replace(/^[1-4]/,'');
      return t && (!${JSON.stringify(right)} || ${JSON.stringify(right)}.indexOf(t)<0)});
    if(wrong) wrong.click(); return {clicked:!!wrong,total:bs.length};})()`);
  await sleep(160);
  ck('找到错误选项',s.clicked===true,s);
  const m=await ev(`JSON.parse(localStorage.getItem('${LS}')).mistakes.length`);
  ck('听音答错记入错义词',m>=1,m);

  console.log('\n[2] 义项分组反馈');
  const c2={w:'bank',p:'',m:'n.银行；n.河岸',alt:['n.堤'],state:'new',stability:0,difficulty:0,reps:0,lapses:0,
    dueAt:Date.now()-1000,lastReview:0,enabled:true,addedAt:Date.now(),note:''};
  await load(mk({customPool:[{w:'bank',p:'',m:'n.银行；n.河岸',alt:['n.堤']}],cards:{bank:c2}}));
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(120);
  await ev(`document.querySelector('.tab[data-tab="general"]').click()`);await sleep(120);
  await ev(`document.querySelector('[data-seg="senseGroup"] button[data-val="1"]').click()`);await sleep(160);
  await ev(`document.querySelector('[data-action="closePanel"]').click()`);await sleep(120);
  await ev(`(function(){var i=document.getElementById('typeInput');i.value='河岸';
    i.dispatchEvent(new Event('input',{bubbles:true}));
    document.querySelector('[data-action="submitInput"]').click()})()`);await sleep(180);
  s=await ev(`({items:[...document.querySelectorAll('.sense-item')].map(x=>x.textContent.trim()),
    hit:[...document.querySelectorAll('.sense-item.hit')].map(x=>x.textContent.trim())})`);
  ck('义项逐条列出',s.items.length>=3,s);
  ck('命中的义项高亮',s.hit.length===1&&/河岸/.test(s.hit[0]),s);

  console.log('\n[3] 用时统计与备份时间');
  await load(mk({customPool:[],cards:{}}));
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(120);
  await ev(`document.querySelector('.tab[data-tab="data"]').click()`);await sleep(140);
  s=await ev(`document.getElementById('backupStatus').textContent`);
  ck('显示未备份状态',/还没有备份/.test(s),s);
  await ev(`document.querySelector('[data-action="makeBackupCode"]').click()`);await sleep(150);
  s=await ev(`({label:document.getElementById('backupStatus').textContent,
    at:JSON.parse(localStorage.getItem('${LS}')).lastBackupAt})`);
  ck('备份后显示时间',/已备份/.test(s.label)&&s.at>0,s);
  await ev(`document.querySelector('.tab[data-tab="stats"]').click()`);await sleep(160);
  s=await ev(`document.getElementById('sheetBody').textContent`);
  ck('统计里显示今日与累计用时',/今日用时/.test(s)&&/累计/.test(s),s.slice(-160));

  console.log('\n[4] 导入快照与撤销');
  await ev(`document.querySelector('.tab[data-tab="data"]').click()`);await sleep(140);
  await ev(`document.querySelector('[data-action="makeBackupCode"]').click()`);await sleep(140);
  // 用刚生成的备份码走一次真实恢复，恢复前会留快照
  await ev(`document.getElementById('restoreCode').value=document.getElementById('backupCode').value;
    document.querySelector('[data-action="restoreBackupCode"]').click()`);await sleep(200);
  s=await ev(`({btn:!!document.querySelector('[data-action="undoImport"]'),
    snap:!!localStorage.getItem('${LS}.preimport')})`);
  ck('恢复前留下快照并显示撤销入口',s.btn&&s.snap,s);
  await ev(`document.querySelector('[data-action="undoImport"]').click()`);await sleep(180);
  s=await ev(`!!localStorage.getItem('${LS}.preimport')`);
  ck('撤销后快照清掉',s===false,s);

  console.log('\n[5] 草稿恢复');
  const c5={w:'grass',p:'',m:'n.草',alt:null,state:'new',stability:0,difficulty:0,reps:0,lapses:0,
    dueAt:Date.now()-1000,lastReview:0,enabled:true,addedAt:Date.now(),note:''};
  await load(mk({customPool:[{w:'grass',p:'',m:'n.草'}],cards:{grass:c5}}));
  await ev(`(function(){var i=document.getElementById('typeInput');i.value='草';
    i.dispatchEvent(new Event('input',{bubbles:true}));return 1})()`);await sleep(200);
  s=await ev(`JSON.parse(localStorage.getItem('${LS}.resume')||'null')`);
  ck('草稿写入恢复位',s&&s.input==='草'&&s.key==='grass',s);
  await cmd('Page.reload');await sleep(1800);
  s=await ev(`({word:document.querySelector('.word')?.textContent,
    val:document.getElementById('typeInput')?.value||''})`);
  ck('刷新后回到同一词且草稿还在',s.word==='grass'&&s.val==='草',s);

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  edge.kill();
  if(fail) process.exit(1);
}catch(e){console.error(e);edge.kill();process.exit(1)}
