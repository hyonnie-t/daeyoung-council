// buy-core.js 계산 시험(2026-12-29). 네트워크 없이: node tools/buy.test.mjs — 이름은 모두 가짜
import '../buy-core.js';
import assert from 'node:assert/strict';
const B = globalThis.BUY; let n = 0;
const ok = (w, a, b) => { assert.deepEqual(a, b, w); n++; };
ok('공유 글에서 링크·이름', B.split('쿠팡을 추천합니다!\n풍선 100개입\nhttps://link.coupang.com/a/abc'), { url: 'https://link.coupang.com/a/abc', rest: '풍선 100개입' });
ok('한 줄로 붙은 공유 글', B.split('쿠팡을 추천합니다!풍선https://link.coupang.com/a/abc'), { url: 'https://link.coupang.com/a/abc', rest: '풍선' });
ok('http는 https로', B.split('http://item.gmarket.co.kr/Item?goodscode=1').url, 'https://item.gmarket.co.kr/Item?goodscode=1');
ok('https 없이', B.split('www.11st.co.kr/products/1').url, 'https://www.11st.co.kr/products/1');
ok('링크 없음', B.split('풍선'), { url: '', rest: '풍선' });
ok('쇼핑몰', ['https://www.coupang.com/vp/products/1', 'https://m.gmarket.co.kr/x', 'https://www.11st.co.kr/products/1', 'https://coupang.com.evil.kr/a'].map(B.shop), ['쿠팡', 'G마켓', '11번가', '']);
ok('검사', ['', 'https://www.coupang.com/vp/products/1', 'https://www.coupang.com/', 'https://smartstore.naver.com/a/1', 'https://coupa.ng/abc', 'javascript:alert(1)', 'https://www.coupang.com/' + 'a'.repeat(1000)].map(B.check), ['empty', 'ok', 'home', 'other', 'unsure', 'bad', 'long']);
ok('개수', ['3', ' 12 ', '0', '-1', '1.5', '', '1000', 'abc'].map(B.count), [3, 12, 0, 0, 0, 0, 0, 0]);
const d = {
  a: { by: '가', dept: '알림부', at: 1, items: [{ url: 'https://www.coupang.com/vp/products/1', n: 2, name: '풍선' }] },
  b: { by: '나', dept: '회장단', at: 2, st: 'done', items: { 0: { url: 'https://m.gmarket.co.kr/x', n: 1 } } }, c: null, e: { by: '다' },
};
const rs = B.list(d);
ok('새 요청이 위, 깨진 줄은 뺌', rs.map(r => r.id), ['b', 'a']);
ok('기다리는 것만', B.waiting(rs).map(r => r.id), ['a']);
ok('덧붙인 새 링크', B.split('https://link.coupang.com/a/A 둘째 https://link.coupang.com/a/B', 'https://link.coupang.com/a/A'), { url: 'https://link.coupang.com/a/B', rest: '둘째' });
ok('빈칸 없이 덧붙임', B.split('https://link.coupang.com/a/Ahttps://link.coupang.com/a/B', 'https://link.coupang.com/a/A').url, 'https://link.coupang.com/a/B');
ok('그대로면 그대로', B.split('https://link.coupang.com/a/A', 'https://link.coupang.com/a/A').url, 'https://link.coupang.com/a/A');
ok('같은 내용', [B.same(d.a, { ...d.a, memo: null, at: 9 }), B.same(d.a, { ...d.a, items: [{ ...d.a.items[0], n: 3 }] })], [true, false]);
ok('빈 서버', B.list(null), []);
ok('복사 글', B.text(B.waiting(rs)), '[알림부 가]\n1. 풍선 / 2개\nhttps://www.coupang.com/vp/products/1');
console.log('통과 ' + n);
