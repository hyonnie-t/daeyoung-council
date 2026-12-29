// node tools/call.test.mjs
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const C=createRequire(import.meta.url)('../call-core.js');
const T=(d,t)=>C.at(d,t);
const slot=(d,t)=>{const b=C.slot(T(d,t));return b&&C.hm(b.from)+'-'+C.hm(b.until);};
// 2026-12-30(수) 40분 수업, 6교시까지
assert.equal(slot('2026-12-30','08:30'),'09:40-09:50'); // 1교시 전 → 1교시 뒤
assert.equal(slot('2026-12-30','09:10'),'09:40-09:50'); // 수업 중 → 이 교시가 끝나면
assert.equal(slot('2026-12-30','09:45'),'09:40-09:50'); // 쉬는 시간 → 바로
assert.equal(slot('2026-12-30','09:49'),'09:40-09:50'); // 딱 1분 남음
assert.equal(C.hm(C.slot(T('2026-12-30','09:49')+1000).from),'10:30'); // 1분 안 남음 → 다음
assert.equal(slot('2026-12-30','12:30'),'12:10-13:00');
assert.equal(C.slotName(C.slot(T('2026-12-30','12:30'))),'점심시간');
assert.equal(slot('2026-12-30','13:45'),'13:40-13:50');
assert.equal(slot('2026-12-30','14:00'),null); // 마지막 교시 → 오늘 끝
assert.equal(slot('2026-12-31','14:00'),'14:30-14:40'); // 목요일은 7교시까지
assert.equal(slot('2027-01-02','10:00'),null); // 토요일
assert.equal(C.slotName(C.slot(T('2027-01-04','12:40'))),'점심시간'); // 35분 수업은 5교시 뒤 점심
assert.equal(slot('2027-03-02','09:10'),'09:45-09:55'); // 표에 없는 날은 평소 시정
assert.equal(C.dateOf(Date.parse('2026-12-29T15:30:00Z')),'2026-12-30'); // 한국 날짜
assert.deepEqual(['학생회실','시청각실','1층','운동장','로비','3-2','급식실 앞'].map(C.ro),
  ['학생회실로','시청각실로','1층으로','운동장으로','로비로','3-2(으)로','급식실 앞으로']);
assert.equal(C.who(['알림부','전체']),'학생회 임원 모두');
const c={from:100,until:200};
assert.deepEqual([C.state(c,null,50),C.state(c,null,150),C.state(c,null,250),C.state(c,{'2-3':1},250)],['wait','live','miss','shown']);
console.log('call-core 시험 통과');
