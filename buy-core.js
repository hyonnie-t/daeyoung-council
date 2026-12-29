// 학생회 앱 «물품 요청» 계산만 모은 파일 (2026-12-29). buy.html과 index.html(카드의 수)이 같이 쓴다. 시험: node tools/buy.test.mjs
(function (g) {
  const MAX_ITEMS = 20, MAX_N = 999, URL_MAX = 1000, NAME_MAX = 100, MEMO_MAX = 200;
  const SHOPS = [['쿠팡', /(^|\.)coupang\.com$/], ['G마켓', /(^|\.)gmarket\.co\.kr$/], ['11번가', /(^|\.)11st\.co\.kr$/]];
  // 세 쇼핑몰이 아닌 게 확실한 곳. 나머지 모르는 주소는 앱 공유용 짧은 주소일 수 있어 막지 않고 확인만 시킨다
  const OTHER = /(^|\.)(naver\.com|naver\.me|daum\.net|kakao\.com|google\.com|google\.co\.kr|auction\.co\.kr|ssg\.com|lotteon\.com|aliexpress\.com|temu\.com|daisomall\.co\.kr|oliveyoung\.co\.kr|musinsa\.com|amazon\.com|danawa\.com|youtube\.com|youtu\.be|instagram\.com)$/;

  // 앱 «공유하기»로 복사하면 «쿠팡을 추천합니다! 상품 이름 https://…»처럼 글이 같이 온다. 링크와 나머지 글을 나눈다
  // old: 칸에 이미 있던 링크. 그 뒤에 새 링크를 덧붙였으면 새것을 쓴다
  function split(raw, old) {
    let s = String(raw || '').trim();
    if (old && s !== old && s.includes(old)) { const t = s.replace(old, () => ' ').trim(); if (/https?:\/\//i.test(t)) s = t; }
    const m = /https?:\/\/[^\s<>"'가-힣]+/i.exec(s) || /(?:[a-z0-9-]+\.)+(?:com|co\.kr|kr)\/[^\s<>"'가-힣]*/i.exec(s);
    if (!m) return { url: '', rest: s };
    const url = 'https://' + m[0].replace(/^https?:\/\//i, '');
    const rest = (s.slice(0, m.index) + ' ' + s.slice(m.index + m[0].length)).replace(/쿠팡을 추천합니다!?/g, ' ').replace(/\s+/g, ' ').trim();
    return { url, rest };
  }
  function host(url) { try { return new URL(url).hostname.toLowerCase(); } catch (e) { return ''; } }
  function shop(url) { const h = host(url), s = SHOPS.find(x => x[1].test(h)); return s ? s[0] : ''; }
  // 'ok' | 'empty' | 'bad'(링크가 아님) | 'long' | 'other'(다른 쇼핑몰) | 'home'(상품이 아니라 첫 화면) | 'unsure'(모르는 주소)
  function check(url) {
    if (!url) return 'empty';
    const h = host(url);
    if (!/^https:\/\/[^\s]+$/.test(url) || !h.includes('.')) return 'bad';
    if (url.length > URL_MAX) return 'long';
    if (OTHER.test(h)) return 'other';
    if (!shop(url)) return 'unsure';
    const u = new URL(url);
    return u.pathname === '/' && !u.search ? 'home' : 'ok';
  }
  function count(v) { const n = Number(String(v).trim()); return Number.isInteger(n) && n >= 1 && n <= MAX_N ? n : 0; }

  function list(d) {
    return Object.entries(d || {}).filter(([, v]) => v && typeof v === 'object' && v.items)
      .map(([id, v]) => ({ ...v, id, items: Object.values(v.items).filter(x => x && x.url), st: v.st || 'wait' }))
      .sort((a, b) => (b.at || 0) - (a.at || 0));
  }
  // 내용(물품·쓸 곳)이 같은가 — 이미 보낸 것인지, 학생이 그 사이 고쳤는지 볼 때
  function same(a, b) {
    const k = r => JSON.stringify([r.memo || '', Object.values(r.items || {}).map(x => [x.url, Number(x.n), x.name || ''])]);
    return k(a) === k(b);
  }
  const waiting = rs => rs.filter(r => r.st === 'wait');
  // 복사용 글: 품의·장바구니에 그대로 옮길 수 있게 이름 / 개수 / 링크
  function text(rs) {
    return rs.map(r => '[' + r.dept + ' ' + r.by + ']' + (r.memo ? ' ' + r.memo : '') + '\n' +
      r.items.map((x, i) => (i + 1) + '. ' + (x.name || shop(x.url) || '물품') + ' / ' + x.n + '개\n' + x.url).join('\n')).join('\n\n');
  }
  g.BUY = { MAX_ITEMS, MAX_N, URL_MAX, NAME_MAX, MEMO_MAX, QUERY: 'orderBy="at"&limitToLast=100', split, shop, check, count, list, same, waiting, text };
})(typeof window !== 'undefined' ? window : globalThis);
