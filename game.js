{
// ============ أدوات عامة ============
const app = document.getElementById('app');
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const params = new URLSearchParams(location.search);
const DEMO = params.has('demo');             // وضع التجربة على تلفون واحد (صفحة trial.html)
const LOCAL = params.has('local') || DEMO;   // اتصال داخلي على نفس الجهاز (بدون إنترنت)
const PREFIX = 'min-alawwal-v1-';
const store = {
  key: k => (DEMO ? 'demo:' : '') + k,
  get(k){ try { return JSON.parse(localStorage.getItem(store.key(k))); } catch { return null; } },
  set(k,v){ try { localStorage.setItem(store.key(k), JSON.stringify(v)); } catch {} },
  del(k){ try { localStorage.removeItem(store.key(k)); } catch {} },
};
const rid = n => { const s='ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; let r=''; for (const x of crypto.getRandomValues(new Uint32Array(n))) r += s[x % s.length]; return r; };
const shuffle = a => { a = a.slice(); for (let i=a.length-1;i>0;i--){ const j=Math.floor(Math.random()*(i+1)); [a[i],a[j]]=[a[j],a[i]]; } return a; };

// ============ بنك الأسئلة ============
const BANK = (window.QUESTIONS || []).map((q, id) => {
  const a = q.a.map((x, i) => Array.isArray(x) ? { t: x[0], r: x[1] } : { t: x, r: i + 1 });
  a.forEach(x => x.p = a.length + 1 - x.r);
  return { ...q, id, a };
});
const FOOTBALL = ['ريال مدريد', 'برشلونة', 'الدوري الإسباني', 'الدوري الإنجليزي', 'دوري الأبطال', 'كأس العالم', 'كرة قدم عامة'];
const ORDER = [...FOOTBALL, 'رياضة', 'جغرافيا', 'تاريخ', 'علوم', 'دين', 'أفلام', 'تكنولوجيا', 'ألعاب وتسلية', 'لغة عربية', 'منوعات'];
const rank = c => { const i = ORDER.indexOf(c); return i < 0 ? 99 : i; };
const CATS = [...new Set(BANK.map(q => q.cat))].sort((a, b) => rank(a) - rank(b));

// ============ ثوابت اللعبة ============
const JOKERS = { dbl: 'دبل ×2', pass: 'مرّر', hint: 'تلميح' };
const REACTS = ['😂', '🔥', '😱', '👏', '🤡', '😤'];
const STREAK = 3, STREAK_BONUS = 5;
// لما يخلص الوقت ما ينتقل الدور لحاله — الحكم هو اللي بيقرر
const DEF_TIMER = 30;
const TIMER_OPTS = [[0, 'بدون'], [20, '20'], [30, '30 ثانية'], [45, '45'], [60, '60']];
const MAX_PLAYERS = 12, STRIKES = 3;
const firstLetter = t => (String(t).replace(/^ال/, '').match(/[\p{L}\p{N}]/u) || ['؟'])[0];

// ============ أصوات ============
let demoQuiet = false;
if (DEMO) addEventListener('message', e => { if (e.origin === location.origin && e.data && typeof e.data.demoActive === 'boolean') demoQuiet = !e.data.demoActive; });
let actx, muted = !!store.get('min-alawwal-mute');
function beep(f = 660, d = .15, type = 'square', when = 0) {
  if (muted || demoQuiet) return;
  try {
    actx = actx || new (window.AudioContext || window.webkitAudioContext)();
    if (actx.state === 'suspended') actx.resume();
    const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + when;
    o.type = type; o.frequency.value = f; g.gain.setValueAtTime(.12, t); g.gain.exponentialRampToValueAtTime(.001, t + d);
    o.connect(g).connect(actx.destination); o.start(t); o.stop(t + d);
  } catch {}
}
const sfx = {
  buzz(){ beep(880,.25,'square'); },
  hit(){ beep(660,.12,'triangle'); beep(990,.2,'triangle',.12); },
  pass(){ beep(520,.15,'triangle'); beep(440,.2,'triangle',.15); },
  miss(){ beep(180,.35,'sawtooth'); },
  end(){ [523,659,784,1046].forEach((f,i)=>beep(f,.18,'triangle',i*.12)); },
  fire(){ [700,900,1200,1500].forEach((f,i)=>beep(f,.12,'sawtooth',i*.07)); },
  joker(){ [880,660,1100].forEach((f,i)=>beep(f,.12,'square',i*.09)); },
  tick(){ beep(1300,.05,'square'); },
};
const vibrate = ms => { try { navigator.vibrate && navigator.vibrate(ms); } catch {} };
const SFX_FOR = { hit: 'hit', pass: 'pass', miss: 'miss', end: 'end', fire: 'fire', joker: 'joker', timeout: 'miss', timeup: 'miss' };

// الشاشة تضل شاعلة وقت اللعب
let wake = null;
async function keepAwake() { try { if (navigator.wakeLock && !document.hidden) wake = await navigator.wakeLock.request('screen'); } catch {} }
document.addEventListener('visibilitychange', () => { if (!document.hidden && keepAwake.on) keepAwake(); });

// زر الصوت (بكل الصفحات)
document.addEventListener('click', e => {
  const b = e.target.closest('#mute'); if (!b) return;
  muted = !muted; store.set('min-alawwal-mute', muted);
  b.textContent = muted ? '🔇' : '🔊'; b.setAttribute('aria-label', muted ? 'شغّل الصوت' : 'طفّي الصوت');
  if (!muted) beep(880, .08, 'triangle');
});

// ============ مؤثرات ============
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
function confetti(n = 140) {
  if (calm()) return;
  const c = document.createElement('canvas'); c.className = 'confetti'; document.body.appendChild(c);
  const W = c.width = innerWidth, H = c.height = innerHeight, x = c.getContext('2d');
  const cols = ['#ffc83d', '#ff2e7e', '#1ed6ff', '#ffffff', '#8b5cff'];
  const ps = Array.from({ length: n }, () => ({ x: W / 2 + (Math.random() - .5) * W * .4, y: H * .4, vx: (Math.random() - .5) * 16, vy: -Math.random() * 16 - 5,
    s: 7 + Math.random() * 7, r: Math.random() * 6, vr: (Math.random() - .5) * .35, c: cols[Math.random() * cols.length | 0] }));
  let t = 0;
  (function f() {
    x.clearRect(0, 0, W, H);
    for (const p of ps) { p.vy += .38; p.x += p.vx; p.y += p.vy; p.vx *= .99; p.r += p.vr;
      x.save(); x.translate(p.x, p.y); x.rotate(p.r); x.fillStyle = p.c; x.fillRect(-p.s / 2, -p.s / 4, p.s, p.s / 2); x.restore(); }
    if (++t < 170) requestAnimationFrame(f); else c.remove();
  })();
}
// إيموجي بيطير على الشاشة
function flyReact(e, i, name) {
  if (!REACTS.includes(e)) return;
  const el = document.createElement('div');
  el.className = 'fly f' + (i === 0 || i === 1 ? i : 'r');
  el.style.left = (8 + Math.random() * 74) + '%';
  const em = document.createElement('span'); em.textContent = e;
  const nm = document.createElement('small'); nm.textContent = name || '';
  el.append(em, nm); document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}
const reactBar = attr => `<div class="reacts" role="group" aria-label="ردود فعل">${REACTS.map(e => `<button ${attr}="${e}" aria-label="${e}">${e}</button>`).join('')}</div>`;

// أرقام النقاط: بتنفخ لما تزيد
const lastPts = {};
function scoreBoard(G, me) {
  const card = i => {
    const p = G.players[i];
    if (!p) return `<div class="sc empty"><span class="nm">بانتظار لاعب…</span></div>`;
    const v = G.score[p.pid] || 0, old = lastPts[p.pid], up = old != null && v > old;
    lastPts[p.pid] = v;
    const st = (G.streak || {})[p.pid] || 0, dbl = (G.dbl || {})[p.pid];
    const badges = `${dbl ? '<span class="bdg x2">×2</span>' : ''}${st >= 2 ? `<span class="bdg fire">🔥${st}</span>` : ''}`;
    const team = G.mode === 'teams';
    return `<div class="sc p${i} ${G.turn === p.pid ? 'turn' : ''}">
      <div class="who"><div class="nm">${esc(p.name)}</div><div class="sub">${p.pid === me ? (team ? 'فريقك' : 'إنت') : (p.online === false ? 'مش متصل' : '')}${badges}</div>${team && p.sub ? `<div class="mem">${esc(p.sub)}</div>` : ''}</div>
      <div class="pt ${up ? 'pop' : ''}">${v}${up ? `<span class="plus">+${v - old}</span>` : ''}</div></div>`;
  };
  return `<div class="scores">${card(0)}<div class="vs">VS</div>${card(1)}</div>`;
}
// بنك السؤال والأخطاء (وضع الفرق)
function bankHtml(mode, bank, stage, strikes) {
  if (mode !== 'teams' || !stage) return '';
  const xs = stage === 'play' || stage === 'steal' ? `<span class="strikes" aria-label="أخطاء ${strikes || 0} من ${STRIKES}">${Array.from({ length: STRIKES }, (_, i) => `<i class="${i < (strikes || 0) ? 'on' : ''}">✗</i>`).join('')}</span>` : '';
  return `<div class="bank"><span>بنك السؤال</span><b>${bank || 0}</b>${xs}</div>`;
}
const STAGE_TXT = { face1: '⚔️ المواجهة', face2: '⚔️ المواجهة — فرصة الفريق الثاني', steal: '🦹 فرصة السرقة!' };
// الأجوبة اللي انكشفت جديد بتنقلب
const seen = new Set();
const flipCls = key => seen.has(key) ? '' : (seen.add(key), 'flip');
// العد التنازلي قبل ما تفتح الكبسة
let cdStart = 0, cdTimer = null, cdShown = 0;
const cdNum = () => Math.max(1, 3 - Math.floor((Date.now() - cdStart) / 1000));
function countdown(on) {
  if (!on) { clearInterval(cdTimer); cdTimer = null; cdStart = 0; return; }
  if (cdTimer) return;
  cdStart = Date.now(); cdShown = 0;
  const step = () => {
    const n = cdNum(), el = document.getElementById('cd');
    if (n !== cdShown) { cdShown = n; beep(520 + (3 - n) * 120, .14, 'square'); vibrate(60); }
    if (el && el.textContent !== String(n)) { el.textContent = n; el.classList.remove('go'); void el.offsetWidth; el.classList.add('go'); }
  };
  step(); cdTimer = setInterval(step, 100);
}
const cdHtml = () => `<div class="cdwrap"><div id="cd" class="countdown go">${cdNum()}</div><p>استعدوا…</p></div>`;

// مؤقت الجواب (نفس الكود للحكم وللاعب)
const T = { end: 0, total: 0, last: -1 };
function setTimer(msLeft, total) {
  if (msLeft == null) { T.end = 0; return; }
  const end = Date.now() + msLeft;
  if (Math.abs(end - T.end) > 400) { T.end = end; T.last = -1; }
  T.total = total;
}
const timerHtml = paused => paused ? `<div class="timer paused"><b>⏸</b><span>الوقت واقف</span></div>`
  : T.end ? `<div class="timer" id="timer"><div class="tbar"><i id="tbar"></i></div><b id="tsec"></b></div>` : '';
setInterval(() => {
  const s = document.getElementById('tsec'), bar = document.getElementById('tbar'), box = document.getElementById('timer');
  if (!s || !T.end) return;
  const ms = T.end - Date.now(), sec = Math.max(0, Math.ceil(ms / 1000));
  s.textContent = sec > 0 ? sec : 'خلص الوقت!';
  bar.style.width = Math.max(0, Math.min(100, ms / T.total * 100)) + '%';
  box.classList.toggle('hurry', sec <= 3);
  if (sec !== T.last) { T.last = sec; if (sec > 0 && sec <= 3) { sfx.tick(); vibrate(30); } }
}, 120);

// ============ سجل الأبطال ============
const HALL = 'min-alawwal-hall';
function hallSave(gid, players, score) {
  if (!gid || players.length < 2) return;
  const list = (store.get(HALL) || []).filter(g => g.gid !== gid);
  const p = players.map(x => ({ n: x.name, s: score[x.pid] || 0 }));
  const w = p[0].s === p[1].s ? null : (p[0].s > p[1].s ? p[0].n : p[1].n);
  list.unshift({ gid, t: Date.now(), p, w });
  store.set(HALL, list.slice(0, 200));
}
function hallTable() {
  const list = store.get(HALL) || [], m = {};
  for (const g of list) for (const x of g.p) {
    const k = x.n.trim(); m[k] = m[k] || { n: k, w: 0, g: 0, pts: 0 };
    m[k].g++; m[k].pts += x.s; if (g.w && g.w.trim() === k) m[k].w++;
  }
  return { list, rows: Object.values(m).sort((a, b) => b.w - a.w || b.pts - a.pts) };
}
function hallHtml() {
  const { list, rows } = hallTable();
  if (!list.length) return '';
  const fmt = t => { const d = new Date(t); return d.getDate() + '/' + (d.getMonth() + 1); };
  return `<div class="card hall stack">
    <h2>ملك القعدات</h2>
    <ol class="ranks">${rows.slice(0, 6).map((r, i) => `<li class="${i === 0 ? 'king' : ''}"><span class="pos">${i === 0 ? '👑' : i + 1}</span><span class="grow">${esc(r.n)}</span><span class="w">${r.w} فوز</span><span class="muted">${r.g} لعبة</span></li>`).join('')}</ol>
    <details><summary>آخر الألعاب (${list.length})</summary><ul class="games">${list.slice(0, 15).map(g => `<li><span class="muted">${fmt(g.t)}</span> ${esc(g.p[0].n)} <b>${g.p[0].s}</b> — <b>${g.p[1].s}</b> ${esc(g.p[1].n)}</li>`).join('')}</ul></details>
    <button id="hallClear" class="link-btn">امسح السجل</button>
  </div>`;
}

// ============ الاتصال ============
// الحكم هو "السيرفر": كل الأجهزة بتتصل فيه مباشرة (WebRTC عبر PeerJS)
function hostNet(code, onMsg, onStatus) {
  if (LOCAL) {
    const bc = new BroadcastChannel(PREFIX + code);
    bc.onmessage = e => { const d = e.data; if (d.to === 'host') onMsg(d.from, d.msg); };
    setTimeout(() => onStatus('ok'));
    return { broadcast(m){ bc.postMessage({ to: '*', msg: m }); }, send(pid, m){ bc.postMessage({ to: pid, msg: m }); } };
  }
  const conns = new Map();
  let peer;
  function open() {
    onStatus('wait');
    peer = new Peer(PREFIX + code, { debug: 0 });
    peer.on('open', () => onStatus('ok'));
    peer.on('connection', c => {
      c.on('data', m => {
        if (!m || typeof m !== 'object' || typeof m.pid !== 'string') return;
        if (conns.get(m.pid) !== c) { conns.set(m.pid, c); c._pid = m.pid; }
        onMsg(m.pid, m);
      });
      c.on('close', () => { if (c._pid && conns.get(c._pid) === c) { conns.delete(c._pid); onMsg(c._pid, { t: 'leave' }); } });
    });
    peer.on('disconnected', () => { onStatus('wait'); setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500); });
    peer.on('error', e => {
      if (e.type === 'unavailable-id') { onStatus('wait'); peer.destroy(); setTimeout(open, 4000); }
      else if (e.type !== 'peer-unavailable') onStatus('err');
    });
  }
  open();
  return {
    broadcast(m){ for (const c of conns.values()) if (c.open) try { c.send(m); } catch {} },
    send(pid, m){ const c = conns.get(pid); if (c && c.open) try { c.send(m); } catch {} },
  };
}

function clientNet(code, pid, onMsg, onStatus, hello) {
  if (LOCAL) {
    const bc = new BroadcastChannel(PREFIX + code);
    bc.onmessage = e => { const d = e.data; if (d.to === pid || d.to === '*') onMsg(d.msg); };
    const send = m => bc.postMessage({ to: 'host', from: pid, msg: { ...m, pid } });
    setTimeout(() => { onStatus('ok'); send(hello()); });
    return { send, check(){} };
  }
  let peer = null, conn = null, timer = null, guard = null;
  const retry = (ms = 2000) => { clearTimeout(timer); timer = setTimeout(connect, ms); };
  function connect() {
    clearTimeout(timer); clearTimeout(guard);
    if (!peer || peer.destroyed) { makePeer(); return; }
    if (peer.disconnected) { peer.reconnect(); retry(2500); return; }
    if (!peer.open) { retry(1500); return; }
    if (conn) { try { conn.close(); } catch {} }
    onStatus('wait');
    const c = conn = peer.connect(PREFIX + code, { reliable: true });
    guard = setTimeout(() => { if (conn === c && !c.open) { onStatus('nohost'); retry(0); } }, 9000);
    c.on('open', () => { if (conn !== c) return; clearTimeout(guard); onStatus('ok'); c.send({ ...hello(), pid }); });
    c.on('data', m => { if (conn === c) onMsg(m); });
    c.on('close', () => { if (conn === c) { onStatus('wait'); retry(); } });
    c.on('error', () => { if (conn === c) { onStatus('wait'); retry(); } });
  }
  function makePeer() {
    peer = new Peer({ debug: 0 });
    peer.on('open', connect);
    peer.on('disconnected', () => setTimeout(() => { if (!peer.destroyed) peer.reconnect(); }, 1500));
    peer.on('error', e => {
      if (e.type === 'peer-unavailable') { onStatus('nohost'); retry(3000); }
      else if (['network', 'server-error', 'socket-error', 'socket-closed'].includes(e.type)) { onStatus('wait'); retry(3000); }
    });
  }
  makePeer();
  document.addEventListener('visibilitychange', () => { if (!document.hidden && !(conn && conn.open)) retry(0); });
  return {
    send(m){ if (conn && conn.open) try { conn.send({ ...m, pid }); } catch {} },
    check(){ if (!(conn && conn.open)) retry(0); },
  };
}

const netLabel = s => ({ ok: ['ok', 'متصل'], wait: ['wait', 'عم يتصل…'], nohost: ['err', 'الحكم مش متصل'], err: ['err', 'مشكلة بالاتصال'] }[s] || ['wait', 'عم يتصل…']);
const topBar = (status, extra = '') => {
  const [c, t] = status ? netLabel(status) : [];
  return `<div class="top"><div class="logo"><span class="mini-buzz">١</span>مين الأول؟</div><div class="row">${extra}
    <button id="mute" class="iconbtn" aria-label="${muted ? 'شغّل الصوت' : 'طفّي الصوت'}">${muted ? '🔇' : '🔊'}</button>
    ${status ? `<span class="net ${c}">${t}</span>` : ''}</div></div>`;
};
const joinUrl = code => location.origin + location.pathname + '?room=' + code + (LOCAL ? '&local=1' : '');
// نقاط الجواب مع السؤال الذهبي
const ptsOf = (p, golden) => golden ? p * 2 : p;
const qcard = (cat, q, qi, total, golden, extra = '') => `<div class="qcard ${golden ? 'golden' : ''}">
  <div class="qhead"><span class="catb">${golden ? '⭐ مضاعِف ×2' : esc(cat)}</span><span>سؤال ${qi + 1} من ${total}${extra}</span></div>
  <div class="prog"><i style="width:${(qi + 1) / total * 100}%"></i></div>
  ${golden ? '<div class="gnote">النقاط مضاعفة بهالسؤال!</div>' : ''}
  <div class="qtext">${esc(q)}</div></div>`;

// ============ الصفحة الرئيسية ============
function home() {
  const saved = store.get('min-alawwal-host');
  app.innerHTML = `${topBar(null)}
    <section class="hero">
      <div class="hero-buzz" aria-hidden="true"><span>١</span></div>
      <h1>مين الأول؟</h1>
      <p>لعبة أسئلة ترتيب للقعدات: حكم وتنين بيتنافسوا، كل واحد من تلفونه.</p>
      <p class="muted">${BANK.length} سؤال بـ ${CATS.length} فئات</p>
    </section>
    <div class="grid2">
      <div class="card stack">
        <h2>أنا الحكم</h2>
        <p>افتح غرفة، خلي الشباب يمسحوا الباركود، اختار الفئات وابدأ.</p>
        <button id="newHost" class="wide">افتح لعبة جديدة</button>
        ${saved ? `<button id="resume" class="wide ghost">كمّل اللعبة السابقة (${esc(saved.code)})</button>` : ''}
        <a class="trylink" href="trial.html">ما معك حدا هلأ؟ جرّب اللعبة لحالك على تلفون واحد ←</a>
      </div>
      <div class="card stack">
        <h2>أنا لاعب</h2>
        <button id="scanBtn" class="wide">امسح باركود الحكم</button>
        <p>أو اكتب كود الغرفة:</p>
        <form id="joinForm" class="row"><input id="codeIn" type="text" maxlength="6" placeholder="مثلاً K7QX" autocomplete="off" class="codein"><button>ادخل</button></form>
      </div>
    </div>
    <div id="hallBox">${hallHtml()}</div>
    <div id="install" class="card install stack">
      <h2>نزّل اللعبة على تلفونك</h2>
      <p>بتصير إلها أيقونة على الشاشة الرئيسية وبتفتح زي التطبيق.</p>
      <div id="installBody"></div>
    </div>
    <div class="card how">
      <h2>طريقة اللعب</h2>
      <ol class="rules">
        <li>كل سؤال إله قائمة مرتبة (مثلاً أكبر 10 دول مساحة). القائمة بتبين بس عند الحكم.</li>
        <li>بعد العد التنازلي بتفتح الكبسة، واللي بيكبس أسرع بياخد الدور.</li>
        <li>صاحب الدور بيحكي جواب بصوت عالي قبل ما يخلص الوقت، والحكم بيكبس عليه من القائمة أو بيكبس "غلط".</li>
        <li>إذا جوابك هو <b>الأعلى بالترتيب من اللي لسا ما انحكوا</b> بتكمل. إذا صح بس مش الأعلى، بتاخد نقاطه والدور بيروح للتاني.</li>
        <li>النقاط حسب الترتيب، و<b>${STREAK} أجوبة "أعلى" ورا بعض</b> = ${STREAK_BONUS} نقاط بونص 🔥</li>
        <li>كل لاعب معه 3 جوكرات مرة وحدة: <b>دبل</b> (نقاط جوابك الجاي ×2)، <b>مرّر</b> (بتمرر الدور بدون ما تخسر)، و<b>تلميح</b> (أول حرف من الجواب الأعلى).</li>
        <li><b>المضاعِف ⭐</b>: آخر 3 أسئلة نقاطها ×2، فالنتيجة بتنقلب بآخر اللعبة!</li>
        <li><b>وضع الفرق 👥</b>: كل واحد بيدخل من تلفونه وبيختار فريقه. لاعب من كل فريق بيكبس (المواجهة)، والفريق الفايز بيقرر <b>يلعب أو يمرّر</b>. الفريق بيجاوب بالدور، وكل جواب صح بيروح للبنك. <b>3 أخطاء</b> = الفريق الثاني عنده فرصة وحدة <b>يسرق البنك</b> كله!</li>
        <li>السؤال بيخلص لما تنحكى كل الأجوبة، أو لما التنين يغلطوا ورا بعض.</li>
      </ol>
    </div>`;
  setupInstall();
  document.getElementById('newHost').onclick = () => { store.del('min-alawwal-host'); startHost(null); };
  const r = document.getElementById('resume'); if (r) r.onclick = () => startHost(saved);
  document.getElementById('scanBtn').onclick = scan;
  document.getElementById('joinForm').onsubmit = e => {
    e.preventDefault();
    const c = document.getElementById('codeIn').value.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (c) location.href = joinUrl(c);
  };
  app.onclick = e => {
    const b = e.target.closest('#hallClear'); if (!b) return;
    if (b.dataset.sure) { store.del(HALL); document.getElementById('hallBox').innerHTML = ''; }
    else { b.dataset.sure = 1; b.textContent = 'متأكد؟ اكبس كمان مرة'; }
  };
}

// ============ الحكم ============
function startHost(resume) {
  let S = resume || {
    code: DEMO && params.get('code') ? params.get('code') : rid(4), phase: 'lobby', players: [], score: {}, cats: CATS.slice(), count: 10,
    qList: [], qi: 0, turn: null, revealed: {}, misses: 0, end: null, msg: '', ev: null, used: [],
  };
  // إعدادات وحالات جديدة (عشان الألعاب المحفوظة من النسخة القديمة)
  S.set = S.set || { timer: DEF_TIMER, jokers: true, golden: true };
  S.jok = S.jok || {}; S.dbl = S.dbl || {}; S.streak = S.streak || {}; S.hint = S.hint || null;
  S.set.mode = S.set.mode || (DEMO && params.get('mode') === 'teams' ? 'teams' : 'classic');
  S.teamNames = S.teamNames || [null, null]; S.rot = S.rot || {};
  if (S.phase === 'count') S.phase = 'ready';
  let status = 'wait', cdT = null, tT = null;
  const hist = [], lastReact = {};
  keepAwake.on = true; keepAwake();
  history.replaceState(null, '', location.pathname + '?host=' + S.code + (DEMO ? '&demo=1' : LOCAL ? '&local=1' : ''));
  const net = hostNet(S.code, onMsg, st => { status = st; render(); });

  // "الطرف" = لاعب (لاعب ضد لاعب) أو فريق (T0 / T1) — النقاط والدور والجوكرات كلها حسب الطرف
  const TEAM = () => S.set.mode === 'teams';
  const P = pid => S.players.find(p => p.pid === pid);
  const mem = t => S.players.filter(p => p.team === t);
  const tName = t => S.teamNames[t] || ['الوردي', 'الأزرق'][t];
  const sides = () => TEAM()
    ? [0, 1].map(t => ({ pid: 'T' + t, name: tName(t), online: mem(t).some(p => p.online !== false), sub: mem(t).map(p => p.name).join('، ') }))
    : S.players.slice(0, 2).map(p => ({ pid: p.pid, name: p.name, online: p.online }));
  const sideOf = pid => { const p = P(pid); return !p ? null : TEAM() ? 'T' + p.team : pid; };
  const idx = side => sides().findIndex(x => x.pid === side);
  const other = side => (sides().find(x => x.pid !== side) || {}).pid || null;
  const nm = side => (sides().find(x => x.pid === side) || P(side) || {}).name || '؟';
  const pname = pid => (P(pid) || {}).name || '؟';
  const canPlay = () => TEAM() ? mem(0).length > 0 && mem(1).length > 0 : S.players.length === 2;
  const Q = () => BANK[S.qList[S.qi]];
  // المضاعِف: آخر 3 أسئلة (أو 2 بلعبة قصيرة) نقاطها ×2
  const mulN = () => S.qList.length >= 10 ? 3 : S.qList.length >= 5 ? 2 : 1;
  const golden = () => S.set.golden && S.qList.length > 1 && S.qi >= S.qList.length - mulN();
  const topIdx = () => { const q = Q(); let best = -1; q.a.forEach((x, j) => { if (S.revealed[j] == null && (best < 0 || x.r < q.a[best].r)) best = j; }); return best; };

  // الدور والمؤقت
  function setTurn(pid) {
    S.turn = pid; S.paused = false; S.timeup = false;
    S.deadline = pid && S.set.timer ? Date.now() + S.set.timer * 1000 : null;
  }
  function turnTo(side, who) { setTurn(side); S.who = who || null; }
  // الدور بيلف على أعضاء الفريق واحد ورا الثاني
  function nextWho(side) {
    const list = mem(+side.slice(1));
    if (!list.length) return turnTo(side, null);
    S.rot[side] = ((S.rot[side] ?? -1) + 1) % list.length;
    turnTo(side, list[S.rot[side]].pid);
  }
  function resetQ() { S.bank = 0; S.strikes = 0; S.stage = null; S.face = null; S.control = null; S.who = null; }
  function faceWin(side, msg) {
    S.phase = 'choose'; S.turn = side; S.who = null; S.deadline = null; S.paused = false; S.timeup = false; S.stage = null;
    S.msg = `${msg} — ${nm(side)} ربحوا المواجهة: بتلعبوا ولا بتمرّروا؟`;
  }
  function award(side, msg) {
    const b = S.bank || 0;
    if (side) S.score[side] = (S.score[side] || 0) + b;
    S.msg = side ? `${msg} — ${nm(side)} أخدوا البنك (+${b})` : msg;
    S.phase = 'reveal'; S.end = 'all'; turnTo(null); S.hint = null; S.stage = null;
  }
  function armTimer() {
    clearTimeout(tT);
    if (S.phase !== 'answer' || !S.deadline) return;
    const turn = S.turn, dl = S.deadline;
    if (S.timeup) return;
    tT = setTimeout(() => {
      if (S.phase !== 'answer' || S.turn !== turn || S.deadline !== dl) return;
      S.timeup = true; S.msg = `خلص الوقت على ${nm(turn)} — الحكم بيقرر: صح ولا غلط؟`; sfx.miss(); commit('timeup');
    }, Math.max(0, dl - Date.now()) + 300);
  }

  function pub() {
    const q = ['ready', 'count', 'buzz', 'answer', 'choose', 'reveal'].includes(S.phase) ? Q() : null, g = q && golden();
    return {
      code: S.code, phase: S.phase, qi: S.qi, total: S.qList.length, turn: S.turn, misses: S.misses, end: S.end, msg: S.msg, ev: S.ev,
      players: sides(), members: S.players.map(p => ({ pid: p.pid, name: p.name, online: p.online, team: p.team })), score: S.score,
      mode: S.set.mode, stage: S.stage || null, who: S.who || null, bank: S.bank || 0, strikes: S.strikes || 0,
      set: S.set, jok: S.jok, dbl: S.dbl, streak: S.streak, golden: g, paused: !!S.paused, timeup: !!S.timeup,
      tl: S.phase === 'answer' && S.deadline ? S.deadline - Date.now() : null,
      q: q && { cat: q.cat, q: q.q, slots: q.a.map((x, i) => (S.revealed[i] != null || S.phase === 'reveal')
        ? { t: x.t, r: x.r, p: ptsOf(x.p, g), by: S.revealed[i] ?? null }
        : { r: x.r, p: ptsOf(x.p, g), h: S.hint && S.hint.i === i ? S.hint.l : undefined }) },
    };
  }
  function commit(ev) {
    if (ev) S.ev = { k: ev, n: Date.now() };
    store.set('min-alawwal-host', S);
    net.broadcast({ t: 'state', s: pub() });
    armTimer();
    render();
  }
  function act(fn, ev) {
    hist.push(JSON.stringify(S)); if (hist.length > 80) hist.shift();
    fn(); commit(typeof ev === 'function' ? ev() : ev);
  }
  function undo() {
    if (!hist.length) return;
    const keep = S.players; S = JSON.parse(hist.pop()); S.players = keep;
    if (S.phase === 'answer') setTurn(S.turn);
    if (S.phase === 'count') S.phase = 'ready';
    S.msg = 'الحكم رجّع آخر خطوة'; commit('undo');
  }

  function onMsg(pid, m) {
    if (!pid) return;
    const p = P(pid);
    if (m.t === 'hello' || m.t === 'join') {
      const name = String(m.name || '').trim().slice(0, 20);
      if (p) { p.online = true; if (name) p.name = name; }
      else if (m.t === 'join' && name) {
        if (S.players.length < MAX_PLAYERS && (S.phase === 'lobby' || TEAM())) {
          S.players.push({ pid, name, online: true, team: mem(0).length <= mem(1).length ? 0 : 1 });
          if (!TEAM()) S.score[pid] = S.score[pid] || 0;
          sfx.hit();
        } else net.send(pid, { t: 'full' });
      }
      commit();
      net.send(pid, { t: 'state', s: pub() });
    } else if (m.t === 'leave') {
      if (p) { p.online = false; commit(); }
    } else if (m.t === 'buzz') {
      if (S.phase === 'buzz' && p) {
        act(() => {
          const side = sideOf(pid); S.phase = 'answer'; S.misses = 0;
          if (TEAM()) { turnTo(side, pid); S.stage = 'face1'; S.msg = `${p.name} (${nm(side)}) كبس الأول! جواب أعلى بالترتيب بيربح المواجهة`; }
          else { setTurn(pid); S.msg = `${p.name} كبس الأول!`; }
        }, 'buzz');
        sfx.buzz();
      }
    } else if (m.t === 'joker') {
      if (p && S.turn === sideOf(pid)) A.joker(m.k);
    } else if (m.t === 'choose') {
      if (p && S.phase === 'choose' && S.turn === sideOf(pid)) A.choose(m.v);
    } else if (m.t === 'team') {
      if (p && S.phase === 'lobby' && TEAM()) { p.team = m.v === 1 ? 1 : 0; commit(); }
    } else if (m.t === 'react') {
      if (!REACTS.includes(m.e)) return;
      const now = Date.now(); if (now - (lastReact[pid] || 0) < 700) return; lastReact[pid] = now;
      const i = idx(sideOf(pid)), name = p ? p.name : '';
      net.broadcast({ t: 'react', e: m.e, i, name }); flyReact(m.e, i, name);
    }
  }

  // --- أفعال الحكم ---
  const A = {
    cat(c){ S.cats = S.cats.includes(c) ? S.cats.filter(x => x !== c) : [...S.cats, c]; commit(); },
    cats(k){ S.cats = k === 'all' ? CATS.slice() : k === 'ball' ? CATS.filter(c => FOOTBALL.includes(c)) : k === 'noball' ? CATS.filter(c => !FOOTBALL.includes(c)) : []; commit(); },
    count(n){ S.count = n; commit(); },
    timer(n){ S.set.timer = n; commit(); },
    tog(k){ if (k === 'jokers' || k === 'golden') { S.set[k] = !S.set[k]; commit(); } },
    remove(pid){ S.players = S.players.filter(p => p.pid !== pid); if (!TEAM()) delete S.score[pid]; net.send(pid, { t: 'kicked' }); commit(); },
    mode(v){
      S.set.mode = v === 'teams' ? 'teams' : 'classic';
      S.players.forEach(p => { if (p.team !== 0 && p.team !== 1) p.team = mem(0).length <= mem(1).length ? 0 : 1; });
      commit();
    },
    move(pid){ const p = P(pid); if (p) { p.team = p.team === 1 ? 0 : 1; commit(); } },
    tname(t){ t = +t; const n = prompt('اسم الفريق:', tName(t)); if (n != null) { S.teamNames[t] = n.trim().slice(0, 20) || null; commit(); } },
    start(){
      const pool = shuffle(BANK.filter(q => S.cats.includes(q.cat)));
      const fresh = pool.filter(q => !S.used.includes(q.id));
      const pick = (fresh.length >= S.count ? fresh : [...fresh, ...pool.filter(q => S.used.includes(q.id))]).slice(0, S.count);
      if (!pick.length || !canPlay()) return;
      act(() => {
        S.gid = rid(10);
        S.qList = pick.map(q => q.id); S.used = [...new Set([...S.used, ...S.qList])];
        S.qi = 0; S.phase = 'ready'; S.revealed = {}; setTurn(null); S.misses = 0; S.end = null; S.msg = ''; S.hint = null;
        S.dbl = {}; S.streak = {}; S.jok = {}; S.score = {}; S.rot = {}; resetQ();
        sides().forEach(x => { S.score[x.pid] = 0; S.jok[x.pid] = S.set.jokers ? { dbl: 1, pass: 1, hint: 1 } : {}; });
      }, 'start');
    },
    open(){
      act(() => { S.phase = 'count'; S.msg = ''; S.stage = null; S.face = null; }, 'count');
      clearTimeout(cdT); cdT = setTimeout(() => { if (S.phase === 'count') { S.phase = 'buzz'; commit('open'); beep(990, .25, 'square'); } }, 3000);
    },
    give(side){ act(() => { S.phase = 'answer'; turnTo(side, null); S.stage = TEAM() ? 'face1' : null; S.misses = 0; S.msg = `الحكم أعطى الدور لـ ${nm(side)}`; }, 'buzz'); },
    choose(v){
      if (S.phase !== 'choose') return;
      act(() => {
        const c = v === 'pass' ? other(S.turn) : S.turn;
        S.control = c; S.stage = 'play'; S.strikes = 0; S.phase = 'answer'; nextWho(c);
        S.msg = `${v === 'pass' ? `${nm(other(c))} مرّروها — ` : ''}${nm(c)} بيلعبوا! أول واحد بيجاوب: ${pname(S.who)}`;
      }, 'buzz');
      sfx.buzz();
    },
    swap(){
      const inGame = new Set(S.qList);
      const alt = shuffle(BANK.filter(q => S.cats.includes(q.cat) && !inGame.has(q.id)));
      if (!alt.length) return;
      act(() => { S.qList[S.qi] = alt[0].id; S.used = [...new Set([...S.used, alt[0].id])]; S.msg = 'تبدّل السؤال'; S.hint = null; }, 'swap');
    },
    pick(i){
      if (TEAM()) return teamPick(i);
      const q = Q(); if (!S.turn || S.revealed[i] != null) return;
      const top = Math.min(...q.a.filter((x, j) => S.revealed[j] == null).map(x => x.r));
      const a = q.a[i], who = S.turn, isTop = a.r === top;
      const allDone = q.a.every((x, j) => j === i || S.revealed[j] != null);
      const willFire = isTop && ((S.streak[who] || 0) + 1) % STREAK === 0;
      const ev = allDone ? 'end' : willFire ? 'fire' : isTop ? 'hit' : 'pass';
      act(() => {
        const mult = (S.dbl[who] ? 2 : 1) * (golden() ? 2 : 1), pts = a.p * mult;
        S.revealed[i] = who; S.score[who] = (S.score[who] || 0) + pts; S.misses = 0;
        if (S.hint && S.hint.i === i) S.hint = null;
        const xs = S.dbl[who] ? ' بالدبل' : ''; S.dbl[who] = false;
        let bonus = '';
        if (isTop) {
          S.streak[who] = (S.streak[who] || 0) + 1;
          if (S.streak[who] % STREAK === 0) { S.score[who] += STREAK_BONUS; bonus = ` 🔥 نار! ${S.streak[who]} ورا بعض (+${STREAK_BONUS})`; }
        } else S.streak[who] = 0;
        if (q.a.every((x, j) => S.revealed[j] != null)) {
          S.phase = 'reveal'; S.end = 'all'; setTurn(null); S.hint = null; S.msg = `"${a.t}" صح (+${pts}${xs}) — وانحكت كل الأجوبة!${bonus}`;
        } else if (isTop) {
          setTurn(who); S.msg = `"${a.t}" صح وهو الأعلى (+${pts}${xs}) — ${nm(who)} بيكمل${bonus}`;
        } else {
          setTurn(other(who)); S.msg = `"${a.t}" صح (+${pts}${xs}) بس في جواب أعلى منه — الدور لـ ${nm(S.turn)}`;
        }
      }, ev);
      sfx[ev]();
      if (ev === 'end') confetti(90); else if (ev === 'fire') confetti(120); else if (isTop) confetti(40);
    },
    wrong(why){
      if (!S.turn) return;
      if (TEAM()) return teamWrong(why);
      const who = S.turn, late = why === 'timeout' || S.timeup;
      act(() => {
        S.misses++; S.dbl[who] = false; S.streak[who] = 0;
        const what = late ? `خلص الوقت على ${nm(who)}` : `${nm(who)} ما عرف`;
        if (S.misses >= 2) { S.phase = 'reveal'; S.end = 'nobody'; setTurn(null); S.hint = null; S.msg = `${what} كمان — خلص السؤال`; }
        else { setTurn(other(who)); S.msg = `${what} — الدور لـ ${nm(S.turn)}`; }
      }, late ? 'timeout' : 'miss');
      sfx.miss();
    },
    joker(k){
      const who = S.turn; if (!who || S.phase !== 'answer' || !JOKERS[k]) return;
      const left = S.jok[who] || {}; if (!left[k]) return;
      if (k === 'pass' && TEAM()) return;
      if (k === 'dbl' && S.dbl[who]) return;
      const ti = topIdx(); if (k === 'hint' && ti < 0) return;
      act(() => {
        S.jok[who] = { ...left, [k]: 0 };
        if (k === 'dbl') { S.dbl[who] = true; S.msg = `${nm(who)} لعب جوكر الدبل! جوابه الجاي نقاطه ×2`; }
        if (k === 'pass') { const o = other(who); setTurn(o); S.msg = `${nm(who)} لعب جوكر "مرّر" — الدور لـ ${nm(o)}`; }
        if (k === 'hint') { S.hint = { i: ti, l: firstLetter(Q().a[ti].t) }; S.msg = `تلميح لـ ${nm(who)}: الجواب الأعلى بيبلش بحرف "${S.hint.l}"`; }
      }, 'joker');
      sfx.joker();
    },
    more(){ if (S.phase !== 'answer' || !S.turn) return; setTurn(S.turn); S.msg = `الحكم أعطى ${nm(S.turn)} وقت زيادة`; commit(); },
    pause(){
      if (S.phase !== 'answer' || !S.set.timer) return;
      if (S.paused) { setTurn(S.turn); S.msg = 'رجع الوقت يمشي'; }
      else { S.paused = true; S.deadline = null; S.msg = 'الحكم وقّف الوقت'; }
      commit();
    },
    endq(){ act(() => { if (TEAM() && S.control) award(S.control, 'الحكم أنهى السؤال'); else { S.phase = 'reveal'; S.end = 'ref'; setTurn(null); S.hint = null; S.stage = null; S.msg = 'الحكم أنهى السؤال'; } }, 'end'); },
    next(){
      act(() => {
        S.qi++; S.revealed = {}; setTurn(null); S.misses = 0; S.end = null; S.msg = ''; S.hint = null; resetQ();
        S.phase = S.qi >= S.qList.length ? 'over' : 'ready';
        if (S.phase === 'ready' && golden()) S.msg = S.qi === S.qList.length - mulN() ? `⭐ بلشت جولات المضاعِف — آخر ${mulN()} أسئلة نقاطها ×2!` : '⭐ مضاعِف — نقاط هالسؤال ×2!';
      }, S.qi + 1 >= S.qList.length ? 'over' : 'next');
      if (S.phase === 'over') { hallSave(S.gid, sides(), S.score); sfx.end(); confetti(220); }
    },
    again(){ act(() => { S.phase = 'lobby'; S.qList = []; S.qi = 0; S.msg = ''; S.score = {}; sides().forEach(x => S.score[x.pid] = 0); S.dbl = {}; S.streak = {}; S.jok = {}; resetQ(); }, 'lobby'); },
    undo,
    react(e){ if (!REACTS.includes(e)) return; net.broadcast({ t: 'react', e, i: -1, name: 'الحكم' }); flyReact(e, -1, 'الحكم'); },
    copy(){ const u = joinUrl(S.code); try { navigator.clipboard.writeText(u).then(() => flash('انتسخ اللينك'), () => flash('انسخه يدوياً')); } catch { flash('انسخه يدوياً'); } },
    share(){ const u = joinUrl(S.code); if (navigator.share) navigator.share({ title: 'مين الأول؟', text: 'ادخل على اللعبة', url: u }).catch(() => {}); else A.copy(); },
    quit(){ store.del('min-alawwal-host'); location.href = location.pathname + (LOCAL ? '?local=1' : ''); },
  };
  // ---- وضع الفرق: المواجهة، العب أو مرّر، 3 أخطاء = سرقة ----
  function teamPick(i) {
    const q = Q(); if (S.phase !== 'answer' || !S.turn || S.revealed[i] != null) return;
    const a = q.a[i], side = S.turn;
    const top = Math.min(...q.a.filter((x, j) => S.revealed[j] == null).map(x => x.r)), isTop = a.r === top;
    let ev = 'hit';
    act(() => {
      const pts = a.p * (S.dbl[side] ? 2 : 1) * (golden() ? 2 : 1);
      const xs = S.dbl[side] ? ' بالدبل' : ''; S.dbl[side] = false;
      S.revealed[i] = side; S.bank = (S.bank || 0) + pts;
      if (S.hint && S.hint.i === i) S.hint = null;
      const said = `"${a.t}" صح (+${pts}${xs})`;
      const done = q.a.every((x, j) => S.revealed[j] != null);
      if (S.stage === 'steal') { ev = 'fire'; return award(side, `🦹 ${said} — السرقة زبطت!`); }
      if (done) { ev = 'end'; return award(S.stage === 'play' ? S.control : side, `${said} — وانحكت كل الأجوبة!`); }
      if (S.stage === 'face1') {
        if (isTop) faceWin(side, `${said} وهو الأعلى`);
        else { S.face = { first: side, beat: a.r }; S.stage = 'face2'; turnTo(other(side), null); ev = 'pass'; S.msg = `${said} بس مش الأعلى — ${nm(S.turn)}: جاوبوا أعلى منه بتاخدوا المواجهة`; }
      } else if (S.stage === 'face2') {
        if (a.r < S.face.beat) faceWin(side, `${said} وأعلى`);
        else { ev = 'pass'; faceWin(S.face.first, `${said} بس مش أعلى من جواب ${nm(S.face.first)}`); }
      } else { nextWho(side); S.msg = `${said} — كمّلوا! الجاي: ${pname(S.who)}`; }
    }, () => ev);
    sfx[ev]();
    if (ev === 'end') confetti(90); else if (ev === 'fire') confetti(160); else if (isTop) confetti(40);
  }
  function teamWrong(why) {
    const side = S.turn, late = why === 'timeout' || S.timeup;
    let ev = late ? 'timeout' : 'miss';
    act(() => {
      S.dbl[side] = false;
      const who = S.who ? pname(S.who) : nm(side);
      const what = late ? `خلص الوقت على ${who}` : `${who} غلط`;
      if (S.stage === 'face1') {
        S.face = { first: null, beat: 999 }; S.stage = 'face2'; turnTo(other(side), null);
        S.msg = `${what} — فرصة لـ ${nm(S.turn)}: أي جواب صح بيربّحهم المواجهة`;
      } else if (S.stage === 'face2') {
        if (S.face && S.face.first) faceWin(S.face.first, what);
        else { S.phase = 'ready'; S.stage = null; S.face = null; turnTo(null); S.msg = `${what} كمان — التنين غلطوا! افتح الكبسة من جديد`; }
      } else if (S.stage === 'play') {
        S.strikes = (S.strikes || 0) + 1;
        if (S.strikes >= STRIKES) { S.stage = 'steal'; turnTo(other(side), null); S.msg = `${what} — ${STRIKES} أخطاء! ${nm(S.turn)} عندهم فرصة وحدة يسرقوا ${S.bank || 0} نقطة`; }
        else { nextWho(side); S.msg = `${what} (${S.strikes}/${STRIKES}) — الجاي: ${pname(S.who)}`; }
      } else if (S.stage === 'steal') { ev = 'end'; award(S.control, `${what} — ما زبطت السرقة!`); }
    }, () => ev);
    sfx.miss();
  }

  let flashT; function flash(t){ const el = document.getElementById('flash'); if (el) { el.textContent = t; clearTimeout(flashT); flashT = setTimeout(() => el.textContent = '', 2000); } }

  const NUM = ['count', 'pick', 'timer'];
  app.onclick = e => {
    const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
    const k = b.dataset.a, fn = A[k];
    if (fn) fn(b.dataset.v != null ? (NUM.includes(k) ? +b.dataset.v : b.dataset.v) : undefined);
  };

  const scores = () => scoreBoard({ ...S, players: sides(), mode: S.set.mode }, null);
  const bank = () => bankHtml(S.set.mode, S.bank, S.stage, S.strikes);
  const jokerRow = (pid, attr) => {
    if (!S.set.jokers || !pid) return '';
    const left = S.jok[pid] || {};
    return `<div class="jokers">${Object.entries(JOKERS).filter(([k]) => !(k === 'pass' && TEAM())).map(([k, label]) =>
      `<button class="jk ${k}" ${attr}="${k}" ${left[k] && !(k === 'dbl' && S.dbl[pid]) ? '' : 'disabled'}>${label}</button>`).join('')}</div>`;
  };

  function render() {
    const bar = topBar(status);
    countdown(S.phase === 'count');
    if (S.phase === 'lobby') return renderLobby(bar);
    if (S.phase === 'over') return renderOver(bar);
    const q = Q(), ready = canPlay(), g = golden();
    setTimer(S.phase === 'answer' && S.deadline ? S.deadline - Date.now() : null, S.set.timer * 1000);
    const top = Math.min(...q.a.filter((x, j) => S.revealed[j] == null).map(x => x.r));
    const canPick = S.phase === 'answer';
    const rows = q.a.map((x, i) => {
      const by = S.revealed[i], bi = by != null ? idx(by) : -1;
      const cls = by != null ? `by${bi}` : (S.phase === 'reveal' ? 'miss' : (canPick && x.r === top ? 'top' : ''));
      const fl = by != null || S.phase === 'reveal' ? flipCls(S.qi + ':' + i) : '';
      const hint = S.hint && S.hint.i === i && by == null ? '<span class="tag hintt">تلميح</span>' : '';
      return `<li style="--d:${i}"><button class="ans ${cls} ${fl}" data-a="pick" data-v="${i}" ${!canPick || by != null ? 'disabled' : ''}>
        <span class="rk">${x.r}</span><span class="tx">${esc(x.t)}${by == null && canPick && x.r === top ? '<span class="tag">الأعلى</span>' : ''}${hint}${by != null ? ` <small>— ${esc(nm(by))}</small>` : ''}</span><span class="pts">${ptsOf(x.p, g)} نقطة</span></button></li>`;
    }).join('');
    let ctrl = '', banner = '';
    if (S.phase === 'ready') {
      banner = `<div class="msg">اقرأ السؤال بصوت عالي، وبعدين افتح الكبسة</div>`;
      ctrl = `<button class="hot" data-a="open" ${ready ? '' : 'disabled'}>افتح الكبسة</button><button class="ghost" data-a="swap">بدّل السؤال</button>`;
    } else if (S.phase === 'count') {
      banner = cdHtml();
    } else if (S.phase === 'buzz') {
      banner = `<div class="msg live">الكبسة مفتوحة… مين الأسرع؟</div>`;
      ctrl = sides().map(p => `<button class="ghost" data-a="give" data-v="${esc(p.pid)}">أعطِ الدور لـ ${esc(p.name)}</button>`).join('') + `<button class="ghost" data-a="endq">ولا حدا كبس — أنهِ السؤال</button>`;
    } else if (S.phase === 'choose') {
      banner = `<div class="turnbar p${idx(S.turn)}"><small>ربحوا المواجهة</small>${esc(nm(S.turn))}</div>${bank()}<p class="muted center">الفريق بيقرر من تلفوناتهم، أو إنت عنهم:</p>`;
      ctrl = `<button class="hot" data-a="choose" data-v="play">بيلعبوا 💪</button><button class="ghost" data-a="choose" data-v="pass">بيمرّروها لـ ${esc(nm(other(S.turn)))} 👉</button>`;
    } else if (S.phase === 'answer' && TEAM()) {
      const st = S.stage, f = S.face || {};
      const wl = st === 'face1' ? `غلط ✗ — فرصة لـ ${esc(nm(other(S.turn)))}`
        : st === 'face2' ? (f.first ? `غلط ✗ — المواجهة لـ ${esc(nm(f.first))}` : 'غلط ✗ — كبسة من جديد')
        : st === 'steal' ? `غلط ✗ — البنك لـ ${esc(nm(S.control))}`
        : `غلط ✗ (خطأ ${(S.strikes || 0) + 1} من ${STRIKES})`;
      banner = `${STAGE_TXT[st] ? `<div class="stagetag">${STAGE_TXT[st]}</div>` : ''}
        <div class="turnbar p${idx(S.turn)}"><small>الدور لـ</small>${esc(nm(S.turn))}<small>${S.who ? `بيجاوب: ${esc(pname(S.who))}` : 'أي حدا من الفريق'}</small></div>
        ${bank()}${S.set.timer ? timerHtml(S.paused) : ''}
        ${S.set.jokers ? jokerRow(S.turn, 'data-a="joker" data-v') : ''}
        <div class="decide${S.timeup ? ' up' : ''}">${S.timeup ? '<b>⏰ خلص الوقت!</b>' : ''}<span>✓ إذا جوابه صح ← اكبس عليه من القائمة تحت</span><span>✗ إذا غلط أو ما جاوب ← اكبس "غلط"</span></div>`;
      ctrl = `<button class="bad" data-a="wrong">${wl}</button>${S.set.timer && !S.timeup ? `<button class="ghost" data-a="pause">${S.paused ? '▶ كمّل الوقت' : '⏸ وقّف الوقت'}</button>` : ''}${S.timeup ? '<button class="ghost" data-a="more">⏱ أعطيه وقت كمان</button>' : ''}<button class="ghost" data-a="endq">أنهِ السؤال</button>`;
    } else if (S.phase === 'answer') {
      const ti = idx(S.turn);
      banner = `<div class="turnbar p${ti}"><small>الدور لـ</small>${esc(nm(S.turn))}${S.dbl[S.turn] ? ' <span class="bdg x2">×2</span>' : ''}</div>
        ${S.set.timer ? timerHtml(S.paused) : ''}
        ${S.set.jokers ? `<p class="muted center">جوكرات ${esc(nm(S.turn))} (اللاعب بيلعبها من تلفونه، أو إنت عنه):</p>${jokerRow(S.turn, 'data-a="joker" data-v')}` : ''}`;
      banner += `<div class="decide${S.timeup ? ' up' : ''}">${S.timeup ? '<b>⏰ خلص الوقت!</b>' : ''}<span>الدور ما بينتقل إلا لما تقرر إنت:</span><span>✓ إذا جوابه صح ← اكبس عليه من القائمة تحت</span><span>✗ إذا غلط أو ما جاوب ← اكبس "غلط"</span></div>`;
      ctrl = `<button class="bad" data-a="wrong">${S.misses >= 1 ? 'غلط ✗ — خلص السؤال' : `غلط ✗ — انقل الدور لـ ${esc(nm(other(S.turn)))}`}</button>${S.set.timer && !S.timeup ? `<button class="ghost" data-a="pause">${S.paused ? '▶ كمّل الوقت' : '⏸ وقّف الوقت'}</button>` : ''}${S.timeup ? '<button class="ghost" data-a="more">⏱ أعطيه وقت كمان</button>' : ''}<button class="ghost" data-a="endq">أنهِ السؤال</button>`;
    } else if (S.phase === 'reveal') {
      banner = bank() ;
      ctrl = `<button class="hot" data-a="next">${S.qi + 1 >= S.qList.length ? 'شوف النتيجة النهائية' : 'السؤال الجاي ←'}</button>`;
    }
    app.innerHTML = `${bar}${scores()}
      ${qcard(q.cat, q.q, S.qi, S.qList.length, g, ` · غرفة ${esc(S.code)}`)}
      ${S.msg ? `<div class="msg">${esc(S.msg)}</div>` : ''}${banner}
      ${canPick ? '<p class="muted">اكبس على الجواب اللي انحكى:</p>' : ''}
      <ol class="board">${rows}</ol>
      <div class="controls">${ctrl}<button class="ghost" data-a="undo" ${hist.length ? '' : 'disabled'}>↶ تراجع</button></div>
      ${ready ? '' : `<p class="err">${TEAM() ? 'في فريق فاضي — لازم لاعب واحد على الأقل بكل فريق.' : 'في لاعب ناقص — الكبسة ما بتفتح إلا بوجود لاعبين.'}</p>`}
      ${reactBar('data-a="react" data-v')}`;
    document.body.classList.add('has-reacts');
  }

  function renderLobby(bar) {
    document.body.classList.remove('has-reacts');
    const u = joinUrl(S.code);
    let qrImg = '';
    try { const qr = qrcode(0, 'M'); qr.addData(u); qr.make(); qrImg = `<img alt="باركود الدخول" src="${qr.createDataURL(8, 2)}">`; } catch {}
    const counts = Object.fromEntries(CATS.map(c => [c, BANK.filter(q => q.cat === c).length]));
    const avail = BANK.filter(q => S.cats.includes(q.cat)).length;
    app.innerHTML = `${bar}
      <div class="grid2">
        <div class="card stack">
          <h2>خلي الشباب يدخلوا</h2>
          <div class="qr">${qrImg}</div>
          <p class="muted">اللي عنده التطبيق: يفتحه ويكبس "امسح باركود الحكم". واللي ما عنده: يمسح بكاميرا التلفون.</p>
          <div class="code">${esc(S.code)}</div>
          <div class="link">${esc(u)}</div>
          <div class="row two"><button class="ghost" data-a="copy">انسخ اللينك</button><button class="ghost" data-a="share">شارك</button></div>
          <div id="flash" class="muted" aria-live="polite"></div>
        </div>
        <div class="card stack">
          <h2>طريقة اللعب</h2>
          <div class="count"><button class="chip ${TEAM() ? '' : 'on'}" data-a="mode" data-v="classic" aria-pressed="${!TEAM()}">👤 لاعب ضد لاعب</button><button class="chip ${TEAM() ? 'on' : ''}" data-a="mode" data-v="teams" aria-pressed="${TEAM()}">👥 فرق</button></div>
          <p class="muted">${TEAM() ? 'فرق: مواجهة بالكبسة ← الفريق الفايز بيلعب أو بيمرّر ← كل الفريق بيجاوب بالدور ← 3 أخطاء والفريق الثاني بيسرق البنك.' : 'لاعبين، كل واحد لحاله. اللي بيقول الجواب الأعلى بيكمل.'}</p>
          <h2>اللاعبين (${S.players.length})</h2>
          ${TEAM() ? `<div class="tcols">${[0, 1].map(t => `<div class="tcol">
              <div class="thead p${t}"><b class="grow">${esc(tName(t))}</b><button class="ghost small" data-a="tname" data-v="${t}" aria-label="غيّر اسم الفريق">✎</button></div>
              ${mem(t).map(p => `<div class="slot p${t}"><span class="grow">${esc(p.name)}</span>${p.online ? '' : '<small>مش متصل</small>'}<button class="ghost small" data-a="move" data-v="${esc(p.pid)}" aria-label="انقله للفريق الثاني">⇄</button><button class="ghost small" data-a="remove" data-v="${esc(p.pid)}">شيل</button></div>`).join('') || '<div class="slot wait"><span class="dot"></span>ولا حدا لسا</div>'}
            </div>`).join('')}</div>`
          : `<div>${[0, 1].map(i => { const p = S.players[i]; return p
            ? `<div class="slot p${i}"><span class="dot"></span><span class="grow">${esc(p.name)}</span>${p.online ? '' : '<small class="muted">مش متصل</small>'}<button class="ghost small" data-a="remove" data-v="${esc(p.pid)}">شيل</button></div>`
            : `<div class="slot wait"><span class="dot"></span>بانتظار لاعب ${i + 1}…</div>`; }).join('')}
            ${S.players.slice(2).map(p => `<div class="slot"><span class="dot"></span><span class="grow">${esc(p.name)}</span><button class="ghost small" data-a="remove" data-v="${esc(p.pid)}">شيل</button></div>`).join('')}</div>`}
          <h2>الفئات</h2>
          <div class="cats quick"><button class="chip" data-a="cats" data-v="all">الكل</button><button class="chip" data-a="cats" data-v="ball">⚽ كورة بس</button><button class="chip" data-a="cats" data-v="noball">بدون كورة</button><button class="chip" data-a="cats" data-v="none">ولا إشي</button></div>
          <div class="cats">${CATS.map(c => `<button class="chip ${S.cats.includes(c) ? 'on' : ''} ${FOOTBALL.includes(c) ? 'ball' : ''}" data-a="cat" data-v="${esc(c)}" aria-pressed="${S.cats.includes(c)}">${esc(c)} <small>(${counts[c]})</small></button>`).join('')}</div>
          <h2>عدد الأسئلة</h2>
          <div class="count">${[5, 10, 15, 20].map(n => `<button class="chip ${S.count === n ? 'on' : ''}" data-a="count" data-v="${n}">${n}</button>`).join('')}</div>
          <h2>وقت الجواب</h2>
          <div class="count">${TIMER_OPTS.map(([n, l]) => `<button class="chip ${S.set.timer === n ? 'on' : ''}" data-a="timer" data-v="${n}">${l}</button>`).join('')}</div>
          <h2>إضافات</h2>
          <div class="count">
            <button class="chip ${S.set.jokers ? 'on' : ''}" data-a="tog" data-v="jokers" aria-pressed="${S.set.jokers}">الجوكرات</button>
            <button class="chip ${S.set.golden ? 'on' : ''}" data-a="tog" data-v="golden" aria-pressed="${S.set.golden}">⭐ المضاعِف (آخر الأسئلة ×2)</button>
          </div>
          <p class="muted">متوفر ${avail} سؤال بالفئات اللي اخترتها${avail < S.count ? ` — رح تلعبوا ${avail} بس` : ''}.</p>
          <button class="wide hot" data-a="start" ${canPlay() && avail ? '' : 'disabled'}>يلا نبلش!</button>
          ${canPlay() ? '' : `<p class="muted">${TEAM() ? 'لازم يكون بكل فريق لاعب واحد على الأقل.' : S.players.length > 2 ? 'بوضع "لاعب ضد لاعب" لازم يكونوا 2 بس — شيل الزيادة أو اختار "فرق".' : 'لازم يدخل لاعبين عشان تبلش.'}</p>`}
          <button class="link-btn wide" data-a="quit">سكّر الغرفة</button>
        </div>
      </div>`;
  }

  function renderOver(bar) {
    const [a, b] = sides(), sa = S.score[a?.pid] || 0, sb = S.score[b?.pid] || 0;
    const title = sa === sb ? 'تعادل!' : esc((sa > sb ? a : b).name);
    const king = hallTable().rows[0];
    app.innerHTML = `${bar}<div class="winner"><div class="trophy" aria-hidden="true"></div><p>${sa === sb ? 'ما حدا ربح' : 'الفايز'}</p><div class="big">${title}</div></div>${scores()}
      ${king && king.w ? `<p class="center kingline">👑 ملك القعدات لهلأ: <b>${esc(king.n)}</b> (${king.w} فوز)</p>` : ''}
      <div class="controls"><button class="hot" data-a="again">لعبة جديدة بنفس اللاعبين</button><button class="ghost" data-a="undo" ${hist.length ? '' : 'disabled'}>↶ تراجع</button><button class="ghost" data-a="quit">سكّر الغرفة</button></div>
      ${reactBar('data-a="react" data-v')}`;
    document.body.classList.add('has-reacts');
  }

  commit();
}

// ============ اللاعب ============
function startPlayer(code) {
  let pid = (LOCAL && params.get('pid')) || store.get('min-alawwal-pid');
  if (!pid) { pid = rid(12); store.set('min-alawwal-pid', pid); }
  let name = DEMO ? (params.get('name') || '').slice(0, 20) : (LOCAL && params.get('pid')) ? '' : (store.get('min-alawwal-name-' + code) || '');
  let S = null, status = 'wait', full = false, kicked = false, lastEv = 0, pressed = false, lastJoin = 0, lastReact = 0;
  keepAwake.on = true; keepAwake();
  const net = clientNet(code, pid, onMsg, st => { status = st; render(); }, () => ({ t: name ? 'join' : 'hello', name }));

  const me = () => S && (S.members || S.players).find(p => p.pid === pid);
  const TEAMS = () => !!S && S.mode === 'teams';
  // الطرف تبعي: أنا (لاعب ضد لاعب) أو فريقي
  const side = () => { const m = me(); return !m ? null : TEAMS() ? 'T' + m.team : pid; };
  const idx = id => S.players.findIndex(p => p.pid === id);
  const nm = id => (S.players.find(p => p.pid === id) || (S.members || []).find(p => p.pid === id) || {}).name || '؟';
  const myTurn = () => !!S && ((S.phase === 'answer' && S.turn === side() && (!S.who || S.who === pid)) || (S.phase === 'choose' && S.turn === side()));

  function onMsg(m) {
    if (!m || typeof m !== 'object') return;
    if (m.t === 'full') { full = true; render(); return; }
    if (m.t === 'kicked') { kicked = true; store.del('min-alawwal-name-' + code); name = ''; render(); return; }
    if (m.t === 'react') { flyReact(m.e, m.i, String(m.name || '').slice(0, 20)); return; }
    if (m.t !== 'state') return;
    const prev = S; S = m.s; full = full && !me();
    if (DEMO && parent !== window) try { parent.postMessage({ demo: 'p', pid, phase: S.phase, mine: myTurn() }, location.origin); } catch {}
    if (S.phase !== 'buzz') pressed = false;
    setTimer(S.tl, (S.set && S.set.timer || 15) * 1000);
    if (S.ev && S.ev.n !== lastEv) {
      if (lastEv) {
        const k = S.ev.k, mine = S.turn === side();
        if (k === 'buzz') { mine ? (sfx.buzz(), vibrate(200)) : sfx.pass(); }
        else if (k === 'open') { beep(990, .25, 'square'); vibrate(120); }
        else if (k === 'over') { sfx.end(); const w = winnerOf(); if (!w || w === side()) confetti(220); }
        else if (SFX_FOR[k]) sfx[SFX_FOR[k]]();
        if (k === 'hit' && prev && prev.turn === S.turn) confetti(40);
        if (k === 'fire') confetti(120);
        if (k === 'end' && S.end === 'all') confetti(90);
        if ((k === 'pass' || k === 'miss' || k === 'timeout' || k === 'timeup' || k === 'joker') && mine) vibrate([80, 60, 80]);
      }
      lastEv = S.ev.n;
    }
    render();
  }

  const scores = () => scoreBoard(S, side());
  const winnerOf = () => { const [a, b] = S.players; if (!a || !b) return null; const sa = S.score[a.pid] || 0, sb = S.score[b.pid] || 0; return sa === sb ? null : (sa > sb ? a.pid : b.pid); };

  app.onsubmit = e => {
    e.preventDefault();
    const v = (document.getElementById('nameIn') || {}).value || '';
    const n = v.trim().slice(0, 20); if (!n) return;
    name = n; kicked = false; store.set('min-alawwal-name-' + code, name); store.set('min-alawwal-lastname', name);
    beep(1, .01); // يفتح الصوت على الموبايل
    net.send({ t: 'join', name }); net.check(); render();
  };
  app.onpointerdown = e => {
    const b = e.target.closest('#buzz'); if (!b || b.disabled) return;
    e.preventDefault(); pressed = true; vibrate(40); net.send({ t: 'buzz' }); render();
  };
  app.onclick = e => {
    if (e.target.closest('#rename')) { name = ''; store.del('min-alawwal-name-' + code); render(); return; }
    if (e.target.closest('#switchTeam')) { const m = me(); if (m) net.send({ t: 'team', v: m.team === 1 ? 0 : 1 }); return; }
    const c = e.target.closest('[data-c]');
    if (c && !c.disabled) { c.disabled = true; net.send({ t: 'choose', v: c.dataset.c }); return; }
    const j = e.target.closest('[data-j]');
    if (j && !j.disabled) { j.disabled = true; net.send({ t: 'joker', k: j.dataset.j }); return; }
    const r = e.target.closest('[data-r]');
    if (r) { const now = Date.now(); if (now - lastReact > 700) { lastReact = now; net.send({ t: 'react', e: r.dataset.r }); } }
  };

  function render() {
    const bar = topBar(status);
    countdown(!!S && S.phase === 'count');
    const inGame = S && me() && S.phase !== 'lobby';
    document.body.classList.toggle('has-reacts', !!(S && me()));
    if (kicked) { app.innerHTML = `${bar}<div class="card"><h2>الحكم شالك من اللعبة</h2><p>بتقدر تدخل من جديد بكتابة اسمك.</p></div>${nameForm()}`; return; }
    if (!name) { app.innerHTML = `${bar}${nameForm()}`; return; }
    if (!S) { app.innerHTML = `${bar}<div class="card"><h2>أهلاً ${esc(name)}</h2><p>عم نتصل بالحكم (غرفة ${esc(code)})… تأكد إن صفحة الحكم مفتوحة.</p></div>`; return; }
    const m = me();
    if (!m) {
      app.innerHTML = `${bar}<div class="card stack"><h2>${full ? 'اللعبة مليانة' : 'عم ندخلك…'}</h2><p>${full ? 'في لاعبين جوا. بتقدر تتفرج من هون.' : ''}</p></div>${S.phase !== 'lobby' ? scores() + spectate() : ''}`;
      if (!full && Date.now() - lastJoin > 3000) { lastJoin = Date.now(); net.send({ t: 'join', name }); }
      return;
    }
    const rb = reactBar('data-r');
    if (S.phase === 'lobby') {
      const tm = TEAMS() ? `<div class="thead p${m.team} center"><b class="grow">إنت بـ ${esc(nm('T' + m.team))}</b></div><button id="switchTeam" class="ghost">انتقل لـ ${esc(nm('T' + (m.team === 1 ? 0 : 1)))} ⇄</button>` : '';
      app.innerHTML = `${bar}<div class="card stack center"><div class="hero-buzz small" aria-hidden="true"><span>١</span></div><h2>إنت جوا يا ${esc(m.name)}!</h2>${tm}<p>استنى الحكم يختار الفئات ويبلش. وبهالوقت نمّر على ${TEAMS() ? 'الفريق الثاني' : 'صاحبك'} من تحت 😄</p><button id="rename" class="ghost">غيّر اسمي</button></div><div class="gap">${scores()}</div>${rb}`;
      return;
    }
    if (S.phase === 'over') {
      const [a, b] = S.players, sa = S.score[a.pid] || 0, sb = S.score[b?.pid] || 0;
      const w = sa === sb ? null : (sa > sb ? a : b);
      const sub = !w ? 'ما حدا ربح' : (w.pid === side() ? (TEAMS() ? 'مبروك! فريقك فاز' : 'مبروك! إنت الفايز') : 'الفايز');
      app.innerHTML = `${bar}<div class="winner"><div class="trophy" aria-hidden="true"></div><p>${sub}</p><div class="big">${w ? esc(w.name) : 'تعادل!'}</div></div>${scores()}<p class="muted center">استنى الحكم يبلش لعبة جديدة.</p>${rb}`;
      return;
    }
    const q = S.q;
    let mid = '';
    if (S.phase === 'ready') mid = `<div class="buzzwrap"><button id="buzz" class="buzz" disabled>استعد</button></div><p class="center">الحكم عم يقرأ السؤال… الكبسة بتفتح بعد شوي</p>`;
    else if (S.phase === 'count') mid = cdHtml();
    else if (S.phase === 'buzz') mid = `<div class="buzzwrap"><button id="buzz" class="buzz ${pressed ? '' : 'live'}" ${pressed ? 'disabled' : ''}>${pressed ? 'كبست!' : 'اكبس!'}</button></div>`;
    else if (S.phase === 'choose') {
      const ours = S.turn === side();
      mid = (ours ? `<div class="turnbar p${idx(S.turn)} mine"><small>ربحتوا المواجهة!</small>بتلعبوا ولا بتمرّروا؟</div><div class="row two"><button class="hot" data-c="play">نلعب 💪</button><button class="ghost" data-c="pass">نمرّرها 👉</button></div>`
        : `<div class="turnbar p${idx(S.turn)}"><small>${esc(nm(S.turn))} ربحوا المواجهة</small>عم يقرروا يلعبوا ولا يمرّروا…</div>`) + bankHtml(S.mode, S.bank, 'face1', 0);
    }
    else if (S.phase === 'answer' && TEAMS()) {
      const ours = S.turn === side(), meNow = ours && S.who === pid, any = ours && !S.who, left = (S.jok || {})[side()] || {}, ti = idx(S.turn);
      mid = (STAGE_TXT[S.stage] ? `<div class="stagetag">${STAGE_TXT[S.stage]}</div>` : '')
        + (meNow ? `<div class="turnbar p${ti} mine"><small>دورك!</small>احكي جوابك بصوت عالي</div>`
          : any ? `<div class="turnbar p${ti} mine"><small>${S.stage === 'steal' ? 'فرصة السرقة لفريقك!' : 'دور فريقك'}</small>اتفقوا وحدا يحكي الجواب</div>`
          : ours ? `<div class="turnbar p${ti}"><small>دور فريقك — بيجاوب</small>${esc(nm(S.who))}</div>`
          : `<div class="turnbar p${ti}"><small>الدور لـ</small>${esc(nm(S.turn))}${S.who ? `<small>بيجاوب: ${esc(nm(S.who))}</small>` : ''}</div>`)
        + bankHtml(S.mode, S.bank, S.stage, S.strikes)
        + (S.timeup ? `<div class="decide up"><b>⏰ خلص الوقت!</b><span>${ours ? 'إذا حكيتوا الجواب، استنوا الحكم يقرر' : 'استنوا قرار الحكم'}</span></div>` : S.set && S.set.timer ? timerHtml(S.paused) : '')
        + (ours && S.set && S.set.jokers ? `<div class="jokers">${Object.entries(JOKERS).filter(([k]) => k !== 'pass').map(([k, l]) => `<button class="jk ${k}" data-j="${k}" ${left[k] && !(k === 'dbl' && S.dbl[side()]) ? '' : 'disabled'}>${l}</button>`).join('')}</div>` : '');
    }
    else if (S.phase === 'answer') {
      const mine = S.turn === pid, left = (S.jok || {})[pid] || {};
      mid = (mine ? `<div class="turnbar p${idx(S.turn)} mine"><small>دورك!</small>احكي جوابك بصوت عالي</div>` : `<div class="turnbar p${idx(S.turn)}"><small>الدور لـ</small>${esc(nm(S.turn))}</div>`)
        + (S.timeup ? `<div class="decide up"><b>⏰ خلص الوقت!</b><span>${mine ? 'إذا حكيت جوابك، استنى الحكم يقرر' : 'استنوا قرار الحكم'}</span></div>` : S.set && S.set.timer ? timerHtml(S.paused) : '')
        + (mine && S.set && S.set.jokers ? `<div class="jokers">${Object.entries(JOKERS).map(([k, l]) => `<button class="jk ${k}" data-j="${k}" ${left[k] && !(k === 'dbl' && S.dbl[pid]) ? '' : 'disabled'}>${l}</button>`).join('')}</div>` : '');
    }
    const up = S.phase === 'answer' || S.phase === 'choose'; // الدور والوقت فوق عشان يبينوا بدون سكرول
    app.innerHTML = `${bar}${scores()}
      ${up ? mid : ''}
      ${qcard(q.cat, q.q, S.qi, S.total, S.golden)}
      ${S.msg ? `<div class="msg">${esc(S.msg)}</div>` : ''}
      ${up ? '' : mid}
      ${board(q)}${inGame ? rb : ''}`;
  }
  function board(q) {
    return `<ol class="board">${q.slots.map((s, i) => {
      const cls = s.t == null ? 'hidden' + (s.h ? ' hinted' : '') : (s.by != null ? 'by' + idx(s.by) : 'miss') + ' ' + flipCls(S.qi + ':' + i);
      const txt = s.t == null ? (s.h ? `${esc(s.h)}… <span class="tag hintt">تلميح</span>` : '• • •') : esc(s.t) + (s.by != null ? ` <small>— ${esc(nm(s.by))}</small>` : '');
      return `<li style="--d:${i}"><div class="ans ${cls}"><span class="rk">${s.r}</span><span class="tx">${txt}</span><span class="pts">${s.p} نقطة</span></div></li>`;
    }).join('')}</ol>`;
  }
  function spectate() { return S.q ? `${qcard(S.q.cat, S.q.q, S.qi, S.total, S.golden)}${S.msg ? `<div class="msg">${esc(S.msg)}</div>` : ''}${board(S.q)}` : ''; }
  function nameForm() {
    const last = store.get('min-alawwal-lastname') || '';
    return `<form class="card stack gap"><h2>شو اسمك؟</h2><p>غرفة <b dir="ltr">${esc(code)}</b></p>
      <input id="nameIn" type="text" maxlength="20" placeholder="اسمك أو اسم فريقك" value="${esc(last)}" autocomplete="nickname"><button class="wide">ادخل اللعبة</button></form>`;
  }
  render();
}

// ============ ماسح الباركود ============
function codeFrom(text) {
  text = String(text || '').trim();
  try { const u = new URL(text); const r = u.searchParams.get('room'); if (r) return r; } catch {}
  return /^[A-Za-z0-9]{4,6}$/.test(text) ? text : '';
}
async function scan() {
  const ov = document.createElement('div');
  ov.className = 'scanner';
  ov.innerHTML = '<div class="scanbox"><video playsinline muted></video><div class="frame"></div></div><p id="scanMsg">وجّه الكاميرا على باركود الحكم</p><button class="ghost" id="scanClose">سكّر</button>';
  document.body.appendChild(ov);
  const video = ov.querySelector('video'), msg = ov.querySelector('#scanMsg');
  let stream = null, alive = true;
  const close = () => { alive = false; if (stream) stream.getTracks().forEach(t => t.stop()); ov.remove(); };
  ov.querySelector('#scanClose').onclick = close;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false });
  } catch {
    msg.textContent = 'ما قدرنا نفتح الكاميرا. اسمح للتطبيق يستعمل الكاميرا من الإعدادات، أو اكتب كود الغرفة.';
    return;
  }
  if (!alive) { stream.getTracks().forEach(t => t.stop()); return; }
  video.srcObject = stream;
  try { await video.play(); } catch {}
  const canvas = document.createElement('canvas'), ctx = canvas.getContext('2d', { willReadFrequently: true });
  const detector = 'BarcodeDetector' in window ? new BarcodeDetector({ formats: ['qr_code'] }) : null;
  const done = code => { close(); vibrate(80); location.href = joinUrl(code.toUpperCase()); };
  const tick = async () => {
    if (!alive) return;
    if (video.readyState >= 2 && video.videoWidth) {
      let text = '';
      try {
        if (detector) { const r = await detector.detect(video); if (r[0]) text = r[0].rawValue; }
        else {
          const w = 480, h = Math.round(video.videoHeight * w / video.videoWidth);
          canvas.width = w; canvas.height = h; ctx.drawImage(video, 0, 0, w, h);
          const r = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' });
          if (r) text = r.data;
        }
      } catch {}
      const code = codeFrom(text);
      if (code) return done(code);
      if (text) msg.textContent = 'هاد مش باركود اللعبة';
    }
    setTimeout(tick, 150);
  };
  tick();
}

// ============ تنزيل التطبيق ============
let installEvt = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEvt = e; setupInstall(); });
addEventListener('appinstalled', () => { installEvt = null; setupInstall(); });
function setupInstall() {
  const box = document.getElementById('install'), body = document.getElementById('installBody');
  if (!box) return;
  const standalone = matchMedia('(display-mode: standalone)').matches || navigator.standalone;
  if (standalone) { box.classList.remove('show'); return; }
  const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  box.classList.add('show');
  if (installEvt) {
    body.innerHTML = '<button id="installBtn" class="wide">نزّل التطبيق</button>';
    document.getElementById('installBtn').onclick = async () => { const e = installEvt; installEvt = null; try { e.prompt(); await e.userChoice; } catch {} setupInstall(); };
  } else if (ios) {
    body.innerHTML = '<ol class="steps"><li>افتح الموقع بـ <b>سفاري</b>.</li><li>اكبس زر المشاركة (المربع مع السهم لفوق).</li><li>اختار <b>"إضافة إلى الشاشة الرئيسية"</b>.</li></ol>';
  } else {
    body.innerHTML = '<ol class="steps"><li>افتح الموقع بـ <b>كروم</b>.</li><li>اكبس على الثلاث نقاط فوق.</li><li>اختار <b>"تثبيت التطبيق"</b> أو "إضافة إلى الشاشة الرئيسية".</li></ol>';
  }
}
if ('serviceWorker' in navigator && !LOCAL && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
}

// ============ التشغيل ============
if (!LOCAL && typeof Peer === 'undefined') {
  app.innerHTML = '<div class="err">ما قدرنا نحمّل مكتبة الاتصال. حدّث الصفحة.</div>';
} else if (params.get('room')) {
  startPlayer(params.get('room').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6));
} else if (params.get('host')) {
  const saved = store.get('min-alawwal-host');
  if (saved && saved.code === params.get('host')) startHost(saved); else if (DEMO) startHost(null); else home();
} else if (DEMO) {
  store.del('min-alawwal-host'); startHost(null);
} else home();
}
