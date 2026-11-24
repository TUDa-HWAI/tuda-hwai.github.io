/* DeclareViT method animation.
   A schematic of the paper's ViT-B/16 setting (12 blocks, exits after blocks 2, 4, 6, 8, 10) that plays
   Stage I training, Stage II training and early-exit inference. Each mode is a timeline of keyframes and
   one pure render(t) function sets every element from it, so the scrubber can jump to any moment. */
(function () {
  'use strict';

  var svg = document.getElementById('method-anim');
  if (!svg) return;
  var NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------- layout (viewBox units)
  // Every solid arrow spans the same GAP, so all arrows have the same length and a visible head.
  var NB = 12;
  var EXITS = [2, 4, 6, 8, 10];
  var GAP = 16;
  var BW = 56, PITCH = BW + GAP, BX0 = 174, BY = 68, BH = 44, CY = BY + BH / 2;
  function bx(i) { return BX0 + (i - 1) * PITCH; }
  function cx(i) { return bx(i) + BW / 2; }
  var RY = 204, RH = 50, RW = BW, CHAIN_Y = RY + RH / 2;
  var IMG = { x: 16, y: 62, w: 56, h: 56 };
  var PATCH = { x: IMG.x + IMG.w + GAP, y: BY, w: 70, h: BH };
  var FH = { x: bx(NB) + BW + GAP, y: BY, w: 84, h: BH };
  var FL = { x: FH.x + FH.w + GAP, y: BY, w: 116, h: BH };
  var Q0 = { x: bx(1) - GAP - 66, y: RY, w: 66, h: RH };
  // Exit stack under each exit reader: q, shared FFN, head, logits, separated by GAP.
  var STACK = [['q', 26, 50], ['ffn', 22, 48], ['head', 22, 48], ['logit', 24, 48]];
  var SY = {};
  (function () { var y = RY + RH; STACK.forEach(function (s) { y += GAP; SY[s[0]] = y; y += s[1]; }); SY.bottom = y; })();
  var LOGIT_BOTTOM = SY.bottom, GAUGE_Y = LOGIT_BOTTOM + 16, GAUGE_W = 52, BUS_Y = GAUGE_Y + 72;
  var BB_X0 = BX0 - 10, BB_X1 = bx(NB) + BW + 10;          // backbone frame
  var BR_X0 = Q0.x - 8, BR_Y0 = 168, BR_Y1 = BUS_Y + 30;   // exit-branch frame (shares the right edge)
  var LBL = { x: 1060, y: 304, w: 80, h: 36 }, LBL_Y = LBL.y + LBL.h / 2;
  var LOSS_X = FL.x + FL.w - 12;

  // Illustrative inference numbers (normalized entropy per exit and per-exit thresholds).
  var TAU = [0.30, 0.33, 0.36, 0.40, 0.45];
  var SAMPLES = {
    easy: { name: 'easy sample', H: [0.18] },
    medium: { name: 'medium sample', H: [0.78, 0.61, 0.27] },
    hard: { name: 'hard sample', H: [0.91, 0.84, 0.72, 0.63, 0.55] }
  };

  // Pre-typeset formulas for the captions (tools/render_math.cjs); plain text is the fallback.
  var MATH = window.DECLAREVIT_MATH || {};
  function M(key, fallback) { return MATH[key] ? '<span class="tex">' + MATH[key] + '</span>' : (fallback || key); }

  var QCOL = ['#e0679a', '#2aa198', '#7c6cd9', '#e09a2b', '#3f83d4'];
  var C = { fwd: '#2a78d6', s1: '#0e9fc4', s2: '#d9771f', kv: '#5b8fd6', chain: '#3aa655', ok: '#1a9a5b',
    no: '#8a94a6', stop: '#c2410c', ink: '#1f2a44', lock: '#64748b', gauge: '#aab4c4' };

  // ---------------------------------------------------------------- element helpers
  var uid = 0, anims = [], dots = [], hitBoxes = [];

  function mk(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    (parent || svg).appendChild(n);
    return n;
  }

  // Animatable element. Its defaults are restored whenever a mode is (re)built.
  function A(node, defaults) {
    var o = {
      id: ++uid, node: node, defaults: defaults || {},
      apply: function (p, v) {
        if (p === 'text') node.textContent = v;
        else if (p === 'math') { var mm = node.__math; placeMath(node, v, mm.x, mm.y, mm.size, 'middle'); }
        else if (p === 'fill') node.style.fill = v;
        else node.setAttribute(p, v);
      }
    };
    anims.push(o);
    return o;
  }

  // Text with simple math: parts are strings or [text, styles]; styles: "m" (math italic), "sub", "sup".
  function label(x, y, parts, cls, parent) {
    var t = mk('text', { x: x, y: y, 'class': cls || 'lbl' }, parent);
    var shift = 0;
    (typeof parts === 'string' ? [parts] : parts).forEach(function (p) {
      if (typeof p === 'string') p = [p, ''];
      var st = ' ' + p[1] + ' ';
      var want = st.indexOf(' sub ') >= 0 ? 3.5 : st.indexOf(' sup ') >= 0 ? -4.5 : 0;
      var a = {};
      if (want !== shift) { a.dy = want - shift; shift = want; }
      if (want !== 0) a['font-size'] = '72%';
      if (st.indexOf(' m ') >= 0) a['class'] = 'm';
      mk('tspan', a, t).textContent = p[0];
    });
    return t;
  }

  // Typeset label from tools/render_math.cjs, placed with MathJax's own metrics (1 em = 1000 viewBox units).
  // valign 'base' puts the math baseline on y; otherwise the label is centred on y. Returns its width.
  function placeMath(g, key, x, y, size, anchor, valign) {
    while (g.firstChild) g.removeChild(g.firstChild);
    var src = key && MATH[key];
    if (!src) return 0;
    g.innerHTML = src.slice(src.indexOf('<svg'), src.lastIndexOf('</svg>') + 6);
    var m = g.firstElementChild;
    var vb = m.getAttribute('viewBox').split(/[\s,]+/).map(Number);
    var k = size / 1000, w = vb[2] * k, h = vb[3] * k;
    var left = anchor === 'start' ? x : anchor === 'end' ? x - w : x - w / 2;
    var top = valign === 'base' ? y + vb[1] * k : y - h / 2;
    m.removeAttribute('style');
    m.setAttribute('x', left.toFixed(2));
    m.setAttribute('y', top.toFixed(2));
    m.setAttribute('width', w.toFixed(2));
    m.setAttribute('height', h.toFixed(2));
    m.setAttribute('overflow', 'visible');
    return w;
  }
  var MATH_SCALE = 1.12; // TeX glyphs have a smaller x-height than the sans labels around them
  function mathLabel(key, x, y, size, anchor, parent, color, valign) {
    var g = mk('g', {}, parent);
    if (color) g.style.color = color;
    return { g: g, w: placeMath(g, key, x, y, size * MATH_SCALE, anchor, valign) };
  }
  // A math label whose formula is chosen per mode (apply 'math' with a snippet key).
  function mathSlot(x, y, size, parent, color) {
    var g = mk('g', {}, parent);
    if (color) g.style.color = color;
    g.__math = { x: x, y: y, size: size * MATH_SCALE };
    return g;
  }

  function box(r, cls, parent, rx) {
    var g = mk('g', {}, parent);
    var rect = mk('rect', { x: r.x, y: r.y, width: r.w, height: r.h, rx: rx || 7, 'class': cls }, g);
    var ovg = mk('g', {}, g); // highlight overlays sit between the box and its text
    hitBoxes.push(r);
    return { r: r, g: g, rect: rect, ovg: ovg, ov: {} };
  }

  function overlay(b, name, color) {
    if (!b.ov[name]) {
      b.ov[name] = A(mk('rect', { x: b.r.x, y: b.r.y, width: b.r.w, height: b.r.h, rx: 7, fill: color,
        'fill-opacity': 0.18, stroke: color, 'stroke-width': 2.2, opacity: 0 }, b.ovg), { opacity: 0 });
    }
    return b.ov[name];
  }

  function skipLayer(b) {
    b.skip = A(mk('rect', { x: b.r.x, y: b.r.y, width: b.r.w, height: b.r.h, rx: 7, fill: 'url(#ma-hatch)',
      opacity: 0 }, b.g), { opacity: 0 });
  }

  function arrow(x1, y1, x2, y2, parent, cls) {
    return mk('line', { x1: x1, y1: y1, x2: x2, y2: y2, 'class': cls || 'arr', 'marker-end': 'url(#ma-arrow)' }, parent);
  }

  function lockIcon(x, y, parent) {
    var g = mk('g', { transform: 'translate(' + x + ',' + y + ')' }, parent);
    mk('path', { d: 'M2.3,6 V4.3 a2.7,2.7 0 0 1 5.4,0 V6', fill: 'none', stroke: C.lock, 'stroke-width': 1.4 }, g);
    mk('rect', { x: 0.8, y: 5.6, width: 8.4, height: 6.4, rx: 1.4, fill: C.lock }, g);
    return A(g, { opacity: 0 });
  }

  function dot(color, r, parent) {
    var n = mk('circle', { r: r, fill: color, stroke: '#ffffff', 'stroke-width': 1.5, opacity: 0, cx: -50, cy: -50 }, parent);
    var d = { id: ++uid, node: n, cx: -50, cy: -50, op: 0, key: null };
    d.apply = function (p, v) { d[p] = v; };
    dots.push(d);
    return d;
  }

  // ---------------------------------------------------------------- static scene
  var INK = '#1f2a44', MUTED = '#53627e';
  var defs = mk('defs', {});
  // Arrowheads have a fixed size in diagram units, independent of the line width.
  var marker = mk('marker', { id: 'ma-arrow', viewBox: '0 0 8 8', refX: 7.6, refY: 4, markerWidth: 7, markerHeight: 7,
    markerUnits: 'userSpaceOnUse', orient: 'auto-start-reverse' }, defs);
  mk('path', { d: 'M0,0.6 L7.6,4 L0,7.4 z', fill: '#8f9bb0' }, marker);
  var hatch = mk('pattern', { id: 'ma-hatch', width: 6, height: 6, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  mk('rect', { width: 6, height: 6, fill: '#ffffff', 'fill-opacity': 0.78 }, hatch);
  mk('line', { x1: 0, y1: 0, x2: 0, y2: 6, stroke: '#aab4c4', 'stroke-width': 2.4 }, hatch);

  var gBack = mk('g', {});
  var gMain = mk('g', {});

  // Backbone row.
  mk('rect', { x: BB_X0, y: 40, width: BB_X1 - BB_X0, height: 92, rx: 14, 'class': 'bb' }, gBack);
  label((BB_X0 + BB_X1) / 2, 54, 'ViT backbone · 12 Transformer blocks', 'ttl', gBack);
  var frozenG = mk('g', {}, gBack);
  var frozenMath = mathLabel('d_frozen', BB_X1 - 8, 58, 10.5, 'end', frozenG, '#64748b', 'base');
  label(BB_X1 - 8 - frozenMath.w - 4, 58, 'frozen', 'chip base', frozenG);
  var frozenA = A(frozenG, { opacity: 0 });

  mk('image', { href: 'static/images/method_input.jpg', x: IMG.x, y: IMG.y, width: IMG.w, height: IMG.h,
    preserveAspectRatio: 'xMidYMid slice' }, gMain);
  mk('rect', { x: IMG.x, y: IMG.y, width: IMG.w, height: IMG.h, rx: 4, fill: 'none', stroke: '#c9d3e3' }, gMain);
  label(IMG.x + IMG.w / 2, 54, 'Image', 'lbl-s', gMain);

  arrow(IMG.x + IMG.w, CY, PATCH.x - 1, CY, gBack);
  arrow(PATCH.x + PATCH.w, CY, bx(1) - 1, CY, gBack);
  for (var i = 1; i < NB; i++) arrow(bx(i) + BW, CY, bx(i + 1) - 1, CY, gBack);
  arrow(bx(NB) + BW, CY, FH.x - 1, CY, gBack);
  arrow(FH.x + FH.w, CY, FL.x - 1, CY, gBack);

  var patchB = box(PATCH, 'neu', gMain);
  label(PATCH.x + PATCH.w / 2, CY - 6, 'Patch', 'lbl-s', patchB.g);
  label(PATCH.x + PATCH.w / 2, CY + 7, 'embed', 'lbl-s', patchB.g);

  var blocks = [null];
  for (i = 1; i <= NB; i++) {
    var bb = box({ x: bx(i), y: BY, w: BW, h: BH }, 'blk', gMain);
    label(cx(i), CY + 2, 'Block ' + i, 'lbl', bb.g);
    bb.lock = lockIcon(bx(i) + BW - 13, BY + 3, bb.g);
    skipLayer(bb);
    blocks.push(bb);
  }

  var fhB = box(FH, 'fin', gMain);
  label(FH.x + FH.w / 2, CY - 6, 'Final', 'lbl', fhB.g);
  label(FH.x + FH.w / 2, CY + 8, 'head', 'lbl', fhB.g);
  fhB.lock = lockIcon(FH.x + FH.w - 13, FH.y + 3, fhB.g);
  skipLayer(fhB);
  var flB = box(FL, 'fin', gMain);
  label(FL.x + FL.w / 2, CY - 8, 'Final logits', 'lbl-s', flB.g);
  mathLabel('d_zf', FL.x + FL.w / 2, CY + 9, 11, 'middle', flB.g, INK);
  skipLayer(flB);
  var finalRingA = A(mk('rect', { x: FH.x - 6, y: FH.y - 6, width: FL.x + FL.w - FH.x + 12, height: FH.h + 12, rx: 10,
    fill: 'none', stroke: C.ok, 'stroke-width': 2.4, opacity: 0 }, gMain), { opacity: 0 });
  var teacherG = mk('g', {}, gMain);
  label(FL.x + FL.w / 2 + 6, 132, 'teacher', 'tag base anchor-end', teacherG);
  mathLabel('d_pf', FL.x + FL.w / 2 + 9, 132, 10, 'start', teacherG, '#6b4fc4', 'base');
  var teacherA = A(teacherG, { opacity: 0 });

  // Exit-query branch.
  var gBranch = mk('g', {});
  var branchA = A(gBranch, { opacity: 1 });
  mk('rect', { x: BR_X0, y: BR_Y0, width: BB_X1 - BR_X0, height: BR_Y1 - BR_Y0, rx: 14, 'class': 'br' }, gBranch);
  label(BR_X0 + 8, 186, 'Exit-query branch', 'ttl-g', gBranch);

  for (i = 1; i <= 10; i++) {
    mk('line', { x1: cx(i), y1: BY + BH, x2: cx(i), y2: RY - 1, 'class': 'kvl', 'marker-end': 'url(#ma-arrow)' }, gBranch);
    mathLabel('d_KV', cx(i) + 5, 150, 10, 'start', gBranch, '#5b7fc0');
  }

  function slotX(center, e) { return center - 23.5 + e * 10; }
  var q0B = box(Q0, 'rdr', gBranch);
  mathLabel('d_Q0', Q0.x + Q0.w / 2, RY + 16, 11, 'middle', q0B.g, INK);
  for (var e = 0; e < 5; e++) {
    mk('rect', { x: slotX(Q0.x + Q0.w / 2, e), y: RY + 33, width: 7, height: 7, rx: 1.5, fill: QCOL[e] }, q0B.g);
  }
  arrow(Q0.x + Q0.w, CHAIN_Y, cx(1) - RW / 2 - 1, CHAIN_Y, gBranch);

  function activeQ(i) { var out = []; for (var k = 0; k < 5; k++) if (EXITS[k] >= i) out.push(k); return out; }
  var readers = [null], sq = [null];
  for (i = 1; i <= 10; i++) {
    var rb = box({ x: cx(i) - RW / 2, y: RY, w: RW, h: RH }, 'rdr', gBranch);
    label(cx(i), RY + 11, 'Cross-attn', 'lbl-s', rb.g);
    mathLabel('d_Theta' + Math.ceil(i / 2), cx(i), RY + 23, 9.5, 'middle', rb.g, MUTED);
    sq[i] = {};
    activeQ(i).forEach(function (k) {
      sq[i][k] = A(mk('rect', { x: slotX(cx(i), k), y: RY + 34, width: 7, height: 7, rx: 1.5, fill: QCOL[k], opacity: 0.25 }, rb.g), { opacity: 0.25 });
    });
    skipLayer(rb);
    readers.push(rb);
    if (i < 10) arrow(cx(i) + RW / 2, CHAIN_Y, cx(i + 1) - RW / 2 - 1, CHAIN_Y, gBranch);
  }

  var stacks = [];
  for (e = 0; e < 5; e++) {
    var c = cx(EXITS[e]);
    var S = { g: mk('g', {}, gBranch) };
    S.A = A(S.g, { opacity: 1 });
    var top = RY + RH;
    STACK.forEach(function (s) {
      arrow(c, top, c, SY[s[0]] - 1, S.g);
      S[s[0]] = box({ x: c - s[2] / 2, y: SY[s[0]], w: s[2], h: s[1] }, s[0] === 'q' ? 'qb' : 'ex', S.g);
      top = SY[s[0]] + s[1];
    });
    S.q.rect.style.stroke = QCOL[e];
    mathLabel('d_q' + (e + 1), c, SY.q + 13, 11, 'middle', S.q.g, INK);
    mathLabel('d_ffn', c, SY.ffn + 11, 10, 'middle', S.ffn.g, INK);
    mathLabel('d_head' + (e + 1), c, SY.head + 11, 10, 'middle', S.head.g, INK);
    mathLabel('d_z' + (e + 1), c, SY.logit + 12, 11, 'middle', S.logit.g, INK);
    S.discard = A(label(c + 29, SY.q + 13, '✕ discard', 'disc', S.g), { opacity: 0 });
    // Inference gauge: normalized entropy with the exit threshold as a tick.
    S.gauge = mk('g', {}, S.g);
    S.gaugeA = A(S.gauge, { opacity: 0 });
    mk('rect', { x: c - GAUGE_W / 2, y: GAUGE_Y, width: GAUGE_W, height: 8, rx: 2, fill: '#e7ebf2' }, S.gauge);
    S.fill = A(mk('rect', { x: c - GAUGE_W / 2, y: GAUGE_Y, width: 0, height: 8, rx: 2 }, S.gauge), { width: 0, fill: C.gauge });
    var tx = c - GAUGE_W / 2 + TAU[e] * GAUGE_W;
    mk('line', { x1: tx, y1: GAUGE_Y - 4, x2: tx, y2: GAUGE_Y + 12, stroke: C.ink, 'stroke-width': 1.5 }, S.gauge);
    S.val = A(mathSlot(c, GAUGE_Y + 24, 9.5, S.gauge, MUTED), { opacity: 0, math: '' });
    S.dec = A(label(c, GAUGE_Y + 40, '', 'dec', S.gauge), { opacity: 0, text: '', fill: C.no });
    S.ring = A(mk('rect', { x: c - 34, y: SY.q - 7, width: 68, height: GAUGE_Y + 48 - (SY.q - 7), rx: 10, fill: 'none',
      stroke: C.ok, 'stroke-width': 2.4, opacity: 0 }, S.g), { opacity: 0 });
    stacks.push(S);
  }

  // Stop-gradient markers on the key/value interface.
  var stopA = [null];
  for (i = 1; i <= 10; i++) {
    var sg = mk('g', { transform: 'translate(' + cx(i) + ',188)' });
    mk('circle', { r: 6.5, fill: '#ffffff', stroke: C.stop, 'stroke-width': 1.6 }, sg);
    mk('line', { x1: -4.2, y1: 4.2, x2: 4.2, y2: -4.2, stroke: C.stop, 'stroke-width': 1.6 }, sg);
    stopA.push(A(sg, { opacity: 0 }));
  }

  // Label and losses.
  var gLbl = mk('g', {});
  var lblA = A(gLbl, { opacity: 1 });
  var lblB = box(LBL, 'neu', gLbl);
  label(LBL.x + LBL.w / 2 + 9, LBL_Y + 4, 'Label', 'lbl base anchor-end', lblB.g);
  mathLabel('d_y', LBL.x + LBL.w / 2 + 12, LBL_Y + 4, 11, 'start', lblB.g, INK, 'base');

  var gS1 = mk('g', {});
  var lossS1A = A(gS1, { opacity: 0 });
  mk('path', { d: 'M' + (LBL.x + LBL.w) + ',' + LBL_Y + ' H' + LOSS_X + ' V' + (FL.y + FL.h), 'class': 'loss-line s1' }, gS1);
  mathLabel('d_ceF', LOSS_X - 6, 205, 11, 'end', gS1, '#0b7f9e');

  var gS2 = mk('g', {});
  var lossS2A = A(gS2, { opacity: 0 });
  mk('path', { d: 'M' + LOSS_X + ',' + (FL.y + FL.h) + ' V' + BUS_Y + ' H' + (cx(EXITS[0]) + 12), 'class': 'loss-line s2' }, gS2);
  mk('path', { d: 'M' + (LBL.x + LBL.w / 2) + ',' + (LBL.y + LBL.h) + ' V' + BUS_Y, 'class': 'loss-line s2' }, gS2);
  EXITS.forEach(function (d) {
    mk('path', { d: 'M' + (cx(d) + 12) + ',' + BUS_Y + ' V' + LOGIT_BOTTOM, 'class': 'loss-line s2' }, gS2);
  });
  mathLabel('d_kl', LOSS_X - 6, 205, 11, 'end', gS2, '#b45f16');
  mathLabel('d_ceE', LBL.x + LBL.w / 2 + 6, 448, 11, 'start', gS2, '#b45f16');
  mathLabel('lossE', (BR_X0 + BB_X1) / 2, BUS_Y + 17, 11.5, 'middle', gS2, '#b45f16');

  var noteA = A(label((BR_X0 + BB_X1) / 2, 360, 'The exit branch is attached in Stage II', 'note'), { opacity: 0 });

  // Moving dots stay on top of everything and hide while inside a box.
  var gDots = mk('g', {});
  var fdot = dot(C.ink, 5, gDots);
  var chainDot = dot(C.chain, 4, gDots);
  var kvdots = [null];
  for (i = 1; i <= 10; i++) kvdots.push(dot(C.kv, 3.8, gDots));
  var qdots = QCOL.map(function (col) { return dot(col, 4.5, gDots); });
  var s1dot = dot(C.s1, 5, gDots);
  var s2dots = EXITS.map(function () { return dot(C.s2, 4.5, gDots); });

  // ---------------------------------------------------------------- timeline engine
  function TL() { this.tracks = {}; this.list = []; this.statics = []; this.caps = []; this.T = 0; this.starts = null; }
  TL.prototype.k = function (o, p, t, v, linear) {
    var key = o.id + '|' + p;
    var tr = this.tracks[key];
    if (!tr) { tr = this.tracks[key] = { o: o, p: p, kf: [], lin: !!linear, last: null }; this.list.push(tr); }
    tr.kf.push([t, v, tr.kf.length]);
  };
  TL.prototype.fade = function (o, t0, t1, v0, v1) { this.k(o, 'opacity', t0, v0); this.k(o, 'opacity', t1, v1); };
  TL.prototype.set = function (o, p, v) { this.statics.push([o, p, v]); };
  TL.prototype.cap = function (t, html) { this.caps.push({ t: t, html: html }); };
  TL.prototype.done = function () {
    this.list.forEach(function (tr) { tr.kf.sort(function (a, b) { return a[0] - b[0] || a[2] - b[2]; }); });
    this.caps.sort(function (a, b) { return a.t - b.t; });
  };

  function value(tr, t) {
    var kf = tr.kf, n = kf.length;
    if (t <= kf[0][0]) return kf[0][1];
    if (t >= kf[n - 1][0]) return kf[n - 1][1];
    var lo = 0, hi = n - 1;
    while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (kf[mid][0] <= t) lo = mid; else hi = mid; }
    var a = kf[lo], b = kf[hi];
    var u = (t - a[0]) / (b[0] - a[0]);
    if (!tr.lin) u = u * u * (3 - 2 * u);
    return a[1] + (b[1] - a[1]) * u;
  }

  function glow(tl, b, name, color, t, dur, rest) {
    var o = overlay(b, name, color);
    var hold = Math.max(dur, 0.14);
    tl.k(o, 'opacity', t, 0);
    tl.k(o, 'opacity', t + 0.12, 1);
    tl.k(o, 'opacity', t + hold, 1);
    tl.k(o, 'opacity', t + hold + 0.35, rest == null ? 0.32 : rest);
  }

  function move(tl, d, pts, t0, t1) {
    var L = 0, acc = [0];
    for (var k = 1; k < pts.length; k++) {
      L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]);
      acc.push(L);
    }
    for (k = 0; k < pts.length; k++) {
      var tt = t0 + (L ? acc[k] / L : 0) * (t1 - t0);
      tl.k(d, 'cx', tt, pts[k][0], true);
      tl.k(d, 'cy', tt, pts[k][1], true);
    }
    tl.k(d, 'op', t0 - 0.002, 0, true);
    tl.k(d, 'op', t0, 1, true);
    tl.k(d, 'op', t1, 1, true);
    tl.k(d, 'op', t1 + 0.002, 0, true);
  }

  // ---------------------------------------------------------------- shared choreography
  function readout(tl, e, t) {
    var S = stacks[e], c = cx(EXITS[e]), y0 = RY + RH;
    [S.q, S.ffn, S.head, S.logit].forEach(function (b) {
      move(tl, qdots[e], [[c, y0 + 1], [c, b.r.y - 1]], t, t + 0.09);
      t += 0.09;
      glow(tl, b, 'fwd', C.fwd, t, 0.16);
      t += 0.18;
      y0 = b.r.y + b.r.h;
    });
    return t + 0.05;
  }

  function decide(tl, e, t, s) {
    var S = stacks[e], H = s.H[e], tau = TAU[e], ok = H <= tau, d = EXITS[e];
    tl.set(S.fill, 'fill', ok ? C.ok : C.gauge);
    tl.set(S.val, 'math', 'g_' + (e + 1) + '_' + H.toFixed(2));
    tl.set(S.dec, 'text', ok ? 'exit ✓' : 'continue →');
    tl.set(S.dec, 'fill', ok ? C.ok : C.no);
    tl.k(S.fill, 'width', t, 0);
    tl.k(S.fill, 'width', t + 0.55, H * GAUGE_W);
    tl.fade(S.val, t + 0.3, t + 0.55, 0, 1);
    tl.fade(S.dec, t + 0.6, t + 0.8, 0, 1);
    var rule = M('dec_' + (e + 1) + '_' + H.toFixed(2), 'H' + (e + 1) + ' = ' + H.toFixed(2) + (ok ? ' ≤ ' : ' > ') + 'τ' + (e + 1) + ' = ' + tau.toFixed(2));
    tl.cap(t, ok
      ? '<b>Exit @' + d + ':</b> ' + rule + '. Confident, so inference stops here and blocks ' + (d + 1) + '–12 are never computed.'
      : '<b>Exit @' + d + ':</b> ' + rule + '. Not confident: ' + M('q' + (e + 1)) + ' is discarded and the backbone continues to block ' + (d + 1) + '.');
    t += 1.0;
    if (!ok) return { t: t, exit: false };
    tl.fade(S.ring, t, t + 0.3, 0, 1);
    var t2 = t + 0.25;
    for (var i = d + 1; i <= NB; i++) tl.fade(blocks[i].skip, t2, t2 + 0.5, 0, 0.9);
    for (i = d + 1; i <= 10; i++) tl.fade(readers[i].skip, t2, t2 + 0.5, 0, 0.9);
    tl.fade(fhB.skip, t2, t2 + 0.5, 0, 0.9);
    tl.fade(flB.skip, t2, t2 + 0.5, 0, 0.9);
    for (var k = e + 1; k < 5; k++) tl.fade(stacks[k].A, t2, t2 + 0.5, 1, 0.3);
    return { t: t + 1.1, exit: true };
  }

  // One forward pass. cfg: block, gap, readers, readout, infer (sample), onReadout(e, t), onFinal(t).
  function forward(tl, t, cfg) {
    var info = { starts: [], exited: -1, t: t };
    move(tl, fdot, [[IMG.x + IMG.w + 2, CY], [PATCH.x, CY]], t, t + 0.3);
    t += 0.3;
    glow(tl, patchB, 'fwd', C.fwd, t, 0.3);
    t += 0.38;
    move(tl, fdot, [[PATCH.x + PATCH.w, CY], [bx(1), CY]], t, t + cfg.gap);
    t += cfg.gap;
    for (var i = 1; i <= NB; i++) {
      info.starts.push(t);
      glow(tl, blocks[i], 'fwd', C.fwd, t, cfg.block);
      var next = t + cfg.block;
      if (cfg.readers && i <= 10) {
        var tk = t + 0.12;
        move(tl, kvdots[i], [[cx(i), BY + BH + 3], [cx(i), RY - 3]], tk, tk + 0.25);
        var from = i === 1 ? Q0.x + Q0.w : cx(i - 1) + RW / 2;
        move(tl, chainDot, [[from, CHAIN_Y], [cx(i) - RW / 2, CHAIN_Y]], tk + 0.04, tk + 0.22);
        glow(tl, readers[i], 'fwd', C.fwd, tk + 0.25, 0.22);
        activeQ(i).forEach(function (k) {
          tl.k(sq[i][k], 'opacity', tk + 0.3, 0.25);
          tl.k(sq[i][k], 'opacity', tk + 0.45, 1);
        });
        next = Math.max(next, tk + 0.52);
      }
      t = next;
      var e = EXITS.indexOf(i);
      if (cfg.readout && e >= 0) {
        if (cfg.onReadout) cfg.onReadout(e, t);
        t = readout(tl, e, t);
        if (cfg.infer) {
          var r = decide(tl, e, t, cfg.infer);
          t = r.t;
          if (r.exit) { info.exited = e; info.t = t; return info; }
        }
        tl.fade(stacks[e].discard, t - 0.15, t + 0.15, 0, 1);
      }
      if (i < NB) {
        move(tl, fdot, [[bx(i) + BW, CY], [bx(i + 1), CY]], t, t + cfg.gap);
        t += cfg.gap;
      }
    }
    if (cfg.onFinal) cfg.onFinal(t);
    move(tl, fdot, [[bx(NB) + BW, CY], [FH.x, CY]], t, t + 0.25);
    t += 0.25;
    glow(tl, fhB, 'fwd', C.fwd, t, 0.3);
    t += 0.38;
    move(tl, fdot, [[FH.x + FH.w, CY], [FL.x, CY]], t, t + 0.15);
    t += 0.15;
    glow(tl, flB, 'fwd', C.fwd, t, 0.4, 0.45);
    info.t = t + 0.5;
    return info;
  }

  // ---------------------------------------------------------------- the three modes
  function buildStage1(tl) {
    tl.set(branchA, 'opacity', 0.13);
    tl.set(noteA, 'opacity', 1);
    tl.cap(0, '<b>Stage I · full-depth training.</b> Only the backbone ' + M('theta') + ' and the final head ' + M('omega') + ' are trained. No exit branch is attached yet.');
    var t = 1.5;
    tl.cap(t, '<b>Forward.</b> Patch tokens pass through all 12 blocks, and the final head outputs the logits ' + M('zf') + '.');
    t = forward(tl, t, { block: 0.38, gap: 0.1 }).t + 0.1;
    tl.cap(t, '<b>Loss.</b> The final prediction is compared with the label: ' + M('ceFinal') + '.');
    tl.fade(lossS1A, t, t + 0.5, 0, 1);
    t += 1.5;
    tl.cap(t, '<b>Backward (cyan).</b> Gradients update the final head and every backbone block, so the backbone learns its usual full-depth trajectory.');
    var v = 320, x0 = PATCH.x + PATCH.w / 2;
    var pre = (LOSS_X - (LBL.x + LBL.w)) + (LBL_Y - CY);
    var L = pre + (LOSS_X - x0);
    move(tl, s1dot, [[LBL.x + LBL.w, LBL_Y], [LOSS_X, LBL_Y], [LOSS_X, CY], [x0, CY]], t, t + L / v);
    var tb = t;
    function at(x) { return tb + (pre + LOSS_X - x) / v; }
    glow(tl, flB, 's1', C.s1, at(FL.x + FL.w / 2) - 0.06, 0.22, 0.3);
    glow(tl, fhB, 's1', C.s1, at(FH.x + FH.w / 2) - 0.06, 0.22, 0.3);
    for (var i = NB; i >= 1; i--) glow(tl, blocks[i], 's1', C.s1, at(cx(i)) - 0.06, 0.22, 0.3);
    glow(tl, patchB, 's1', C.s1, at(x0) - 0.12, 0.25, 0.3);
    t += L / v + 0.4;
    tl.cap(t, '<b>Result.</b> A standard ViT with weights ' + M('thetaOmegaStar') + '. Stage II builds on this checkpoint without changing it.');
    tl.T = t + 2.8;
  }

  function backwardStage2(tl, tb) {
    var v = 240, vert = LOGIT_BOTTOM - CHAIN_Y, q0c = Q0.x + Q0.w / 2, tEnd = tb;
    function arrive(e, x) { return tb + (vert + (cx(EXITS[e]) - x)) / v; }
    EXITS.forEach(function (d, e) {
      var c = cx(d), t1 = arrive(e, q0c);
      move(tl, s2dots[e], [[c, LOGIT_BOTTOM], [c, CHAIN_Y], [q0c, CHAIN_Y]], tb, t1);
      tEnd = Math.max(tEnd, t1);
      [stacks[e].logit, stacks[e].head, stacks[e].ffn, stacks[e].q].forEach(function (b) {
        glow(tl, b, 's2', C.s2, tb + (LOGIT_BOTTOM - (b.r.y + b.r.h / 2)) / v - 0.06, 0.2, 0.3);
      });
    });
    // Readers and Q(0) stay lit from the first to the last gradient passing through them.
    function span(b, x, minE) {
      var first = Infinity, last = -Infinity;
      for (var k = minE; k < 5; k++) { var ta = arrive(k, x); first = Math.min(first, ta); last = Math.max(last, ta); }
      var o = overlay(b, 's2', C.s2);
      tl.k(o, 'opacity', first - 0.06, 0);
      tl.k(o, 'opacity', first + 0.08, 1);
      tl.k(o, 'opacity', last + 0.12, 1);
      tl.k(o, 'opacity', last + 0.45, 0.3);
      return first;
    }
    for (var i = 1; i <= 10; i++) {
      var first = span(readers[i], cx(i), Math.ceil(i / 2) - 1);
      tl.fade(stopA[i], first, first + 0.2, 0, 1);
    }
    span(q0B, q0c, 0);
    return tEnd + 0.6;
  }

  function buildStage2(tl) {
    tl.cap(0, '<b>Stage II · exit-branch training.</b> The backbone and final head are frozen at ' + M('thetaOmegaStar') + '. Only the exit branch ' + M('varphi') + ' learns: the queries, cross-attention, the shared FFN and the exit heads.');
    for (var i = 1; i <= NB; i++) tl.fade(blocks[i].lock, 0.35 + i * 0.04, 0.65 + i * 0.04, 0, 1);
    tl.fade(fhB.lock, 0.9, 1.2, 0, 1);
    tl.fade(frozenA, 0.5, 0.9, 0, 1);
    var t = 1.9;
    tl.cap(t, '<b>Read.</b> Each block ' + M('ell') + ' exposes its tokens ' + M('Xl') + ' as keys and values. Every active query reads them with one-way cross-attention and adds the result to its own state. The token stream is never changed.');
    var f = forward(tl, t, {
      block: 0.42, gap: 0.1, readers: true, readout: true,
      onReadout: function (e, te) {
        if (e === 0) tl.cap(te, '<b>Read out, then discard.</b> At block 2, ' + M('q1') + ' goes through the shared FFN and ' + M('head1') + ' to give logits ' + M('z1') + '. It is then dropped from all later readers.');
        if (e === 1) tl.cap(te, '<b>Accumulate across depth.</b> The other queries keep reading and exit at blocks 4, 6, 8 and 10, all through the same shared FFN.');
      },
      onFinal: function (te) { tl.cap(te, '<b>Distillation target.</b> Blocks 11–12 and the frozen final head still run and give ' + M('pf') + '.'); }
    });
    t = f.t;
    tl.fade(teacherA, t - 0.3, t + 0.1, 0, 1);
    t += 0.4;
    tl.cap(t, '<b>Loss per exit.</b> Cross-entropy to the label plus KL to the frozen final prediction: ' + M('lossE') + '.');
    tl.fade(lossS2A, t, t + 0.6, 0, 1);
    t += 2.0;
    tl.cap(t, '<b>Backward (orange).</b> Gradients update the exit heads, the shared FFN, the cross-attention projections and the queries. They stop at the key/value interface (⊘), so the backbone never receives an exit gradient.');
    t = backwardStage2(tl, t);
    tl.cap(t, '<b>Result.</b> The exits are attached to the trained checkpoint, and its full-depth prediction is unchanged.');
    tl.T = t + 2.8;
  }

  function buildInfer(tl) {
    var s = SAMPLES[state.sample];
    tl.set(lblA, 'opacity', 0);
    stacks.forEach(function (S) { tl.set(S.gaugeA, 'opacity', 1); });
    tl.cap(0, '<b>Inference · early exit.</b> Exits are checked in depth order. Exit ' + M('e') + ' stops the computation as soon as its normalized entropy satisfies ' + M('exitRule') + '.');
    var t = 1.7;
    tl.cap(t, '<b>Forward.</b> The ' + s.name + ' goes through the blocks one at a time while the queries read along.');
    var f = forward(tl, t, {
      block: 0.42, gap: 0.1, readers: true, readout: true, infer: s,
      onFinal: function (te) { tl.cap(te, '<b>Final classifier.</b> No exit was confident, so blocks 11–12 and the final head run.'); }
    });
    t = f.t;
    tl.starts = f.starts;
    if (f.exited < 0) {
      tl.fade(finalRingA, t - 0.4, t - 0.1, 0, 1);
      tl.cap(t, '<b>Full depth.</b> All 12 blocks ran for this hard sample. Easy samples stop early; averaged over a dataset, this gives the paper\'s 1.58×–2.57× MAC speed-ups.');
    } else {
      tl.cap(t, '<b>Done after ' + EXITS[f.exited] + ' of 12 blocks.</b> The exit\'s prediction is the answer. Averaged over a dataset, early exits give the paper\'s 1.58×–2.57× MAC speed-ups.');
    }
    tl.T = t + 3.2;
  }

  var BUILDERS = { stage1: buildStage1, stage2: buildStage2, infer: buildInfer };

  // ---------------------------------------------------------------- rendering
  function resetAll() {
    anims.forEach(function (o) { Object.keys(o.defaults).forEach(function (p) { o.apply(p, o.defaults[p]); }); });
    dots.forEach(function (d) { d.cx = -50; d.cy = -50; d.op = 0; d.key = null; });
  }

  function flushDots() {
    for (var k = 0; k < dots.length; k++) {
      var d = dots[k], op = d.op;
      if (op > 0.001) {
        for (var j = 0; j < hitBoxes.length; j++) {
          var r = hitBoxes[j];
          if (d.cx > r.x + 1 && d.cx < r.x + r.w - 1 && d.cy > r.y + 1 && d.cy < r.y + r.h - 1) { op = 0; break; }
        }
      }
      var key = d.cx.toFixed(1) + ',' + d.cy.toFixed(1) + ',' + op.toFixed(2);
      if (key !== d.key) {
        d.key = key;
        d.node.setAttribute('cx', d.cx.toFixed(1));
        d.node.setAttribute('cy', d.cy.toFixed(1));
        d.node.setAttribute('opacity', op.toFixed(2));
      }
    }
  }

  var ui = {
    panel: document.getElementById('anim-panel'),
    paper: document.getElementById('paper-panel'),
    view: document.getElementById('method-view'),
    mode: document.getElementById('anim-mode'),
    sample: document.getElementById('anim-sample'),
    play: document.getElementById('anim-play'),
    restart: document.getElementById('anim-restart'),
    scrub: document.getElementById('anim-scrub'),
    ticks: document.getElementById('anim-ticks'),
    speed: document.getElementById('anim-speed'),
    step: document.getElementById('anim-step'),
    cap: document.getElementById('anim-cap'),
    meter: document.getElementById('anim-meter'),
    meterCells: document.getElementById('meter-cells'),
    meterText: document.getElementById('meter-text'),
    legend: document.getElementById('anim-legend')
  };

  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var state = { mode: 'stage1', sample: 'easy', t: 0, playing: false, userPaused: false, visible: false, speed: 1,
    tl: null, last: 0, hold: 0, raf: 0, capIdx: -1, meterN: -1, dragging: false, view: 'anim' };

  for (i = 0; i < NB; i++) ui.meterCells.appendChild(document.createElement('span'));

  function render(t) {
    var tl = state.tl;
    for (var k = 0; k < tl.list.length; k++) {
      var tr = tl.list[k];
      var v = Math.round(value(tr, t) * 1000) / 1000;
      if (v !== tr.last) { tr.last = v; tr.o.apply(tr.p, v); }
    }
    flushDots();
    var idx = 0;
    for (k = 0; k < tl.caps.length; k++) if (tl.caps[k].t <= t + 1e-6) idx = k;
    if (idx !== state.capIdx) {
      state.capIdx = idx;
      ui.cap.innerHTML = tl.caps[idx].html; // captions are this file's own constants
      ui.step.textContent = (idx + 1) + ' / ' + tl.caps.length;
      Array.prototype.forEach.call(ui.ticks.children, function (b, j) { b.classList.toggle('on', j <= idx); });
    }
    if (!state.dragging) ui.scrub.value = t;
    if (tl.starts) {
      var n = 0;
      tl.starts.forEach(function (s0) { if (s0 <= t + 1e-6) n++; });
      if (n !== state.meterN) {
        state.meterN = n;
        Array.prototype.forEach.call(ui.meterCells.children, function (c0, j) { c0.classList.toggle('on', j < n); });
        ui.meterText.textContent = n + ' / ' + NB;
      }
    }
  }

  function build() {
    resetAll();
    var tl = new TL();
    BUILDERS[state.mode](tl);
    tl.done();
    tl.statics.forEach(function (s0) { s0[0].apply(s0[1], s0[2]); });
    state.tl = tl;
    state.hold = 0;
    state.capIdx = -1;
    state.meterN = -1;
    ui.scrub.max = tl.T.toFixed(2);
    ui.ticks.replaceChildren();
    tl.caps.forEach(function (c0, j) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'anim-tick';
      b.style.left = 'calc(8px + (100% - 16px) * ' + (c0.t / tl.T).toFixed(4) + ')';
      b.setAttribute('aria-label', 'Jump to step ' + (j + 1));
      b.addEventListener('click', function () { seek(c0.t + 0.001); });
      ui.ticks.appendChild(b);
    });
    ui.sample.hidden = state.mode !== 'infer';
    ui.meter.hidden = state.mode !== 'infer';
    Array.prototype.forEach.call(ui.legend.querySelectorAll('[data-modes]'), function (n) {
      n.hidden = n.getAttribute('data-modes').split(' ').indexOf(state.mode) < 0;
    });
    state.t = reduceMotion && !state.playing ? tl.T : 0;
    render(state.t);
  }

  function seek(t) {
    state.t = Math.max(0, Math.min(state.tl.T, t));
    state.hold = 0;
    render(state.t);
  }

  var PLAY_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>';
  var PAUSE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" fill="currentColor"/></svg>';
  function syncPlayButton() {
    ui.play.innerHTML = state.playing ? PAUSE_ICON : PLAY_ICON;
    ui.play.setAttribute('aria-label', state.playing ? 'Pause animation' : 'Play animation');
  }

  // Switch mode (and sample) and keep the toggle buttons in sync.
  function setMode(mode, sample) {
    if (sample) state.sample = sample;
    state.mode = mode;
    ui.mode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)); });
    ui.sample.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-sample') === state.sample)); });
    build();
  }

  // When a run ends, playback continues with the next part of the story.
  var TOUR = [['stage1'], ['stage2'], ['infer', 'easy'], ['infer', 'medium'], ['infer', 'hard']];
  function advance() {
    var at = 0;
    TOUR.forEach(function (s0, j) { if (s0[0] === state.mode && (!s0[1] || s0[1] === state.sample)) at = j; });
    var next = TOUR[(at + 1) % TOUR.length];
    setMode(next[0], next[1]);
  }

  // On narrow screens the diagram scrolls sideways; keep the moving signal in view unless the reader scrolls.
  var wrap = svg.parentNode, userScrolledAt = 0;
  ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) {
    wrap.addEventListener(ev, function () { userScrolledAt = Date.now(); }, { passive: true });
  });
  function follow() {
    if (wrap.scrollWidth <= wrap.clientWidth + 4 || Date.now() - userScrolledAt < 4000) return;
    var fx = null;
    for (var k = 0; k < dots.length; k++) if (dots[k].op > 0.5) { fx = dots[k].cx; break; }
    if (fx === null) return;
    var scale = svg.getBoundingClientRect().width / 1280;
    var target = Math.max(0, Math.min(wrap.scrollWidth - wrap.clientWidth, fx * scale - wrap.clientWidth / 2));
    wrap.scrollLeft += (target - wrap.scrollLeft) * 0.08;
  }

  var capBox = ui.cap.parentNode;
  function frame(ts) {
    state.raf = 0;
    if (!state.playing) return;
    var dt = state.last ? Math.min(0.1, (ts - state.last) / 1000) : 0;
    state.last = ts;
    if (state.t >= state.tl.T) {
      state.hold += dt;
      if (state.hold > 2.2) { advance(); state.t = 0; state.hold = 0; }
    } else {
      state.t = Math.min(state.tl.T, state.t + dt * state.speed);
    }
    render(state.t);
    follow();
    state.raf = requestAnimationFrame(frame);
  }
  function play() {
    if (state.playing) return;
    state.playing = true;
    state.last = 0;
    if (state.t >= state.tl.T) state.t = 0;
    capBox.setAttribute('aria-live', 'off'); // no running commentary for screen readers while it plays
    syncPlayButton();
    state.raf = requestAnimationFrame(frame);
  }
  function pause() {
    state.playing = false;
    if (state.raf) cancelAnimationFrame(state.raf);
    state.raf = 0;
    capBox.setAttribute('aria-live', 'polite');
    syncPlayButton();
  }
  function maybeAutoplay() {
    if (!reduceMotion && state.visible && !state.userPaused && state.view === 'anim') play();
  }

  function bindGroup(group, attr, onPick) {
    group.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[' + attr + ']');
      if (!btn) return;
      group.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      onPick(btn.getAttribute(attr));
    });
  }

  bindGroup(ui.mode, 'data-mode', function (m) { setMode(m); maybeAutoplay(); });
  bindGroup(ui.sample, 'data-sample', function (s0) { setMode('infer', s0); maybeAutoplay(); });
  bindGroup(ui.view, 'data-view', function (v) {
    state.view = v;
    ui.panel.hidden = v !== 'anim';
    ui.paper.hidden = v !== 'paper';
    if (v === 'anim') maybeAutoplay(); else pause();
  });

  ui.play.addEventListener('click', function () {
    if (state.playing) { state.userPaused = true; pause(); }
    else { state.userPaused = false; play(); }
  });
  ui.restart.addEventListener('click', function () { seek(0); state.userPaused = false; play(); });
  ui.speed.addEventListener('click', function () {
    state.speed = state.speed === 1 ? 2 : 1;
    ui.speed.textContent = state.speed + '×';
    ui.speed.setAttribute('aria-label', 'Playback speed ' + state.speed + 'x');
  });
  ui.scrub.addEventListener('input', function () { state.dragging = true; seek(parseFloat(ui.scrub.value)); });
  ui.scrub.addEventListener('change', function () { state.dragging = false; });

  if ('IntersectionObserver' in window) {
    new IntersectionObserver(function (entries) {
      state.visible = entries[0].isIntersecting;
      if (state.visible) maybeAutoplay(); else pause();
    }, { threshold: 0.25 }).observe(ui.panel);
  } else {
    state.visible = true;
  }

  build();
  syncPlayButton();
  maybeAutoplay();

  // Small hook for scripted checks and screenshots.
  window.DeclareViTAnim = {
    show: function (mode, sample) { setMode(mode, sample); },
    seek: function (t) { pause(); seek(t); },
    duration: function () { return state.tl.T; },
    captions: function () { return state.tl.caps.map(function (c0) { return c0.t; }); }
  };
})();
