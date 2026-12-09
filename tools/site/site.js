// KuralBench page behaviour: sound, theme, toast, sky, card reveal and count-up, copy, segmented
// controls, the command palette, the header that steps aside, the rolling list, the leaderboard, the baseline rows and
// the sample viewer. No inline styles: the page's CSP allows custom properties only through CSSOM, as set here.
(() => {
  'use strict';
  const doc = document, root = doc.documentElement;
  const $ = (s, r = doc) => r.querySelector(s);
  const $$ = (s, r = doc) => [...r.querySelectorAll(s)];
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const travel = () => (RM ? 'auto' : 'smooth');
  const load = (k) => { try { return localStorage.getItem(k); } catch (_) { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch (_) {} };
  const restart = (el, c) => { el.classList.remove(c); void el.offsetWidth; el.classList.add(c); };

  /* ---- sound: one palette played live by Web Audio, no files. Every note sits in D major pentatonic. Small actions
     pluck, moments ring. On by default, silent until the first gesture; the footer toggle stores kb-sound. */
  const sound = { on: load('kb-sound') !== 'off' };
  const PENTA = [0, 2, 4, 7, 9], MASTER = 0.16;
  const hz = (d) => 440 * 2 ** ((62 + PENTA[((d % 5) + 5) % 5] + 12 * Math.floor(d / 5) - 69) / 12);
  let ctx = null, bus, noise, live = 0, last = 0, hov = 0;
  function wake() {
    if (ctx) { if (ctx.state !== 'running') ctx.resume().catch(() => {}); return; }
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (_) { return; }
    const s = ctx.createBufferSource(); s.buffer = ctx.createBuffer(1, 1, 22050); s.connect(ctx.destination); s.start(0);
    const comp = ctx.createDynamicsCompressor(); comp.threshold.value = -16; comp.ratio.value = 4; comp.connect(ctx.destination);
    const master = ctx.createGain(); master.gain.value = MASTER; master.connect(comp);
    const sat = ctx.createWaveShaper(), c = new Float32Array(1024);
    for (let i = 0; i < 1024; i++) c[i] = Math.tanh(1.8 * (i / 511.5 - 1)) / Math.tanh(1.8);
    sat.curve = c; sat.oversample = '2x'; bus = sat; sat.connect(master);
    const verb = ctx.createConvolver(), n = ctx.sampleRate * 1.1, ir = ctx.createBuffer(2, n, ctx.sampleRate), wet = ctx.createGain();
    for (let k = 0; k < 2; k++) { const d = ir.getChannelData(k); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3; }
    verb.buffer = ir; wet.gain.value = .06; sat.connect(verb).connect(wet).connect(master);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const nd = noise.getChannelData(0); for (let i = 0; i < nd.length; i++) nd[i] = Math.random() * 2 - 1;
  }
  ['pointerdown', 'keydown', 'touchend'].forEach((t) => addEventListener(t, wake, { passive: true }));
  const ready = () => sound.on && ctx && ctx.state === 'running' && live < 40;
  function env(g, t, amp, dec, att = .003) {
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + att); g.gain.exponentialRampToValueAtTime(.0001, t + att + dec);
    return t + att + dec + .05;
  }
  function voice(o, end, t) { o.detune.value = (Math.random() - .5) * 8; live++; o.onended = () => { live--; }; o.start(t); o.stop(end); }
  function osc(f, t, amp, dec, att) {
    if (f > 12000 || amp <= 0) return;
    const o = ctx.createOscillator(), g = ctx.createGain(); o.frequency.value = f; o.connect(g).connect(bus); voice(o, env(g, t, amp, dec, att), t);
  }
  function hiss(t, dur, f, q, amp) {
    const s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noise; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t);
    s.connect(b).connect(g).connect(bus);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(amp, t + Math.min(.004, dur / 3));
    g.gain.exponentialRampToValueAtTime(.0001, t + dur); s.start(t, Math.random() * .5); s.stop(t + dur + .02);
  }
  function pluck(f, t, v, d) { osc(f, t, v, 1.1 * d); osc(f * 2, t, v * .06, .3 * d); osc(f * 5.95, t, v * .1, .06); hiss(t, .012, 3200, 1.5, v * .12); }
  function keys(f, t, v, d) {
    if (f > 6000) return;
    const c = ctx.createOscillator(), m = ctx.createOscillator(), mg = ctx.createGain(), g = ctx.createGain();
    c.frequency.value = f; m.frequency.value = f;
    mg.gain.setValueAtTime(f * 1.8, t); mg.gain.exponentialRampToValueAtTime(f * .12, t + .5 * d);
    m.connect(mg).connect(c.frequency); c.connect(g).connect(bus);
    const end = env(g, t, v * .8, 1.5 * d, .006); m.start(t); m.stop(end); voice(c, end, t); osc(f * 7, t, v * .04, .05);
  }
  const ROLE = { pluck, moment: keys };
  const at = (dt) => ctx.currentTime + .01 + dt;
  const note = (role, deg, dt = 0, v = .5, d = 1) => { if (!ready()) return; last = performance.now(); ROLE[role](hz(deg), at(dt), v, d * .6); };
  const tick = (deg, dt = 0, v = .4) => { if (ready()) hiss(at(dt), .014, hz(deg) * 4, 2.2, v * .5); };
  const strum = (role, degs, gap, v, d, dt = 0) => degs.forEach((g, i) => note(role, g, dt + i * gap, v, d));
  const S = {
    tap: () => note('pluck', 5, 0, .45, .35),
    tab: (i = 0) => note('moment', 5 + Math.max(0, i), 0, .3, .5),
    select: (i = 0) => note('pluck', 5 + (+i || 0), 0, .45, .45),
    hover: (i = 0) => { const t = performance.now(); if (RM || t - hov < 45) return; hov = t; note('pluck', 5 + (i % 10), 0, .16, .4); },
    on: () => strum('pluck', [3, 5, 7], .07, .45, .7),
    off: () => strum('pluck', [7, 5, 3], .07, .35, .5),
    copy: () => { note('pluck', 7, 0, .45, .5); note('pluck', 9, .07, .45, .6); note('moment', 12, .15, .25, .8); },
    toast: () => { if (performance.now() - last > 200) note('moment', 9, 0, .22, .7); },
    empty: () => { note('pluck', 2, 0, .35, .5); note('pluck', 0, .09, .3, .6); },
    theme: (dark) => strum('moment', dark ? [4, 2, 0] : [5, 7, 9], .045, .4, 1.1),
    palOpen: () => strum('pluck', [5, 7, 9], .03, .35, .5),
    palMove: (i = 0) => { tick(8 + (i % 5), 0, .4); note('pluck', 8 + (i % 5), 0, .14, .3); },
    palPick: () => { note('moment', 5, 0, .35, .9); note('moment', 7, 0, .3, .9); note('moment', 9, 0, .25, .9); },
    palClose: () => strum('pluck', [9, 5], .04, .3, .4),
    open: () => { note('pluck', 4, 0, .4, .5); note('pluck', 7, .05, .4, .6); },
    close: () => { note('pluck', 7, 0, .35, .45); note('pluck', 4, .05, .3, .5); },
    count: () => { for (let i = 0; i < 9; i++) tick(10 + i, .81 * (1 - (1 - i / 9) ** 2), .28); note('pluck', 9, .86, .35, .8); },
    thrust: () => note('pluck', 9, 0, .18, .4),
  };
  const snd = $('#snd');
  if (snd) {
    snd.setAttribute('aria-pressed', sound.on);
    snd.addEventListener('click', () => {
      if (sound.on) { S.off(); sound.on = false; } else { sound.on = true; wake(); S.on(); }
      snd.setAttribute('aria-pressed', sound.on); save('kb-sound', sound.on ? 'on' : 'off');
    });
  }
  doc.addEventListener('click', (e) => { if (e.target.closest('.cap,.circ') && !e.target.closest('#snd,.thm,.hdr .brand,[data-copy],[data-copy-pane]')) S.tap(); });
  const ROWS = '.lst.go>a,.flinks>a,.drow,.files>a,.rh,.qa summary,.pn>a';
  doc.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const r = e.target.closest(ROWS); if (!r || r.contains(e.relatedTarget)) return;
    const box = r.matches('.rh') ? r.parentNode : r; S.hover([...box.parentNode.children].indexOf(box));
  });
  doc.addEventListener('pointerover', (e) => { const b = e.target.closest('.hdr .brand'); if (b && e.pointerType === 'mouse' && !b.contains(e.relatedTarget)) S.thrust(); });

  /* ---- theme: the header's button on phones, the footer's elsewhere, and T. Until the reader picks, follow the device. */
  function toggleTheme() {
    const theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
    root.dataset.theme = theme; S.theme(theme === 'dark');
    $$('.thm').forEach((b) => restart(b, 'go'));
    save('kb-theme', theme);
  }
  doc.addEventListener('click', (e) => { if (e.target.closest('.thm')) toggleTheme(); });
  matchMedia('(prefers-color-scheme: dark)').addEventListener('change', (e) => { if (!load('kb-theme')) root.dataset.theme = e.matches ? 'dark' : 'light'; });
  let printed = null;
  addEventListener('beforeprint', () => { printed = root.dataset.theme; root.dataset.theme = 'light'; });
  addEventListener('afterprint', () => { if (printed) root.dataset.theme = printed; printed = null; });

  /* ---- toast */
  const toast = (t) => {
    const e = $('#toast'); if (!e) return;
    e.querySelector('span').textContent = t; e.classList.add('on'); S.toast();
    clearTimeout(e._t); e._t = setTimeout(() => e.classList.remove('on'), 1600);
  };

  /* ---- the sky over Pollachi tints the hero card (first set in the head, before paint) */
  const sky = () => { const n = window.kbSky && window.kbSky(); const s = $('#skyl'); if (s && n) s.title = 'The hero takes the colour of the sky over Pollachi at this hour: ' + n; };
  sky(); setInterval(sky, 60000);

  /* ---- key figures count up the first time they show; cards below the fold rise in as they enter */
  function count(card) {
    if (RM) return;
    let ran = false;
    $$('.kf b,.stat', card).forEach((b) => {
      const m = b.textContent.match(/^([^\d]*)([\d,]*\d(?:\.\d+)?)(.*)$/s); if (!m || b._done) return; b._done = true;
      const [, pre, num, post] = m, dec = (num.split('.')[1] || '').length, sep = num.includes(','), end = parseFloat(num.replace(/,/g, ''));
      const f = (v) => pre + (sep ? v.toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }) : v.toFixed(dec)) + post;
      const t0 = performance.now(), ms = 900;
      const step = (t) => { const k = Math.min(1, (t - t0) / ms); b.textContent = f(end * (1 - (1 - k) ** 3)); if (k < 1) requestAnimationFrame(step); else b.textContent = pre + num + post; };
      requestAnimationFrame(step); ran = true;
    });
    if (ran) S.count();
  }
  const seen = new WeakSet();
  const io = new IntersectionObserver((es) => es.forEach((e) => {
    const first = !seen.has(e.target); seen.add(e.target);
    if (!e.isIntersecting) { if (first) e.target.classList.add('wait'); return; }
    e.target.classList.add('in');
    $$('.ic', e.target).forEach((i) => restart(i, 'go'));
    count(e.target);
    io.unobserve(e.target);
  }), { threshold: .12 });
  $$('.rv').forEach((el) => io.observe(el));
  // the hero row is painted at once: its figures count, its icons draw
  $$('.card.hero,.card.tall').forEach((c) => { $$('.ic', c).forEach((i) => restart(i, 'go')); count(c); });
  doc.addEventListener('pointerover', (e) => {
    const row = e.target.closest('.card:has(.ic),.drow,.pl>div'); if (!row || row.contains(e.relatedTarget)) return;
    const li = row.querySelector('.ic'); if (li && li.querySelector('[pathLength]')) restart(li, 'go');
  });

  /* ---- copy, with the drawn check */
  async function copy(t, btn, msg) {
    let ok = true;
    try { await navigator.clipboard.writeText(t); } catch (_) { ok = false; }
    if (!ok) { toast('Select the text to copy it'); return; }
    S.copy(); const g = btn.querySelector('.cp') || btn; restart(g, 'done'); setTimeout(() => g.classList.remove('done'), 1600); toast(msg);
  }
  doc.addEventListener('click', (e) => {
    const b = e.target.closest('[data-copy],[data-copy-pane]'); if (!b) return;
    const el = b.dataset.copy ? doc.getElementById(b.dataset.copy) : $$('pre', b.closest('.code')).find((p) => !p.hidden);
    if (el) copy(el.textContent, b, b.dataset.msg || 'Copied');
  });

  /* ---- segmented controls: the pill moves by CSSOM (--i); tablists switch their panels */
  const segTo = (seg, i) => { seg.style.setProperty('--i', i); seg.classList.remove('none'); };
  $$('.seg[role=tablist]').forEach((seg) => {
    const tabs = $$('[role=tab]', seg);
    const pick = (i, focus) => {
      tabs.forEach((t, k) => {
        t.setAttribute('aria-selected', k === i); t.tabIndex = k === i ? 0 : -1;
        const p = doc.getElementById(t.getAttribute('aria-controls'));
        if (p) { p.hidden = k !== i; if (k === i && !RM) p.animate([{ opacity: .3 }, { opacity: 1 }], { duration: 200, easing: 'cubic-bezier(.16,1,.3,1)' }); }
      });
      segTo(seg, i); S.select(i); if (focus) tabs[i].focus();
    };
    seg.addEventListener('click', (e) => { const t = e.target.closest('[role=tab]'); if (t) pick(+t.dataset.i); });
    seg.addEventListener('keydown', (e) => {
      const i = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true'), n = tabs.length;
      const j = { ArrowRight: (i + 1) % n, ArrowLeft: (i - 1 + n) % n, Home: 0, End: n - 1 }[e.key];
      if (j !== undefined) { e.preventDefault(); pick(j, true); }
    });
  });

  /* ---- rows that open in place (the leaderboard) */
  doc.addEventListener('click', (e) => {
    const h = e.target.closest('.rh'); if (!h) return;
    const row = h.parentElement, on = !row.classList.contains('open');
    row.classList.toggle('open', on); h.setAttribute('aria-expanded', on); on ? S.open() : S.close();
  });
  $$('details').forEach((d) => d.addEventListener('toggle', () => (d.open ? S.open() : S.close())));

  /* ---- the leaderboard: rank by the overall score or one skill; rows move to their new places (FLIP) */
  const lbd = $('#lbdata');
  if (lbd) {
    const D = JSON.parse(lbd.textContent), win = $('.lbw'), seg = $('#cat'), CATS = ['headline', 'text', 'meaning', 'metre'];
    const SOFT = getComputedStyle(root).getPropertyValue('--spring-soft').trim() || 'ease-out';
    const els = {}; $$('.row[data-id]', win).forEach((el) => { els[el.dataset.id] = el; });
    const groups = [[$('#rows'), D.m, D.top, true], [$('#refs'), D.r, D.rtop, false]];
    let cat = 0;
    const f1 = (x) => (x * 100).toFixed(1);
    const render = () => {
      const before = {};
      Object.values(els).forEach((el) => { if (!el.hidden) before[el.dataset.id] = el.getBoundingClientRect().top; });
      groups.forEach(([box, list, top, ranked]) => {
        if (!box) return;
        [...list].sort((a, b) => b.v[cat] - a.v[cat]).forEach((m, i) => {
          const el = els[m.id], t = $('.rh .trk', el), v = m.v[cat];
          el.hidden = i >= top;
          if (ranked) { el.classList.toggle('lead', i === 0); $('.rk', el).textContent = String(i + 1).padStart(2, '0'); }
          t.style.setProperty('--v', v * 100);
          $('.sc .v', el).textContent = f1(v);
          $$('.mt', el).forEach((r, k) => r.classList.toggle('on', k + 1 === cat));
          box.appendChild(el);
        });
      });
      Object.values(els).forEach((el) => {
        if (el.hidden || RM) return;
        const b = before[el.dataset.id];
        if (b === undefined) { el.animate([{ opacity: 0, transform: 'translateY(6px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.16,1,.3,1)' }); return; }
        const dy = b - el.getBoundingClientRect().top;
        if (dy) el.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 240, easing: SOFT });
      });
    };
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || +b.dataset.i === cat) return;
      cat = +b.dataset.i; segTo(seg, cat); $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', x === b));
      win.dataset.cat = CATS[cat]; S.select(cat); render();
    });
  }

  /* ---- the runs table: sort by rank, cost, tokens or time; rows move to their new places (FLIP) */
  const rtw = $('.rtw');
  if (rtw) {
    const seg = $('#rsort', rtw), body = $('tbody', rtw), KEYS = ['rank', 'cost', 'tok', 'time'];
    const SOFT = getComputedStyle(root).getPropertyValue('--spring-soft').trim() || 'ease-out';
    let k = 0;
    seg.addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b || +b.dataset.i === k) return;
      k = +b.dataset.i; segTo(seg, k); $$('button', seg).forEach((x) => x.setAttribute('aria-pressed', x === b));
      rtw.dataset.k = KEYS[k]; S.select(k);
      const rows = $$('tr', body), before = new Map(rows.map((r) => [r, r.getBoundingClientRect().top]));
      rows.sort((a, c) => (k ? c.dataset[KEYS[k]] - a.dataset[KEYS[k]] : a.dataset.rank - c.dataset.rank)).forEach((r) => body.appendChild(r));
      if (!RM) rows.forEach((r) => {
        const dy = before.get(r) - r.getBoundingClientRect().top;
        if (dy) r.animate([{ transform: 'translateY(' + dy + 'px)' }, { transform: 'none' }], { duration: 280, easing: SOFT });
      });
    });
  }

  /* ---- follow a model: hover or focus it in any chart and it lights in all of them; a tap pins it until tapped again or Escape */
  const flws = $$('.flw');
  if (flws.length) {
    let pin = null;
    const show = (m) => {
      flws.forEach((f) => f.classList.toggle('on', !!m));
      $$('.flw [data-m]').forEach((el) => el.classList.toggle('hi', el.dataset.m === m));
      $$('.flw button.fm').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.m === pin)));
    };
    flws.forEach((f) => {
      f.addEventListener('pointerover', (e) => { const b = e.target.closest('.fm'); if (b && e.pointerType === 'mouse') show(b.dataset.m); });
      f.addEventListener('pointerout', (e) => { if (e.target.closest('.fm') && e.pointerType === 'mouse') show(pin); });
      f.addEventListener('focusin', (e) => { const b = e.target.closest('.fm'); if (b) show(b.dataset.m); });
      f.addEventListener('focusout', () => show(pin));
      f.addEventListener('click', (e) => {
        const b = e.target.closest('.fm');
        if (b && !e.target.closest('a')) { pin = pin === b.dataset.m ? null : b.dataset.m; show(pin); }
      });
    });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && pin) { pin = null; show(null); } });
  }

  /* ---- the scatter's labels: each tries right, left, above and below its dot and takes the first spot that covers no dot,
     no label placed before it and the rule's note, and stays inside the plot (the right margin is room for labels) */
  $$('.xy-p').forEach((p) => {
    const place = () => {
      const W = p.clientWidth, H = p.clientHeight, R = 8, G = 8, ls = $$('.xy-l', p);
      if (!W || !ls.length || !ls[0].offsetWidth) return;
      const ds = ls.map((l) => ({ l, x: (+l.dataset.x / 100) * W, y: (+l.dataset.y / 100) * H, w: l.offsetWidth, h: l.offsetHeight }));
      const boxes = ds.map((d) => ({ x: d.x - R, y: d.y - R, w: 2 * R, h: 2 * R }));
      const rl = $('.xy-rl', p), em = rl && $('em', rl);
      if (em) boxes.push({ x: rl.offsetLeft + em.offsetLeft, y: rl.offsetTop + em.offsetTop, w: em.offsetWidth, h: em.offsetHeight });
      const hit = (a) => a.x < 0 || a.y < 0 || a.x + a.w > W + 128 || a.y + a.h > H
        || boxes.some((b) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h);
      [...ds].sort((a, b) => a.y - b.y).forEach((d) => {
        const c = [[R + G, -d.h / 2], [-R - G - d.w, -d.h / 2], [-d.w / 2, -R - 4 - d.h], [-d.w / 2, R + 4],
          [R + G, -d.h - 2], [R + G, 2], [-R - G - d.w, -d.h - 2], [-R - G - d.w, 2]];
        let spot = null;
        for (let k = 0; k < 3 && !spot; k++) for (const [dx, dy] of c) {
          const a = { x: d.x + dx, y: d.y + dy + k * (dy < 0 ? -10 : 10), w: d.w, h: d.h };
          if (!hit(a)) { spot = a; break; }
        }
        spot = spot || { x: d.x + R + G, y: d.y - d.h / 2, w: d.w, h: d.h };
        boxes.push(spot);
        d.l.style.transform = 'translate(' + spot.x + 'px,' + spot.y + 'px)';
        d.l.classList.add('set');
      });
    };
    place();
    if (document.fonts) document.fonts.ready.then(place);
    new ResizeObserver(place).observe(p);
  });

  /* ---- the rolling list: it only rolls on its own, so the page scrolls freely over it */
  const roll = $('#roll');
  if (roll && !RM) {
    const items = $$('li', roll), N = items.length, src = $('#rsrc'), OP = [1, .42, .22, .1, .04], LH = 1.16;
    let ri = 0;
    const pose = (i) => {
      let k = ((i - ri) % N + N) % N; if (k === N - 1) k = -1;
      let y, s = 1, rx = 0, o;
      if (k === -1) { y = 0; o = .16; } else { let acc = 1; for (let j = 1; j <= k; j++) acc += (1 - .12 * j) * .96; y = k === 0 ? 1 : acc; s = Math.max(.1, 1 - .12 * k); rx = Math.min(80, k * 16); o = OP[k] ?? 0; }
      return { k, transform: 'translateY(' + (y * LH).toFixed(4) + 'em) rotateX(' + rx + 'deg) scale(' + s.toFixed(2) + ')', opacity: o };
    };
    const place = () => {
      items.forEach((li, i) => {
        const p = pose(i);
        const jump = li._k === -1 && p.k === N - 2;
        if (jump) li.style.transition = 'none';
        li.style.transform = p.transform; li.style.opacity = p.opacity; li.classList.toggle('on', p.k === 0);
        if (jump) { void li.offsetWidth; li.style.transition = ''; }
        li._k = p.k;
      });
      const li = items[ri]; if (src && li) { src.href = li.dataset.href; src.querySelector('span').textContent = li.dataset.w; }
    };
    items.forEach((li, i) => { li._k = pose(i).k; });
    const t0 = performance.now();
    setInterval(() => { if (!doc.hidden && performance.now() - t0 > 3599) { ri = (ri + 1) % N; place(); } }, 1800);
  }

  /* ---- sample items: one at a time, built the way rich() in build.py builds the static ones */
  const sd = $('#samples-data');
  if (sd) {
    const data = JSON.parse(sd.textContent), items = data.items, body = $('#vbody');
    const TA = /[஀-௿](?:[஀-௿‌‍ ]*[஀-௿‌‍])?/g, TA1 = /[஀-௿]/, LATIN = /[A-Za-z]/, ROW = /^(\d+)\. (\S.*)$/;
    const el = (tag, cls, text) => { const n = doc.createElement(tag); if (cls) n.className = cls; if (text != null) n.textContent = text; return n; };
    const tamil = (node, s) => {
      let pos = 0, m; TA.lastIndex = 0;
      while ((m = TA.exec(s))) {
        if (m.index > pos) node.append(s.slice(pos, m.index));
        const sp = el('span', null, m[0]); sp.lang = 'ta'; node.append(sp); pos = m.index + m[0].length;
      }
      if (pos < s.length) node.append(s.slice(pos));
      return node;
    };
    const rich = (node, s) => {
      String(s).split('\n\n').forEach((para) => {
        const lines = para.split('\n'), rows = lines.map((l) => ROW.exec(l));
        if (lines.length > 1 && rows.every(Boolean)) {
          const ol = el('ol', 'slist');
          rows.forEach((m) => { const li = el('li'); li.append(el('span', null, m[1]), tamil(el('span'), m[2])); ol.append(li); });
          node.append(ol);
        } else if (TA1.test(para) && !LATIN.test(para)) {
          const v = el('div', 'verse'); v.lang = 'ta'; lines.forEach((l) => v.append(el('span', null, l))); node.append(v);
        } else {
          const p = el('p'); lines.forEach((l, j) => { if (j) p.append(el('br')); tamil(p, l); }); node.append(p);
        }
      });
      return node;
    };
    const block = (title, child) => { const b = el('div', 'blk'); b.append(el('span', 'bl', title), child); return b; };
    const sample = (it, i) => {
      const a = el('article', 'sample'); a.setAttribute('aria-label', 'Example question ' + (i + 1) + ' of ' + items.length);
      a.append(block('What the model is told', tamil(el('p', 'ssys'), it.system)), block('The question', rich(el('div', 'stx'), it.prompt)));
      const gold = el('div', 'gold'), lab = (t) => { const s = el('span', 'bl'); s.append(el('i'), t); return s; };
      if (it.choices) {
        const ol = el('ol', 'choices');
        it.choices.forEach((c, j) => { const li = el('li', j === it.key ? 'key' : null); li.append(el('span', 'ltr', 'ABCD'.charAt(j)), rich(el('div', 'ct2'), c)); ol.append(li); });
        a.append(block('Choices', ol)); gold.append(lab('Answer ' + it.answer + ', marked above'));
      } else {
        a.append(block('Answer format', el('p', 'ssys', data.format)));
        if (it.answer) gold.append(lab('The right answer'), rich(el('div', 'stx'), it.answer));
        else gold.append(lab('No single right answer'), el('p', null, data.open_note));
      }
      const det = el('details', 'ansd'), sum = el('summary', 'cap q sm press');
      sum.append(el('span', 'a1', 'Show answer'), el('span', 'a2', 'Hide answer'));
      det.append(sum, gold); det.addEventListener('toggle', () => (det.open ? S.open() : S.close()));
      a.append(det);
      return a;
    };
    let i = 0;
    const show = () => {
      $('#vcount').textContent = 'Question ' + (i + 1) + ' of ' + items.length;
      body.replaceChildren(sample(items[i], i));
      if (!RM) body.animate([{ opacity: 0, transform: 'translateY(4px)' }, { opacity: 1, transform: 'none' }], { duration: 240, easing: 'cubic-bezier(.16,1,.3,1)' });
    };
    const go = (d) => { i = (i + d + items.length) % items.length; S.select(i % 5); show(); };
    $('#vnav').hidden = false;
    $('#vprev').addEventListener('click', () => go(-1));
    $('#vnext').addEventListener('click', () => go(1));
    $('#viewer').addEventListener('keydown', (e) => {
      if (e.target.closest('summary')) return;
      if (e.key === 'ArrowLeft') go(-1); else if (e.key === 'ArrowRight') go(1);
    });
    show();
  }

  /* ---- command palette: Cmd K, Ctrl K or / */
  let pi = 0, pl = [];
  function pal(on) {
    let s = $('.scrim');
    if (on) {
      if (s) return; S.palOpen();
      doc.body.appendChild($('#paltpl').content.cloneNode(true)); s = $('.scrim');
      requestAnimationFrame(() => s.classList.add('on'));
      s.addEventListener('click', (e) => { if (e.target === s) { S.palClose(); pal(false); } });
      $('#pq').addEventListener('input', () => { pi = 0; prender(); });
      $('#pul').addEventListener('click', (e) => { const li = e.target.closest('li'); if (li && li.dataset.i) run(+li.dataset.i); });
      $('#pul').addEventListener('mousemove', (e) => { const li = e.target.closest('li'); if (li && li.dataset.i && +li.dataset.i !== pi) { pi = +li.dataset.i; mark(); } });
      pi = 0; prender(); $('#pq').focus();
    } else if (s) { s.classList.remove('on'); setTimeout(() => s.remove(), 120); }
  }
  function prender() {
    const q = $('#pq').value.toLowerCase().trim(); pl = [];
    $$('#pul li[data-go]').forEach((li) => {
      const hit = !q || q.split(/\s+/).every((w) => li.dataset.label.includes(w));
      li.hidden = !hit; delete li.dataset.i;
      if (hit) { li.dataset.i = pl.length; pl.push(li.dataset.go); }
    });
    const none = $('#pul .none'), was = none.hidden; none.hidden = pl.length > 0;
    if (was && !none.hidden) S.empty();
    if (!none.hidden) none.querySelector('b').textContent = 'Nothing matches “' + $('#pq').value.trim() + '”';
    mark();
  }
  function mark() {
    $$('#pul li[data-go]').forEach((li) => { const on = li.dataset.i === String(pi); li.classList.toggle('on', on); li.setAttribute('aria-selected', on); });
    const o = $('#pul li.on'); if (o) o.scrollIntoView({ block: 'nearest' });
  }
  function run(i) {
    const g = pl[i]; if (g === undefined) return; S.palPick(); pal(false);
    if (g === 'theme') toggleTheme();
    else if (g === 'sound') { const b = $('#snd'); if (b) b.click(); }
    else if (g === 'grid') { const o = $('#gridov'); o.classList.add('on'); setTimeout(() => o.classList.remove('on'), 2400); }
    else {
      const u = new URL(g, location.href), here = u.pathname === location.pathname;
      const el = here && u.hash && doc.getElementById(u.hash.slice(1));
      if (el) { el.scrollIntoView({ behavior: travel() }); history.replaceState(null, '', u.hash); } else location.href = g;
    }
  }
  [$('#openpal'), $('#mpal')].forEach((b) => b && b.addEventListener('click', () => pal(true)));
  const typing = (e) => /input|textarea|select/i.test(e.target.tagName);
  addEventListener('keydown', (e) => {
    if (((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') || (e.key === '/' && !typing(e) && !$('.scrim'))) { e.preventDefault(); pal(!$('.scrim')); return; }
    if ($('.scrim')) {
      if (e.key === 'Escape') { S.palClose(); pal(false); }
      else if (e.key === 'ArrowDown') { e.preventDefault(); pi = Math.min(pl.length - 1, pi + 1); S.palMove(pi); mark(); }
      else if (e.key === 'ArrowUp') { e.preventDefault(); pi = Math.max(0, pi - 1); S.palMove(pi); mark(); }
      else if (e.key === 'Enter') { e.preventDefault(); run(pi); }
      return;
    }
    if (typing(e) || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === '?') { e.preventDefault(); pal(true); return; }
    if (e.key.toLowerCase() === 't' && !e.repeat) { toggleTheme(); return; }
    if (e.key.toLowerCase() === 'g') $('#gridov').classList.add('on');
  });
  addEventListener('keyup', (e) => { if (e.key.toLowerCase() === 'g') $('#gridov').classList.remove('on'); });

  /* ---- the tab already open scrolls to the top instead of reloading */
  doc.addEventListener('click', (e) => {
    const a = e.target.closest('.mbar a[aria-current=page],#nav a[aria-current=page]');
    if (!a || e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault(); scrollTo({ top: 0, behavior: travel() });
  });
  doc.addEventListener('click', (e) => { const a = e.target.closest('#nav a:not([aria-current]),.mbar a:not([aria-current])'); if (a) S.tab([...a.parentNode.querySelectorAll('a')].indexOf(a)); });

  /* ---- the header steps aside while reading down and returns on scroll up; direction must hold for a distance
     (24 down, 12 up) so trackpad jitter never makes it flicker */
  {
    const h = $('.hdr');
    let ly = scrollY, anchor = scrollY, dir = 0, hold = 0, busy = false;
    doc.addEventListener('click', (e) => { if (e.target.closest('.hdr')) hold = Date.now() + 1200; });
    const step = () => {
      busy = false; const y = Math.max(0, scrollY), d = Math.sign(y - ly);
      if (d && d !== dir) { dir = d; anchor = ly; } ly = y;
      if (y <= 160 || Date.now() < hold || h.contains(doc.activeElement) || $('.scrim')) { h.classList.remove('away'); return; }
      if (dir > 0 && y - anchor > 24) h.classList.add('away'); else if (dir < 0 && anchor - y > 12) h.classList.remove('away');
    };
    if (h) addEventListener('scroll', () => { if (!busy) { busy = true; requestAnimationFrame(step); } }, { passive: true });
  }

  /* ---- a link to any section: a glyph after the section's heading, shown on pointer devices while the section is
     hovered; tapping copies the section's address */
  const LINK = '<svg class="lucide" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>';
  $$('section.card[id]').forEach((sec) => {
    const h = $('h2.two,h2.sh', sec); if (!h || h.querySelector('.hl')) return;
    const w = doc.createElement('span'); w.className = 'hl';
    w.innerHTML = '<button type="button" aria-label="Copy a link to this section">' + LINK + '</button>';
    h.append(w);
    w.firstChild.addEventListener('click', () => copy(location.origin + location.pathname + '#' + sec.id, w.firstChild, 'Link copied'));
  });
})();
