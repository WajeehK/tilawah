/* Tilawah — Quran reader PWA. Data: api.quran.com v4 (text, word-by-word, translation, recitation timings). */
'use strict';
const API = 'https://api.quran.com/api/v4';
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const arNum = n => String(n).replace(/\d/g, d => '٠١٢٣٤٥٦٧٨٩'[d]);
const icon = {
  play: '<svg viewBox="0 0 24 24"><path d="M8 5.5v13l10.5-6.5z" fill="currentColor" stroke="none"/></svg>',
  bm: '<svg viewBox="0 0 24 24"><path d="M6.5 4h11v16l-5.5-4-5.5 4z"/></svg>',
  bmOn: '<svg viewBox="0 0 24 24"><path d="M6.5 4h11v16l-5.5-4-5.5 4z" fill="currentColor"/></svg>',
  copy: '<svg viewBox="0 0 24 24"><rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>',
  sound: '<svg viewBox="0 0 24 24"><path d="M4 9.5h3.5L12 5.5v13l-4.5-4H4zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.5 7.5 0 0 1 0 11"/></svg>',
  share: '<svg viewBox="0 0 24 24"><path d="M12 3v12M7.5 7.5 12 3l4.5 4.5M5 13v6.5h14V13"/></svg>',
  dots: '<svg viewBox="0 0 24 24"><circle cx="5.5" cy="12" r="1.3" fill="currentColor"/><circle cx="12" cy="12" r="1.3" fill="currentColor"/><circle cx="18.5" cy="12" r="1.3" fill="currentColor"/></svg>',
  check: '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>',
  search: '<svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="6.5"/><path d="m16 16 4.5 4.5"/></svg>',
  cal: '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><rect x="4" y="5" width="16" height="15" rx="2.5"/><path d="M4 10h16M8.5 3v4M15.5 3v4"/></svg>',
  book: '<svg viewBox="0 0 24 24" style="width:16px;height:16px"><path d="M6 4h11a1 1 0 0 1 1 1v15H7a2 2 0 0 1-2-2V5a1 1 0 0 1 1-1zM5 18a2 2 0 0 1 2-2h11"/></svg>',
};

/* ---------- storage ---------- */
const LS = {
  get(k, d) { try { const v = localStorage.getItem('tilawah.' + k); return v == null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('tilawah.' + k, JSON.stringify(v)); } catch {} },
};
const S = Object.assign({ theme: 'light', size: 30, translation: true, translit: false, wbwUnder: false, tajweed: false, reciter: 7, layout: 'flow', speed: 1, autoscroll: true }, LS.get('settings', {}));
const saveS = () => LS.set('settings', S);
let bookmarks = LS.get('bookmarks', []); // [{k, t}]
let lastRead = LS.get('lastRead', null); // {ch, v}
let readSet = new Set(LS.get('read', []));
const isBm = k => bookmarks.some(b => b.k === k);
function toggleBm(k) {
  if (isBm(k)) bookmarks = bookmarks.filter(b => b.k !== k); else bookmarks.unshift({ k, t: Date.now() });
  LS.set('bookmarks', bookmarks); toast(isBm(k) ? 'Bookmarked ' + k : 'Bookmark removed');
  $$(`.end[data-k="${k}"]`).forEach(e => e.classList.toggle('bm', isBm(k)));
  $$(`.vcard[data-k="${k}"] .bmb`).forEach(b => { b.classList.toggle('on', isBm(k)); b.innerHTML = isBm(k) ? icon.bmOn : icon.bm; });
  renderHome(); renderQuranList();
}

/* ---------- theme ---------- */
function applyTheme() {
  const dark = S.theme === 'dark' || (S.theme === 'auto' && matchMedia('(prefers-color-scheme: dark)').matches);
  document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  $('meta[name=theme-color]').content = dark ? '#0d1020' : '#f4f1eb';
  document.documentElement.style.setProperty('--ar-size', S.size + 'px');
}
applyTheme();

/* ---------- JS-driven motion (rAF springs; independent of OS "remove animations") ---------- */
function spring({ from, to, v0 = 0, k = 320, zeta = 0.9, onUpdate, onDone }) {
  let x = from, v = v0, last = performance.now(), id, alive = true;
  const c = 2 * Math.sqrt(k) * zeta;
  const step = now => {
    if (!alive) return;
    let dt = Math.min(0.05, (now - last) / 1000); last = now;
    const n = 4; for (let i = 0; i < n; i++) { const a = -k * (x - to) - c * v; v += a * dt / n; x += v * dt / n; }
    const done = Math.abs(x - to) < Math.max(0.0004, Math.abs(to - from) * 0.0005) && Math.abs(v) < 0.02 * Math.max(1, Math.abs(to - from));
    if (done) { x = to; onUpdate(x); alive = false; onDone && onDone(); return; }
    onUpdate(x); id = requestAnimationFrame(step);
  };
  id = requestAnimationFrame(step);
  return () => { alive = false; cancelAnimationFrame(id); };
}
function tween({ from, to, dur = 300, ease = t => 1 - Math.pow(1 - t, 3), onUpdate, onDone }) {
  const t0 = performance.now(); let id, alive = true;
  const step = now => { if (!alive) return; const t = Math.min(1, (now - t0) / dur); onUpdate(from + (to - from) * ease(t)); if (t < 1) id = requestAnimationFrame(step); else onDone && onDone(); };
  id = requestAnimationFrame(step);
  return () => { alive = false; cancelAnimationFrame(id); };
}
function scrollToY(el, y) {
  const max = el.scrollHeight - el.clientHeight; y = Math.max(0, Math.min(max, y));
  if (el._scrollAnim) el._scrollAnim();
  el._scrollAnim = tween({ from: el.scrollTop, to: y, dur: 520, ease: t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, onUpdate: v => el.scrollTop = v });
}
let toastT;
function toast(msg) {
  const t = $('#toast'); t.textContent = msg; clearTimeout(toastT);
  if (t._a) t._a();
  t._a = spring({ from: -150, to: 0, k: 400, zeta: .8, onUpdate: v => t.style.transform = `translate(-50%,${v}%)` });
  toastT = setTimeout(() => { t._a && t._a(); t._a = tween({ from: 0, to: -150, dur: 260, onUpdate: v => t.style.transform = `translate(-50%,${v}%)` }); }, 1900);
}

/* ---------- tabs: fixed-width sliding pill + swipeable pages ---------- */
const N = 4, track = $('#track'), pill = $('#pill'), tabbar = $('#tabbar'), pages = $$('.page'), tabs = $$('.tab');
let pos = 0, tabAnim = null;
function layoutTabs() {
  const W = innerWidth, cell = (tabbar.clientWidth - 12) / N;
  pill.style.width = cell + 'px';
  pill.style.transform = `translate3d(${pos * cell}px,0,0)`;
  track.style.transform = `translate3d(${-pos * W}px,0,0)`;
  pages.forEach((p, i) => { const d = Math.min(1, Math.abs(i - pos)); p.style.opacity = 1 - d * 0.55; p.style.transform = `scale(${1 - d * 0.06})`; });
  const r = Math.round(pos); tabs.forEach((t, i) => t.classList.toggle('on', i === r));
}
function goTab(i, v0 = 0) {
  i = Math.max(0, Math.min(N - 1, i));
  if (tabAnim) tabAnim();
  tabAnim = spring({ from: pos, to: i, v0, k: 260, zeta: 0.88, onUpdate: x => { pos = x; layoutTabs(); }, onDone: () => { tabAnim = null; } });
  LS.set('tab', i);
}
tabs.forEach((t, i) => t.addEventListener('click', e => { ripple(t, e); goTab(i); }));
function ripple(el, e) {
  const r = el.getBoundingClientRect(), s = Math.max(r.width, r.height) * 2.2, d = document.createElement('span');
  d.className = 'ripple'; d.style.width = d.style.height = s + 'px';
  d.style.left = (e.clientX - r.left - s / 2) + 'px'; d.style.top = (e.clientY - r.top - s / 2) + 'px'; el.appendChild(d);
  tween({ from: 0, to: 1, dur: 520, onUpdate: v => { d.style.transform = `scale(${v})`; d.style.opacity = .2 * (1 - v); }, onDone: () => d.remove() });
}
(() => { // swipe between tab pages
  let sx, sy, p0, lock = null, samples = [], id = null, suppress = false;
  track.addEventListener('pointerdown', e => {
    if (e.button > 0 || e.target.closest('[data-noswipe],input,textarea')) return;
    id = e.pointerId; sx = e.clientX; sy = e.clientY; lock = null; samples = [[e.timeStamp, e.clientX]];
  });
  track.addEventListener('pointermove', e => {
    if (e.pointerId !== id) return;
    const dx = e.clientX - sx, dy = e.clientY - sy;
    if (!lock) {
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.2) { lock = 'h'; p0 = pos; if (tabAnim) { tabAnim(); tabAnim = null; } p0 = pos; sx = e.clientX; try { track.setPointerCapture(id); } catch {} }
      else if (Math.abs(dy) > 10) { lock = 'v'; id = null; return; }
      else return;
    }
    let p = p0 - (e.clientX - sx) / innerWidth;
    if (p < 0) p *= 0.3; if (p > N - 1) p = N - 1 + (p - N + 1) * 0.3;
    pos = p; layoutTabs();
    samples.push([e.timeStamp, e.clientX]); if (samples.length > 6) samples.shift();
  });
  const end = e => {
    if (e.pointerId !== id) return; id = null;
    if (lock !== 'h') return;
    suppress = true; setTimeout(() => suppress = false, 60);
    const a = samples[0], b = samples[samples.length - 1];
    const vx = b && a && b[0] > a[0] ? (b[1] - a[1]) / (b[0] - a[0]) : 0; // px/ms
    const v = -vx * 1000 / innerWidth; // pages/s
    const base = Math.round(p0);
    const target = Math.max(base - 1, Math.min(base + 1, Math.round(pos + v * 0.2)));
    goTab(target, v);
  };
  track.addEventListener('pointerup', end); track.addEventListener('pointercancel', end);
  track.addEventListener('click', e => { if (suppress) { e.stopPropagation(); e.preventDefault(); } }, true);
})();
addEventListener('resize', () => { layoutTabs(); });

/* ---------- data ---------- */
const memo = new Map();
async function api(path) {
  if (memo.has(path)) return memo.get(path);
  const p = (async () => {
    for (let i = 0; i < 3; i++) {
      try { const r = await fetch(API + path); if (!r.ok) throw new Error(r.status); return await r.json(); }
      catch (e) { if (i === 2) throw e; await new Promise(r => setTimeout(r, 600 * (i + 1))); }
    }
  })();
  memo.set(path, p); p.catch(() => memo.delete(path)); return p;
}
let chapters = [], juzs = [], reciters = [];
const chap = n => chapters[n - 1];
const cleanTr = s => String(s || '').replace(/<sup[^>]*>.*?<\/sup>/g, '').replace(/<[^>]+>/g, '');
const audioURL = u => !u ? null : u.startsWith('//') ? 'https:' + u : /^https?:/.test(u) ? u : 'https://verses.quran.com/' + u;
const reciterName = () => { const r = reciters.find(r => r.id === S.reciter); return r ? r.reciter_name.replace('`', '') + (r.style ? ' · ' + r.style : '') : 'Mishari Rashid al-Afasy'; };

/* ---------- Home ---------- */
const QUICK = [1, 36, 67, 18, 55, 56, 112, 2];
function hijri() { try { return new Intl.DateTimeFormat('en-u-ca-islamic-umalqura', { day: 'numeric', month: 'long', year: 'numeric' }).format(new Date()); } catch { return ''; } }
let wod = null;
async function loadWordOfDay() {
  if (!chapters.length) return;
  const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 6e4) / 864e5);
  let id = (day * 7919) % 6236, c = 0; while (id >= chapters[c].verses_count) { id -= chapters[c].verses_count; c++; }
  const key = `${c + 1}:${id + 1}`;
  try {
    const d = await api(`/verses/by_key/${key}?words=true&word_fields=text_uthmani`);
    const ws = d.verse.words.filter(w => w.char_type_name === 'word' && w.translation?.text);
    const strip = s => s.replace(/[\u064B-\u065F\u0670\u06D6-\u06ED]/g, '');
    const w = ws.sort((a, b) => strip(b.text_uthmani).length - strip(a.text_uthmani).length)[0];
    if (w) { wod = { ar: w.text_uthmani, en: w.translation.text, tl: w.transliteration?.text, key }; renderHome(); }
  } catch {}
}
function renderHome() {
  const h = new Date().getHours();
  const todaySurah = new Date().getDay() === 5 ? 18 : [67, 36, 55, 56, 67, 36, 32][new Date().getDay()];
  const ts = chap(todaySurah);
  const lr = lastRead && chap(lastRead.ch);
  $('#p-home').innerHTML = `<div class="wrap">
    <div class="eyebrow">${new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })}${hijri() ? ' · ' + esc(hijri()) : ''}</div>
    <h1>Assalamu alaikum</h1>
    <div class="sub">${h < 12 ? 'A calm start to the day.' : h < 18 ? 'Take a moment with the Quran.' : 'End the day with a few verses.'}</div>
    <div class="continue glass" data-open="${lr ? lastRead.ch + ':' + lastRead.v : '1:1'}">
      <div><div class="eyebrow">${lr ? 'Continue reading' : 'Begin reading'}</div><b>${lr ? esc(lr.name_simple) : 'Al-Fatihah'}</b><small class="sub">${lr ? 'Verse ' + lastRead.v + ' of ' + lr.verses_count : 'The Opener · 7 verses'}</small></div>
      <div class="ar">${esc(lr ? lr.name_arabic : 'الفاتحة')}</div>
    </div>
    <div class="navy">
      <div class="wod-label">Word of the Day</div>
      ${wod ? `<div class="wod-ar" data-open="${wod.key}">${esc(wod.ar)}</div><p class="wod-en">${esc(wod.en)}</p><div class="wod-tr">${esc(wod.tl || '')} · Quran ${wod.key}</div>` : '<div class="spinner" style="border-color:rgba(255,255,255,.15);border-top-color:#9fd0ff"></div>'}
      ${ts ? `<div class="row" data-open="${todaySurah}:1"><div class="k">${icon.cal} Today's Surah</div><div class="v">${esc(ts.name_simple)}</div><div class="m">Full surah · ${ts.verses_count} verses${new Date().getDay() === 5 ? ' · Sunnah on Friday' : ''}</div></div>` : ''}
      <div class="row" data-tab="1" data-seg="2"><div class="k">${icon.book} Your Reading</div><div class="v">${readSet.size} verse${readSet.size === 1 ? '' : 's'} read</div><div class="m">${bookmarks.length} bookmark${bookmarks.length === 1 ? '' : 's'} · tracked on this device</div></div>
    </div>
    <h2>Quick access</h2>
    <div class="quick">${QUICK.map(n => chap(n)).filter(Boolean).map(c => `<div class="card" data-open="${c.id}:1"><span class="ar">${esc(c.name_arabic)}</span><b>${esc(c.name_simple)}</b><small class="sub">${c.verses_count} verses</small></div>`).join('')}</div>
    ${bookmarks.length ? `<h2>Bookmarks</h2><div class="list">${bookmarks.slice(0, 5).map(bmItem).join('')}</div>` : ''}
  </div>`;
}
function bmItem(b) {
  const [c, v] = b.k.split(':'); const ch = chap(+c);
  return `<div class="item" data-open="${b.k}"><div class="num">${c}</div><div class="meta"><b>${esc(ch?.name_simple || 'Surah ' + c)}</b><small>Verse ${v}</small></div><div class="ar">${esc(ch?.name_arabic || '')}</div></div>`;
}

/* ---------- Quran list ---------- */
let seg = 0, segAnim = null;
function renderQuranList() {
  const el = $('#p-quran');
  if (!el.firstChild) {
    el.innerHTML = `<div class="wrap"><h1>Quran</h1><div class="sub">114 surahs · 30 juz</div>
      <div class="seg" data-noswipe><div class="seg-pill"></div><button data-s="0">Surah</button><button data-s="1">Juz</button><button data-s="2">Saved</button></div>
      <div id="qlist" class="list"></div></div>`;
    $$('.seg button', el).forEach(b => b.onclick = () => setSeg(+b.dataset.s));
  }
  const L = $('#qlist');
  if (seg === 0) L.innerHTML = chapters.length ? chapters.map(c => `<div class="item" data-open="${c.id}:1"><div class="num">${c.id}</div><div class="meta"><b>${esc(c.name_simple)}</b><small>${esc(c.translated_name.name)} · ${c.revelation_place === 'makkah' ? 'Meccan' : 'Medinan'} · ${c.verses_count} verses</small></div><div class="ar">${esc(c.name_arabic)}</div></div>`).join('') : '<div class="spinner"></div>';
  else if (seg === 1) L.innerHTML = juzs.length ? juzs.map(j => { const [c, r] = Object.entries(j.verse_mapping)[0]; const v = r.split('-')[0]; return `<div class="item" data-open="${c}:${v}"><div class="num">${j.juz_number}</div><div class="meta"><b>Juz ${j.juz_number}</b><small>Starts ${esc(chap(+c)?.name_simple || '')} ${c}:${v} · ${j.verses_count} verses</small></div><div class="ar">${esc(chap(+c)?.name_arabic || '')}</div></div>`; }).join('') : '<div class="spinner"></div>';
  else L.innerHTML = bookmarks.length ? bookmarks.map(bmItem).join('') : '<div class="empty">No bookmarks yet.<br>Tap a verse number while reading to save it.</div>';
  $$('.seg button', el).forEach((b, i) => b.classList.toggle('on', i === seg));
  requestAnimationFrame(() => placeSegPill(false));
}
let segX = 0;
function placeSegPill(anim) {
  const s = $('#p-quran .seg'); if (!s) return; const p = $('.seg-pill', s), w = (s.clientWidth - 8) / 3; p.style.width = w + 'px';
  if (!anim) { segX = seg; p.style.transform = `translateX(${segX * w}px)`; return; }
  if (segAnim) segAnim();
  segAnim = spring({ from: segX, to: seg, k: 300, zeta: .9, onUpdate: x => { segX = x; p.style.transform = `translateX(${x * w}px)`; } });
}
function setSeg(i) { const old = seg; seg = i; renderQuranList(); segX = old; placeSegPill(true); }
addEventListener('resize', () => placeSegPill(false));

/* ---------- Search ---------- */
function renderSearch() {
  $('#p-search').innerHTML = `<div class="wrap"><h1>Search</h1><div class="sub">Surah name, number, verse (e.g. 2:255) or any English word</div>
    <div class="search-wrap">${icon.search}<input id="q" class="input" type="search" placeholder="Search the Quran" autocomplete="off"></div>
    <div id="sres" class="list" style="margin-top:8px"></div></div>`;
  let t; $('#q').addEventListener('input', e => { clearTimeout(t); t = setTimeout(() => doSearch(e.target.value.trim()), 350); });
}
let searchSeq = 0;
async function doSearch(q) {
  const out = $('#sres'), my = ++searchSeq;
  if (!q) { out.innerHTML = ''; return; }
  let html = '';
  const vk = q.match(/^(\d{1,3})\s*[:.]\s*(\d{1,3})$/);
  if (vk && chap(+vk[1]) && +vk[2] <= chap(+vk[1]).verses_count) html += `<div class="item" data-open="${+vk[1]}:${+vk[2]}"><div class="num">${vk[1]}</div><div class="meta"><b>Go to ${esc(chap(+vk[1]).name_simple)} ${+vk[1]}:${+vk[2]}</b><small>Open verse</small></div></div>`;
  const norm = s => s.toLowerCase().replace(/[^a-z0-9]/g, '');
  const nq = norm(q);
  const hits = chapters.filter(c => String(c.id) === q || (nq.length > 1 && (norm(c.name_simple).includes(nq) || norm(c.translated_name.name).includes(nq)))).slice(0, 8);
  html += hits.map(c => `<div class="item" data-open="${c.id}:1"><div class="num">${c.id}</div><div class="meta"><b>${esc(c.name_simple)}</b><small>${esc(c.translated_name.name)} · ${c.verses_count} verses</small></div><div class="ar">${esc(c.name_arabic)}</div></div>`).join('');
  out.innerHTML = html + (q.length > 2 && !vk ? '<div class="spinner"></div>' : '') || '<div class="empty">No matches</div>';
  if (q.length < 3 || vk) return;
  try {
    const d = await api(`/search?q=${encodeURIComponent(q)}&size=20&language=en`);
    if (my !== searchSeq) return;
    const r = d.search.results;
    html += r.length ? `<h2>${d.search.total_results.toLocaleString()} verses</h2>` + r.map(x => `<div class="item" data-open="${x.verse_key}" style="display:block"><div class="eyebrow">${esc(chap(+x.verse_key.split(':')[0])?.name_simple || '')} ${x.verse_key}</div><div class="res-ar">${esc(x.text)}</div>${x.translations?.[0] ? `<div class="res-tr">${x.translations[0].text.replace(/<(?!\/?em>)[^>]+>/g, '')}</div>` : ''}</div>`).join('') : '';
    out.innerHTML = html || '<div class="empty">No matches</div>';
  } catch { if (my === searchSeq) out.innerHTML = html + '<div class="empty">Search is offline right now.</div>'; }
}

/* ---------- Settings ---------- */
const TJ = [['ham_wasl', 'Hamzat wasl / silent'], ['madda_normal', 'Madd 2'], ['madda_permissible', 'Madd 2/4/6'], ['madda_obligatory', 'Madd 4/5'], ['madda_necessary', 'Madd 6'], ['qalaqah', 'Qalqalah'], ['ghunnah', 'Ghunnah'], ['ikhafa', 'Ikhfa'], ['ikhafa_shafawi', 'Ikhfa shafawi'], ['idgham_ghunnah', 'Idgham with ghunnah'], ['idgham_wo_ghunnah', 'Idgham without ghunnah'], ['iqlab', 'Iqlab'], ['idgham_shafawi', 'Idgham shafawi']];
function renderSettings() {
  const sw = (k, t, d) => `<div class="set"><div><b>${t}</b><small>${d}</small></div><button class="switch ${S[k] ? 'on' : ''}" data-sw="${k}" aria-label="${t}"><i></i></button></div>`;
  $('#p-settings').innerHTML = `<div class="wrap"><h1>Settings</h1><div class="sub">Saved on this device</div>
    <div class="set"><div><b>Appearance</b><small>Light, dark or follow system</small></div><div class="chips" data-noswipe>${['light', 'dark', 'auto'].map(t => `<button class="chip ${S.theme === t ? 'on' : ''}" data-theme-set="${t}">${t[0].toUpperCase() + t.slice(1)}</button>`).join('')}</div></div>
    <div class="set" data-noswipe><div><b>Arabic text size</b><small id="szl">${S.size}px</small></div><input id="sz" type="range" min="22" max="52" step="1" value="${S.size}"></div>
    <div class="set"><div><b>Reading layout</b><small>Flowing page or verse by verse</small></div><div class="chips" data-noswipe>${[['flow', 'Flow'], ['verses', 'Verses']].map(([v, t]) => `<button class="chip ${S.layout === v ? 'on' : ''}" data-layout-set="${v}">${t}</button>`).join('')}</div></div>
    ${sw('translation', 'English translation', 'Saheeh International, shown in Verses layout')}
    ${sw('translit', 'Transliteration', 'Shown under each verse in Verses layout')}
    ${sw('wbwUnder', 'Word meanings under words', 'Learn the meaning as you read (Verses layout)')}
    ${sw('tajweed', 'Tajweed colours', 'Colour-coded rules from quran.com')}
    <div class="legend">${TJ.map(([c, t]) => `<span><i style="background:var(--x)" class="tjl tj-${c}"></i>${t}</span>`).join('')}</div>
    ${sw('autoscroll', 'Auto-scroll while playing', 'Keeps the current verse in view')}
    <div class="set" style="cursor:pointer" id="set-rec"><div><b>Reciter</b><small id="rec-name">${esc(reciterName())}</small></div>${icon.dots}</div>
    <div class="set"><div><b>Playback speed</b><small>${S.speed}×</small></div><div class="chips" data-noswipe>${[0.75, 1, 1.25, 1.5].map(v => `<button class="chip ${S.speed === v ? 'on' : ''}" data-speed="${v}">${v}×</button>`).join('')}</div></div>
    <div class="set" style="cursor:pointer" id="set-clear"><div><b>Reset reading history</b><small>Clears last-read and verse count (keeps bookmarks)</small></div></div>
    <p class="foot">Tilawah is an independent app. Quran text (Uthmani), word-by-word meanings, Saheeh International translation, tajweed markup and recitation timings come from the <a href="https://quran.com" target="_blank" rel="noopener">Quran.com</a> API. Audio from Quran.com / EveryAyah CDNs.</p>
  </div>`;
  $$('.tjl').forEach(i => i.style.background = getComputedStyle(i).color);
}
document.addEventListener('click', e => {
  const t = e.target;
  const swb = t.closest('[data-sw]');
  if (swb) { const k = swb.dataset.sw; S[k] = !S[k]; saveS(); swb.classList.toggle('on', S[k]); if (R.ch) renderReader(true); return; }
  const th = t.closest('[data-theme-set]'); if (th) { S.theme = th.dataset.themeSet; saveS(); applyTheme(); renderSettings(); return; }
  const ly = t.closest('[data-layout-set]'); if (ly) { S.layout = ly.dataset.layoutSet; saveS(); renderSettings(); if (R.ch) renderReader(true); return; }
  const sp = t.closest('[data-speed]'); if (sp) { S.speed = +sp.dataset.speed; saveS(); audio.playbackRate = S.speed; renderSettings(); return; }
  if (t.closest('#set-rec') || t.closest('#pl-info')) { reciterSheet(); return; }
  if (t.closest('#set-clear')) { lastRead = null; readSet = new Set(); LS.set('lastRead', null); LS.set('read', []); renderHome(); toast('Reading history cleared'); return; }
  const tb = t.closest('[data-tab]'); if (tb) { goTab(+tb.dataset.tab); if (tb.dataset.seg) setSeg(+tb.dataset.seg); return; }
  const op = t.closest('[data-open]'); if (op && !t.closest('#reader')) { const [c, v] = op.dataset.open.split(':').map(Number); openReader(c, v || 1); }
});
document.addEventListener('input', e => {
  if (e.target.id === 'sz') { S.size = +e.target.value; $('#szl').textContent = S.size + 'px'; applyTheme(); saveS(); }
});
matchMedia('(prefers-color-scheme: dark)').addEventListener?.('change', applyTheme);

/* ---------- Sheet ---------- */
const sheet = $('#sheet'), backdrop = $('#backdrop'); let sheetAnim, sheetOpen = false, sheetClose = null;
function openSheet(html, onClose) {
  $('#sheet-body').innerHTML = html; sheetClose = onClose;
  if (!sheetOpen) { history.pushState({ sheet: 1 }, ''); }
  sheetOpen = true; backdrop.style.pointerEvents = 'auto';
  if (sheetAnim) sheetAnim();
  const from = parseFloat(sheet.dataset.y ?? 110);
  sheetAnim = spring({ from, to: 0, k: 340, zeta: .86, onUpdate: y => { sheet.dataset.y = y; sheet.style.transform = `translate(-50%,${y}%)`; backdrop.style.opacity = Math.max(0, 1 - y / 100); } });
}
function closeSheet(fromPop) {
  if (!sheetOpen) return; sheetOpen = false; backdrop.style.pointerEvents = 'none';
  if (sheetAnim) sheetAnim();
  sheetAnim = tween({ from: parseFloat(sheet.dataset.y ?? 0), to: 110, dur: 260, onUpdate: y => { sheet.dataset.y = y; sheet.style.transform = `translate(-50%,${y}%)`; backdrop.style.opacity = Math.max(0, 1 - y / 100); } });
  sheetClose && sheetClose(); sheetClose = null;
  if (!fromPop) { ignorePop++; history.back(); }
}
backdrop.addEventListener('click', () => closeSheet());
function reciterSheet() {
  openSheet(`<h2 style="margin-top:0">Reciter</h2>${reciters.map(r => `<div class="opt" data-rec="${r.id}"><div>${esc(r.reciter_name.replace('`', ''))}<small>${esc(r.style || 'Murattal')}</small></div>${r.id === S.reciter ? `<span class="ck">${icon.check}</span>` : ''}</div>`).join('') || '<div class="spinner"></div>'}`);
}
sheet.addEventListener('click', async e => {
  const r = e.target.closest('[data-rec]');
  if (r) { S.reciter = +r.dataset.rec; saveS(); closeSheet(); const n = $('#rec-name'); if (n) n.textContent = reciterName(); $('#pl-reciter').textContent = reciterName(); if (R.ch) { const was = playing; stopAudio(); await loadAudioOnly(); if (was) playVerse(R.cur); } toast(reciterName()); return; }
  const a = e.target.closest('[data-act]'); if (!a) return;
  const k = a.dataset.k, act = a.dataset.act, i = R.verses.findIndex(v => v.verse_key === k), v = R.verses[i];
  if (act === 'playword') { const u = a.dataset.u; if (u) { wordAudio.src = 'https://audio.qurancdn.com/' + u; wordAudio.play().catch(() => toast('Could not play audio')); } return; }
  if (act === 'play') { closeSheet(); playVerse(i); }
  if (act === 'bm') { toggleBm(k); closeSheet(); }
  if (act === 'copy') { const txt = `${v.text_uthmani}\n\n${cleanTr(v.translations?.[0]?.text)}\n— Quran ${k}`; navigator.clipboard?.writeText(txt).then(() => toast('Copied ' + k), () => toast('Copy not available')); closeSheet(); }
  if (act === 'share') { const txt = `${v.text_uthmani}\n\n${cleanTr(v.translations?.[0]?.text)}\n— Quran ${k}`; closeSheet(); if (navigator.share) navigator.share({ text: txt }).catch(() => {}); else navigator.clipboard?.writeText(txt).then(() => toast('Copied ' + k)); }
});

/* ---------- Reader ---------- */
const reader = $('#reader'), rScroll = $('#r-scroll'), rBody = $('#r-body');
const R = { ch: 0, verses: [], cur: -1, word: 0, open: false, x: 105, anim: null };
function setReaderX(x) { R.x = x; reader.style.transform = `translate3d(${x}%,0,0)`; const d = Math.min(1, Math.max(0, 1 - x / 100)); track.style.filter = ''; tabbar.style.opacity = 1 - d; }
async function openReader(ch, v = 1) {
  if (!chap(ch)) return;
  if (!R.open) { history.pushState({ reader: 1 }, ''); R.open = true; reader.setAttribute('aria-hidden', 'false'); if (R.anim) R.anim(); R.anim = spring({ from: R.x, to: 0, k: 280, zeta: .92, onUpdate: setReaderX }); }
  if (R.ch !== ch) { stopAudio(); R.anchor = null; R.ch = ch; R.verses = []; R.cur = -1; $('#r-name').textContent = chap(ch).name_simple; $('#r-juz').textContent = ''; $('#r-page').textContent = ''; rBody.innerHTML = '<div class="spinner"></div>'; rScroll.scrollTop = 0;
    try { await loadChapter(ch); } catch { rBody.innerHTML = '<div class="empty">Could not load this surah. Check your connection and try again.</div>'; R.ch = 0; return; }
    if (R.ch !== ch) return;
    renderReader();
  }
  jumpTo(v, false);
}
function closeReader(fromPop) {
  if (!R.open) return; R.open = false; reader.setAttribute('aria-hidden', 'true');
  if (R.anim) R.anim(); R.anim = spring({ from: R.x, to: 105, k: 300, zeta: 1, onUpdate: setReaderX });
  if (followOn) toggleFollow();
  if (!fromPop) { ignorePop++; history.back(); }
  renderHome();
}
$('#r-back').onclick = () => closeReader();
let ignorePop = 0;
addEventListener('popstate', () => { if (ignorePop > 0) { ignorePop--; return; } if (sheetOpen) closeSheet(true); else if (R.open) closeReader(true); });
async function loadChapter(ch) {
  const q = p => `/verses/by_chapter/${ch}?words=true&word_fields=text_uthmani&translations=20&fields=text_uthmani,text_uthmani_tajweed&audio=${S.reciter}&per_page=50&page=${p}`;
  const first = await api(q(1)); const tp = first.pagination.total_pages;
  const rest = await Promise.all(Array.from({ length: tp - 1 }, (_, i) => api(q(i + 2))));
  R.verses = [first, ...rest].flatMap(d => d.verses);
}
async function loadAudioOnly() {
  const ch = R.ch; const q = p => `/verses/by_chapter/${ch}?fields=text_uthmani&audio=${S.reciter}&per_page=50&page=${p}`;
  const first = await api(q(1)); const rest = await Promise.all(Array.from({ length: first.pagination.total_pages - 1 }, (_, i) => api(q(i + 2))));
  const m = new Map([first, ...rest].flatMap(d => d.verses).map(v => [v.verse_key, v.audio]));
  R.verses.forEach(v => v.audio = m.get(v.verse_key));
}
function tajweedTokens(html) {
  const d = document.createElement('div');
  d.innerHTML = String(html || '').replace(/<(?!\/?(tajweed|span)\b)[^>]*>/gi, '');
  const toks = [[]];
  const walk = (node, cls) => node.childNodes.forEach(n => {
    if (n.nodeType === 3) n.textContent.split(/(\s+)/).forEach(part => { if (!part) return; if (/^\s+$/.test(part)) toks.push([]); else toks[toks.length - 1].push(cls ? `<span class="tj-${esc(cls)}">${esc(part)}</span>` : esc(part)); });
    else if (n.nodeType === 1) { if (n.classList.contains('end')) return; walk(n, n.getAttribute('class') || cls); }
  });
  walk(d, ''); return toks.filter(t => t.length).map(t => t.join(''));
}
function wordsHTML(v, vi, under) {
  const ws = v.words.filter(w => w.char_type_name === 'word');
  let tj = null; if (S.tajweed) { const t = tajweedTokens(v.text_uthmani_tajweed); if (t.length === ws.length) tj = t; }
  return ws.map((w, j) => {
    const inner = tj ? tj[j] : esc(w.text_uthmani);
    return under ? `<span class="wbw"><span class="w" data-p="${w.position}">${inner}</span><small>${esc(w.translation?.text || '')}</small></span> ` : `<span class="w" data-p="${w.position}">${inner}</span> `;
  }).join('');
}
const endMark = v => `<span class="end ${isBm(v.verse_key) ? 'bm' : ''}" data-k="${v.verse_key}"><span>${arNum(v.verse_number)}</span></span>`;
function renderReader(keep) {
  const c = chap(R.ch); if (!c || !R.verses.length) return;
  const anchor = keep ? currentTopVerse() : null; R.anchor = null;
  let h = `<div class="r-banner"><div class="ar">سُورَةُ ${esc(c.name_arabic)}</div><small>${esc(c.translated_name.name)} · ${c.revelation_place === 'makkah' ? 'Meccan' : 'Medinan'} · ${c.verses_count} verses</small></div>`;
  if (c.bismillah_pre) h += `<div class="bism">بِسْمِ ٱللَّهِ ٱلرَّحْمَـٰنِ ٱلرَّحِيمِ</div>`;
  if (S.layout === 'flow') {
    h += `<div class="flow">${R.verses.map((v, i) => `<span class="v" data-i="${i}" data-k="${v.verse_key}">${wordsHTML(v, i)}${endMark(v)} </span>`).join('')}</div>`;
  } else {
    h += R.verses.map((v, i) => `<div class="vcard v" data-i="${i}" data-k="${v.verse_key}"><div class="vtop"><span class="key">${v.verse_key}</span><span class="sp"></span>
      <button data-vplay="${i}" aria-label="Play verse">${icon.play}</button><button class="bmb ${isBm(v.verse_key) ? 'on' : ''}" data-vbm="${v.verse_key}" aria-label="Bookmark">${isBm(v.verse_key) ? icon.bmOn : icon.bm}</button><button class="end-btn" data-k="${v.verse_key}" aria-label="More">${icon.dots}</button></div>
      <div class="arv">${wordsHTML(v, i, S.wbwUnder)}${endMark(v)}</div>
      ${S.translit ? `<div class="trl">${esc(v.words.filter(w => w.char_type_name === 'word').map(w => w.transliteration?.text).filter(Boolean).join(' '))}</div>` : ''}
      ${S.translation ? `<div class="tr">${esc(cleanTr(v.translations?.[0]?.text))}</div>` : ''}</div>`).join('');
  }
  rBody.innerHTML = h;
  $('#r-layout').classList.toggle('on', S.layout === 'verses');
  observeVerses();
  if (R.cur >= 0) markVerse(R.cur, R.word, false);
  if (anchor != null) jumpTo(anchor + 1, false);
  updateHead();
}
function verseEl(i) { return rBody.querySelector(`.v[data-i="${i}"]`); }
function jumpTo(vn, smooth = true) {
  const el = verseEl(vn - 1); if (!el) return;
  const target = vn === 1 ? 0 : el.getBoundingClientRect().top - rScroll.getBoundingClientRect().top + rScroll.scrollTop - 110;
  R.anchor = null; if (smooth) scrollToY(rScroll, target); else rScroll.scrollTop = target; R.anchor = vn - 1;
  if (vn > 1) { const w = el.querySelector('.w'); if (w) { w.classList.add('sel'); setTimeout(() => w.classList.remove('sel'), 1600); } }
  updateHead();
}
function currentTopVerse() {
  if (R.anchor != null) return R.anchor;
  const top = rScroll.getBoundingClientRect().top + 100;
  for (const el of rBody.querySelectorAll('.v')) { const r = el.getBoundingClientRect(); if (r.bottom > top) return +el.dataset.i; }
  return 0;
}
let headRaf = 0;
function updateHead() {
  const i = currentTopVerse(), v = R.verses[i]; if (!v) return;
  $('#r-juz').textContent = `Juz ${v.juz_number} · ${v.verse_key}`; $('#r-page').textContent = v.page_number;
  if (R.open) { lastRead = { ch: R.ch, v: v.verse_number }; LS.set('lastRead', lastRead); }
}
rScroll.addEventListener('scroll', () => { if (!headRaf) headRaf = requestAnimationFrame(() => { headRaf = 0; updateHead(); }); }, { passive: true });
let userScrollT = 0; ['touchstart', 'wheel'].forEach(ev => rScroll.addEventListener(ev, () => { userScrollT = Date.now(); R.anchor = null; if (rScroll._scrollAnim) rScroll._scrollAnim(); }, { passive: true }));
let io;
function observeVerses() {
  if (io) io.disconnect();
  io = new IntersectionObserver(es => { let ch = false; es.forEach(e => { if (e.isIntersecting && !readSet.has(e.target.dataset.k)) { readSet.add(e.target.dataset.k); ch = true; } }); if (ch) LS.set('read', [...readSet]); }, { root: rScroll, threshold: 0.6 });
  rBody.querySelectorAll('.v').forEach(el => io.observe(el));
}
$('#r-layout').onclick = () => { S.layout = S.layout === 'flow' ? 'verses' : 'flow'; saveS(); renderReader(true); toast(S.layout === 'flow' ? 'Flowing layout' : 'Verse by verse'); if ($('#p-settings').firstChild) renderSettings(); };
rBody.addEventListener('click', e => {
  const vp = e.target.closest('[data-vplay]'); if (vp) { playVerse(+vp.dataset.vplay); return; }
  const vb = e.target.closest('[data-vbm]'); if (vb) { toggleBm(vb.dataset.vbm); return; }
  const em = e.target.closest('.end,.end-btn'); if (em) { verseSheet(em.dataset.k); return; }
  const w = e.target.closest('.w'); if (w) { const vi = +w.closest('.v').dataset.i; wordSheet(vi, +w.dataset.p, w); }
});
function wordSheet(vi, p, el) {
  const v = R.verses[vi], w = v.words.find(x => x.position === p); if (!w) return;
  $$('.w.sel', rBody).forEach(x => x.classList.remove('sel')); el.classList.add('sel');
  openSheet(`<div class="eyebrow" style="text-align:center">${esc(chap(R.ch).name_simple)} ${v.verse_key} · word ${p}</div>
    <div class="wd-ar">${esc(w.text_uthmani)}</div><div class="wd-tl">${esc(w.transliteration?.text || '')}</div><div class="wd-en">${esc(w.translation?.text || '')}</div>
    ${S.translation ? `<div class="tr" style="color:var(--ink2);font-size:15px;line-height:1.6;margin-bottom:16px;text-align:center">“${esc(cleanTr(v.translations?.[0]?.text))}”</div>` : ''}
    <div class="btns"><button class="btn pri" data-act="playword" data-k="${v.verse_key}" data-u="${esc(w.audio_url || '')}">${icon.sound} Hear word</button><button class="btn" data-act="play" data-k="${v.verse_key}">${icon.play} Play from verse</button><button class="btn" data-act="bm" data-k="${v.verse_key}">${isBm(v.verse_key) ? icon.bmOn : icon.bm} ${isBm(v.verse_key) ? 'Saved' : 'Bookmark'}</button></div>`, () => el.classList.remove('sel'));
}
function verseSheet(k) {
  const v = R.verses.find(x => x.verse_key === k); if (!v) return;
  openSheet(`<div class="eyebrow">${esc(chap(R.ch).name_simple)} ${k} · page ${v.page_number} · juz ${v.juz_number}</div>
    <div class="res-ar" style="font-size:26px;margin:10px 0">${esc(v.text_uthmani)}</div><div class="tr" style="color:var(--ink2);line-height:1.6;margin-bottom:16px">${esc(cleanTr(v.translations?.[0]?.text))}</div>
    <div class="btns"><button class="btn pri" data-act="play" data-k="${k}">${icon.play} Play from here</button><button class="btn" data-act="bm" data-k="${k}">${isBm(k) ? icon.bmOn : icon.bm} ${isBm(k) ? 'Remove bookmark' : 'Bookmark'}</button><button class="btn" data-act="copy" data-k="${k}">${icon.copy} Copy</button><button class="btn" data-act="share" data-k="${k}">${icon.share} Share</button></div>`);
}

/* ---------- Audio + synced highlighting ---------- */
const audio = new Audio(), pre = new Audio(), wordAudio = new Audio();
audio.preload = 'auto'; pre.preload = 'auto';
let playing = false, rafId = 0;
const player = $('#player');
function setPlaying(p) { playing = p; player.classList.toggle('playing', p); }
function playVerse(i) {
  const v = R.verses[i]; if (!v) return;
  const u = audioURL(v.audio?.url); if (!u) { toast('No audio for this verse'); return; }
  if (followOn) toggleFollow();
  R.cur = i; R.word = 0; audio.src = u; audio.playbackRate = S.speed;
  audio.play().then(() => setPlaying(true)).catch(err => { setPlaying(false); toast('Tap play to start audio'); });
  markVerse(i, 0, true);
  const nx = R.verses[i + 1]; if (nx?.audio?.url) pre.src = audioURL(nx.audio.url);
  $('#pl-pos').textContent = `${chap(R.ch).name_simple} · ${v.verse_key}`;
  if ('mediaSession' in navigator) { navigator.mediaSession.metadata = new MediaMetadata({ title: `${chap(R.ch).name_simple} ${v.verse_key}`, artist: reciterName(), album: 'Tilawah' }); }
  cancelAnimationFrame(rafId); rafId = requestAnimationFrame(syncLoop);
}
function stopAudio() { audio.pause(); setPlaying(false); cancelAnimationFrame(rafId); }
audio.addEventListener('ended', () => { if (R.cur + 1 < R.verses.length) playVerse(R.cur + 1); else { setPlaying(false); markVerse(-1); toast('End of surah'); } });
audio.addEventListener('pause', () => { if (!audio.ended) setPlaying(false); });
audio.addEventListener('play', () => { setPlaying(true); cancelAnimationFrame(rafId); rafId = requestAnimationFrame(syncLoop); });
audio.addEventListener('error', () => { if (audio.src) { setPlaying(false); toast('Audio failed to load'); } });
function syncLoop() {
  if (!playing) return;
  const v = R.verses[R.cur]; const t = audio.currentTime * 1000;
  const segs = (v?.audio?.segments || []).filter(s => Array.isArray(s) && s.length >= 3);
  let p = 0;
  for (const s of segs) { const [pos, a, b] = s.length >= 4 ? [s[1], s[2], s[3]] : [s[0], s[1], s[2]]; if (t >= a && t < b) { p = pos; break; } if (t >= a) p = pos; }
  if (p && p !== R.word) markVerse(R.cur, p, true);
  rafId = requestAnimationFrame(syncLoop);
}
function markVerse(i, p = 0, scroll) {
  R.word = p;
  rBody.querySelectorAll('.v').forEach(el => { const k = +el.dataset.i; el.classList.toggle('past', i >= 0 && k < i); el.classList.toggle('cur', k === i); });
  rBody.querySelectorAll('.w.hl').forEach(w => w.classList.remove('hl'));
  if (i < 0) return;
  const ve = verseEl(i); if (!ve) return;
  const we = p ? ve.querySelector(`.w[data-p="${p}"]`) : null; if (we) we.classList.add('hl');
  if (scroll && S.autoscroll && Date.now() - userScrollT > 2500) {
    const target = we || ve, r = target.getBoundingClientRect(), sr = rScroll.getBoundingClientRect();
    if (r.top < sr.top + 110 || r.bottom > sr.bottom - 150) scrollToY(rScroll, rScroll.scrollTop + r.top - sr.top - sr.height * 0.35);
  }
}
$('#pl-play').onclick = () => {
  if (playing) { audio.pause(); return; }
  if (R.cur >= 0 && audio.src && !audio.ended) { audio.play().catch(() => {}); return; }
  playVerse(R.cur >= 0 && !audio.ended ? R.cur : currentTopVerse());
};
$('#pl-prev').onclick = () => playVerse(Math.max(0, (R.cur < 0 ? currentTopVerse() : R.cur) - 1));
$('#pl-next').onclick = () => playVerse(Math.min(R.verses.length - 1, (R.cur < 0 ? currentTopVerse() : R.cur) + 1));
if ('mediaSession' in navigator) {
  navigator.mediaSession.setActionHandler('play', () => audio.play());
  navigator.mediaSession.setActionHandler('pause', () => audio.pause());
  navigator.mediaSession.setActionHandler('nexttrack', () => $('#pl-next').click());
  navigator.mediaSession.setActionHandler('previoustrack', () => $('#pl-prev').click());
}

/* ---------- Follow my recitation (beta, Web Speech API ar-SA) ---------- */
const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
let rec = null, followOn = false, fPtr = null, fProcessed = 0;
const normAr = s => String(s).replace(/[\u0610-\u061A\u064B-\u065F\u0670\u06D6-\u06ED\u0640]/g, '').replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/[^\u0621-\u064A]/g, '');
function lev(a, b) { const m = a.length, n = b.length; if (!m || !n) return m + n; let p = Array.from({ length: n + 1 }, (_, j) => j); for (let i = 1; i <= m; i++) { const c = [i]; for (let j = 1; j <= n; j++) c[j] = Math.min(p[j] + 1, c[j - 1] + 1, p[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)); p = c; } return p[n]; }
const similar = (a, b) => a && b && (a === b || (a.length >= 3 && b.length >= 3 && (a.startsWith(b) || b.startsWith(a))) || lev(a, b) <= Math.max(1, Math.floor(Math.max(a.length, b.length) / 4)));
function flatWords() { const out = []; R.verses.forEach((v, vi) => v.words.forEach(w => { if (w.char_type_name === 'word') out.push({ vi, p: w.position, n: normAr(w.text_uthmani) }); })); return out; }
let FW = [];
function toggleFollow() {
  const b = $('#pl-mic');
  if (followOn) { followOn = false; b.classList.remove('on'); try { rec && rec.stop(); } catch {} markVerse(-1); toast('Stopped following'); return; }
  if (!SR) { toast('Speech recognition isn\'t supported in this browser'); return; }
  if (!R.verses.length) return;
  stopAudio(); FW = flatWords();
  const start = currentTopVerse(); fPtr = FW.findIndex(w => w.vi === start); if (fPtr < 0) fPtr = 0;
  rec = new SR(); rec.lang = 'ar-SA'; rec.continuous = true; rec.interimResults = true;
  rec.onresult = e => {
    let all = ''; for (let i = 0; i < e.results.length; i++) all += ' ' + e.results[i][0].transcript;
    const toks = all.split(/\s+/).map(normAr).filter(Boolean);
    for (let t = fProcessed; t < toks.length; t++) {
      for (let k = 0; k < 5 && fPtr + k < FW.length; k++) if (similar(toks[t], FW[fPtr + k].n)) { fPtr += k + 1; fProcessed = t + 1; const w = FW[fPtr - 1]; R.cur = w.vi; markVerse(w.vi, w.p, true); $('#pl-pos').textContent = `Following · ${R.verses[w.vi].verse_key}`; break; }
    }
  };
  rec.onend = () => { if (followOn) { fProcessed = 0; try { rec.start(); } catch {} } };
  rec.onerror = e => { if (e.error === 'not-allowed' || e.error === 'service-not-allowed') { followOn = false; b.classList.remove('on'); toast('Microphone permission denied'); } };
  try { rec.start(); followOn = true; fProcessed = 0; b.classList.add('on'); toast('Listening (beta) — start reciting'); $('#pl-pos').textContent = 'Following your recitation (beta)'; } catch { toast('Could not start microphone'); }
}
$('#pl-mic').onclick = toggleFollow;

/* ---------- boot ---------- */
async function boot() {
  renderHome(); renderQuranList(); renderSearch(); renderSettings();
  pos = Math.max(0, Math.min(N - 1, LS.get('tab', 0))); layoutTabs();
  try {
    const [c, j] = await Promise.all([api('/chapters?language=en'), api('/juzs')]);
    chapters = c.chapters;
    const seen = new Set(); juzs = j.juzs.filter(x => !seen.has(x.juz_number) && seen.add(x.juz_number)).sort((a, b) => a.juz_number - b.juz_number);
  } catch { $('#qlist').innerHTML = '<div class="empty">Couldn\'t reach the Quran API. Check your connection.</div>'; }
  renderHome(); renderQuranList(); loadWordOfDay();
  api('/resources/recitations?language=en').then(d => { reciters = d.recitations; $('#pl-reciter').textContent = reciterName(); renderSettings(); }).catch(() => {});
  const m = location.hash.match(/^#(\d+)(?::(\d+))?$/); if (m) openReader(+m[1], +(m[2] || 1));
}
boot();
if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
