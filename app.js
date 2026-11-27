/* 블록타운 프로토타입 — 서버 없이 브라우저(localStorage)에 저장되는 시연용 버전 */
const KEY = "bt_v2", ME = "bt_me";
let db = load();
function load() {
  try { const d = JSON.parse(localStorage.getItem(KEY)); if (d && d.products) return d; } catch (e) {}
  return JSON.parse(JSON.stringify(SEED));
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(db)); } catch (e) {} }
let meMem = null;
function getMe() { try { return localStorage.getItem(ME); } catch (e) { return meMem; } }
function setMe(v) { meMem = v; try { v == null ? localStorage.removeItem(ME) : localStorage.setItem(ME, v); } catch (e) {} }
save();

/* ---------- 도구 ---------- */
const $ = s => document.querySelector(s);
const app = $("#app");
const esc = s => String(s ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const fmt = n => Math.round(n || 0).toLocaleString("ko-KR");
function won(n) {
  n = Math.round(n || 0);
  if (n >= 1e8) { const e = Math.floor(n / 1e8), m = Math.round((n % 1e8) / 1e4); return e + "억" + (m ? " " + fmt(m) + "만" : "") + "원"; }
  if (n >= 1e4) return fmt(n / 1e4) + "만원";
  return fmt(n) + "원";
}
const today = () => new Date().toISOString().slice(0, 10);
const pct = (a, b) => b ? Math.min(100, Math.round(a / b * 1000) / 10) : 0;
const me = () => db.users.find(u => u.email === getMe());
const prod = id => db.products.find(p => p.id === +id);
const STATUS = { open: ["모집중", "b-open"], soon: ["모집예정", "b-soon"], closed: ["모집완료", "b-closed"], run: ["운용중", "b-run"], done: ["상환완료", "b-done"] };
const badge = s => `<span class="badge ${STATUS[s][1]}">${STATUS[s][0]}</span>`;
const TYPES = { normal: "일반 개인투자자", qualified: "소득적격 투자자", pro: "전문·법인 투자자", admin: "관리자" };
const LIMIT = { normal: [Infinity, Infinity], qualified: [Infinity, Infinity], pro: [Infinity, Infinity], admin: [Infinity, Infinity] }; // 벤처투자(CB)는 투자자 유형별 한도 없음
const TAX = 0.154;
function toast(t) { const el = $("#toast"); el.textContent = t; el.hidden = false; clearTimeout(toast.t); toast.t = setTimeout(() => el.hidden = true, 2400); }
function ask(msg, ok, label = "확인") { openModal(`<h2>확인</h2><p>${msg}</p><div style="display:flex;gap:8px"><button class="btn pri" id="askOk">${label}</button><button class="btn" onclick="closeModal()">취소</button></div>`); $("#askOk").onclick = () => { closeModal(); ok(); }; }
function openModal(html) { $("#modalBody").innerHTML = html; $("#modal").hidden = false; }
function closeModal() { $("#modal").hidden = true; }
$("#modal").addEventListener("click", e => { if (e.target.id === "modal") closeModal(); });
$("#menuBtn").onclick = () => $("#gnb").classList.toggle("open");
function daysLeft(d) { return Math.ceil((new Date(d + "T18:00:00") - new Date()) / 864e5); }
function addMonths(d, m) { const x = new Date(d); x.setMonth(x.getMonth() + m); return x.toISOString().slice(0, 10); }
/* 소득공제 (조세특례제한법 제16조: 3천만원 이하 100%, 3천~5천 70%, 5천 초과 30%, 종합소득 50% 한도) */
const MIN_INVEST = 5000000;
const BRACKETS = [[1400e4, .06], [5000e4, .15], [8800e4, .24], [1.5e8, .35], [3e8, .38], [5e8, .40], [1e9, .42], [Infinity, .45]];
function incomeTax(x) { let t = 0, prev = 0; for (const [lim, r] of BRACKETS) { if (x > prev) t += (Math.min(x, lim) - prev) * r; prev = lim; } return t * 1.1; } // 지방소득세 10% 포함
function marginal(x) { for (const [lim, r] of BRACKETS) if (x <= lim) return r * 1.1; return .495; }
function deduction(inv, income) {
  const raw = Math.min(inv, 3e7) + Math.max(0, Math.min(inv, 5e7) - 3e7) * .7 + Math.max(0, inv - 5e7) * .3;
  const ded = Math.min(raw, income * .5), refund = Math.max(0, incomeTax(income) - incomeTax(income - ded));
  return { raw, ded, capped: raw > ded, refund, real: inv - refund, rate: inv ? refund / inv * 100 : 0 };
}
function profit(amount, rate, months) { const gross = amount * rate / 100 * months / 12, tax = Math.floor(gross * TAX / 10) * 10; return { gross, tax, net: gross - tax }; }
function myInvested(email, pid) { return db.invests.filter(i => i.email === email && i.status !== "cancel" && (pid == null || i.productId === pid)).reduce((s, i) => s + i.amount, 0); }
function myActive(email) { return db.invests.filter(i => i.email === email && i.status !== "cancel" && ["open", "closed", "run"].includes(prod(i.productId)?.status)).reduce((s, i) => s + i.amount, 0); }
function pageHead(t, s) { return `<section class="page-h"><div class="wrap"><h1>${t}</h1>${s ? `<p>${s}</p>` : ""}</div></section>`; }
function stats() {
  const P = db.products.filter(p => p.status !== "soon");
  return {
    raised: P.reduce((s, p) => s + p.raised, 0),
    count: db.products.length,
    active: db.products.filter(p => ["open", "closed", "run"].includes(p.status)).length,
    done: db.products.filter(p => p.status === "done").length,
    investors: db.products.reduce((s, p) => s + p.investors, 0),
    avgRate: P.length ? P.reduce((s, p) => s + (p.realized || p.rate), 0) / P.length : 0,
    avgWin: P.length ? P.reduce((s, p) => s + p.winBid / p.appraisal, 0) / P.length * 100 : 0
  };
}

/* ---------- 머리글 ---------- */
function renderTop() {
  const u = me();
  $("#topUser").innerHTML = u
    ? `<a class="btn sm hide-m" href="#my-home">${esc(u.name)}님 · ${won(u.deposit)}</a>${u.type === "admin" ? `<a class="btn sm" href="#admin-home">관리자</a>` : ""}<button class="btn sm" onclick="logout()">로그아웃</button>`
    : `<a class="btn sm" href="#login">로그인</a><a class="btn sm pri" href="#join">회원가입</a>`;
  const n = db.posts.filter(p => p.board === "notice").sort((a, b) => b.date.localeCompare(a.date))[0];
  $("#ticker").innerHTML = n ? `<a href="#post-${n.id}"><b>NOTICE</b>${esc(n.title)} · ${n.date}</a>` : "";
  document.querySelectorAll(".gnb a").forEach(a => a.classList.toggle("on", location.hash.startsWith(a.getAttribute("href"))));
}
function logout() { setMe(null); toast("로그아웃 되었습니다"); location.hash = "#home"; renderTop(); }

/* ---------- 상품 카드 ---------- */
function pcard(p) {
  const liked = db.likes.includes((me()?.email || "") + ":" + p.id);
  const d = daysLeft(p.close);
  return `<article class="pcard">
    <a href="#product-${p.id}" class="pimg" style="background:linear-gradient(160deg,${p.color}cc,#0b1f4d)">
      <span style="position:absolute;top:12px;left:12px;display:flex;gap:6px">${badge(p.status)}${p.venture ? '<span class="badge" style="background:#fff;color:var(--navy)">소득공제</span>' : ""}${p.sample ? '<span class="sample">샘플</span>' : ""}</span>
      ${p.no} · ${esc(p.type)}
    </a>
    <button class="heart ${liked ? "on" : ""}" onclick="toggleLike(${p.id},this)" aria-label="관심상품">♥</button>
    <div class="pbody">
      <h3><a href="#product-${p.id}">${esc(p.title)}</a></h3>
      <div class="muted" style="font-size:13px">${esc(p.region)} · 감정가 ${won(p.appraisal)}</div>
      <div class="kv"><div><div class="k">${p.status === "done" ? "실현 수익률" : "예상 수익률"}</div><div class="v hi">연 ${p.realized || p.rate}%</div></div>
        <div><div class="k">투자기간</div><div class="v">${p.months}개월</div></div>
        <div><div class="k">낙찰가율</div><div class="v">${(p.winBid / p.appraisal * 100).toFixed(1)}%</div></div></div>
      <div class="bar"><i style="width:${pct(p.raised, p.target)}%"></i></div>
      <div class="bar-t"><span><b style="color:var(--ink)">${pct(p.raised, p.target)}%</b> · ${won(p.raised)}</span><span>목표 ${won(p.target)}</span></div>
      <div class="muted" style="font-size:13px">${p.status === "open" ? `마감까지 <b style="color:var(--red)">D-${Math.max(0, d)}</b>` : p.status === "soon" ? `${p.open} 오픈 예정` : `${p.open} ~ ${p.close}`}</div>
    </div></article>`;
}
function toggleLike(id, btn) {
  const u = me(); if (!u) return needLogin();
  const k = u.email + ":" + id, i = db.likes.indexOf(k);
  i < 0 ? db.likes.push(k) : db.likes.splice(i, 1); save();
  btn.classList.toggle("on", i < 0); toast(i < 0 ? "관심상품에 담았습니다" : "관심상품에서 뺐습니다");
}
function needLogin() { openModal(`<h2>로그인이 필요합니다</h2><p class="muted">투자·관심상품·알림 신청은 로그인 후 이용할 수 있습니다.</p><div style="display:flex;gap:8px"><a class="btn pri" href="#login" onclick="closeModal()">로그인</a><a class="btn" href="#join" onclick="closeModal()">회원가입</a></div>`); }

/* ---------- 홈 ---------- */
function home() {
  const s = stats();
  const order = { open: 0, run: 1, closed: 1, soon: 2, done: 3 };
  const list = db.products.slice().sort((a, b) => order[a.status] - order[b.status]).slice(0, 3);
  const posts = db.posts.slice().sort((a, b) => b.date.localeCompare(a.date));
  app.innerHTML = `
  <section class="hero"><div class="wrap hero-grid">
    <div><span class="badge" style="background:#ffffff22;color:#fff">벤처기업 확인 (주)업타운 · 부동산 경매 조각투자</span>
      <h1>세금은 돌려받고,<br>수익은 실물 부동산에서</h1>
      <p>경매로 싸게 낙찰받은 실물 부동산에 500만원부터 투자하세요. 요건을 갖추면 투자금 3,000만원 이하분은 <b style="color:#fff">100% 소득공제</b>, 운영·매각 성과는 성과보수로 나눠 받습니다.</p>
      <div class="cta"><a class="btn pri lg" href="#calc">내 환급액 계산하기</a><a class="btn lg" href="#venture">벤처투자 구조 보기</a></div></div>
    <div class="hero-card">${(() => { const p = db.products.find(x => x.status === "open") || db.products[0]; return `
      <div class="k">대표 상품 ${badge(p.status)}</div><h3 style="margin:6px 0 14px">${p.no} ${esc(p.title)}</h3>
      <div class="grid g2"><div><div class="k">예상 수익률</div><div class="v">연 ${p.rate}%</div></div><div><div class="k">낙찰가율</div><div class="v">${(p.winBid / p.appraisal * 100).toFixed(1)}%</div></div></div>
      <div class="bar" style="margin:16px 0 6px;background:#ffffff22"><i style="width:${pct(p.raised, p.target)}%"></i></div>
      <div class="k">${pct(p.raised, p.target)}% 모집 · 목표 ${won(p.target)}</div>
      <a class="btn pri block" style="margin-top:16px" href="#product-${p.id}">자세히 보기</a>`; })()}</div>
  </div></section>
  <div class="wrap"><div class="stats">
    <div class="stat"><div class="k">누적 모집금액</div><div class="v num">${won(s.raised)}</div></div>
    <div class="stat"><div class="k">진행 상품</div><div class="v">${s.active}<small>건</small></div></div>
    <div class="stat"><div class="k">상환 완료</div><div class="v">${s.done}<small>건</small></div></div>
    <div class="stat"><div class="k">소득공제율</div><div class="v">최대 100<small>%</small></div></div>
    <div class="stat"><div class="k">부실 발생</div><div class="v">${db.products.filter(p => p.loss).length}<small>건</small></div></div>
  </div><p class="muted" style="font-size:12px;text-align:right">※ 샘플 상품 포함 수치입니다. ${today()} 기준</p></div>

  <section class="sec"><div class="wrap">
    <div class="sec-h"><div><h2>투자상품</h2><p>낙찰이 끝난 물건만 펀딩합니다</p></div><a class="btn" href="#products">전체보기 →</a></div>
    <div class="grid g3">${list.map(pcard).join("")}</div>
  </div></section>

  <section class="sec gray"><div class="wrap">
    <div class="sec-h"><div><h2>블록타운 투자가 다른 이유</h2></div></div>
    <div class="grid g4">
      <div class="feat"><div class="ic">💰</div><h3>강력한 소득공제</h3><p>벤처기업 (주)업타운 투자로 조세특례제한법 제16조 소득공제. 3,000만원 이하분은 100% 공제되어, 요건을 갖추면 연말정산·종합소득세에서 세금을 돌려받을 수 있습니다.</p><a class="btn sm" href="#calc">환급액 계산</a></div>
      <div class="feat"><div class="ic">🏢</div><h3>낙찰 완료된 실물 자산</h3><p>입찰 전이 아니라 낙찰이 끝난 부동산만 모집합니다. 무엇에 투자하는지 주소·감정가·낙찰가까지 공개합니다.</p><a class="btn sm" href="#venture">구조 보기</a></div>
      <div class="feat"><div class="ic">📈</div><h3>운영·매각 수익 공유</h3><p>이익이 나면 반기별 당기순이익의 50%, 매각 이익의 20~70%를 투자지분 비율대로 성과보수로 나눠 드립니다. 이익이 없으면 성과보수도 없습니다.</p><a class="btn sm" href="#venture">배분 기준 보기</a></div>
      <div class="feat"><div class="ic">📊</div><h3>진행 상황 실시간 공개</h3><p>낙찰·잔금·등기·임대·매각까지 모든 단계를 상품 페이지 타임라인과 투자공시로 공개합니다.</p><a class="btn sm" href="#disclosure">투자공시 보기</a></div>
    </div>
  </div></section>

  <section class="sec"><div class="wrap">
    <div class="sec-h"><div><h2>소득공제 계산기</h2><p>연 소득과 투자금을 넣으면 돌려받는 세금을 보여 드립니다</p></div><a class="btn" href="#calc">절세표·회전 시뮬레이션 →</a></div>
    ${calcBox()}
  </div></section>

  <section class="sec gray"><div class="wrap">
    <div class="sec-h"><div><h2>이렇게 진행됩니다</h2></div></div>
    <div class="flow">
      <div class="n">경매 물건 발굴<small>권리분석·현장조사</small></div><span class="ar">→</span>
      <div class="n">낙찰<small>매각허가결정</small></div><span class="ar">→</span>
      <div class="n">벤처투자 펀딩<small>500만원부터 · 소득공제</small></div><span class="ar">→</span>
      <div class="n">소유권 이전<small>등기·운영 준비</small></div><span class="ar">→</span>
      <div class="n">임대·매각<small>수익 실현</small></div><span class="ar">→</span>
      <div class="n">만기 상환<small>원금 상환 + 성과보수</small></div>
    </div>
  </div></section>

  <section class="sec"><div class="wrap grid g2">
    <div><div class="sec-h"><h2>공지사항</h2><a href="#board-notice" class="muted">더보기 +</a></div>${posts.filter(p => p.board === "notice").slice(0, 5).map(rowPost).join("")}</div>
    <div><div class="sec-h"><h2>블록타운 컬럼</h2><a href="#board-column" class="muted">더보기 +</a></div>${posts.filter(p => p.board === "column").slice(0, 5).map(rowPost).join("")}</div>
  </div></section>

  <section class="sec" style="padding-top:0"><div class="wrap"><div class="card" style="display:flex;justify-content:space-between;align-items:center;gap:20px;flex-wrap:wrap;background:var(--navy);color:#fff;border:0;padding:32px">
    <div><h2 style="margin:0">블록타운에 물어보세요</h2><p style="color:#c9d3f5;margin:6px 0 0">궁금한 점은 FAQ에서 먼저 확인하시고, 없으면 1:1 문의를 남겨 주세요.</p></div>
    <div style="display:flex;gap:8px"><a class="btn" href="#faq">FAQ</a><a class="btn pri" href="#qna">1:1 문의</a></div></div></div></section>`;
  bindCalc();
}
function rowPost(p) { return `<a class="list-row" href="#post-${p.id}"><b>${esc(p.title)}</b><span class="muted num">${p.date}</span></a>`; }

/* ---------- 계산기 ---------- */
function calcBox() {
  return `<div class="calc">
    <div class="card">
      <h3 style="margin-top:0">소득공제 계산기</h3>
      <div class="field"><label>연 소득 (과세표준 기준)</label><div style="display:flex;align-items:center;gap:8px"><input type="number" id="cInc" value="10000" min="0" step="100"><b>만원</b></div><span class="hint" id="cIncT"></span></div>
      <div class="field"><label>투자금액</label><div style="display:flex;align-items:center;gap:8px"><input type="number" id="cAmt" value="3000" min="500" step="100"><b>만원</b></div><span class="hint">최소 500만원 · 소득공제 100% 구간은 3,000만원까지</span></div>
      <div class="chips">${[500, 1000, 3000, 5000].map(v => `<button type="button" class="chip" onclick="$('#cAmt').value=${v};$('#cAmt').oninput()">${fmt(v)}만원</button>`).join("")}</div>
      <div class="field" style="margin-top:14px"><label>예상 성과보수 수익률 (연 %, 선택)</label><input type="number" id="cRate" value="0" step="0.5" min="0" max="40"><span class="hint">기본 이율 0%. 운영·매각 성과에 따라 달라지므로 0으로 두면 세금 환급만 계산합니다</span></div>
    </div>
    <div class="result" id="cOut"></div></div>`;
}
function bindCalc() {
  const f = () => {
    const inc = Math.max(0, +$("#cInc").value) * 1e4, inv = Math.max(0, +$("#cAmt").value) * 1e4, r = Math.max(0, +$("#cRate").value);
    const d = deduction(inv, inc), p = profit(inv, r, 36);
    $("#cIncT").textContent = `${won(inc)} · 적용 세율 ${(marginal(inc) * 100).toFixed(1)}% (지방소득세 포함)`;
    $("#cOut").innerHTML = `<div style="color:#aab8ee">예상 세금 환급액</div><div class="big num">${won(d.refund)}</div>
      <div class="row"><span>투자금액</span><b class="num">${fmt(inv)}원</b></div>
      <div class="row"><span>소득공제 금액</span><b class="num">${fmt(d.ded)}원</b></div>
      ${d.capped ? `<div class="row" style="color:#ffd27a"><span>※ 종합소득 50% 한도로 공제액이 줄었습니다</span><b></b></div>` : ""}
      <div class="row"><span>투자금 대비 환급률</span><b>${d.rate.toFixed(1)}%</b></div>
      <div class="row"><span>실질 투자금 (투자금 − 환급액)</span><b class="num">${fmt(d.real)}원</b></div>
      ${r ? `<div class="row"><span>3년 성과보수 (세후, 예상)</span><b class="num">+${fmt(p.net)}원</b></div><div class="row"><span>환급 + 성과보수 합계</span><b class="num" style="color:#8fb0ff">+${fmt(d.refund + p.net)}원</b></div>` : ""}
      ${inv && inv < MIN_INVEST ? `<p style="color:#ffd27a;margin:8px 0 0">최소 투자금액은 500만원입니다.</p>` : ""}
      <p style="color:#aab8ee;font-size:12px;margin:10px 0 0">※ 조세특례제한법 제16조 기준 추정치입니다. 실제 환급액은 다른 공제·감면, 종합소득금액에 따라 달라지며, 3년 이상 보유해야 공제가 유지됩니다. 정확한 금액은 세무사와 확인하세요.</p>`;
  };
  ["#cInc", "#cAmt", "#cRate"].forEach(s => $(s).oninput = f); f();
}
function calcPage() {
  const rows = [[10e8, "10억원 ~"], [5e8, "5억원 ~"], [3e8, "3억원 ~"], [1.5e8, "1.5억원 ~"], [8800e4, "8,800만원 ~"], [5000e4, "5,000만원 ~"], [1400e4, "1,400만원 ~"]];
  app.innerHTML = pageHead("소득공제 계산기", "벤처투자 소득공제로 돌려받을 수 있는 세금을 미리 계산해 보세요") + `
  <section class="sec"><div class="wrap">${calcBox()}</div></section>
  <section class="sec gray"><div class="wrap grid g2" style="align-items:start">
    <div><h2>소득공제율</h2><div class="tbl-wrap"><table class="tbl"><tr><th>구분</th><th>혜택</th></tr><tr><td>3,000만원 이하</td><td><b>100%</b> 공제</td></tr><tr><td>3,000만 ~ 5,000만원</td><td>70% 공제</td></tr><tr><td>5,000만원 초과</td><td>30% 공제</td></tr><tr><td>공제 한도</td><td>연간 종합소득금액의 50%</td></tr><tr><td>요건</td><td>3년(36개월) 이상 보유</td></tr></table></div>
      <p class="muted" style="font-size:13px">근거: 조세특례제한법 제16조(벤처투자조합 출자 등에 대한 소득공제)</p></div>
    <div><h2>과세표준별 절세 효과 <small class="muted">(1,000만원 투자 시)</small></h2><div class="tbl-wrap"><table class="tbl"><tr><th>과세표준</th><th class="r">세율</th><th class="r">환급액</th><th class="r">환급률</th></tr>
      ${rows.map(([x, l]) => { const inc = x + 1e7, d = deduction(1e7, inc); return `<tr><td>${l}</td><td class="r">${(marginal(inc) * 100).toFixed(1)}%</td><td class="r">${won(d.refund)}</td><td class="r"><b>${d.rate.toFixed(1)}%</b></td></tr>`; }).join("")}</table></div>
      <p class="muted" style="font-size:12px">※ 지방소득세 포함 한계세율 기준 추정치</p></div>
  </div></section>
  <section class="sec"><div class="wrap">${rotation()}</div></section>`;
  bindCalc();
}
function rotation(inc = 5e8) {
  const yrs = [2026, 2027, 2028, 2029, 2030, 2031, 2032], amt = 3e7, d = deduction(amt, inc);
  return `<h2>벤처투자 회전 시뮬레이션 <small class="muted">(매년 3,000만원 · 과세표준 ${won(inc)} 가정)</small></h2>
    <p class="muted">1~3차에 매년 3,000만원씩 투자하고, 4차부터는 3년 만기에 상환받은 원금을 다시 투자(회전)한다고 가정합니다. 이 가정이 맞으면 실제 넣은 돈은 9,000만원이지만 매년 소득공제를 받을 수 있습니다. (만기 상환이 늦어지면 회전 일정도 달라집니다)</p>
    <div class="tbl-wrap"><table class="tbl"><tr><th>구분</th>${yrs.map((y, i) => `<th class="r">${i + 1}차</th>`).join("")}<th class="r">합계</th></tr>
    <tr><td>연도</td>${yrs.map(y => `<td class="r">${y}</td>`).join("")}<td class="r">-</td></tr>
    <tr><td>투자금액</td>${yrs.map((y, i) => `<td class="r" style="${i > 2 ? "background:var(--sky);font-style:italic" : "color:var(--blue);font-weight:700"}">${i > 2 ? "회전" : fmt(amt)}</td>`).join("")}<td class="r"><b>${fmt(amt * 3)}</b></td></tr>
    <tr><td>소득공제율</td>${yrs.map(() => `<td class="r">100%</td>`).join("")}<td class="r">-</td></tr>
    <tr><td>예상 환급</td>${yrs.map(() => `<td class="r" style="color:var(--red)">${fmt(d.refund)}</td>`).join("")}<td class="r" style="color:var(--red)"><b>${fmt(d.refund * 7)}</b></td></tr>
    <tr><td>환급률</td>${yrs.map(() => `<td class="r">${d.rate.toFixed(0)}%</td>`).join("")}<td class="r">-</td></tr></table></div>
    <p class="notice-box" style="margin-top:12px">➕ 이익이 나면 운영수익·매각수익 <b>성과보수 α</b>가 더해집니다. ※ 소득공제 제도는 법 개정에 따라 바뀔 수 있고, 회전 투자 시점마다 벤처기업 인증이 유효해야 합니다.</p>`;
}

/* ---------- 상품 목록 ---------- */
let filter = "all", sort = "new";
function products() {
  const F = { all: "전체", open: "모집중", soon: "모집예정", run: "운용중", done: "상환완료" };
  let L = db.products.filter(p => filter === "all" || p.status === filter || (filter === "run" && p.status === "closed"));
  L.sort(sort === "rate" ? (a, b) => b.rate - a.rate : sort === "win" ? (a, b) => a.winBid / a.appraisal - b.winBid / b.appraisal : (a, b) => b.open.localeCompare(a.open));
  app.innerHTML = pageHead("투자상품", "낙찰 완료된 실물 부동산에 500만원부터 투자하고 소득공제까지 받으세요") + `
  <section class="sec"><div class="wrap">
    <div class="sec-h"><div class="chips">${Object.entries(F).map(([k, v]) => `<button class="chip ${filter === k ? "on" : ""}" onclick="filter='${k}';products()">${v} ${db.products.filter(p => k === "all" || p.status === k || (k === "run" && p.status === "closed")).length}</button>`).join("")}</div>
      <select class="btn" onchange="sort=this.value;products()"><option value="new" ${sort === "new" ? "selected" : ""}>최신순</option><option value="rate" ${sort === "rate" ? "selected" : ""}>수익률 높은순</option><option value="win" ${sort === "win" ? "selected" : ""}>낙찰가율 낮은순</option></select></div>
    ${L.length ? `<div class="grid g3">${L.map(pcard).join("")}</div>` : `<div class="empty">해당 상품이 없습니다</div>`}
  </div></section>`;
}

/* ---------- 상품 상세 ---------- */
function detail(id, tab = "point") {
  const p = prod(id); if (!p) return notFound();
  const u = me(), winR = (p.winBid / p.appraisal * 100).toFixed(1), d = daysLeft(p.close);
  const T = { point: "투자 포인트", rights: "권리분석", money: "자금 사용 계획", timeline: "진행 현황", docs: "공시 서류", risk: "위험 고지" };
  const tdone = x => x[0] <= today();
  const tabHtml = {
    point: `<ul>${p.points.map(x => `<li>${esc(x)}</li>`).join("")}</ul><h3>수익 실현 방법</h3><p>${esc(p.exit)}</p>
      <h3>투자 구조</h3>${p.venture ? `<div class="flow" style="justify-content:flex-start"><div class="n">투자자<small>${p.target / p.blockPrice} Block</small></div><span class="ar">→</span><div class="n">(주)업타운<small>성과연동형 CB</small></div><span class="ar">→</span><div class="n">${esc(p.type)}<small>업타운 소유·운영</small></div><span class="ar">→</span><div class="n">운영·매각 이익<small>50% 성과보수</small></div></div><p class="muted" style="font-size:13px">투자금은 (주)업타운의 전환사채 대금으로 납입됩니다. 부동산에 투자자 명의 담보(근저당) 설정 여부는 상품설명서에서 확인하세요.</p>` : `<div class="flow" style="justify-content:flex-start"><div class="n">투자자<small>${p.target / p.blockPrice} Block</small></div><span class="ar">→</span><div class="n">예치금 계좌<small>분리 보관</small></div><span class="ar">→</span><div class="n">${esc(p.type)}<small>소유권·공동 근저당</small></div><span class="ar">→</span><div class="n">임대·매각<small>수익 배분</small></div></div>`}`,
    rights: `<div class="tbl-wrap"><table class="tbl"><tr><th>사건번호</th><td>${esc(p.caseNo)}</td></tr><tr><th>말소기준권리</th><td>${esc(p.rights.base)}</td></tr><tr><th>임차인 현황</th><td>${esc(p.rights.tenant)}</td></tr><tr><th>인수 권리</th><td>${esc(p.rights.takeover)}</td></tr><tr><th>비고</th><td>${esc(p.rights.note)}</td></tr></table></div><p class="muted" style="font-size:13px">권리분석은 블록타운 협력 경매법무팀 검토 결과이며, 원문 서류는 '공시 서류' 탭에서 확인할 수 있습니다.</p>`,
    money: `<div class="tbl-wrap"><table class="tbl"><tr><th>항목</th><th class="r">금액</th><th class="r">비중</th></tr>${p.costs.map(([k, v]) => `<tr><td>${esc(k)}</td><td class="r num">${fmt(v)}원</td><td class="r">${pct(v, p.target)}%</td></tr>`).join("")}<tr><th>합계 (모집금액)</th><th class="r num">${fmt(p.costs.reduce((s, c) => s + c[1], 0))}원</th><th class="r">100%</th></tr></table></div>`,
    timeline: `<ul class="tl">${p.timeline.map(x => `<li class="${tdone(x) ? "done" : ""}"><div class="d">${x[0]} ${tdone(x) ? "" : "· 예정"}</div><b>${esc(x[1])}</b></li>`).join("")}</ul>`,
    docs: `<div class="tbl-wrap"><table class="tbl">${["상품설명서", "감정평가서", "매각물건명세서", "등기사항전부증명서", "권리분석 보고서", "현장조사 사진"].map(n => `<tr><td>📄 ${n}</td><td class="r"><button class="btn sm" onclick="toast('실제 운영 시 PDF가 연결됩니다')">보기</button></td></tr>`).join("")}</table></div>`,
    risk: `<div class="notice-box"><b>원금 손실 위험</b> — 부동산 가격 하락, 매각 지연, 공실, 명도 지연, 세금·비용 증가 등으로 예상 수익보다 낮거나 원금 손실이 생길 수 있습니다.<br><br><b>유동성 위험</b> — 매각 전까지 중도 해지가 어렵습니다.<br><br><b>일정 위험</b> — 시장 상황에 따라 투자기간 이전 또는 이후에 매각될 수 있습니다.${p.venture ? `<br><br><b>발행회사 신용 위험</b> — 전환사채는 (주)업타운이 갚을 의무를 지는 채권이므로, 회사의 재무 상황이 나빠지면 만기에 원금을 제때 돌려받지 못할 수 있습니다. 예금자보호 대상이 아닙니다.<br><br><b>세제 위험</b> — 소득공제는 3년 보유 등 요건을 지키지 못하거나 벤처 인증·세법이 바뀌면 받지 못하거나 추징될 수 있습니다.` : ""}<br><br>블록타운과 (주)업타운은 투자 원금과 수익을 보장하지 않습니다.</div>`
  };
  const lim = u ? LIMIT[u.type] : null;
  const mine = u ? myInvested(u.email, p.id) : 0;
  app.innerHTML = `<section class="sec" style="padding-top:34px"><div class="wrap">
    <a href="#products" class="muted">← 투자상품 목록</a>
    <div class="detail" style="margin-top:14px"><div>
      <div class="gallery" style="background:linear-gradient(160deg,${p.color},#0b1f4d)">${badge(p.status)} ${p.venture ? '<span class="badge" style="background:#fff;color:var(--navy)">벤처투자 소득공제 대상</span>' : ""} ${p.sample ? '<span class="sample">샘플</span>' : ""}&nbsp; ${p.no}</div>
      <h1 style="font-size:28px">${p.no} ${esc(p.title)}</h1>
      <p class="muted">${esc(p.region)} · ${esc(p.type)} · ${esc(p.caseNo)}</p>
      ${p.est ? `<p class="notice-box">⚠️ ${esc(p.est)}</p>` : ""}
      <div class="info-grid">
        <div class="card"><div class="k">감정가</div><div class="v">${won(p.appraisal)}</div></div>
        <div class="card"><div class="k">낙찰가</div><div class="v">${won(p.winBid)}</div></div>
        <div class="card"><div class="k">낙찰가율</div><div class="v" style="color:var(--blue)">${winR}%</div></div>
        <div class="card"><div class="k">모집금액</div><div class="v">${won(p.target)}</div></div>
        <div class="card"><div class="k">${p.status === "done" ? "실현 수익률" : "예상 수익률"}</div><div class="v" style="color:var(--blue)">연 ${p.realized || p.rate}%</div></div>
        <div class="card"><div class="k">투자기간</div><div class="v">${p.months}개월</div></div>
        <div class="card"><div class="k">1 Block</div><div class="v">${won(p.blockPrice)}</div></div>
        <div class="card"><div class="k">참여 투자자</div><div class="v">${fmt(p.investors)}명</div></div>
      </div>
      <div class="tabs">${Object.entries(T).map(([k, v]) => `<button class="${k === tab ? "on" : ""}" onclick="detail(${p.id},'${k}')">${v}</button>`).join("")}</div>
      <div>${tabHtml[tab]}</div>
    </div>
    <aside class="side"><div class="card" style="box-shadow:var(--shadow)">
      <div style="display:flex;justify-content:space-between"><b>${pct(p.raised, p.target)}% 모집</b><span class="muted">${fmt(p.raised / p.blockPrice)} / ${fmt(p.target / p.blockPrice)} Block</span></div>
      <div class="bar" style="margin:8px 0 14px"><i style="width:${pct(p.raised, p.target)}%"></i></div>
      ${p.status === "open" ? `<div class="muted" style="text-align:center;font-size:13px">펀딩 마감까지</div><div class="count" id="cd"></div><hr style="border:0;border-top:1px solid var(--line);margin:16px 0">
        <div class="field"><label>투자 수량 (1 Block = ${won(p.blockPrice)}${p.venture ? " · 최소 500만원" : ""})</label><div class="qty"><button onclick="qty(-1)">−</button><input id="q" type="number" min="1" value="${p.venture ? 30 : 10}" oninput="qty(0)"><button onclick="qty(1)">+</button></div><span class="hint" id="qAmt"></span></div>
        ${p.venture ? `<div class="field"><label>내 연 소득 (과세표준, 만원)</label><input type="number" id="qInc" value="10000" step="100" oninput="qty(0)"><span class="hint">소득공제 환급액 계산용 · 저장되지 않습니다</span></div>` : ""}
        <div class="result" style="padding:16px;border-radius:12px" id="qOut"></div>
        ${u ? `<p class="muted" style="font-size:13px">예치금 ${won(u.deposit)} · ${TYPES[u.type]}<br>이 상품 한도 ${lim[0] === Infinity ? "제한 없음" : won(lim[0])} (투자함 ${won(mine)})</p>` : ""}
        <label class="check"><input type="checkbox" id="ag1"> 상품설명서와 권리분석 내용을 확인했습니다</label>
        <label class="check"><input type="checkbox" id="ag2"> 원금 손실 가능성 등 위험 고지를 이해했습니다</label>
        <button class="btn pri block lg" onclick="invest(${p.id})">투자하기</button>`
      : p.status === "soon" ? `<p style="text-align:center"><b>${p.open} 10:00 오픈 예정</b></p><button class="btn pri block lg" onclick="alarm(${p.id})">🔔 오픈 알림 신청</button>`
      : `<p style="text-align:center" class="muted">${STATUS[p.status][0]}된 상품입니다.<br>진행 상황은 '진행 현황' 탭에서 확인하세요.</p>`}
      <button class="btn block" style="margin-top:8px" onclick="toggleLike(${p.id},this)">♡ 관심상품</button>
      <button class="btn block" style="margin-top:8px" onclick="navigator.clipboard.writeText(location.href).then(()=>toast('링크를 복사했습니다')).catch(()=>toast('주소창의 링크를 복사해 주세요'))">🔗 공유하기</button>
      <a class="btn block" style="margin-top:8px" href="#qna">💬 이 상품 문의하기</a>
    </div></aside></div></div></section>`;
  window.__p = p;
  if (p.status === "open") {
    qty(0);
    const tick = () => { const ms = new Date(p.close + "T18:00:00") - new Date(); if (!$("#cd")) return clearInterval(detail.t); const s = Math.max(0, ms / 1000 | 0); $("#cd").innerHTML = `<span>${s / 86400 | 0}일</span><span>${(s % 86400) / 3600 | 0}시간</span><span>${(s % 3600) / 60 | 0}분</span><span>${s % 60}초</span>`; };
    clearInterval(detail.t); tick(); detail.t = setInterval(tick, 1000);
  }
  window.__p = p;
}
function qty(d) {
  const p = window.__p, i = $("#q"), max = (p.target - p.raised) / p.blockPrice, min = p.venture ? Math.ceil(MIN_INVEST / p.blockPrice) : 1;
  i.value = Math.max(min, Math.min(max, (+i.value || min) + d));
  const a = i.value * p.blockPrice, r = profit(a, p.rate, p.months);
  $("#qAmt").textContent = `투자금액 ${fmt(a)}원 · 남은 수량 ${fmt(max)} Block`;
  if (p.venture) {
    const t = deduction(a, Math.max(0, +$("#qInc").value) * 1e4);
    $("#qOut").innerHTML = `<div class="row"><span>소득공제 금액</span><b>${fmt(t.ded)}원</b></div><div class="row"><span>예상 세금 환급</span><b style="color:#8fb0ff">+${fmt(t.refund)}원</b></div><div class="row"><span>실질 투자금</span><b>${fmt(t.real)}원</b></div><div class="row"><span>성과보수 (3년, 세후 예상)</span><b>+${fmt(r.net)}원</b></div><div class="row"><span>환급 + 성과보수</span><b style="color:#8fb0ff">+${fmt(t.refund + r.net)}원</b></div>`;
  } else $("#qOut").innerHTML = `<div class="row"><span>세전 예상 수익</span><b>${fmt(r.gross)}원</b></div><div class="row"><span>세금 15.4%</span><b>-${fmt(r.tax)}원</b></div><div class="row"><span>세후 예상 수익</span><b style="color:#8fb0ff">+${fmt(r.net)}원</b></div>`;
}
function invest(id) {
  const u = me(), p = prod(id); if (!u) return needLogin();
  if (u.type === "admin") return toast("관리자 계정은 투자할 수 없습니다");
  if (!$("#ag1").checked || !$("#ag2").checked) return toast("확인 항목 2개에 체크해 주세요");
  const blocks = +$("#q").value, amt = blocks * p.blockPrice, lim = LIMIT[u.type];
  if (p.venture && amt < MIN_INVEST) return toast("최소 투자금액은 500만원입니다");
  if (myInvested(u.email, id) + amt > lim[0]) return openModal(`<h2>투자 한도 초과</h2><p>${TYPES[u.type]}는 한 상품에 최대 ${won(lim[0])}까지 투자할 수 있습니다.<br>지금까지 이 상품에 ${won(myInvested(u.email, id))} 투자하셨습니다.</p><a class="btn" href="#faq" onclick="closeModal()">한도 안내 보기</a>`);
  if (myActive(u.email) + amt > lim[1]) return openModal(`<h2>전체 투자 한도 초과</h2><p>${TYPES[u.type]}의 전체 투자 한도는 ${won(lim[1])}입니다.</p>`);
  if (u.deposit < amt) return openModal(`<h2>예치금이 부족합니다</h2><p>필요 ${won(amt)} / 보유 ${won(u.deposit)}</p><a class="btn pri" href="#my-deposit" onclick="closeModal()">예치금 충전하기</a>`);
  openModal(`<h2>투자 확인</h2><div class="tbl-wrap"><table class="tbl"><tr><th>상품</th><td>${p.no} ${esc(p.title)}</td></tr><tr><th>수량</th><td>${fmt(blocks)} Block</td></tr><tr><th>투자금액</th><td><b>${fmt(amt)}원</b></td></tr><tr><th>예상 수익률</th><td>연 ${p.rate}% (성과보수 · 확정 아님)</td></tr>${p.venture ? `<tr><th>소득공제</th><td>벤처투자 소득공제 대상 · 3년 이상 보유 필요</td></tr>` : ""}<tr><th>투자 후 예치금</th><td>${fmt(u.deposit - amt)}원</td></tr></table></div><p class="muted" style="font-size:13px">펀딩 마감 전까지 마이페이지에서 취소할 수 있습니다. 투자 후 소득공제 확인서는 마이페이지에서 받을 수 있습니다.</p><button class="btn pri block lg" onclick="doInvest(${id},${blocks})">투자 확정</button>`);
}
function doInvest(id, blocks) {
  const u = me(), p = prod(id), amt = blocks * p.blockPrice;
  u.deposit -= amt; p.raised += amt; p.investors += db.invests.some(i => i.email === u.email && i.productId === id && i.status !== "cancel") ? 0 : 1;
  if (p.raised >= p.target) p.status = "closed";
  db.invests.push({ id: Date.now(), email: u.email, productId: id, blocks, amount: amt, date: today(), status: "ok" });
  db.users.find(x => x.email === u.email).history = (u.history || []).concat([{ date: today(), kind: "투자", amount: -amt, memo: p.no }]);
  save(); closeModal(); renderTop(); toast("투자가 완료되었습니다 🎉"); location.hash = "#my-invest";
}
function alarm(id) {
  const u = me(); if (!u) return needLogin();
  const k = u.email + ":" + id;
  if (!db.alarms.includes(k)) { db.alarms.push(k); save(); }
  openModal(`<h2>🔔 알림 신청 완료</h2><p>${prod(id).no} 오픈 전날과 오픈 시각에 알림을 보내 드립니다.<br><span class="muted">(실제 운영 시 카카오 알림톡/문자 연동)</span></p>`);
}

/* ---------- 소개 / 가이드 ---------- */
function about() {
  app.innerHTML = pageHead("블록타운 소개", "누구나 소액으로 부동산 경매에 참여하는 세상") + `
  <section class="sec"><div class="wrap grid g2" style="align-items:center">
    <div><h2>경매의 높은 벽을 낮춥니다</h2><p>부동산 경매는 시세보다 싸게 살 수 있는 좋은 방법이지만, 권리분석·명도·큰 목돈 때문에 일반인이 시작하기 어렵습니다.</p><p>블록타운은 전문 경매법무팀이 물건을 고르고 낙찰까지 끝낸 뒤, 벤처기업 인증을 받은 (주)업타운의 벤처투자(성과연동형 CB)로 연결해, 투자자는 소득공제와 운영·매각 수익을 함께 누릴 수 있습니다.</p></div>
    <div class="grid g2">${[["믿을 수 있는", "낙찰 완료 물건만, 모든 서류 공개"], ["세금까지 아끼는", "500만원부터, 3천만원 이하분 100% 소득공제 (요건 충족 시)"], ["투명한", "진행 단계 실시간 공시"], ["함께 나누는", "임대·매각 수익을 투자 비율대로"]].map(([a, b]) => `<div class="card"><b style="color:var(--blue)">${a}</b><p class="muted" style="margin:6px 0 0">${b}</p></div>`).join("")}</div>
  </div></section>
  <section class="sec gray"><div class="wrap"><h2>주요 연혁</h2><ul class="tl" style="margin-top:20px">
    ${[["2026.11", "통합 투자 플랫폼 리뉴얼 (소득공제 계산기·투자공시·마이페이지)"], ["2026.08", "벤처기업 인증 (벤처투자유형, 벤처기업확인기관)"], ["2025.07", "BLOCK 1호 투자자 공동 근저당권 설정"], ["2025.05", "BLOCK 1호 잔금 납부 및 소유권 이전"], ["2025.04", "BLOCK 1호 펀딩 개시 · 1,900 Block 모집 완료"], ["2025.04", "부동산 경매 조각투자 서비스 오픈"], ["2024.10", "블록타운 컬럼 연재 시작"]].map(([d, t]) => `<li class="done"><div class="d">${d}</div><b>${t}</b></li>`).join("")}
  </ul></div></section>
  <section class="sec"><div class="wrap"><h2>회사 정보</h2><div class="tbl-wrap"><table class="tbl"><tr><th>상호</th><td>(주)업타운</td></tr><tr><th>대표이사</th><td>김용철</td></tr><tr><th>사업자등록번호</th><td>133-81-31947</td></tr><tr><th>이메일</th><td>7710703@naver.com</td></tr></table></div></div></section>`;
}
function guide() {
  app.innerHTML = pageHead("투자 가이드", "처음이어도 5분이면 이해할 수 있어요") + `
  <section class="sec"><div class="wrap"><h2>부동산 경매 조각투자란?</h2><p class="muted">법원 경매로 시세보다 싸게 낙찰받은 부동산을 여러 사람이 Block 단위로 나눠 소유·투자하고, 임대수익과 매각차익을 나눠 받는 투자입니다.</p>
    <div class="flow" style="margin-top:24px"><div class="n">투자자<small>500만원 이상 · 소득공제</small></div><span class="ar">→</span><div class="n">(주)업타운<small>성과연동형 CB 발행</small></div><span class="ar">→</span><div class="n">낙찰 부동산<small>취득·운영</small></div><span class="ar">→</span><div class="n">임대 + 매각<small>수익 발생</small></div><span class="ar">→</span><div class="n">투자 지분 비율대로<small>성과보수 지급</small></div></div></div></section>
  <section class="sec gray"><div class="wrap"><h2>이용 방법</h2><div class="steps" style="margin-top:20px">
    ${[["회원가입", "이메일 가입 후 휴대폰 본인인증"], ["상품 확인", "감정가·낙찰가·권리분석·서류 확인"], ["환급액 계산", "소득공제 계산기로 내 환급액 확인"], ["투자하기", "500만원 이상 · 위험고지 동의 · 투자금 납입"], ["CB 발행·확인서", "기명식 전환사채 발행, 소득공제 확인서 발급"], ["소득공제", "연말정산 또는 5월 종합소득세 신고 때 공제"], ["운용", "반기별 운영수익(당기순이익 50%) 배분"], ["만기·매각", "3년 만기 원금 상환 + 매각 이익 배분"]].map(([a, b]) => `<div class="step"><h3>${a}</h3><p>${b}</p></div>`).join("")}
  </div></div></section>
  <section class="sec"><div class="wrap grid g2">
    <div><h2>투자금액과 소득공제</h2><div class="tbl-wrap"><table class="tbl"><tr><th>구분</th><th>내용</th></tr><tr><td>최소 투자금액</td><td><b>500만원</b> (1 Block = 100만원)</td></tr><tr><td>3,000만원 이하</td><td>100% 소득공제 (권장 투자금액)</td></tr><tr><td>3,000만 ~ 5,000만원</td><td>70% 소득공제</td></tr><tr><td>5,000만원 초과</td><td>30% 소득공제</td></tr><tr><td>보유 의무</td><td>3년(36개월)</td></tr></table></div><p class="muted" style="font-size:12px">※ 조세특례제한법 제16조 기준. 공제 한도는 종합소득금액의 50%입니다.</p></div>
    <div><h2>위험과 블록타운의 대응</h2><div class="tbl-wrap"><table class="tbl"><tr><th>위험</th><th>대응</th></tr><tr><td>권리 하자</td><td>경매법무팀 권리분석, 인수권리 없는 물건만</td></tr><tr><td>명도 지연</td><td>낙찰 후 명도 협의 완료 물건 우선</td></tr><tr><td>가격 하락</td><td>낙찰가율 낮은 물건 선별로 안전마진 확보</td></tr><tr><td>발행회사 위험</td><td>기명식 채권 발행 · 자산·운영 현황 정기 공시 (원금 보장 아님)</td></tr></table></div></div>
  </div></section>
  <section class="sec" style="padding-top:0"><div class="wrap" style="text-align:center"><a class="btn pri lg" href="#products">투자상품 보러 가기</a> <a class="btn lg" href="#calc">수익 계산해 보기</a></div></section>`;
}

/* ---------- 벤처투자·소득공제 구조 ---------- */
function venture() {
  app.innerHTML = pageHead("벤처투자 · 소득공제", "부동산을 경매로 싸게 취득하고, 실물자산을 기반으로 한 성과연동형 벤처투자") + `
  <section class="sec"><div class="wrap grid g2" style="align-items:center">
    <div><span class="badge">벤처기업확인서 보유 · 벤처투자유형</span>
      <h2 style="font-size:30px;margin-top:12px">세금은 돌려받고,<br>수익은 실물 부동산에서 찾는 벤처투자</h2>
      <p>일반 벤처투자는 대부분 무형 기술·R&D·바이오·스타트업처럼 회수가 불확실한 곳에 투자합니다.</p>
      <p><b>(주)업타운 벤처 CB</b>는 22년 경매 노하우로 시세보다 싸게 낙찰받은 <b>실물 부동산을 기초자산</b>으로 운영하고, 만기에는 부동산 처분 등으로 상환 재원을 마련하는 구조입니다.</p>
      <div class="cta" style="display:flex;gap:8px;flex-wrap:wrap"><a class="btn pri lg" href="#calc">내 환급액 계산하기</a><a class="btn lg" href="#products">투자상품 보기</a></div></div>
    <figure class="card" style="margin:0;text-align:center"><img src="img/venture_cert.jpg" alt="(주)업타운 벤처기업확인서" style="max-height:420px;border-radius:8px;cursor:zoom-in" onclick="openModal('<img src=img/venture_cert.jpg style=width:100%>')">
      <figcaption class="muted" style="font-size:13px;margin-top:8px">벤처기업확인서 · 벤처투자유형 · 유효기간 2026.08.12 ~ 2029.08.11 (벤처기업확인기관 발급)</figcaption></figure>
  </div></section>

  <section class="sec gray"><div class="wrap"><h2>투자자 혜택 — 3중 수익 구조</h2>
    <div class="grid g3" style="margin-top:18px">
      <div class="feat"><div class="ic">🧾</div><h3>① 강력한 절세</h3><p>조세특례제한법 제16조 소득공제. 3,000만원 투자 시 과세표준에 따라 연말정산·종합소득세에서 <b>최대 약 1,485만원</b>(최고 세율 49.5% 구간, 요건 충족 시) 환급 가능.</p><table class="tbl"><tr><td>3,000만원 이하</td><td class="r"><b>100%</b></td></tr><tr><td>3,000~5,000만원</td><td class="r">70%</td></tr><tr><td>5,000만원 초과</td><td class="r">30%</td></tr></table><p class="muted" style="font-size:12px;margin-top:8px">한도: 종합소득금액의 50% · 3년 이상 보유</p></div>
      <div class="feat"><div class="ic">🏢</div><h3>② 기초자산 운영 수익</h3><p>투자 기간 동안 <b>반기별</b>로 손익계산서상 당기순이익이 나면 그 <b>50%</b>를 투자지분 비율대로 지급합니다. 이익이 없으면 지급하지 않습니다.</p></div>
      <div class="feat"><div class="ic">📈</div><h3>③ 기초자산 매각 차익</h3><table class="tbl"><tr><td>만기(3년) 내 매각</td><td class="r">매각 이익의 <b>50%</b></td></tr><tr><td>만기에 미매각 · 원금 상환 후 매각</td><td class="r">매각 시점에 <b>20%</b></td></tr><tr><td>만기 연장 후 매각</td><td class="r">매각 이익의 <b>70%</b></td></tr></table></div>
    </div>
    <p class="notice-box" style="margin-top:18px">💡 <b>한 줄 요약</b> — 3,000만원 투자 시 소득이 높은 구간(세율 38.5~49.5%)이라면 세금 환급을 감안한 실질 투자금은 약 1,500~1,850만원 수준으로 낮아지고, 경매로 싸게 취득한 실물자산에서 이익이 나면 운영·매각 성과보수를 함께 받습니다.</p>
  </div></section>

  <section class="sec"><div class="wrap"><h2>상품 개요</h2><div class="tbl-wrap"><table class="tbl">
    <tr><th style="width:180px">상품 종류</th><td>기명식 성과연동형 전환사채(CB) — 회차별 발행</td></tr>
    <tr><th>기초 자산</th><td>경매로 취득한 부동산 및 수익사업 운영 (실물자산 기반)</td></tr>
    <tr><th>기본 이율</th><td>연 0% (매달 고정 이자 없음)</td></tr>
    <tr><th>성과 보수</th><td>손익계산서상 당기순이익의 50%를 투자지분 비례로 지급 + 매각 차익 배분</td></tr>
    <tr><th>만기</th><td>3년 (소득공제 의무 보유기간 36개월)</td></tr>
    <tr><th>최소 투자금액</th><td><b>500만원</b> (1 Block = 100만원)</td></tr>
    <tr><th>세제 혜택</th><td>벤처투자 소득공제 (조세특례제한법 제16조)</td></tr>
    <tr><th>전환권</th><td>회사 성장 시 정해진 가격에 (주)업타운 주식으로 전환 가능</td></tr>
    <tr><th>채권 형태</th><td>기명식 채권 — 회사 사채원부에 투자자 실명이 기재됩니다 (원금 보장 아님)</td></tr>
  </table></div></div></section>

  <section class="sec gray"><div class="wrap"><h2>투자 구조 한눈에 보기</h2>
    <div class="flow" style="margin-top:20px"><div class="n">투자자<small>투자금 납입</small></div><span class="ar">→</span><div class="n">(주)업타운<small>성과연동형 CB 발행</small></div><span class="ar">→</span><div class="n">경매 취득 부동산<small>수익사업 운영</small></div><span class="ar">→</span><div class="n">운영수익(반기) + 매각수익<small>당기순이익 발생</small></div><span class="ar">→</span><div class="n">당기순이익 50%<small>투자지분 비례 지급</small></div><span class="ar">→</span><div class="n">투자자<small>수익 배분</small></div></div>
  </div></section>

  <section class="sec"><div class="wrap">${rotation()}</div></section>

  <section class="sec" style="padding-top:0"><div class="wrap"><div class="notice-box"><b>투자 유의사항</b><br>· 전환사채는 예금자보호 대상이 아니며, 회사 신용·부동산 가격·매각 시기에 따라 원금 손실이 날 수 있습니다. 성과보수와 환급액은 확정 금액이 아닙니다.<br>· 소득공제는 벤처기업 인증이 유효하고 법에서 정한 요건(3년 보유 등)을 충족해야 적용되며, 세법 개정에 따라 바뀔 수 있습니다.<br>· 투자 전 투자설명서와 위험 고지를 반드시 확인하세요.</div></div></section>`;
}

/* ---------- 투자공시 ---------- */
function disclosure() {
  const s = stats(), P = db.products.filter(p => p.status !== "soon"), max = Math.max(...P.map(p => p.target));
  app.innerHTML = pageHead("투자공시", "모든 상품의 모집·운용·상환 현황을 공개합니다") + `
  <section class="sec"><div class="wrap">
    <div class="kpis">${[["누적 모집금액", won(s.raised)], ["누적 투자자", fmt(s.investors) + "명"], ["평균 낙찰가율", s.avgWin.toFixed(1) + "%"], ["부실 발생", db.products.filter(p => p.loss).length + "건"]].map(([k, v]) => `<div class="card"><div class="muted">${k}</div><div class="v">${v}</div></div>`).join("")}</div>
    <h2>상품별 모집금액</h2><div class="chart">${P.map(p => `<div class="c"><b>${won(p.raised)}</b><i style="height:${p.raised / max * 150 + 4}px"></i><span>${p.no}</span></div>`).join("")}</div>
    <h2 style="margin-top:36px">상품별 현황</h2><div class="tbl-wrap"><table class="tbl"><tr><th>상품</th><th>상태</th><th class="r">감정가</th><th class="r">낙찰가</th><th class="r">낙찰가율</th><th class="r">모집금액</th><th class="r">수익률</th><th>기간</th></tr>
    ${db.products.map(p => `<tr><td><a href="#product-${p.id}"><b>${p.no}</b> ${p.sample ? '<span class="sample">샘플</span>' : ""}</a></td><td>${badge(p.status)}</td><td class="r">${won(p.appraisal)}</td><td class="r">${won(p.winBid)}</td><td class="r">${(p.winBid / p.appraisal * 100).toFixed(1)}%</td><td class="r">${won(p.raised)}</td><td class="r">${p.realized ? "실현 " + p.realized : "예상 " + p.rate}%</td><td>${p.open} ~ ${p.close}</td></tr>`).join("")}
    </table></div>
    <h2 style="margin-top:36px">공시 자료</h2><div class="tbl-wrap"><table class="tbl">${["사업보고서 (연간)", "분기 업무보고서", "투자금 예치기관 확인서", "정보보호 인증 현황"].map(n => `<tr><td>📄 ${n}</td><td class="r"><button class="btn sm" onclick="toast('실제 운영 시 파일이 연결됩니다')">보기</button></td></tr>`).join("")}</table></div>
  </div></section>`;
}

/* ---------- 게시판 / FAQ / 문의 ---------- */
function board(b, page = 1, q = "") {
  const name = b === "notice" ? "공지사항" : "블록타운 컬럼";
  let L = db.posts.filter(p => p.board === b && (!q || p.title.includes(q))).sort((a, c) => c.date.localeCompare(a.date));
  const per = 10, pages = Math.max(1, Math.ceil(L.length / per));
  app.innerHTML = pageHead(name, b === "notice" ? "블록타운의 새로운 소식과 상품 진행 상황" : "부동산·경매·투자 이야기") + `
  <section class="sec"><div class="wrap"><div class="sec-h"><span class="muted">총 ${L.length}건</span><form onsubmit="event.preventDefault();board('${b}',1,this.q.value)" style="display:flex;gap:6px"><input name="q" class="btn" placeholder="제목 검색" value="${esc(q)}"><button class="btn">검색</button></form></div>
  ${L.slice((page - 1) * per, page * per).map(rowPost).join("") || '<div class="empty">글이 없습니다</div>'}
  <div class="chips" style="justify-content:center;margin-top:20px">${Array.from({ length: pages }, (_, i) => `<button class="chip ${i + 1 === page ? "on" : ""}" onclick="board('${b}',${i + 1},$('[name=q]').value)">${i + 1}</button>`).join("")}</div></div></section>`;
}
function post(id) {
  const p = db.posts.find(x => x.id === +id); if (!p) return notFound();
  const L = db.posts.filter(x => x.board === p.board).sort((a, b) => b.date.localeCompare(a.date)), i = L.indexOf(p);
  app.innerHTML = `<section class="sec"><div class="wrap article"><a class="muted" href="#board-${p.board}">← ${p.board === "notice" ? "공지사항" : "컬럼"}</a>
    <h1 style="margin-top:14px">${esc(p.title)}</h1><p class="muted">${p.date} · 블록타운 운영팀</p><hr style="border:0;border-top:1px solid var(--line)"><div class="body">${esc(p.body)}</div><hr style="border:0;border-top:1px solid var(--line);margin-top:30px">
    ${L[i - 1] ? `<a class="list-row" href="#post-${L[i - 1].id}"><span class="muted">다음 글</span><b>${esc(L[i - 1].title)}</b></a>` : ""}${L[i + 1] ? `<a class="list-row" href="#post-${L[i + 1].id}"><span class="muted">이전 글</span><b>${esc(L[i + 1].title)}</b></a>` : ""}</div></section>`;
}
let faqCat = "전체";
function faq(q = "") {
  const cats = ["전체", ...new Set(db.faq.map(f => f[0]))];
  const L = db.faq.filter(f => (faqCat === "전체" || f[0] === faqCat) && (!q || (f[1] + f[2]).includes(q)));
  app.innerHTML = pageHead("FAQ", "자주 묻는 질문을 먼저 확인해 주세요") + `<section class="sec"><div class="wrap" style="max-width:860px">
    <div class="sec-h"><div class="chips">${cats.map(c => `<button class="chip ${c === faqCat ? "on" : ""}" onclick="faqCat='${c}';faq()">${c}</button>`).join("")}</div>
    <input class="btn" id="fq" placeholder="궁금한 내용 검색" value="${esc(q)}" oninput="clearTimeout(window.fqt);fqt=setTimeout(()=>{faq(this.value);$('#fq').focus();const v=$('#fq').value;$('#fq').setSelectionRange(v.length,v.length)},300)"></div>
    ${L.map(f => `<details class="faq-item"><summary>[${f[0]}] ${esc(f[1])}</summary><div>${esc(f[2])}</div></details>`).join("") || '<div class="empty">검색 결과가 없습니다. <a href="#qna" style="color:var(--blue)">1:1 문의</a>를 남겨 주세요.</div>'}
  </div></section>`;
}
function qna() {
  const u = me();
  const mine = u ? db.qna.filter(x => x.email === u.email).reverse() : [];
  app.innerHTML = pageHead("1:1 문의", "보통 1영업일 안에 답변 드립니다") + `<section class="sec"><div class="wrap grid g2" style="align-items:start">
    <form class="card" onsubmit="sendQna(event)">
      <div class="field"><label>문의 유형</label><select name="cat"><option>투자 상품</option><option>예치금·출금</option><option>정산·세금</option><option>회원·인증</option><option>기타</option></select></div>
      <div class="field"><label>이름</label><input name="name" required value="${esc(u?.name || "")}"></div>
      <div class="field"><label>연락받을 이메일</label><input name="email" type="email" required value="${esc(u?.email || "")}"></div>
      <div class="field"><label>제목</label><input name="title" required maxlength="80"></div>
      <div class="field"><label>내용</label><textarea name="body" rows="6" required maxlength="2000"></textarea></div>
      <label class="check"><input type="checkbox" required> 문의 답변을 위한 개인정보(이름·이메일) 수집에 동의합니다</label>
      <button class="btn pri block">문의 남기기</button></form>
    <div><h3>내 문의 내역</h3>${u ? (mine.map(x => `<div class="card" style="margin-bottom:10px"><div style="display:flex;justify-content:space-between"><b>${esc(x.title)}</b><span class="badge ${x.answer ? "b-run" : "b-soon"}">${x.answer ? "답변완료" : "접수"}</span></div><p class="muted" style="font-size:13px">${x.date} · ${esc(x.cat)}</p><p>${esc(x.body)}</p>${x.answer ? `<div class="notice-box" style="background:var(--blue-2);border-color:#cdd8ff"><b>답변</b><br>${esc(x.answer)}</div>` : ""}</div>`).join("") || '<div class="empty">문의 내역이 없습니다</div>') : '<p class="muted">로그인하면 내 문의와 답변을 볼 수 있습니다.</p>'}
    <div class="card" style="margin-top:14px"><b>고객센터</b><p class="muted" style="margin:6px 0 0">평일 10:00 ~ 18:00 (점심 12:00~13:00)<br>이메일 7710703@naver.com</p></div></div>
  </div></section>`;
}
function sendQna(e) {
  e.preventDefault(); const f = e.target;
  db.qna.push({ id: Date.now(), email: f.email.value.trim(), name: f.name.value.trim(), cat: f.cat.value, title: f.title.value.trim(), body: f.body.value.trim(), date: today(), answer: "" });
  save(); toast("문의가 접수되었습니다"); qna();
}

/* ---------- 회원 ---------- */
function login() {
  app.innerHTML = `<div class="auth"><h1>로그인</h1>
    <form onsubmit="doLogin(event)"><div class="field"><label>이메일</label><input name="email" type="email" required autocomplete="username"></div>
    <div class="field"><label>비밀번호</label><input name="pw" type="password" required autocomplete="current-password"></div>
    <button class="btn pri block lg">로그인</button></form>
    <div style="display:flex;justify-content:space-between;margin:14px 0;font-size:14px"><a href="#join">회원가입</a><a href="#find">아이디·비밀번호 찾기</a></div>
    <hr style="border:0;border-top:1px solid var(--line)"><p class="muted" style="font-size:13px;text-align:center">간편 로그인</p>
    <div class="grid g2"><button class="btn" style="background:#03c75a;color:#fff;border:0" onclick="toast('네이버 로그인은 실제 운영 시 연동됩니다')">네이버</button><button class="btn" style="background:#fee500;border:0" onclick="toast('카카오 로그인은 실제 운영 시 연동됩니다')">카카오</button></div>
    <button class="btn block" style="margin-top:16px" onclick="demo()">🧪 체험용 투자자 계정으로 둘러보기</button></div>`;
}
function doLogin(e) {
  e.preventDefault(); const f = e.target;
  const u = db.users.find(x => x.email === f.email.value.trim() && x.pw === f.pw.value);
  if (!u) return toast("이메일 또는 비밀번호가 맞지 않습니다");
  setMe(u.email); renderTop(); toast(u.name + "님 반갑습니다"); location.hash = u.type === "admin" ? "#admin-home" : "#my-home";
}
function demo() {
  let u = db.users.find(x => x.email === "demo@blocktown.kr");
  if (!u) { u = { email: "demo@blocktown.kr", pw: "demo1234", name: "체험투자자", phone: "010-0000-0000", type: "normal", deposit: 50000000, joined: today(), verified: true, history: [{ date: today(), kind: "입금", amount: 50000000, memo: "체험용 예치금" }] }; db.users.push(u); save(); }
  setMe(u.email); renderTop(); toast("체험 계정 · 예치금 5,000만원"); location.hash = "#products";
}
function join() {
  app.innerHTML = `<div class="auth" style="max-width:520px"><h1>회원가입</h1><p class="muted">가입 → 본인인증 → 예치금 계좌 개설 후 투자할 수 있습니다.</p>
    <form onsubmit="doJoin(event)">
      <div class="field"><label>이름</label><input name="name" required maxlength="20"></div>
      <div class="field"><label>이메일 (아이디)</label><input name="email" type="email" required></div>
      <div class="field"><label>비밀번호</label><input name="pw" type="password" required minlength="8" autocomplete="new-password"><span class="hint">8자 이상, 영문·숫자 조합</span></div>
      <div class="field"><label>휴대폰 번호</label><div style="display:flex;gap:6px"><input name="phone" required placeholder="010-0000-0000" pattern="01[0-9]-?[0-9]{3,4}-?[0-9]{4}"><button type="button" class="btn" onclick="this.textContent='인증완료 ✓';this.form.dataset.v=1;toast('본인인증 완료 (시연용)')">본인인증</button></div></div>
      <input type="hidden" name="type" value="normal">
      <div class="card" style="padding:14px"><label class="check"><input type="checkbox" onclick="this.form.querySelectorAll('.ag').forEach(c=>c.checked=this.checked)"> <b>전체 동의</b></label>
        <label class="check"><input class="ag" type="checkbox" required> [필수] <a href="#terms-terms" target="_blank" style="text-decoration:underline">이용약관</a> 동의</label>
        <label class="check"><input class="ag" type="checkbox" required> [필수] <a href="#terms-privacy" target="_blank" style="text-decoration:underline">개인정보 수집·이용</a> 동의</label>
        <label class="check"><input class="ag" type="checkbox" required> [필수] <a href="#terms-risk" target="_blank" style="text-decoration:underline">투자위험 고지</a> 확인</label>
        <label class="check"><input class="ag" type="checkbox" name="mkt"> [선택] 새 상품 오픈·이벤트 알림 수신</label></div>
      <button class="btn pri block lg" style="margin-top:14px">가입하기</button></form></div>`;
}
function doJoin(e) {
  e.preventDefault(); const f = e.target;
  if (!f.dataset.v) return toast("휴대폰 본인인증을 해 주세요");
  if (db.users.some(u => u.email === f.email.value.trim())) return toast("이미 가입된 이메일입니다");
  db.users.push({ email: f.email.value.trim(), pw: f.pw.value, name: f.name.value.trim(), phone: f.phone.value, type: f.type.value === "normal" ? "normal" : "normal", req: f.type.value !== "normal" ? f.type.value : "", deposit: 0, joined: today(), verified: true, mkt: f.mkt.checked, history: [] });
  save(); setMe(f.email.value.trim()); renderTop();
  openModal(`<h2>🎉 가입을 환영합니다</h2><p>${f.type.value !== "normal" ? "투자자 유형 변경은 서류 확인 후 적용됩니다. 지금은 일반 투자자 한도로 시작합니다.<br><br>" : ""}다음 단계: <b>예치금 계좌</b>에 투자금을 넣으면 바로 투자할 수 있어요.</p><a class="btn pri" href="#my-deposit" onclick="closeModal()">예치금 충전하러 가기</a>`);
}
function find() {
  app.innerHTML = `<div class="auth"><h1>아이디·비밀번호 찾기</h1><form onsubmit="event.preventDefault();toast('가입하신 이메일로 재설정 링크를 보냈습니다 (시연용)')"><div class="field"><label>가입한 이메일</label><input type="email" required></div><button class="btn pri block">재설정 링크 받기</button></form></div>`;
}

/* ---------- 마이페이지 ---------- */
function my(tab = "home") {
  const u = me(); if (!u) { login(); return toast("로그인해 주세요"); }
  const T = { home: "내 자산 요약", invest: "투자 내역", schedule: "정산 일정", deposit: "예치금", like: "관심상품·알림", info: "회원정보" };
  const inv = db.invests.filter(i => i.email === u.email).reverse();
  const ok = inv.filter(i => i.status !== "cancel");
  const exp = ok.reduce((s, i) => { const p = prod(i.productId); return s + profit(i.amount, p.rate, p.months).net; }, 0);
  let body = "";
  if (tab === "home") body = `<div class="kpis">${[["예치금", won(u.deposit)], ["투자중 금액", won(myActive(u.email))], ["세후 예상 수익", "+" + won(exp)], ["투자 건수", ok.length + "건"]].map(([k, v]) => `<div class="card"><div class="muted">${k}</div><div class="v">${v}</div></div>`).join("")}</div>
    ${(() => { const y = new Date().getFullYear() + "", v = ok.filter(i => prod(i.productId).venture && i.date.startsWith(y)).reduce((s, i) => s + i.amount, 0); return `<div class="card"><b>${y}년 벤처투자 소득공제</b><div class="bar" style="margin:10px 0 6px"><i style="width:${pct(v, 3e7)}%"></i></div><span class="muted">올해 투자 ${won(v)} / 100% 공제 구간 3,000만원 · 공제 예상액 ${won(deduction(v, Infinity).raw)}</span><div style="margin-top:10px"><button class="btn sm" onclick="toast('실제 운영 시 소득공제 확인서 PDF가 발급됩니다')" ${v ? "" : "disabled"}>📄 소득공제 확인서 받기</button> <a class="btn sm" href="#calc">환급액 계산</a></div></div>`; })()}
    <h3 style="margin-top:26px">지금 모집중인 상품</h3><div class="grid g2">${db.products.filter(p => p.status === "open").map(pcard).join("") || '<div class="empty">모집중인 상품이 없습니다</div>'}</div>`;
  if (tab === "invest") body = inv.length ? `<div class="tbl-wrap"><table class="tbl"><tr><th>투자일</th><th>상품</th><th class="r">Block</th><th class="r">금액</th><th>상품상태</th><th></th></tr>${inv.map(i => { const p = prod(i.productId); return `<tr><td>${i.date}</td><td><a href="#product-${p.id}">${p.no}</a></td><td class="r">${fmt(i.blocks)}</td><td class="r">${fmt(i.amount)}원</td><td>${i.status === "cancel" ? '<span class="badge b-closed">취소됨</span>' : badge(p.status)}</td><td>${i.status !== "cancel" && p.status === "open" ? `<button class="btn sm" onclick="cancelInv(${i.id})">투자 취소</button>` : ""}</td></tr>`; }).join("")}</table></div><p class="muted" style="font-size:13px">펀딩 마감 전(모집중)에는 투자를 취소할 수 있고, 금액은 예치금으로 돌아갑니다.</p>` : `<div class="empty">아직 투자 내역이 없습니다<br><br><a class="btn pri" href="#products">투자상품 보기</a></div>`;
  if (tab === "schedule") body = ok.length ? `<div class="tbl-wrap"><table class="tbl"><tr><th>상품</th><th>정산 예정일</th><th class="r">원금</th><th class="r">세전 수익</th><th class="r">세금</th><th class="r">세후 지급액</th></tr>${ok.map(i => { const p = prod(i.productId), r = profit(i.amount, p.rate, p.months); return `<tr><td>${p.no}</td><td>${addMonths(p.close, p.months)} (예정)</td><td class="r">${fmt(i.amount)}</td><td class="r">${fmt(r.gross)}</td><td class="r">-${fmt(r.tax)}</td><td class="r"><b>${fmt(i.amount + r.net)}원</b></td></tr>`; }).join("")}</table></div><p class="muted" style="font-size:13px">※ 매각 시점·가격에 따라 정산일과 금액은 달라집니다. 원천징수영수증은 정산 후 이곳에서 받을 수 있습니다.</p>` : `<div class="empty">정산 예정 내역이 없습니다</div>`;
  if (tab === "deposit") body = `<div class="grid g2"><div class="card"><div class="muted">예치금 잔액</div><div style="font-size:30px;font-weight:800;color:var(--navy)">${fmt(u.deposit)}원</div>
      <div class="notice-box" style="margin-top:14px;background:var(--sky);border-color:var(--line)"><b>내 예치금 입금 계좌 (시연용)</b><br>OO은행 999-${String(u.email.length * 7919).padStart(6, "0")}-01 · 예금주 블록타운(${esc(u.name)})<br><span class="muted" style="font-size:12px">실제 운영 시 은행 가상계좌(투자금 분리보관)가 발급됩니다</span></div></div>
    <div class="card"><div class="field"><label>금액 (원)</label><input type="number" id="dAmt" min="10000" step="10000" value="1000000"></div>
      <div class="chips" style="margin-bottom:12px">${[100000, 500000, 1000000, 5000000].map(v => `<button class="chip" onclick="$('#dAmt').value=${v}">${won(v)}</button>`).join("")}</div>
      <div class="grid g2"><button class="btn pri" onclick="dep(1)">입금 (시연)</button><button class="btn" onclick="dep(-1)">출금 신청</button></div></div></div>
    <h3 style="margin-top:26px">입출금 내역</h3><div class="tbl-wrap"><table class="tbl"><tr><th>날짜</th><th>구분</th><th>내용</th><th class="r">금액</th></tr>${(u.history || []).slice().reverse().map(h => `<tr><td>${h.date}</td><td>${h.kind}</td><td>${esc(h.memo)}</td><td class="r" style="color:${h.amount < 0 ? "var(--red)" : "var(--ok)"}">${h.amount > 0 ? "+" : ""}${fmt(h.amount)}원</td></tr>`).join("") || '<tr><td colspan="4" class="empty">내역 없음</td></tr>'}</table></div>`;
  if (tab === "like") {
    const likes = db.likes.filter(k => k.startsWith(u.email + ":")).map(k => prod(k.split(":")[1])).filter(Boolean);
    const al = db.alarms.filter(k => k.startsWith(u.email + ":")).map(k => prod(k.split(":")[1])).filter(Boolean);
    body = `<h3>관심상품</h3><div class="grid g2">${likes.map(pcard).join("") || '<div class="empty">관심상품이 없습니다</div>'}</div><h3 style="margin-top:26px">오픈 알림 신청</h3>${al.map(p => `<div class="list-row"><b>${p.no} ${esc(p.title)}</b><span>${p.open} 오픈</span></div>`).join("") || '<div class="empty">신청한 알림이 없습니다</div>'}`;
  }
  if (tab === "info") body = `<div class="card"><div class="tbl-wrap"><table class="tbl"><tr><th>이름</th><td>${esc(u.name)}</td></tr><tr><th>이메일</th><td>${esc(u.email)}</td></tr><tr><th>휴대폰</th><td>${esc(u.phone)} ${u.verified ? '<span class="badge b-run">인증완료</span>' : ""}</td></tr><tr><th>투자자 유형</th><td>${TYPES[u.type]} ${u.req ? `<span class="badge b-soon">${TYPES[u.req]} 심사중</span>` : ""}</td></tr><tr><th>가입일</th><td>${u.joined}</td></tr></table></div>
    <h3 style="margin-top:20px">알림 설정</h3><label class="check"><input type="checkbox" ${u.mkt ? "checked" : ""} onchange="me().mkt=this.checked;save();toast('저장했습니다')"> 새 상품 오픈·이벤트 알림 받기</label></div>`;
  app.innerHTML = pageHead("마이페이지", `${esc(u.name)}님의 투자 현황`) + `<section class="sec"><div class="wrap dash"><nav class="snav">${Object.entries(T).map(([k, v]) => `<a href="#my-${k}" class="${k === tab ? "on" : ""}">${v}</a>`).join("")}</nav><div>${body}</div></div></section>`;
}
function dep(sign) {
  const u = db.users.find(x => x.email === me().email), a = Math.floor(+$("#dAmt").value);
  if (!(a > 0)) return toast("금액을 입력해 주세요");
  if (sign < 0 && a > u.deposit) return toast("출금 가능 금액을 넘었습니다");
  u.deposit += sign * a; u.history = (u.history || []).concat([{ date: today(), kind: sign > 0 ? "입금" : "출금", amount: sign * a, memo: sign > 0 ? "예치금 입금 (시연)" : "본인 계좌로 출금" }]);
  save(); renderTop(); toast(sign > 0 ? "입금 처리되었습니다 (시연)" : "출금 신청되었습니다"); my("deposit");
}
function cancelInv(id) {
  const i = db.invests.find(x => x.id === id), p = prod(i.productId), u = db.users.find(x => x.email === i.email);
  ask(`${p.no} 투자 ${fmt(i.amount)}원을 취소할까요?`, () => {
  i.status = "cancel"; p.raised -= i.amount; u.deposit += i.amount;
  u.history = (u.history || []).concat([{ date: today(), kind: "투자취소", amount: i.amount, memo: p.no }]);
  if (!db.invests.some(x => x.email === u.email && x.productId === p.id && x.status !== "cancel")) p.investors--;
  save(); renderTop(); toast("투자를 취소했습니다"); my("invest");
  }, "투자 취소");
}
function reqType() { const u = me(); u.req = $("#rq").value; save(); toast("신청했습니다. 서류 확인 후 적용됩니다"); my("info"); }

/* ---------- 관리자 ---------- */
function admin(tab = "home", arg) {
  const u = me();
  if (!u || u.type !== "admin") { app.innerHTML = `<div class="auth"><h1>관리자 로그인</h1><p class="muted">관리자 계정으로 로그인해 주세요.<br>(시연용: admin@blocktown.kr / admin1234 — 운영 전 반드시 바꾸세요)</p><a class="btn pri block" href="#login">로그인</a></div>`; return; }
  const T = { home: "대시보드", products: "상품 관리", edit: "상품 등록", posts: "게시글", qna: "1:1 문의", users: "회원", invests: "투자 내역", data: "데이터" };
  const s = stats(); let body = "";
  if (tab === "home") body = `<div class="kpis">${[["누적 모집", won(s.raised)], ["회원 수", db.users.length - 1 + "명"], ["미답변 문의", db.qna.filter(q => !q.answer).length + "건"], ["유형변경 심사", db.users.filter(x => x.req).length + "건"]].map(([k, v]) => `<div class="card"><div class="muted">${k}</div><div class="v">${v}</div></div>`).join("")}</div>
    <h3>모집중 상품</h3>${db.products.filter(p => p.status === "open").map(p => `<div class="card" style="margin-bottom:10px"><b>${p.no} ${esc(p.title)}</b> · ${pct(p.raised, p.target)}% (${won(p.raised)} / ${won(p.target)}) · 마감 ${p.close}<div class="bar" style="margin-top:8px"><i style="width:${pct(p.raised, p.target)}%"></i></div></div>`).join("") || '<p class="muted">없음</p>'}`;
  if (tab === "products") body = `<div class="tbl-wrap"><table class="tbl"><tr><th>상품</th><th>상태</th><th class="r">모집</th><th>상태 변경</th><th></th></tr>${db.products.map(p => `<tr><td><b>${p.no}</b> ${esc(p.title)}</td><td>${badge(p.status)}</td><td class="r">${pct(p.raised, p.target)}%</td><td><select onchange="setStatus(${p.id},this.value)">${Object.entries(STATUS).map(([k, v]) => `<option value="${k}" ${k === p.status ? "selected" : ""}>${v[0]}</option>`).join("")}</select></td><td><a class="btn sm" href="#admin-edit-${p.id}">수정</a> <button class="btn sm" onclick="addTl(${p.id})">진행현황 추가</button></td></tr>`).join("")}</table></div><a class="btn pri" style="margin-top:14px" href="#admin-edit">+ 새 상품 등록</a>`;
  if (tab === "edit") {
    const p = arg ? prod(arg) : { no: "BLOCK " + (db.products.length + 1) + "호", title: "", type: "아파트", region: "", caseNo: "", appraisal: "", winBid: "", target: "", blockPrice: 100000, rate: "", months: 12, open: today(), close: today(), exit: "", points: [], rights: { base: "", tenant: "", takeover: "", note: "" }, color: "#2453ff" };
    const F = [["no", "상품명 (회차)"], ["title", "물건 이름"], ["type", "물건 종류"], ["region", "지역"], ["caseNo", "사건번호"], ["appraisal", "감정가 (원)", "number"], ["winBid", "낙찰가 (원)", "number"], ["target", "모집금액 (원)", "number"], ["blockPrice", "1 Block 가격 (원)", "number"], ["rate", "예상 수익률 (연 %)", "number"], ["months", "투자기간 (개월)", "number"], ["open", "펀딩 시작일", "date"], ["close", "펀딩 마감일", "date"], ["color", "카드 색상", "color"]];
    body = `<form class="card" onsubmit="saveProd(event,${arg || 0})"><div class="grid g2">${F.map(([k, l, t]) => `<div class="field"><label>${l}</label><input name="${k}" type="${t || "text"}" ${t === "number" ? 'step="any"' : ""} required value="${esc(p[k])}"></div>`).join("")}</div>
      <div class="field"><label>투자 포인트 (한 줄에 하나)</label><textarea name="points" rows="3">${esc(p.points.join("\n"))}</textarea></div>
      <div class="field"><label>수익 실현 방법</label><input name="exit" value="${esc(p.exit)}"></div>
      <div class="grid g2">${[["base", "말소기준권리"], ["tenant", "임차인 현황"], ["takeover", "인수 권리"], ["note", "권리 비고"]].map(([k, l]) => `<div class="field"><label>${l}</label><input name="r_${k}" value="${esc(p.rights[k])}"></div>`).join("")}</div>
      <button class="btn pri lg">${arg ? "수정 저장" : "상품 등록"}</button></form>`;
  }
  if (tab === "posts") body = `<form class="card" onsubmit="savePost(event)"><div class="grid g2"><div class="field"><label>게시판</label><select name="board"><option value="notice">공지사항</option><option value="column">컬럼</option></select></div><div class="field"><label>제목</label><input name="title" required></div></div><div class="field"><label>내용</label><textarea name="body" rows="5" required></textarea></div><button class="btn pri">등록</button></form>
    <div class="tbl-wrap" style="margin-top:16px"><table class="tbl">${db.posts.slice().sort((a, b) => b.date.localeCompare(a.date)).map(p => `<tr><td>${p.board === "notice" ? "공지" : "컬럼"}</td><td><a href="#post-${p.id}">${esc(p.title)}</a></td><td>${p.date}</td><td><button class="btn sm" onclick="delPost(${p.id})">삭제</button></td></tr>`).join("")}</table></div>`;
  if (tab === "qna") body = db.qna.slice().reverse().map(q => `<div class="card" style="margin-bottom:10px"><b>${esc(q.title)}</b> <span class="muted">· ${esc(q.name)} (${esc(q.email)}) · ${q.date} · ${esc(q.cat)}</span><p>${esc(q.body)}</p><textarea id="a${q.id}" rows="2" class="btn" style="width:100%;text-align:left">${esc(q.answer)}</textarea><button class="btn sm pri" style="margin-top:6px" onclick="answer(${q.id})">답변 저장</button></div>`).join("") || '<div class="empty">문의가 없습니다</div>';
  if (tab === "users") body = `<div class="tbl-wrap"><table class="tbl"><tr><th>이름</th><th>이메일</th><th>유형</th><th class="r">예치금</th><th>가입일</th><th>유형 심사</th></tr>${db.users.filter(x => x.type !== "admin").map(x => `<tr><td>${esc(x.name)}</td><td>${esc(x.email)}</td><td>${TYPES[x.type]}</td><td class="r">${fmt(x.deposit)}</td><td>${x.joined}</td><td>${x.req ? `${TYPES[x.req]} <button class="btn sm pri" onclick="approve('${esc(x.email)}',1)">승인</button> <button class="btn sm" onclick="approve('${esc(x.email)}',0)">반려</button>` : "-"}</td></tr>`).join("") || '<tr><td colspan="6" class="empty">회원 없음</td></tr>'}</table></div>`;
  if (tab === "invests") body = `<div class="tbl-wrap"><table class="tbl"><tr><th>일자</th><th>회원</th><th>상품</th><th class="r">Block</th><th class="r">금액</th><th>상태</th></tr>${db.invests.slice().reverse().map(i => `<tr><td>${i.date}</td><td>${esc(i.email)}</td><td>${prod(i.productId)?.no}</td><td class="r">${fmt(i.blocks)}</td><td class="r">${fmt(i.amount)}</td><td>${i.status === "cancel" ? "취소" : "정상"}</td></tr>`).join("") || '<tr><td colspan="6" class="empty">투자 내역 없음</td></tr>'}</table></div><button class="btn" style="margin-top:12px" onclick="csv()">엑셀(CSV)로 복사</button>`;
  if (tab === "data") body = `<div class="card"><h3>데이터 초기화</h3><p class="muted">이 브라우저에 저장된 회원·투자·문의·수정 내용을 지우고 처음 상태로 되돌립니다. 되돌릴 수 없습니다.</p><button class="btn" style="color:var(--red)" onclick="ask('정말 모두 초기화할까요? 되돌릴 수 없습니다.', resetAll, '초기화')">초기화</button></div>`;
  app.innerHTML = pageHead("관리자", "상품·게시글·문의·회원을 관리합니다") + `<section class="sec"><div class="wrap dash"><nav class="snav">${Object.entries(T).map(([k, v]) => `<a href="#admin-${k}" class="${k === tab ? "on" : ""}">${v}</a>`).join("")}</nav><div>${body}</div></div></section>`;
}
function resetAll() { try { localStorage.removeItem(KEY); localStorage.removeItem(ME); } catch (e) {} db = JSON.parse(JSON.stringify(SEED)); save(); location.hash = "#home"; route(); toast("초기화했습니다"); }
function setStatus(id, s) { prod(id).status = s; save(); toast("상태를 바꿨습니다"); }
function addTl(id) {
  openModal(`<h2>진행 현황 추가</h2><form id="tlF"><div class="field"><label for="tlT">내용</label><input id="tlT" required placeholder="예: 잔금 납부 완료"></div><div class="field"><label for="tlD">날짜</label><input id="tlD" type="date" required value="${today()}"></div><button class="btn pri">추가</button></form>`);
  $("#tlF").onsubmit = e => { e.preventDefault(); const p = prod(id); p.timeline.push([$("#tlD").value, $("#tlT").value.trim()]); p.timeline.sort((a, b) => a[0].localeCompare(b[0])); save(); closeModal(); toast("추가했습니다"); };
}
function saveProd(e, id) {
  e.preventDefault(); const f = e.target, v = n => f[n].value.trim(), N = n => +f[n].value;
  const data = { no: v("no"), title: v("title"), type: v("type"), region: v("region"), caseNo: v("caseNo"), appraisal: N("appraisal"), winBid: N("winBid"), target: N("target"), blockPrice: N("blockPrice"), rate: N("rate"), months: N("months"), open: v("open"), close: v("close"), color: v("color"), exit: v("exit"), points: v("points").split("\n").map(s => s.trim()).filter(Boolean), rights: { base: v("r_base"), tenant: v("r_tenant"), takeover: v("r_takeover"), note: v("r_note") } };
  if (data.close < data.open) return toast("마감일이 시작일보다 빠릅니다");
  if (id) Object.assign(prod(id), data);
  else db.products.push({ id: Math.max(...db.products.map(p => p.id)) + 1, sample: false, raised: 0, investors: 0, status: "soon", costs: [["낙찰가", data.winBid], ["취득세·비용 등", data.target - data.winBid]], timeline: [[data.open, "펀딩 개시 예정"]], ...data });
  save(); toast(id ? "수정했습니다" : "등록했습니다 (모집예정 상태)"); location.hash = "#admin-products";
}
function savePost(e) { e.preventDefault(); const f = e.target; db.posts.push({ id: Date.now(), board: f.board.value, title: f.title.value.trim(), body: f.body.value.trim(), date: today() }); save(); renderTop(); toast("등록했습니다"); admin("posts"); }
function delPost(id) { ask("이 글을 삭제할까요?", () => { db.posts = db.posts.filter(p => p.id !== id); save(); admin("posts"); }, "삭제"); }
function answer(id) { db.qna.find(q => q.id === id).answer = $("#a" + id).value.trim(); save(); toast("답변을 저장했습니다"); }
function approve(email, ok) { const x = db.users.find(u => u.email === email); if (ok) x.type = x.req; x.req = ""; save(); toast(ok ? "승인했습니다" : "반려했습니다"); admin("users"); }
function csv() {
  const rows = [["일자", "회원", "상품", "Block", "금액", "상태"], ...db.invests.map(i => [i.date, i.email, prod(i.productId)?.no, i.blocks, i.amount, i.status === "cancel" ? "취소" : "정상"])];
  const text = rows.map(r => r.map(c => `"${String(c).replace(/"/g, '""')}"`).join(",")).join(String.fromCharCode(10));
  openModal(`<h2>투자 내역 (CSV)</h2><p class="muted">아래 내용을 복사해 엑셀에 붙여 넣으세요.</p><textarea id="csvT" rows="10" style="width:100%;font-family:monospace">${esc(text)}</textarea><button class="btn pri" id="csvC" style="margin-top:8px">복사</button>`);
  $("#csvC").onclick = () => navigator.clipboard.writeText(text).then(() => toast("복사했습니다")).catch(() => { $("#csvT").select(); toast("선택했습니다. Ctrl+C로 복사하세요"); });
}

/* ---------- 약관 ---------- */
function terms(k) {
  const T = {
    terms: ["이용약관", "제1조(목적) 이 약관은 (주)업타운(이하 '회사')이 운영하는 블록타운 서비스 이용 조건과 절차를 정합니다.\n제2조(서비스) 회사는 부동산 경매 조각투자 상품 및 (주)업타운 전환사채(CB) 투자 정보 제공, 투자 신청 접수, 진행 상황 공시 서비스를 제공합니다.\n제3조(투자자의 책임) 투자자는 상품설명서와 위험고지를 확인하고 본인 판단으로 투자합니다.\n\n※ 초안입니다. 서비스 오픈 전 법률 검토를 받아 확정하세요."],
    privacy: ["개인정보처리방침", "1. 수집 항목: 이름, 이메일, 휴대폰 번호, 투자 내역, 예치금 계좌 정보\n2. 이용 목적: 본인 확인, 투자 계약 이행, 정산, 법령상 의무 이행, 고객 문의 응대\n3. 보유 기간: 회원 탈퇴 시까지 (관련 법령상 보존 기간이 있으면 그 기간)\n4. 제3자 제공: 예치기관, 본인인증기관 등 계약 이행에 필요한 경우에 한함\n\n※ 초안입니다. 서비스 오픈 전 법률 검토를 받아 확정하세요."],
    risk: ["투자위험 고지", "1. 본 상품은 원금이 보장되지 않으며, 예금자보호법에 따른 보호 대상이 아닙니다.\n2. 예상 수익률과 성과보수는 확정 금액이 아니며 부동산 시장 상황과 회사 실적에 따라 달라집니다.\n3. 매각 지연·공실·명도 지연·세금 및 비용 증가 등으로 손실이 발생할 수 있습니다.\n4. 전환사채는 발행회사((주)업타운)의 신용위험이 있어, 회사 사정에 따라 만기 상환이 늦어지거나 원금을 돌려받지 못할 수 있습니다.\n5. 소득공제는 법에서 정한 요건(3년 보유 등)을 충족해야 하며, 요건 미충족·세법 개정 시 적용되지 않거나 추징될 수 있습니다.\n6. 만기(3년) 전에는 중도 해지가 제한됩니다."],
    limit: ["책임의 한계", "회사가 제공하는 정보는 투자 판단을 돕기 위한 참고 자료이며, 투자 결과에 대한 책임은 투자자 본인에게 있습니다. 단, 회사의 고의 또는 중대한 과실로 인한 손해는 예외로 합니다."]
  }[k] || ["안내", ""];
  app.innerHTML = pageHead(T[0]) + `<section class="sec"><div class="wrap article"><div class="body">${esc(T[1])}</div></div></section>`;
}
function notFound() { app.innerHTML = `<div class="empty" style="padding:100px 0"><h1>페이지를 찾을 수 없습니다</h1><a class="btn pri" href="#home">홈으로</a></div>`; }

/* ---------- 라우터 ---------- */
function route() {
  const [a = "", b, c] = decodeURIComponent(location.hash.slice(1)).split("-");
  try { if (localStorage.getItem(KEY)) db = load(); } catch (e) {}
  const R = { "": home, home, products, venture, product: () => detail(b), calc: calcPage, about, guide, disclosure, board: () => board(b || "notice"), post: () => post(b), faq: () => faq(), qna, login, join, find, my: () => my(b), admin: () => admin(b, c), terms: () => terms(b) };
  (R[a] || notFound)();
  renderTop(); $("#gnb").classList.remove("open"); scrollTo(0, 0);
}
addEventListener("hashchange", route);
route();
