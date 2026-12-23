/* 임원 신청(Apply.gs) 시험. test.js와 같은 흉내 서비스로 Code.gs+Apply.gs를 함께 돌린다. 실제 시트에 쓰지 않는다.
 * 사용: node apps-script/sangjeom/apply.test.js */
const fs = require('fs'), vm = require('vm'), crypto = require('crypto'), path = require('path');
class Sheet {
  constructor(name) { this.name = name; this.rows = []; }
  getLastRow() { return this.rows.length; }
  appendRow(a) { this.rows.push(a.slice()); return this; }
  setFrozenRows() {}
  getRange(r, c, nr = 1, nc = 1) {
    const sh = this;
    const ensure = (rr, cc) => { while (sh.rows.length < rr) sh.rows.push([]); const x = sh.rows[rr - 1]; while (x.length < cc) x.push(''); return x; };
    return {
      getValues() { const o = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) { const v = sh.rows[r - 1 + i]; row.push(v && v[c - 1 + j] !== undefined ? v[c - 1 + j] : ''); } o.push(row); } return o; },
      setValues(v) { v.forEach((row, i) => row.forEach((x, j) => { ensure(r + i, c + j)[c - 1 + j] = x; })); return this; },
      getValue() { const v = sh.rows[r - 1]; return v && v[c - 1] !== undefined ? v[c - 1] : ''; },
      setValue(x) { ensure(r, c)[c - 1] = x; return this; }
    };
  }
}
const sheets = {};
const ss = { getSheetByName: n => sheets[n] || null, insertSheet: n => (sheets[n] = new Sheet(n)) };
const cacheStore = {};
const props = {};
const ctx = {
  console: { log() {}, error(e) { process.stderr.write(String(e) + '\n'); } }, Date, JSON, Math, Number, String, Object, Array, Buffer,
  SpreadsheetApp: { getActiveSpreadsheet: () => ss, flush() {} },
  CacheService: { getScriptCache: () => ({ get: k => cacheStore[k] || null, put: (k, v) => { cacheStore[k] = v; }, remove: k => { delete cacheStore[k]; } }) },
  LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => (k in props ? props[k] : null), setProperty: (k, v) => { props[k] = v; } }) },
  ContentService: { MimeType: { JSON: 'json' }, createTextOutput: t => ({ setMimeType() { return this; }, getContent: () => t }) },
  Utilities: {
    getUuid: () => crypto.randomUUID(),
    computeHmacSha256Signature: (t, k) => [...crypto.createHmac('sha256', k).update(t).digest()],
    base64Encode: b => Buffer.from(b).toString('base64'),
    formatDate: (d, tz) => new Intl.DateTimeFormat('en-CA', { timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit' }).format(d).split('-').join('')
  }
};
vm.createContext(ctx);
const src = ['Code.gs', 'Apply.gs'].map(f => fs.readFileSync(path.join(__dirname, f), 'utf8')).join('\n');
// 마감 전 날짜로 시험하려고 AP_DEADLINE만 바꾼다(실제 파일은 그대로)
vm.runInContext(src.replace(/const AP_DEADLINE = '[^']+'/, "const AP_DEADLINE = '2999-01-01T00:00:00+09:00'") + '\nthis.sjSetAdminKey_=sjSetAdminKey_;this.apSetAdminKey_=apSetAdminKey_;', ctx);

const results = [];
const ok = (name, cond) => results.push((cond ? 'PASS ' : 'FAIL ') + name);
const POST = b => JSON.parse(ctx.doPost({ postData: { contents: JSON.stringify(b) } }).getContent());
const KEY = 'admin-key-1234';
const A = b => POST(Object.assign({ key: KEY }, b));
const base = o => Object.assign({ action: 'apSubmit', sid: '10305', name: '김가나', gender: '여', track: 'new', cand: false, d1: '알림부', d2: '홍보기획부', role: '', answers: { motive: '하고 싶어요', agree: true }, labels: { motive: '지원 동기', agree: '약속' }, pin: '1234' }, o);
const rows = () => sheets['임원_신청'].rows;

ok('기존 상점 경로 그대로', POST({ action: 'sjAdmin', key: 'x' }).error === 'no_admin');
ok('없는 action 거부', POST({ action: 'toString' }).error === 'bad_input');
ok('apInfo 기본 닫힘', POST({ action: 'apInfo' }).open === false);
ok('닫혀 있으면 closed', POST(base()).error === 'closed');
// 심사판 전용 비밀번호(2026-12-04): 상점 관리 비밀번호로는 못 연다
const SHOP = 'shop-key-5678';
ctx.sjSetAdminKey_(SHOP);
ok('심사판 비밀번호 정하기 전엔 no_admin', A({ action: 'apAdmin' }).error === 'no_admin');
ok('상점 관리와 같은 값은 거부', ctx.apSetAdminKey_(SHOP) === 'same');
ok('짧은 값 거부', ctx.apSetAdminKey_('abc') === 'short');
ok('심사판 비밀번호 정하기', ctx.apSetAdminKey_(KEY) === 'ok');
ok('상점 관리 비밀번호로 심사판 거부', POST({ action: 'apAdmin', key: SHOP }).error === 'no_auth');
ok('상점 관리 비밀번호로 열기 거부', POST({ action: 'apAdminSet', open: true, key: SHOP }).error === 'no_auth');
ok('심사판 비밀번호로 상점 관리 거부', POST({ action: 'sjAdmin', key: KEY }).error === 'no_auth');
ok('상점 관리 비밀번호로 상점 관리 열림', POST({ action: 'sjAdmin', key: SHOP }).ok === true);
ok('키 없이 열기 거부', POST({ action: 'apAdminSet', open: true, key: 'nope1' }).error === 'no_auth');
ok('열기', A({ action: 'apAdminSet', open: true }).accepting === true);
ok('apInfo 열림', POST({ action: 'apInfo' }).open === true);
ok('잘못된 학번', POST(base({ sid: '19999' })).error === 'bad_input');
ok('확인 번호 3자리 거부', POST(base({ pin: '123' })).error === 'bad_input');
ok('1·2지망 같으면 거부', POST(base({ d2: '알림부' })).error === 'bad_input');
ok('없는 부서 거부', POST(base({ d1: '체육부' })).error === 'bad_input');
ok('3학년 학번은 학번 검사에서 거부', POST(base({ sid: '30305' })).error === 'grade');
/* 2026-11-24 새 지원서: 자리 여러 개(roles) */
ok('자리 배열에 없는 값 거부', POST(base({ sid: '10701', roles: ['회장'] })).error === 'bad_input');
ok('빈 자리 배열 거부', POST(base({ sid: '10701', roles: [] })).error === 'bad_input');
ok('1학년 신규는 부장·차장 못 고름', POST(base({ sid: '10701', roles: ['부장', '부원'] })).error === 'grade');
ok('부장·차장은 2학년만', POST(base({ track: 'lead', role: 'head' })).error === 'grade');
ok('부장·차장은 희망 역할 필수', POST(base({ sid: '20101', track: 'lead' })).error === 'bad_input');
ok('이상한 답 키 거부', POST(base({ answers: { 'constructor ': 'x' } })).error === 'bad_input');
let r = POST(base({ name: '=김가나' }));
ok('새 신청', r.ok && r.created);
ok('이름 수식 막음', String(rows()[1][4]).startsWith("'="));
ok('확인 번호 원문 저장 안 됨', !JSON.stringify(rows()).includes('1234'));
ok('읽기용 답 칸', String(rows()[1][11]).includes('[지원 동기] 하고 싶어요') && String(rows()[1][11]).includes('[약속] 예'));
ok('같은 학번 새로 내기 막음', POST(base()).error === 'exists');
ok('틀린 번호로 고치기 거부', POST(base({ edit: true, pin: '9999' })).error === 'pin');
ok('apMine 틀린 번호', POST({ action: 'apMine', sid: '10305', pin: '0000' }).error === 'pin');
r = POST({ action: 'apMine', sid: '10305', pin: '1234' });
ok('apMine(심사 상태는 안 줌)', r.ok && r.app.track === 'new' && r.app.answers.motive === '하고 싶어요' && r.app.status === undefined);
r = POST(base({ edit: true, answers: { motive: '고쳤어요' }, cand: true }));
ok('고치기', r.ok && r.created === false && rows().length === 2 && rows()[1][2] !== '' && rows()[1][16] === 1 && rows()[1][7] === '예');
POST(base({ edit: true, pin: '1111' })); POST(base({ edit: true, pin: '1112' }));
ok('5번째 틀림까지는 pin', POST(base({ edit: true, pin: '1113' })).error === 'pin');
ok('5번 틀린 뒤엔 맞는 번호도 busy', POST(base({ edit: true })).error === 'busy' && POST({ action: 'apMine', sid: '10305', pin: '1234' }).error === 'busy');
r = A({ action: 'apAdmin' });
ok('심사판 목록', r.ok && r.rows.length === 1 && r.rows[0].status === '접수' && r.rows[0].cand === true && r.rows[0].answers.motive === '고쳤어요');
ok('심사판 키 없으면 거부', POST({ action: 'apAdmin' }).error === 'no_auth');
const id = r.rows[0].id;
ok('상태 잘못 거부', A({ action: 'apAdminMark', id, status: '합격!' }).error === 'bad_input');
r = A({ action: 'apAdminMark', id, status: '서류 통과', memo: '+성실' });
ok('상태·메모', r.ok && r.row.status === '서류 통과' && r.row.memo === "'+성실");
{ const keep = rows().find(x => x[0] === id);
  r = A({ action: 'apAdminMark', id, name: ' 김바름 ', gender: '여' });
  const now = rows().find(x => x[0] === id);
  ok('선생님이 이름·성별 고치기', r.ok && r.row.name === '김바름' && r.row.gender === '여' && now[4] === '김바름' && now[5] === '여' && now[14] === '서류 통과' && now[3] === keep[3] && now[13] === keep[13]);
  ok('이름 한 글자·성별 잘못 거부', A({ action: 'apAdminMark', id, name: '김' }).error === 'bad_input' && A({ action: 'apAdminMark', id, gender: '?' }).error === 'bad_input');
  ok('이름 고치기도 관리 비밀번호 필요', POST({ action: 'apAdminMark', id, name: '몰래바꿈' }).error === 'no_auth' && rows().find(x => x[0] === id)[4] === '김바름'); }
r = A({ action: 'apAdminMark', id, resetPin: true });
ok('확인 번호 풀기', r.ok && r.row.pinless === true);
r = POST(base({ edit: true, pin: '5678', answers: { motive: '새 번호' } }));
ok('풀린 뒤 새 번호로 고치기(틀린 횟수도 지워짐)', r.ok);
ok('새 번호만 맞음', POST(base({ edit: true, pin: '1234' })).error === 'pin' && POST({ action: 'apMine', sid: '10305', pin: '5678' }).ok);
ok('고쳐도 심사 상태 그대로', A({ action: 'apAdmin' }).rows[0].status === '서류 통과');
ok('2학년 신규(부장+차장)는 추가 모집 없이 받음', POST(base({ sid: '20305', pin: '4321', roles: ['차장', '부장'] })).ok && rows()[rows().length - 1][10] === '부장·차장');
ok('1학년 신규 부원', POST(base({ sid: '10702', pin: '4321', roles: ['부원'] })).ok && rows()[rows().length - 1][10] === '부원');
ok('기존 임원 1학년도 부장·차장·부원 모두', POST(base({ sid: '10703', pin: '4321', track: 'member', roles: ['부원', '부장', '차장'], answers: { now_dept: '알림부' } })).ok && rows()[rows().length - 1][10] === '부장·차장·부원' && rows()[rows().length - 1][6] === '기존 임원 계속');
r = POST({ action: 'apMine', sid: '20305', pin: '4321' });
ok('apMine이 자리 배열을 줌', r.ok && r.app.track === 'new' && r.app.roles.join() === '부장,차장');
ok('고치기에서도 1학년 부장은 막힘', POST(base({ sid: '10702', pin: '4321', roles: ['부장'], edit: true })).error === 'grade');
ok('2학년 추가 모집 값은 보내도 오류 없음(옛 화면)', A({ action: 'apAdminSet', g2New: true }).ok && A({ action: 'apAdminSet', g2New: false }).ok);
const big = {}; for (let k = 0; k < 30; k++) big['q' + k] = '"'.repeat(1500);
ok('시트 칸 한도 넘는 답 거부', POST(base({ sid: '10901', answers: big })).error === 'bad_input');
ok('옛 화면 부장·차장 2학년(2지망 없음)', POST(base({ sid: '20101', track: 'lead', role: 'any', d2: '' })).ok && rows()[rows().length - 1][10] === '부장·차장 모두');
r = POST({ action: 'apMine', sid: '20101', pin: '1234' });
ok('옛 «부장·차장 모두»도 자리 배열로 읽힘', r.ok && r.app.track === 'lead' && r.app.role === 'any' && r.app.roles.join() === '부장,차장');
ok('옛 부장·차장 신청을 새 화면에서 신규(부장)로 고침', POST(base({ sid: '20101', track: 'new', roles: ['부장'], edit: true })).ok && rows().find(x => x[3] === '20101')[6] === '신규 임원' && rows().find(x => x[3] === '20101')[10] === '부장');
A({ action: 'apAdminMark', id, status: '취소' });
ok('취소된 신청은 못 고침', POST(base({ edit: true, pin: '5678' })).error === 'closed');
ok('닫기', A({ action: 'apAdminSet', open: false }).accepting === false && POST(base({ sid: '10101' })).error === 'closed');

/* ── 보관(2026-11-25): 잘못 낸 신청을 빼 두고 같은 학번으로 새로 내기 ── */
A({ action: 'apAdminSet', open: true });
POST(base({ sid: '10811', pin: '1111' }));
const arcId = rows().find(x => x[3] === '10811')[0];
ok('보관 상태 받음', A({ action: 'apAdminMark', id: arcId, status: '보관' }).ok);
ok('보관한 학번은 고치기·불러오기에서 없음', POST(base({ sid: '10811', pin: '1111', edit: true })).error === 'not_found' && POST({ action: 'apMine', sid: '10811', pin: '1111' }).error === 'not_found');
ok('보관한 학번으로 새로 냄(옛 줄은 남음)', POST(base({ sid: '10811', pin: '2222', d1: '행사진행부' })).ok && rows().filter(x => x[3] === '10811').length === 2);
const newId = rows().filter(x => x[3] === '10811')[1][0];
ok('새 신청은 새 번호로 불러옴', POST({ action: 'apMine', sid: '10811', pin: '2222' }).app.d1 === '행사진행부');
ok('같은 학번 새 신청이 있으면 두 번째 새로 내기는 exists', POST(base({ sid: '10811', pin: '3333' })).error === 'exists');
ok('새 신청이 있으면 보관 되돌리기 막음', A({ action: 'apAdminMark', id: arcId, status: '접수' }).error === 'exists' && rows().find(x => x[0] === arcId)[14] === '보관');
ok('보관 줄 메모는 고칠 수 있음', A({ action: 'apAdminMark', id: arcId, memo: '학번 잘못 씀' }).ok);
ok('보관 줄을 다시 보관(그대로)은 됨', A({ action: 'apAdminMark', id: arcId, status: '보관' }).ok);
A({ action: 'apAdminMark', id: newId, status: '보관' });
ok('새 신청도 보관하면 옛 줄 되돌리기 됨', A({ action: 'apAdminMark', id: arcId, status: '접수' }).ok && POST({ action: 'apMine', sid: '10811', pin: '1111' }).ok);
ok('심사판에 보관 상태 목록', A({ action: 'apAdmin' }).statuses.includes('보관'));

/* ── 심사위원별 점수(2026-11-24) ── */
const J = b => POST(b);
ok('심사위원 더하기는 관리 비밀번호 필요', POST({ action: 'apAdminJudge', key: 'nope1', op: 'add', name: '회장' }).error === 'no_auth');
const ja = A({ action: 'apAdminJudge', op: 'add', name: '회장', stages: ['doc', 'talk', 'dept'], dept: '', paper: true });
const jb = A({ action: 'apAdminJudge', op: 'add', name: '=부회장', stages: ['doc', 'talk', 'dept'], dept: '', paper: true });
ok('심사위원 더하기(번호는 응답에만)', ja.ok && /^[a-z2-9]{4}-[a-z2-9]{4}$/.test(ja.code) && ja.code !== jb.code && !JSON.stringify(props).includes(ja.code.replace('-', '')) && !ja.judges.some(j => 'hash' in j));
ok('같은 이름 거부', A({ action: 'apAdminJudge', op: 'add', name: '회장' }).error === 'exists');
ok('번호 틀리면 no_auth', J({ action: 'apJudge', jkey: 'aaaa-aaaa' }).error === 'no_auth');
r = J({ action: 'apJudge', jkey: ja.code.toUpperCase().replace('-', ' ') });
ok('대문자·띄어 써도 들어감, 심사용 칸만', r.ok && r.judge.name === '회장' && r.rows.length > 0 && r.rows.every(x => x.status === undefined && x.memo === undefined && x.answers === undefined) && !r.rows.some(x => x.id === id));
const app2 = r.rows[0].id;
ok('항목 빠지면 거부', J({ action: 'apJudgeScore', jkey: ja.code, app: app2, stage: 'doc', scores: { motive: 4, plan: 4, solve: 4 } }).error === 'bad_input');
ok('만점 넘으면 거부', J({ action: 'apJudgeScore', jkey: ja.code, app: app2, stage: 'doc', scores: { motive: 6, plan: 4, solve: 4, drive: 4 } }).error === 'bad_input');
ok('없는 단계 거부', J({ action: 'apJudgeScore', jkey: ja.code, app: app2, stage: 'x', scores: {} }).error === 'bad_input');
ok('보관한 신청은 심사위원판에 안 보이고 못 매김', !J({ action: 'apJudge', jkey: ja.code }).rows.some(x => x.id === newId) && J({ action: 'apJudgeScore', jkey: ja.code, app: newId, stage: 'doc', scores: { motive: 4, plan: 4, solve: 4, drive: 4 } }).error === 'not_found');
ok('취소된 신청은 못 매김', J({ action: 'apJudgeScore', jkey: ja.code, app: id, stage: 'doc', scores: { motive: 4, plan: 4, solve: 4, drive: 4 } }).error === 'not_found');
r = J({ action: 'apJudgeScore', jkey: ja.code, app: app2, stage: 'doc', scores: { motive: 4, plan: 5, solve: 3, drive: 4 }, memo: '구체적' });
ok('점수 저장', r.ok && r.score.total === 16 && r.score.full);
r = J({ action: 'apJudgeScore', jkey: ja.code, app: app2, stage: 'doc', scores: { motive: 5, plan: 5, solve: 3, drive: 4 } });
ok('같은 단계 다시 저장은 덮어씀', r.ok && r.score.total === 17 && sheets['임원_심사점수'].rows.length === 2);
J({ action: 'apJudgeScore', jkey: jb.code, app: app2, stage: 'doc', scores: { motive: 3, plan: 3, solve: 3, drive: 3 } });
ok('다른 심사위원 점수는 안 보임', J({ action: 'apJudge', jkey: ja.code }).mine.length === 1);
r = A({ action: 'apAdmin' });
ok('관리 심사판에 사람별 점수·단계', r.judges.length === 2 && r.scores.filter(s => s.app === app2 && s.stage === 'doc').map(s => s.total).sort().join() === '12,17' && r.stages.length === 3);
ok('심사위원 이름 수식 막음(시트)', sheets['임원_심사점수'].rows.some(x => String(x[2]).startsWith("'=")));
const oldCode = ja.code;
const re = A({ action: 'apAdminJudge', op: 'reissue', id: ja.judge.id });
ok('번호 새로 만들면 옛 번호 막힘', re.ok && re.code !== oldCode && J({ action: 'apJudge', jkey: oldCode }).error === 'no_auth' && J({ action: 'apJudge', jkey: re.code }).ok);
A({ action: 'apAdminJudge', op: 'toggle', id: jb.judge.id, on: false });
ok('끈 심사위원은 못 들어옴, 점수는 남음', J({ action: 'apJudge', jkey: jb.code }).error === 'no_auth' && A({ action: 'apAdmin' }).scores.length === 2);
for (let k = 0; k < 30; k++) J({ action: 'apJudge', jkey: 'zzzz-zz' + k });
ok('틀린 번호 30번이면 잠시 막음', J({ action: 'apJudge', jkey: re.code }).error === 'busy');
Object.keys(cacheStore).forEach(k => { delete cacheStore[k]; }); // 아래 시험을 위해 막힘 풀기

// ── 선생님 기록·작년 이력(2026-11-26) ──
POST(base({ sid: '20901', name: '이력가', answers: { rec: '네', paper: true } }));
ok('기록: 신청 안 한 학번 거부', A({ action: 'apAdminNote', sid: '20939', rec: '아님' }).error === 'not_found');
ok('기록: 이상한 추천 값 거부', A({ action: 'apAdminNote', sid: '20901', rec: '추천' }).error === 'bad_input');
ok('기록: 바꿀 게 없으면 거부', A({ action: 'apAdminNote', sid: '20901' }).error === 'bad_input');
ok('기록: 비밀번호 없으면 막음', POST({ action: 'apAdminNote', sid: '20901', rec: '아님' }).ok === false);
r = A({ action: 'apAdminNote', sid: '20901', rec: '아님' });
ok('기록: 추천 아님 저장', r.ok && r.note.rec === '아님' && sheets['임원_교사기록'].rows[1][0] === '20901' && sheets['임원_교사기록'].rows[1][1] === '이력가');
r = A({ action: 'apAdminNote', sid: '20901', paper: true });
ok('기록: 종이 지원서 받은 날 저장, 추천 값은 그대로', r.ok && !!r.note.paper && r.note.rec === '아님');
r = A({ action: 'apAdminNote', sid: '20901', addOp: { who: '담임', tone: '걱정', text: '=수업 태도 확인 필요' } });
ok('기록: 의견 더하기(글 앞 = 그대로)', r.ok && r.note.ops.length === 1 && r.note.ops[0].tone === '걱정' && r.note.ops[0].text === '=수업 태도 확인 필요');
ok('기록: 이상한 평판 값 거부', A({ action: 'apAdminNote', sid: '20901', addOp: { who: '담임', tone: '최고', text: 'x' } }).error === 'bad_input');
const opId = r.note.ops[0].id;
A({ action: 'apAdminNote', sid: '20901', addOp: { who: '교과', tone: '좋음', text: '성실함' } });
ok('기록: 없는 의견 지우기 거부', A({ action: 'apAdminNote', sid: '20901', delOp: 'nope' }).error === 'not_found');
r = A({ action: 'apAdminNote', sid: '20901', delOp: opId });
ok('기록: 의견 지우기(다른 의견은 남음)', r.ok && r.note.ops.length === 1 && r.note.ops[0].who === '교과');
r = A({ action: 'apAdminNote', sid: '20901', paper: false });
ok('기록: 종이 지원서 지우기, 줄은 하나', r.ok && r.note.paper === '' && sheets['임원_교사기록'].rows.length === 2);
const adm = A({ action: 'apAdmin' });
ok('심사판에 학번별 기록이 감', adm.notes['20901'] && adm.notes['20901'].rec === '아님' && adm.notes['20901'].ops.length === 1 && Array.isArray(adm.tones));
ok('작년 시트가 없으면 이력 빈 칸', adm.history && Object.keys(adm.history).length === 0 && adm.past === false);
const pastSh = ss.insertSheet('임원_작년지원');
pastSh.appendRow(['모집 연도', '학번', '이름', '성별', '지원 부서', '결과', '교사 추천', '벌점', '비고']);
pastSh.appendRow([2025, '10633', '이력가', '여', '알림부', '탈락', '', '2', '']);
pastSh.appendRow([2025, '20633', '이력가', '여', '알림부', '선발', '', '', '']); // 학년이 안 맞음(지금 3학년이어야 함)
pastSh.appendRow([2025, '10101', '다른이', '남', '알림부', '선발', '', '', '']);
const adm2 = A({ action: 'apAdmin' });
ok('작년 이력: 이름+학년 하나 오른 사람만', adm2.history['20901'] && adm2.history['20901'].length === 1 && adm2.history['20901'][0].result === '탈락' && adm2.history['20901'][0].sid === '10633');
ok('작년 이력: 다른 학생엔 안 붙음', Object.keys(adm2.history).length === 1);
// 이알리미 벌점(2026-12-22)
ok('벌점: 탭이 없으면 빈 칸', adm2.demerits && Object.keys(adm2.demerits).length === 0);
const demSh = ss.insertSheet('임원_벌점');
demSh.appendRow(['학번', '벌점', '건수', '내역(JSON)', '조회일']);
demSh.appendRow([20901, 4, 2, JSON.stringify([['03-19', '벌점시험항목', 1], ['04-02', '실내외 소란', 3]]), '2026-12-22']);
demSh.appendRow(['10101', 0, 0, '[]', '2026-12-22']);
demSh.appendRow(['10102', 9, 1, '깨진 글', '2026-12-22']);
demSh.appendRow(['10103', 1, 1, '[null]', '2026-12-22']);
demSh.appendRow(['10104', 1, 1, '[["03-19","지각","1점"]]', '2026-12-22']);
const dm = A({ action: 'apAdmin' }).demerits;
ok('벌점: 합계는 내역에서 셈, 숫자 학번도 됨', dm['20901'] && dm['20901'].sum === 4 && dm['20901'].list.length === 2 && dm['20901'].at === '2026-12-22');
ok('벌점: 0점과 조회 안 함·깨진 내역 구분', dm['10101'] && dm['10101'].sum === 0 && !('10102' in dm) && !('10103' in dm) && !('10104' in dm));
ok('벌점: 비밀번호 없으면 안 줌', !JSON.stringify(POST({ action: 'apAdmin', key: 'wrong-key' })).includes('벌점시험항목'));
POST(base({ sid: '20902', name: '종이나', answers: { rec: '아니요' } }));
ok('종이 묶음: 신청 안 한 학번 섞이면 거부', A({ action: 'apAdminPaper', set: { '20901': true, '20939': true } }).error === 'not_found');
ok('종이 묶음: 값이 참·거짓 아니면 거부', A({ action: 'apAdminPaper', set: { '20901': 'yes' } }).error === 'bad_input');
ok('종이 묶음: 비밀번호 없으면 막음', POST({ action: 'apAdminPaper', set: { '20901': true } }).ok === false);
r = A({ action: 'apAdminPaper', set: { '20901': true, '20902': true } });
ok('종이 묶음: 둘 다 받음, 기존 기록(추천·의견) 그대로', r.ok && r.notes['20901'].paper && r.notes['20902'].paper && r.notes['20901'].rec === '아님' && r.notes['20901'].ops.length === 1);
const nRows = sheets['임원_교사기록'].rows.length;
r = A({ action: 'apAdminPaper', set: { '20902': false } });
ok('종이 묶음: 지우기, 줄 수 그대로', r.ok && r.notes['20902'].paper === '' && sheets['임원_교사기록'].rows.length === nRows);
const jv = J({ action: 'apJudge', jkey: re.code });
ok('심사위원판엔 기록·이력이 안 감', jv.ok && !('notes' in jv) && !('history' in jv) && !JSON.stringify(jv).includes('성실함'));
ok('심사위원판엔 벌점이 안 감', !('demerits' in jv) && !JSON.stringify(jv).includes('벌점시험항목'));
const mine = POST({ action: 'apMine', sid: '20901', pin: '1234' });
ok('학생 화면엔 기록이 안 감', mine.ok && !JSON.stringify(mine).includes('성실함') && !('note' in mine.app));
ok('학생 화면엔 벌점이 안 감', !JSON.stringify(mine).includes('demerit') && !JSON.stringify(mine).includes('벌점시험항목'));

/* 2026-11-30 선생님 의견 직접 넣기(?opinion=1)·학년별 목표 인원 */
ok('선생님: 비밀번호 없으면 못 만듦', POST({ action: 'apAdminTeacher', op: 'add', list: [{ name: '2-9 담임', scope: '209' }] }).ok === false);
ok('선생님: 이상한 범위 거부', A({ action: 'apAdminTeacher', op: 'add', list: [{ name: 'x', scope: '3' }] }).error === 'bad_input');
ok('선생님: 같은 이름 두 번 거부(하나도 안 만듦)', A({ action: 'apAdminTeacher', op: 'add', list: [{ name: '중복', scope: '' }, { name: '중복', scope: '' }] }).error === 'exists' && !props.APPLY_2027_TEACHERS);
const tc = A({ action: 'apAdminTeacher', op: 'add', list: [{ name: '2-9 담임', scope: '209' }, { name: '1학년부장', scope: '1' }, { name: '전체 선생님', scope: '' }] });
ok('선생님: 세 명 한 번에, 번호 셋', tc.ok && tc.codes.length === 3 && tc.teachers.length === 3 && tc.codes.every(c => /^[a-z2-9]{4}-[a-z2-9]{4}$/.test(c.code)));
ok('선생님: 번호 원문 저장 안 됨', !tc.codes.some(c => props.APPLY_2027_TEACHERS.includes(c.code.replace('-', ''))) && !props.APPLY_2027_TEACHERS.includes(tc.codes[0].code));
ok('선생님: 이미 있는 이름 거부', A({ action: 'apAdminTeacher', op: 'add', list: [{ name: '2-9 담임', scope: '' }] }).error === 'exists');
const O = (code, b) => POST(Object.assign({ okey: code }, b));
const c209 = tc.codes[0].code, cg1 = tc.codes[1].code, call_ = tc.codes[2].code;
ok('선생님: 틀린 번호', O('zzzz-zzzz', { action: 'apOpinion' }).error === 'no_auth');
ok('선생님: 심사 비밀번호로는 못 들어옴', POST({ action: 'apOpinion', okey: KEY }).error === 'no_auth');
let ov = O(c209, { action: 'apOpinion' });
ok('선생님 의견판엔 벌점이 안 감', ov.ok && !('demerits' in ov) && !JSON.stringify(ov).includes('벌점시험항목'));
ok('선생님(반): 자기 반만 보임', ov.ok && ov.rows.length >= 1 && ov.rows.every(x => x.sid.startsWith('209')) && ov.teacher.name === '2-9 담임');
ok('선생님: 심사 상태·메모·답·확인 번호·다른 의견 안 줌', ov.rows.every(x => !('status' in x) && !('memo' in x) && !('answers' in x) && !('pin' in x)) && !JSON.stringify(ov).includes('성실함') && !('notes' in ov));
ov = O(cg1, { action: 'apOpinion' });
ok('선생님(학년): 1학년만', ov.ok && ov.rows.length >= 1 && ov.rows.every(x => x.sid[0] === '1'));
ok('선생님: 범위 밖 학생엔 못 씀', O(cg1, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: 'x' } }).error === 'not_found');
ok('선생님: 빈 글 거부', O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: '  ' } }).error === 'bad_input');
r = O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: '=반에서 궂은일을 먼저 함', who: '가짜 이름' } });
ok('선생님: 의견 더하기(이름은 번호 주인으로)', r.ok && r.mine.length === 1 && r.mine[0].who === '2-9 담임' && r.mine[0].text === '=반에서 궂은일을 먼저 함');
const tOp = r.mine[0].id;
r = O(call_, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '보통', text: '수업 땐 조용함' } });
ok('선생님: 다른 선생님 의견은 내 목록에 안 보임', r.ok && r.mine.length === 1 && r.mine[0].who === '전체 선생님');
ok('선생님: 다른 선생님 의견은 못 지움', O(call_, { action: 'apOpinionNote', sid: '20901', delOp: tOp }).error === 'not_found');
ok('선생님: 효니가 쓴 의견도 못 지움', O(call_, { action: 'apOpinionNote', sid: '20901', delOp: A({ action: 'apAdmin' }).notes['20901'].ops[0].id }).error === 'not_found');
let an = A({ action: 'apAdmin' }).notes['20901'];
ok('심사판엔 모든 의견(효니·선생님 둘)이 보이고 추천·종이 그대로', an.ops.length === 3 && an.ops.some(o => o.who === '2-9 담임' && o.tid) && an.rec === '아님' && !!an.paper);
r = O(c209, { action: 'apOpinionNote', sid: '20901', delOp: tOp });
ok('선생님: 내 의견 지우기', r.ok && r.mine.length === 0 && A({ action: 'apAdmin' }).notes['20901'].ops.length === 2);
ok('선생님 의견도 심사위원판엔 안 감', !JSON.stringify(J({ action: 'apJudge', jkey: re.code })).includes('수업 땐 조용함'));
ok('선생님 의견도 학생 화면엔 안 감', !JSON.stringify(POST({ action: 'apMine', sid: '20901', pin: '1234' })).includes('수업 땐 조용함'));
{ // 담임/반 칸(선택, 2026-12-04)
  r = O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '보통', text: '숙제를 잘 챙김', by: '  2-9 담임\n국어 ' } });
  const mine = r.ok && r.mine.find(o => o.text === '숙제를 잘 챙김');
  ok('담임/반: 저장(줄바꿈 정리)', !!mine && mine.by === '2-9 담임 국어' && mine.who === '2-9 담임');
  ok('담임/반: 심사판에도 보임', A({ action: 'apAdmin' }).notes['20901'].ops.some(o => o.by === '2-9 담임 국어'));
  r = O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: '칸 없이', by: '' } });
  const nb = r.ok && r.mine.find(o => o.text === '칸 없이');
  ok('담임/반: 비우면 칸 없이 저장', !!nb && !('by' in nb));
  ok('담임/반: 20자로 자름', (() => { const x = O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: '긴 칸', by: '가'.repeat(30) } }); return x.ok && x.mine.find(o => o.text === '긴 칸').by.length === 20; })());
  O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: '빈 의견은?', by: '1-1' } });
  ok('담임/반만 있고 의견 없으면 거부', O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: ' ', by: '1-1' } }).error === 'bad_input');
  // 뒷정리: 이 묶음에서 남긴 것 지우기
  O(c209, { action: 'apOpinion' }).mine['20901'].filter(o => ['숙제를 잘 챙김', '칸 없이', '긴 칸', '빈 의견은?'].includes(o.text)).forEach(o => O(c209, { action: 'apOpinionNote', sid: '20901', delOp: o.id }));
}
{ // 불합격(서류 탈락)은 의견판에서 빠지고 새 의견도 못 넣음, 효니 심사판엔 그대로(2026-12-04)
  const fr = A({ action: 'apAdmin' }).rows.find(x => x.sid === '20901');
  const was = fr.status;
  ok('불합격: 상태 바꿈', A({ action: 'apAdminMark', id: fr.id, status: '불합격' }).ok);
  ok('불합격: 의견판 목록에서 빠짐', !O(c209, { action: 'apOpinion' }).rows.some(x => x.sid === '20901'));
  ok('불합격: 새 의견 못 넣음', O(c209, { action: 'apOpinionNote', sid: '20901', addOp: { tone: '좋음', text: 'x' } }).error === 'not_found');
  ok('불합격: 효니 심사판엔 그대로', A({ action: 'apAdmin' }).rows.some(x => x.sid === '20901' && x.status === '불합격'));
  ok('불합격: 심사위원판 목록에서 빠짐', !J({ action: 'apJudge', jkey: re.code }).rows.some(x => x.id === fr.id));
  ok('불합격: 심사위원이 못 매김', J({ action: 'apJudgeScore', jkey: re.code, app: fr.id, stage: 'doc', scores: { motive: 3, plan: 3, solve: 3, drive: 3 } }).error === 'not_found');
  ok('불합격: 보류는 의견판에 그대로', A({ action: 'apAdminMark', id: fr.id, status: '보류' }).ok && O(c209, { action: 'apOpinion' }).rows.some(x => x.sid === '20901'));
  ok('불합격: 보류면 심사위원판에 다시 보임', J({ action: 'apJudge', jkey: re.code }).rows.some(x => x.id === fr.id));
  A({ action: 'apAdminMark', id: fr.id, status: was });
}
const tid = tc.codes[2].id;
r = A({ action: 'apAdminTeacher', op: 'toggle', id: tid, on: false });
ok('선생님 끄면 못 들어옴, 쓴 의견은 남음', r.ok && O(call_, { action: 'apOpinion' }).error === 'no_auth' && A({ action: 'apAdmin' }).notes['20901'].ops.some(o => o.who === '전체 선생님'));
r = A({ action: 'apAdminTeacher', op: 'reissue', id: tc.codes[0].id });
ok('번호 새로 만들면 옛 번호 막힘', r.ok && r.code && O(c209, { action: 'apOpinion' }).error === 'no_auth' && O(r.code, { action: 'apOpinion' }).ok);
ok('심사판에 선생님 목록(번호 HMAC 없이)', A({ action: 'apAdmin' }).teachers.length === 3 && !JSON.stringify(A({ action: 'apAdmin' }).teachers).includes('hash'));
// 번호 지우기(2026-12-01)
const reCode = r.code; // 바로 위에서 새로 만든 2-9 담임 번호
ok('지우기: 비밀번호 없으면 못 함', POST({ action: 'apAdminTeacher', op: 'remove', ids: [tid] }).ok === false && A({ action: 'apAdmin' }).teachers.length === 3);
ok('지우기: 빈 목록 거부', A({ action: 'apAdminTeacher', op: 'remove', ids: [] }).error === 'bad_input');
ok('지우기: 없는 번호가 섞이면 하나도 안 지움', A({ action: 'apAdminTeacher', op: 'remove', ids: [tid, 'tnope'] }).error === 'not_found' && A({ action: 'apAdmin' }).teachers.length === 3);
r = A({ action: 'apAdminTeacher', op: 'remove', ids: [tid, tc.codes[1].id] });
ok('지우기: 여러 개 한 번에, 남은 것만 목록에', r.ok && r.teachers.length === 1 && r.teachers[0].id === tc.codes[0].id);
ok('지우기: 지운 번호로 못 들어옴', O(tc.codes[1].code, { action: 'apOpinion' }).error === 'no_auth');
ok('지우기: 지운 선생님이 남긴 의견은 그대로', A({ action: 'apAdmin' }).notes['20901'].ops.some(o => o.who === '전체 선생님'));
ok('지우기: 남은 선생님은 그대로 들어옴', O(reCode, { action: 'apOpinion' }).ok);
// 목표 인원
ok('목표: 이상한 묶음 거부', A({ action: 'apAdminSet', targets: { g3new: { m: 1 } } }).error === 'bad_input');
ok('목표: 음수 거부', A({ action: 'apAdminSet', targets: { g1new: { m: -1 } } }).error === 'bad_input');
r = A({ action: 'apAdminSet', targets: { g1new: { m: 4, f: 6 }, g2member: { m: '', f: 3 } } });
ok('목표 저장(빈칸은 안 정함), 신청 열림 그대로', r.ok && r.targets.g1new.m === 4 && r.targets.g2member.f === 3 && !('m' in r.targets.g2member) && r.accepting === true);
ok('목표: 심사판에 감', A({ action: 'apAdmin' }).targets.g1new.f === 6);
ok('목표: 열기·닫기만 하면 목표 그대로', A({ action: 'apAdminSet', open: true }).targets.g1new.m === 4);

ok('상태 «최종 선발» 받음', A({ action: 'apAdminMark', id: rows()[1][0], status: '최종 선발' }).ok === true && A({ action: 'apAdmin' }).statuses.includes('최종 선발'));
ok('심사위원판엔 최종 선발 학생도 그대로', J({ action: 'apJudge', jkey: re.code }).rows.some(x => x.id === rows()[1][0]));
// ── 종이 지원서 옮긴 글·스캔(2026-12-04) ──
const JPG = n => '/9j/' + 'A'.repeat(n);
const pput = o => A(Object.assign({ action: 'apAdminPaperPut', sid: '10305', name: '김가나', form: '신규', check: false, doc: { 답: { '1. 동기': '하고 싶어요', '2. 행사': { 축제: { 좋았던점: '재미' } } }, 특이: ['흐림'] }, draft: { motive: { score: 3, why: '보통' }, plan: { score: 4, why: '구체' } }, imgs: [JPG(100000), JPG(10)] }, o));
ok('종이: 비밀번호 없으면 못 올림', POST({ action: 'apAdminPaperPut', sid: '10305', form: '신규', doc: {}, draft: {}, imgs: [] }).error === 'no_auth');
ok('종이: JPEG 아닌 그림 거부', pput({ imgs: ['iVBORw0KGgo='] }).error === 'bad_input');
ok('종이: 9쪽 넘게 거부', pput({ imgs: Array(9).fill(JPG(4)) }).error === 'bad_input');
ok('종이: 점수 6 거부', pput({ draft: { motive: { score: 6 } } }).error === 'bad_input');
ok('종이: 양식 모르면 거부', pput({ form: '부장' }).error === 'bad_input');
ok('종이: 빈 칸(null)은 빈 글자로 받음', pput({ doc: { 답: { q: 'a' }, 지망2: null } }).ok && A({ action: 'apAdminPaperDoc', sid: '10305' }).paper.doc.지망2 === '');
ok('종이: __proto__ 키 거부', pput({ doc: JSON.parse('{"답":{"__proto__":{"x":"1"}}}') }).error === 'bad_input');
r = pput();
ok('종이: 올리기(합계 7, 2쪽)', r.ok && r.paper.total === 7 && r.paper.pages === 2 && !r.paper.doc);
ok('종이: 큰 그림은 칸 여러 개로 나뉨', sheets['임원_종이그림'].rows[1][2] === 3 && sheets['임원_종이그림'].rows[1][3].length === 45001);
ok('종이: 칸마다 앞머리 i(+·=로 시작해 수식이 되지 않게)', sheets['임원_종이그림'].rows[1].slice(3, 6).every(c => c.charAt(0) === 'i'));
let pb = A({ action: 'apAdmin' });
ok('종이: 심사판에 요약만(글·그림 없음)', pb.papers['10305'].pages === 2 && !JSON.stringify(pb.papers).includes('하고 싶어요') && !JSON.stringify(pb).includes('/9j/'));
ok('종이: 글 읽기', A({ action: 'apAdminPaperDoc', sid: '10305' }).paper.doc.답['1. 동기'] === '하고 싶어요');
ok('종이: 그림 읽기는 나뉜 칸을 이어 붙임', A({ action: 'apAdminPaperImg', sid: '10305', n: 1 }).img === JPG(100000));
ok('종이: 없는 쪽 not_found', A({ action: 'apAdminPaperImg', sid: '10305', n: 3 }).error === 'not_found');
ok('종이: 비밀번호 없으면 글·그림 못 읽음', POST({ action: 'apAdminPaperDoc', sid: '10305' }).error === 'no_auth' && POST({ action: 'apAdminPaperImg', sid: '10305', n: 1 }).error === 'no_auth');
{ // 심사위원판: 쪽 수만 첫 화면에, 글·스캔은 심사위원 번호로 따로(초안·특이는 빼고, 2026-12-04)
  const jb0 = J({ action: 'apJudge', jkey: re.code });
  const vis = jb0.rows.some(x => x.sid === '10305');
  ok('종이(심사위원): 첫 화면엔 쪽 수·양식만', !JSON.stringify(jb0).includes('하고 싶어요') && !JSON.stringify(jb0).includes('/9j/') && (vis ? jb0.papers['10305'].pages === 2 && jb0.papers['10305'].form === '신규' && !('total' in jb0.papers['10305']) && !('name' in jb0.papers['10305']) : !jb0.papers['10305']));
  const jd = J({ action: 'apJudgePaperDoc', jkey: re.code, sid: '10305' }), ji = J({ action: 'apJudgePaperImg', jkey: re.code, sid: '10305', n: 1 });
  if (vis) {
    ok('종이(심사위원): 옮긴 글은 오되 초안·특이는 안 옴', jd.ok && jd.paper.doc.답['1. 동기'] === '하고 싶어요' && !JSON.stringify(jd).includes('흐림') && !JSON.stringify(jd).includes('보통') && !('draft' in jd.paper) && !('total' in jd.paper));
    ok('종이(심사위원): 스캔 읽기', ji.ok && ji.img === JPG(100000));
  } else ok('종이(심사위원): 안 보이는 신청은 못 엶', jd.error === 'not_found' && ji.error === 'not_found');
  ok('종이(심사위원): 번호 틀리면 no_auth', J({ action: 'apJudgePaperDoc', jkey: 'zzzz-zzzz', sid: '10305' }).error === 'no_auth' && J({ action: 'apJudgePaperImg', jkey: 'zzzz-zzzz', sid: '10305', n: 1 }).error === 'no_auth');
  ok('종이(심사위원): 신청 없는 학번은 not_found', J({ action: 'apJudgePaperDoc', jkey: re.code, sid: '10338' }).error === 'not_found');
  ok('종이(심사위원): 선생님 의견 번호로는 못 엶', J({ action: 'apJudgePaperImg', jkey: reCode, sid: '10305', n: 1 }).error === 'no_auth');
}
ok('종이: 선생님 의견판엔 안 감', !('papers' in O(reCode, { action: 'apOpinion' })) && !JSON.stringify(O(reCode, { action: 'apOpinion' })).includes('흐림'));
ok('종이: 심사위원·선생님 번호로 종이 경로 못 엶', POST({ action: 'apAdminPaperDoc', sid: '10305', key: re.code }).error === 'no_auth' && POST({ action: 'apAdminPaperImg', sid: '10305', n: 1, key: reCode }).error === 'no_auth');
r = pput({ imgs: [JPG(5)], check: true });
ok('종이: 다시 올리면 덮어씀(1쪽, 남는 옛 줄 비움)', r.ok && r.paper.pages === 1 && r.paper.check === '확인 필요' && A({ action: 'apAdminPaperImg', sid: '10305', n: 1 }).img === JPG(5) && A({ action: 'apAdminPaperImg', sid: '10305', n: 2 }).error === 'not_found');
const imgRows = sheets['임원_종이그림'].rows.length;
pput({ sid: '20207', imgs: [JPG(6)] });
ok('종이: 다른 학번은 비운 줄을 다시 씀', sheets['임원_종이그림'].rows.length === imgRows);
ok('종이: 이름만 고치기(확인 표시는 그대로)', (r = A({ action: 'apAdminPaperFix', sid: '10305', name: ' 고친 이름 ' })).ok && r.papers['10305'].name === '고친 이름' && r.papers['10305'].check === '확인 필요');
ok('종이: 빈 이름은 bad_input', A({ action: 'apAdminPaperFix', sid: '10305', name: '  ' }).error === 'bad_input');
ok('종이: 학번 확인 «맞음»+이름', (r = A({ action: 'apAdminPaperFix', sid: '10305', ok: true, name: '명단 이름' })).papers['10305'].check === '' && r.papers['10305'].name === '명단 이름');
ok('종이: 옮길 학번에 이미 있으면 exists', A({ action: 'apAdminPaperFix', sid: '10305', to: '20207' }).error === 'exists');
r = A({ action: 'apAdminPaperFix', sid: '10305', to: '10306' });
ok('종이: 다른 학번으로 옮기기(글·그림 같이)', r.ok && r.papers['10306'] && !r.papers['10305'] && A({ action: 'apAdminPaperImg', sid: '10306', n: 1 }).img === JPG(5) && A({ action: 'apAdminPaperDoc', sid: '10305' }).error === 'not_found');
ok('종이: 학생 화면(apMine)엔 안 감', !JSON.stringify(POST({ action: 'apMine', sid: '10305', pin: '1234' })).includes('흐림'));
/* ── 심사위원 맡은 일·종이 점수 대신 넣기(2026-12-22) ── */
{
  const D = { motive: 4, plan: 3, solve: 2, drive: 5 }, T = { real: 3, coop: 3, respect: 3, duty: 3, speak: 3 }, P3 = { task: 5, know: 4, team: 3, fit: '홍보기획부' };
  // 부서가 다른 지원자와 종이 지원서를 하나씩 확실히 둔다
  const o1 = POST(base({ sid: '10833', name: '맡은일가', d1: '알림부', d2: '' })), o2 = POST(base({ sid: '10834', name: '맡은일나', d1: '행사진행부', d2: '알림부' }));
  const pu = pput({ sid: '10833', imgs: [JPG(6)] });
  ok('맡은 일: 시험용 신청 준비', o1.ok && o2.ok && pu.ok);
  const add = (name, duty) => A(Object.assign({ action: 'apAdminJudge', op: 'add', name }, duty));
  const kid = add('학생심사', { stages: ['doc', 'talk', 'dept'], dept: '', paper: false });
  const head = add('알림부장', { stages: ['dept'], dept: '알림부', paper: false });
  const see = c => J({ action: 'apJudge', jkey: c.code });
  const all = see(re), k = see(kid), h = see(head);
  ok('맡은 일: 지원서 안 봄이면 1차가 화면에 없고 스캔 단추도 없음', k.ok && k.stages.map(s => s.id).join() === 'talk,dept' && !Object.keys(k.papers).length && k.rows.length === all.rows.length);
  const sid = Object.keys(all.papers)[0];
  ok('맡은 일: 지원서 안 봄이면 글·스캔 경로도 막힘', !!sid && J({ action: 'apJudgePaperDoc', jkey: re.code, sid }).ok && J({ action: 'apJudgePaperDoc', jkey: kid.code, sid }).error === 'not_found' && J({ action: 'apJudgePaperImg', jkey: kid.code, sid, n: 1 }).error === 'not_found');
  ok('맡은 일: 부장은 3차·1지망 자기 부서만', h.ok && h.stages.map(s => s.id).join() === 'dept' && h.rows.some(x => x.sid === '10833') && h.rows.every(x => x.d1 === '알림부') && !h.rows.some(x => x.sid === '10834'));
  const inD = all.rows.find(x => x.sid === '10833').id, outD = all.rows.find(x => x.sid === '10834').id;
  const S = (c, app, stage, scores) => J({ action: 'apJudgeScore', jkey: c.code, app, stage, scores });
  ok('맡은 일: 부장은 다른 부서·다른 단계 못 매김', S(head, outD, 'dept', P3).error === 'not_found' && S(head, inD, 'talk', T).error === 'not_found' && S(head, inD, 'dept', P3).ok);
  ok('맡은 일: 지원서 안 보는 사람은 1차를 직접 못 매김, 2차는 됨', S(kid, inD, 'doc', D).error === 'not_found' && S(kid, inD, 'talk', T).ok);
  const PUT = (j, stage, list, key) => POST({ action: 'apAdminScores', key: key || KEY, judge: j.judge.id, stage, list });
  const cnt = () => sheets['임원_심사점수'].rows.length, n0 = cnt(), sc = (q, j, app, stage) => q.scores.find(x => x.judge === j.judge.id && x.app === app && x.stage === stage);
  ok('종이 점수: 비밀번호 필요', PUT(kid, 'doc', [{ app: inD, scores: D }], 'nope1').error === 'no_auth');
  ok('종이 점수: 하나라도 이상하면 아무것도 안 씀', PUT(kid, 'doc', [{ app: inD, scores: D }, { app: outD, scores: { motive: 6, plan: 1, solve: 1, drive: 1 } }]).error === 'bad_input'
    && PUT(kid, 'doc', [{ app: inD, scores: D }, { app: 'x', scores: D }]).error === 'not_found' && PUT(kid, 'doc', [{ app: inD, scores: D }, { app: inD, scores: D }]).error === 'bad_input' && cnt() === n0);
  let q = PUT(kid, 'doc', [{ app: inD, scores: D, memo: '=메모' }, { app: outD, scores: D }]);
  ok('종이 점수: 여러 명 넣기', q.ok && sc(q, kid, inD, 'doc').total === 14 && sc(q, kid, inD, 'doc').full && sc(q, kid, outD, 'doc').full && cnt() === n0 + 2);
  ok('종이 점수: 항목이 제자리에', JSON.stringify(sc(q, kid, inD, 'doc').scores) === JSON.stringify(D));
  ok('종이 점수: 2차 점수는 그대로', sc(q, kid, inD, 'talk').total === 15);
  q = PUT(kid, 'doc', [{ app: inD, scores: Object.assign({}, D, { motive: 5 }) }, { app: outD, scores: null }]);
  ok('종이 점수: 고치기·비우기(줄은 안 늘어남)', q.ok && sc(q, kid, inD, 'doc').total === 15 && !sc(q, kid, outD, 'doc').full && sc(q, kid, outD, 'doc').total === 0 && cnt() === n0 + 2);
  ok('종이 점수: 심사위원 본인 화면엔 1차 점수가 안 감', see(kid).mine.length === 1 && see(kid).mine[0].stage === 'talk');
  ok('종이 점수: 맡지 않은 단계·부서는 거부', PUT(head, 'doc', [{ app: inD, scores: D }]).error === 'bad_input' && PUT(head, 'dept', [{ app: outD, scores: P3 }]).error === 'not_found');
  // 부서별 적성 면접: 어울리는 부서(fit) — 2026-12-23
  const lead = add('홍보기획부 부장', { stages: ['dept'], dept: '', paper: false }), L = see(lead);
  ok('적성 면접: 부장은 모든 지원자, 적성 단계만', L.ok && L.stages.length === 1 && L.stages[0].place === true && L.rows.length === all.rows.length && !Object.keys(L.papers).length);
  const s1 = S(lead, inD, 'dept', P3);
  ok('적성 면접: 1지망과 다른 부서를 골라도 저장, 합계엔 점수만', s1.ok && s1.score.total === 12 && s1.score.full && s1.score.scores.fit === '홍보기획부' && see(lead).mine[0].scores.fit === '홍보기획부');
  ok('적성 면접: 부서를 안 고르거나 없는 부서면 거부', [undefined, '', '없는부', 0, ['알림부']].every(f => S(lead, inD, 'dept', Object.assign({}, P3, { fit: f })).error === 'bad_input'));
  ok('적성 면접: 거부된 뒤에도 먼저 저장한 값 그대로', see(lead).mine.length === 1 && see(lead).mine[0].scores.fit === '홍보기획부');
  ok('인성 면접·서류엔 어울리는 부서를 안 남김', S(kid, inD, 'talk', Object.assign({ fit: '알림부' }, T)).ok && !('fit' in see(kid).mine.find(x => x.stage === 'talk').scores));
  ok('종이로 넣을 때도 어울리는 부서 필요', PUT(lead, 'dept', [{ app: outD, scores: { task: 1, know: 1, team: 1 } }]).error === 'bad_input' && PUT(lead, 'dept', [{ app: outD, scores: P3 }]).ok);
  const sh = sheets['임원_심사점수'].rows, oi = sh.findIndex(r => r[0] === outD && r[1] === lead.judge.id);
  sh[oi][4] = JSON.stringify({ task: 5, know: 4, team: 3 });
  ok('적성 면접: 부서 없이 남은 옛 줄은 «덜 매김»', see(lead).mine.find(x => x.app === outD).full === false);
  const duty = (id, d) => A(Object.assign({ action: 'apAdminJudge', op: 'duty', id }, d));
  ok('맡은 일 고치기: 이상한 값 거부', [{ stages: [], dept: '', paper: false }, { stages: ['x'], dept: '', paper: false }, { stages: ['talk'], dept: '없는부', paper: false }, { stages: ['talk'], dept: '' }].every(d => duty(kid.judge.id, d).error === 'bad_input'));
  ok('맡은 일 고치기: 번호 그대로, 바로 반영', duty(kid.judge.id, { stages: ['talk'], dept: '', paper: false }).ok && see(kid).stages.map(s => s.id).join() === 'talk');
  duty(kid.judge.id, { stages: ['doc'], dept: '', paper: false });
  ok('맡은 일: 1차만 + 지원서 안 봄이면 화면 단계 없음', see(kid).ok && see(kid).stages.length === 0 && see(kid).rows.length === 0);
  const old = add('옛화면', {});
  ok('옛 화면으로 더하면 모든 단계·지원서 안 보임', old.ok && old.judge.stages.length === 3 && old.judge.paper === false);
  const jp = JSON.parse(props.APPLY_2027_JUDGES);
  jp.forEach(x => { if (x.id === old.judge.id) { delete x.stages; delete x.dept; delete x.paper; } });
  props.APPLY_2027_JUDGES = JSON.stringify(jp);
  ok('전에 만든 심사위원(맡은 일 기록 없음)은 예전처럼 모두 보임', see(old).stages.length === 3 && Object.keys(see(old).papers).length === Object.keys(all.papers).length);
}
const fail = results.filter(x => x.startsWith('FAIL'));
console.log(results.join('\n'));
console.log(fail.length ? fail.length + ' FAIL' : 'ALL PASS ' + results.length);
process.exit(fail.length ? 1 : 0);
