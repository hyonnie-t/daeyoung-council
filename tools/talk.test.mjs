// talk-core.js 계산 시험(2026-12-25). 네트워크·Firebase 없이 돈다: node tools/talk.test.mjs
// 이름은 모두 가짜(가·나·다)
import '../talk-core.js';
import assert from 'node:assert/strict';
const T = globalThis.TALK;
let n = 0;
const ok = (what, got, want) => { assert.deepEqual(got, want, what); n++; };

const post = (by, room, at, more = {}) => ({ by, dept: '기획부', room, kind: 'note', text: 't', at, ...more });
const base = {
  posts: {
    a: post('가', '전체', 10),
    b: post('나', '기획부', 20, { kind: 'req', to: '알림부' }),
    c: post('가', '기획부', 30),
    d: post('나', '기획부', 40, { hidden: true }),
    e: post('나', '기획부', 50, { gone: true }),
  },
  replies: { c: { r2: { by: '가', at: 35 }, r1: { by: '나', at: 32 } } },
  acks: { a: { 나: { at: 12, uid: 'u' } } },
  status: { b: { st: 'seen', by: '다' } },
};
const ts = T.threads(base), by = id => ts.find(t => t.id === id);

ok('새 글이 위로', ts.map(t => t.id), ['e', 'd', 'c', 'b', 'a']);
ok('답글은 시간순', by('c').replies.map(r => r.id), ['r1', 'r2']);
ok('확인한 사람', by('a').acks.map(x => x.name), ['나']);
ok('상태 없으면 기다림', [by('a').st, by('b').st, by('b').stBy], ['wait', 'seen', '다']);
ok('빈 서버', T.threads({ posts: null }), []);
ok('깨진 줄은 건너뜀', T.threads({ posts: { x: null, y: 'z' } }), []);

ok('요청은 두 방에', T.roomsOf(by('b')), ['기획부', '알림부']);
ok('같은 부서로 보낸 요청은 한 방', T.roomsOf({ kind: 'req', room: '기획부', to: '기획부' }), ['기획부']);
ok('요청이 아니면 to를 안 본다', T.roomsOf({ kind: 'note', room: '기획부', to: '알림부' }), ['기획부']);

ok('내가 쓴 새 글은 읽은 것', T.isUnread(by('a'), '가', {}), false);
ok('남이 쓴 글은 안 읽은 것', T.isUnread(by('a'), '나', {}), true);
ok('본 시각과 같으면 읽은 것', T.isUnread(by('a'), '나', { 전체: 10 }), false);
ok('내 글에 달린 남의 답글', T.isUnread(by('c'), '가', { 기획부: 31 }), true);
ok('그 뒤 내 답글은 안 친다', T.isUnread(by('c'), '가', { 기획부: 32 }), false);
ok('가린 글', T.isUnread(by('d'), '가', {}), false);
ok('지운 글', T.isUnread(by('e'), '가', {}), false);
ok('요청은 한쪽 방에서 봤으면 본 것', T.isUnread(by('b'), '다', { 알림부: 20 }), false);
ok('방별 수', [T.unreadIn(ts, '기획부', '다', {}), T.unreadIn(ts, '알림부', '다', {})], [2, 1]);

ok('배지: 전체+내 부서', T.badge(ts, '다', '알림부', {}), 2);
ok('배지: 다른 부서 글은 안 센다', T.badge(ts, '다', '체육부', {}), 1);
ok('배지: 다른 부서에 쓴 내 글의 답글', T.badge(ts, '가', '체육부', {}), 1);

ok('받은 요청', T.openReqs(ts, '알림부').map(t => t.id), ['b']);
ok('보낸 부서에는 안 센다', T.openReqs(ts, '기획부'), []);
ok('끝난 요청', T.openReqs(T.threads({ ...base, status: { b: { st: 'done' } } }), '알림부'), []);

ok('본 시각은 방 안의 가장 늦은 시각', [T.seenMark(ts, '전체'), T.seenMark(ts, '알림부'), T.seenMark(ts, '없는방')], [10, 20, 0]);

const 가 = { name: '가', dept: '기획부' }, 다 = { name: '다', dept: '체육부' };
ok('쓰기: 내 부서·전체만', ['기획부', '전체', '알림부'].map(r => T.canWrite(r, 가)), [true, true, false]);
ok('선생님은 어디든', T.canWrite('알림부', { name: '선생님', dept: '선생님', teacher: true }), true);
ok('답글: 보낸 부서·받은 부서는 되고 다른 부서는 안 됨', [가, { name: '라', dept: '알림부' }, 다].map(m => T.canReply(by('b'), m)), [true, true, false]);
ok('내가 쓴 글에는 부서가 바뀌어도 답글', T.canReply(by('b'), { name: '나', dept: '체육부' }), true);
T.othersWrite = true; ok('모두 쓰기로 바꾸면', [T.canWrite('알림부', 가), T.canReply(by('b'), 다)], [true, true]); T.othersWrite = false;

ok('질문도 받는 부서 방에', T.roomsOf({ kind: 'ask', room: '기획부', to: '알림부' }), ['기획부', '알림부']);
ok('방의 마지막 말: 답글 포함, 가린·지운 글 빼고', [T.latest(ts, '기획부').at, T.latest(ts, '알림부').id, T.latest(ts, '없는방')], [35, 'b', null]);

const calls = [];
const got = await T.read(async (p, q) => { calls.push([p, q]); return p === 'talk/posts' ? { '-b': {}, '-a': {} } : null; }, 2, '가 나');
ok('최근 글 n개만', calls[0], ['talk/posts', 'orderBy="at"&limitToLast=2']);
ok('딸린 것은 가장 앞 글부터', calls.slice(1, 4), ['replies', 'acks', 'status'].map(p => ['talk/' + p, 'orderBy="$key"&startAt="-a"']));
ok('이름은 주소에 맞게 바꿔서', calls[4], ['talk/seen/' + encodeURIComponent('가 나'), undefined]);
ok('더 있음 표시와 빈 칸', [got.more, got.replies, got.seen], [true, {}, {}]);
const empty = [];
await T.read(async p => { empty.push(p); return null; }, 2);
ok('글이 없으면 나머지는 안 읽는다', empty, ['talk/posts']);

console.log(`talk-core 시험 ${n}개 모두 통과`);
