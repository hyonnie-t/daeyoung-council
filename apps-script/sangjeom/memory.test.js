/* 추억 설문(Memory.gs) 시험. Code.gs+Apply.gs+Memory.gs를 함께 돌려 doPost로 넣는다. 실제 시트에 쓰지 않는다.
 * 사용: node apps-script/sangjeom/memory.test.js */
const fs = require('fs'), vm = require('vm'), path = require('path');
const sheets = {};
const strip = v => (typeof v === 'string' && v[0] === "'" ? v.slice(1) : v); // 시트는 맨 앞 작은따옴표를 떼고 보관한다
const make = () => { const rows = []; return { rows, getLastRow: () => rows.length, appendRow(r) { rows.push(r.map(strip)); }, setFrozenRows() {},
  getRange: (r, c, n, w) => ({ getValues: () => rows.slice(r - 1, r - 1 + n).map(x => x.slice(c - 1, c - 1 + w)) }) }; };
const menu = [];
const ui = { createMenu: () => { const m = { addItem(t, f) { menu.push(f); return m; }, addToUi() {} }; return m; } };
const ctx = { console: { log() {}, error() {} },
  SpreadsheetApp: { getActiveSpreadsheet: () => ({ getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = make()) }), flush() {}, getUi: () => ui },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType() { return this; }, getContent: () => t }) } };
vm.createContext(ctx);
vm.runInContext(['Code.gs', 'Apply.gs', 'Memory.gs'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n'), ctx);
const post = o => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(o) } }).getContent());
const save = 답 => post({ action: 'mmSave', 답 });
let bad = 0; const ok = (t, v) => { console.log((v ? 'PASS ' : 'FAIL ') + t); if (!v) bad++; };
const A = { 이름: '김예시', 역: ['첫 학급회의', '애플데이'], 추억: [{ 역: '첫 학급회의', 느낌: '웃겼던 것', 글: '=1+1 | a] b: c <b>10/10</b>' }, { 역: '평소', 느낌: '고마웠던 것', 글: '같이 치워 준 친구들 🙂' }], 한마디: '우당탕탕 가족' };
ok('저장', save(A).ok && sheets['노선도_응답'].rows.length === 2);
ok('제목 줄', sheets['노선도_응답'].rows[0].join() === '시각,이름,다시 내리고 싶은 역,추억,한마디');
ok('되읽기 같음', JSON.stringify(ctx.mmAnswers_()) === JSON.stringify([A]));
ok('같은 이름은 마지막 것', save({ ...A, 한마디: '바꿈' }).ok && ctx.mmAnswers_().length === 1 && ctx.mmAnswers_()[0].한마디 === '바꿈');
ok('빈칸·이상한 값 거절', [undefined, 'x', {}, { ...A, 이름: ' ' }, { ...A, 역: [] }, { ...A, 추억: [] }, { ...A, 추억: 'x' }, { ...A, 한마디: '' }, { ...A, 추억: [{ 역: '없는 역', 느낌: '웃겼던 것', 글: 'x' }] }].every(x => { const r = save(x); return !r.ok && r.msg; }));
ok('거절한 것은 안 쌓임', sheets['노선도_응답'].rows.length === 3);
ok('밖에서 읽는 길 없음', ['mmAnswers_', 'mmDownloadMenu', 'constructor'].every(a => !post({ action: a }).ok));
sheets['노선도_응답'] = Object.assign(make(), {}); ok('빈 탭이 있어도 제목 줄부터', save(A).ok && sheets['노선도_응답'].rows.length === 2);
while (sheets['노선도_응답'].rows.length <= 501) sheets['노선도_응답'].appendRow(['', '', '', '', '']);
ok('너무 많이 쌓이면 멈춤', save(A).error === 'full');
ctx.onOpen(); ok('시트 메뉴', menu.join() === 'sjAdminMenu,apAdminMenu,mmDownloadMenu');
console.log(bad ? bad + ' FAIL' : 'ALL PASS'); process.exit(bad ? 1 : 0);
