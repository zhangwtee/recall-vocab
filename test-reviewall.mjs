// 「复习全部已学词」：跨词书、跳过熟知与未学、一批 50、手上的词不丢。node test-reviewall.mjs
import {spawn} from 'node:child_process';import {setTimeout as sleep} from 'node:timers/promises';
const EDGE='C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',PORT=9398;
let seq=0,ws;const p=new Map();
function cmd(m,x={}){return new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(new Error(m+' 超时')),15000);p.set(id,v=>{clearTimeout(t);res(v)});ws.send(JSON.stringify({id,method:m,params:x}))})}
async function ev(e){const r=await cmd('Runtime.evaluate',{expression:e,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value}
let pass=0,fail=0;function ck(n,c,x){if(c){pass++;console.log('  ok   '+n)}else{fail++;console.log('  FAIL '+n+(x!==undefined?'  → '+JSON.stringify(x):''))}}
const edge=spawn(EDGE,['--headless=new','--disable-gpu','--no-first-run',`--remote-debugging-port=${PORT}`,'--user-data-dir=C:/Users/74406/AppData/Local/Temp/.edge-reviewall','--allow-file-access-from-files','file:///F:/nixiang/memo/index.html'],{stdio:'ignore'});
try{
  let u;for(let i=0;i<60;i++){try{const r=await fetch(`http://127.0.0.1:${PORT}/json/list`);const pg=(await r.json()).find(x=>x.type==='page');if(pg){u=pg.webSocketDebuggerUrl;break}}catch{}await sleep(300)}
  ws=new WebSocket(u);await new Promise((r,j)=>{ws.onopen=r;ws.onerror=j});ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&p.has(m.id)){p.get(m.id)(m.result);p.delete(m.id)}};
  await cmd('Runtime.enable');await sleep(1800);
  await ev(`localStorage.clear()`);await cmd('Page.reload');await sleep(2200);

  console.log('\n[1] 造跨词书的已学词 + 熟知词 + 未学词，全部排到 30 天后');
  await ev(`(function(){
    var s=JSON.parse(localStorage.getItem('nixiang.memo.v1')),now=Date.now();
    var b4=window.WORD_BOOKS.find(function(x){return x.id==='cet4high'});
    var b6=window.WORD_BOOKS.find(function(x){return x.id==='cet6high'});
    s.settings.bookId='cet4high'; s.settings.dailyNew=0; s.cards={}; s.dailyLog={};
    // 四级 3 个已学，lastReview 依次变旧
    for(var i=0;i<3;i++) s.cards[b4.words[i].w.toLowerCase()]={w:b4.words[i].w,p:'',m:b4.words[i].m,
      ex:'',tip:'',alt:null,enabled:true,addedAt:now-86400000,state:'review',
      stability:30,difficulty:5,reps:3,lapses:0,dueAt:now+30*86400000,lastReview:now-(i+1)*86400000};
    // 六级 2 个已学，验证跨词书
    for(var j=0;j<2;j++) s.cards[b6.words[j].w.toLowerCase()]={w:b6.words[j].w,p:'',m:b6.words[j].m,
      ex:'',tip:'',alt:null,enabled:true,addedAt:now-86400000,state:'review',
      stability:30,difficulty:5,reps:2,lapses:0,dueAt:now+30*86400000,lastReview:now-(j+1)*86400000};
    // 熟知词：enabled=false
    s.cards[b4.words[10].w.toLowerCase()]={w:b4.words[10].w,p:'',m:'',ex:'',tip:'',alt:null,
      enabled:false,addedAt:now-86400000,state:'review',stability:30,difficulty:5,reps:3,lapses:0,
      dueAt:now+30*86400000,lastReview:now-10*86400000};
    // 未学词：reps=0
    s.cards[b4.words[11].w.toLowerCase()]={w:b4.words[11].w,p:'',m:'',ex:'',tip:'',alt:null,
      enabled:true,addedAt:now,state:'new',stability:0,difficulty:0,reps:0,lapses:0,dueAt:0,lastReview:0};
    localStorage.setItem('nixiang.memo.v1',JSON.stringify(s));
  })()`);
  await cmd('Page.reload');await sleep(2200);
  const known=await ev(`(function(){var s=JSON.parse(localStorage.getItem('nixiang.memo.v1'));
    return Object.keys(s.cards).filter(function(k){return s.cards[k].enabled!==false&&s.cards[k].reps>0})})()`);
  const familiar=await ev(`(function(){var s=JSON.parse(localStorage.getItem('nixiang.memo.v1'));
    return Object.keys(s.cards).filter(function(k){return s.cards[k].enabled===false})})()`);

  console.log('\n[2] 未点按钮时到期词不自动出现');
  let w=await ev(`document.querySelector('.word')&&document.querySelector('.word').textContent`);
  ck('未到期词不在初始队列',known.indexOf((w||'').toLowerCase())<0,{w,known});

  console.log('\n[3] 复习页里有「复习全部已学词」按钮');
  await ev(`document.querySelector('[data-action="settings"]').click()`);await sleep(150);
  await ev(`document.querySelector('[data-tab="review"]').click()`);await sleep(200);
  let s=await ev(`(function(){var b=document.querySelector('[data-action="reviewAllLearned"]');
    return {has:!!b,text:b&&b.textContent}})()`);
  ck('按钮存在',s.has===true,s);
  ck('按钮文案正确',/复习全部已学词/.test(s.text||''),s);

  console.log('\n[4] 点按钮把已学词插到队首，按最久没复习的优先');
  await ev(`document.querySelector('[data-action="reviewAllLearned"]').click()`);await sleep(300);
  // 从界面读当前词：应是最久没复习的那个
  w=await ev(`document.querySelector('.word')&&document.querySelector('.word').textContent`);
  ck('当前词是已学词之一',known.indexOf((w||'').toLowerCase())>=0,{w,known});
  const oldest=await ev(`(function(){var s=JSON.parse(localStorage.getItem('nixiang.memo.v1')),arr=[];
    for(var k in s.cards){var c=s.cards[k];if(c.enabled!==false&&c.reps>0)arr.push([k,c.lastReview||0])}
    arr.sort(function(a,b){return a[1]-b[1]});return arr[0][0]})()`);
  ck('最久没复习的排第一',(w||'').toLowerCase()===oldest.toLowerCase(),{w,oldest});

  console.log('\n[5] 熟知词与未学词不进队');
  // 评掉第一个，继续出下一个已学词
  await ev(`(function(){var b=document.querySelector('[data-action="quickRate"][data-g="2"]');if(b)b.click()})()`);await sleep(150);
  await ev(`(function(){var b=document.querySelector('[data-action="confirm"]');if(b)b.click()})()`);await sleep(250);
  w=await ev(`document.querySelector('.word')&&document.querySelector('.word').textContent`);
  ck('下一个仍是已学词',known.indexOf((w||'').toLowerCase())>=0,{w,known});
  ck('熟知词没被插进来',familiar.indexOf((w||'').toLowerCase())<0,{w,familiar});

  console.log('\n────────────────────────');console.log(`通过 ${pass} / 失败 ${fail}`);
  if(fail)process.exitCode=1;
}catch(e){console.error('中断:',e.message);process.exitCode=1}finally{ws?.close();edge.kill()}
