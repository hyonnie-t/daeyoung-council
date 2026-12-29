// 학생회 호출판 계산(call.html과 시험 tools/call.test.mjs가 같이 쓴다). 화면·저장은 없다.
// 시각은 모두 한국 시간(KST)이고 기기 시간대와 상관없다.
(function(root){
  const KST=9*3600000,MIN=60000;
  // 시정표: 시간표 앱(timetable) app.js DEFAULT_PERIODS · engine/progress-engine.js PERIOD_OVERRIDES와 같은 값.
  // 바뀌면 여기만 고친다(교실 PC는 다시 설치하지 않아도 된다)
  const BASE=['09:00-09:45','09:55-10:40','10:50-11:35','11:45-12:30','13:20-14:05','14:15-15:00','15:10-15:55'];
  const S40=['09:00-09:40','09:50-10:30','10:40-11:20','11:30-12:10','13:00-13:40','13:50-14:30','14:40-15:20'];
  const S35=['09:00-09:35','09:45-10:20','10:30-11:05','11:15-11:50','12:00-12:35','13:25-14:00','14:10-14:45'];
  const DAYS={};
  for(const d of ['21','22','23','24','28','29','30','31'])DAYS['2026-12-'+d]=S40;
  for(const d of ['04','05','06','07'])DAYS['2027-01-'+d]=S35;
  const SIX=[1,3,5]; // 월·수·금은 6교시까지
  const pad=n=>String(n).padStart(2,'0');
  const kst=ms=>new Date(ms+KST);
  const dateOf=ms=>{const d=kst(ms);return d.getUTCFullYear()+'-'+pad(d.getUTCMonth()+1)+'-'+pad(d.getUTCDate());};
  const hm=ms=>{const d=kst(ms);return pad(d.getUTCHours())+':'+pad(d.getUTCMinutes());};
  const at=(date,t)=>Date.parse(date+'T'+t+':00+09:00');
  function periods(date){
    const w=new Date(date+'T00:00:00Z').getUTCDay();
    if(w===0||w===6)return [];
    const p=DAYS[date]||BASE;
    return SIX.includes(w)?p.slice(0,6):p;
  }
  // 쉬는 시간(점심 포함): 교시와 교시 사이만. 1교시 전과 마지막 교시 뒤는 넣지 않는다
  function breaks(date){
    const p=periods(date),out=[];
    for(let i=0;i+1<p.length;i++){
      const from=at(date,p[i].split('-')[1]),until=at(date,p[i+1].split('-')[0]);
      out.push({n:i+1,from,until,lunch:until-from>=20*MIN});
    }
    return out;
  }
  // 지금 보내면 뜰 쉬는 시간. 끝나기까지 1분이 안 남았으면 다음 쉬는 시간. 오늘 남은 게 없으면 null
  const slot=now=>breaks(dateOf(now)).find(b=>b.until-now>=MIN)||null;
  const slotName=b=>b.lunch?'점심시간':b.n+'교시 뒤 쉬는 시간';
  // «학생회실로», «1층으로»: 받침이 없거나 ㄹ이면 «로». 한글로 끝나지 않으면 «(으)로»
  function ro(s){
    const c=s.charCodeAt(s.length-1)-0xAC00;
    if(!(c>=0&&c<11172))return s+'(으)로';
    const j=c%28;
    return s+(j===0||j===8?'로':'으로');
  }
  const who=depts=>depts.includes('전체')?'학생회 임원 모두':depts.join(' · ');
  // 보낸 호출의 지금 상태: shown(뜬 교실 있음) | wait | live(떠야 하는데 아직) | miss(지나감)
  function state(call,seen,now){
    if(seen&&Object.keys(seen).length)return 'shown';
    return now<call.from?'wait':now<call.until?'live':'miss';
  }
  const api={dateOf,hm,at,periods,breaks,slot,slotName,ro,who,state};
  if(typeof module!=='undefined'&&module.exports)module.exports=api;else root.CALL=api;
})(typeof window!=='undefined'?window:globalThis);
