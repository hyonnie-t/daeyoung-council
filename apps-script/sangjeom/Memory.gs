/* 학생회 추억 설문 «나의 2026 노선도»(memory.html) 받기 — 2026-12-29
 * Code.gs·Apply.gs와 같은 프로젝트의 «Memory» 파일. Code.gs doPost가 MM_ROUTES도 본다.
 * 저장: 대영중_학생회_DB_2026의 «노선도_응답» 탭(처음 답이 올 때 생김). 읽는 주소는 없다 — 답은 시트를 열 수 있는 사람만 본다.
 * 추억 칸은 한 줄에 하나: [역] 느낌: 글 (행사와 상관없는 것은 [평소]). 이 모양만 지키면 시트에서 고쳐도 된다. */
const MM_SHEET = '노선도_응답';
const MM_HEADERS = ['시각', '이름', '다시 내리고 싶은 역', '추억', '한마디'];
const MM_FEEL = ['웃겼던 것', '기억에 남는 것', '뿌듯했던 것', '고마웠던 것'];
const MM_ROWS_MAX = 500; // 로그인 없는 주소라, 장난으로 끝없이 쌓이지 않게

function mmText_(v, max) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max); }
// 앞에 작은따옴표를 붙여 늘 글자로 저장한다(수식·날짜·숫자로 바뀌지 않게. 예: 10/10, =1+1)
function mmCell_(s) { return s ? "'" + s : ''; }
function mmNo_(msg) { return json_({ ok: false, error: 'bad_input', msg: msg }); }

function mmSavePost_(data) {
  const a = data && data.답;
  const name = mmText_(a && a.이름, 10).replace(/\s/g, '');
  const stops = (a && Array.isArray(a.역) ? a.역 : []).slice(0, 3).map(function (x) { return mmText_(x, 40); }).filter(String);
  if (!name) return mmNo_('이름을 써 주세요.');
  if (!stops.length) return mmNo_('다시 내리고 싶은 역을 한 곳 이상 골라 주세요.');
  const word = mmText_(a.한마디, 20);
  const memories = (Array.isArray(a.추억) ? a.추억 : []).slice(0, 16).map(function (m) {
    const stop = mmText_(m && m.역, 40), feel = mmText_(m && m.느낌, 10), t = mmText_(m && m.글, 40);
    return t && MM_FEEL.indexOf(feel) >= 0 && (stop === '평소' || stops.indexOf(stop) >= 0) ? '[' + stop + '] ' + feel + ': ' + t : '';
  }).filter(String);
  if (!memories.length || !word) return mmNo_('빈칸이 있어요. 한 단어라도 써 주세요.');
  const row = [new Date(), mmCell_(name), mmCell_(stops.join(' | ')), mmCell_(memories.join('\n')), mmCell_(word)];
  const lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    const ss = SpreadsheetApp.getActiveSpreadsheet();
    const sh = ss.getSheetByName(MM_SHEET) || ss.insertSheet(MM_SHEET);
    if (!sh.getLastRow()) { sh.appendRow(MM_HEADERS); sh.setFrozenRows(1); }
    if (sh.getLastRow() > MM_ROWS_MAX) return json_({ ok: false, error: 'full', msg: '지금은 받을 수 없어요. 선생님께 알려 주세요.' });
    sh.appendRow(row);
    SpreadsheetApp.flush();
  } finally { lock.releaseLock(); }
  return json_({ ok: true });
}

function mmMemories_(v) {
  return String(v).split(/\r?\n/).map(function (line) {
    const m = line.match(/^\s*\[(.+?)\]\s*(.+?)\s*:\s*(.+)$/);
    return m ? { 역: m[1], 느낌: m[2], 글: m[3].trim() } : null;
  }).filter(Boolean);
}
// 같은 이름이 여러 번 내면 마지막 것만 쓴다
function mmAnswers_() {
  const sh = SpreadsheetApp.getActiveSpreadsheet().getSheetByName(MM_SHEET), n = sh ? sh.getLastRow() : 0, by = Object.create(null);
  if (n < 2) return [];
  sh.getRange(2, 1, n - 1, MM_HEADERS.length).getValues().forEach(function (r) {
    if (!r[1]) return;
    by[r[1]] = { 이름: String(r[1]), 역: String(r[2]).split(' | ').filter(String), 추억: mmMemories_(r[3]), 한마디: String(r[4]) };
  });
  return Object.keys(by).map(function (k) { return by[k]; });
}
/* 시트 메뉴(Code.gs onOpen이 붙임). 시트를 열 수 있는 사람만 */
function mmDownloadMenu() {
  const list = mmAnswers_();
  const data = Utilities.base64Encode(JSON.stringify(list), Utilities.Charset.UTF_8);
  const html = '<p style="font:16px sans-serif">' + list.length + '명이 냈어요.</p><a style="font:16px sans-serif" download="응답.json" href="data:application/json;base64,' + data + '">응답.json 받기</a>';
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(html).setWidth(320).setHeight(140), '노선도 답');
}

const MM_ROUTES = { mmSave: mmSavePost_ };
