/* SkimPrefill method animation, on the example of the paper's Figure 2 (data: window.SKIM.example, built by tools/build_data.py).
   Three modes: SkimPrefill, the full input, and token-level selection (FlexSelect or SGP). Each mode is a timeline of keyframes,
   and one pure render(t) sets every element from it, so the scrubber can jump to any moment (engine as on the DeclareViT page). */
(function () {
  'use strict';

  var svg = document.getElementById('method-anim');
  if (!svg || !window.SKIM) return;
  var D = window.SKIM, EX = D.example, S = D.setup, T = D.ttft_split, IMGS = D.example_images;
  var NS = 'http://www.w3.org/2000/svg';
  var VB_W = 1280;

  var C = {
    ours: '#2E7D4F', oursSoft: '#e3f0e7', oursMid: '#8cc4a1', flex: '#8E5BA8', sgp: '#B5651D', full: '#222222', ev: '#C0392B',
    ok: '#2E8B57', prep: '#b9c0cc', ink: '#22314d', muted: '#5d6a7b', card: '#f1f2f4', drop: '#c4c8cf', lane: '#f7f9fc', cellOff: '#e6eaf1'
  };
  var MCOLOR = { FlexSelect: C.flex, SGP: C.sgp, 'Full input': C.full, SkimPrefill: C.ours };
  var TARGETS = D.targets;
  var VL = 'Qwen3-VL-32B';

  // ---------------------------------------------------------------- formatting
  function fs(v) { return v.toFixed(2) + ' s'; }
  function fint(v) { return Math.round(v).toLocaleString('en-US'); }
  function q(s) { return '“' + s + '”'; }
  function listJoin(a) { return a.length < 3 ? a.join(' and ') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1]; }

  // ---------------------------------------------------------------- element helpers
  var uid = 0, anims = [], dots = [];
  function mk(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] !== null && attrs[k] !== undefined) n.setAttribute(k, attrs[k]); });
    (parent || svg).appendChild(n);
    return n;
  }
  function txt(x, y, s, cls, parent, extra) {
    var e = Object.assign({}, extra || {});
    // the class may set another anchor or fill; inline style wins over the class
    e.style = (e['text-anchor'] ? 'text-anchor:' + e['text-anchor'] + ';' : '') + (e.fill ? 'fill:' + e.fill + ';' : '') || null;
    var n = mk('text', Object.assign({ x: x, y: y, class: cls }, e), parent);
    n.textContent = s;
    return n;
  }
  function lerpColor(a, b, u) {
    var pa = parseInt(a.slice(1), 16), pb = parseInt(b.slice(1), 16);
    var r = [16, 8, 0].map(function (s) { var x = (pa >> s) & 255, y = (pb >> s) & 255; return Math.round(x + (y - x) * u); });
    return '#' + r.map(function (v) { return v.toString(16).padStart(2, '0'); }).join('');
  }
  // Animatable element: props opacity, tx, ty, s (scale about cx/cy), w, h (grows up from base), x, mix (fill between c0 and c1), text, fill, href.
  function A(node, defaults, opts) {
    var o = { id: ++uid, node: node, defaults: defaults, st: {}, opts: opts || {} };
    o.apply = function (p, v) {
      o.st[p] = v;
      if (p === 'opacity') node.setAttribute('opacity', v);
      else if (p === 'tx' || p === 'ty' || p === 's') {
        var tx = o.st.tx || 0, ty = o.st.ty || 0, s = o.st.s === undefined ? 1 : o.st.s, cx = o.opts.cx || 0, cy = o.opts.cy || 0;
        node.setAttribute('transform', 'translate(' + (tx + cx * (1 - s)).toFixed(2) + ' ' + (ty + cy * (1 - s)).toFixed(2) + ') scale(' + s.toFixed(4) + ')');
      } else if (p === 'w') node.setAttribute('width', Math.max(0, v).toFixed(2));
      else if (p === 'h') { node.setAttribute('height', Math.max(0, v).toFixed(2)); node.setAttribute('y', (o.opts.base - Math.max(0, v)).toFixed(2)); }
      else if (p === 'x') node.setAttribute('x', v.toFixed(2));
      else if (p === 'mix') node.setAttribute('fill', lerpColor(o.opts.c0, o.opts.c1, v));
      else if (p === 'text') node.textContent = v;
      else if (p === 'fill') node.setAttribute('fill', v);
      else if (p === 'href') node.setAttribute('href', v);
      else if (p === 'clock') node.textContent = v.toFixed(2) + ' s';
      else node.setAttribute(p, v);
    };
    anims.push(o);
    return o;
  }
  function dot(color, r) {
    var n = mk('circle', { r: r || 6, fill: color, stroke: '#ffffff', 'stroke-width': 2, opacity: 0 }, dotLayer);
    var d = { node: n, cx: -50, cy: -50, op: 0, key: null, defaults: {} };
    d.apply = function (p, v) { d[p] = v; };
    d.id = ++uid;
    dots.push(d);
    return d;
  }

  // ---------------------------------------------------------------- layout (viewBox units)
  var ROW_A = { y: 64, h: 80 }, SCORE_BASE = 210, SCORE_MAX = 38;
  var LANE_B = { y: 226, h: 92 }, LANE_C = { y: 330, h: 120 }, LANE_D = { y: 462, h: 76 }, ROW_E = { y: 548 };
  var PREF_W = 400;
  var GAP = 7, W_IMG_H = ROW_A.h, W_TXT = 152, W_ELL = 24, W_Q = 150;
  var LEFT = 300, RIGHT = 1236;
  var unitsEx = EX.units;
  var seq = [];   // display order of Figure 2: I1 T46 I3 | T346 | T435 | I52 I55, then the question
  (function () {
    var order = [0, 1, 2, 'e', 3, 'e', 4, 'e', 5, 6, 'q'];
    order.forEach(function (k) {
      if (k === 'e') seq.push({ kind: 'ell', w: W_ELL });
      else if (k === 'q') seq.push({ kind: 'q', w: W_Q });
      else {
        var u = unitsEx[k];
        var w = u.kind === 'image' ? Math.round(W_IMG_H * IMGS[String(u.index)].w / IMGS[String(u.index)].h) : W_TXT;
        seq.push({ kind: u.kind, u: u, w: w });
      }
    });
    var total = seq.reduce(function (a, s) { return a + s.w; }, 0) + GAP * (seq.length - 1);
    var x = (VB_W - total) / 2;
    seq.forEach(function (s) { s.x = x; x += s.w + GAP; });
  })();
  // positions of the kept units in the target's prompt (SkimPrefill): kept units in order, ellipses for the units not shown
  var keptSeq = [];
  (function () {
    var x = 0, prevKept = true, first = true;
    seq.forEach(function (s) {
      if (s.kind === 'ell') return;
      var kept = s.kind === 'q' || s.u.kept;
      if (!kept) { prevKept = false; return; }
      if (!first) { keptSeq.push({ kind: 'ell', x: x, w: W_ELL }); x += W_ELL + GAP; }
      first = false;
      keptSeq.push({ src: s, x: x, w: s.w });
      x += s.w + GAP;
      prevKept = true;
    });
    void prevKept;
    // centre the row in the lane
    var end = x - GAP, shift = (VB_W - end) / 2;
    keptSeq.forEach(function (k) { k.x += shift; });
  })();

  // ---------------------------------------------------------------- static scene
  var defs = mk('defs', {});
  var hatch = mk('pattern', { id: 'anim-hatch', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  mk('rect', { width: 7, height: 7, fill: '#ffffff' }, hatch);
  mk('rect', { width: 2.4, height: 7, fill: '#c9d0db' }, hatch);
  var arrowM = mk('marker', { id: 'anim-arrow', viewBox: '0 0 10 10', refX: 9, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse' }, defs);
  mk('path', { d: 'M0,0 L10,5 L0,10 z', fill: '#9aa3b2' }, arrowM);

  // header
  txt(seq[0].x, 22, 'Input', 't-row', null, { 'text-anchor': 'start' });
  txt(seq[0].x + 52, 22, fint(EX.n_tokens) + ' tokens · ' + EX.n_images + ' images, ' + fint(EX.n_text) + ' paragraphs · 7 of ' + fint(EX.n_images + EX.n_text) + ' units shown, in input order',
    't-sub', null, { 'text-anchor': 'start' });

  // lanes
  function lane(y, h, title, sub) {
    var g = mk('g', {});
    mk('rect', { x: 24, y: y, width: VB_W - 48, height: h, rx: 14, class: 'lane' }, g);
    var t1 = txt(40, y + 28, title, 't-box', g);
    var t2 = txt(40, y + 50, sub || '', 't-box-s', g);
    var t3 = txt(40, y + 70, '', 't-box-s', g);
    return { g: g, title: A(t1, { text: title }), sub: A(t2, { text: sub || '' }), sub2: A(t3, { text: '' }) };
  }
  var laneB = lane(LANE_B.y, LANE_B.h, '', '');
  var laneC = (function () {
    var g = mk('g', {});
    mk('rect', { x: 24, y: LANE_C.y, width: VB_W - 48, height: LANE_C.h, rx: 14, class: 'lane' }, g);
    var t1 = mk('text', { x: 40, y: LANE_C.y + 16, class: 't-box' }, g);
    var a = mk('tspan', {}, t1); a.textContent = 'Prompt of the target';
    var b = mk('tspan', { class: 't-box-s', dx: 12 }, t1);
    var c = mk('tspan', { class: 't-box-s', dx: 8 }, t1);
    return { g: g, title: A(a, { text: 'Prompt of the target' }), sub: A(b, { text: '' }), sub2: A(c, { text: '' }) };
  })();
  var laneD = lane(LANE_D.y, LANE_D.h, 'Target · ' + VL, 'SGLang, unchanged');

  // unit cards in row A (and their copies that move into the target's prompt)
  var units = [];   // per seq item: { g (A), parts... }
  function wrapTokens(tokens, maxChars) {
    var lines = [[]], len = 0;
    tokens.forEach(function (t, i) {
      var w = t.text.length;
      if (len + w > maxChars && lines[lines.length - 1].length) { lines.push([]); len = 0; }
      lines[lines.length - 1].push({ text: lines[lines.length - 1].length ? t.text : t.text.replace(/^\s+/, ''), i: i, mask: t.mask });
      len += w;
    });
    return lines;
  }
  function drawUnit(s, parent, withMasks) {
    var g = mk('g', {}, parent);
    var out = { g: g, s: s, toks: [], imgs: {} };
    var x = s.x, y = ROW_A.y;
    if (s.kind === 'image') {
      var im = IMGS[String(s.u.index)];
      out.imgs.full = A(mk('image', { x: x, y: y, width: s.w, height: ROW_A.h, href: im.full, preserveAspectRatio: 'xMidYMid slice' }, g), { opacity: 1 });
      if (withMasks) {
        out.imgs.flex = A(mk('image', { x: x, y: y, width: s.w, height: ROW_A.h, href: im.flex, opacity: 0 }, g), { opacity: 0 });
        out.imgs.sgp = A(mk('image', { x: x, y: y, width: s.w, height: ROW_A.h, href: im.sgp, opacity: 0 }, g), { opacity: 0 });
      }
      mk('rect', { x: x, y: y, width: s.w, height: ROW_A.h, fill: 'none', stroke: '#c4c4c4', 'stroke-width': 1 }, g);
    } else if (s.kind === 'text') {
      mk('rect', { x: x, y: y, width: s.w, height: ROW_A.h, rx: 6, class: 'card' }, g);
      var u = s.u, toks = [{ text: '… ', mask: null }].concat(u.evidence.map(function (t, i) { return { text: t, i: i }; }));
      var lines = wrapTokens(toks, 21);
      var y0 = y + ROW_A.h / 2 - (lines.length - 1) * 8.5;
      lines.forEach(function (line, li) {
        var t = mk('text', { x: x + 9, y: y0 + li * 17, class: 't-unit' }, g);
        line.forEach(function (tk) {
          var ts = mk('tspan', {}, t);
          ts.textContent = tk.text;
          if (tk.i !== undefined && toks[tk.i] && toks[tk.i].i !== undefined) {
            var k = toks[tk.i].i;
            out.toks.push({ k: k, node: A(ts, { mix: 0 }, { c0: '#22314d', c1: C.drop }), flex: u.flex[k], sgp: u.sgp[k] });
          }
        });
      });
    } else if (s.kind === 'q') {
      mk('rect', { x: x, y: y, width: s.w, height: ROW_A.h, rx: 6, fill: '#ffffff', stroke: '#9aa3b2', 'stroke-width': 1.2 }, g);
      txt(x + 10, y + 18, 'Question', 't-box-s', g);
      var words = EX.question.split(' '), l1 = [], l2 = [];
      words.forEach(function (w) { (l1.join(' ').length + w.length < 17 ? l1 : l2).push(w); });
      txt(x + 10, y + 42, '“' + l1.join(' '), 't-q', g);
      txt(x + 10, y + 62, l2.join(' ') + '”', 't-q', g);
    } else {
      txt(x + s.w / 2, y + ROW_A.h / 2, '…', 't-ell', g);
    }
    return out;
  }
  var unitLayer = mk('g', {});
  seq.forEach(function (s) {
    var u = drawUnit(s, unitLayer, true);
    u.A = A(u.g, { opacity: 1, tx: 0, ty: 0 });
    units.push(u);
  });
  // half-resolution: image cards shrink about their centre, a badge appears
  units.forEach(function (u) {
    if (u.s.kind !== 'image') return;
    var cx = u.s.x + u.s.w / 2, cy = ROW_A.y + ROW_A.h / 2;
    var inner = mk('g', {}, u.g);
    Array.prototype.slice.call(u.g.childNodes).forEach(function (n) { if (n !== inner) inner.appendChild(n); });
    u.scale = A(inner, { s: 1 }, { cx: cx, cy: cy });
    var b = mk('g', { opacity: 0 }, u.g);
    mk('rect', { x: u.s.x + 4, y: ROW_A.y + 4, width: 26, height: 20, rx: 5, fill: '#22314d' }, b);
    txt(u.s.x + 17, ROW_A.y + 14.5, '½', 't-half', b);
    u.half = A(b, { opacity: 0 });
  });
  // evidence frames and kept frames
  var evFrames = [], keptFrames = [];
  units.forEach(function (u) {
    if (u.s.kind === 'text') evFrames.push(A(mk('rect', { x: u.s.x - 2, y: ROW_A.y - 2, width: u.s.w + 4, height: ROW_A.h + 4, rx: 7, fill: 'none', stroke: C.ev, 'stroke-width': 2, opacity: 0 }), { opacity: 0 }));
    if ((u.s.kind === 'text' || u.s.kind === 'image') && u.s.u.kept) {
      keptFrames.push(A(mk('rect', { x: u.s.x - 5, y: ROW_A.y - 5, width: u.s.w + 10, height: ROW_A.h + 10, rx: 9, fill: 'none', stroke: C.ours, 'stroke-width': 2.4, 'stroke-dasharray': '7 4', opacity: 0 }), { opacity: 0 }));
    }
  });
  var evLabel = A(txt(units[1].s.x, ROW_A.y - 16, 'evidence: three sentences', 't-sub', null, { fill: C.ev, opacity: 0, 'font-weight': 700 }), { opacity: 0 });

  // unit scores (head h of layer l), bars under every unit
  var scoreBars = [], scoreLabels = [];
  var maxScore = Math.max.apply(null, unitsEx.map(function (u) { return u.score; }));
  units.forEach(function (u) {
    if (u.s.kind !== 'text' && u.s.kind !== 'image') return;
    var cx = u.s.x + u.s.w / 2;
    var bar = mk('rect', { x: cx - 10, y: SCORE_BASE, width: 20, height: 0, rx: 2, fill: C.ours }, null);
    scoreBars.push({ A: A(bar, { h: 0 }, { base: SCORE_BASE }), h: Math.max(1.5, SCORE_MAX * u.s.u.score / maxScore), u: u });
    scoreLabels.push(A(txt(cx, SCORE_BASE - Math.max(1.5, SCORE_MAX * u.s.u.score / maxScore) - 10, u.s.u.score.toFixed(2), 't-score', null, { opacity: 0 }), { opacity: 0 }));
  });
  var scoreAxis = A(mk('line', { x1: seq[0].x, x2: seq[seq.length - 2].x + seq[seq.length - 2].w, y1: SCORE_BASE, y2: SCORE_BASE, stroke: '#c9d0db', 'stroke-width': 1, opacity: 0 }), { opacity: 0 });
  var scoreTitle = A(txt(seq[seq.length - 1].x + W_Q / 2, SCORE_BASE - 12, 'unit score', 't-cap', null, { opacity: 0 }), { opacity: 0 });
  var scoreTitle2 = A(txt(seq[seq.length - 1].x + W_Q / 2, SCORE_BASE + 4, 'head ' + S.head + ', layer ' + S.layer, 't-cap', null, { opacity: 0 }), { opacity: 0 });
  // attention of the question to each unit: arcs from the question card
  var arcs = [];
  (function () {
    var qs = seq[seq.length - 1], qx = qs.x + 20, qy = ROW_A.y + ROW_A.h;
    units.forEach(function (u) {
      if (u.s.kind !== 'text' && u.s.kind !== 'image') return;
      var cx = u.s.x + u.s.w / 2, mid = (qx + cx) / 2;
      var w = 1 + 7 * u.s.u.score / maxScore;
      arcs.push(A(mk('path', { d: 'M' + qx + ',' + (qy + 2) + ' Q' + mid + ',' + (qy + 80) + ' ' + cx + ',' + (qy + 2), fill: 'none', stroke: C.ours, 'stroke-width': w.toFixed(1), 'stroke-opacity': 0.55, opacity: 0 }), { opacity: 0 }));
    });
  })();

  // lane B: three layer stacks (selector, target up to its reference layer, SGP's small model)
  function cellStack(n, kindOf, label) {
    var g = mk('g', { opacity: 0 });
    var w = (RIGHT - 200 - LEFT) / n, cells = [];
    for (var i = 0; i < n; i++) {
      var x = LEFT + i * w, k = kindOf(i);
      var r = mk('rect', { x: x + 0.8, y: LANE_B.y + 22, width: Math.max(2, w - 1.6), height: 34, rx: Math.min(4, w / 4), class: 'cell', fill: C.cellOff }, g);
      cells.push({ A: A(r, { fill: C.cellOff }), k: k, x: x, w: w });
    }
    var hatchR = A(mk('rect', { x: LEFT, y: LANE_B.y + 22, width: 0, height: 34, fill: 'url(#anim-hatch)', opacity: 0.9 }, g), { x: LEFT, w: 0 });
    var lab = label(g, w);
    return { g: A(g, { opacity: 0 }), cells: cells, hatch: hatchR, n: n, w: w, lab: lab };
  }
  var attnLayers = D.calib_heads.map(function (r) { return r.layer; });
  var selStack = cellStack(S.selector_total_layers, function (i) { return attnLayers.indexOf(i) >= 0 ? 'attn' : 'lin'; }, function (g, w) {
    var o = {};
    [0, S.layer, S.selector_total_layers - 1].forEach(function (i) { txt(LEFT + (i + 0.5) * w, LANE_B.y + 70, 'L' + i, 't-layer', g); });
    o.head = A(txt(LEFT + (S.layer + 0.5) * w, LANE_B.y + 12, 'head ' + S.head, 't-score', g, { opacity: 0 }), { opacity: 0 });
    o.notRun = A(txt(LEFT + (S.layer + 1 + (S.selector_total_layers - S.layer - 1) / 2) * w, LANE_B.y + 39, 'layers ' + (S.layer + 1) + '–' + (S.selector_total_layers - 1) + ' not run', 't-cap', g, { opacity: 0 }), { opacity: 0 });
    return o;
  });
  var tgtStack = cellStack(S.vl32_layers, function () { return 'tgt'; }, function (g, w) {
    var o = {};
    [0, S.vl32_layers - 1].forEach(function (i) { txt(LEFT + (i + 0.5) * w, LANE_B.y + 70, 'L' + i, 't-layer', g); });
    o.notRun = A(txt(LEFT + (S.flex_layers + (S.vl32_layers - S.flex_layers) / 2) * w, LANE_B.y + 39, 'not run', 't-cap', g, { opacity: 0 }), { opacity: 0 });
    return o;
  });
  // Qwen3-VL-2B (SGP's small model for Qwen3-VL-32B) runs all its layers; the count is the one Figure 1 prints
  var sgpLayers = window.SKIM.finding.models.filter(function (m) { return m.name === 'Qwen3-VL-2B'; })[0].layers;
  var smallStack = cellStack(sgpLayers, function () { return 'small'; }, function (g, w) {
    var o = {};
    [0, sgpLayers - 1].forEach(function (i) { txt(LEFT + (i + 0.5) * w, LANE_B.y + 70, 'L' + i, 't-layer', g); });
    o.gen = A(txt(RIGHT - 190, LANE_B.y + 39, '', 't-cap', g, { opacity: 0, 'text-anchor': 'start' }), { opacity: 0, text: '' });
    return o;
  });
  // budget meter (SkimPrefill) at the right end of lane B
  var meterG = mk('g', { opacity: 0 });
  var MW = 170;
  txt(RIGHT - MW, LANE_B.y + 16, S.budget_pct + '% budget', 't-cap', meterG, { 'text-anchor': 'start' });
  mk('rect', { x: RIGHT - MW, y: LANE_B.y + 30, width: MW, height: 14, rx: 4, fill: C.cellOff }, meterG);
  var meterFill = A(mk('rect', { x: RIGHT - MW, y: LANE_B.y + 30, width: 0, height: 14, rx: 4, fill: C.ours }, meterG), { w: 0 });
  var meterText = A(txt(RIGHT - MW, LANE_B.y + 60, '', 't-cap', meterG, { 'text-anchor': 'start' }), { text: '' });
  var meterText2 = A(txt(RIGHT - MW, LANE_B.y + 78, '', 't-cap', meterG, { 'text-anchor': 'start' }), { text: '' });
  var meter = A(meterG, { opacity: 0 });

  // copies of the units that move into the target's prompt (lane C)
  var copies = [];
  var copyLayer = mk('g', {});
  seq.forEach(function (s, i) {
    var u = drawUnit(s, copyLayer, true);
    u.A = A(u.g, { opacity: 0, tx: 0, ty: 0 });
    u.idx = i;
    copies.push(u);
  });
  var keptEll = keptSeq.filter(function (k) { return k.kind === 'ell'; }).map(function (k) {
    return A(txt(k.x + W_ELL / 2, LANE_C.y + 28 + ROW_A.h / 2, '…', 't-ell', null, { opacity: 0 }), { opacity: 0 });
  });
  var DY_C = LANE_C.y + 28 - ROW_A.y;   // vertical move of a copy from row A into lane C

  // lane D: prefill progress, answers
  mk('rect', { x: LEFT, y: LANE_D.y + 26, width: PREF_W, height: 16, rx: 4, fill: C.cellOff });
  var prefillFill = A(mk('rect', { x: LEFT, y: LANE_D.y + 26, width: 0, height: 16, rx: 4, fill: C.ours }), { w: 0, fill: C.ours });
  var prefillText = A(txt(LEFT, LANE_D.y + 60, '', 't-cap', null, { 'text-anchor': 'start' }), { text: '' });
  var ansX = LEFT + PREF_W + 30;
  var answerG = mk('g', { opacity: 0 });
  txt(ansX, LANE_D.y + 20, 'Answer', 't-cap', answerG, { 'text-anchor': 'start' });
  var answerText = A(txt(ansX, LANE_D.y + 44, '', 't-ans', answerG, { 'text-anchor': 'start' }), { text: '' });
  var answer = A(answerG, { opacity: 0 });
  var markG = mk('g', { opacity: 0 });
  var marks = TARGETS.map(function (t, i) {
    var x = RIGHT - 250 + i * 100;
    txt(x, LANE_D.y + 16, t, 't-layer', markG);
    return A(txt(x, LANE_D.y + 46, '', 't-mark', markG), { text: '', fill: C.ok });
  });
  var markA = A(markG, { opacity: 0 });

  // row E: time to first token, to scale
  var TMAX = 20, TX = function (s) { return LEFT + (RIGHT - LEFT) * s / TMAX; };
  txt(40, ROW_E.y + 22, 'Time to first token', 't-box');
  txt(40, ROW_E.y + 44, VL + ', mean of ' + S.n_timing + ' questions', 't-box-s');
  mk('rect', { x: LEFT, y: ROW_E.y + 12, width: RIGHT - LEFT, height: 22, rx: 4, fill: '#f1f3f7' });
  for (var s5 = 0; s5 <= TMAX; s5 += 5) {
    mk('line', { x1: TX(s5), x2: TX(s5), y1: ROW_E.y + 36, y2: ROW_E.y + 41, stroke: '#9aa3b2' });
    txt(TX(s5), ROW_E.y + 52, s5 + ' s', 't-tick');
  }
  var segPrep = A(mk('rect', { x: LEFT, y: ROW_E.y + 12, width: 0, height: 22, fill: C.prep }), { w: 0 });
  var segSel = A(mk('rect', { x: LEFT, y: ROW_E.y + 12, width: 0, height: 22, fill: C.oursMid }), { w: 0, x: LEFT, fill: C.oursMid });
  var segPre = A(mk('rect', { x: LEFT, y: ROW_E.y + 12, width: 0, height: 22, fill: C.ours }), { w: 0, x: LEFT, fill: C.ours });
  var clock = A(txt(LEFT, ROW_E.y + 23, '', 't-time', null, { 'text-anchor': 'start', opacity: 0 }), { x: LEFT, clock: 0, opacity: 0 });
  // reference marks: the full input and SkimPrefill
  function refMark(sec, label, color) {
    var g = mk('g', { opacity: 0 });
    mk('line', { x1: TX(sec), x2: TX(sec), y1: ROW_E.y + 6, y2: ROW_E.y + 40, stroke: color, 'stroke-width': 2, 'stroke-dasharray': '4 3' }, g);
    txt(TX(sec), ROW_E.y + 72, label, 't-cap', g, { fill: color });
    return A(g, { opacity: 0 });
  }
  var refFull = refMark(T['Full input'].total, 'full input ' + fs(T['Full input'].total), C.full);
  var refSkim = refMark(T.SkimPrefill.total, 'SkimPrefill ' + fs(T.SkimPrefill.total), C.ours);

  var dotLayer = mk('g', {});
  var fdot = dot(C.ours, 6);

  // ---------------------------------------------------------------- timeline engine
  function TL() { this.tracks = {}; this.list = []; this.statics = []; this.caps = []; this.T = 0; }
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
    if (typeof a[1] !== 'number') return a[1];
    var u = (t - a[0]) / (b[0] - a[0]);
    if (!tr.lin) u = u * u * (3 - 2 * u);
    return a[1] + (b[1] - a[1]) * u;
  }
  function move(tl, d, pts, t0, t1) {
    var L = 0, acc = [0];
    for (var k = 1; k < pts.length; k++) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); acc.push(L); }
    for (k = 0; k < pts.length; k++) {
      var tt = t0 + (L ? acc[k] / L : 0) * (t1 - t0);
      tl.k(d, 'cx', tt, pts[k][0], true);
      tl.k(d, 'cy', tt, pts[k][1], true);
    }
    tl.k(d, 'op', t0 - 0.002, 0, true); tl.k(d, 'op', t0, 1, true); tl.k(d, 'op', t1, 1, true); tl.k(d, 'op', t1 + 0.002, 0, true);
  }

  // ---------------------------------------------------------------- shared choreography
  function intro(tl) {
    tl.cap(0, '<b>Input.</b> A needle question from MMLongBench: ' + fint(EX.n_tokens) + ' tokens in ' + EX.n_images + ' images and ' + fint(EX.n_text) +
      ' paragraphs. The answer needs three sentences in three paragraphs (red frames): ' + q(EX.units.filter(function (u) { return u.evidence; }).map(function (u) { return u.evidence.join('').trim(); }).join(' ')) + '.');
    evFrames.forEach(function (f) { tl.fade(f, 0.4, 1.0, 0, 1); });
    tl.fade(evLabel, 0.4, 1.0, 0, 1);
  }
  function timeBar(tl, m, w) {
    // w: animation windows {prep: [t0, t1], sel: [t0, t1] or null, pre: [t0, t1]}; segment widths to scale
    var v = T[m];
    var wp = TX(v.prep) - LEFT, ws = TX(v.prep + v.select) - TX(v.prep), wf = TX(v.total) - TX(v.prep + v.select);
    var sel = w.sel || [w.prep[1], w.prep[1]];
    tl.k(segPrep, 'w', w.prep[0], 0, true); tl.k(segPrep, 'w', w.prep[1], wp, true);
    tl.set(segSel, 'x', LEFT + wp); tl.k(segSel, 'w', sel[0], 0, true); tl.k(segSel, 'w', sel[1], ws, true);
    tl.set(segPre, 'x', LEFT + wp + ws); tl.k(segPre, 'w', w.pre[0], 0, true); tl.k(segPre, 'w', w.pre[1], wf, true);
    // the clock follows the end of the bar and counts up with it
    tl.fade(clock, w.prep[0], w.prep[0] + 0.2, 0, 1);
    [[w.prep[0], 0, 0], [w.prep[1], v.prep, wp], [sel[0], v.prep, wp], [sel[1], v.prep + v.select, wp + ws], [w.pre[0], v.prep + v.select, wp + ws], [w.pre[1], v.total, wp + ws + wf]]
      .forEach(function (k) { tl.k(clock, 'clock', k[0], k[1], true); tl.k(clock, 'x', k[0], LEFT + k[2] + 8, true); });
  }
  function showAnswers(tl, m, t) {
    TARGETS.forEach(function (tg, i) {
      var o = EX.outcomes[m][tg];
      tl.set(marks[i], 'text', o.ok ? '✓' : '✗');
      tl.set(marks[i], 'fill', o.ok ? C.ok : C.ev);
    });
    tl.set(answerText, 'text', VL + ': ' + q(EX.outcomes[m][VL].answer));
    tl.fade(answer, t, t + 0.5, 0, 1);
    tl.fade(markA, t + 0.3, t + 0.8, 0, 1);
  }
  function answerCaption(m) {
    var right = [], wrong = [];
    TARGETS.forEach(function (tg) { (EX.outcomes[m][tg].ok ? right : wrong).push(tg); });
    if (!wrong.length) return 'every target answers ' + q(EX.answer.toLowerCase()) + ' from the same kept units.';
    return listJoin(right) + (right.length > 1 ? ' answer ' : ' answers ') + q(EX.answer.toLowerCase()) + '; ' + listJoin(wrong) + (wrong.length > 1 ? ' answer' : ' answers') + ' wrongly.';
  }
  function moveCopies(tl, which, t0, t1, mapX) {
    copies.forEach(function (c) {
      if (!which(c)) return;
      tl.set(c.A, 'opacity', 0);
      tl.k(c.A, 'opacity', t0, 0); tl.k(c.A, 'opacity', t0 + 0.15, 1);
      tl.k(c.A, 'tx', t0, 0); tl.k(c.A, 'tx', t1, mapX(c) - c.s.x);
      tl.k(c.A, 'ty', t0, 0); tl.k(c.A, 'ty', t1, DY_C);
    });
  }
  function dropDropped(tl, t0, t1, op) {
    units.forEach(function (u) {
      if ((u.s.kind === 'text' || u.s.kind === 'image') && !u.s.u.kept) tl.fade(u.A, t0, t1, 1, op);
    });
  }
  function layerRun(tl, stack, upto, t0, t1, color, dotColor) {
    // light cells 0..upto-1 one after another, with a dot moving along them
    var dt = (t1 - t0) / upto;
    for (var i = 0; i < upto; i++) {
      var c = stack.cells[i];
      tl.k(c.A, 'fill', t0 + i * dt, C.cellOff);
      tl.k(c.A, 'fill', t0 + (i + 0.6) * dt, typeof color === 'function' ? color(c) : color);
    }
    fdot.node.setAttribute('fill', dotColor);
    move(tl, fdot, [[LEFT + 2, LANE_B.y + 39], [LEFT + stack.w * upto - 2, LANE_B.y + 39]], t0, t1);
  }

  // ---------------------------------------------------------------- the modes
  function buildSkim(tl) {
    tl.set(laneB.title, 'text', 'Selector · Qwen3.5-0.8B');
    tl.set(laneB.sub, 'text', 'reads every token, images at ½ resolution');
    tl.set(laneB.sub2, 'text', S.selector_layers + ' of ' + S.selector_total_layers + ' layers, no training');
    tl.set(laneC.sub, 'text', fint(EX.kept_tokens) + ' tokens · whole units in input order, at consecutive positions');
    tl.set(selStack.g, 'opacity', 1);
    tl.set(meterText, 'text', fint(EX.kept_tokens) + ' of ' + fint(EX.n_tokens) + ' tokens');
    tl.set(meterText2, 'text', EX.kept_images + ' images, ' + EX.kept_text + ' paragraphs');
    tl.set(prefillFill.node, 'fill', C.ours);
    tl.set(segSel, 'fill', C.oursMid); tl.set(segPre, 'fill', C.ours);
    intro(tl);

    var t = 2.4;
    tl.cap(t, '<b>Half resolution.</b> The selector, Qwen3.5-0.8B, reads every image halved in width and height (' + fs(T.SkimPrefill.prep) + ' of preprocessing on ' + VL + ', counted in the time).');
    units.forEach(function (u) { if (u.scale) { tl.k(u.scale, 's', t + 0.2, 1); tl.k(u.scale, 's', t + 1.0, 0.5); tl.fade(u.half, t + 0.6, t + 1.0, 0, 1); } });
    t += 1.9;
    tl.cap(t, '<b>Skim to layer ' + S.layer + '.</b> It runs only layers 0–' + S.layer + ' of its ' + S.selector_total_layers + '; ' + S.gdn_of_run +
      ' of these eight are Gated DeltaNet layers, whose time grows linearly with the input length. Layers ' + (S.layer + 1) + '–' + (S.selector_total_layers - 1) + ' never run.');
    layerRun(tl, selStack, S.selector_layers, t + 0.2, t + 2.0, function (c) { return c.k === 'attn' ? C.ours : C.oursMid; }, C.ours);
    tl.k(selStack.hatch, 'x', t + 2.0, LEFT + selStack.w * S.selector_layers);
    tl.k(selStack.hatch, 'w', t + 2.0, 0); tl.k(selStack.hatch, 'w', t + 2.5, selStack.w * (S.selector_total_layers - S.selector_layers));
    tl.fade(selStack.lab.notRun, t + 2.2, t + 2.6, 0, 1);
    var selStart = t + 0.2;
    t += 3.0;
    tl.cap(t, '<b>Score every unit.</b> In head ' + S.head + ' of layer ' + S.layer + ', the last ' + S.q_tokens + ' prompt tokens attend to the document. A unit\'s score is the attention it receives, ' +
      'averaged over its tokens, so a large image does not win by its size alone. Here the three evidence paragraphs score highest.');
    tl.fade(selStack.lab.head, t, t + 0.3, 0, 1);
    arcs.forEach(function (a) { tl.fade(a, t + 0.2, t + 0.8, 0, 1); tl.fade(a, t + 1.9, t + 2.3, 1, 0); });
    tl.fade(scoreAxis, t + 0.6, t + 0.9, 0, 1); tl.fade(scoreTitle, t + 0.6, t + 0.9, 0, 1); tl.fade(scoreTitle2, t + 0.6, t + 0.9, 0, 1);
    scoreBars.forEach(function (b) { tl.k(b.A, 'h', t + 0.8, 0); tl.k(b.A, 'h', t + 1.6, b.h); });
    scoreLabels.forEach(function (l) { tl.fade(l, t + 1.3, t + 1.8, 0, 1); });
    var selEnd = t + 1.6;
    t += 2.8;
    tl.cap(t, '<b>Fill the budget with whole units.</b> Images and paragraphs are ranked separately and the primary modality gets ' + S.alpha + ' of the budget. ' +
      'Here ' + EX.kept_images + ' images and ' + EX.kept_text + ' paragraphs fill ' + S.budget_pct + '% of the tokens (' + fint(EX.kept_tokens) + ' of ' + fint(EX.n_tokens) + '); the two pictures shown first are dropped.');
    keptFrames.forEach(function (f) { tl.fade(f, t + 0.2, t + 0.7, 0, 1); });
    dropDropped(tl, t + 0.2, t + 0.8, 0.3);
    tl.fade(meter, t + 0.1, t + 0.4, 0, 1);
    tl.k(meterFill, 'w', t + 0.3, 0); tl.k(meterFill, 'w', t + 1.3, MW);
    t += 2.2;
    tl.cap(t, '<b>An ordinary, shorter prompt.</b> The kept units keep their order, now at consecutive positions, and their images go back to full resolution. ' +
      'The target needs no access to the selector, its attention or its cache.');
    units.forEach(function (u) { if (u.scale) { tl.k(u.scale, 's', t + 0.1, 0.5); tl.k(u.scale, 's', t + 0.6, 1); tl.fade(u.half, t + 0.1, t + 0.4, 1, 0); } });
    moveCopies(tl, function (c) { return c.s.kind === 'q' || ((c.s.kind === 'text' || c.s.kind === 'image') && c.s.u.kept); }, t + 0.3, t + 1.5, function (c) {
      return keptSeq.find(function (k) { return k.src === c.s; }).x;
    });
    keptEll.forEach(function (e) { tl.fade(e, t + 1.3, t + 1.6, 0, 1); });
    t += 2.0;
    tl.cap(t, '<b>Prefill.</b> ' + VL + ', in an unchanged SGLang, prefills only the kept units: ' + fs(T.SkimPrefill.prefill) + ' instead of ' + fs(T['Full input'].prefill) + ' for the full input. ' +
      'Selection took ' + fs(T.SkimPrefill.select) + '.');
    tl.k(prefillFill, 'w', t + 0.2, 0); tl.k(prefillFill, 'w', t + 1.0, PREF_W);
    tl.set(prefillText, 'text', 'prefill of ' + fint(EX.kept_tokens) + ' tokens');
    timeBar(tl, 'SkimPrefill', { prep: [2.6, 3.4], sel: [selStart, selEnd], pre: [t + 0.2, t + 1.0] });
    t += 1.6;
    tl.cap(t, '<b>First token after ' + fs(T.SkimPrefill.total) + '</b>, against ' + fs(T['Full input'].total) + ' with the full input. On this question ' + answerCaption('SkimPrefill'));
    showAnswers(tl, 'SkimPrefill', t + 0.1);
    tl.fade(refFull, t + 0.2, t + 0.7, 0, 1);
    tl.T = t + 3.0;
  }

  function buildFull(tl) {
    tl.set(laneB.title, 'text', 'No selection');
    tl.set(laneB.sub, 'text', 'the target prefills every token');
    tl.set(laneC.sub, 'text', fint(EX.n_tokens) + ' tokens · the whole input');
    tl.set(prefillFill.node, 'fill', C.full);
    tl.set(segPre, 'fill', C.full);
    intro(tl);
    var t = 2.2;
    tl.cap(t, '<b>The target reads everything.</b> With no selector, all ' + fint(EX.n_images + EX.n_text) + ' units go into the prompt, after ' + fs(T['Full input'].prep) + ' of image preprocessing.');
    moveCopies(tl, function () { return true; }, t + 0.2, t + 1.4, function (c) { return c.s.x; });
    t += 2.0;
    tl.cap(t, '<b>Prefill of ' + fint(EX.n_tokens) + ' tokens.</b> ' + VL + ' passes every token through all ' + S.vl32_layers + ' layers: ' + fs(T['Full input'].prefill) +
      ' on average over the ' + S.n_timing + ' timing questions. This is most of the wait for the first token.');
    tl.k(prefillFill, 'w', t + 0.2, 0, true); tl.k(prefillFill, 'w', t + 5.4, PREF_W, true);
    tl.set(prefillText, 'text', 'prefill of ' + fint(EX.n_tokens) + ' tokens');
    timeBar(tl, 'Full input', { prep: [2.4, 3.6], sel: null, pre: [t + 0.2, t + 5.4] });
    t += 5.8;
    tl.cap(t, '<b>First token after ' + fs(T['Full input'].total) + '.</b> With the full input, ' + answerCaption('Full input'));
    showAnswers(tl, 'Full input', t + 0.1);
    tl.fade(refSkim, t + 0.2, t + 0.7, 0, 1);
    tl.T = t + 3.0;
  }

  function evidenceDrops(key) {
    // content words of the evidence that a token-level method drops (Qwen3.5-9B masks)
    var stop = ['the', 'is', 'to', 'of', 'book', 'left', '.'];
    var out = [];
    EX.units.forEach(function (u) {
      if (!u.evidence) return;
      u.evidence.forEach(function (tk, k) {
        var w = tk.trim();
        if (!u[key][k] && stop.indexOf(w.toLowerCase()) < 0 && out.indexOf(w) < 0) out.push(w);
      });
    });
    return out;
  }

  function buildToken(tl, m) {
    var key = m === 'FlexSelect' ? 'flex' : 'sgp';
    var color = MCOLOR[m];
    var stack = m === 'FlexSelect' ? tgtStack : smallStack;
    tl.set(stack.g, 'opacity', 1);
    tl.set(prefillFill.node, 'fill', color);
    tl.set(segSel, 'fill', lerpColor(color, '#ffffff', 0.5)); tl.set(segPre, 'fill', color);
    var n = EX.outcomes[m][VL].input_tokens;
    tl.set(laneC.sub, 'text', fint(n) + ' single tokens · at their original positions');
    if (m === 'FlexSelect') {
      tl.set(laneB.title, 'text', 'Scoring inside the target');
      tl.set(laneB.sub, 'text', VL + ', all tokens');
      tl.set(laneB.sub2, 'text', 'runs ' + S.flex_layers + ' of its ' + S.vl32_layers + ' layers');
    } else {
      tl.set(laneB.title, 'text', 'Small model · ' + S.sgp_small[VL]);
      tl.set(laneB.sub, 'text', 'the target\'s family, all tokens');
      tl.set(laneB.sub2, 'text', 'writes an answer first');
      tl.set(stack.lab.gen, 'text', 'then up to ' + S.sgp_answer_tokens + ' tokens');
    }
    intro(tl);
    var t = 2.2;
    if (m === 'FlexSelect') {
      tl.cap(t, '<b>Scoring with the target.</b> FlexSelect runs ' + VL + ' itself over all ' + fint(EX.n_tokens) + ' tokens, up to its reference layer: ' + S.flex_layers + ' of its ' +
        S.vl32_layers + ' layers, ' + fs(T.FlexSelect.select) + '. Each token scores the largest attention it receives there.');
      layerRun(tl, tgtStack, S.flex_layers, t + 0.2, t + 3.8, lerpColor(color, '#ffffff', 0.35), color);
      tl.k(tgtStack.hatch, 'x', t + 3.8, LEFT + tgtStack.w * S.flex_layers);
      tl.k(tgtStack.hatch, 'w', t + 3.8, 0); tl.k(tgtStack.hatch, 'w', t + 4.2, tgtStack.w * (S.vl32_layers - S.flex_layers));
      tl.fade(tgtStack.lab.notRun, t + 3.9, t + 4.3, 0, 1);
    } else {
      tl.cap(t, '<b>A small model answers first.</b> SGP lets ' + S.sgp_small[VL] + ', of the target\'s family, read all ' + fint(EX.n_tokens) + ' tokens and write an answer; ' +
        'its attention, summed over all layers and steps, scores each token: ' + fs(T.SGP.select) + '.');
      layerRun(tl, smallStack, sgpLayers, t + 0.2, t + 2.6, lerpColor(color, '#ffffff', 0.35), color);
      tl.fade(smallStack.lab.gen, t + 2.6, t + 3.0, 0, 1);
    }
    var tSelEnd = t + (m === 'FlexSelect' ? 3.8 : 3.4);
    t += 4.6;
    var drops = evidenceDrops(key);
    tl.cap(t, '<b>Top tokens, not whole units.</b> ' + m + ' keeps the ' + S.budget_pct + '% highest-scoring tokens, spread over most images and paragraphs. ' +
      'It drops words of the evidence, among them ' + listJoin(drops.map(q)) + ' (faded), and most patches of every image (darkened).');
    units.forEach(function (u) {
      if (u.imgs && u.imgs[key]) tl.fade(u.imgs[key], t + 0.2, t + 0.9, 0, 1);
      u.toks.forEach(function (tk) { if (!tk[key]) { tl.k(tk.node, 'mix', t + 0.2, 0); tl.k(tk.node, 'mix', t + 0.9, 1); } });
    });
    copies.forEach(function (c) {
      if (c.imgs && c.imgs[key]) tl.set(c.imgs[key], 'opacity', 1);
      c.toks.forEach(function (tk) { if (!tk[key]) tl.set(tk.node, 'mix', 1); });
    });
    t += 2.4;
    tl.cap(t, '<b>Kept tokens at their original positions.</b> The target reads ' + fint(n) + ' tokens, as many as SkimPrefill keeps on this question, but in fragments of nearly every unit.');
    moveCopies(tl, function () { return true; }, t + 0.2, t + 1.4, function (c) { return c.s.x; });
    t += 2.0;
    tl.cap(t, '<b>Prefill.</b> ' + VL + ' prefills the kept tokens: ' + fs(T[m].prefill) + '. Most of the time went into scoring (' + fs(T[m].select) + ').');
    tl.k(prefillFill, 'w', t + 0.2, 0); tl.k(prefillFill, 'w', t + 1.0, PREF_W);
    tl.set(prefillText, 'text', 'prefill of ' + fint(n) + ' tokens');
    timeBar(tl, m, { prep: [2.4, 2.9], sel: [2.9, tSelEnd], pre: [t + 0.2, t + 1.0] });
    t += 1.6;
    tl.cap(t, '<b>First token after ' + fs(T[m].total) + '</b>, against ' + fs(T.SkimPrefill.total) + ' with SkimPrefill. On this question, with ' + m + ', ' + answerCaption(m));
    showAnswers(tl, m, t + 0.1);
    tl.fade(refSkim, t + 0.2, t + 0.7, 0, 1);
    tl.fade(refFull, t + 0.2, t + 0.7, 0, 1);
    tl.T = t + 3.0;
  }

  var BUILDERS = { skim: buildSkim, full: buildFull, token: function (tl) { buildToken(tl, state.baseline); } };

  // ---------------------------------------------------------------- rendering
  function resetAll() {
    anims.forEach(function (o) { Object.keys(o.defaults).forEach(function (p) { o.apply(p, o.defaults[p]); }); });
    dots.forEach(function (d) { d.cx = -50; d.cy = -50; d.op = 0; d.key = null; });
    [selStack, tgtStack, smallStack].forEach(function (st) {
      st.g.apply('opacity', 0);
      st.cells.forEach(function (c) { c.A.apply('fill', C.cellOff); });
      st.hatch.apply('w', 0);
    });
    [laneB.title, laneB.sub, laneB.sub2, laneC.sub, laneC.sub2].forEach(function (a) { a.apply('text', ''); });
    laneC.title.apply('text', 'Prompt of the target');
  }
  function flushDots() {
    dots.forEach(function (d) {
      var key = d.cx.toFixed(1) + ',' + d.cy.toFixed(1) + ',' + d.op.toFixed(2);
      if (key !== d.key) {
        d.key = key;
        d.node.setAttribute('cx', d.cx.toFixed(1));
        d.node.setAttribute('cy', d.cy.toFixed(1));
        d.node.setAttribute('opacity', d.op.toFixed(2));
      }
    });
  }

  var ui = {
    panel: document.getElementById('anim-panel'),
    paper: document.getElementById('paper-panel'),
    view: document.getElementById('method-view'),
    mode: document.getElementById('anim-mode'),
    baseline: document.getElementById('anim-baseline'),
    play: document.getElementById('anim-play'),
    restart: document.getElementById('anim-restart'),
    scrub: document.getElementById('anim-scrub'),
    ticks: document.getElementById('anim-ticks'),
    speed: document.getElementById('anim-speed'),
    step: document.getElementById('anim-step'),
    cap: document.getElementById('anim-cap'),
    legend: document.getElementById('anim-legend')
  };
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var state = { mode: 'skim', baseline: 'FlexSelect', t: 0, playing: false, userPaused: false, visible: false, speed: 1,
    tl: null, last: 0, hold: 0, raf: 0, capIdx: -1, dragging: false, view: 'anim' };

  function render(t) {
    var tl = state.tl;
    for (var k = 0; k < tl.list.length; k++) {
      var tr = tl.list[k];
      var v = value(tr, t);
      if (typeof v === 'number') v = Math.round(v * 1000) / 1000;
      if (v !== tr.last) { tr.last = v; tr.o.apply(tr.p, v); }
    }
    flushDots();
    var idx = 0;
    for (k = 0; k < tl.caps.length; k++) if (tl.caps[k].t <= t + 1e-6) idx = k;
    if (idx !== state.capIdx) {
      state.capIdx = idx;
      ui.cap.innerHTML = tl.caps[idx].html; // captions are built in this file from the paper's data
      ui.step.textContent = (idx + 1) + ' / ' + tl.caps.length;
      Array.prototype.forEach.call(ui.ticks.children, function (b, j) { b.classList.toggle('on', j <= idx); });
    }
    if (!state.dragging) ui.scrub.value = t;
  }

  function build() {
    resetAll();
    var tl = new TL();
    BUILDERS[state.mode](tl);
    tl.done();
    tl.statics.forEach(function (s0) { s0[0].apply ? s0[0].apply(s0[1], s0[2]) : s0[0].setAttribute(s0[1], s0[2]); });
    // a static whose track also has keyframes must not be overwritten by the static: re-apply the tracks at t
    state.tl = tl;
    state.hold = 0;
    state.capIdx = -1;
    tl.list.forEach(function (tr) { tr.last = null; });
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
    ui.baseline.hidden = state.mode !== 'token';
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
  function setMode(mode, baseline) {
    if (baseline) state.baseline = baseline;
    state.mode = mode;
    ui.mode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)); });
    ui.baseline.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-baseline') === state.baseline)); });
    build();
  }
  // when a run ends, playback continues with the next part of the story
  var TOUR = [['skim'], ['full'], ['token', 'FlexSelect'], ['token', 'SGP']];
  function advance() {
    var at = 0;
    TOUR.forEach(function (s0, j) { if (s0[0] === state.mode && (!s0[1] || s0[1] === state.baseline)) at = j; });
    var next = TOUR[(at + 1) % TOUR.length];
    setMode(next[0], next[1]);
  }
  // on narrow screens the diagram scrolls sideways; keep the moving part in view unless the reader scrolls
  var wrap = svg.parentNode, userScrolledAt = 0;
  ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) { wrap.addEventListener(ev, function () { userScrolledAt = Date.now(); }, { passive: true }); });
  function follow() {
    if (wrap.scrollWidth <= wrap.clientWidth + 4 || Date.now() - userScrolledAt < 4000) return;
    var fx = null;
    if (fdot.op > 0.5) fx = fdot.cx;
    if (fx === null) return;
    var scale = svg.getBoundingClientRect().width / VB_W;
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
    capBox.setAttribute('aria-live', 'off');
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
  function maybeAutoplay() { if (!reduceMotion && state.visible && !state.userPaused && state.view === 'anim') play(); }
  function bindGroup(group, attr, onPick) {
    group.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[' + attr + ']');
      if (!btn) return;
      group.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      onPick(btn.getAttribute(attr));
    });
  }
  bindGroup(ui.mode, 'data-mode', function (m) { setMode(m); maybeAutoplay(); });
  bindGroup(ui.baseline, 'data-baseline', function (b) { setMode('token', b); maybeAutoplay(); });
  bindGroup(ui.view, 'data-view', function (v) {
    state.view = v;
    ui.panel.hidden = v !== 'anim';
    ui.paper.hidden = v !== 'paper';
    if (v === 'anim') maybeAutoplay(); else pause();
  });
  ui.play.addEventListener('click', function () {
    if (state.playing) { state.userPaused = true; pause(); } else { state.userPaused = false; play(); }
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

  // small hook for scripted checks and screenshots
  window.SkimAnim = {
    show: function (mode, baseline) { pause(); setMode(mode, baseline); },
    seek: function (t) { pause(); seek(t); },
    duration: function () { return state.tl.T; },
    captions: function () { return state.tl.caps.map(function (c0) { return c0.t; }); },
    caption: function () { return ui.cap.textContent; }
  };
})();
