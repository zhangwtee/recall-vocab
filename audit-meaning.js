// 释义疑似错误体检：找出「采用的释义」与同一词其他来源明显分歧的词，供人工复核。
// 这不判定对错——只把值得人看的词挑出来，比逐条看两万词现实得多。
//
// 用法：
//   AUDIT_TRACE=1 node build-books.js   # 生成 trace-meaning.json（含每个词的候选释义）
//   node audit-meaning.js               # 输出疑似清单
//   node audit-meaning.js --json        # 输出完整 JSON，便于导出复核
//   node audit-meaning.js --word view   # 看单个词的所有候选
//
// 判定思路：汉字集合重合度低 = 说法不同；若采用版本与多数来源都低重合，
// 可能是高优先级来源写错并覆盖了低优先级的正确释义（来源优先级见 build-books.js）。
const fs = require('fs');

const TRACE_FILE = 'trace-meaning.json';
if (!fs.existsSync(TRACE_FILE)) {
  console.error('缺少 ' + TRACE_FILE + '，请先运行：AUDIT_TRACE=1 node build-books.js');
  process.exit(1);
}
const trace = JSON.parse(fs.readFileSync(TRACE_FILE, 'utf8'));
const cands = trace.cands || {};
// 已人工复核过的疑似词：理由记录在 raw/meaning-reviewed.json，不再重复报告
const REVIEW_FILE = 'raw/meaning-reviewed.json';
const reviewed = fs.existsSync(REVIEW_FILE) ? JSON.parse(fs.readFileSync(REVIEW_FILE, 'utf8')) : {};
// 最终生效的主释义（含人工修正），供复核时对照"怀疑的"和"当前显示的"
const finalMean = {};
try {
  global.window = {};
  require('vm').runInThisContext(fs.readFileSync('books.js','utf8'), { filename:'books.js' });
  for (const e of ((global.window && global.window.WORD_POOL) || [])) finalMean[e.w] = e.m;
} catch(e) {}

const SRC_PRI = {
  cet4:12, lxy4:11, cet6:10, zhongkao:10, primary:10, gaokao:10,
  kaoyan:9, major:5, major8:5, toefl:5, gre:4, coca:3, 'variant-fix':2
};
// 词性/标记/虚词不算义项内容，避免"n.研究 / v.研究"被当成一致
const STOP = /[\s\d①②③④⑤⑥⑦⑧⑨⑩、，,；;。\.！!？\?\(\)（）\[\]【】\/&·\-—_:'"「」《》nvaadjadadvartprepconjpronintnumvtvived]|的地得了着|表示|参见|下同/g;
function hanzi(s) {
  const set = new Set();
  const t = String(s || '').replace(STOP, '');
  for (const ch of t) if (/[\u4e00-\u9fa5]/.test(ch)) set.add(ch);
  return set;
}
function overlap(a, b) {
  if (!a.size || !b.size) return 0;
  let n = 0;
  for (const ch of a) if (b.has(ch)) n++;
  return n / Math.min(a.size, b.size); // 小集合被覆盖率：一方是另一方的子集就算重合
}
function chosenOf(list) {
  let best = null, bestPri = -1;
  for (const c of list) {
    const pri = SRC_PRI[c.src] || 0;
    if (!best || pri > bestPri || (pri === bestPri && (c.m || '').length > (best.m || '').length)) {
      best = c; bestPri = pri;
    }
  }
  return best;
}

const args = process.argv.slice(2);
const wordArg = args.indexOf('--word');
if (wordArg >= 0) {
  const w = args[wordArg + 1];
  const list = cands[w] || [];
  console.log(w + '：' + list.length + ' 个来源 · 当前生效：' + (finalMean[w] || '<不在词池>'));
  for (const c of list) console.log('  ' + String(SRC_PRI[c.src] || 0).padStart(2) + ' ' + c.src.padEnd(12) + c.m);
  process.exit(0);
}

// 分析所有词：采用版本 vs 每个其他来源的汉字重合度
const suspects = [];
let multi = 0, single = 0, agree = 0, skippedReviewed = 0;
for (const [w, list] of Object.entries(cands)) {
  if (!Array.isArray(list) || list.length < 2) { single++; continue; }
  multi++;
  if (Object.prototype.hasOwnProperty.call(reviewed, w)) { skippedReviewed++; continue; }
  const chosen = chosenOf(list);
  const ch = hanzi(chosen.m);
  if (!ch.size) continue;
  const others = list.filter(c => c !== chosen);
  const scores = others.map(c => ({ src: c.src, m: c.m, ov: overlap(ch, hanzi(c.m)) }));
  const low = scores.filter(s => s.ov < 0.25);
  // 分歧信号：低重合来源占多数，或只有一个其他来源且完全不重合
  const diverge = low.length >= 2 || (scores.length === 1 && scores[0].ov < 0.2);
  if (!diverge) { agree++; continue; }
  const avg = scores.reduce((n, s) => n + s.ov, 0) / scores.length;
  suspects.push({
    w, chosen: chosen.src, meaning: chosen.m,
    final: finalMean[w] || null, fixed: !!finalMean[w] && finalMean[w] !== chosen.m,
    lowCount: low.length, otherCount: scores.length,
    avg: +avg.toFixed(2),
    others: scores.sort((a, b) => a.ov - b.ov)
  });
}
// 排序：低重合来源越多、平均重合越低，越可疑
suspects.sort((a, b) => (b.lowCount - a.lowCount) || (a.avg - b.avg));

if (args.includes('--json')) {
  console.log(JSON.stringify({ total: Object.keys(cands).length, multi, single, agree,
    reviewed: Object.keys(reviewed).length, skippedReviewed, suspect: suspects.length, list: suspects }, null, 2));
  process.exit(0);
}

console.log('词条候选 ' + Object.keys(cands).length + '：多来源 ' + multi + '，单来源 ' + single +
            '，多来源基本一致 ' + agree + '，已复核跳过 ' + skippedReviewed + '，待复核疑似 ' + suspects.length);
console.log('\n=== 疑似释义分歧（低重合来源 ≥2，按可疑度排序） ===');
const LIMIT = 60;
for (const s of suspects.slice(0, LIMIT)) {
  const fixed = finalMean[s.w] && finalMean[s.w] !== s.meaning;
  console.log('\n' + s.w + '  [来源采用 ' + s.chosen + '] ' + s.meaning +
              (fixed ? '\n  ✓ 已人工修正为：' + finalMean[s.w] : ''));
  for (const o of s.others) console.log('    ' + o.ov.toFixed(2) + '  ' + o.src.padEnd(11) + o.m);
}
if (suspects.length > LIMIT) console.log('\n（仅显示前 ' + LIMIT + ' 个，完整清单用 --json）');
console.log('\n提示：分歧不等于错误。形近义、一词多义、释义详略不同都会造成低重合，请人工判断后再改。');
