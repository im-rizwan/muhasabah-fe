{
const $ = (q, r = document) => r.querySelector(q), $$ = (q, r = document) => [...r.querySelectorAll(q)];
const calm = matchMedia('(prefers-reduced-motion:reduce)');
const CHECK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.500l4.500 4.500L19 7.500"/></svg>';
// Sample day. at: minutes after midnight, the order the day goes in
const P = [['Fajr', 312], ['Dhuhr', 753], ['Asr', 942], ['Maghrib', 1084], ['Isha', 1172]];
const SIX = [['Morning adhkar', 330, ''], ['Quran', 700, '4 pages'], ['Walk', 900, '20 min'], ['Evening adhkar', 1000, ''], ['Call Mom', 1100, ''], ['Read', 1200, '10 min']];
const NINE = [['Istighfar', 340, '100 times'], ['Gym', 480, '40 min'], ['Duha', 540, ''], ['Learn Arabic', 600, '15 min'], ['Drink water', 720, '8 glasses'], ['Reply to Yusuf', 810, ''], ['Buy fruit', 960, ''], ['Tidy up', 1130, ''], ['Early night', 1230, '']];
const NOW = { morning: 320, afternoon: 950, night: 1272, hard: 1272 };
const S = { idea: 'slide', when: 'afternoon', many: 11, look: matchMedia('(prefers-color-scheme:dark)').matches ? 'dark' : 'light' };
let items = [], now = 0, view = null, turn = 0;
const clock = (m) => `${((Math.floor(m / 60) + 11) % 12) + 1}:${String(m % 60).padStart(2, '0')} ${m < 720 ? 'AM' : 'PM'}`;
const inWords = (m) => (m >= 60 ? `in ${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ''}` : `in ${m} min`);
function fill() {
  now = NOW[S.when];
  const small = S.many === 5 ? [] : S.many === 11 ? SIX : [...SIX, ...NINE];
  items = [...P.map(([name, at]) => ({ name, at, prayer: true, sub: '' })), ...small.map(([name, at, sub]) => ({ name, at, sub, prayer: false }))].sort((a, b) => a.at - b.at).map((i, id) => ({ ...i, id }));
  for (const i of items) i.done = S.when === 'night' ? i.name !== 'Isha' : S.when === 'hard' ? i.name === 'Dhuhr' : S.when === 'morning' ? false : i.at < (i.prayer ? 942 : 720);
}
const begun = (i) => !i.prayer || i.at <= now;
const prayers = () => items.filter((i) => i.prayer);
/** The prayer whose time it is and that isn't logged */
const open = () => { const p = prayers().filter((i) => i.at <= now).pop(); return p && !p.done ? p : null; };
const next = () => prayers().find((i) => i.at > now);
const left = () => items.filter((i) => !i.done);
const whole = () => left().length === 0;
const late = () => now >= 1140;
function status() {
  const o = open(), n = next(), then = n ? `${n.name} at ${clock(n.at)}` : 'Fajr tomorrow at 5:12 AM';
  if (whole()) return ['Everything for today is done', `May Allah accept it. Fajr tomorrow at 5:12 AM`];
  if (o) return [`${o.name} now`, `Not logged yet · ${then}`];
  return n ? [then, inWords(n.at - now)] : [left().length ? 'The day is nearly done' : '', then];
}
/** Never a sum of what's undone on the evening of a hard day */
function count() {
  const d = items.length - left().length, l = left().length;
  if (whole()) return ['', 'All done'];
  if (late() && d < items.length / 2) return [String(d), ' done today'];
  return [String(l), ' left'];
}
const topRow = () => `<div class="top"><span>Sunday 27 December · ${clock(now)}</span><b><span class="roll"><i>${count()[0]}</i></span><span class="w2">${count()[1]}</span></b></div>`;
function roll(root) {
  const [n, w] = count(), box = $('.roll', root), was = box.textContent;
  $('.w2', root).textContent = w;
  if (was === n) return;
  const down = Number(n) < Number(was); box.innerHTML = `<i>${n}</i>`;
  if (calm.matches) return;
  box.firstChild.animate([{ transform: `translateY(${down ? 100 : -100}%)`, opacity: 0 }, { transform: 'none', opacity: 1 }], { duration: 380, easing: 'cubic-bezier(.3,1.5,.45,1)' });
}
const play = (el, frames, o) => (calm.matches || !el ? null : el.animate(frames, o));
const buzz = (p) => { try { navigator.vibrate?.(p); } catch { /* not every phone */ } };
const label = (i) => `${i.name}, ${i.done ? 'done' : i.prayer ? (begun(i) ? 'not logged yet' : `begins at ${clock(i.at)}`) : [i.sub, 'not done yet'].filter(Boolean).join(', ')}`;
let hush;
function say(words, action, run) {
  const s = $('#say'); $('p', s).textContent = words; const b = $('button', s);  s.style.pointerEvents = action ? '' : 'none'; b.hidden = !action; b.textContent = action ?? '';
  b.onclick = () => { s.classList.remove('on'); run?.(); }; s.classList.add('on'); clearTimeout(hush); hush = setTimeout(() => s.classList.remove('on'), 5000);
}
/** One thing done, or taken back */
function press(i, ev) {
  if (!i.done && !begun(i)) {
    buzz(8);
    say(`${i.name} begins at ${clock(i.at)}.`, 'Go to that time', () => { now = i.at + 6; view.time(); });
    return false;
  }
  $('#say').classList.remove('on');
  i.done = !i.done; turn += 1; i.turn = turn; buzz(!i.done ? 6 : whole() ? [14, 60, 14, 60, 30] : i.prayer ? [12, 40, 16] : 12);
  const r = $('#phone').getBoundingClientRect(), b = ev?.currentTarget?.getBoundingClientRect?.() ?? r;
  const x = ev?.clientX || b.left + b.width / 2, y = ev?.clientY || b.top + b.height / 2;
  view.change(i, { x: x - r.left, y: y - r.top, bx: x - b.left, by: y - b.top });
  return true;
}

const why = (i) => (i.done ? (i.prayer ? 'Prayed' : ['Done', i.sub].filter(Boolean).join(' · ')) : i.prayer ? (i === open() ? 'Not logged yet' : begun(i) ? 'Can still be made up' : `Begins at ${clock(i.at)}`) : i.sub);
/** Today's own lists: one tap ticks, one tap takes it back */
function List(root) {
  const mark = '<svg viewBox="0 0 28 28" aria-hidden="true"><circle class="o" cx="14" cy="14" r="12"/><circle class="f" cx="14" cy="14" r="13"/><path d="M8.800 14.600l3.600 3.600L19.500 10.500"/></svg>';
  const part = (name, l) => (l.length ? `<h2>${name}<span></span></h2><div class="card">${l.map((i) => `<button class="ln ${i.prayer ? 'p' : ''}" data-id="${i.id}">${mark}<span class="n">${i.name}<small></small></span><span class="t">${i.prayer ? clock(i.at) : ''}</span></button>`).join('')}</div>` : '');
  root.innerHTML = part('Salah today', prayers()) + part('Your routine', items.filter((i) => !i.prayer));
  root.onclick = (e) => { const b = e.target.closest('.ln'); if (b) press(items[b.dataset.id], { currentTarget: b, clientX: e.clientX, clientY: e.clientY }); };
  const o = {
    paint(at) {
      for (const i of items) {
        const b = $(`[data-id="${i.id}"]`, root); b.classList.toggle('done', i.done); b.classList.toggle('now', i === open()); b.classList.toggle('later', !i.done && !begun(i)); b.classList.toggle('at', at === i);
        const s = $('small', b); s.textContent = i.prayer && !i.done && !begun(i) ? '' : i === open() ? 'Now' : i.prayer ? why(i) : i.sub; s.hidden = !s.textContent; b.setAttribute('aria-pressed', i.done); b.setAttribute('aria-label', label(i));
      }
      const r = items.filter((i) => !i.prayer), h = $$('h2 span', root)[1]; if (h) h.textContent = `${r.filter((i) => i.done).length} of ${r.length} done`;
    },
  };
  o.paint(); return o;
}
/** What comes next: the open prayer, then what can be done now, in the day's order from here on */
function upNext(from) {
  const o = open(); if (o) return o;
  const l = left().filter(begun), k = from ? items.indexOf(from) : -1;
  return l.find((i) => items.indexOf(i) > k) ?? l[0] ?? left()[0] ?? null;
}

// 1. Slide: every thing is a bar, the prayers tall. Slide along to see each, press the button or pull the bar up to finish it
const ICON = { ok: '<path d="M5 12.500l4.500 4.500L19 7.500"/>', back: '<path d="M8 5L4 9l4 4M4 9h9.500a5.500 5.500 0 0 1 0 11H9"/>', wait: '<circle cx="12" cy="12" r="8.500"/><path d="M12 7.500V12l3 2"/>' };
function Slide(root) {
  root.innerHTML = `<div class="slide"><div class="hold">${topRow()}<div class="lens"><div><h1></h1><p class="sub"></p></div><button class="do"></button></div><div class="bar" role="slider" tabindex="0" aria-label="Your day, thing by thing. Enter finishes the one you're on" aria-valuemin="1" aria-valuemax="${items.length}"></div></div><div class="list"></div></div>`;
  const bar = $('.bar', root), go = $('.do', root), h1 = $('h1', root), sub = $('.sub', root), list = List($('.list', root));
  bar.innerHTML = `${items.map(() => '<b><u></u></b>').join('')}${items.map((i) => (i.prayer ? `<i>${i.name}</i>` : '')).join('')}<s></s>`;
  const bs = $$('b', bar), us = $$('u', bar), names = $$('i', bar), dot = $('s', bar), N = items.length, MID = 54, MIN = 2.5;
  let sel = whole() ? null : upNext(), W = 0, w = [], h = [], base = [], live = false, fx = 0, pull = 0, raf = 0, lock = 0, settle, fuse = whole() ? 1 : 0;
  const z = () => new Float64Array(N), mag = z(), mv = z(), e = z(), ev = z(), c = z(), cv = z(), fill = z().map((_, k) => (items[k].done ? 1 : 0)), fv = z(); let kicks = [], last = 0;
  function measure() {
    W = bar.clientWidth; const units = items.reduce((a, i) => a + (i.prayer ? 2.1 : 1), 0), u = Math.min(19, W / (units + .62 * (N - 1)));
    w = items.map((i) => (i.prayer ? 2.1 : 1) * u); h = items.map((i) => (i.prayer ? 92 : 46)); const g = (W - w.reduce((a, b) => a + b, 0)) / Math.max(1, N - 1); let x = 0; base = w.map((v) => { const c = x + v / 2; x += v + g; return c; });
  }
  const near = (x) => { for (let k = 0; k < N - 1; k += 1) if (x < (base[k] + w[k] / 2 + base[k + 1] - w[k + 1] / 2) / 2) return k; return N - 1; };
  function draw() {
    const ms = w.map((v, k) => v * (1 + mag[k]) + c[k] * (items[k].prayer ? 4 : 13)), raw = ms.reduce((a, b) => a + b, 0); let g = (W - raw) / Math.max(1, N - 1), s = 1; if (g < MIN) { g = MIN; s = (W - MIN * (N - 1)) / raw; }
    let x = 0, p = 0; const one = W / N;
    for (let k = 0; k < N; k += 1) {
      let ww = ms[k] * s, X = x, hh = h[k] * (1 + .16 * mag[k]) + e[k] + c[k] * (items[k].prayer ? 4 : 30); x += ww + g;
      if (fuse > .001) { X += (one * k - X) * fuse; ww += (one + 1.4 - ww) * fuse; hh += (60 + e[k] - hh) * fuse; }
      const b = bs[k], r = Math.min(ww / 2, 14), ri = r * (1 - fuse), L = k === 0 ? 20 * fuse + ri : ri, R = k === N - 1 ? 20 * fuse + ri : ri;
      hh = Math.max(ww, hh); b.style.width = `${ww}px`; b.style.height = `${hh}px`; b.style.transform = `translate(${X}px,${MID - hh / 2 - e[k] * .22 * (1 - fuse)}px)`; b.style.borderRadius = `${L}px ${R}px ${R}px ${L}px`;
      us[k].style.height = `${Math.max(0, Math.min(1, fill[k])) * 100}%`;
      if (items[k].prayer) { const n = names[p], nw = n.offsetWidth; n.style.transform = `translateX(${Math.max(0, Math.min(W - nw, X + ww / 2 - nw / 2))}px)`; n.style.opacity = 1 - fuse; p += 1; }
      if (items[k] === sel) dot.style.transform = `translate(${X + ww / 2 - 3}px,${Math.min(106, MID + hh / 2 + 5)}px)`;
    }
    dot.style.opacity = sel && fuse < .5 && !sel.prayer ? 1 : 0;
  }
  function step(t) {
    const dt = Math.min(.032, (t - last) / 1000 || .016); last = t; let busy = live || kicks.length > 0;
    kicks = kicks.filter((k) => { if (t < k.t) return true; ev[k.j] += k.v; return false; });
    const sp = (a, v, k, to, st, da) => { v[k] += ((to - a[k]) * st - v[k] * da) * dt; a[k] += v[k] * dt; if (Math.abs(to - a[k]) > .002 || Math.abs(v[k]) > .02) busy = true; };
    for (let k = 0; k < N; k += 1) {
      const d = live ? (base[k] - fx) / Math.max(20, W / 9) : 0, to = fuse > 0 && whole() ? 0 : live ? 1.15 * Math.exp(-d * d) : 0; sp(c, cv, k, items[k] === sel && !whole() ? 1 : 0, 330, 25);
      sp(mag, mv, k, to, live ? 420 : 240, live ? 34 : 24); sp(e, ev, k, live && pull && items[k] === sel ? Math.max(-14, Math.min(26, pull * .3)) : 0, 210, 9.5); sp(fill, fv, k, items[k].done ? (live && pull < 0 && items[k] === sel && pull < -12 ? 1 + (pull + 12) / 64 : 1) : (live && items[k] === sel && begun(items[k]) ? Math.max(0, Math.min(1, (pull - 12) / 64)) : 0), 300, 26);
    }
    const f = whole() && !kicks.length && performance.now() > lock ? 1 : whole() ? fuse : 0; if (Math.abs(f - fuse) > .001) { fuse += (f - fuse) * Math.min(1, dt * 9); busy = true; } else fuse = f;
    if (whole() && fuse < 1) busy = true;
    draw(); raf = busy && bar.isConnected ? requestAnimationFrame(step) : 0;
  }
  function run() {
    if (calm.matches) { items.forEach((i, k) => { mag[k] = 0; c[k] = i === sel && !whole() ? 1 : 0; e[k] = 0; fill[k] = i.done ? 1 : 0; }); fuse = whole() ? 1 : 0; return draw(); }
    if (!raf) { last = performance.now(); raf = requestAnimationFrame(step); }
  }
  /** A wave runs outward through the day from the thing that was done */
  function wave(k, v, reach) { const t = performance.now(); for (let j = 0; j < N; j += 1) { const d = Math.abs(j - k); kicks.push({ t: t + d * (N > 12 ? 24 : 42), j, v: v * Math.exp(-d / reach) }); } }
  function lens(dir) {
    const o = open(), n = next(), end = whole();
    const title = end ? 'Everything for today is done' : sel.name; h1.style.fontSize = end ? '26px' : '';
    sub.textContent = end ? 'May Allah accept it. Fajr tomorrow at 5:12 AM' : [why(sel) || (sel.prayer ? '' : 'When you’re ready'), sel === o || !o ? (n && sel !== n ? `${n.name} at ${clock(n.at)}` : !n ? 'Fajr tomorrow at 5:12 AM' : inWords(n.at - now)) : `${o.name} now`].filter(Boolean).join(' · ');
    if (h1.textContent !== title) { h1.textContent = title; if (dir) play(h1, [{ transform: `translateX(${dir * 10}px)`, opacity: .1 }, { transform: 'none', opacity: 1 }], { duration: live ? 120 : 260, easing: 'cubic-bezier(.2,.8,.2,1)' }); }
    const kind = end ? 'none' : sel.done ? 'back' : begun(sel) ? 'ok' : 'wait'; go.className = `do ${kind}`; go.hidden = end; if (!end) { go.innerHTML = `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[kind]}</svg>`; go.setAttribute('aria-label', sel.done ? `Take back ${sel.name}` : sel.prayer ? `Log ${sel.name} as prayed` : `${sel.name} is done`); }
    names.forEach((x, k) => x.classList.toggle('on', prayers()[k] === sel)); bs.forEach((b, k) => { b.className = `${items[k].done ? 'dn' : ''} ${items[k] === sel ? 'sel' : ''} ${items[k] === o ? 'now' : ''} ${!items[k].done && !begun(items[k]) ? 'later' : ''}`; });
    bar.setAttribute('aria-valuenow', sel ? items.indexOf(sel) + 1 : N); bar.setAttribute('aria-valuetext', end ? 'Everything for today is done' : `${label(sel)}. ${count().join('')}`); list.paint(live ? sel : null);
  }
  function choose(k, soft) { const i = items[k]; if (!i || i === sel) return; const d = sel ? Math.sign(k - items.indexOf(sel)) : 1; sel = i; if (!soft) buzz(4); lens(d); run(); }
  const start = { on: false }; let armed = true, y0 = 0;
  bar.onpointerdown = (ev2) => { if (whole()) return; clearTimeout(settle); Object.assign(start, { on: true, x: ev2.clientX, y: ev2.clientY, id: ev2.pointerId }); };
  bar.onpointermove = (ev2) => {
    if (!start.on || ev2.pointerId !== start.id) return; const r = bar.getBoundingClientRect();
    if (!live) { if (Math.abs(ev2.clientX - start.x) < 7) return; live = true; y0 = ev2.clientY; pull = 0; armed = true; bar.setPointerCapture(ev2.pointerId); buzz(6); }
    const up = y0 - ev2.clientY; if (Math.abs(up) < 12) { fx = Math.max(0, Math.min(W, ev2.clientX - r.left)); const k = near(fx); if (items[k] !== sel) { choose(k); y0 = ev2.clientY; } armed = armed || Math.abs(up) < 6; }
    pull = armed ? up : 0;
    if (armed && sel && ((!sel.done && pull > 72) || (sel.done && pull < -72))) { armed = false; pull = 0; y0 = ev2.clientY; press(sel, { currentTarget: bar, clientX: ev2.clientX, clientY: ev2.clientY }); }
    if (!armed) y0 = ev2.clientY; run();
  };
  const lift = (ev2) => {
    if (!start.on) return; start.on = false; const was = live; live = false; pull = 0;
    if (!was && ev2.type === 'pointerup') choose(near(ev2.clientX - bar.getBoundingClientRect().left));
    lens(0); run();
  };
  bar.onpointerup = lift; bar.onpointercancel = lift;
  bar.onkeydown = (k) => { if (whole()) return; const at = items.indexOf(sel), to = { ArrowRight: at + 1, ArrowUp: at + 1, ArrowLeft: at - 1, ArrowDown: at - 1, Home: 0, End: N - 1 }[k.key]; if (to !== undefined) { k.preventDefault(); clearTimeout(settle); choose(Math.max(0, Math.min(N - 1, to))); } else if (k.key === 'Enter' || k.key === ' ') { k.preventDefault(); press(sel); } };
  go.onclick = (c) => { if (performance.now() > lock) press(sel, c); };
  measure(); lens(0); items.forEach((i, k) => { c[k] = i === sel ? 1 : 0; }); draw();
  return {
    name: 'slide', fit() { measure(); draw(); },
    change(i) {
      const k = items.indexOf(i); clearTimeout(settle); sel = i; roll(root); lock = performance.now() + (whole() ? 1500 : 320);
      if (!calm.matches) { if (i.done) { ev[k] += i.prayer ? 560 : 480; wave(k, i.prayer ? 440 : 280, i.prayer ? 4.5 : 2.6); if (whole()) { setTimeout(() => bar.isConnected && (wave(0, 560, 40), run()), 480); } } else ev[k] -= 260; }
      lens(whole() ? 1 : 0); list.paint(i); run(); play(go, [{ transform: 'scale(.82)' }, { transform: 'none' }], { duration: 360, easing: 'cubic-bezier(.3,1.7,.45,1)' });
      settle = setTimeout(() => { if (!bar.isConnected || live || whole()) return; const n = i.done ? upNext(i) : i; if (n) { choose(items.indexOf(n), true); lens(0); } }, 850);
    },
    time() { $('.top span', root).textContent = `Sunday 27 December · ${clock(now)}`; sel = upNext(sel) ?? sel; lens(1); roll(root); run(); },
  };
}

// 2. Rows: the list is the bar. Each row fills under the finger and joins the rows done beside it
function Rows(root) {
  root.innerHTML = `<div class="piece">${topRow()}<div class="head"><h1></h1><p class="sub"></p></div><div class="rows"></div></div>`;
  const rows = $('.rows', root), many = items.length > 12;
  rows.innerHTML = items.map((i) => `<button class="rw ${i.prayer ? 'p' : ''}" data-id="${i.id}"><span class="paper"></span><span class="n">${i.name}</span><span class="t"></span><svg viewBox="0 0 26 26" aria-hidden="true"><circle cx="13" cy="13" r="11"/></svg><span class="ink"><u><span class="over"><span class="n">${i.name}</span><span class="t"></span><svg viewBox="0 0 26 26" aria-hidden="true"><path d="M6.500 13.500l4.500 4.500L20 8.500"/></svg></span></u></span></button>`).join('');
  const row = (i) => $(`[data-id="${i.id}"]`, rows);
  const tall = (i) => (S.many === 5 ? 84 : i === open() ? 82 : i.done ? (i.prayer ? 48 : many ? 32 : 38) : i.prayer ? 56 : 46);
  const head = () => { const [a, b] = status(); $('h1', root).textContent = a; $('.sub', root).textContent = b; };
  function paint() {
    const o = open();
    items.forEach((i, k) => {
      const r = row(i), c = (n, v) => r.classList.toggle(n, v); c('done', i.done); c('up', i.done && !!items[k - 1]?.done); c('dn', i.done && !!items[k + 1]?.done); c('now', i === o); c('later', !i.done && !begun(i));
      r.style.setProperty('--h', `${tall(i)}px`); r.setAttribute('aria-pressed', i.done); r.setAttribute('aria-label', label(i)); for (const t of $$('.t', r)) t.textContent = i.prayer ? (i === o ? (next() ? `until ${clock(next().at)}` : 'now') : clock(i.at)) : i.sub;
    });
  }
  let d = null, dragged = 0;
  rows.onpointerdown = (e) => { const b = e.target.closest('.rw'); if (b) d = { b, i: items[b.dataset.id], x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; };
  rows.onpointermove = (e) => {
    if (!d || e.pointerId !== d.id) return; const dx = e.clientX - d.x;
    if (!d.on) { if (Math.abs(dx) < 8) return; if ((dx > 0) === d.i.done) return; d.on = true; d.b.classList.add('drag'); d.b.setPointerCapture(e.pointerId); }
    const p = Math.max(0, Math.min(1, Math.abs(dx) / d.b.offsetWidth)); d.p = begun(d.i) || d.i.done ? p : p * .15; const was = d.far; d.far = d.p > .36; if (was !== undefined && was !== d.far) buzz(8);
    const v = (d.i.done ? -d.p : d.p - 1) * 100; $('.ink u', d.b).style.transform = `translateX(${v}%)`; $('.over', d.b).style.transform = `translateX(${-v}%)`;
  };
  const end = (e) => { if (!d) return; const q = d; d = null; if (!q.on) return; dragged = performance.now(); q.b.classList.remove('drag'); $('.ink u', q.b).style.transform = ''; $('.over', q.b).style.transform = ''; if (e.type === 'pointerup' && (q.far || !begun(q.i))) press(q.i, { currentTarget: q.b, clientX: e.clientX, clientY: e.clientY }); };
  rows.onpointerup = end; rows.onpointercancel = end;
  rows.onclick = (e) => { const b = e.target.closest('.rw'); if (b && performance.now() - dragged > 120) press(items[b.dataset.id], { currentTarget: b, clientX: e.clientX, clientY: e.clientY }); };
  head(); paint();
  { const o = open(), far = o ? rows.offsetTop + row(o).offsetTop + 100 - ($('#phone').clientHeight - 90) : 0; if (far > 0) requestAnimationFrame(() => { root.scrollTop = far; }); }
  return {
    name: 'rows',
    change(i) {
      const k = items.indexOf(i); paint(); head(); roll(root);
      if (i.done) for (const [n, v] of [[k - 1, -1], [k + 1, 1], [k - 2, -.5], [k + 2, .5]]) if (items[n]) play(row(items[n]), [{ transform: 'none' }, { transform: `translateY(${v * (items[n].done ? 3 : 7)}px)`, offset: .3 }, { transform: 'none' }], { duration: 440, delay: 110, easing: 'cubic-bezier(.3,.8,.3,1)' });
      if (whole()) { setTimeout(() => root.scrollTo({ top: 0, behavior: calm.matches ? 'auto' : 'smooth' }), 250); items.forEach((x, n) => play($('.ink u', row(x)), [{ filter: 'none' }, { filter: 'brightness(1.35)', offset: .35 }, { filter: 'none' }], { duration: 620, delay: 360 + n * (800 / items.length), easing: 'ease-in-out' })); play(rows, [{ transform: 'none' }, { transform: 'scale(1.018)', offset: .4 }, { transform: 'none' }], { duration: 700, delay: 1150, easing: 'cubic-bezier(.3,1.2,.4,1)' }); }
    },
    time() { $('.top span', root).textContent = `Sunday 27 December · ${clock(now)}`; head(); paint(); roll(root); },
  };
}

// 3. Pull: one bar under the thumb. The next thing stands open in it, and pulling the handle across finishes it
function Pull(root) {
  root.innerHTML = `<div class="pull">${topRow()}<div class="head"><h1></h1><p class="sub"></p></div><div class="list"></div></div>`;
  const list = List($('.list', root)), dock = document.createElement('div'); dock.id = 'dock';
  dock.innerHTML = `<div class="tr" role="progressbar" aria-label="Your day" aria-valuemin="0" aria-valuemax="${items.length}">${items.map((i) => `<b class="${i.prayer ? '' : 's'}" data-id="${i.id}"><u></u><span class="txt"><strong>${i.name}</strong><small></small></span></b>`).join('')}<button id="knob"><svg class="a" viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg><svg class="k" viewBox="0 0 24 24" aria-hidden="true">${ICON.ok}</svg></button></div><div class="fin"><strong>Everything for today is done</strong></div>`;
  $('#phone').append(dock); $('#say').classList.add('high');
  const tr = $('.tr', dock), knob = $('#knob', dock), seg = (i) => $(`b[data-id="${i.id}"]`, dock), GAP = 3, EASE = 'cubic-bezier(.3,1.25,.4,1)';
  let cur = whole() ? null : upNext(), big = 0, bx = 0, at = 0, busy = false;
  const head = () => { const [a, b] = status(); $('h1', root).textContent = a; $('.sub', root).textContent = b; };
  function place(ms = 460) {
    const W = tr.clientWidth, dn = items.filter((i) => i.done).sort((a, b) => (a.turn ?? 0) - (b.turn ?? 0) || a.id - b.id), rest = left().filter((i) => i !== cur), q = [...dn, ...(cur ? [cur] : []), ...rest], units = [...dn, ...rest].reduce((a, i) => a + (i.prayer ? 2 : 1), 0), gaps = GAP * (q.length - 1);
    const u = cur ? Math.min(13, (W * .5 - gaps) / Math.max(1, units), (W - gaps - 160) / Math.max(1, units)) : (W - gaps) / units; big = cur ? W - gaps - u * units : 0; let x = 0; const t = calm.matches || !ms ? 'none' : `transform ${ms}ms ${EASE},width ${ms}ms ${EASE}`;
    q.forEach((i, k) => { const s = seg(i), wd = i === cur ? big : u * (i.prayer ? 2 : 1); s.style.transition = t; s.style.width = `${wd}px`; s.style.transform = `translateX(${x}px)`; s.className = `${i.prayer ? '' : 's'} ${i === cur ? 'big' : ''} ${k === 0 ? 'first' : ''} ${k === q.length - 1 ? 'last' : ''} ${!i.done && !begun(i) ? 'later' : ''}`; const f = $('u', s); f.style.transition = calm.matches || !ms ? 'none' : 'width .2s'; f.style.width = i.done ? '101%' : i === cur ? '0' : '0'; $('small', s).textContent = i === cur ? (begun(i) ? (i.sub || 'Pull across') : `From ${clock(i.at)}`) : ''; if (i === cur) { bx = x; const wd2 = $('strong', s); wd2.style.fontSize = '21px'; wd2.style.fontSize = `${Math.min(21, Math.floor(21 * (big - 74) / wd2.scrollWidth))}px`; $('.txt', s).style.opacity = ''; } x += wd + GAP; });
    knob.style.transition = t; knob.style.transform = `translateX(${bx}px)`; knob.hidden = !cur; knob.style.opacity = cur && !begun(cur) ? .35 : 1; knob.classList.remove('ok'); knob.setAttribute('aria-label', cur ? (cur.prayer ? `Log ${cur.name} as prayed` : `${cur.name} is done`) : 'All done'); at = 0;
    dock.classList.toggle('whole', !cur); tr.setAttribute('aria-valuenow', dn.length); tr.setAttribute('aria-valuetext', count().join(''));
  }
  const drag = (x, ms = 0) => { at = x; const f = $('u', seg(cur)); knob.style.transition = ms ? `transform ${ms}ms cubic-bezier(.3,.7,.3,1)` : 'none'; f.style.transition = ms ? `width ${ms}ms cubic-bezier(.3,.7,.3,1)` : 'none'; knob.style.transform = `translateX(${bx + x}px)`; f.style.width = x || ms ? `${x + 30}px` : '0'; $('.txt', seg(cur)).style.opacity = x ? Math.max(0, 1 - (x / (big - 60)) * 2.4) : ''; };
  function finish(ev2) { if (busy || !cur) return; if (!begun(cur)) { drag(0, 200); return press(cur); } busy = true; const i = cur, end = big - 60, ms = calm.matches ? 0 : Math.max(60, 230 * (1 - at / end)); drag(end, ms); setTimeout(() => { busy = false; press(i, ev2); }, ms); }
  let d = null;
  dock.onpointerdown = (e) => { if (busy || !cur) return; const b = e.target.closest('b'); d = { x: e.clientX, id: e.pointerId, on: false, b, far: false }; };
  dock.onpointermove = (e) => {
    if (!d || e.pointerId !== d.id) return; const r = tr.getBoundingClientRect(), dx = e.clientX - d.x; if (!d.on) { if (dx < 7) return; if (d.x - r.left < bx - 12 || d.x - r.left > bx + big) return; d.on = true; dock.setPointerCapture(e.pointerId); }
    const end = big - 60; let x = Math.max(0, Math.min(end, dx)); if (!begun(cur)) x = Math.min(22, x * .2); drag(x); const far = x > end * .5; if (far !== d.far) { d.far = far; knob.classList.toggle('ok', far); buzz(8); }
    if (begun(cur) && x >= end - 1) { d = null; finish(e); }
  };
  const lift = (e) => {
    if (!d) return; const q = d; d = null; if (q.on) return e.type === 'pointerup' && (q.far || !begun(cur)) ? finish(e) : drag(0, 220);
    if (e.type !== 'pointerup') return; const x = e.clientX - tr.getBoundingClientRect().left; if (x >= bx - 8 && x <= bx + big + 4) return finish(e);
    // A tap beside it opens the nearest thing that is left
    const l = left().filter((i) => i !== cur).map((i) => { const c = seg(i).getBoundingClientRect(); return [Math.abs(c.left + c.width / 2 - e.clientX), i]; }).sort((a, b) => a[0] - b[0])[0]; if (l && l[0] < 40) { cur = l[1]; buzz(4); place(); }
  };
  dock.onpointerup = lift; dock.onpointercancel = lift; knob.onclick = (e) => { if (e.detail === 0) finish(); };
  head(); place(0);
  return {
    name: 'pull', fit() { place(0); },
    change(i) {
      const f = $('u', seg(i)); if (i.done) { f.style.width = '101%'; knob.classList.add('ok'); }
      cur = whole() ? null : i.done ? (cur === i || !cur || cur.done ? upNext(i) : cur) : i; if (i.done && open()) cur = open(); head(); list.paint(i); setTimeout(() => list.paint(), 700); roll(root);
      setTimeout(() => place(), i.done && !calm.matches ? 130 : 0); play(dock, [{ transform: 'none' }, { transform: 'scale(1.025,1.06)', offset: .35 }, { transform: 'none' }], { duration: whole() ? 700 : 380, easing: 'ease-out' });
      if (i.done && !whole()) say(`${i.name} ${i.prayer ? 'logged as prayed' : 'done'}`, 'Undo', () => press(i));
    },
    time() { $('.top span', root).textContent = `Sunday 27 December · ${clock(now)}`; cur = upNext(); head(); list.paint(); place(); roll(root); },
    leave() { dock.remove(); $('#say').classList.remove('high'); },
  };
}
const told = new Set(), HOW = { slide: 'Slide along the bar. Pull a piece up to finish it, or press the tick.', rows: 'Tap a row, or slide your finger across it.', pull: 'Pull the arrow across, or tap it.' };
const IDEAS = { slide: Slide, rows: Rows, pull: Pull };
function show() {
  document.documentElement.dataset.look = S.look; view?.leave?.(); $('#say').classList.remove('on'); fill();
  const day = $('#day'); day.scrollTop = 0; view = IDEAS[S.idea](day);
  $$('#pick [data-idea]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.idea === S.idea));
  $$('#sheet .g').forEach((g) => $$('button', g).forEach((b) => b.setAttribute('aria-pressed', b.dataset.v === String(S[g.dataset.k]))));
  play(day, [{ opacity: 0 }, { opacity: 1 }], { duration: 260 });
  if (!told.has(S.idea)) { told.add(S.idea); say(HOW[S.idea]); }
}
$$('#pick [data-idea]').forEach((b) => { b.onclick = () => { S.idea = b.dataset.idea; show(); }; });
$('#more').onclick = () => $('#sheet').classList.add('on');
$('#close').onclick = () => $('#sheet').classList.remove('on');
$('#sheet').onclick = (e) => { if (e.target.id === 'sheet') $('#sheet').classList.remove('on'); };
$$('#sheet .g button').forEach((b) => { b.onclick = () => { const k = b.parentNode.dataset.k; S[k] = k === 'many' ? Number(b.dataset.v) : b.dataset.v; show(); }; });
addEventListener('keydown', (e) => { if (e.key === 'Escape') $('#sheet').classList.remove('on'); });
let was = innerWidth; addEventListener('resize', () => { if (innerWidth !== was) { was = innerWidth; view?.fit?.(); } });
if (location.hash.length > 1) for (const part of location.hash.slice(1).split('-')) { const [k, v] = [part[0], part.slice(1)]; if (k === 'i' && IDEAS[v]) S.idea = v; if (k === 'w' && NOW[v]) S.when = v; if (k === 'm' && ['5', '11', '20'].includes(v)) S.many = Number(v); if (k === 'l' && /^(light|dark)$/.test(v)) S.look = v; }
document.fonts?.ready.then(() => view?.fit?.());
show();
}
