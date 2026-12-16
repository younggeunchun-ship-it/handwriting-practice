'use strict';
(() => {
  const $ = (s) => document.querySelector(s);

  /* ───────────────────────── content ───────────────────────── */
  const EN = {
    'Alphabet': ['Aa Bb Cc Dd', 'Ee Ff Gg Hh', 'Ii Jj Kk Ll', 'Mm Nn Oo Pp', 'Qq Rr Ss Tt', 'Uu Vv Ww', 'Xx Yy Zz',
      'abcdefghijklm', 'nopqrstuvwxyz'],
    'Words': ['apple', 'hello', 'friend', 'family', 'morning', 'beautiful', 'thank you', 'coffee', 'journey',
      'happiness', 'whisper', 'sunshine', 'quickly', 'gorgeous', 'rhythm'],
    'Sentences': ['Practice makes perfect.', 'Have a wonderful day!', 'Slow and steady wins the race.',
      'Every day is a fresh start.', 'Keep calm and write on.', 'Small steps every day.',
      'The quick brown fox jumps over the lazy dog.', 'Pack my box with five dozen liquor jugs.'],
  };

  const MODES = {
    ko: {
      label: '한글', layout: 'box', metricChar: '한',
      fonts: [['고운돋움', 'Gowun Dodum', 1], ['나눔명조', 'Nanum Myeongjo', 1], ['나눔손글씨 펜', 'Nanum Pen Script', 1.22]],
      sets: {
        '단어': ['사랑', '행복', '감사', '하늘', '바다', '친구', '가족', '봄날', '별빛', '무지개', '고맙습니다',
          '반갑습니다', '안녕하세요', '축하합니다', '꽃향기', '아침햇살', '여행', '추억', '희망', '용기', '소나무',
          '도서관', '한글날', '대한민국'],
        '문장': ['오늘도 좋은 하루', '천천히 또박또박', '나는 할 수 있다', '시작이 반이다', '티끌 모아 태산',
          '아는 것이 힘이다', '웃으면 복이 와요', '고생 끝에 낙이 온다', '천 리 길도 한 걸음부터',
          '배움에는 끝이 없다', '가는 말이 고와야 오는 말이 곱다', '늦었다고 생각할 때가 가장 빠르다',
          '작은 습관이 큰 변화를 만든다', '하늘은 스스로 돕는 자를 돕는다'],
        '자모·기본': ['ㄱㄴㄷㄹ', 'ㅁㅂㅅㅇ', 'ㅈㅊㅋㅌ', 'ㅍㅎ', 'ㅏㅑㅓㅕ', 'ㅗㅛㅜㅠ', 'ㅡㅣ', '가나다라',
          '마바사아', '자차카타', '파하'],
      },
    },
    en: { label: 'English', layout: 'line', fonts: [['Andika', 'Andika', 1]], sets: EN },
    cursive: { label: 'Cursive', layout: 'line', fonts: [['US Cursive', 'Playwrite US Trad', 1]], sets: EN },
    num: {
      label: '123', layout: 'box', metricChar: '8',
      fonts: [['Andika', 'Andika', 1]],
      sets: { '숫자': ['0 1 2 3 4', '5 6 7 8 9', '0123456789', '2026. 12. 15', '010-1234-5678', '3.14159',
        '1,000,000', '12:30', '$25.00', '24 + 18 = 42'] },
    },
  };

  const ROWS = [
    { label: '따라 쓰기', alpha: 0.30 },
    { label: '흐리게 따라 쓰기', alpha: 0.12 },
    { label: '혼자 쓰기', alpha: 0 },
  ];
  const THICK = [0.05, 0.075, 0.1];      // pen width as a fraction of font size
  const INK = '#1d2a5a';
  const TPL = '43,58,103';
  const K = 0.5;                           // scoring resolution (relative to CSS px)
  const CUSTOM = '__custom__';

  /* ───────────────────────── state ───────────────────────── */
  const LS = 'ttobak-state-v1', LH = 'ttobak-history-v1';
  const load = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
  const state = Object.assign({ mode: 'ko', font: {}, set: {}, idx: {}, custom: {}, thick: 1, penOnly: false }, load(LS, {}));
  if (!MODES[state.mode]) state.mode = 'ko';
  const save = () => {
    const { mode, font, set, idx, custom, thick, penOnly } = state;
    localStorage.setItem(LS, JSON.stringify({ mode, font, set, idx, custom, thick, penOnly }));
  };

  const M = () => MODES[state.mode];
  const curFont = () => M().fonts[state.font[state.mode] || 0] || M().fonts[0];
  const fontStr = (size) => `${size}px "${curFont()[1]}", sans-serif`;
  const setNames = () => Object.keys(M().sets);
  const curSet = () => { const n = state.set[state.mode]; return setNames().includes(n) ? n : setNames()[0]; };
  const items = () => M().sets[curSet()];
  const idxKey = () => `${state.mode}/${curSet()}`;
  const curIdx = () => { const n = items().length; return (((state.idx[idxKey()] || 0) % n) + n) % n; };
  const curText = () => state.custom[state.mode] || items()[curIdx()];

  /* ───────────────────────── canvas setup ───────────────────────── */
  const board = $('#board');
  const cvG = $('#cvGuide'), cvI = $('#cvInk'), cvF = $('#cvFx');
  const gx = cvG.getContext('2d'), ix = cvI.getContext('2d'), fx = cvF.getContext('2d');
  const mctx = document.createElement('canvas').getContext('2d');
  let W = 0, H = 0, dpr = 1, L = null;
  let strokes = [], undoStack = [], redoStack = [], cur = null, erasing = null, inkRect = null;
  let tool = 'pen', penSeen = false, result = null, showFx = true, buildToken = 0;

  function sizeCanvases() {
    const r = board.getBoundingClientRect();
    W = Math.floor(r.width); H = Math.floor(r.height);
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    for (const c of [cvG, cvI, cvF]) {
      c.width = Math.round(W * dpr); c.height = Math.round(H * dpr);
      c.style.width = W + 'px'; c.style.height = H + 'px';
      c.getContext('2d').setTransform(dpr, 0, 0, dpr, 0, 0);
    }
  }

  async function ensureFont(text) {
    const fam = curFont()[1];
    const timeout = new Promise((res) => setTimeout(res, 3500));
    try { await Promise.race([document.fonts.load(`40px "${fam}"`, text + 'Hxgy한8'), timeout]); } catch { /* offline */ }
  }

  /* ───────────────────────── layouts ───────────────────────── */
  function wrapChars(chars, per) {
    const words = chars.join('').split(' ').filter(Boolean);
    const lines = []; let line = [];
    for (const w of words) {
      const wc = Array.from(w);
      if (wc.length > per) {
        if (line.length) { lines.push(line); line = []; }
        for (let i = 0; i < wc.length; i += per) {
          const part = wc.slice(i, i + per);
          if (part.length === per) lines.push(part); else line = part;
        }
        continue;
      }
      const need = line.length ? line.length + 1 + wc.length : wc.length;
      if (need <= per) { if (line.length) line.push(' '); line.push(...wc); }
      else { lines.push(line); line = [...wc]; }
    }
    if (line.length) lines.push(line);
    return lines.length ? lines : [[]];
  }

  function wrapWords(text, maxW, force) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = []; let line = '';
    for (const w of words) {
      if (mctx.measureText(w).width > maxW) {
        if (!force) return null;
        if (line) { lines.push(line); line = ''; }
        let part = '';
        for (const ch of w) {
          if (mctx.measureText(part + ch).width > maxW) { lines.push(part); part = ch; } else part += ch;
        }
        line = part; continue;
      }
      const test = line ? line + ' ' + w : w;
      if (mctx.measureText(test).width <= maxW) line = test; else { lines.push(line); line = w; }
    }
    if (line) lines.push(line);
    return lines;
  }

  const PAD = 22, LABEL_H = 28, GAP = 14;

  function layoutBox(text) {
    const chars = Array.from(text.replace(/\s+/g, ' ').trim());
    const f = curFont(), R = ROWS.length;
    let best = null;
    for (let s = 150; s >= 28; s -= 2) {
      const per = Math.floor((W - PAD * 2) / s);
      if (per < 1) continue;
      const lines = wrapChars(chars, per);
      const rowH = LABEL_H + lines.length * s;
      const total = PAD * 2 + R * rowH + (R - 1) * GAP;
      best = { s, lines, rowH, total };
      if (total <= H) break;
    }
    const { s, lines, rowH, total } = best;
    const fs = s * 0.72 * f[2];
    mctx.font = fontStr(fs);
    const m = mctx.measureText(M().metricChar);
    const off = (m.actualBoundingBoxAscent - m.actualBoundingBoxDescent) / 2;
    const maxLen = Math.max(1, ...lines.map((l) => l.length));
    const x0 = Math.round((W - maxLen * s) / 2);
    let y = Math.round(Math.max(PAD, (H - total) / 2 + PAD));
    const rows = [], cells = [], glyphs = [], units = [];
    for (let r = 0; r < R; r++) {
      const row = { labelY: y + LABEL_H / 2 - 2, units: [] };
      let cy = y + LABEL_H;
      for (const line of lines) {
        line.forEach((ch, ci) => {
          const rect = { x: x0 + ci * s, y: cy, w: s, h: s };
          cells.push({ rect, row: r });
          if (ch.trim()) {
            glyphs.push({ t: ch, x: rect.x + s / 2, y: rect.y + s / 2 + off, row: r });
            const u = { rect, row: r, ch };
            units.push(u); row.units.push(u);
          }
        });
        cy += s;
      }
      rows.push(row);
      y += rowH + GAP;
    }
    return { type: 'box', fs, unit: fs, tol: fs * 0.09, rows, cells, glyphs, units, gx0: x0, gx1: x0 + maxLen * s };
  }

  function layoutLine(text) {
    const R = ROWS.length, inner = W - PAD * 2 - 24;
    let best = null;
    for (let fs = 110; fs >= 18; fs -= 2) {
      mctx.font = fontStr(fs);
      const lines = wrapWords(text, inner, fs <= 18);
      if (!lines) continue;
      const mA = mctx.measureText('Hbdfhklt'), mD = mctx.measureText('gjpqy');
      const mH = mctx.measureText('H'), mX = mctx.measureText('x');
      const asc = Math.max(mA.actualBoundingBoxAscent, mH.actualBoundingBoxAscent);
      const desc = mD.actualBoundingBoxDescent;
      const lineH = Math.ceil((asc + desc) * 1.28);
      const rowH = LABEL_H + lines.length * lineH;
      const total = PAD * 2 + R * rowH + (R - 1) * GAP;
      best = { fs, lines, asc, desc, cap: mH.actualBoundingBoxAscent, xh: mX.actualBoundingBoxAscent, lineH, rowH, total };
      if (total <= H) break;
    }
    const { fs, lines, asc, desc, cap, xh, lineH, rowH, total } = best;
    mctx.font = fontStr(fs);
    const blockW = Math.max(...lines.map((l) => mctx.measureText(l).width));
    const tx = Math.round((W - blockW) / 2);
    const gx0 = PAD, gx1 = W - PAD;
    let y = Math.round(Math.max(PAD, (H - total) / 2 + PAD));
    const rows = [], glyphs = [], guides = [], units = [];
    for (let r = 0; r < R; r++) {
      const row = { labelY: y + LABEL_H / 2 - 2, units: [] };
      let cy = y + LABEL_H;
      for (const line of lines) {
        const base = Math.round(cy + (lineH - (asc + desc)) / 2 + asc);
        guides.push({ capY: base - cap, midY: base - xh, baseY: base, descY: base + desc });
        glyphs.push({ t: line, x: tx, y: base, row: r });
        cy += lineH;
      }
      const u = { rect: { x: gx0, y: y + LABEL_H, w: gx1 - gx0, h: lines.length * lineH }, row: r };
      units.push(u); row.units.push(u);
      rows.push(row);
      y += rowH + GAP;
    }
    return { type: 'line', fs, unit: fs, tol: fs * 0.09, rows, glyphs, guides, units, gx0, gx1 };
  }

  /* ───────────────────────── rendering ───────────────────────── */
  function drawGlyphs(ctx, alphaOf, rgb) {
    ctx.save();
    ctx.font = fontStr(L.fs);
    ctx.textAlign = L.type === 'box' ? 'center' : 'left';
    ctx.textBaseline = 'alphabetic';
    for (const g of L.glyphs) {
      const a = alphaOf(g.row);
      if (a <= 0) continue;
      ctx.fillStyle = `rgba(${rgb},${a})`;
      ctx.fillText(g.t, g.x, g.y);
    }
    ctx.restore();
  }

  function hline(y, color, dash, w = 1) {
    gx.strokeStyle = color; gx.lineWidth = w; gx.setLineDash(dash);
    gx.beginPath(); gx.moveTo(L.gx0, Math.round(y) + 0.5); gx.lineTo(L.gx1, Math.round(y) + 0.5); gx.stroke();
  }

  function drawGuides() {
    gx.clearRect(0, 0, W, H);
    gx.save();
    gx.font = '600 13px -apple-system, "Apple SD Gothic Neo", sans-serif';
    gx.fillStyle = '#98a1b3'; gx.textBaseline = 'middle'; gx.textAlign = 'left';
    L.rows.forEach((row, i) => gx.fillText(`${i + 1}  ${ROWS[i].label}`, L.gx0, row.labelY));
    if (L.type === 'box') {
      for (const c of L.cells) {
        const { x, y, w, h } = c.rect;
        gx.setLineDash([]); gx.strokeStyle = '#c3d0e6'; gx.lineWidth = 1;
        gx.strokeRect(x + 0.5, y + 0.5, w, h);
        gx.setLineDash([4, 4]); gx.strokeStyle = '#dfe7f3';
        gx.beginPath();
        gx.moveTo(x + w / 2, y + 3); gx.lineTo(x + w / 2, y + h - 3);
        gx.moveTo(x + 3, y + h / 2); gx.lineTo(x + w - 3, y + h / 2);
        gx.stroke();
      }
    } else {
      for (const g of L.guides) {
        hline(g.capY, '#e1e7f2', []);
        hline(g.midY, '#c9d5ea', [6, 5]);
        hline(g.baseY, '#93a8d2', [], 1.2);
        hline(g.descY, '#e1e7f2', []);
      }
    }
    gx.restore();
    // Draw each row solid on an offscreen layer, then composite with alpha,
    // so overlapping glyph parts (e.g. joined cursive letters) don't darken.
    const layer = document.createElement('canvas');
    layer.width = cvG.width; layer.height = cvG.height;
    const lx = layer.getContext('2d');
    ROWS.forEach((row, r) => {
      if (row.alpha <= 0) return;
      lx.setTransform(1, 0, 0, 1, 0, 0); lx.clearRect(0, 0, layer.width, layer.height);
      lx.setTransform(dpr, 0, 0, dpr, 0, 0);
      drawGlyphs(lx, (gr) => (gr === r ? 1 : 0), TPL);
      gx.save(); gx.setTransform(1, 0, 0, 1, 0, 0); gx.globalAlpha = row.alpha;
      gx.drawImage(layer, 0, 0); gx.restore();
    });
  }

  const mid = (a, b) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
  const widthAt = (s, p) => (s.pen ? s.w * (0.35 + 0.9 * p.p) : s.w);
  function prep(ctx, color) { ctx.strokeStyle = ctx.fillStyle = color; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; }
  function dot(ctx, s) {
    const p = s.pts[0];
    ctx.beginPath(); ctx.arc(p.x, p.y, widthAt(s, p) / 2, 0, Math.PI * 2); ctx.fill();
  }
  function seg(ctx, s, i) {
    const P = s.pts, a = P[i - 1], b = P[i];
    const start = i === 1 ? a : mid(P[i - 2], a);
    const end = mid(a, b);
    ctx.lineWidth = (widthAt(s, a) + widthAt(s, b)) / 2;
    ctx.beginPath(); ctx.moveTo(start.x, start.y); ctx.quadraticCurveTo(a.x, a.y, end.x, end.y); ctx.stroke();
  }
  function tail(ctx, s) {
    const P = s.pts, n = P.length;
    if (n < 2) return;
    const m = mid(P[n - 2], P[n - 1]);
    ctx.lineWidth = widthAt(s, P[n - 1]);
    ctx.beginPath(); ctx.moveTo(m.x, m.y); ctx.lineTo(P[n - 1].x, P[n - 1].y); ctx.stroke();
  }
  function renderStroke(ctx, s, color) {
    ctx.save(); prep(ctx, color);
    dot(ctx, s);
    for (let i = 1; i < s.pts.length; i++) seg(ctx, s, i);
    tail(ctx, s);
    ctx.restore();
  }
  function redrawInk() {
    ix.clearRect(0, 0, W, H);
    for (const s of strokes) renderStroke(ix, s, INK);
  }

  /* ───────────────────────── input ───────────────────────── */
  function addPt(e) {
    const raw = e.pointerType === 'pen' ? (e.pressure || 0.5) : 0.5;
    const P = cur.pts, last = P[P.length - 1];
    const x = e.clientX - inkRect.left, y = e.clientY - inkRect.top;
    if (last && Math.hypot(x - last.x, y - last.y) < 0.6) return false;
    P.push({ x, y, p: last ? last.p * 0.55 + raw * 0.45 : raw });
    return true;
  }

  function eraseAt(e) {
    const x = e.clientX - inkRect.left, y = e.clientY - inkRect.top;
    const r = Math.max(10, L.unit * 0.18);
    const keep = strokes.filter((s) => !s.pts.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < (r + s.w / 2) ** 2));
    if (keep.length !== strokes.length) { strokes = keep; erasing.changed = true; redrawInk(); }
  }

  cvI.addEventListener('pointerdown', (e) => {
    if (!L) return;
    if (e.pointerType === 'pen' && !penSeen) {
      penSeen = true;
      if (!state.penOnly) { state.penOnly = true; save(); updateUI(); toast('✏️ Apple Pencil 감지! 이제 손가락 터치는 무시해요'); }
    }
    if (state.penOnly && e.pointerType === 'touch') return;
    if (cur || erasing) return;
    e.preventDefault();
    try { cvI.setPointerCapture(e.pointerId); } catch { /* ignore */ }
    inkRect = cvI.getBoundingClientRect();
    if (result) clearResult();
    if (order.active && order.playing) pauseOrder();
    if (tool === 'eraser') {
      erasing = { id: e.pointerId, changed: false, before: strokes.slice() };
      eraseAt(e);
      return;
    }
    cur = { id: e.pointerId, pen: e.pointerType === 'pen', w: L.unit * THICK[state.thick], pts: [] };
    addPt(e);
    prep(ix, INK); dot(ix, cur);
  });

  cvI.addEventListener('pointermove', (e) => {
    if (erasing && e.pointerId === erasing.id) { eraseAt(e); return; }
    if (!cur || e.pointerId !== cur.id) return;
    e.preventDefault();
    const evs = (e.getCoalescedEvents && e.getCoalescedEvents()) || [];
    prep(ix, INK);
    for (const ce of evs.length ? evs : [e]) {
      if (addPt(ce) && cur.pts.length >= 2) seg(ix, cur, cur.pts.length - 1);
    }
  });

  function endPointer(e) {
    if (erasing && e.pointerId === erasing.id) {
      if (erasing.changed) { undoStack.push(erasing.before); redoStack = []; }
      erasing = null; updateUI(); return;
    }
    if (!cur || e.pointerId !== cur.id) return;
    prep(ix, INK); tail(ix, cur);
    undoStack.push(strokes.slice()); redoStack = [];
    strokes.push(cur); cur = null;
    updateUI();
  }
  cvI.addEventListener('pointerup', endPointer);
  cvI.addEventListener('pointercancel', endPointer);
  // Stop iOS from turning pencil/finger contact into scrolls, magnifier or text selection.
  for (const t of ['touchstart', 'touchmove', 'touchend']) {
    cvI.addEventListener(t, (e) => { if (e.cancelable) e.preventDefault(); }, { passive: false });
  }
  document.addEventListener('gesturestart', (e) => e.preventDefault());
  document.addEventListener('dblclick', (e) => e.preventDefault());

  /* ───────────────────────── scoring ───────────────────────── */
  function bin(data) {
    const n = data.length >> 2, a = new Uint8Array(n);
    for (let i = 0; i < n; i++) a[i] = data[i * 4 + 3] > 90 ? 1 : 0;
    return a;
  }
  function dilate(src, w, h, r) {
    const tmp = new Uint8Array(w * h), out = new Uint8Array(w * h);
    for (let y = 0; y < h; y++) {
      const o = y * w; let c = 0;
      for (let x = 0; x < Math.min(r, w); x++) c += src[o + x];
      for (let x = 0; x < w; x++) {
        if (x + r < w) c += src[o + x + r];
        if (x - r - 1 >= 0) c -= src[o + x - r - 1];
        tmp[o + x] = c > 0 ? 1 : 0;
      }
    }
    for (let x = 0; x < w; x++) {
      let c = 0;
      for (let y = 0; y < Math.min(r, h); y++) c += tmp[y * w + x];
      for (let y = 0; y < h; y++) {
        if (y + r < h) c += tmp[(y + r) * w + x];
        if (y - r - 1 >= 0) c -= tmp[(y - r - 1) * w + x];
        out[y * w + x] = c > 0 ? 1 : 0;
      }
    }
    return out;
  }

  function scoreSheet() {
    if (order.active) stopOrder();
    if (!strokes.length) { toast('먼저 글씨를 써 주세요 ✍️'); return; }
    const sw = Math.ceil(W * K), sh = Math.ceil(H * K);
    const mk = () => { const c = document.createElement('canvas'); c.width = sw; c.height = sh; const x = c.getContext('2d'); x.scale(K, K); return [c, x]; };
    const [, tctx] = mk(), [, uctx] = mk();
    drawGlyphs(tctx, () => 1, '0,0,0');
    for (const s of strokes) renderStroke(uctx, s, '#000');
    const T = bin(tctx.getImageData(0, 0, sw, sh).data), U = bin(uctx.getImageData(0, 0, sw, sh).data);
    const r = Math.max(2, Math.round(L.tol * K));
    const Td = dilate(T, sw, sh, r), Ud = dilate(U, sw, sh, r);

    const overlay = new ImageData(sw, sh), od = overlay.data;
    const paint = (i, R, G, B, A) => { const j = i * 4; od[j] = R; od[j + 1] = G; od[j + 2] = B; od[j + 3] = A; };
    let P = 0, C = 0, nWritten = 0;

    for (const u of L.units) {
      const x0 = Math.max(0, Math.floor(u.rect.x * K)), y0 = Math.max(0, Math.floor(u.rect.y * K));
      const x1 = Math.min(sw, Math.ceil((u.rect.x + u.rect.w) * K)), y1 = Math.min(sh, Math.ceil((u.rect.y + u.rect.h) * K));
      let t = 0, n = 0, tc = 0, ui = 0;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * sw + x;
          if (T[i]) { t++; if (Ud[i]) tc++; }
          if (U[i]) { n++; if (Td[i]) ui++; }
        }
      }
      if (!t) { u.score = null; continue; }
      if (n < t * 0.06) { u.score = 0; u.empty = true; continue; }
      u.empty = false;
      const p = ui / n, c = tc / t, f1 = p + c ? (2 * p * c) / (p + c) : 0;
      u.score = Math.round(100 * Math.pow(f1, 0.7));
      u.p = p; u.c = c; P += p; C += c; nWritten++;
      for (let y = y0; y < y1; y++) {
        for (let x = x0; x < x1; x++) {
          const i = y * sw + x;
          if (U[i] && !Td[i]) paint(i, 224, 72, 58, 215);       // ink outside the guide
          else if (T[i] && !Ud[i]) paint(i, 255, 152, 32, 150); // part of the letter not covered
        }
      }
    }
    if (!nWritten) { toast('칸 안에 글씨를 써 주세요 ✍️'); return; }

    const rowScores = L.rows.map((row) => {
      const us = row.units.filter((u) => u.score !== null);
      if (!us.length || us.every((u) => u.empty)) return null;
      return Math.round(us.reduce((a, u) => a + u.score, 0) / us.length);
    });
    const valid = rowScores.filter((v) => v !== null);
    const total = Math.round(valid.reduce((a, b) => a + b, 0) / valid.length);

    const oc = document.createElement('canvas'); oc.width = sw; oc.height = sh;
    oc.getContext('2d').putImageData(overlay, 0, 0);

    let tip;
    const written = L.units.filter((u) => u.score !== null && !u.empty);
    const blanks = L.units.filter((u, _i) => u.empty && rowScores[u.row] != null);
    if (L.type === 'box' && blanks.length) {
      tip = `아직 쓰지 않은 글자가 ${blanks.length}개 있어요 (0점 처리). 줄의 모든 칸을 채워 보세요.`;
    } else if (L.type === 'box' && written.length > 1) {
      const worst = written.reduce((a, b) => (b.score < a.score ? b : a));
      tip = worst.score >= 90 ? '모든 글자가 고르게 예뻐요! 다음 문제에 도전해 보세요.'
        : `‘${worst.ch}’ 글자가 가장 어려웠어요 (${worst.score}점). 이 글자를 천천히 한 번 더 써 보세요.`;
    } else {
      const ap = P / nWritten, ac = C / nWritten;
      tip = total >= 90 ? '아주 정확해요! 다음 문제에 도전해 보세요.'
        : ap < ac ? '획이 가이드 밖으로 벗어난 곳(빨간색)이 있어요. 기준선에 맞춰 천천히 써 보세요.'
        : '빠뜨린 획(주황색)이 있어요. 글자 모양을 끝까지 채워 써 보세요.';
    }
    if (rowScores[2] == null && total >= 80) tip += ' 이제 ‘혼자 쓰기’ 줄도 채워 보세요!';

    result = { total, rowScores, overlay: oc, tip };
    showFx = true;
    recordHistory(total);
    drawFx();
    renderResult();
    updateUI();
  }

  const colorOf = (s) => (s >= 85 ? '#2a9d8f' : s >= 65 ? '#e9a23b' : '#e05a47');
  const gradeOf = (s) => (s >= 90 ? '훌륭해요 🌟' : s >= 75 ? '좋아요 👍' : s >= 60 ? '조금만 더! 💪' : '다시 도전해요 🔁');

  function drawFx() {
    fx.clearRect(0, 0, W, H);
    if (!result) return;
    if (showFx) {
      fx.save(); fx.imageSmoothingEnabled = true; fx.drawImage(result.overlay, 0, 0, W, H); fx.restore();
    }
    fx.save();
    fx.textBaseline = 'middle';
    if (L.type === 'box') {
      fx.font = '700 11px -apple-system, sans-serif'; fx.textAlign = 'right';
      for (const u of L.units) {
        if (u.score == null || u.empty) continue;
        const { x, y, w } = u.rect, col = colorOf(u.score);
        fx.strokeStyle = col; fx.lineWidth = 2.5;
        fx.strokeRect(x + 2, y + 2, w - 3, w - 3);
        fx.fillStyle = col; fx.fillText(String(u.score), x + w - 5, y + 11);
      }
    }
    fx.font = '800 14px -apple-system, sans-serif'; fx.textAlign = 'right';
    L.rows.forEach((row, i) => {
      const s = result.rowScores[i];
      fx.fillStyle = s == null ? '#b8bfcc' : colorOf(s);
      fx.fillText(s == null ? '–' : `${s}점`, L.gx1, row.labelY);
    });
    fx.restore();
  }

  function renderResult() {
    const el = $('#result');
    if (!result) { el.classList.add('hidden'); return; }
    const { total, rowScores, tip } = result;
    el.innerHTML = `
      <div class="head"><div class="big" style="color:${colorOf(total)}">${total}<small>점</small></div>
        <div class="grade">${gradeOf(total)}</div></div>
      <div class="rows">${ROWS.map((r, i) => `<span class="chip">${r.label} ${rowScores[i] == null ? '–' : rowScores[i]}</span>`).join('')}</div>
      <div class="tip">${tip}</div>
      <div class="legend"><span><i style="background:#e0483a"></i>벗어난 획</span><span><i style="background:#ff9820"></i>빠뜨린 부분</span></div>
      <div class="actions">
        <button data-act="fx">${showFx ? '피드백 숨기기' : '피드백 보기'}</button>
        <button data-act="retry">다시 쓰기</button>
        <button data-act="next" class="primary">다음 ›</button>
      </div>`;
    el.classList.remove('hidden');
  }

  $('#result').addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.act;
    if (act === 'fx') { showFx = !showFx; drawFx(); renderResult(); }
    if (act === 'retry') { if (strokes.length) { undoStack.push(strokes); strokes = []; } redrawInk(); clearResult(); updateUI(); }
    if (act === 'next') step(1);
  });

  function clearResult() {
    result = null;
    if (!order.active) fx.clearRect(0, 0, W, H);
    $('#result').classList.add('hidden');
  }

  /* ───────────────────────── stroke order ───────────────────────── */
  const order = { active: false, playing: false, showNums: true, speed: 1, items: [], elapsed: 0, total: 0, lastTs: 0, raf: 0 };

  function strokeMetrics(pts) {
    const cum = [0];
    for (let i = 1; i < pts.length; i++) {
      cum.push(cum[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
    }
    return { pts, cum, len: cum[cum.length - 1] };
  }

  function pointAtDist(m, d) {
    const { pts, cum, len } = m;
    if (d <= 0 || len === 0) {
      const a = pts[0], b = pts[1] || a;
      return { x: a[0], y: a[1], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    if (d >= len) {
      const a = pts[pts.length - 2] || pts[0], b = pts[pts.length - 1];
      return { x: b[0], y: b[1], ang: Math.atan2(b[1] - a[1], b[0] - a[0]) };
    }
    let i = 1;
    while (i < cum.length - 1 && cum[i] < d) i++;
    const segLen = cum[i] - cum[i - 1] || 1;
    const t = (d - cum[i - 1]) / segLen;
    const a = pts[i - 1], b = pts[i];
    return {
      x: a[0] + (b[0] - a[0]) * t,
      y: a[1] + (b[1] - a[1]) * t,
      ang: Math.atan2(b[1] - a[1], b[0] - a[0]),
    };
  }

  function mapStrokeToBox(kind, stroke, r) {
    if (kind === 'hangul') {
      const pad = r.w * 0.13, iw = r.w - pad * 2, ih = r.h - pad * 2;
      return stroke.map(([x, y]) => [
        r.x + pad + (x / 1024) * iw,
        r.y + pad + ((900 - y) / 1024) * ih,
      ]);
    }
    const padX = r.w * 0.18, padY = r.h * 0.16, iw = r.w - padX * 2, ih = r.h - padY * 2;
    return stroke.map(([x, y]) => [
      r.x + padX + (x / 100) * iw,
      r.y + padY + (Math.min(y, 115) / 100) * ih,
    ]);
  }

  function mapStrokeToLine(stroke, x0, cw, guide, isCursive) {
    const mx0 = isCursive ? x0 : x0 + cw * 0.08;
    const mw = isCursive ? cw : cw * 0.84;
    const mapY = (y) => {
      if (y <= 50) return guide.capY + (y / 50) * (guide.midY - guide.capY);
      if (y <= 100) return guide.midY + ((y - 50) / 50) * (guide.baseY - guide.midY);
      return guide.baseY + ((y - 100) / 35) * (guide.descY - guide.baseY);
    };
    return stroke.map(([x, y]) => {
      const py = mapY(y);
      const slant = isCursive ? (guide.baseY - py) * 0.12 : 0;
      return [mx0 + (x / 100) * mw + slant, py];
    });
  }

  function buildOrderTimeline() {
    if (!L || !window.StrokeOrder) return [];
    const chars = [];
    if (L.type === 'box') {
      for (const u of L.rows[0].units) {
        const data = window.StrokeOrder.getStrokes(u.ch, state.mode);
        if (!data) continue;
        chars.push(data.strokes.map((s) => mapStrokeToBox(data.kind, s, u.rect)));
      }
    } else {
      mctx.font = fontStr(L.fs);
      const isCursive = state.mode === 'cursive';
      const rowGlyphs = L.glyphs.filter((g) => g.row === 0);
      rowGlyphs.forEach((g, li) => {
        const guide = L.guides[li];
        const arr = Array.from(g.t);
        for (let ci = 0; ci < arr.length; ci++) {
          const ch = arr[ci];
          const data = window.StrokeOrder.getStrokes(ch, state.mode);
          if (!data) continue;
          const x0 = g.x + mctx.measureText(arr.slice(0, ci).join('')).width;
          const x1 = g.x + mctx.measureText(arr.slice(0, ci + 1).join('')).width;
          const cw = Math.max(1, x1 - x0);
          chars.push(data.strokes.map((s) => mapStrokeToLine(s, x0, cw, guide, isCursive)));
        }
      });
    }

    const items = [];
    let t = 0;
    const badgeR = Math.max(7, Math.min(11, L.unit * 0.13));
    const speedPxPerMs = Math.max(0.14, L.unit * 0.0028);
    const maxDur = state.mode === 'cursive' ? 1200 : 680;
    chars.forEach((charStrokes, ci) => {
      const placed = [];
      charStrokes.forEach((pts, si) => {
        const m = strokeMetrics(pts);
        const dur = Math.max(260, Math.min(maxDur, m.len / speedPxPerMs));
        // Place badge slightly along the stroke and nudge if overlapping an earlier badge.
        let bx = pts[0][0], by = pts[0][1];
        const lead = pointAtDist(m, Math.min(badgeR * 0.9, m.len * 0.25));
        bx = lead.x; by = lead.y;
        for (const prev of placed) {
          if (Math.hypot(bx - prev.x, by - prev.y) < badgeR * 1.9) {
            const p2 = pointAtDist(m, Math.min(badgeR * 2.4, m.len * 0.45));
            bx = p2.x; by = p2.y;
          }
        }
        placed.push({ x: bx, y: by });
        items.push({ ci, num: si + 1, m, start: t, dur, bx, by });
        t += dur + 130;
      });
      t += 160;
    });
    return { items, total: Math.max(1, t - 160), badgeR };
  }

  function drawPartialPath(ctx, m, dist) {
    const { pts, cum } = m;
    if (pts.length < 2 || dist <= 0) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) {
      if (cum[i] <= dist) {
        ctx.lineTo(pts[i][0], pts[i][1]);
      } else {
        const p = pointAtDist(m, dist);
        ctx.lineTo(p.x, p.y);
        break;
      }
    }
    ctx.stroke();
  }

  function drawArrow(ctx, x, y, ang, size, color) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(ang);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(size * 0.65, 0);
    ctx.lineTo(-size * 0.55, -size * 0.48);
    ctx.lineTo(-size * 0.3, 0);
    ctx.lineTo(-size * 0.55, size * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawBadge(ctx, x, y, num, r, bg) {
    ctx.save();
    ctx.fillStyle = bg;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.lineWidth = 1.5;
    ctx.strokeStyle = '#fff';
    ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.font = `700 ${Math.round(r * 1.18)}px -apple-system, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(String(num), x, y + 0.5);
    ctx.restore();
  }

  function drawOrderFrame() {
    fx.clearRect(0, 0, W, H);
    if (!order.active || !order.items.length) return;
    const sw = Math.max(2.5, Math.min(7, L.unit * 0.055));
    const r = order.badgeR;
    const finished = order.elapsed >= order.total;

    fx.save();
    fx.lineCap = 'round';
    fx.lineJoin = 'round';

    // 1) Faint dashed guide paths + arrowheads for static/upcoming strokes when numbers are on
    if (order.showNums) {
      fx.strokeStyle = 'rgba(42, 157, 143, 0.28)';
      fx.lineWidth = Math.max(1.8, sw * 0.55);
      fx.setLineDash([4, 4]);
      for (const it of order.items) {
        if (order.elapsed < it.start || finished) {
          drawPartialPath(fx, it.m, it.m.len);
        }
      }
      fx.setLineDash([]);
    }

    // 2) Completed & active strokes
    let activeItem = null;
    for (const it of order.items) {
      if (order.elapsed >= it.start + it.dur) {
        fx.strokeStyle = finished ? 'rgba(42, 157, 143, 0.42)' : 'rgba(42, 157, 143, 0.62)';
        fx.lineWidth = sw;
        drawPartialPath(fx, it.m, it.m.len);
        const endPt = pointAtDist(it.m, it.m.len);
        drawArrow(fx, endPt.x, endPt.y, endPt.ang, Math.max(7, sw * 1.6), 'rgba(42, 157, 143, 0.78)');
      } else if (order.elapsed >= it.start) {
        activeItem = it;
        const p = Math.min(1, (order.elapsed - it.start) / it.dur);
        const dist = it.m.len * p;
        fx.strokeStyle = '#ef6c4a';
        fx.lineWidth = sw * 1.25;
        drawPartialPath(fx, it.m, dist);
        const tip = pointAtDist(it.m, dist);
        // Glowing pen tip
        fx.fillStyle = 'rgba(239, 108, 74, 0.25)';
        fx.beginPath(); fx.arc(tip.x, tip.y, sw * 2.1, 0, Math.PI * 2); fx.fill();
        drawArrow(fx, tip.x, tip.y, tip.ang, Math.max(9, sw * 2.1), '#ef6c4a');
      }
    }

    // 3) Number badges (drawn on top so they stay legible)
    if (order.showNums) {
      for (const it of order.items) {
        if (it === activeItem) continue;
        const done = order.elapsed >= it.start + it.dur;
        drawBadge(fx, it.bx, it.by, it.num, r, done ? '#2a9d8f' : 'rgba(125, 134, 154, 0.78)');
      }
    }
    if (activeItem) {
      drawBadge(fx, activeItem.bx, activeItem.by, activeItem.num, r * 1.15, '#ef6c4a');
    }
    fx.restore();
  }

  function tickOrder(ts) {
    if (!order.playing) return;
    const dt = order.lastTs ? Math.min(100, ts - order.lastTs) : 0;
    order.lastTs = ts;
    order.elapsed += dt * order.speed;
    if (order.elapsed >= order.total) {
      order.elapsed = order.total;
      order.playing = false;
      drawOrderFrame();
      updateOrderUI();
      return;
    }
    drawOrderFrame();
    order.raf = requestAnimationFrame(tickOrder);
  }

  function startOrder() {
    if (result) clearResult();
    const built = buildOrderTimeline();
    if (!built.items || !built.items.length) {
      toast('이 글자의 획순 데이터가 없어요');
      return;
    }
    cancelAnimationFrame(order.raf);
    order.active = true;
    order.playing = true;
    order.items = built.items;
    order.total = built.total;
    order.badgeR = built.badgeR;
    order.elapsed = 0;
    order.lastTs = 0;
    drawOrderFrame();
    updateOrderUI();
    updateUI();
    order.raf = requestAnimationFrame(tickOrder);
  }

  function pauseOrder() {
    order.playing = false;
    cancelAnimationFrame(order.raf);
    drawOrderFrame();
    updateOrderUI();
  }

  function resumeOrder() {
    if (!order.active) { startOrder(); return; }
    if (order.elapsed >= order.total) order.elapsed = 0;
    order.playing = true;
    order.lastTs = 0;
    updateOrderUI();
    order.raf = requestAnimationFrame(tickOrder);
  }

  function stopOrder() {
    order.active = false;
    order.playing = false;
    cancelAnimationFrame(order.raf);
    if (!result) fx.clearRect(0, 0, W, H);
    updateOrderUI();
    updateUI();
  }

  function updateOrderUI() {
    const bar = $('#orderBar');
    bar.classList.toggle('hidden', !order.active);
    $('#orderBtn').classList.toggle('on', order.active);
    const playBtn = bar.querySelector('[data-o="play"]');
    if (playBtn) playBtn.textContent = order.playing ? '⏸ 일시정지' : (order.elapsed >= order.total ? '▶ 다시 재생' : '▶ 계속');
    const numsBtn = bar.querySelector('[data-o="nums"]');
    if (numsBtn) numsBtn.classList.toggle('on', order.showNums);
    const spdBtn = bar.querySelector('[data-o="speed"]');
    if (spdBtn) spdBtn.textContent = order.speed < 1 ? '0.6× 느리게' : '1× 보통';
  }

  $('#orderBtn').onclick = () => { if (order.active) stopOrder(); else startOrder(); };
  $('#orderBar').addEventListener('click', (e) => {
    const act = e.target.closest('button')?.dataset.o;
    if (!act) return;
    if (act === 'play') { if (order.playing) pauseOrder(); else resumeOrder(); }
    if (act === 'replay') { order.elapsed = 0; resumeOrder(); }
    if (act === 'nums') { order.showNums = !order.showNums; drawOrderFrame(); updateOrderUI(); }
    if (act === 'speed') { order.speed = order.speed < 1 ? 1 : 0.6; updateOrderUI(); }
    if (act === 'close') stopOrder();
  });

  /* ───────────────────────── history ───────────────────────── */
  function recordHistory(score) {
    const h = load(LH, []);
    h.push({ t: Date.now(), m: state.mode, x: curText(), s: score });
    localStorage.setItem(LH, JSON.stringify(h.slice(-1000)));
  }
  function statsText() {
    const h = load(LH, []);
    const start = new Date(); start.setHours(0, 0, 0, 0);
    const today = h.filter((r) => r.t >= start.getTime());
    let streak = 0;
    const days = new Set(h.map((r) => new Date(r.t).toDateString()));
    for (const d = new Date(); days.has(d.toDateString()); d.setDate(d.getDate() - 1)) streak++;
    if (!today.length) return streak ? `🔥 ${streak}일 연속 · 오늘도 한 장!` : '오늘 첫 연습을 시작해요';
    const avg = Math.round(today.reduce((a, r) => a + r.s, 0) / today.length);
    return `${streak > 1 ? `🔥 ${streak}일 연속 · ` : ''}오늘 ${today.length}장 · 평균 ${avg}점`;
  }
  function bestFor(text) {
    const h = load(LH, []).filter((r) => r.m === state.mode && r.x === text);
    return h.length ? Math.max(...h.map((r) => r.s)) : null;
  }

  /* ───────────────────────── UI ───────────────────────── */
  function buildStatic() {
    const seg = $('#modeSeg');
    seg.innerHTML = Object.entries(MODES).map(([k, m]) => `<button data-mode="${k}">${m.label}</button>`).join('');
    seg.addEventListener('click', (e) => {
      const k = e.target.closest('button')?.dataset.mode;
      if (k && k !== state.mode) { state.mode = k; save(); rebuild(); }
    });
  }

  function updateUI() {
    document.querySelectorAll('#modeSeg button').forEach((b) => b.classList.toggle('on', b.dataset.mode === state.mode));
    const custom = state.custom[state.mode];
    const setSel = $('#setSel');
    setSel.innerHTML = setNames().map((n) => `<option value="${n}">${n}</option>`).join('')
      + (custom ? `<option value="${CUSTOM}">직접 입력</option>` : '');
    setSel.value = custom ? CUSTOM : curSet();
    const text = curText();
    $('#itemTitle').textContent = text;
    const best = bestFor(text);
    $('#itemSub').textContent = (custom ? '직접 입력' : `${curIdx() + 1} / ${items().length}`) + (best != null ? ` · 최고 ${best}점` : '');
    const fonts = M().fonts, fontSel = $('#fontSel');
    fontSel.style.display = fonts.length > 1 ? '' : 'none';
    fontSel.innerHTML = fonts.map((f, i) => `<option value="${i}">${f[0]}</option>`).join('');
    fontSel.value = String(state.font[state.mode] || 0);
    document.querySelectorAll('#toolSeg button').forEach((b) => b.classList.toggle('on', b.dataset.tool === tool));
    document.querySelectorAll('#thickSeg button').forEach((b) => b.classList.toggle('on', +b.dataset.w === state.thick));
    $('#penOnlyBtn').classList.toggle('on', !!state.penOnly);
    $('#orderBtn').classList.toggle('on', order.active);
    $('#undoBtn').disabled = !undoStack.length;
    $('#redoBtn').disabled = !redoStack.length;
    $('#clearBtn').disabled = !strokes.length;
    $('#stats').textContent = statsText();
  }

  async function rebuild(keepNote) {
    const token = ++buildToken;
    const text = curText();
    if (order.active) stopOrder();
    $('#loading').classList.remove('hide');
    await ensureFont(text);
    if (token !== buildToken) return;
    sizeCanvases();
    L = M().layout === 'box' ? layoutBox(text) : layoutLine(text);
    strokes = []; undoStack = []; redoStack = []; cur = null; erasing = null;
    clearResult();
    drawGuides(); redrawInk();
    $('#loading').classList.add('hide');
    updateUI();
    if (keepNote) toast(keepNote);
  }

  function step(d) {
    if (state.custom[state.mode]) { state.custom[state.mode] = ''; }
    else state.idx[idxKey()] = curIdx() + d;
    save(); rebuild();
  }

  $('#prevBtn').onclick = () => step(-1);
  $('#nextBtn').onclick = () => step(1);
  $('#randBtn').onclick = () => {
    const n = items().length;
    let i = Math.floor(Math.random() * n);
    if (n > 1 && i === curIdx()) i = (i + 1) % n;
    state.custom[state.mode] = ''; state.idx[idxKey()] = i; save(); rebuild();
  };
  $('#setSel').onchange = (e) => {
    if (e.target.value === CUSTOM) return;
    state.set[state.mode] = e.target.value; state.custom[state.mode] = ''; save(); rebuild();
  };
  $('#fontSel').onchange = (e) => { state.font[state.mode] = +e.target.value; save(); rebuild(); };
  $('#toolSeg').onclick = (e) => { const t = e.target.closest('button')?.dataset.tool; if (t) { tool = t; updateUI(); } };
  $('#thickSeg').onclick = (e) => { const b = e.target.closest('button'); if (b) { state.thick = +b.dataset.w; save(); updateUI(); } };
  $('#penOnlyBtn').onclick = () => {
    state.penOnly = !state.penOnly; save(); updateUI();
    toast(state.penOnly ? '✋ 손가락 터치를 무시해요 (펜슬만 인식)' : '👆 손가락으로도 쓸 수 있어요');
  };
  $('#undoBtn').onclick = () => {
    if (!undoStack.length) return;
    redoStack.push(strokes); strokes = undoStack.pop(); redrawInk(); clearResult(); updateUI();
  };
  $('#redoBtn').onclick = () => {
    if (!redoStack.length) return;
    undoStack.push(strokes); strokes = redoStack.pop(); redrawInk(); clearResult(); updateUI();
  };
  $('#clearBtn').onclick = () => {
    if (!strokes.length) return;
    undoStack.push(strokes); strokes = []; redrawInk(); clearResult(); updateUI();
  };
  $('#scoreBtn').onclick = scoreSheet;

  const dlg = $('#customDlg');
  $('#customBtn').onclick = () => {
    $('#customText').value = state.custom[state.mode] || '';
    if (dlg.showModal) dlg.showModal();
    else { const v = prompt('연습할 글자를 입력하세요'); if (v) applyCustom(v); }
  };
  dlg.addEventListener('close', () => { if (dlg.returnValue === 'ok') applyCustom($('#customText').value); });
  function applyCustom(v) {
    const t = v.replace(/\s+/g, ' ').trim().slice(0, 60);
    if (!t) return;
    if (state.mode !== 'ko' && /[ㄱ-ㅎㅏ-ㅣ가-힣]/.test(t)) { state.mode = 'ko'; toast('한글이 있어서 ‘한글’ 연습장으로 바꿨어요'); }
    state.custom[state.mode] = t; save(); rebuild();
  }

  let toastTimer;
  function toast(msg) {
    const el = $('#toast');
    el.textContent = msg; el.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(() => el.classList.remove('show'), 2400);
  }

  let resizeTimer;
  window.addEventListener('resize', () => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      const r = board.getBoundingClientRect();
      if (Math.abs(r.width - W) < 2 && Math.abs(r.height - H) < 40) return;
      rebuild(strokes.length ? '화면 크기가 바뀌어 연습장을 새로 그렸어요' : '');
    }, 250);
  });

  /* ───────────────────────── PWA ───────────────────────── */
  const standalone = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  const isIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  if (isIOS && !standalone && !localStorage.getItem('ttobak-install-dismissed')) $('#installTip').classList.remove('hidden');
  $('#installClose').onclick = () => { $('#installTip').classList.add('hidden'); localStorage.setItem('ttobak-install-dismissed', '1'); };
  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  buildStatic();
  updateUI();
  rebuild();
})();
