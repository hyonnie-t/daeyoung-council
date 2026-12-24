// 학생회 앱 «소통» 계산만 모은 파일 (2026-12-25). talk.html과 index.html(들어가는 카드의 안 읽은 수)이 같이 쓴다.
// 화면·저장은 여기 두지 않는다 — 같은 기준을 두 곳에서 따로 계산하지 않으려고 뺐다. 시험: node tools/talk.test.mjs
(function (g) {
  const ALL = '전체';       // 모두가 쓰는 방 이름
  const TEACHER = '선생님'; // DB 규칙이 admins에게만 허락하는 이름·부서
  const TEXT_MAX = 500, REPLY_MAX = 300;
  const list = o => Object.entries(o || {}).filter(([, v]) => v && typeof v === 'object').map(([id, v]) => ({ ...v, id }));
  const byAt = (a, b) => (a.at || 0) - (b.at || 0);

  // 글 하나가 보이는 방: 쓴 방 + (받는 부서를 고른 요청·질문이면) 그 부서 방
  function roomsOf(p) { return (p.kind === 'req' || p.kind === 'ask') && p.to && p.to !== p.room ? [p.room, p.to] : [p.room]; }
  function inRoom(p, room) { return roomsOf(p).includes(room); }

  // 다른 부서 방에 쓰기. false면 읽기만(부탁은 «요청»으로) — 효니가 «모두 쓰기»를 고르면 g.TALK의 othersWrite만 true로.
  // 화면에서만 막는다: 이름·부서를 고르기만 하는 구조라 DB 규칙으로는 부서를 확인할 수 없다(2027 비밀번호 로그인 뒤 다시 볼 것)
  function canWrite(room, me) { return !!me.teacher || g.TALK.othersWrite || room === ALL || room === me.dept; }
  // 답글: 글이 보이는 방 가운데 쓸 수 있는 방이 있거나(요청은 받는 부서도) 내가 쓴 글
  function canReply(p, me) { return p.by === me.name || roomsOf(p).some(r => canWrite(r, me)); }

  // 서버에서 읽은 것({posts,replies,acks,status})을 글 목록으로 묶는다. 새 글이 위로
  function threads(d) {
    return list(d.posts).map(p => {
      const s = (d.status || {})[p.id] || {};
      return {
        ...p,
        replies: list((d.replies || {})[p.id]).sort(byAt),
        acks: Object.entries((d.acks || {})[p.id] || {}).map(([name, v]) => ({ ...v, name })).sort(byAt),
        st: s.st || 'wait', stBy: s.by || '',
      };
    }).sort((a, b) => byAt(b, a));
  }

  // 남이 쓴 글·답글 가운데 가장 늦은 시각. 가린 글·지운 글은 새 글로 치지 않는다
  function newestByOthers(t, me) {
    const on = x => x.by !== me && !x.hidden && !x.gone;
    return Math.max(0, on(t) ? t.at || 0 : 0, ...t.replies.filter(on).map(r => r.at || 0));
  }
  // 두 방에 보이는 글(요청)은 어느 한쪽에서 봤으면 본 것
  function isUnread(t, me, seen) {
    if (t.hidden) return false;
    return newestByOthers(t, me) > Math.max(0, ...roomsOf(t).map(r => +((seen || {})[r]) || 0));
  }
  function unreadIn(ts, room, me, seen) { return ts.filter(t => inRoom(t, room) && isUnread(t, me, seen)).length; }
  // 첫 화면 배지: 전체 + 내 부서 + 내가 쓴 글에 달린 답글
  function badge(ts, me, dept, seen) {
    return ts.filter(t => (inRoom(t, ALL) || inRoom(t, dept) || t.by === me) && isUnread(t, me, seen)).length;
  }
  // 우리 부서가 받았는데 아직 안 끝난 요청
  function openReqs(ts, dept) { return ts.filter(t => t.kind === 'req' && t.to === dept && t.st !== 'done' && !t.hidden && !t.gone); }
  // 방 목록에 보일 마지막 말(글이나 답글). 가린 것·지운 것은 뺀다
  function latest(ts, room) {
    const on = x => !x.hidden && !x.gone;
    return ts.filter(t => inRoom(t, room) && on(t)).flatMap(t => [t, ...t.replies.filter(on)]).sort(byAt).pop() || null;
  }
  // 방을 봤을 때 남길 시각. 글의 서버 시각만 쓴다 — 폰 시계가 틀려도 안 읽은 수가 안 어긋나게
  function seenMark(ts, room) {
    return Math.max(0, ...ts.filter(t => inRoom(t, room)).flatMap(t => [t.at || 0, ...t.replies.map(r => r.at || 0)]));
  }

  // 한 번에 읽는 양을 묶는다: 최근 글 n개만 읽고, 답글·확인·상태는 그 글들 것부터 읽는다(글 번호는 서버가 시간순으로 만든다)
  // get(경로, 쿼리) → 값. me를 주면 그 사람의 «본 시각»도 읽는다
  async function read(get, n, me) {
    // 글은 번호가 아니라 서버 시각(at, 규칙이 강제) 순으로 — 지어낸 번호로 진짜 글을 밀어내지 못하게
    const posts = await get('talk/posts', 'orderBy="at"&limitToLast=' + n) || {};
    const from = Object.keys(posts).sort()[0];
    const part = p => from ? get('talk/' + p, 'orderBy="$key"&startAt=' + JSON.stringify(from)) : null;
    const [replies, acks, status, seen] = await Promise.all([part('replies'), part('acks'), part('status'),
      me ? get('talk/seen/' + encodeURIComponent(me)) : null]);
    return { posts, replies: replies || {}, acks: acks || {}, status: status || {}, seen: seen || {}, more: Object.keys(posts).length >= n };
  }

  g.TALK = { othersWrite: false, canWrite, canReply, ALL, TEACHER, TEXT_MAX, REPLY_MAX, roomsOf, inRoom, threads, isUnread, unreadIn, badge, openReqs, latest, seenMark, read };
})(typeof window !== 'undefined' ? window : globalThis);
