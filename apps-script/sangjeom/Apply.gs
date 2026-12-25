/* ════════════════════════════════════════════════════════
 * 2027 학생회 집행부 임원 온라인 신청 (2026-11-14 효니 요청)
 * 상점 기록과 같은 앱스크립트 프로젝트(대영중_학생회_DB_2026 시트)에 «Apply» 파일로 넣는다. Code.gs의 json_·saHmac_·sjText_·
 * sjCount_·sjSheet_·sjConfig_·sjAdminGate_를 같이 쓴다. 공개 레포라 비밀번호를 넣지 않는다.
 *  - 학생 apply.html: 로그인 없이 학번·이름과 확인 번호(숫자 4자리)로 낸다. 마감 전에는 같은 학번+확인 번호로 다시 내면 고쳐진다.
 *    확인 번호는 HMAC으로만 저장하고, 같은 학번에서 틀리면 30분에 5번까지만 받는다(4자리라 마구 넣어 보기를 막는다).
 *  - 심사판 apply.html?teacher=1: 심사판 전용 비밀번호(apAdminGate_)로 연다. 2026-11-14엔 상점 관리 비밀번호를 같이 썼으나 2026-12-04 나눔
 *    (출처: 효니 말 «나눠줘 상점 교환소 아마 대영제때 쓸 거 같아서 애들 따로 비번 알려주는 게 나을 거 같아»). 시트 메뉴 «상점 기록 > 심사판 비밀번호 정하기». 신청 열기·닫기,
 *    심사 상태·메모를 고친다(«2학년 신규 추가 모집»은 2026-11-24 새 지원서로 없어짐 — 2학년도 늘 신규로 낼 수 있다). 벌점은 시트에 넣지 않는다(심사 때 e알리미에서 성실성 참고로만 본다, 2026-11-11 결정).
 *  - 문항은 apply.html의 FORM이 정한다(효니 «나중에 다시 고칠 수 있게»). 서버는 공통 칸만 검사하고 답은 JSON으로 그대로 둔다.
 *  - 심사위원별 점수(2026-11-24): 심사위원마다 다른 입장 번호로 apply.html?judge=1에서 자기 점수만 매긴다(아래 «심사위원별 점수»).
 *  - 지원 구분(2026-11-24 종이 지원서 수정본에 맞춤): 신규 임원(지금 임원이 아닌 1·2학년, 자리는 부원 — 지금 2학년만 부장·차장도) /
 *    기존 임원(지금 임원, 부장·차장·부원). 자리는 여러 개 골라 roles 배열로 보내고 시트엔 «부장·차장·부원»처럼 적는다.
 *    옛 구분 «부장·차장»(lead)과 옛 자리 키(head·vice·any)는 이미 받은 신청·열어 둔 옛 화면 때문에 그대로 받는다.
 *  - «보관»(2026-11-25 효니 «잘못 신청한 애 … 보관이 나을 거 같아»): 잘못 낸 신청을 시트에 남긴 채 빼 둔다. «취소»처럼 숫자·심사위원판에서 빠지고,
 *    «취소»와 달리 그 학번을 비워 학생이 같은 학번으로 새로 낼 수 있다(apFind_가 보관 줄을 건너뜀). 같은 학번에 보관 아닌 줄이 있으면 보관을 되돌리지 못한다.
 *  - 기본은 닫힘. 효니가 심사판에서 열 때만 받는다. AP_DEADLINE이 지나면 열어 둬도 받지 않는다(고치기도 막힘).
 * 응답: {ok:true, ...} 또는 {ok:false, error}
 *   error = closed / bad_input / grade(학년이 지원 구분과 안 맞음) / pin(확인 번호 틀림) / busy(틀린 횟수 상한) / exists(이미 낸 학번, 고치기로)
 *           / not_found / no_auth / no_admin / server
 * ════════════════════════════════════════════════════════ */
const AP_SHEET = '임원_신청';
const AP_HEADERS = ['신청ID', '처음 낸 시각', '고친 시각', '학번', '이름', '성별', '지원 구분', '회장 후보', '1지망', '2지망', '부장·차장 희망', '답(읽기용)', '답(JSON)', '확인번호(암호)', '심사 상태', '심사 메모', '고친 횟수'];
const APC = { ID: 0, AT: 1, EDIT: 2, SID: 3, NAME: 4, GENDER: 5, TRACK: 6, CAND: 7, D1: 8, D2: 9, ROLE: 10, TEXT: 11, JSON: 12, PIN: 13, STATUS: 14, MEMO: 15, EDITS: 16 };
const AP_ADMIN_PROP = 'APPLY_2027_ADMIN';      // 심사판 전용 비밀번호 HMAC(2026-12-04). 상점 관리 비밀번호로는 못 연다
const AP_PROP = 'APPLY_2027_JSON';            // {open, g2New(2026-11-24부터 안 씀)}
const AP_DEADLINE = '2026-12-04T23:59:59+09:00'; // 접수 마감(공고와 같게). 바뀌면 여기와 apply.html DEADLINE을 같이 고친다
// 시트에 적히는 이름은 이미 받은 신청과 묶어 보려고 그대로 둔다(화면에서는 «기존 임원»으로 보임). lead는 옛 화면용
const AP_TRACKS = { new: '신규 임원', member: '기존 임원 계속', lead: '부장·차장' };
const AP_DEPTS = ['자율질서부', '알림부', '행사진행부', '홍보기획부'];
const AP_ROLES = { '': '', head: '부장', vice: '차장', any: '부장·차장 모두' }; // 옛 화면(lead)용 한 개 고르기
const AP_SEATS = ['부장', '차장', '부원']; // 2026-11-24 새 지원서: 여러 개 고르기(이 순서로 이어 적음)
const AP_GENDERS = ['남', '여'];
const AP_STATUSES = ['접수', '서류 통과', '최종 선발', '보류', '불합격', '취소', '보관']; // «최종 선발» 2026-11-30(학년별 남은 자리)
const AP_ARCHIVED = '보관';
const AP_WRONG_SEC = 30 * 60;
const AP_WRONG_MAX = 5;
const AP_TEXT_MAX = 1500;
const AP_KEYS_MAX = 30;
const AP_CELL_MAX = 20000;

function apConfig_() {
  const raw = PropertiesService.getScriptProperties().getProperty(AP_PROP);
  if (raw) { try { const o = JSON.parse(raw); if (o && typeof o === 'object') return o; } catch (e) { /* 깨졌으면 닫힘 */ } }
  return { open: false, g2New: false };
}
function apSaveConfig_(c) { PropertiesService.getScriptProperties().setProperty(AP_PROP, JSON.stringify(c)); }
function apPastDeadline_() { return Date.now() > new Date(AP_DEADLINE).getTime(); }
function apAccepting_(cfg) { return !!cfg.open && !apPastDeadline_(); }
function apSid_(v) { const s = String(v == null ? '' : v).trim(); return /^[1-3](0[1-9]|1[0-5])(0[1-9]|[1-3]\d|40)$/.test(s) ? s : ''; }
function apPin_(v) { const s = String(v == null ? '' : v).trim(); return /^\d{4}$/.test(s) ? s : ''; }
function apPinHash_(sid, pin) { return saHmac_('ap:' + sid + ':' + pin); }
function apRows_() {
  const sh = sjSheet_(AP_SHEET, AP_HEADERS);
  const last = sh.getLastRow();
  return { sh: sh, rows: last < 2 ? [] : sh.getRange(2, 1, last - 1, AP_HEADERS.length).getValues() };
}
// 보관한 줄은 없는 것처럼 건너뛴다(학생이 같은 학번으로 새로 낼 수 있게). skip은 이 줄 번호를 빼고 찾을 때
function apFind_(rows, sid, skip) {
  for (let i = 0; i < rows.length; i++) if (i !== skip && String(rows[i][APC.SID]) === sid && String(rows[i][APC.STATUS]) !== AP_ARCHIVED) return i;
  return -1;
}
// 심사에서 빠지는 신청(취소·보관)
function apHidden_(r) { const s = String(r[APC.STATUS]); return s === '취소' || s === AP_ARCHIVED; }
function apParseAnswers_(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const keys = Object.keys(raw);
  if (keys.length > AP_KEYS_MAX) return null;
  const out = {};
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i], v = raw[k];
    if (!/^[a-z][a-z0-9_]{0,23}$/.test(k)) return null;
    if (typeof v === 'boolean') out[k] = v;
    else if (typeof v === 'string') out[k] = v.replace(/\r\n?/g, '\n').trim().slice(0, AP_TEXT_MAX);
    else return null;
  }
  return out;
}
// 시트에서 읽기 쉬운 한 칸. labels {키: 문항 이름}은 화면이 보낸 것이라 길이만 줄인다
function apReadable_(answers, labels) {
  const lb = labels && typeof labels === 'object' ? labels : {};
  return Object.keys(answers).map(function (k) {
    const v = answers[k];
    const name = String(lb[k] == null ? k : lb[k]).slice(0, 40);
    return '[' + name + '] ' + (v === true ? '예' : v === false ? '아니오' : v);
  }).join('\n');
}
function apView_(r, withPrivate) {
  let answers = {};
  try { answers = JSON.parse(r[APC.JSON] || '{}'); } catch (e) { answers = {}; }
  const o = {
    id: String(r[APC.ID]), at: sjTime_(r[APC.AT]), edit: sjTime_(r[APC.EDIT]), sid: String(r[APC.SID]), name: String(r[APC.NAME]),
    gender: String(r[APC.GENDER]), track: String(r[APC.TRACK]), cand: r[APC.CAND] === true || r[APC.CAND] === 'TRUE' || r[APC.CAND] === '예',
    d1: String(r[APC.D1]), d2: String(r[APC.D2]), role: String(r[APC.ROLE]), answers: answers, edits: Number(r[APC.EDITS]) || 0
  };
  if (withPrivate) { o.status = String(r[APC.STATUS] || '접수'); o.memo = String(r[APC.MEMO] || ''); o.pinless = !String(r[APC.PIN]); }
  return o;
}
// 학년과 지원 구분: 신규·기존 임원=현재 1·2학년, 옛 부장·차장=현재 2학년(2026-11-24부터 2학년 추가 모집 없이 2학년도 신규로 낸다)
function apGradeOk_(track, sid) {
  const g = sid.charAt(0);
  if (track === 'new' || track === 'member') return g === '1' || g === '2';
  if (track === 'lead') return g === '2';
  return false;
}
// 고른 자리 배열 → 정해진 순서의 배열. 이상하면 null
function apSeats_(v) {
  if (!Array.isArray(v) || !v.length || v.length > AP_SEATS.length) return null;
  for (let i = 0; i < v.length; i++) if (AP_SEATS.indexOf(v[i]) < 0) return null;
  return AP_SEATS.filter(function (x) { return v.indexOf(x) >= 0; });
}
// 시트의 자리 글 → 배열(고치기 화면에 채우려고). 옛 «부장·차장 모두»도 읽는다
function apSeatsOf_(text) {
  const t = String(text == null ? '' : text);
  if (t === AP_ROLES.any) return ['부장', '차장'];
  const parts = t.split('·');
  return AP_SEATS.filter(function (x) { return parts.indexOf(x) >= 0; });
}

/* action=apInfo → 받는 중인지, 마감(g2New는 옛 화면 호환으로만 남김) */
function apInfoPost_() {
  const cfg = apConfig_();
  return json_({ ok: true, open: apAccepting_(cfg), deadline: AP_DEADLINE, past: apPastDeadline_(), g2New: !!cfg.g2New });
}

/* action=apSubmit {sid, name, gender, track, cand, d1, d2, roles(새 화면: ['부장','차장','부원'] 중 여러 개) 또는 role(옛 화면 키), answers, labels, pin, edit} → 새로 내기·고치기
 * edit=false인데 이미 낸 학번이면 exists(남이 같은 학번으로 덮지 못하게). edit=true면 확인 번호가 맞아야 고친다. */
function apSubmitPost_(data) {
  const sid = apSid_(data.sid), pin = apPin_(data.pin);
  const name = sjText_(data.name, 20);
  const gender = AP_GENDERS.indexOf(data.gender) >= 0 ? data.gender : '';
  const track = Object.prototype.hasOwnProperty.call(AP_TRACKS, data.track) ? data.track : '';
  const d1 = AP_DEPTS.indexOf(data.d1) >= 0 ? data.d1 : '';
  const d2 = data.d2 === '' || data.d2 == null ? '' : (AP_DEPTS.indexOf(data.d2) >= 0 ? data.d2 : null);
  const answers = apParseAnswers_(data.answers);
  if (!sid || !pin || !name || name.length < 2 || !gender || !track || !d1 || d2 === null || d2 === d1 || !answers) return sjErr_('bad_input');
  // 자리: 새 화면은 roles 배열(신규·기존 임원은 꼭 하나 이상), 옛 화면은 role 키(부장·차장 구분만 꼭)
  let roleText;
  if (track === 'lead' || data.roles == null) {
    const role = Object.prototype.hasOwnProperty.call(AP_ROLES, data.role || '') ? (data.role || '') : null;
    if (role === null || (track === 'lead' && !role)) return sjErr_('bad_input');
    roleText = AP_ROLES[role];
  } else {
    const seats = apSeats_(data.roles);
    if (!seats) return sjErr_('bad_input');
    // 신규 임원 중 부장·차장은 지금 2학년만(종이 지원서 «지금 2학년만»). 고치기에서도 늘 본다
    if (track === 'new' && sid.charAt(0) !== '2' && seats.some(function (x) { return x !== '부원'; })) return sjErr_('grade');
    roleText = seats.join('·');
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const cfg = apConfig_();
    if (!apAccepting_(cfg)) return sjErr_('closed');
    const wrongKey = 'ap_wrong_' + sid;
    if ((Number(CacheService.getScriptCache().get(wrongKey)) || 0) >= AP_WRONG_MAX) return sjErr_('busy');
    const t = apRows_();
    const i = apFind_(t.rows, sid);
    // 학년 검사는 새로 낼 때와 구분을 바꿀 때만(이미 받은 옛 구분 신청은 그대로 고칠 수 있게)
    if (!(i >= 0 && data.edit === true && String(t.rows[i][APC.TRACK]) === AP_TRACKS[track]) && !apGradeOk_(track, sid)) return sjErr_('grade');
    const now = new Date();
    const text = apReadable_(answers, data.labels);
    const json = JSON.stringify(answers);
    if (json.length > AP_CELL_MAX || text.length > AP_CELL_MAX) return sjErr_('bad_input'); // 시트 한 칸 5만 자 한도보다 넉넉히 작게
    if (i < 0) {
      if (data.edit === true) return sjErr_('not_found');
      const id = Utilities.getUuid();
      t.sh.appendRow([id, now, '', sid, name, gender, AP_TRACKS[track], data.cand === true ? '예' : '아니오', d1, d2, roleText, text, json, apPinHash_(sid, pin), '접수', '', 0]);
      return json_({ ok: true, id: id, created: true });
    }
    if (data.edit !== true) return sjErr_('exists');
    const row = t.rows[i];
    // 확인 번호를 잊은 학생은 선생님이 심사판에서 «확인 번호 풀기»를 하면 새 번호로 고칠 수 있다(칸이 비어 있음)
    if (String(row[APC.PIN]) && String(row[APC.PIN]) !== apPinHash_(sid, pin)) { sjCount_(wrongKey, AP_WRONG_SEC); return sjErr_('pin'); }
    if (String(row[APC.STATUS]) === '취소') return sjErr_('closed');
    // 심사 상태·메모·처음 낸 시각은 그대로 두고 학생이 쓴 칸만 바꾼다
    t.sh.getRange(i + 2, APC.EDIT + 1, 1, APC.PIN - APC.EDIT + 1).setValues([[now, sid, name, gender, AP_TRACKS[track], data.cand === true ? '예' : '아니오', d1, d2, roleText, text, json, apPinHash_(sid, pin)]]);
    t.sh.getRange(i + 2, APC.EDITS + 1).setValue((Number(row[APC.EDITS]) || 0) + 1);
    return json_({ ok: true, id: String(row[APC.ID]), created: false });
  } finally { lock.releaseLock(); }
}

/* action=apMine {sid, pin} → 내가 낸 신청서(고치기 화면에 채우려고). 심사 상태·메모는 주지 않는다 */
function apMinePost_(data) {
  const sid = apSid_(data.sid), pin = apPin_(data.pin);
  if (!sid || !pin) return sjErr_('bad_input');
  const wrongKey = 'ap_wrong_' + sid;
  if ((Number(CacheService.getScriptCache().get(wrongKey)) || 0) >= AP_WRONG_MAX) return sjErr_('busy');
  const t = apRows_();
  const i = apFind_(t.rows, sid);
  if (i < 0) return sjErr_('not_found');
  if (String(t.rows[i][APC.PIN]) && String(t.rows[i][APC.PIN]) !== apPinHash_(sid, pin)) { sjCount_(wrongKey, AP_WRONG_SEC); return sjErr_('pin'); }
  const v = apView_(t.rows[i], false);
  v.track = Object.keys(AP_TRACKS).filter(function (k) { return AP_TRACKS[k] === v.track; })[0] || '';
  v.roles = apSeatsOf_(v.role); // 새 화면은 이것으로 자리를 채운다
  v.role = Object.keys(AP_ROLES).filter(function (k) { return k && AP_ROLES[k] === v.role; })[0] || '';
  const cfg = apConfig_();
  return json_({ ok: true, app: v, open: apAccepting_(cfg) });
}

/* action=apAdmin {key} → 심사판 전체 */
function apAdminPost_(data) {
  const blocked = apAdminGate_(data);
  if (blocked) return blocked;
  const cfg = apConfig_();
  const raw = apRows_().rows;
  const rows = raw.map(function (r) { return apView_(r, true); });
  // 선생님 기록(추천 확인·종이 지원서·선생님 의견)과 작년 이력은 학번으로 따로 준다(2026-11-26). past는 이미 «마감 지남»이라 history로
  const notes = apNotesMap_(), history = apPastMap_(raw);
  // 심사위원별 점수 모아 보기(2026-11-24): 심사위원 목록(번호 HMAC는 빼고)과 모든 점수
  const judges = apJudges_().map(apJudgePublic_);
  const scores = apScoreRows_().rows.map(apScoreView_);
  // 선생님 의견 입장 번호(2026-11-30)·학년별 목표 인원(2026-11-30)
  const teachers = apTeachers_().map(apTeacherPublic_);
  // 종이 지원서 요약(2026-12-04): 학번 → 양식·초안 합계·쪽 수·학번 확인. 글·그림은 학생을 열 때 따로(apAdminPaperDoc·Img)
  const papers = apPdocMap_();
  // 이알리미 벌점(2026-12-22, 참고용): 이 응답에만 싣는다. 심사위원판·의견판·학생 화면엔 안 준다
  const demerits = apDemeritMap_();
  return json_({ ok: true, now: Date.now(), demerits: demerits, papers: papers, open: !!cfg.open, accepting: apAccepting_(cfg), past: apPastDeadline_(), deadline: AP_DEADLINE, g2New: !!cfg.g2New, rows: rows, statuses: AP_STATUSES, judges: judges, scores: scores, stages: AP_STAGES, notes: notes, history: history, tones: AP_TONES, teachers: teachers, targets: apTargets_(cfg.targets) || {} });
}

/* 학년별 목표 인원(2026-11-30 효니 «1학년 신입생들이 더 많이 필요… 3학년은 남학생들 보충 + 정말 괜찮은 여자애들만… 인원 조정 부분에서 고민»)
 * {묶음: {m: 남, f: 여}} — 묶음은 지금 학년 + 구분(g1new·g2new·g1member·g2member). 빈칸은 «안 정함». 잘못된 값이면 null */
const AP_TARGET_GROUPS = ['g1new', 'g2new', 'g1member', 'g2member'];
function apTargets_(v) {
  if (v == null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) return null;
  const out = {};
  const keys = Object.keys(v);
  for (let i = 0; i < keys.length; i++) {
    const g = keys[i], x = v[g];
    if (AP_TARGET_GROUPS.indexOf(g) < 0 || !x || typeof x !== 'object') return null;
    const o = {};
    for (const s of ['m', 'f']) {
      if (x[s] === '' || x[s] == null) continue;
      const n = Number(x[s]);
      if (!Number.isInteger(n) || n < 0 || n > 30) return null;
      o[s] = n;
    }
    out[g] = o;
  }
  return out;
}

/* action=apAdminSet {key, open?, g2New?} → 신청 열기·닫기(g2New는 2026-11-24부터 효과 없음, 옛 화면이 보내도 오류 안 나게 둠) */
function apAdminSetPost_(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    const cfg = apConfig_();
    if (typeof data.open === 'boolean') cfg.open = data.open;
    if (typeof data.g2New === 'boolean') cfg.g2New = data.g2New;
    if (data.targets != null) {
      const t = apTargets_(data.targets);
      if (!t) return sjErr_('bad_input');
      cfg.targets = t;
    }
    apSaveConfig_(cfg);
    return json_({ ok: true, open: !!cfg.open, accepting: apAccepting_(cfg), g2New: !!cfg.g2New, targets: apTargets_(cfg.targets) || {} });
  } finally { lock.releaseLock(); }
}

/* action=apAdminMark {key, id, status?, memo?, resetPin?, name?, gender?} → 심사 상태·메모, 확인 번호 풀기(학생이 잊었을 때. 다음에 고칠 때 넣는 번호가 새 번호),
 * 이름·성별 고치기(2026-11-30 효니 «20724 … 신청서 수정할 수 없어?» — 이름 칸에 학번을 쓴 학생. 학번은 선생님 기록·작년 이력이 학번으로 묶여 있어 여기서 안 바꾼다 → 보관 후 다시 내기) */
function apAdminMarkPost_(data) {
  const status = data.status == null ? null : (AP_STATUSES.indexOf(data.status) >= 0 ? data.status : '');
  const name = data.name == null ? null : sjText_(data.name, 20);
  const gender = data.gender == null ? null : (AP_GENDERS.indexOf(data.gender) >= 0 ? data.gender : '');
  if (status === '' || (name !== null && name.length < 2) || gender === '') return sjErr_('bad_input');
  if (status === null && data.memo == null && data.resetPin !== true && name === null && gender === null) return sjErr_('bad_input');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    const t = apRows_();
    let i = -1;
    for (let j = 0; j < t.rows.length; j++) if (String(t.rows[j][APC.ID]) === String(data.id)) { i = j; break; }
    if (i < 0) return sjErr_('not_found');
    // 보관을 되돌리면 그 학번이 다시 차므로, 같은 학번으로 새로 낸 신청(보관 아닌 줄)이 있으면 막는다
    if (status !== null && status !== AP_ARCHIVED && String(t.rows[i][APC.STATUS]) === AP_ARCHIVED && apFind_(t.rows, String(t.rows[i][APC.SID]), i) >= 0) return sjErr_('exists');
    if (status !== null) t.sh.getRange(i + 2, APC.STATUS + 1).setValue(status);
    if (data.resetPin === true) { t.sh.getRange(i + 2, APC.PIN + 1).setValue(''); t.rows[i][APC.PIN] = ''; CacheService.getScriptCache().remove('ap_wrong_' + String(t.rows[i][APC.SID])); }
    if (data.memo != null) t.sh.getRange(i + 2, APC.MEMO + 1).setValue(sjText_(String(data.memo), 300));
    if (name !== null) { t.sh.getRange(i + 2, APC.NAME + 1).setValue(name); t.rows[i][APC.NAME] = name; }
    if (gender !== null) { t.sh.getRange(i + 2, APC.GENDER + 1).setValue(gender); t.rows[i][APC.GENDER] = gender; }
    t.rows[i][APC.STATUS] = status !== null ? status : t.rows[i][APC.STATUS];
    if (data.memo != null) t.rows[i][APC.MEMO] = sjText_(String(data.memo), 300);
    return json_({ ok: true, row: apView_(t.rows[i], true) });
  } finally { lock.releaseLock(); }
}

/* ═════════════ 심사위원별 점수(2026-11-24 효니 «심사위원판 인원별로 나눠서, 비번은 다르게») ═════════════
 *  - 심사위원은 효니가 심사판에서 이름으로 더한다. 서버가 사람마다 다른 입장 번호를 만들어 한 번만 보여 주고 HMAC만 남긴다.
 *    잊으면 «번호 새로 만들기»(옛 번호는 바로 막힘). 빼려면 «끄기»(매긴 점수는 남는다).
 *  - 심사위원은 apply.html?judge=1에서 입장 번호로 들어와 자기 점수만 보고 매긴다. 다른 사람 점수·심사 상태·메모·교사 추천·확인 번호는 안 보인다.
 *  - 점수는 «임원_심사점수» 시트에 (신청ID, 심사위원ID, 단계)마다 한 줄. 효니 심사판이 사람별 합계·평균으로 모아 보여 준다.
 *  - 단계·항목·만점은 AP_STAGES가 정한다(화면은 서버가 준 대로 그린다). 항목을 바꾸면 이미 매긴 점수의 옛 항목은 합계에서 빠진다.
 *  - 맡은 일(2026-12-22, 출처: 효니 말 «만들어주는데 1차 서류는 종이로만 채점하고 점수는 내가 넣을건데 2차 면접도 같은 주소로 들어가면 지원서가 보이는 구조라는 거야?»):
 *    stages 맡은 단계(없으면 모두), dept 맡은 부서(1지망이 그 부서인 지원자만, 없으면 전체), paper 지원서(스캔·옮긴 글) 보기(옛 기록에 없으면 보임).
 *    지원서를 못 보는 사람의 1차 서류는 종이로 채점하므로 심사위원판에 안 나오고, 효니가 apAdminScores로 대신 넣는다. */
const AP_JUDGE_PROP = 'APPLY_2027_JUDGES';   // [{id, name, hash, on, stages, dept, paper}] (stages·dept·paper = «맡은 일»)
const AP_SCORE_SHEET = '임원_심사점수';
const AP_SCORE_HEADERS = ['신청ID', '심사위원ID', '심사위원', '단계', '점수(JSON)', '합계', '메모', '고친 시각', '학번', '이름'];
const APS = { APP: 0, JID: 1, JNAME: 2, STAGE: 3, JSON: 4, TOTAL: 5, MEMO: 6, AT: 7, SID: 8, NAME: 9 };
/* 2026-12-01 평가표 확정(출처: 효니 말 «응, 만들어» — 기존·신규 같은 표, 선발 계획서 «단계별 평가표»·1차 서류 항목).
 * 점수 기준(모든 항목 같음): 5 구체적 사례·근거 분명 / 3 있으나 일반적 / 1 없음·관련 없음(4·2는 그 사이).
 * hint는 심사위원판·심사판 «채점 기준»에 보인다. 옛 2차 «문제 해결»(solve)은 coop·respect로 나눔.
 * 2026-12-23 면접 방식 바꿈(출처: 효니 말 «교사2인+학생회장단2인 -> 인성 면접(1차): 합불 여부 결정», «부장 4인 -> 부서별 적성 면접(2차): 부서 배정 결정», «실습은 빼고»):
 * 이름만 인성 면접(talk)·부서별 적성 면접(dept)으로, 실습 항목은 준비·솜씨로. place 단계는 심사위원이 «어울리는 부서»(점수 JSON의 fit, 합계엔 안 들어감)도 꼭 고른다. */
const AP_STAGES = [
  { id: 'doc', label: '1차 서류', items: [
    { id: 'motive', label: '지원 동기·역할 이해', max: 5,
      hint: '지원한 부서·자리에서 할 일을 알고, 하고 싶은 까닭이 자기 말로 적혀 있는가' },
    { id: 'plan', label: '행사 평가·기획(우리 학교에 맞게)', max: 5,
      hint: '우리 학교 장소·시간·학생 수에 맞게 실제로 할 수 있는 기획인가, 지난 행사의 좋은 점·고칠 점을 짚었는가' },
    { id: 'solve', label: '갈등 해결 경험', max: 5,
      hint: '언제·무슨 일·내가 한 행동·결과가 다 있는가, 남 탓 없이 내 행동을 돌아봤는가' },
    { id: 'drive', label: '주도성·성실성 사례', max: 5,
      hint: '시키지 않아도 먼저 한 일, 맡은 일을 끝까지 해낸 사례가 구체적인가' }] },
  { id: 'talk', label: '인성 면접', items: [
    { id: 'real', label: '서류 내용 확인(진정성)', max: 5,
      hint: '서류에 쓴 사례를 물었을 때 자기 경험으로 자세히 말하는가' },
    { id: 'coop', label: '협업 상황 판단(공통 질문)', max: 5,
      hint: '모두에게 같은 상황 질문: 부원 사이 다툼·뒷말·일 미루기가 생기면 학생회 전체를 위해 어떻게 할지 구체적으로 답하는가' },
    { id: 'respect', label: '존중·말투', max: 5,
      hint: '다른 학생·다른 의견을 말할 때 깎아내리지 않고 존중하는 말로 하는가' },
    { id: 'duty', label: '책임감·약속', max: 5,
      hint: '회의·행사 참여, 맡은 일 마감을 어떻게 지킬지 분명한가' },
    { id: 'speak', label: '말하기·소통', max: 5,
      hint: '질문을 알아듣고 요점 있게 답하는가' }] },
  { id: 'dept', label: '부서별 적성 면접', place: true, items: [
    { id: 'task', label: '부서에 맞는 준비·솜씨', max: 5,
      hint: '홍보기획부 1지망은 직접 만든 작업물(USB)과 만든 과정 설명이, 그 밖의 지원자는 부서 상황 질문에 대한 답이 구체적인가' },
    { id: 'know', label: '부서 일 이해', max: 5,
      hint: '1지망 부서가 1년 동안 하는 일을 알고 있는가' },
    { id: 'team', label: '함께 일하기', max: 5,
      hint: '부서 사람들과 일을 나누고 돕겠다는 답이 자기 경험(학급·모둠·동아리도 됨)으로 구체적인가' }] }
];
const AP_JUDGE_MAX = 12;
const AP_JUDGE_WRONG_KEY = 'ap_judge_wrong';
const AP_JUDGE_WRONG_MAX = 30;                // 모든 심사위원 합쳐 30분에 30번 틀리면 잠시 막는다
const AP_CODE_CHARS = 'abcdefghjkmnpqrstuvwxyz23456789'; // 헷갈리는 0·o·1·l·i 뺌

function apJudges_() {
  const raw = PropertiesService.getScriptProperties().getProperty(AP_JUDGE_PROP);
  if (raw) { try { const a = JSON.parse(raw); if (Array.isArray(a)) return a; } catch (e) { /* 깨졌으면 빈 목록 */ } }
  return [];
}
function apSaveJudges_(a) { PropertiesService.getScriptProperties().setProperty(AP_JUDGE_PROP, JSON.stringify(a)); }
function apJudgeHash_(code) { return saHmac_('apjudge:' + String(code == null ? '' : code).trim().toLowerCase().replace(/[\s-]/g, '')); }
function apNewCode_() {
  const b = Utilities.getUuid().replace(/-/g, '') + Utilities.getUuid().replace(/-/g, '');
  let s = '';
  for (let i = 0; i < 8; i++) s += AP_CODE_CHARS.charAt(parseInt(b.substr(i * 4, 4), 16) % AP_CODE_CHARS.length);
  return s.slice(0, 4) + '-' + s.slice(4);
}
function apJudgePublic_(j) { return { id: j.id, name: j.name, on: j.on !== false, stages: apJudgeStages_(j), dept: j.dept || '', paper: j.paper !== false }; }
function apJudgeStages_(j) { return AP_STAGES.map(function (s) { return s.id; }).filter(function (id) { return !Array.isArray(j.stages) || j.stages.indexOf(id) >= 0; }); }
// 심사위원판에서 직접 매기는 단계: 지원서를 못 보면 1차 서류는 뺀다(종이 채점)
function apJudgeScreenStages_(j) { return apJudgeStages_(j).filter(function (id) { return id !== 'doc' || j.paper !== false; }); }
function apJudgeInDept_(j, r) { return !j.dept || String(r[APC.D1]) === j.dept; }
// 심사위원판에 보이는 신청: 취소·보관·불합격이 아니고 맡은 부서
function apJudgeSees_(j, r) { return !apOpinionHidden_(r) && apJudgeInDept_(j, r); }
/* 화면이 보낸 맡은 일 검사. 하나라도 이상하면 null */
function apDuty_(data) {
  if (!Array.isArray(data.stages) || typeof data.paper !== 'boolean') return null;
  const stages = AP_STAGES.map(function (s) { return s.id; }).filter(function (id) { return data.stages.indexOf(id) >= 0; });
  const dept = String(data.dept == null ? '' : data.dept);
  if (!stages.length || stages.length !== data.stages.length || (dept && AP_DEPTS.indexOf(dept) < 0)) return null;
  return { stages: stages, dept: dept, paper: data.paper };
}
/* 심사위원 관문: 켜진 심사위원 중 번호가 맞는 사람. 틀리면 공통 횟수를 센다 */
function apJudgeGate_(data) {
  if ((Number(CacheService.getScriptCache().get(AP_JUDGE_WRONG_KEY)) || 0) >= AP_JUDGE_WRONG_MAX) return { err: sjErr_('busy') };
  const code = String(data.jkey == null ? '' : data.jkey).trim();
  if (!code) return { err: sjErr_('no_auth') };
  const h = apJudgeHash_(code);
  const j = apJudges_().filter(function (x) { return x.on !== false && x.hash === h; })[0];
  if (!j) { sjCount_(AP_JUDGE_WRONG_KEY, AP_WRONG_SEC); return { err: sjErr_('no_auth') }; }
  return { judge: j };
}
function apStage_(id) { return AP_STAGES.filter(function (s) { return s.id === id; })[0] || null; }
function apScoreRows_() {
  const sh = sjSheet_(AP_SCORE_SHEET, AP_SCORE_HEADERS);
  const last = sh.getLastRow();
  return { sh: sh, rows: last < 2 ? [] : sh.getRange(2, 1, last - 1, AP_SCORE_HEADERS.length).getValues() };
}
function apScoreView_(r) {
  let sc = {};
  try { sc = JSON.parse(r[APS.JSON] || '{}'); } catch (e) { sc = {}; }
  const st = apStage_(String(r[APS.STAGE]));
  // 합계는 지금 항목 기준으로 다시 센다(항목을 바꾼 뒤에도 화면과 맞게)
  const total = st ? st.items.reduce(function (a, it) { const n = Number(sc[it.id]); return a + (Number.isInteger(n) ? n : 0); }, 0) : 0;
  const full = !!st && st.items.every(function (it) { return Number.isInteger(Number(sc[it.id])) && sc[it.id] !== '' && sc[it.id] != null; }) && (!st.place || AP_DEPTS.indexOf(sc.fit) >= 0);
  return { app: String(r[APS.APP]), judge: String(r[APS.JID]), stage: String(r[APS.STAGE]), scores: sc, total: total, full: full, memo: String(r[APS.MEMO] || ''), at: sjTime_(r[APS.AT]) };
}
// 심사위원에게 보여 줄 신청서: 심사에 필요한 칸만(교사 추천·심사 상태·메모·확인 번호·답은 빼고), 취소·보관은 빼고
function apJudgeApp_(r) {
  return { id: String(r[APC.ID]), sid: String(r[APC.SID]), name: String(r[APC.NAME]), gender: String(r[APC.GENDER]), track: String(r[APC.TRACK]),
    cand: r[APC.CAND] === true || r[APC.CAND] === 'TRUE' || r[APC.CAND] === '예', d1: String(r[APC.D1]), d2: String(r[APC.D2]), role: String(r[APC.ROLE]) };
}

/* action=apJudge {jkey} → 내 이름, 단계·항목, 신청서(심사용 칸만), 내가 매긴 점수 */
function apJudgePost_(data) {
  const g = apJudgeGate_(data);
  if (g.err) return g.err;
  const j = g.judge, on = apJudgeScreenStages_(j);
  // 화면에서 매길 단계가 없으면(1차만 종이로) 지원자 이름도 안 준다
  const apps = on.length ? apRows_().rows.filter(function (r) { return apJudgeSees_(j, r); }).map(apJudgeApp_) : [];
  const mine = apScoreRows_().rows.filter(function (r) { return String(r[APS.JID]) === j.id && on.indexOf(String(r[APS.STAGE])) >= 0; }).map(apScoreView_);
  return json_({ ok: true, now: Date.now(), judge: apJudgePublic_(j), stages: AP_STAGES.filter(function (s) { return on.indexOf(s.id) >= 0; }), rows: apps, mine: mine,
    papers: j.paper !== false ? apJudgePapers_(apps) : {} });
}

/* 점수 검사: 항목을 모두 1~만점 정수로 채웠을 때만 {항목:점수}, 아니면 null. place 단계는 어울리는 부서(fit)도 있어야 한다 */
function apCleanScores_(st, raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const sc = {};
  for (let i = 0; i < st.items.length; i++) {
    const it = st.items[i], n = Number(raw[it.id]);
    if (!Number.isInteger(n) || n < 1 || n > it.max) return null;
    sc[it.id] = n;
  }
  if (st.place) {
    if (AP_DEPTS.indexOf(raw.fit) < 0) return null;
    sc.fit = raw.fit;
  }
  return sc;
}
// 점수 시트 한 줄. sc가 {}면 비운 줄(합계 빈칸)
function apScoreRow_(j, st, a, sc, memo) {
  const total = Object.keys(sc).length ? st.items.reduce(function (s, it) { return s + sc[it.id]; }, 0) : '';
  return [String(a[APC.ID]), j.id, sjText_(j.name, 20), st.id, JSON.stringify(sc), total, memo, new Date(), String(a[APC.SID]), String(a[APC.NAME])];
}

/* action=apAdminScores {key, judge, stage, list:[{app, scores:{항목:점수}|null, memo}]} → 종이로 채점한 점수를 효니가 대신 넣기(2026-12-22).
 * 같은 심사위원·단계 줄이 있으면 덮어쓰고, scores가 null이면 비운다. 하나라도 이상하면 아무것도 안 쓴다. 취소·보관만 막고 불합격은 넣을 수 있다 */
function apAdminScoresPost_(data) {
  const st = apStage_(String(data.stage || '')), list = Array.isArray(data.list) ? data.list : [];
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    if (!st || !list.length || list.length > 100) return sjErr_('bad_input');
    const j = apJudges_().filter(function (x) { return x.id === String(data.judge); })[0];
    if (!j) return sjErr_('not_found');
    if (apJudgeStages_(j).indexOf(st.id) < 0) return sjErr_('bad_input');
    const apps = {}, seen = {}, todo = [];
    apRows_().rows.forEach(function (r) { apps[String(r[APC.ID])] = r; });
    for (let i = 0; i < list.length; i++) {
      const x = list[i] || {}, id = String(x.app), a = Object.prototype.hasOwnProperty.call(apps, id) ? apps[id] : null;
      if (!a || apHidden_(a) || !apJudgeInDept_(j, a)) return sjErr_('not_found');
      const sc = x.scores === null ? {} : apCleanScores_(st, x.scores);
      if (!sc || seen[id]) return sjErr_('bad_input');
      seen[id] = true;
      todo.push(apScoreRow_(j, st, a, sc, sjText_(x.memo == null ? '' : String(x.memo), 300)));
    }
    const t = apScoreRows_(), at = {}, fresh = [];
    t.rows.forEach(function (r, i) { if (String(r[APS.JID]) === j.id && String(r[APS.STAGE]) === st.id && !(String(r[APS.APP]) in at)) at[String(r[APS.APP])] = i + 2; });
    todo.forEach(function (row) { if (row[APS.APP] in at) t.sh.getRange(at[row[APS.APP]], 1, 1, row.length).setValues([row]); else fresh.push(row); });
    if (fresh.length) t.sh.getRange(t.rows.length + 2, 1, fresh.length, AP_SCORE_HEADERS.length).setValues(fresh);
    return json_({ ok: true, scores: apScoreRows_().rows.map(apScoreView_) });
  } finally { lock.releaseLock(); }
}

/* action=apJudgeScore {jkey, app, stage, scores:{항목:점수}, memo} → 내 점수 저장(같은 신청서·단계면 덮어씀). 항목은 모두 채워야 한다 */
function apJudgeScorePost_(data) {
  const st = apStage_(String(data.stage || ''));
  const sc = st ? apCleanScores_(st, data.scores) : null;
  if (!sc) return sjErr_('bad_input');
  const memo = sjText_(data.memo == null ? '' : String(data.memo), 300);
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const g = apJudgeGate_(data);
    if (g.err) return g.err;
    const a = apRows_().rows.filter(function (r) { return String(r[APC.ID]) === String(data.app); })[0];
    // 맡은 단계·부서가 아니면 못 매긴다(화면을 열어 둔 사이 맡은 일이 바뀐 경우도)
    if (!a || !apJudgeSees_(g.judge, a) || apJudgeScreenStages_(g.judge).indexOf(st.id) < 0) return sjErr_('not_found');
    const t = apScoreRows_();
    let i = -1;
    for (let j = 0; j < t.rows.length; j++) {
      const r = t.rows[j];
      if (String(r[APS.APP]) === String(data.app) && String(r[APS.JID]) === g.judge.id && String(r[APS.STAGE]) === st.id) { i = j; break; }
    }
    const row = apScoreRow_(g.judge, st, a, sc, memo);
    if (i < 0) t.sh.appendRow(row);
    else t.sh.getRange(i + 2, 1, 1, row.length).setValues([row]);
    return json_({ ok: true, score: apScoreView_(row) });
  } finally { lock.releaseLock(); }
}

/* action=apAdminJudge {key, op:add|reissue|toggle|duty, name?, id?, on?, stages?, dept?, paper?} → 심사위원 더하기·번호 새로 만들기·끄고 켜기·맡은 일 고치기.
 * 맡은 일 없이 더하면(열어 둔 옛 화면) 모든 단계·지원서 안 보임.
 * add·reissue는 새 입장 번호를 이 응답에서만 돌려준다(시트·속성엔 HMAC만) */
function apAdminJudgePost_(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    const list = apJudges_();
    let code = null, j = null;
    if (data.op === 'add') {
      const name = sjText_(data.name, 20).replace(/^'/, '');
      if (name.length < 1) return sjErr_('bad_input');
      if (list.length >= AP_JUDGE_MAX) return sjErr_('bad_input');
      if (list.some(function (x) { return x.name === name; })) return sjErr_('exists');
      const duty = data.stages == null && data.paper == null ? { stages: AP_STAGES.map(function (s) { return s.id; }), dept: '', paper: false } : apDuty_(data);
      if (!duty) return sjErr_('bad_input');
      code = apNewCode_();
      j = { id: 'j' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), name: name, hash: apJudgeHash_(code), on: true, stages: duty.stages, dept: duty.dept, paper: duty.paper };
      list.push(j);
    } else {
      j = list.filter(function (x) { return x.id === String(data.id); })[0];
      if (!j) return sjErr_('not_found');
      if (data.op === 'reissue') { code = apNewCode_(); j.hash = apJudgeHash_(code); } // 켜고 끄기는 따로(꺼진 사람 번호를 새로 만들어도 꺼진 채, 검토에서 짚음)
      else if (data.op === 'toggle' && typeof data.on === 'boolean') j.on = data.on;
      else if (data.op === 'duty') {
        const duty = apDuty_(data);
        if (!duty) return sjErr_('bad_input');
        j.stages = duty.stages; j.dept = duty.dept; j.paper = duty.paper;
      }
      else return sjErr_('bad_input');
    }
    apSaveJudges_(list);
    return json_({ ok: true, judge: apJudgePublic_(j), code: code, judges: list.map(apJudgePublic_) });
  } finally { lock.releaseLock(); }
}

/* ═════════════ 선생님 기록·작년 이력(2026-11-26 효니 «교사 추천 아닌데 교사 추천으로 넣은 애들», «작년에 신청했다가 탈락한 애들»,
 *   «선생님 평판도 꽤 중요한 요소», «서류 신청한 애들도 체크») ═════════════
 *  - «임원_교사기록»: 학번마다 한 줄. 추천 확인(''=확인 안 함 / 확인 / 아님), 종이 지원서 받은 날, 선생님 의견 목록(JSON).
 *    학번으로 묶어서 «보관» 뒤 같은 학번으로 새로 내도 기록이 이어진다. 학생 화면(apMine)·심사위원판(apJudge)에는 주지 않는다.
 *  - 교사 추천은 학생이 고른 답(answers.rec)이 아니라 이 «추천 확인»만 믿는다(효니 2026-11-26: 올해 추천은 아직 아무도 안 함).
 *  - «임원_작년지원»: 지난 모집 지원자 명단(효니 엑셀에서 옮김, 공개 레포엔 안 넣음). 이름이 같고 학년이 해마다 하나씩 오른 사람을
 *    심사판에 «작년 이력»으로 붙인다. 동명이인일 수 있어 작년 학번을 같이 보여 준다. */
const AP_NOTE_SHEET = '임원_교사기록';
const AP_NOTE_HEADERS = ['학번', '이름', '추천 확인', '종이 지원서', '선생님 의견(JSON)', '고친 시각'];
const APN = { SID: 0, NAME: 1, REC: 2, PAPER: 3, OPS: 4, AT: 5 };
const AP_REC_VALUES = ['', '확인', '아님'];
const AP_TONES = ['좋음', '보통', '걱정'];
const AP_OPS_MAX = 20;
const AP_PAST_SHEET = '임원_작년지원';
const AP_PAST_HEADERS = ['모집 연도', '학번', '이름', '성별', '지원 부서', '결과', '교사 추천', '벌점', '비고'];
const AP_THIS_YEAR = 2026; // 이번 모집 연도(학번은 이 해 기준)

function apNoteRows_() {
  const sh = sjSheet_(AP_NOTE_SHEET, AP_NOTE_HEADERS);
  const last = sh.getLastRow();
  return { sh: sh, rows: last < 2 ? [] : sh.getRange(2, 1, last - 1, AP_NOTE_HEADERS.length).getValues() };
}
function apOps_(raw) {
  let a = [];
  try { a = JSON.parse(raw || '[]'); } catch (e) { a = []; }
  return Array.isArray(a) ? a.filter(function (x) { return x && typeof x === 'object'; }) : [];
}
function apNoteView_(r) {
  const paper = r[APN.PAPER];
  return { rec: AP_REC_VALUES.indexOf(String(r[APN.REC])) >= 0 ? String(r[APN.REC]) : '', paper: paper ? (paper instanceof Date ? Utilities.formatDate(paper, 'Asia/Seoul', 'yyyy-MM-dd') : String(paper)) : '', ops: apOps_(r[APN.OPS]), at: sjTime_(r[APN.AT]) };
}
// 학번 → 기록
function apNotesMap_() {
  const m = {};
  apNoteRows_().rows.forEach(function (r) { const s = String(r[APN.SID]); if (s) m[s] = apNoteView_(r); });
  return m;
}
// 지금 신청한 학번 → 지난 모집 기록 목록. 이름이 같고, 그때 학년 + 지난 햇수 = 지금 학년
function apPastMap_(apps) {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(AP_PAST_SHEET);
  const out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  const past = sh.getRange(2, 1, sh.getLastRow() - 1, AP_PAST_HEADERS.length).getValues();
  apps.forEach(function (a) {
    const name = String(a[APC.NAME]).trim(), sid = String(a[APC.SID]);
    if (!name || !sid || out[sid]) return;
    // 연도 칸에 «2025학년도»처럼 글자가 섞여도 앞 숫자 네 자리를 읽는다(검토 지적)
    const yearOf = function (v) { const m = String(v).match(/\d{4}/); return m ? Number(m[0]) : 0; };
    const hit = past.filter(function (p) {
      const y = yearOf(p[0]), ps = String(p[1]).trim();
      return String(p[2]).trim() === name && y && /^[1-3]\d{4}$/.test(ps) && Number(ps.charAt(0)) + (AP_THIS_YEAR - y) === Number(sid.charAt(0));
    }).map(function (p) {
      return { year: yearOf(p[0]), sid: String(p[1]), gender: String(p[3] || ''), dept: String(p[4] || ''), result: String(p[5] || ''), rec: String(p[6] || ''), demerit: String(p[7] || ''), note: String(p[8] || '') };
    });
    if (hit.length) out[sid] = hit;
  });
  return out;
}

/* ── 이알리미 벌점(2026-12-22 효니 «전체 임원 심사 분류판에도(관리자 화면) 넣어주면 참고만 할게») ──
 *  - «임원_벌점» 탭: 학번마다 한 줄. 내역 JSON = [["MM-DD", 항목, 점수(양수)], …], 빈 목록은 «조회했는데 0점». 탭에 없는 학번은 «조회 안 함».
 *    합계·건수는 내역에서 다시 센다(시트의 벌점·건수 칸은 사람이 보는 용). 웹에서 쓰는 경로는 없다. */
const AP_DEMERIT_SHEET = '임원_벌점';
const AP_DEMERIT_HEADERS = ['학번', '벌점', '건수', '내역(JSON)', '조회일'];
function apDemeritMap_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(AP_DEMERIT_SHEET);
  const out = {};
  if (!sh || sh.getLastRow() < 2) return out;
  sh.getRange(2, 1, sh.getLastRow() - 1, AP_DEMERIT_HEADERS.length).getValues().forEach(function (r) {
    const sid = String(r[0]).trim();
    let list = null;
    try { list = JSON.parse(r[3]); } catch (e) { list = null; }
    // 내역 한 건이라도 못 읽으면 그 학번을 통째로 뺀다(틀린 합계나 0점으로 보이지 않게, 심사판도 안 멈추게)
    if (!sid || !Array.isArray(list) || !list.every(function (x) { return Array.isArray(x) && typeof x[2] === 'number' && isFinite(x[2]); })) return;
    list = list.map(function (x) { return [String(x[0]), String(x[1]), x[2]]; });
    const at = r[4] instanceof Date ? Utilities.formatDate(r[4], 'Asia/Seoul', 'yyyy-MM-dd') : String(r[4] || '');
    out[sid] = { sum: list.reduce(function (a, x) { return a + x[2]; }, 0), list: list, at: at };
  });
  return out;
}

/* action=apAdminNote {key, sid, rec?('', '확인', '아님'), paper?(true=오늘 받음 / false=지움), addOp?{who, tone, text}, delOp?(의견 id)}
 * → 그 학번 기록. 신청한 학번(취소·보관 포함)만 받는다 */
function apAdminNotePost_(data) {
  const sid = apSid_(data.sid);
  const rec = data.rec == null ? null : (AP_REC_VALUES.indexOf(data.rec) >= 0 ? data.rec : undefined);
  const paper = data.paper == null ? null : (typeof data.paper === 'boolean' ? data.paper : undefined);
  let add = null;
  if (data.addOp != null) {
    const o = data.addOp;
    if (typeof o !== 'object') return sjErr_('bad_input');
    add = { who: sjPlain_(o.who, 20), tone: AP_TONES.indexOf(o.tone) >= 0 ? o.tone : '', text: sjPlain_(o.text, 300) }; // JSON 안이라 수식 막기(')가 필요 없다
    if (!add.tone || (!add.text && !add.who)) return sjErr_('bad_input');
  }
  const del = data.delOp == null ? null : String(data.delOp);
  if (!sid || rec === undefined || paper === undefined || (rec === null && paper === null && !add && del === null)) return sjErr_('bad_input');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    const apps = apRows_().rows.filter(function (r) { return String(r[APC.SID]) === sid; });
    if (!apps.length) return sjErr_('not_found');
    const res = apNoteUpdate_(sid, String(apps[apps.length - 1][APC.NAME]), function (row, ops) {
      if (rec !== null) row[APN.REC] = rec;
      if (paper !== null) row[APN.PAPER] = paper ? Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd') : '';
      if (del !== null) {
        const n = ops.length;
        ops = ops.filter(function (x) { return String(x.id) !== del; }); // 효니 심사판은 선생님이 직접 넣은 의견도 지울 수 있다
        if (ops.length === n) return { err: 'not_found' };
      }
      if (add) {
        if (ops.length >= AP_OPS_MAX) return { err: 'bad_input' };
        ops.push(apNewOp_(add));
      }
      return { ops: ops };
    });
    if (res.err) return sjErr_(res.err);
    return json_({ ok: true, sid: sid, note: apNoteView_(res.row) });
  } finally { lock.releaseLock(); }
}
function apNewOp_(o) {
  const x = { id: 'o' + Utilities.getUuid().replace(/-/g, '').slice(0, 8), who: o.who, tone: o.tone, text: o.text, at: Date.now() };
  if (o.tid) x.tid = o.tid; // 선생님이 직접 넣은 의견(그 선생님만 지울 수 있음, 효니 심사판은 모두)
  if (o.by) x.by = o.by; // 의견판 «담임/반» 칸(선택, 2026-12-04 효니 «담임/반 입력(선택) 한 줄 의견(필수)»)
  return x;
}
// 한 학번 기록 줄을 읽어 mutate(row, ops) → {ops} 또는 {err}로 고쳐 쓴다. 잠금은 부르는 쪽이 잡는다
function apNoteUpdate_(sid, name, mutate) {
  const t = apNoteRows_();
  let i = -1;
  for (let j = 0; j < t.rows.length; j++) if (String(t.rows[j][APN.SID]) === sid) { i = j; break; }
  const row = i >= 0 ? t.rows[i].slice() : [sid, '', '', '', '[]', ''];
  row[APN.NAME] = name;
  const m = mutate(row, apOps_(row[APN.OPS]));
  if (m.err) return { err: m.err };
  row[APN.OPS] = JSON.stringify(m.ops);
  row[APN.AT] = new Date();
  if (i >= 0) t.sh.getRange(i + 2, 1, 1, AP_NOTE_HEADERS.length).setValues([row]);
  else t.sh.appendRow(row);
  return { row: row };
}

/* ═════════════ 선생님 의견 직접 넣기(?opinion=1, 2026-11-30 효니 «선생님 의견은 웹앱에서 바로 받을 수 있게… 내가 없는 동안에도 담임,
 *   학년부장이 의견 넣을 수 있게… 교사 의견은 학생쪽 심사판에서는 못보게») ═════════════
 *  - 효니가 심사판 «선생님 의견 받기»에서 선생님마다 이름(예: 1-3 담임)과 볼 범위(전체·학년·반)를 정하면 입장 번호가 나온다(심사위원과 같은 방식, 번호는 HMAC만).
 *  - 선생님은 자기 범위의 지원자(취소·보관 빼고) 이름·학번·성별·구분·지망만 보고, 의견(좋음/보통/걱정·한 줄)을 더하거나 자기가 쓴 것만 지운다.
 *    다른 선생님 의견·심사 상태·메모·점수·답·작년 이력은 주지 않는다. 의견은 «임원_교사기록»의 같은 칸에 who=선생님 이름, tid=선생님 id로 들어가
 *    효니 심사판 «선생님 의견»에 그대로 보인다. 심사위원판(apJudge)·학생 화면(apMine)에는 지금처럼 안 준다. */
const AP_TEACHER_PROP = 'APPLY_2027_TEACHERS';
const AP_TEACHER_MAX = 40;
const AP_TEACHER_WRONG_KEY = 'ap_teacher_wrong';
function apTeachers_() {
  const raw = PropertiesService.getScriptProperties().getProperty(AP_TEACHER_PROP);
  if (raw) { try { const a = JSON.parse(raw); if (Array.isArray(a)) return a; } catch (e) { /* 깨졌으면 빈 목록 */ } }
  return [];
}
function apSaveTeachers_(a) { PropertiesService.getScriptProperties().setProperty(AP_TEACHER_PROP, JSON.stringify(a)); }
function apTeacherHash_(code) { return saHmac_('apteacher:' + String(code == null ? '' : code).trim().toLowerCase().replace(/[\s-]/g, '')); }
// 범위: '' 전체 / '1'·'2' 학년 / '103'처럼 학년+반 두 자리
function apScope_(v) { const s = String(v == null ? '' : v).trim(); return /^$|^[12]$|^[12](0[1-9]|1[0-5])$/.test(s) ? s : null; }
function apTeacherPublic_(t) { return { id: t.id, name: t.name, scope: t.scope || '', on: t.on !== false }; }
function apTeacherGate_(data) {
  if ((Number(CacheService.getScriptCache().get(AP_TEACHER_WRONG_KEY)) || 0) >= AP_JUDGE_WRONG_MAX) return { err: sjErr_('busy') };
  const code = String(data.okey == null ? '' : data.okey).trim();
  if (!code) return { err: sjErr_('no_auth') };
  const h = apTeacherHash_(code);
  const t = apTeachers_().filter(function (x) { return x.on !== false && x.hash === h; })[0];
  if (!t) { sjCount_(AP_TEACHER_WRONG_KEY, AP_WRONG_SEC); return { err: sjErr_('no_auth') }; }
  return { teacher: t };
}
const apInScope_ = function (t, sid) { return String(sid).indexOf(t.scope || '') === 0; };
// 의견판에서 빠지는 신청: 취소·보관 + «불합격»(2026-12-04 효니 «서류 미비나 미제출로 내가 탈락시킨 애들»은 의견판에 안 보이게, 출처: 효니 말 «응, 1번으로 해»).
// 심사위원판(apJudge 목록·apJudgeScore 저장)도 같은 규칙(2026-12-04, 출처: 효니 말 «김민건 서류 미제출로 탈락시킨 앤데 왜 이러냐?», «응, 고쳐서 배포해»).
// 효니 심사판·숫자 표는 그대로(apHidden_). 불합격 전에 매긴 심사위원 점수는 시트에 남고 심사판 «점수 모아 보기»는 지금처럼 보임.
function apOpinionHidden_(r) { return apHidden_(r) || String(r[APC.STATUS]) === '불합격'; }
// 내가 쓴 의견만(학번 → 목록)
function apMyOps_(t) {
  const m = {};
  apNoteRows_().rows.forEach(function (r) {
    const mine = apOps_(r[APN.OPS]).filter(function (o) { return o.tid === t.id; });
    if (mine.length) m[String(r[APN.SID])] = mine;
  });
  return m;
}

/* action=apOpinion {okey} → 내 이름·범위, 범위 안 지원자(심사에 쓰지 않는 기본 칸만), 내가 쓴 의견 */
function apOpinionPost_(data) {
  const g = apTeacherGate_(data);
  if (g.err) return g.err;
  const t = g.teacher;
  const rows = apRows_().rows.filter(function (r) { return !apOpinionHidden_(r) && apInScope_(t, r[APC.SID]); }).map(function (r) {
    const a = apJudgeApp_(r);
    return { sid: a.sid, name: a.name, gender: a.gender, track: a.track, d1: a.d1, d2: a.d2, role: a.role };
  });
  return json_({ ok: true, now: Date.now(), teacher: apTeacherPublic_(t), rows: rows, mine: apMyOps_(t), tones: AP_TONES });
}

/* action=apOpinionNote {okey, sid, addOp?{tone, text}, delOp?} → 그 학번의 내 의견 목록. 더하기는 범위 안·취소/보관 아닌 신청만, 지우기는 내가 쓴 것만 */
function apOpinionNotePost_(data) {
  const sid = apSid_(data.sid);
  let add = null;
  if (data.addOp != null) {
    const o = data.addOp;
    if (typeof o !== 'object') return sjErr_('bad_input');
    add = { tone: AP_TONES.indexOf(o.tone) >= 0 ? o.tone : '', text: sjPlain_(o.text, 300), by: sjPlain_(o.by, 20) };
    if (!add.tone || !add.text) return sjErr_('bad_input');
  }
  const del = data.delOp == null ? null : String(data.delOp);
  if (!sid || (!add && del === null) || (add && del !== null)) return sjErr_('bad_input');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const g = apTeacherGate_(data);
    if (g.err) return g.err;
    const t = g.teacher;
    if (!apInScope_(t, sid)) return sjErr_('not_found');
    const apps = apRows_().rows.filter(function (r) { return String(r[APC.SID]) === sid; });
    if (!apps.length) return sjErr_('not_found');
    if (add && !apps.some(function (r) { return !apOpinionHidden_(r); })) return sjErr_('not_found');
    const res = apNoteUpdate_(sid, String(apps[apps.length - 1][APC.NAME]), function (row, ops) {
      if (del !== null) {
        const n = ops.length;
        ops = ops.filter(function (x) { return !(String(x.id) === del && x.tid === t.id); });
        if (ops.length === n) return { err: 'not_found' };
      }
      if (add) {
        if (ops.length >= AP_OPS_MAX) return { err: 'bad_input' };
        ops.push(apNewOp_({ who: sjPlain_(t.name, 20), tone: add.tone, text: add.text, tid: t.id, by: add.by }));
      }
      return { ops: ops };
    });
    if (res.err) return sjErr_(res.err);
    const mine = apOps_(res.row[APN.OPS]).filter(function (o) { return o.tid === t.id; });
    return json_({ ok: true, sid: sid, mine: mine });
  } finally { lock.releaseLock(); }
}

/* action=apAdminTeacher {key, op:'add', list:[{name, scope}]} 여러 명 한 번에 / {op:'reissue'|'toggle', id, on?} / {op:'remove', ids:[...]}
 * → 선생님 목록과 새 번호(add는 codes:[{id,name,code}], reissue는 code). 번호는 이때 한 번만 준다 */
function apAdminTeacherPost_(data) {
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    const list = apTeachers_();
    const codes = [];
    let one = null, code = null;
    if (data.op === 'add') {
      const want = data.list;
      if (!Array.isArray(want) || !want.length || list.length + want.length > AP_TEACHER_MAX) return sjErr_('bad_input');
      const seen = {};
      const items = [];
      for (let k = 0; k < want.length; k++) {
        const w = want[k] || {};
        const name = sjPlain_(w.name, 20).replace(/^'/, ''), scope = apScope_(w.scope);
        if (!name || scope === null) return sjErr_('bad_input');
        if (seen[name] || list.some(function (x) { return x.name === name; })) return sjErr_('exists', { name: name });
        seen[name] = true;
        items.push({ name: name, scope: scope });
      }
      items.forEach(function (w) {
        const c = apNewCode_();
        const t = { id: 't' + Utilities.getUuid().replace(/-/g, '').slice(0, 10), name: w.name, scope: w.scope, hash: apTeacherHash_(c), on: true };
        list.push(t);
        codes.push({ id: t.id, name: t.name, scope: t.scope, code: c });
      });
    } else if (data.op === 'remove') {
      // 번호 지우기(2026-12-01, 출처: 효니 말 «이거 이제 필요없는 거지? 그럼 지워주라», «응, 배포해»): 여러 개 한 번에.
      // 지운 번호로는 못 들어온다(apOpinion이 목록에서 찾음). 남긴 의견은 임원_교사기록에 who(이름)와 함께 그대로 남는다.
      const ids = data.ids;
      if (!Array.isArray(ids) || !ids.length || ids.length > AP_TEACHER_MAX) return sjErr_('bad_input');
      const drop = {};
      for (let k = 0; k < ids.length; k++) {
        const id = String(ids[k]);
        if (!list.some(function (x) { return x.id === id; })) return sjErr_('not_found');
        drop[id] = true;
      }
      for (let k = list.length - 1; k >= 0; k--) if (drop[list[k].id]) list.splice(k, 1);
    } else {
      one = list.filter(function (x) { return x.id === String(data.id); })[0];
      if (!one) return sjErr_('not_found');
      if (data.op === 'reissue') { code = apNewCode_(); one.hash = apTeacherHash_(code); }
      else if (data.op === 'toggle' && typeof data.on === 'boolean') one.on = data.on;
      else return sjErr_('bad_input');
    }
    apSaveTeachers_(list);
    return json_({ ok: true, codes: codes, teacher: one ? apTeacherPublic_(one) : null, code: code, teachers: list.map(apTeacherPublic_) });
  } finally { lock.releaseLock(); }
}

/* action=apAdminPaper {key, set:{학번: true|false}} → 종이 지원서 받음을 여러 명 한 번에(심사판 «종이 지원서 체크» 표).
 * 신청한 학번만, 한 번에 60명까지. 이미 같은 값이면 날짜를 바꾸지 않는다. → {notes: 전체 기록} */
function apAdminPaperPost_(data) {
  const set = data.set;
  if (!set || typeof set !== 'object' || Array.isArray(set)) return sjErr_('bad_input');
  const sids = Object.keys(set);
  if (!sids.length || sids.length > 60) return sjErr_('bad_input');
  for (let k = 0; k < sids.length; k++) if (!apSid_(sids[k]) || typeof set[sids[k]] !== 'boolean') return sjErr_('bad_input');
  const lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    const names = {};
    apRows_().rows.forEach(function (r) { names[String(r[APC.SID])] = String(r[APC.NAME]); });
    for (let k = 0; k < sids.length; k++) if (!(sids[k] in names)) return sjErr_('not_found');
    const t = apNoteRows_();
    const today = Utilities.formatDate(new Date(), 'Asia/Seoul', 'yyyy-MM-dd');
    sids.forEach(function (sid) {
      let i = -1;
      for (let j = 0; j < t.rows.length; j++) if (String(t.rows[j][APN.SID]) === sid) { i = j; break; }
      const want = set[sid];
      if (i >= 0 && !!String(t.rows[i][APN.PAPER] || '') === want) return;
      if (i < 0 && !want) return;
      const row = i >= 0 ? t.rows[i].slice() : [sid, names[sid], '', '', '[]', ''];
      row[APN.NAME] = names[sid];
      row[APN.PAPER] = want ? today : '';
      row[APN.AT] = new Date();
      if (i >= 0) { t.sh.getRange(i + 2, 1, 1, AP_NOTE_HEADERS.length).setValues([row]); t.rows[i] = row; }
      else { t.sh.appendRow(row); t.rows.push(row); }
    });
    return json_({ ok: true, notes: apNotesMap_() });
  } finally { lock.releaseLock(); }
}

/* ═════════════ 종이 지원서 옮긴 글·스캔(2026-12-04, 출처: 효니 말 «올려주라 그냥 마음이 바뀌었어» — 12-01 «심사판·시트에 안 올림» 번복) ═════════════
 *  - 효니가 심사판 «설정 → 종이 지원서 올리기»에서 비공개 OneDrive 폴더의 묶음 파일(옮긴 글·Claude 1차 서류 초안·스캔 쪽 JPEG)을 고르면
 *    학생 한 명씩 apAdminPaperPut으로 보낸다. 스캔은 공개 레포에 두지 않고 이 시트에만 둔다(학생 손글씨·실명).
 *  - 옮긴 글은 «임원_종이지원서» 탭(학번마다 한 줄), 스캔은 숨긴 «임원_종이그림» 탭(쪽마다 한 줄, JPEG base64를 45,000자씩 잘라 여러 칸).
 *    드라이브 폴더를 쓰지 않은 까닭: 드라이브 권한을 새로 더하면 효니가 편집기에서 다시 허락하기 전까지 상점·심사판 서버 전체가 멈춘다.
 *  - 심사판 비밀번호(apAdminGate_)로 읽는다. 심사위원판은 2026-12-04부터 스캔·옮긴 글만(apJudgePaperDoc·Img, 초안 점수·특이는 빼고). 선생님 의견판·학생 화면 경로는 이 탭을 읽지 않는다.
 *  - «학번 확인»: 손글씨 학번이 흐린 지원서. 효니가 신청 명단과 맞춰 «맞음»(표시 지움) 또는 «다른 학번으로 옮기기»(apAdminPaperFix).
 *  - 2027. 3. «임명 뒤 파기» 때 두 탭도 같이 지운다. */
const AP_PDOC_SHEET = '임원_종이지원서';
const AP_PDOC_HEADERS = ['학번', '이름(지원서)', '양식', '학번 확인', '지원서(JSON)', 'Claude 초안(JSON)', '초안 합계', '쪽 수', '올린 시각'];
const APD = { SID: 0, NAME: 1, FORM: 2, CHECK: 3, DOC: 4, DRAFT: 5, TOTAL: 6, PAGES: 7, AT: 8 };
const AP_PIMG_SHEET = '임원_종이그림';
const AP_PIMG_HEADERS = ['학번', '쪽', '조각 수', '그림(JPEG base64, 45,000자씩 오른쪽 칸으로 이어짐)'];
const AP_PIMG_CHUNK = 45000;   // 칸 하나 50,000자 한도 아래
const AP_PIMG_MAXCH = 10;      // 쪽 하나 450,000자(JPEG 약 330KB)까지
const AP_PIMG_MAXPAGES = 8;
const AP_PIMG_PRE = 'i';       // 조각 앞머리(시트 수식 변환 막기)
const AP_PDOC_FORMS = ['신규', '기존'];
const AP_PDOC_ITEMS = ['motive', 'plan', 'solve', 'drive']; // AP_STAGES 1차 서류 항목과 같다
const AP_PDOC_MAX = 30000;     // 옮긴 글 JSON 한 칸

function apPdocRows_() {
  const sh = sjSheet_(AP_PDOC_SHEET, AP_PDOC_HEADERS);
  const last = sh.getLastRow();
  return { sh: sh, rows: last < 2 ? [] : sh.getRange(2, 1, last - 1, AP_PDOC_HEADERS.length).getValues() };
}
function apPimgSheet_() {
  const ss = SpreadsheetApp.getActiveSpreadsheet();
  let sh = ss.getSheetByName(AP_PIMG_SHEET);
  if (!sh) { sh = sjSheet_(AP_PIMG_SHEET, AP_PIMG_HEADERS); if (sh.hideSheet) sh.hideSheet(); }
  return sh;
}
// 그림 탭은 크므로 앞 세 칸(학번·쪽·조각 수)만 읽어 줄을 찾는다
function apPimgIndex_(sh) {
  const last = sh.getLastRow();
  return last < 2 ? [] : sh.getRange(2, 1, last - 1, 3).getValues();
}
function apPjson_(raw, fallback) { try { const v = JSON.parse(raw || ''); return v && typeof v === 'object' ? v : fallback; } catch (e) { return fallback; } }
function apPdocView_(r, full) {
  const v = { sid: String(r[APD.SID]), name: String(r[APD.NAME] || ''), form: String(r[APD.FORM] || ''), check: String(r[APD.CHECK] || ''), total: Number(r[APD.TOTAL]) || 0, pages: Number(r[APD.PAGES]) || 0, at: sjTime_(r[APD.AT]) };
  if (full) { v.doc = apPjson_(r[APD.DOC], {}); v.draft = apPjson_(r[APD.DRAFT], {}); }
  return v;
}
// 학번 → 요약(글·그림 빼고). 심사판 첫 화면에 같이 간다
function apPdocMap_() {
  const m = {};
  apPdocRows_().rows.forEach(function (r) { const s = String(r[APD.SID]); if (s) m[s] = apPdocView_(r, false); });
  return m;
}
function apPdocFind_(rows, sid) { for (let j = 0; j < rows.length; j++) if (String(rows[j][APD.SID]) === sid) return j; return -1; }
// 옮긴 글 JSON 안의 글자만 남긴다(객체·배열·글자, 깊이 4까지). 잘못되면 null
function apPclean_(v, depth) {
  if (typeof v === 'string') return v.slice(0, 3000);
  if (typeof v === 'number' || typeof v === 'boolean') return String(v);
  if (v == null) return '';       // 빈 칸(null)은 빈 글자로. 학생 하나가 통째로 거절되지 않게
  if (depth > 4 || typeof v !== 'object') return null;
  if (Array.isArray(v)) { const a = []; for (let i = 0; i < v.length && i < 40; i++) { const x = apPclean_(v[i], depth + 1); if (x === null) return null; a.push(x); } return a; }
  const o = {}, ks = Object.keys(v);
  if (ks.length > 40) return null;
  for (let i = 0; i < ks.length; i++) {
    const k = String(ks[i]).slice(0, 120);
    if (k === '__proto__' || k === 'constructor' || k === 'prototype') return null;
    const x = apPclean_(v[ks[i]], depth + 1); if (x === null) return null; o[k] = x;
  }
  return o;
}
function apPdraft_(v) {
  if (v == null) return {};
  if (typeof v !== 'object' || Array.isArray(v)) return null;
  const o = {};
  for (let i = 0; i < AP_PDOC_ITEMS.length; i++) {
    const k = AP_PDOC_ITEMS[i], x = v[k];
    if (x == null) continue;
    const n = Number(x.score);
    if (!Number.isInteger(n) || n < 1 || n > 5) return null;
    o[k] = { score: n, why: sjPlain_(x.why, 400) };
  }
  return o;
}

/* action=apAdminPaperPut {key, sid, name, form, check(bool), doc{답·특이·지망…}, draft{motive:{score,why}…}, imgs:[JPEG base64]}
 * → 그 학번 종이 지원서를 통째로 바꿔 넣는다(다시 올리면 덮어씀). 한 번에 학생 한 명 */
function apAdminPaperPutPost_(data) {
  const sid = apSid_(data.sid);
  const form = AP_PDOC_FORMS.indexOf(data.form) >= 0 ? data.form : '';
  const doc = data.doc && typeof data.doc === 'object' && !Array.isArray(data.doc) ? apPclean_(data.doc, 0) : null;
  const draft = apPdraft_(data.draft);
  const imgs = data.imgs;
  if (!sid || !form || !doc || !draft || !Array.isArray(imgs) || imgs.length > AP_PIMG_MAXPAGES) return sjErr_('bad_input');
  const docText = JSON.stringify(doc);
  if (docText.length > AP_PDOC_MAX) return sjErr_('bad_input');
  for (let k = 0; k < imgs.length; k++) {
    const b = imgs[k];
    if (typeof b !== 'string' || b.length > AP_PIMG_CHUNK * AP_PIMG_MAXCH || b.slice(0, 4) !== '/9j/' || !/^[A-Za-z0-9+/]+={0,2}$/.test(b)) return sjErr_('bad_input'); // JPEG만
  }
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  let step = '비밀번호';
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    step = '글 탭';
    const total = AP_PDOC_ITEMS.reduce(function (a, k) { return a + (draft[k] ? draft[k].score : 0); }, 0);
    const t = apPdocRows_();
    const row = [sid, sjText_(data.name, 20), form, data.check === true ? '확인 필요' : '', docText, JSON.stringify(draft), total, imgs.length, new Date()];
    const i = apPdocFind_(t.rows, sid);
    if (i >= 0) t.sh.getRange(i + 2, 1, 1, AP_PDOC_HEADERS.length).setValues([row]);
    else t.sh.appendRow(row);
    // 그림: 이 학번의 옛 줄을 앞에서부터 다시 쓰고, 남는 옛 줄은 비운다(줄 지우기는 느리고 다른 학번 줄 번호를 흔든다)
    step = '그림 탭';
    const sh = apPimgSheet_();
    const idx = apPimgIndex_(sh);
    const mine = [], blank = [];
    idx.forEach(function (r, j) { if (String(r[0]) === sid) mine.push(j); else if (!String(r[0])) blank.push(j); });
    const width = 3 + AP_PIMG_MAXCH;
    imgs.forEach(function (b, n) {
      const parts = [];
      // 조각마다 앞에 'i'를 붙인다: base64 조각이 '+'·'='로 시작하면 시트가 수식으로 바꿔 그림이 깨지므로(읽을 때 뗌)
      for (let p = 0; p < b.length; p += AP_PIMG_CHUNK) parts.push(AP_PIMG_PRE + b.slice(p, p + AP_PIMG_CHUNK));
      const line = [sid, n + 1, parts.length].concat(parts);
      while (line.length < width) line.push('');
      step = '그림 ' + (n + 1) + '쪽';
      const at = mine.length ? mine.shift() : blank.length ? blank.shift() : -1;
      if (at >= 0) sh.getRange(at + 2, 1, 1, width).setValues([line]);
      else sh.appendRow(line);
    });
    mine.forEach(function (j) { const empty = []; for (let c = 0; c < width; c++) empty.push(''); sh.getRange(j + 2, 1, 1, width).setValues([empty]); });
    return json_({ ok: true, paper: apPdocView_(row, false) });
  } catch (err) {
    // 비밀번호를 통과한 심사판에만 오류 글을 돌려준다(올리기 실패 까닭을 화면에서 보게, 2026-12-04)
    console.error('apAdminPaperPut: ' + err);
    return sjErr_('server', { msg: String((err && err.message) || err).slice(0, 200), step: step });
  } finally { lock.releaseLock(); }
}

/* action=apAdminPaperDoc {key, sid} → 옮긴 글·초안 점수 */
function apAdminPaperDocPost_(data) {
  const sid = apSid_(data.sid);
  if (!sid) return sjErr_('bad_input');
  const blocked = apAdminGate_(data);
  if (blocked) return blocked;
  const t = apPdocRows_(), i = apPdocFind_(t.rows, sid);
  if (i < 0) return sjErr_('not_found');
  return json_({ ok: true, paper: apPdocView_(t.rows[i], true) });
}

/* action=apAdminPaperImg {key, sid, n(1부터)} → {img: JPEG base64} 스캔 한 쪽 */
function apAdminPaperImgPost_(data) {
  const sid = apSid_(data.sid), n = Number(data.n);
  if (!sid || !Number.isInteger(n) || n < 1 || n > AP_PIMG_MAXPAGES) return sjErr_('bad_input');
  const blocked = apAdminGate_(data);
  if (blocked) return blocked;
  const img = apPimgGet_(sid, n);
  return img ? json_({ ok: true, sid: sid, n: n, img: img }) : sjErr_('not_found');
}
// 스캔 한 쪽(나뉜 칸을 이어 붙이고 앞머리 i를 뗌). 없으면 ''
function apPimgGet_(sid, n) {
  const sh = apPimgSheet_(), idx = apPimgIndex_(sh);
  for (let j = 0; j < idx.length; j++) {
    if (String(idx[j][0]) !== sid || Number(idx[j][1]) !== n) continue;
    const parts = Math.min(Number(idx[j][2]) || 0, AP_PIMG_MAXCH);
    if (!parts) return '';
    return sh.getRange(j + 2, 4, 1, parts).getValues()[0].map(function (c) { c = String(c); return c.charAt(0) === AP_PIMG_PRE ? c.slice(1) : c; }).join('');
  }
  return '';
}

/* ── 심사위원판에서 종이 지원서 스캔·옮긴 글 보기(2026-12-04, 출처: 효니 말 «박문희 선생님 심사위원판(채점판에는 스캔 바로 보이는 게 좋을 거 같은데)», «스캔본 보고 바로 채점하게») ──
 *  - 심사위원 번호(apJudgeGate_)로, «지원서 보기»가 켜진 사람만(2026-12-22), 심사위원판에 보이는 신청(apJudgeSees_)의 학번만 연다.
 *  - 주는 것: 스캔 쪽, 옮긴 글(답)·지망·자리. 안 주는 것: Claude 초안 점수·근거, «특이»(옮긴 사람 메모), 학번 확인, 스캔 이름. */
function apJudgePapers_(apps) {
  const all = apPdocMap_(), m = {};
  apps.forEach(function (a) { const p = all[a.sid]; if (p) m[a.sid] = { form: p.form, pages: p.pages }; });
  return m;
}
function apJudgeSidOk_(j, sid) {
  return j.paper !== false && apRows_().rows.some(function (r) { return String(r[APC.SID]) === sid && apJudgeSees_(j, r); });
}
/* action=apJudgePaperDoc {jkey, sid} → {sid, form, pages, doc:{답, 지망1, 지망2, 자리}} */
function apJudgePaperDocPost_(data) {
  const sid = apSid_(data.sid);
  if (!sid) return sjErr_('bad_input');
  const g = apJudgeGate_(data);
  if (g.err) return g.err;
  if (!apJudgeSidOk_(g.judge, sid)) return sjErr_('not_found');
  const t = apPdocRows_(), i = apPdocFind_(t.rows, sid);
  if (i < 0) return sjErr_('not_found');
  const v = apPdocView_(t.rows[i], true), d = v.doc || {}, doc = {};
  ['답', '지망1', '지망2', '자리'].forEach(function (k) { if (d[k] != null) doc[k] = d[k]; });
  return json_({ ok: true, paper: { sid: sid, form: v.form, pages: v.pages, doc: doc } });
}
/* action=apJudgePaperImg {jkey, sid, n} → {img} */
function apJudgePaperImgPost_(data) {
  const sid = apSid_(data.sid), n = Number(data.n);
  if (!sid || !Number.isInteger(n) || n < 1 || n > AP_PIMG_MAXPAGES) return sjErr_('bad_input');
  const g = apJudgeGate_(data);
  if (g.err) return g.err;
  if (!apJudgeSidOk_(g.judge, sid)) return sjErr_('not_found');
  const img = apPimgGet_(sid, n);
  return img ? json_({ ok: true, sid: sid, n: n, img: img }) : sjErr_('not_found');
}

/* action=apAdminPaperFix {key, sid, ok:true} → «학번 확인» 표시 지움
 *                        {key, sid, name} → 지원서 이름만 고침(스캔 인식이 틀린 이름, 2026-12-04 출처: 효니 말 «학번이 맞는데 이름이 틀린 경우는 어떻게든 수정 못하게 해뒀잖아»). ok·to와 같이 보내도 됨
 *                        {key, sid, to:새 학번} → 그 지원서(글·그림)를 다른 학번으로 옮김. 새 학번에 이미 종이 지원서가 있으면 exists */
function apAdminPaperFixPost_(data) {
  const sid = apSid_(data.sid), to = data.to == null ? null : apSid_(data.to);
  const name = data.name == null ? null : String(data.name).replace(/\s+/g, ' ').trim().slice(0, 20);
  if (!sid || (data.ok !== true && !to && !name) || (data.ok === true && data.to != null) || (data.to != null && !to) || to === sid || name === '') return sjErr_('bad_input');
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const blocked = apAdminGate_(data);
    if (blocked) return blocked;
    const t = apPdocRows_(), i = apPdocFind_(t.rows, sid);
    if (i < 0) return sjErr_('not_found');
    const row = t.rows[i].slice();
    if (to) {
      if (apPdocFind_(t.rows, to) >= 0) return sjErr_('exists');
      row[APD.SID] = to;
      const sh = apPimgSheet_();
      apPimgIndex_(sh).forEach(function (r, j) { if (String(r[0]) === sid) sh.getRange(j + 2, 1).setValue(to); });
    }
    if (name) row[APD.NAME] = name;
    if (data.ok === true || to) row[APD.CHECK] = '';
    row[APD.AT] = new Date();
    t.sh.getRange(i + 2, 1, 1, AP_PDOC_HEADERS.length).setValues([row]);
    return json_({ ok: true, papers: apPdocMap_() });
  } finally { lock.releaseLock(); }
}

const AP_ROUTES = { apAdminPaperPut: apAdminPaperPutPost_, apAdminPaperDoc: apAdminPaperDocPost_, apAdminPaperImg: apAdminPaperImgPost_, apAdminPaperFix: apAdminPaperFixPost_, apInfo: apInfoPost_, apSubmit: apSubmitPost_, apMine: apMinePost_, apAdmin: apAdminPost_, apAdminSet: apAdminSetPost_, apAdminMark: apAdminMarkPost_, apAdminNote: apAdminNotePost_, apAdminPaper: apAdminPaperPost_, apAdminJudge: apAdminJudgePost_, apAdminScores: apAdminScoresPost_, apJudge: apJudgePost_, apJudgeScore: apJudgeScorePost_, apJudgePaperDoc: apJudgePaperDocPost_, apJudgePaperImg: apJudgePaperImgPost_, apOpinion: apOpinionPost_, apOpinionNote: apOpinionNotePost_, apAdminTeacher: apAdminTeacherPost_ };

/* ── 심사판 전용 비밀번호(2026-12-04) ── */
/* 관문: 정하기 전이면 no_admin, 틀리면 no_auth(틀린 횟수는 상점 관리와 같은 칸에 셈, 잠그지 않음) */
function apAdminGate_(data) {
  const hash = PropertiesService.getScriptProperties().getProperty(AP_ADMIN_PROP);
  if (!hash) return sjErr_('no_admin');
  if (saHmac_('apadmin:' + sjPw_(data && data.key)) !== hash) {
    sjCount_(SJ_ADMIN_WRONG_KEY, SJ_WRONG_SEC);
    return sjErr_('no_auth');
  }
  return null;
}
/* 시트 메뉴(Code.gs onOpen이 붙임): 심사판 비밀번호 정하기·바꾸기. 시트를 열 수 있는 사람만 */
function apAdminMenu() {
  const ui = SpreadsheetApp.getUi();
  const res = ui.prompt('심사판 비밀번호 정하기', SJ_ADMIN_MIN + '글자 이상. 임원 신청 심사판(선생님 의견·심사 메모가 보임)만 여는 비밀번호예요. 상점 관리 비밀번호와 다르게 정해 주세요. 이미 있으면 바뀝니다.', ui.ButtonSet.OK_CANCEL);
  if (res.getSelectedButton() !== ui.Button.OK) return;
  const r = apSetAdminKey_(res.getResponseText());
  ui.alert(r === 'ok' ? '정했습니다. 심사판에 새 비밀번호로 들어가 주세요.' : r === 'same' ? '상점 관리 비밀번호와 같아요. 다르게 정해 주세요.' : SJ_ADMIN_MIN + '글자 이상으로 다시 정해 주세요.');
}
function apSetAdminKey_(value) {
  const key = sjPw_(value);
  if (key.length < SJ_ADMIN_MIN || key.length > SJ_PW_MAX) return 'short';
  const cfg = sjConfig_();
  if (cfg.adminHash && saHmac_('sjadmin:' + key) === cfg.adminHash) return 'same';
  PropertiesService.getScriptProperties().setProperty(AP_ADMIN_PROP, saHmac_('apadmin:' + key));
  return 'ok';
}
