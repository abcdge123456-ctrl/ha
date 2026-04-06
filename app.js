(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);

  const bg = $('#bgCanvas'), fx = $('#fxCanvas');
  const bgc = bg.getContext('2d'), fxc = fx.getContext('2d');
  const floatLayer = $('#floatLayer'), toastLayer = $('#toastLayer');
  const pages = $('#pages'), intro = $('#intro'), countNum = $('#countNum');
  const loader = $('#loader'), ski = $('#ski');
  const musicBtn = $('#musicBtn'), musicTxt = $('#musicTxt');
  const modal = $('#modal'), modalTitle = $('#modalTitle'), modalText = $('#modalText');
  const gameField = $('#gameField'), tray = $('#tray');
  const scoreEl = $('#score'), timeEl = $('#time');
  const gameOver = $('#gameOver'), goText = $('#goText');

  const st = {
    W: 0, H: 0, DPR: 1,
    page: 0,
    p: { x: -1e9, y: -1e9, lastX: -1e9, lastY: -1e9, dx: 0, dy: 0, down: false },
    swipe: { sx: 0, sy: 0, lx: 0, ly: 0, t0: 0, ax: 0, ay: 0, path: [] },
    bgPts: [], bursts: [],
    floats: [], cleared: false,
    longT: 0, skiOn: false,
    secret: { n: 0, t: 0 },
    started: false,
    audio: { ready: false, on: true },
    game: { run: false, t0: 0, lastSpawn: 0, left: 60, score: 0, items: [], trayX: 0, drag: { on: false, dx: 0 }, mult: 1, multUntil: 0 }
  };

  const pal = {
    pink: [255, 173, 193],
    gold: [223, 195, 122],
    blue: [207, 228, 255],
    white: [255, 255, 255]
  };

  function toast(x, y, html) {
    const el = document.createElement('div');
    el.className = 'toast';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.innerHTML = html;
    toastLayer.appendChild(el);
    setTimeout(() => el.remove(), 2900);
  }

  function openModal(title, text) {
    modalTitle.textContent = title;
    modalText.textContent = text;
    modal.classList.add('show');
  }
  function closeModal() { modal.classList.remove('show'); }
  $('#modalClose').addEventListener('click', closeModal, { passive: true });
  modal.addEventListener('click', (e) => { if (e.target === modal) closeModal(); }, { passive: true });
  $('#goClose').addEventListener('click', () => gameOver.classList.remove('show'), { passive: true });
  gameOver.addEventListener('click', (e) => { if (e.target === gameOver) gameOver.classList.remove('show'); }, { passive: true });

  function resize() {
    st.DPR = Math.max(1, Math.min(2, window.devicePixelRatio || 1));
    st.W = Math.floor(innerWidth);
    st.H = Math.floor(innerHeight);
    for (const c of [bg, fx]) {
      c.width = Math.floor(st.W * st.DPR);
      c.height = Math.floor(st.H * st.DPR);
      c.style.width = st.W + 'px';
      c.style.height = st.H + 'px';
    }
    bgc.setTransform(st.DPR, 0, 0, st.DPR, 0, 0);
    fxc.setTransform(st.DPR, 0, 0, st.DPR, 0, 0);
    buildBg();
    layoutWear();
    layoutTray();
  }

  function buildBg() {
    st.bgPts.length = 0;
    const s = Math.max(26, Math.min(34, Math.round(Math.min(st.W, st.H) / 18)));
    for (let y = 0; y <= st.H + s; y += s) {
      for (let x = 0; x <= st.W + s; x += s) {
        const t = Math.random();
        const type = t > 0.76 ? 'snow' : (t > 0.56 ? 'heart' : (t > 0.36 ? 'spark' : 'dot'));
        const col = t > 0.74 ? pal.gold : (t > 0.46 ? pal.pink : (t > 0.20 ? pal.blue : pal.white));
        st.bgPts.push({ x, y, bx: x, by: y, s: 1 + Math.random() * 2.1, d: 10 + Math.random() * 24, a0: 0.10 + Math.random() * 0.44, tw: 0.6 + Math.random() * 1.6, ph: Math.random() * Math.PI * 2, type, col, a: 0 });
      }
    }
  }

  function heartPath(c, x, y, r) {
    c.beginPath();
    c.moveTo(x, y);
    c.bezierCurveTo(x - r, y - r, x - 1.55 * r, y + 0.55 * r, x, y + 1.55 * r);
    c.bezierCurveTo(x + 1.55 * r, y + 0.55 * r, x + r, y - r, x, y);
    c.closePath();
  }
  function sparkPath(c, x, y, s, rot) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.beginPath();
    c.moveTo(0, -s * 2.4);
    c.lineTo(s * 0.75, -s * 0.35);
    c.lineTo(s * 2.4, 0);
    c.lineTo(s * 0.75, s * 0.35);
    c.lineTo(0, s * 2.4);
    c.lineTo(-s * 0.75, s * 0.35);
    c.lineTo(-s * 2.4, 0);
    c.lineTo(-s * 0.75, -s * 0.35);
    c.closePath();
    c.restore();
  }
  function snowPath(c, x, y, s, rot, rgba) {
    c.save();
    c.translate(x, y);
    c.rotate(rot);
    c.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = (Math.PI * 2 * i) / 6;
      c.moveTo(0, 0);
      c.lineTo(Math.cos(a) * s * 2.0, Math.sin(a) * s * 2.0);
    }
    c.strokeStyle = `rgba(${rgba[0]},${rgba[1]},${rgba[2]},${rgba[3]})`;
    c.lineWidth = 1.2;
    c.stroke();
    c.restore();
  }

  function firework(x, y, pow = 1, heart = false) {
    const hue = 330 + Math.random() * 30;
    const n = Math.floor(52 * pow + Math.random() * 22);
    const parts = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = (2.4 + Math.random() * 6.2) * pow;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, g: 0.10 + Math.random() * 0.06, a: 1, r: 1 + Math.random() * 2.2, h: hue + Math.random() * 30, heart });
    }
    st.bursts.push(parts);
    sFire();
  }
  function sparkle(x, y, n = 18, hue0 = 16) {
    const parts = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 1.4 + Math.random() * 5.0;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 0.8, g: 0.10 + Math.random() * 0.06, a: 1, r: 1 + Math.random() * 2.0, h: hue0 + Math.random() * 40 });
    }
    st.bursts.push(parts);
  }
  function hearts(x, y, n = 14) {
    const parts = [];
    for (let i = 0; i < n; i++) {
      const a = Math.random() * Math.PI * 2;
      const sp = 0.8 + Math.random() * 2.8;
      parts.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - 1.4, g: 0.05 + Math.random() * 0.03, a: 1, r: 1 + Math.random() * 1.4, h: 338 + Math.random() * 24, heart: true });
    }
    st.bursts.push(parts);
  }
  function sprinkle(x, y, n = 22) { sparkle(x, y, n, 22); sSpr(); }

  function setPage(i) {
    st.page = clamp(i, 0, 2);
    pages.style.transform = `translate3d(0, ${-st.page * 100}vh, 0)`;
    pages.style.filter = st.page === 1 ? 'saturate(1.02)' : 'saturate(1)';
    const panels = $$('.panel', pages);
    panels.forEach(p => p.classList.remove('pageEnter'));
    const activePanel = $(`section[data-page="${st.page}"] .panel`, pages);
    if (activePanel) {
      activePanel.classList.remove('pageEnter');
      void activePanel.offsetHeight;
      activePanel.classList.add('pageEnter');
    }
    if (st.page === 2) revealBless();
    tuneFloats();
  }
  function revealBless() {
    const segs = $$('.seg', $('#blessText'));
    segs.forEach(s => s.classList.remove('show'));
    segs.forEach((s, i) => setTimeout(() => s.classList.add('show'), 220 + i * 520));
  }
  function tuneFloats() {
    for (const f of st.floats) {
      const o = st.page === 1 ? (f.kind === 'balloon' ? 0.42 : (f.kind === 'cake' ? 0.55 : 0.62)) : 1;
      f.el.style.opacity = String(o);
    }
  }

  function wearSpot(k) {
    const pad = 18, top = 62;
    if (k === 'necklace') return { x: st.W * 0.5, y: top };
    if (k === 'earring') return { x: pad + 44, y: st.H * 0.5 };
    if (k === 'bracelet') return { x: st.W - (pad + 44), y: st.H * 0.5 };
    if (k === 'hair') return { x: st.W * 0.5, y: pad + 52 };
    if (k === 'ring') return { x: pad + 56, y: top + 40 };
    if (k === 'bangle') return { x: st.W - (pad + 56), y: top + 40 };
    return { x: st.W * 0.5, y: top + 54 };
  }
  function layoutWear() {
    for (const f of st.floats) {
      if (f.kind === 'jewel' && f.worn) {
        const pos = wearSpot(f.jkind);
        f.anchor = pos;
        f.x = pos.x; f.y = pos.y;
        f.el.style.left = f.x + 'px';
        f.el.style.top = f.y + 'px';
      }
    }
  }

  function jewelSvg(k) {
    const map = {
      necklace: `<svg viewBox="0 0 72 72" fill="none"><path d="M16 20c6 10 12 16 20 16s14-6 20-16" stroke="rgba(255,255,255,.92)" stroke-width="2.4" stroke-linecap="round"/><path d="M18 22c5 8 10 13 18 13s13-5 18-13" stroke="rgba(223,195,122,.82)" stroke-width="2.4" stroke-linecap="round"/><path d="M36 36l6 6-6 8-6-8 6-6Z" fill="rgba(255,255,255,.92)"/><path d="M36 38l3 3-3 4-3-4 3-3Z" fill="rgba(207,228,255,.82)"/><circle cx="22" cy="20" r="2.6" fill="rgba(255,255,255,.86)"/><circle cx="50" cy="20" r="2.6" fill="rgba(255,255,255,.86)"/></svg>`,
      earring: `<svg viewBox="0 0 72 72" fill="none"><path d="M24 18c0 6 4 10 10 10" stroke="rgba(255,255,255,.90)" stroke-width="2.6" stroke-linecap="round"/><path d="M48 18c0 6-4 10-10 10" stroke="rgba(255,255,255,.90)" stroke-width="2.6" stroke-linecap="round"/><path d="M20 30c0 10 8 18 16 18s16-8 16-18" stroke="rgba(223,195,122,.84)" stroke-width="2.4" stroke-linecap="round"/><path d="M26 34c0 7 5 12 10 12s10-5 10-12" stroke="rgba(207,228,255,.72)" stroke-width="2.2" stroke-linecap="round"/><path d="M36 46l6 6-6 8-6-8 6-6Z" fill="rgba(255,255,255,.92)"/></svg>`,
      bracelet: `<svg viewBox="0 0 72 72" fill="none"><circle cx="36" cy="38" r="16" stroke="rgba(255,255,255,.92)" stroke-width="2.6"/><circle cx="36" cy="38" r="12" stroke="rgba(223,195,122,.78)" stroke-width="2.2"/><circle cx="26" cy="28" r="3" fill="rgba(255,255,255,.90)"/><circle cx="46" cy="28" r="3" fill="rgba(255,255,255,.90)"/><circle cx="36" cy="22" r="2.6" fill="rgba(207,228,255,.82)"/><circle cx="24" cy="40" r="2.2" fill="rgba(255,173,193,.86)"/><circle cx="48" cy="40" r="2.2" fill="rgba(255,173,193,.86)"/></svg>`,
      hair: `<svg viewBox="0 0 72 72" fill="none"><path d="M18 38c8-10 28-10 36 0" stroke="rgba(255,255,255,.92)" stroke-width="2.6" stroke-linecap="round"/><path d="M22 38c6-7 22-7 28 0" stroke="rgba(223,195,122,.82)" stroke-width="2.4" stroke-linecap="round"/><path d="M30 44l6-6 6 6-6 10-6-10Z" fill="rgba(255,255,255,.92)"/><path d="M22 30l4 2-2 4-4-2 2-4Z" fill="rgba(255,255,255,.86)"/><path d="M50 30l4 2-2 4-4-2 2-4Z" fill="rgba(255,255,255,.86)"/></svg>`,
      ring: `<svg viewBox="0 0 72 72" fill="none"><path d="M26 40c3 10 7 16 10 16s7-6 10-16" stroke="rgba(255,255,255,.92)" stroke-width="2.6" stroke-linecap="round"/><path d="M26 40c3-6 7-10 10-10s7 4 10 10" stroke="rgba(223,195,122,.82)" stroke-width="2.4" stroke-linecap="round"/><path d="M36 20l7 7-7 7-7-7 7-7Z" fill="rgba(255,255,255,.92)"/><path d="M36 23l4 4-4 4-4-4 4-4Z" fill="rgba(207,228,255,.82)"/></svg>`,
      bangle: `<svg viewBox="0 0 72 72" fill="none"><circle cx="36" cy="36" r="18" stroke="rgba(255,255,255,.92)" stroke-width="2.6"/><path d="M18 36c8-6 28-6 36 0" stroke="rgba(207,228,255,.76)" stroke-width="2.2" stroke-linecap="round"/><path d="M22 42c8 6 20 6 28 0" stroke="rgba(223,195,122,.78)" stroke-width="2.2" stroke-linecap="round"/></svg>`
    };
    return map[k] || '';
  }

  function createJewel({ kind, label, x, y, g1, g2, g3, engrave }) {
    const el = document.createElement('div');
    el.className = 'jewel interactive';
    el.dataset.kind = kind;
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.setProperty('--g1', g1);
    el.style.setProperty('--g2', g2);
    el.style.setProperty('--g3', g3);
    el.innerHTML = `<div class="shell"></div><div class="icon">${jewelSvg(kind)}</div>${engrave ? `<div class="engrave">${engrave}</div>` : ``}`;
    floatLayer.appendChild(el);
    const f = { kind: 'jewel', jkind: kind, label, el, x, y, bx: x, by: y, vx: 0, vy: 0, ph: Math.random() * 10, worn: false, anchor: null, r: 42, s: 1 };
    st.floats.push(f);

    el.addEventListener('pointerenter', () => el.classList.add('active'));
    el.addEventListener('pointerleave', () => el.classList.remove('active'));
    el.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      const mx = clamp(((e.clientX - r.left) / r.width) * 100, 0, 100);
      const my = clamp(((e.clientY - r.top) / r.height) * 100, 0, 100);
      el.style.setProperty('--mx', mx.toFixed(2) + '%');
      el.style.setProperty('--my', my.toFixed(2) + '%');
    }, { passive: true });

    let last = 0;
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      st.p.down = true;
      ensureAudio();
      const t = performance.now();
      if (t - last < 320) {
        last = 0;
        toggleWear(f);
        sSpark();
        hearts(f.x, f.y, 10);
        return;
      }
      last = t;
    });
    el.addEventListener('pointerup', (e) => { e.stopPropagation(); st.p.down = false; }, { passive: true });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      sSpark();
      if (kind === 'necklace') {
        sparkle(f.x, f.y, 26, 22);
        hearts(f.x, f.y, 10);
        const texts = ['愿姐姐被温柔与光芒环绕', '姐姐专属闪耀', '愿你忙碌有度，辛苦有回甘'];
        toast(f.x, f.y - 46, `<b>姐姐</b> · ${texts[Math.floor(Math.random() * texts.length)]}`);
      } else if (kind === 'earring') {
        sparkle(f.x, f.y, 18, 210);
        firework(f.x, f.y, 0.65);
        const texts = ['愿你眼里有光，心中有爱', '愿姐姐喜乐常伴', '愿你温柔坚定，向阳生长'];
        toast(f.x, f.y - 46, `<b>姐姐</b> · ${texts[Math.floor(Math.random() * texts.length)]}`);
      } else if (kind === 'bracelet') {
        sprinkle(f.x, f.y, 28);
        const texts = ['愿你被偏爱，也被理解', '愿姐姐平安喜乐', '愿你不慌不忙，收获满满'];
        toast(f.x, f.y - 46, `<b>姐姐</b> · ${texts[Math.floor(Math.random() * texts.length)]}`);
      } else if (kind === 'hair') {
        sparkle(f.x, f.y, 30, 36);
        hearts(f.x, f.y, 16);
        const texts = ['愿姐姐每天都闪闪发光', '愿你滑雪尽兴自在', '愿你温柔明亮'];
        toast(f.x, f.y - 46, `<b>姐姐</b> · ${texts[Math.floor(Math.random() * texts.length)]}`);
      } else if (kind === 'ring') {
        sparkle(f.x, f.y, 18, 22);
        hearts(f.x, f.y, 12);
        const texts = ['小小刻印：4+1=5', '愿姐姐岁岁皆圆满', '愿你每一步都被好运眷顾'];
        toast(f.x, f.y - 46, `<b>姐姐</b> · ${texts[Math.floor(Math.random() * texts.length)]}`);
      } else if (kind === 'bangle') {
        sparkle(f.x, f.y, 16, 190);
        firework(f.x, f.y, 0.55, true);
        const texts = ['愿你被温柔以待', '愿你心有光，事皆顺', '愿姐姐自在明亮'];
        toast(f.x, f.y - 46, `<b>姐姐</b> · ${texts[Math.floor(Math.random() * texts.length)]}`);
      } else {
        sparkle(f.x, f.y, 22);
        const texts = ['愿你被温柔与光芒环绕', '姐姐专属闪耀', '愿姐姐喜乐常伴'];
        toast(f.x, f.y - 46, `<b>姐姐</b> · ${texts[Math.floor(Math.random() * texts.length)]}`);
      }
      if (kind === 'ring') ringSecret();
    }, { passive: true });
    return f;
  }

  function ringSecret() {
    const t = performance.now();
    if (t - st.secret.t > 1200) st.secret.n = 0;
    st.secret.t = t;
    st.secret.n += 1;
    if (st.secret.n >= 3) {
      st.secret.n = 0;
      openModal('隐藏祝福', '愿姐姐职场顺意，工作不慌不忙，收获满满。');
      firework(st.W * 0.5, st.H * 0.32, 1.2);
      firework(st.W * 0.32, st.H * 0.42, 0.9);
      firework(st.W * 0.68, st.H * 0.42, 0.9);
    }
  }

  function toggleWear(f) {
    f.worn = !f.worn;
    if (!f.worn) {
      f.el.classList.remove('worn');
      f.el.style.left = f.x + 'px';
      f.el.style.top = f.y + 'px';
      return;
    }
    f.el.classList.add('worn');
    const pos = wearSpot(f.jkind);
    f.anchor = pos;
    f.el.style.left = pos.x + 'px';
    f.el.style.top = pos.y + 'px';
    toast(pos.x, pos.y + 52, `<b>姐姐</b> · 已佩戴：${f.label}`);
  }

  function createCake({ x, y, variant }) {
    const el = document.createElement('div');
    el.className = 'cakeFloat interactive';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    const fruits = variant === 0 ? `<i class="p"></i><i></i><i></i>` : (variant === 1 ? `<i></i><i class="p"></i><i></i>` : `<i></i><i></i><i class="p"></i>`);
    el.innerHTML = `<div class="cakeBody"></div><div class="cream"></div><div class="fruit">${fruits}</div><div class="candles"><div class="cndl"><div class="flame"></div></div><div class="cndl"><div class="flame"></div></div><div class="cndl"><div class="flame"></div></div></div>`;
    floatLayer.appendChild(el);
    const f = { kind: 'cake', el, x, y, bx: x, by: y, vx: 0, vy: 0, ph: Math.random() * 10, r: 58, lit: false, cd: 0, s: 1 };
    st.floats.push(f);
    el.addEventListener('pointerenter', () => el.classList.add('active'));
    el.addEventListener('pointerleave', () => el.classList.remove('active'));

    let last = 0, pressT = 0, holdTimer = 0;
    el.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      ensureAudio();
      st.p.down = true;
      pressT = performance.now();
      const t = pressT;
      if (t - last < 320) {
        last = 0;
        toggleCandles(f, !f.lit);
        sCandle();
        return;
      }
      last = t;
      clearTimeout(holdTimer);
      holdTimer = setTimeout(() => {
        if (!st.p.down) return;
        if (f.cd > 0) return;
        f.cd = 0.6;
        cakeCountdown(f);
      }, 900);
    });
    el.addEventListener('pointerup', (e) => {
      e.stopPropagation();
      st.p.down = false;
      clearTimeout(holdTimer);
    }, { passive: true });
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (performance.now() - pressT > 900) return;
      if (f.cd > 0) return;
      f.cd = 0.6;
      cakeCountdown(f);
    }, { passive: true });

    $$('.cndl', el).forEach(c => {
      c.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        c.classList.toggle('lit');
        f.lit = $$('.cndl', el).some(v => v.classList.contains('lit'));
        if (!f.lit) sprinkle(f.x, f.y - 8, 18);
        sCandle();
      });
      c.addEventListener('click', (e) => {
        e.stopPropagation();
        if (c.classList.contains('lit')) {
          c.classList.remove('lit');
          f.lit = $$('.cndl', el).some(v => v.classList.contains('lit'));
          sprinkle(f.x, f.y - 8, 22);
        } else {
          c.classList.add('lit');
          f.lit = true;
        }
        sCandle();
      }, { passive: true });
    });
    return f;
  }

  function toggleCandles(f, on) {
    $$('.cndl', f.el).forEach(c => c.classList.toggle('lit', on));
    f.lit = on;
    if (!on) sprinkle(f.x, f.y - 8, 18);
  }

  function smallCountdown(x, y) {
    return new Promise(res => {
      const seq = [3, 2, 1];
      let i = 0;
      const tick = () => {
        if (i >= seq.length) return res();
        toast(x, y, `<b>${seq[i]}</b>`);
        sTick();
        if (seq[i] === 3) hearts(x, y + 14, 8);
        if (seq[i] === 2) sparkle(x, y + 18, 10);
        if (seq[i] === 1) sprinkle(x, y + 16, 18);
        i += 1;
        setTimeout(tick, 520);
      };
      tick();
    });
  }

  async function cakeCountdown(f) {
    toast(f.x, f.y - 58, `<b>姐姐</b> · 蜡烛倒计时开始`);
    await smallCountdown(f.x, f.y - 66);
    toggleCandles(f, true);
    hearts(st.W * 0.5, st.H * 0.5, 18);
    sparkle(f.x, f.y, 18);
    sHappy(3.8);
    firework(st.W * 0.5, st.H * 0.34, 1.1, true);
    firework(st.W * 0.34, st.H * 0.42, 0.9);
    firework(st.W * 0.66, st.H * 0.42, 0.9);
  }

  function createBalloon({ x, y, c1, c2, c3, skiIcon }) {
    const el = document.createElement('div');
    el.className = 'balloon interactive';
    el.style.left = x + 'px';
    el.style.top = y + 'px';
    el.style.setProperty('--c1', c1);
    el.style.setProperty('--c2', c2);
    el.style.setProperty('--c3', c3);
    el.innerHTML = `${skiIcon ? `<div class="skiIcon"><svg viewBox="0 0 24 24" fill="none"><path d="M8 5l4 4 4-4" stroke="rgba(207,228,255,.92)" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/><path d="M12 9c-2 2-3 4-3 6 0 3 2 4 3 4s3-1 3-4c0-2-1-4-3-6Z" fill="rgba(255,255,255,.78)"/><path d="M5 20c5 2 9 2 14 0" stroke="rgba(223,195,122,.86)" stroke-width="1.8" stroke-linecap="round"/></svg></div>` : ``}<div class="ribbon"></div>`;
    floatLayer.appendChild(el);
    const f = { kind: 'balloon', el, x, y, bx: x, by: y, vx: (Math.random() - 0.5) * 0.2, vy: -0.22 - Math.random() * 0.35, ph: Math.random() * 10, r: 48, popped: false, s: 1 };
    st.floats.push(f);
    el.addEventListener('pointerenter', () => el.classList.add('active'));
    el.addEventListener('pointerleave', () => el.classList.remove('active'));
    el.addEventListener('click', (e) => {
      e.stopPropagation();
      if (f.popped) return;
      f.popped = true;
      el.style.opacity = '0';
      el.style.transform = 'translate3d(-50%,-50%,0) scale(.72)';
      sparkle(f.x, f.y, 18);
      hearts(f.x, f.y, 16);
      sPop();
      const msg = ['祝姐姐生日快乐', '平安喜乐', '愿姐姐万事顺意', '愿姐姐喜乐常伴'][Math.floor(Math.random() * 4)];
      toast(f.x, f.y - 54, `<b>姐姐</b> · ${msg}`);
      setTimeout(() => {
        el.remove();
        st.floats = st.floats.filter(v => v !== f);
        if (!st.cleared) spawnBalloon();
      }, 520);
    }, { passive: true });
    return f;
  }

  function spawnBalloon(force = false) {
    if (!force && st.page === 1 && Math.random() < 0.45) return;
    const cols = [
      ['rgba(255,173,193,.92)', 'rgba(255,255,255,.18)', 'rgba(223,195,122,.52)'],
      ['rgba(255,255,255,.22)', 'rgba(223,195,122,.64)', 'rgba(255,173,193,.44)'],
      ['rgba(223,195,122,.58)', 'rgba(255,173,193,.44)', 'rgba(255,255,255,.16)'],
      ['rgba(207,228,255,.74)', 'rgba(255,255,255,.18)', 'rgba(223,195,122,.46)']
    ];
    const c = cols[Math.floor(Math.random() * cols.length)];
    createBalloon({
      x: clamp(Math.random() * st.W, 36, st.W - 36),
      y: st.H + 80 + Math.random() * 160,
      c1: c[0], c2: c[1], c3: c[2],
      skiIcon: Math.random() < 0.22
    });
  }

  function seed() {
    for (let i = 0; i < 6; i++) spawnBalloon(true);
    const cx = st.W * 0.5, cy = st.H * 0.52;
    createJewel({ kind: 'necklace', label: '细闪项链', x: cx - 120, y: cy - 40, g1: 'rgba(223,195,122,.58)', g2: 'rgba(255,173,193,.52)', g3: 'rgba(207,228,255,.28)', engrave: '4+1=5' });
    createJewel({ kind: 'earring', label: '水晶耳环', x: cx + 130, y: cy - 90, g1: 'rgba(207,228,255,.44)', g2: 'rgba(255,173,193,.44)', g3: 'rgba(223,195,122,.30)', engrave: '' });
    createJewel({ kind: 'bracelet', label: '珍珠手链', x: cx + 110, y: cy + 60, g1: 'rgba(223,195,122,.46)', g2: 'rgba(255,255,255,.22)', g3: 'rgba(255,173,193,.34)', engrave: '' });
    createJewel({ kind: 'hair', label: '碎钻发饰', x: cx - 140, y: cy + 90, g1: 'rgba(255,173,193,.46)', g2: 'rgba(223,195,122,.44)', g3: 'rgba(207,228,255,.24)', engrave: '' });
    createJewel({ kind: 'ring', label: '碎钻戒指', x: clamp(cx + (Math.random() - 0.5) * 260, 70, st.W - 70), y: clamp(cy + (Math.random() - 0.5) * 260, 90, st.H - 90), g1: 'rgba(223,195,122,.50)', g2: 'rgba(255,173,193,.46)', g3: 'rgba(207,228,255,.22)', engrave: '4+1=5' });
    createJewel({ kind: 'bangle', label: '银质手镯', x: clamp(cx + (Math.random() - 0.5) * 260, 70, st.W - 70), y: clamp(cy + (Math.random() - 0.5) * 260, 90, st.H - 90), g1: 'rgba(207,228,255,.40)', g2: 'rgba(255,255,255,.18)', g3: 'rgba(223,195,122,.20)', engrave: '' });
    createCake({ x: cx - 140, y: cy + 10, variant: 0 });
    createCake({ x: cx + 150, y: cy + 20, variant: 1 });
    createCake({ x: cx - 40, y: cy - 120, variant: 2 });
    createCake({ x: cx + 40, y: cy + 140, variant: 0 });
    tuneFloats();
  }

  function clearOrRegen() {
    if (!st.cleared) {
      st.cleared = true;
      st.floats.forEach(f => f.el.remove());
      st.floats.length = 0;
      toast(st.W * 0.5, st.H * 0.18, `<b>姐姐</b> · 已清除漂浮元素`);
      return;
    }
    st.cleared = false;
    seed();
    toast(st.W * 0.5, st.H * 0.18, `<b>姐姐</b> · 漂浮元素已重新生成`);
  }

  function tickFloat(t) {
    const sw = st.swipe;
    sw.ax *= 0.92;
    sw.ay *= 0.92;
    const p = st.p;
    for (const f of st.floats) {
      if (f.kind === 'cake' && f.cd > 0) f.cd = Math.max(0, f.cd - 0.016);
      if (f.kind === 'jewel' && f.worn && f.anchor) {
        f.x = f.anchor.x; f.y = f.anchor.y;
        f.el.style.left = f.x + 'px';
        f.el.style.top = f.y + 'px';
        f.el.style.setProperty('--s', (f.s || 1).toFixed(3));
        continue;
      }
      const wob = Math.sin(t * 0.8 + f.ph) * 0.18 + Math.sin(t * 0.34 + f.ph * 2.2) * 0.12;
      const wob2 = Math.cos(t * 0.74 + f.ph) * 0.16;
      f.vx += sw.ax * 0.03 + p.dx * 0.004 + wob * 0.02;
      f.vy += sw.ay * 0.03 + p.dy * 0.004 + wob2 * 0.02;
      f.vx *= f.kind === 'balloon' ? 0.98 : 0.94;
      f.vy *= f.kind === 'balloon' ? 0.98 : 0.94;
      if (f.kind === 'balloon') {
        f.y += f.vy * 7.2;
        f.x += (f.vx + wob * 0.12) * 6.4;
        if (f.y < -120) {
          f.y = st.H + 120;
          f.x = clamp(f.x + (Math.random() - 0.5) * 120, 30, st.W - 30);
        }
      } else {
        f.x += f.vx * 8.2 + wob * 1.2;
        f.y += f.vy * 8.2 + wob2 * 1.2;
        f.x += (f.bx - f.x) * 0.006;
        f.y += (f.by - f.y) * 0.006;
      }
      f.x = clamp(f.x, 26, st.W - 26);
      f.y = clamp(f.y, 70, st.H - 40);
      f.el.style.left = f.x + 'px';
      f.el.style.top = f.y + 'px';
      f.el.style.setProperty('--s', (f.s || 1).toFixed(3));
    }

    for (const a of st.floats) {
      if (a.kind !== 'jewel' || a.worn) continue;
      for (const b of st.floats) {
        if (b === a) continue;
        if (b.kind !== 'cake' && b.kind !== 'balloon') continue;
        if (b.kind === 'balloon' && b.popped) continue;
        if (dist(a.x, a.y, b.x, b.y) < a.r + b.r - 10) {
          firework((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, 0.7);
          a.vx += (Math.random() - 0.5) * 0.8;
          a.vy += (Math.random() - 0.5) * 0.8;
          b.vx += (Math.random() - 0.5) * 0.6;
          b.vy += (Math.random() - 0.5) * 0.6;
        }
      }
    }
  }

  function draw() {
    const t = performance.now() * 0.001;
    bgc.clearRect(0, 0, st.W, st.H);
    fxc.clearRect(0, 0, st.W, st.H);
    const p = st.p;
    const fade = st.page === 1 ? 0.72 : 1;
    for (const pt of st.bgPts) {
      const dx = p.x - pt.x, dy = p.y - pt.y;
      const d = Math.hypot(dx, dy);
      const max = p.down ? 210 : 160;
      if (d < max) {
        const f = (max - d) / max;
        const nx = dx / (d || 1);
        const ny = dy / (d || 1);
        const k = p.down ? 0.95 : 0.32;
        pt.x += nx * f * pt.d * k;
        pt.y += ny * f * pt.d * k;
      } else {
        pt.x += (pt.bx - pt.x) * 0.08;
        pt.y += (pt.by - pt.y) * 0.08;
      }
      const tw = 0.56 + 0.44 * Math.sin(t * pt.tw + pt.ph);
      pt.a = pt.a0 * tw * fade;
      bgc.globalAlpha = pt.a;
      bgc.fillStyle = `rgba(${pt.col[0]},${pt.col[1]},${pt.col[2]},${pt.a})`;
      if (pt.type === 'heart') { heartPath(bgc, pt.x, pt.y, pt.s); bgc.fill(); }
      else if (pt.type === 'spark') { sparkPath(bgc, pt.x, pt.y, pt.s, pt.ph + t * 0.5); bgc.fill(); }
      else if (pt.type === 'snow') { snowPath(bgc, pt.x, pt.y, pt.s, pt.ph + t * 0.2, [pt.col[0], pt.col[1], pt.col[2], pt.a * 0.92]); }
      else { bgc.beginPath(); bgc.arc(pt.x, pt.y, pt.s, 0, Math.PI * 2); bgc.fill(); }
    }
    for (let i = st.bursts.length - 1; i >= 0; i--) {
      const parts = st.bursts[i];
      for (let j = parts.length - 1; j >= 0; j--) {
        const q = parts[j];
        q.x += q.vx; q.y += q.vy; q.vy += q.g; q.a -= 0.015;
        if (q.a <= 0) { parts.splice(j, 1); continue; }
        fxc.globalAlpha = Math.max(0, q.a);
        fxc.fillStyle = `hsla(${q.h}, 70%, 78%, ${q.a})`;
        fxc.shadowBlur = 16;
        fxc.shadowColor = `hsla(${q.h}, 70%, 78%, 1)`;
        if (q.heart) { heartPath(fxc, q.x, q.y, q.r * 1.6); fxc.fill(); }
        else { fxc.beginPath(); fxc.arc(q.x, q.y, q.r, 0, Math.PI * 2); fxc.fill(); }
        fxc.shadowBlur = 0;
      }
      if (parts.length === 0) st.bursts.splice(i, 1);
    }
    tickFloat(t);
    gameTick();
    requestAnimationFrame(draw);
  }

  function backgroundClick(x, y) { firework(x, y, 0.75); hearts(x, y, 12); }

  function sweep(path) {
    if (path.length < 8) return;
    const a = path[0], b = path[path.length - 1];
    const v = dist(a.x, a.y, b.x, b.y) / Math.max(1, (b.t - a.t));
    if (v < 0.65) return;
    const step = Math.max(3, Math.floor(path.length / 6));
    for (let i = 0; i < path.length; i += step) firework(path[i].x, path[i].y, 0.55);
  }

  function setPointer(x, y) {
    st.p.dx = x - st.p.lastX;
    st.p.dy = y - st.p.lastY;
    st.p.lastX = x;
    st.p.lastY = y;
    st.p.x = x;
    st.p.y = y;
  }

  function toggleSki() {
    st.skiOn = !st.skiOn;
    ski.classList.toggle('show', st.skiOn);
    toast(st.W * 0.5, st.H * 0.18, `<b>姐姐</b> · ${st.skiOn ? '滑雪小人登场' : '滑雪小人暂退'}`);
    if (st.skiOn) for (let i = 0; i < 3; i++) firework(st.W * (0.25 + Math.random() * 0.5), st.H * (0.28 + Math.random() * 0.4), 0.7);
  }

  function introCountdown() {
    return new Promise(res => {
      intro.classList.add('show');
      const seq = [3, 2, 1];
      let i = 0;
      const step = () => {
        if (i >= seq.length) { intro.classList.remove('show'); return res(); }
        countNum.textContent = String(seq[i]);
        countNum.style.animation = 'none';
        void countNum.offsetHeight;
        countNum.style.animation = '';
        if (seq[i] === 3) for (let k = 0; k < 6; k++) spawnBalloon(true);
        if (seq[i] === 2) sparkle(st.W * 0.5, st.H * 0.5, 28);
        if (seq[i] === 1) {
          firework(st.W * 0.5, st.H * 0.42, 1.05, true);
          toast(st.W * 0.5, st.H * 0.5, `<b>蒋婷婷</b> · 生日快乐`);
          toast(st.W * 0.5, st.H * 0.56, `<b>4+1=5</b> · 岁岁皆圆满`);
        }
        i += 1;
        setTimeout(step, 860);
      };
      step();
    });
  }

  function pageInitOnce() {
    if (st.started) return;
    st.started = true;
    if (!st.cleared && st.floats.length === 0) seed();
    loader.classList.add('hide');
    introCountdown().then(() => {
      toast(st.W * 0.5, 68, `<b>姐姐</b> · 轻触首饰/蛋糕/气球试试`);
    });
  }

  function initGestures() {
    window.addEventListener('pointerdown', (e) => {
      ensureAudio();
      pageInitOnce();
      st.p.down = true;
      setPointer(e.clientX, e.clientY);
      st.swipe.sx = st.swipe.lx = e.clientX;
      st.swipe.sy = st.swipe.ly = e.clientY;
      st.swipe.t0 = performance.now();
      st.swipe.path = [{ x: e.clientX, y: e.clientY, t: performance.now() }];
      clearTimeout(st.longT);
      st.longT = setTimeout(toggleSki, 3000);
    }, { passive: true });

    window.addEventListener('pointermove', (e) => {
      setPointer(e.clientX, e.clientY);
      if (!st.p.down) return;
      const dx = e.clientX - st.swipe.lx;
      const dy = e.clientY - st.swipe.ly;
      st.swipe.lx = e.clientX;
      st.swipe.ly = e.clientY;
      st.swipe.ax += dx * 0.02;
      st.swipe.ay += dy * 0.02;
      st.swipe.path.push({ x: e.clientX, y: e.clientY, t: performance.now() });
      if (st.swipe.path.length > 26) st.swipe.path.shift();
      if (Math.hypot(e.clientX - st.swipe.sx, e.clientY - st.swipe.sy) > 14) clearTimeout(st.longT);
    }, { passive: true });

    window.addEventListener('pointerup', (e) => {
      st.p.down = false;
      clearTimeout(st.longT);
      const dx = e.clientX - st.swipe.sx, dy = e.clientY - st.swipe.sy;
      const ax = Math.abs(dx), ay = Math.abs(dy);
      const moved = Math.hypot(dx, dy);
      const speed = moved / Math.max(1, performance.now() - st.swipe.t0);
      if (moved > 40 && speed > 0.35) sweep(st.swipe.path);
      if (ay > 56 && ay > ax * 1.2) setPage(st.page + (dy < 0 ? 1 : -1));
    }, { passive: true });

    window.addEventListener('click', (e) => {
      if (e.target.closest('.interactive')) return;
      ensureAudio();
      pageInitOnce();
      backgroundClick(e.clientX, e.clientY);
    }, { passive: true });

    window.addEventListener('dblclick', (e) => {
      if (e.target.closest('.interactive')) return;
      clearOrRegen();
    }, { passive: true });

    window.addEventListener('touchmove', (e) => {
      if (e.touches && e.touches.length === 2) {
        const a = e.touches[0], b = e.touches[1];
        const cx = (a.clientX + b.clientX) * 0.5, cy = (a.clientY + b.clientY) * 0.5;
        const target = pickTarget(cx, cy);
        if (target) {
          const d = dist(a.clientX, a.clientY, b.clientX, b.clientY);
          target._d0 = target._d0 || d;
          const s = clamp((d / target._d0) * (target.s || 1), 0.86, 1.28);
          target.s = s;
        }
      } else {
        st.floats.forEach(f => { if (f._d0) f._d0 = 0; });
      }
    }, { passive: true });
  }

  function pickTarget(x, y) {
    let best = null, bd = Infinity;
    for (const f of st.floats) {
      if ((f.kind !== 'jewel' && f.kind !== 'cake') || (f.kind === 'jewel' && f.worn)) continue;
      const d = dist(x, y, f.x, f.y);
      if (d < f.r + 30 && d < bd) { bd = d; best = f; }
    }
    return best;
  }

  function clearOrRegen() {
    if (!st.cleared) {
      st.cleared = true;
      st.floats.forEach(f => f.el.remove());
      st.floats.length = 0;
      toast(st.W * 0.5, st.H * 0.18, `<b>姐姐</b> · 已清除漂浮元素`);
      return;
    }
    st.cleared = false;
    seed();
    toast(st.W * 0.5, st.H * 0.18, `<b>姐姐</b> · 漂浮元素已重新生成`);
  }

  function hookUI() {
    $('#goGame').addEventListener('click', () => setPage(1), { passive: true });
    $('#goBless').addEventListener('click', () => setPage(2), { passive: true });
    $('#backHome1').addEventListener('click', () => setPage(0), { passive: true });
    $('#toBless1').addEventListener('click', () => setPage(2), { passive: true });
    $('#backHome2').addEventListener('click', () => setPage(0), { passive: true });
    $('#reBrowse').addEventListener('click', () => { setPage(0); toast(st.W * 0.5, st.H * 0.2, `<b>姐姐</b> · 重新开始浏览`); }, { passive: true });
    $('#blessText').addEventListener('click', (e) => {
      const r = $('#blessText').getBoundingClientRect();
      const x = clamp(e.clientX, r.left + 20, r.right - 20);
      const y = clamp(e.clientY, r.top + 20, r.bottom - 20);
      sparkle(x, y, 22);
      hearts(x, y, 14);
      sSpark();
    }, { passive: true });
    $('#bdBtn').addEventListener('click', (e) => {
      e.stopPropagation();
      ensureAudio();
      pageInitOnce();
      sSpark();
      openModal('抖音BD · 姐姐专属', '愿姐姐职场顺意，工作不慌不忙，收获满满。');
      firework(st.W * 0.84, st.H * 0.78, 0.9);
    }, { passive: true });
    musicBtn.addEventListener('click', () => {
      ensureAudio();
      st.audio.on = !st.audio.on;
      musicTxt.textContent = st.audio.on ? '音乐：开' : '音乐：关';
      if (st.audio.on) bgStart(); else bgStop();
      toast(st.W * 0.5, 68, `<b>姐姐</b> · ${st.audio.on ? '音乐已开启' : '音乐已关闭'}`);
    }, { passive: true });
    $('#goReplay').addEventListener('click', () => { gameOver.classList.remove('show'); resetGame(); startGame(); }, { passive: true });
    $('#goToBless').addEventListener('click', () => { gameOver.classList.remove('show'); setPage(2); }, { passive: true });
    $('#startGame').addEventListener('click', () => { resetGame(); startGame(); }, { passive: true });
    $('#restartGame').addEventListener('click', () => { resetGame(); startGame(); }, { passive: true });

    const badge = $('#homeBadge');
    if (badge) {
      badge.addEventListener('click', (e) => {
        e.stopPropagation();
        ensureAudio();
        pageInitOnce();
        sparkle(st.W * 0.5, st.H * 0.38, 14, 22);
        toast(st.W * 0.5, st.H * 0.24, `<b>4+1=5</b> · 岁岁皆圆满`);
        sSpark();
      }, { passive: true });
      badge.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        ensureAudio();
        pageInitOnce();
        openModal('4+1=5', '4+1=5，岁岁皆圆满，年年皆欢喜。');
        for (let i = 0; i < 7; i++) firework(st.W * (0.18 + Math.random() * 0.64), st.H * (0.18 + Math.random() * 0.52), 0.65, Math.random() < 0.4);
      }, { passive: true });
    }

    tray.addEventListener('pointerdown', (e) => {
      ensureAudio();
      tray.setPointerCapture(e.pointerId);
      st.game.drag.on = true;
      const r = tray.getBoundingClientRect();
      st.game.drag.dx = e.clientX - (r.left + r.width / 2);
    });
    tray.addEventListener('pointermove', (e) => {
      if (!st.game.drag.on) return;
      const field = gameField.getBoundingClientRect();
      st.game.trayX = clamp(e.clientX - field.left - st.game.drag.dx, 90, field.width - 90);
    });
    tray.addEventListener('pointerup', () => { st.game.drag.on = false; }, { passive: true });
    tray.addEventListener('pointercancel', () => { st.game.drag.on = false; }, { passive: true });
  }

  function layoutTray() {
    const field = gameField.getBoundingClientRect();
    st.game.trayX = field.width * 0.5;
    applyTray();
  }
  function applyTray() { tray.style.transform = `translate3d(${st.game.trayX - 90}px,0,0)`; }

  function resetGame() {
    st.game.run = false;
    st.game.items.forEach(it => it.el.remove());
    st.game.items.length = 0;
    st.game.score = 0;
    st.game.left = 60;
    st.game.lastSpawn = 0;
    st.game.mult = 1;
    st.game.multUntil = 0;
    scoreEl.textContent = '0';
    timeEl.textContent = '60';
    applyTray();
  }
  function startGame() {
    if (st.game.run) return;
    st.game.run = true;
    st.game.t0 = performance.now();
    st.game.lastSpawn = 0;
    toast(st.W * 0.5, st.H * 0.2, `<b>姐姐</b> · 开始收集美好`);
    sStart();
  }

  function spawnItem() {
    const labels = ['勤劳', '温柔', '坚韧', '善良', '灵动', '优秀', '乐观'];
    const badges = ['抖音BD', '滑雪小人', '4+1=5', '职场小能手', '滑雪爱好者', '达人对接小专家', '沟通小达人'];
    const r = Math.random();
    let type = 'label', text = labels[(Math.random() * labels.length) | 0], pts = 5;
    if (r > 0.62 && r <= 0.90) { type = 'badge'; text = badges[(Math.random() * badges.length) | 0]; pts = text === '4+1=5' ? 16 : 10; }
    else if (r > 0.90) { type = 'power'; text = '碎钻首饰'; pts = 12; }
    const el = document.createElement('div');
    el.className = 'drop' + (type === 'badge' ? ' badge' : (type === 'power' ? ' power' : ''));
    el.textContent = text;
    gameField.appendChild(el);
    const field = gameField.getBoundingClientRect();
    const x = 18 + Math.random() * (field.width - 36);
    const it = { el, x, y: -10, vy: 1.05 + Math.random() * 0.55, text, type, pts };
    st.game.items.push(it);
    el.style.left = x + 'px';
    el.style.top = '-10px';
  }

  function catchItem(it) {
    st.game.score += Math.round(it.pts * st.game.mult);
    scoreEl.textContent = String(st.game.score);
    sDing();
    const f = gameField.getBoundingClientRect();
    sparkle(f.left + it.x, f.top + it.y, 14);
    if (it.type === 'power') {
      st.game.mult = 2;
      st.game.multUntil = performance.now() + 8000;
      toast(st.W * 0.5, st.H * 0.22, `<b>姐姐</b> · 道具触发：得分翻倍`);
      for (let i = 0; i < 8; i++) firework(st.W * (0.16 + Math.random() * 0.68), st.H * (0.18 + Math.random() * 0.56), 0.7);
      sparkle(st.W * 0.5, st.H * 0.46, 42, 22);
      hearts(st.W * 0.5, st.H * 0.5, 22);
    }
    if (it.text === '4+1=5') {
      toast(st.W * 0.5, st.H * 0.26, `<b>4+1=5</b> · 岁岁皆圆满`);
      firework(st.W * 0.5, st.H * 0.3, 0.85, true);
    }
    if (it.text === '滑雪爱好者' || it.text === '滑雪小人') sparkle(st.W * 0.5, st.H * 0.5, 14);
  }

  function gameTick() {
    if (!st.game.run) return;
    const left = Math.max(0, 60 - (performance.now() - st.game.t0) / 1000);
    const sec = Math.ceil(left);
    if (sec !== st.game.left) {
      st.game.left = sec;
      timeEl.textContent = String(sec);
      if (sec <= 10 && sec > 0) sTick();
    }
    if (left <= 0) return endGame();
    if (st.game.mult > 1 && performance.now() > st.game.multUntil) { st.game.mult = 1; toast(st.W * 0.5, st.H * 0.18, `<b>姐姐</b> · 翻倍结束`); }
    if (!st.game.lastSpawn || performance.now() - st.game.lastSpawn > 680) { st.game.lastSpawn = performance.now(); spawnItem(); }
    applyTray();
    const field = gameField.getBoundingClientRect();
    const trayR = tray.getBoundingClientRect();
    const tL = trayR.left - field.left, tR = tL + trayR.width, tTop = trayR.top - field.top;
    for (let i = st.game.items.length - 1; i >= 0; i--) {
      const it = st.game.items[i];
      it.y += it.vy * 3.2;
      it.el.style.left = it.x + 'px';
      it.el.style.top = it.y + 'px';
      if (it.x > tL - 28 && it.x < tR + 28 && it.y > tTop - 22 && it.y < tTop + 32) {
        catchItem(it);
        it.el.remove();
        st.game.items.splice(i, 1);
        continue;
      }
      if (it.y > field.height + 60) { it.el.remove(); st.game.items.splice(i, 1); }
    }
  }

  function endGame() {
    st.game.run = false;
    const s = st.game.score;
    let msg = '';
    if (s >= 220) msg = '满分：愿姐姐岁岁安康，万事顺意！';
    else if (s >= 150) msg = '优秀：祝姐姐生日快乐，喜乐常伴。';
    else if (s >= 90) msg = '很棒：愿姐姐忙碌有度，辛苦有回甘。';
    else msg = '温柔开局：愿姐姐被世界温柔以待，慢慢收获更多美好。';
    goText.textContent = msg;
    gameOver.classList.add('show');
    firework(st.W * 0.5, st.H * 0.26, 1.1, true);
    firework(st.W * 0.32, st.H * 0.34, 0.9);
    firework(st.W * 0.68, st.H * 0.34, 0.9);
    sReward();
    smallCountdown(st.W * 0.5, st.H * 0.44).then(() => {
      toast(st.W * 0.5, st.H * 0.44, `<b>姐姐</b> · 最终祝福送达`);
      for (let i = 0; i < 5; i++) firework(st.W * (0.22 + Math.random() * 0.56), st.H * (0.22 + Math.random() * 0.46), 0.7);
    });
  }

  function ensureAudio() { if (!st.audio.ready) initAudio(); }

  let AC = null, master = null, bgBus = null, bgOsc = null, bgOsc2 = null, bgFilt = null;
  function initAudio() {
    try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return; }
    master = AC.createGain();
    master.gain.value = 0.35;
    master.connect(AC.destination);
    bgBus = AC.createGain();
    bgBus.gain.value = 0.18;
    bgBus.connect(master);
    st.audio.ready = true;
    if (st.audio.on) bgStart();
  }
  function bgStart() {
    if (!st.audio.ready || bgOsc) return;
    bgFilt = AC.createBiquadFilter();
    bgFilt.type = 'lowpass';
    bgFilt.frequency.value = 420;
    bgFilt.Q.value = 0.7;
    bgFilt.connect(bgBus);
    bgOsc = AC.createOscillator();
    bgOsc2 = AC.createOscillator();
    bgOsc.type = 'sine'; bgOsc2.type = 'triangle';
    bgOsc.frequency.value = 196; bgOsc2.frequency.value = 294;
    const g1 = AC.createGain(), g2 = AC.createGain();
    g1.gain.value = 0.34; g2.gain.value = 0.20;
    bgOsc.connect(g1); bgOsc2.connect(g2);
    g1.connect(bgFilt); g2.connect(bgFilt);
    bgOsc.start(); bgOsc2.start();
    const lfo = AC.createOscillator(), lfoG = AC.createGain();
    lfo.type = 'sine'; lfo.frequency.value = 0.08; lfoG.gain.value = 42;
    lfo.connect(lfoG); lfoG.connect(bgFilt.frequency);
    lfo.start();
    bgOsc._lfo = lfo;
  }
  function bgStop() {
    if (!bgOsc) return;
    try { bgOsc.stop(); } catch(e){}
    try { bgOsc2.stop(); } catch(e){}
    try { bgOsc._lfo.stop(); } catch(e){}
    bgOsc.disconnect(); bgOsc2.disconnect();
    bgOsc = null; bgOsc2 = null; bgFilt = null;
  }

  function blip(freq, dur, type, gain, curve = 0.015) {
    if (!st.audio.ready || !st.audio.on) return;
    const o = AC.createOscillator();
    const g = AC.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.value = 0.0001;
    o.connect(g);
    g.connect(master);
    const t0 = AC.currentTime;
    g.gain.setTargetAtTime(gain, t0, curve);
    g.gain.setTargetAtTime(0.0001, t0 + dur, curve);
    o.start(t0);
    o.stop(t0 + dur + 0.12);
  }
  const sSpark = () => { blip(880 + Math.random() * 260, 0.08, 'triangle', 0.12); blip(1320 + Math.random() * 320, 0.06, 'sine', 0.08); };
  const sDing = () => { blip(988, 0.10, 'sine', 0.16); blip(1318, 0.08, 'triangle', 0.10); };
  const sPop = () => { blip(220 + Math.random() * 80, 0.06, 'square', 0.08); blip(660 + Math.random() * 120, 0.05, 'triangle', 0.06); };
  const sFire = () => { blip(140 + Math.random() * 90, 0.08, 'triangle', 0.08); };
  const sCandle = () => { blip(520 + Math.random() * 120, 0.08, 'sine', 0.08); };
  const sSpr = () => { blip(740 + Math.random() * 160, 0.06, 'triangle', 0.07); };
  const sTick = () => { blip(420, 0.05, 'sine', 0.06); };
  const sStart = () => { blip(392, 0.10, 'triangle', 0.10); };
  const sReward = () => { blip(523, 0.12, 'sine', 0.12); blip(659, 0.10, 'triangle', 0.10); };

  function sHappy(sec = 3.5) {
    if (!st.audio.ready || !st.audio.on) return;
    const base = AC.currentTime + 0.02;
    const seq = [
      [67, .26], [67, .26], [69, .52], [67, .52], [72, .52], [71, 1.0],
      [67, .26], [67, .26], [69, .52], [67, .52], [74, .52], [72, 1.0]
    ];
    const g = AC.createGain();
    g.gain.value = 0.0001;
    g.connect(master);
    const o = AC.createOscillator();
    o.type = 'sine';
    o.connect(g);
    o.start(base);
    let t = base;
    for (const [n, d] of seq) {
      o.frequency.setValueAtTime(440 * Math.pow(2, (n - 69) / 12), t);
      g.gain.setTargetAtTime(0.14, t, 0.01);
      g.gain.setTargetAtTime(0.0001, t + d * 0.9, 0.02);
      t += d;
      if (t - base > sec) break;
    }
    o.stop(Math.min(base + sec + 0.4, t + 0.4));
  }

  function init() {
    resize();
    setPage(0);
    seed();
    hookUI();
    initGestures();
    window.addEventListener('resize', resize, { passive: true });
    draw();
    pageInitOnce();
  }

  init();
})();
