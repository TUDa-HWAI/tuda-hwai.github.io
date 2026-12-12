/* FreeLong method animation, on the real step of the paper's method figure (window.FREELONG.example):
   Qwen3-4B with its DFlash drafter, a multi-document question, selection round 6 of the answer.
   Three modes: the original drafter writing one sentence, one FreeLong step in detail, and FreeLong writing the
   same sentence. Each mode is a timeline of keyframes and one pure render(t) sets every element from it, so the
   scrubber can jump to any moment (the engine follows the DeclareViT page). */
(function () {
  'use strict';

  var D = window.FREELONG;
  var svg = document.getElementById('method-anim');
  if (!svg || !D) return;
  var E = D.example, CFG = D.config;
  var NS = 'http://www.w3.org/2000/svg';

  // ---------------------------------------------------------------- layout (viewBox 1280 x 470)
  var N = E.num_tokens, WS = E.ws_len, R = E.R;
  var X0 = 272, X1 = 1252, W0 = 272, W1 = 930;
  var IN_Y = 168, IN_H = 24, BAR_H = 66;
  var WS_Y = 304, WS_H = 24;
  var DR = { x: 992, y: 286, w: 260, h: 54 };
  var CELL_Y = 392, CELL_H = 38, CELL_W = 74, CELL_GAP = 6;
  var K = E.step.drafts.length;
  var CELL_X0 = X1 - (K + 1) * (CELL_W + CELL_GAP) + CELL_GAP;
  function xIn(p) { return X0 + p / N * (X1 - X0); }
  function xWs(p) { return W0 + p / WS * (W1 - W0); }
  var C = { orig: '#3F78B5', fl: '#23996B', flText: '#17704E', kept: '#A9DBC2', need: '#E9A820', recent: '#8D949C',
    drop: '#DADEE3', bar: '#AEB9C7', ink: '#22262B', muted: '#5E656D', tFill: '#E5E7F6', tEnd: '#CBCFEC', tText: '#23264D',
    band: '#e4eefa', bandEdge: '#7fa4cf', no: '#c2410c', dr: '#dbe8f7', drEdge: '#6f9bd1' };
  var CAP = 0.40;  // score bars are cut here, as in the paper's figure (only the first tokens go beyond it)

  function fmt(n) { return n.toLocaleString('en-US'); }
  function tok(n) { return n >= 1024 ? Math.round(n / 1024) + 'K' : String(n); }
  function words(s) { return '“' + s.trim() + '”'; }
  var WORD = ['zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

  // ---------------------------------------------------------------- element helpers
  var uid = 0, anims = [];
  function mk(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); });
    (parent || svg).appendChild(n);
    return n;
  }
  function txt(x, y, s, attrs, parent) {
    var t = mk('text', Object.assign({ x: x, y: y, 'font-size': 14, fill: C.ink }, attrs || {}), parent);
    t.textContent = s;
    return t;
  }
  // Animatable object: defaults are restored whenever a mode is built.
  function A(node, defaults, apply) {
    var o = { id: 'a' + (uid++), node: node, defaults: defaults || {} };
    o.apply = apply || function (p, v) {
      if (p === 'opacity') node.setAttribute('opacity', v);
      else if (p === 'text') node.textContent = v;
      else node.setAttribute(p, v);
    };
    anims.push(o);
    return o;
  }
  function fadeObj(node, start) { return A(node, { opacity: start == null ? 0 : start }); }
  function arrowHead(id, color) {
    var m = mk('marker', { id: id, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 7, markerHeight: 7, orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' }, defs);
    mk('path', { d: 'M0,0 L10,5 L0,10 z', fill: color }, m);
    return 'url(#' + id + ')';
  }

  // ---------------------------------------------------------------- static scene
  var defs = mk('defs');
  var AR = arrowHead('fl-arr', '#3B424A'), AR_G = arrowHead('fl-arr-g', C.fl), AR_B = arrowHead('fl-arr-b', C.orig);

  // Target column.
  var tg = mk('g');
  var TBOX = [['LM Head', 22], ['Layer 35', 60], ['⋮', 94], ['Layer ' + CFG.layer, 116], ['⋮', 168], ['Layer 0', 190], ['Embedding', 228]];
  var layerBox = null;
  TBOX.forEach(function (b) {
    if (b[0] === '⋮') { txt(110, b[1] + 6, '⋮', { 'text-anchor': 'middle', fill: C.muted, 'font-size': 16 }, tg); return; }
    var h = b[0] === 'Layer ' + CFG.layer ? 46 : 30;
    var r = mk('rect', { x: 34, y: b[1], width: 152, height: h, rx: 7, fill: C.tFill, stroke: C.tEnd }, tg);
    txt(110, b[1] + (h === 46 ? 14 : 15), b[0], { 'text-anchor': 'middle', fill: C.tText, 'font-size': 14, 'font-weight': h === 46 ? 700 : 400 }, tg);
    if (h === 46) layerBox = r;
  });
  txt(110, 278, 'Target · Qwen3-4B', { 'text-anchor': 'middle', fill: C.tText, 'font-size': 14, 'font-weight': 700 }, tg);
  var heads = [];
  for (var hi = 0; hi < CFG.heads; hi++) {
    var hx = 110 - (CFG.heads * 16 - 4) / 2 + hi * 16;
    var hr = mk('rect', { x: hx, y: 146, width: 12, height: 10, rx: 2, fill: '#c9cde8' }, tg);
    heads.push(A(hr, { fill: '#c9cde8' }));
  }
  var layerGlow = fadeObj(mk('rect', { x: 31, y: 113, width: 158, height: 52, rx: 9, fill: 'none', stroke: C.fl, 'stroke-width': 2.5 }, tg));
  var headsLink = fadeObj(mk('path', { d: 'M189,139 C222,139 232,' + (IN_Y + IN_H / 2) + ' ' + (X0 - 8) + ',' + (IN_Y + IN_H / 2), fill: 'none', stroke: C.fl, 'stroke-width': 2, 'marker-end': AR_G }, tg));

  // Input row: real sentences, to scale.
  var segs = E.segments;
  txt(X0, 86, 'Input', { 'font-weight': 700, 'font-size': 14 });
  txt(X0 + 46, 86, fmt(N) + ' tokens', { fill: C.muted, 'font-size': 13.5 });
  txt(X0, IN_Y + IN_H + 13, '0', { fill: C.muted, 'font-size': 12.5, 'text-anchor': 'start' });
  txt(X1, IN_Y + IN_H + 13, fmt(N), { fill: C.muted, 'font-size': 12.5, 'text-anchor': 'end' });
  // score bars, revealed by a sweeping clip
  var clip = mk('clipPath', { id: 'fl-sweep' }, defs);
  var clipRect = mk('rect', { x: X0, y: IN_Y - BAR_H - 6, width: 0, height: BAR_H + 6 }, clip);
  var clipA = A(clipRect, { width: 0 });
  var barsG = mk('g', { 'clip-path': 'url(#fl-sweep)' });
  var barsA = fadeObj(barsG, 1);
  segs.forEach(function (s, i) {
    var h = BAR_H * Math.sqrt(Math.min(s[2], CAP) / CAP);
    if (h < 0.6) return;
    var x = xIn(s[0]), w = Math.max(0.9, xIn(s[1]) - x - 0.15);
    mk('rect', { x: x, y: IN_Y - 2 - h, width: w, height: h, fill: i === E.need_seg ? C.need : s[3] === 2 ? C.fl : s[3] === 1 ? '#6fbf98' : C.bar }, barsG);
  });
  mk('path', { d: 'M' + (xIn(0) - 1) + ',' + (IN_Y - BAR_H + 6) + ' l6,-5 M' + (xIn(0) - 1) + ',' + (IN_Y - BAR_H + 10) + ' l6,-5', stroke: '#fff', 'stroke-width': 1.6 }, barsG);
  var scoreLabel = fadeObj(txt(X0 + 160, 86, 'score of each sentence (' + WORD[CFG.heads] + ' retrieval heads)', { fill: C.flText, 'font-size': 13.5 }));
  var sweep = A(mk('line', { x1: X0, x2: X0, y1: IN_Y - BAR_H - 8, y2: IN_Y + IN_H + 2, stroke: C.fl, 'stroke-width': 2, opacity: 0 }), { opacity: 0, x: X0 },
    function (p, v) { var n = this.node; if (p === 'x') { n.setAttribute('x1', v); n.setAttribute('x2', v); } else n.setAttribute(p, v); });
  sweep.apply = sweep.apply.bind(sweep);
  // the strip of sentences
  mk('rect', { x: X0, y: IN_Y, width: X1 - X0, height: IN_H, fill: C.drop, rx: 2 });
  function cellsOf(kind) {
    var g = mk('g');
    segs.forEach(function (s, i) {
      if (i === E.need_seg || s[3] !== kind) return;
      var x = xIn(s[0]), w = Math.max(2.2, xIn(s[1]) - x);
      mk('rect', { x: x, y: IN_Y, width: w, height: IN_H, fill: kind === 1 ? C.kept : kind === 2 ? C.fl : C.recent }, g);
    });
    return g;
  }
  var keptA = fadeObj(cellsOf(1)), bestA = fadeObj(cellsOf(2)), recentA = fadeObj(cellsOf(3));
  var ns = segs[E.need_seg];
  var needIn = mk('rect', { x: xIn(ns[0]) - 1.5, y: IN_Y - 2, width: Math.max(4, xIn(ns[1]) - xIn(ns[0]) + 3), height: IN_H + 4, fill: C.need, stroke: '#b57d00', 'stroke-width': 1, rx: 1.5 });
  var needPulse = fadeObj(mk('circle', { cx: xIn((ns[0] + ns[1]) / 2), cy: IN_Y + IN_H / 2, r: 15, fill: 'none', stroke: C.need, 'stroke-width': 3 }));
  void needIn;
  // effective range on the input
  var rBandIn = fadeObj(mk('g'));
  mk('rect', { x: xIn(N - R), y: IN_Y - BAR_H - 8, width: X1 - xIn(N - R), height: BAR_H + IN_H + 10, fill: C.band, 'fill-opacity': 0.55, stroke: C.bandEdge, 'stroke-dasharray': '4 3', rx: 3 }, rBandIn.node);
  txt(xIn(N - R) - 6, IN_Y - BAR_H - 2, 'drafter\'s effective range R = ' + tok(R), { 'text-anchor': 'end', fill: '#2f5f95', 'font-size': 13.5, 'font-weight': 700 }, rBandIn.node);
  rBandIn.node.parentNode.insertBefore(rBandIn.node, barsG);
  // distance of the needed sentence in the input
  var backIn = fadeObj(mk('g'));
  var by = IN_Y + IN_H + 30;
  mk('path', { d: 'M' + xIn(ns[0]) + ',' + (by - 7) + ' V' + by + ' H' + X1 + ' V' + (by - 7), fill: 'none', stroke: '#b57d00', 'stroke-width': 1.5 }, backIn.node);
  var bl = txt((xIn(ns[0]) + X1) / 2, by + 14, '', { 'text-anchor': 'middle', 'font-size': 14 }, backIn.node);
  var b1 = mk('tspan', { 'font-weight': 800 }, bl); b1.textContent = fmt(E.back_input);
  var b2 = mk('tspan', {}, bl); b2.textContent = ' tokens back · beyond R';
  txt(xIn(ns[0]), by + 14, 'pos. ' + fmt(ns[0]), { 'text-anchor': 'end', fill: C.muted, 'font-size': 12.5, dx: -8 }, backIn.node);

  // Working set row.
  var wsG = mk('g');
  var wsA = fadeObj(wsG);
  txt(W0, WS_Y - 40, 'Working set', { 'font-weight': 700, 'font-size': 14 }, wsG);
  txt(W0 + 92, WS_Y - 40, fmt(WS) + ' tokens, positions renumbered from 0', { fill: C.muted, 'font-size': 13.5 }, wsG);
  var wsBand = fadeObj(mk('rect', { x: W0 - 8, y: WS_Y - 24, width: W1 - W0 + 16, height: WS_H + 48, fill: C.band, 'fill-opacity': 0.55, stroke: C.bandEdge, 'stroke-dasharray': '4 3', rx: 4 }, wsG));
  mk('rect', { x: W0, y: WS_Y, width: W1 - W0, height: WS_H, fill: '#f4f6f8', stroke: '#d5dae2', rx: 2 }, wsG);
  var wsClip = mk('clipPath', { id: 'fl-ws' }, defs);
  var wsClipRect = mk('rect', { x: W0, y: WS_Y - 2, width: 0, height: WS_H + 4 }, wsClip);
  var wsClipA = A(wsClipRect, { width: 0 });
  var chosenG = mk('g', { 'clip-path': 'url(#fl-ws)' }, wsG);
  var hotG = mk('g', {}, wsG), recG = mk('g', {}, wsG);
  var hotA = fadeObj(hotG), recA = fadeObj(recG);
  var hotStart = E.working_set.filter(function (p) { return p[4] === 'hot' && p[0] > 0; })[0][0];
  var recStart = E.working_set[E.working_set.length - 1][0];
  E.working_set.forEach(function (p) {
    var x = xWs(p[0]), w = Math.max(1.6, xWs(p[1]) - x);
    var isNeed = p[2] <= ns[0] && ns[1] <= p[3];
    var fill = p[4] === 'recent' ? C.recent : p[4] === 'hot' ? C.fl : C.kept;
    // the first tokens rank among the best three and keep their place at position 0, in text order
    var g = p[4] === 'recent' ? recG : p[0] >= hotStart ? hotG : chosenG;
    mk('rect', { x: x, y: WS_Y, width: w - 0.3, height: WS_H, fill: fill }, g);
    if (isNeed) {
      var a = xWs(Math.max(p[0], p[0] + ns[0] - p[2])), b = xWs(Math.min(p[1], p[0] + ns[1] - p[2]));
      mk('rect', { x: a, y: WS_Y - 2, width: Math.max(3, b - a), height: WS_H + 4, fill: C.need, stroke: '#b57d00', 'stroke-width': 1, rx: 1.5 }, g);
    }
  });
  txt(W0, WS_Y + WS_H + 13, '0', { fill: C.muted, 'font-size': 12.5 }, wsG);
  txt(W1, WS_Y + WS_H + 13, fmt(WS - 1), { fill: C.muted, 'font-size': 12.5, 'text-anchor': 'end' }, wsG);
  // the three parts
  var partsA = fadeObj(mk('g', {}, wsG));
  function brace(x0, x1, label, anchor, lx) {
    mk('path', { d: 'M' + (x0 + 1) + ',' + (WS_Y - 4) + ' V' + (WS_Y - 9) + ' H' + (x1 - 1) + ' V' + (WS_Y - 4), fill: 'none', stroke: '#7b838c', 'stroke-width': 1.2 }, partsA.node);
    txt(lx == null ? (x0 + x1) / 2 : lx, WS_Y - 16, label, { 'text-anchor': anchor || 'middle', fill: C.muted, 'font-size': 13 }, partsA.node);
  }
  brace(xWs(0), xWs(hotStart), 'best sentences in text order');
  brace(xWs(hotStart), xWs(recStart), 'best ' + WORD[CFG.hot] + ' ×' + (CFG.copies), 'end', xWs(recStart) - 4);
  brace(xWs(recStart), xWs(WS), CFG.recent + ' recent', 'middle');
  // distance of the needed sentence in the working set
  var backWs = fadeObj(mk('g', {}, wsG));
  var lastCopy = E.needed.ws[E.needed.ws.length - 1][0];
  var wy = WS_Y + WS_H + 30;
  mk('path', { d: 'M' + xWs(lastCopy) + ',' + (wy - 7) + ' V' + wy + ' H' + W1 + ' V' + (wy - 7), fill: 'none', stroke: C.flText, 'stroke-width': 1.5 }, backWs.node);
  var wl = txt(xWs(lastCopy) - 8, wy + 1, '', { 'text-anchor': 'end', 'font-size': 14 }, backWs.node);
  var w1 = mk('tspan', { 'font-weight': 800, fill: C.flText }, wl); w1.textContent = fmt(E.back_ws);
  var w2 = mk('tspan', { fill: C.flText }, wl); w2.textContent = ' tokens back · within R  (pos. ' + fmt(lastCopy) + ')';

  // Paths from the input to the working set.
  var pathsG = mk('g', { fill: 'none' });
  pathsG.parentNode.insertBefore(pathsG, wsG);
  var chosenPaths = fadeObj(mk('g', {}, pathsG)), hotPaths = fadeObj(mk('g', {}, pathsG)), recPath = fadeObj(mk('g', {}, pathsG));
  function curve(xa, xb, parent, color, w) {
    var ya = IN_Y + IN_H + 2, yb = WS_Y - 2, m = (yb - ya) * 0.55;
    return mk('path', { d: 'M' + xa.toFixed(1) + ',' + ya + ' C' + xa.toFixed(1) + ',' + (ya + m) + ' ' + xb.toFixed(1) + ',' + (yb - m) + ' ' + xb.toFixed(1) + ',' + yb, stroke: color, 'stroke-width': w || 0.8, 'stroke-opacity': 0.75 }, parent);
  }
  var hotPathList = [];
  E.working_set.forEach(function (p) {
    var xa = xIn((p[2] + p[3]) / 2), xb = xWs((p[0] + p[1]) / 2);
    if (p[4] === 'recent') curve(xa, xb, recPath.node, C.recent, 2);
    else if (p[4] === 'hot' && p[0] >= hotStart) hotPathList.push(curve(xa, xb, hotPaths.node, C.fl, 1.6));
    else curve(xa, xb, chosenPaths.node, p[2] <= ns[0] && ns[1] <= p[3] ? C.need : '#7fc3a1', p[2] <= ns[0] && ns[1] <= p[3] ? 2 : 0.8);
  });

  // Drafter, draft block, verification.
  var drG = mk('g');
  var drBox = mk('rect', { x: DR.x, y: DR.y, width: DR.w, height: DR.h, rx: 9, fill: C.dr, stroke: C.drEdge, 'stroke-width': 1.4 }, drG);
  void drBox;
  txt(DR.x + 14, DR.y + 18, 'DFlash drafter', { 'font-weight': 700, fill: '#1d4f86' }, drG);
  var drSub = A(txt(DR.x + 14, DR.y + 38, '', { fill: '#3b5f86', 'font-size': 13 }, drG), { text: '' });
  var drGlow = fadeObj(mk('rect', { x: DR.x - 3, y: DR.y - 3, width: DR.w + 6, height: DR.h + 6, rx: 11, fill: 'none', stroke: C.orig, 'stroke-width': 2.5 }, drG));
  var wsToDr = fadeObj(mk('path', { d: 'M' + (W1 + 6) + ',' + (WS_Y + WS_H / 2) + ' H' + (DR.x - 4), stroke: C.fl, 'stroke-width': 2.2, 'marker-end': AR_G }));
  var readAll = fadeObj(mk('g'));
  mk('path', { d: 'M' + (DR.x + 70) + ',' + (IN_Y + IN_H + 56) + ' V' + (DR.y - 4), stroke: C.orig, 'stroke-width': 2.2, 'marker-end': AR_B }, readAll.node);
  mk('rect', { x: X0 - 3, y: IN_Y - 3, width: X1 - X0 + 6, height: IN_H + 6, rx: 4, fill: 'none', stroke: C.orig, 'stroke-width': 2.2 }, readAll.node);
  txt(DR.x + 80, (IN_Y + IN_H + 56 + DR.y) / 2, 'reads all ' + fmt(N) + ' tokens', { fill: '#1d4f86', 'font-size': 13.5 }, readAll.node);
  var noWs = fadeObj(txt((W0 + W1) / 2, WS_Y + WS_H / 2, 'No working set: the original drafter reads the whole input.', { 'text-anchor': 'middle', fill: C.muted, 'font-size': 14, 'font-style': 'italic' }));
  var toBlock = fadeObj(mk('path', { d: 'M' + (DR.x + DR.w / 2) + ',' + (DR.y + DR.h + 2) + ' V' + (CELL_Y - 26), stroke: '#3B424A', 'stroke-width': 1.8, 'marker-end': AR }));
  txt(CELL_X0 - 14, CELL_Y + CELL_H / 2 - 8, 'draft block', { 'text-anchor': 'end', 'font-weight': 700, 'font-size': 14 });
  txt(CELL_X0 - 14, CELL_Y + CELL_H / 2 + 10, 'k = ' + K + ' tokens', { 'text-anchor': 'end', fill: C.muted, 'font-size': 13 });
  var cells = [];
  var cellColor = C.fl;
  var STATE = [
    { fill: '#ffffff', stroke: '#cfd5de', text: C.muted, op: 1 },
    { fill: '#e8eef7', stroke: '#9fb3cf', text: C.ink, op: 1 },
    { fill: null, stroke: null, text: '#ffffff', op: 1 },
    { fill: '#fde8e1', stroke: C.no, text: C.no, op: 1 },
    { fill: '#f3f4f6', stroke: '#e5e7eb', text: '#9aa1ad', op: 0.55 }
  ];
  for (var ci = 0; ci <= K; ci++) {
    var cx = CELL_X0 + ci * (CELL_W + CELL_GAP);
    var g = mk('g');
    var rect = mk('rect', { x: cx, y: CELL_Y, width: CELL_W, height: CELL_H, rx: 6, 'stroke-width': 1.3 }, g);
    var label = txt(cx + CELL_W / 2, CELL_Y + CELL_H / 2, '', { 'text-anchor': 'middle', 'font-size': 14 }, g);
    var mark = txt(cx + CELL_W / 2, CELL_Y - 11, '', { 'text-anchor': 'middle', 'font-size': 16, 'font-weight': 800 }, g);
    var bonus = ci === K;
    var cell = {
      rect: rect, label: label, mark: mark,
      st: A(g, { state: 0 }, (function (rect0, label0, g0, isBonus) {
        return function (p, v) {
          var s = Math.round(v);
          if (isBonus) {
            g0.setAttribute('opacity', s ? 1 : 0);
            rect0.setAttribute('fill', C.tFill); rect0.setAttribute('stroke', C.tText); rect0.setAttribute('stroke-dasharray', '4 3');
            label0.setAttribute('fill', C.tText);
            return;
          }
          var S = STATE[s];
          rect0.setAttribute('fill', S.fill || cellColor);
          rect0.setAttribute('stroke', S.stroke || cellColor);
          label0.setAttribute('fill', S.text);
          label0.setAttribute('opacity', s === 0 ? 0 : 1);  // an empty cell until the drafter fills it
          g0.setAttribute('opacity', S.op);
          label0.setAttribute('text-decoration', s === 3 ? 'line-through' : 'none');
        };
      })(rect, label, g, bonus)),
      word: A(label, { text: '' }),
      mk: A(mark, { text: '' }, (function (m) {
        return function (p, v) { var s = Math.round(v); m.textContent = s === 1 ? '✓' : s === 2 ? '✗' : ''; m.setAttribute('fill', s === 2 ? C.no : cellColor); };
      })(mark))
    };
    cells.push(cell);
  }
  var bonusTag = fadeObj(txt(CELL_X0 + K * (CELL_W + CELL_GAP) + CELL_W / 2, CELL_Y + CELL_H + 15, 'target\'s own', { 'text-anchor': 'middle', fill: C.tText, 'font-size': 12.5 }));
  var verify = fadeObj(mk('g'));
  mk('path', { d: 'M' + (CELL_X0 + 24) + ',' + (CELL_Y + CELL_H + 3) + ' V' + (CELL_Y + CELL_H + 22) + ' H110 V292', fill: 'none', stroke: '#3B424A', 'stroke-width': 1.8, 'marker-end': AR }, verify.node);
  txt(126, CELL_Y + CELL_H + 36, 'the target verifies every draft token against the full input', { 'text-anchor': 'start', fill: C.ink, 'font-size': 13.5 }, verify.node);
  var acceptTag = A(txt(X1, CELL_Y + CELL_H + 36, '', { 'text-anchor': 'end', 'font-size': 14, 'font-weight': 800 }), { text: '', opacity: 0 });

  // Moving dots: the needed sentence travels to its copies in the working set.
  var dots = [];
  function dot(color, r) {
    var n = mk('circle', { r: r || 5, fill: color, stroke: '#fff', 'stroke-width': 1.5, opacity: 0 });
    var d = { node: n, cx: -50, cy: -50, op: 0 };
    d.o = A(n, { cx: -50, cy: -50, op: 0 }, function (p, v) { d[p] = v; n.setAttribute(p === 'op' ? 'opacity' : p, v); });
    dots.push(d);
    return d;
  }
  var needDots = E.needed.ws.map(function () { return dot(C.need, 5.5); });

  // ---------------------------------------------------------------- HTML parts: answer text, meter
  var ui = {
    panel: document.getElementById('anim-panel'), paper: document.getElementById('paper-panel'), view: document.getElementById('method-view'),
    mode: document.getElementById('anim-mode'), play: document.getElementById('anim-play'), restart: document.getElementById('anim-restart'),
    scrub: document.getElementById('anim-scrub'), ticks: document.getElementById('anim-ticks'), speed: document.getElementById('anim-speed'),
    step: document.getElementById('anim-step'), cap: document.getElementById('anim-cap'), meter: document.getElementById('anim-meter'),
    question: document.getElementById('anim-question'), answer: document.getElementById('anim-answer'), legend: document.getElementById('anim-legend'),
    rowO: document.getElementById('meter-orig'), rowF: document.getElementById('meter-fl'),
    cellsO: document.getElementById('meter-cells-orig'), cellsF: document.getElementById('meter-cells-fl'),
    textO: document.getElementById('meter-text-orig'), textF: document.getElementById('meter-text-fl'), note: document.getElementById('meter-note')
  };
  ui.question.textContent = E.question;
  var nOrig = E.steps.original.length, nFl = E.steps.freelong.length;
  [ui.cellsO, ui.cellsF].forEach(function (box) { for (var i = 0; i < nOrig; i++) box.appendChild(document.createElement('span')); });
  var meterO = A(ui.cellsO, { n: 0 }, function (p, v) { setMeter(ui.cellsO, ui.textO, Math.round(v)); });
  var meterF = A(ui.cellsF, { n: 0 }, function (p, v) { setMeter(ui.cellsF, ui.textF, Math.round(v)); });
  function setMeter(box, label, n) {
    Array.prototype.forEach.call(box.children, function (c, j) { c.classList.toggle('on', j < n); });
    label.textContent = n + (n === 1 ? ' step' : ' steps');
  }
  var chunkAnims = [];
  function buildAnswer(kind, list) {
    anims = anims.filter(function (o) { return chunkAnims.indexOf(o) < 0; });
    ui.answer.replaceChildren();
    ui.answer.appendChild(document.createTextNode(E.prefix));
    chunkAnims = list.map(function (c, i) {
      var s = document.createElement('span');
      s.className = 'qa-chunk ' + kind + (i % 2 ? ' alt' : '');
      s.textContent = c;
      s.hidden = true;
      ui.answer.appendChild(s);
      return A(s, { show: 0 }, function (p, v) { s.hidden = v < 0.5; });
    });
  }

  // ---------------------------------------------------------------- timeline engine
  function TL() { this.tracks = {}; this.list = []; this.statics = []; this.caps = []; this.T = 0; }
  TL.prototype.k = function (o, p, t, v, hold) {
    var key = o.id + '|' + p;
    var tr = this.tracks[key];
    if (!tr) {
      tr = this.tracks[key] = { o: o, p: p, kf: [], hold: !!hold, last: null };
      this.list.push(tr);
      if (hold) tr.kf.push([-1, o.defaults[p] != null ? o.defaults[p] : 0, -1]);  // a held value starts from the default
    }
    tr.kf.push([t, v, tr.kf.length]);
  };
  TL.prototype.h = function (o, p, t, v) { this.k(o, p, t, v, true); };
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
    var lo = 0, hi2 = n - 1;
    while (hi2 - lo > 1) { var mid = (lo + hi2) >> 1; if (kf[mid][0] <= t) lo = mid; else hi2 = mid; }
    if (tr.hold) return kf[lo][1];
    var a = kf[lo], b = kf[hi2];
    var u = (t - a[0]) / (b[0] - a[0]);
    u = u * u * (3 - 2 * u);
    return a[1] + (b[1] - a[1]) * u;
  }
  function move(tl, d, pts, t0, t1) {
    var L = 0, acc = [0];
    for (var k = 1; k < pts.length; k++) { L += Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); acc.push(L); }
    for (k = 0; k < pts.length; k++) {
      var tt = t0 + (L ? acc[k] / L : 0) * (t1 - t0);
      tl.k(d.o, 'cx', tt, pts[k][0]); tl.k(d.o, 'cy', tt, pts[k][1]);
    }
    tl.k(d.o, 'op', t0 - 0.01, 0); tl.k(d.o, 'op', t0 + 0.05, 1); tl.k(d.o, 'op', t1, 1); tl.k(d.o, 'op', t1 + 0.25, 0);
  }
  function curvePts(xa, xb) {
    var ya = IN_Y + IN_H / 2, yb = WS_Y + WS_H / 2, pts = [];
    for (var i = 0; i <= 16; i++) {
      var u = i / 16, m = 1 - u;
      var x = m * m * m * xa + 3 * m * m * u * xa + 3 * m * u * u * xb + u * u * u * xb;
      var y = m * m * m * ya + 3 * m * m * u * (ya + (yb - ya) * 0.55) + 3 * m * u * u * (yb - (yb - ya) * 0.55) + u * u * u * yb;
      pts.push([x, y]);
    }
    return pts;
  }

  // ---------------------------------------------------------------- shared choreography
  // The whole FreeLong scene in its finished state (scores, selection, working set).
  function sceneDone(tl, t) {
    [barsA, keptA, bestA, recentA, wsA, partsA, hotA, recA, wsToDr, toBlock, verify, rBandIn, wsBand, backWs].forEach(function (o) { tl.k(o, 'opacity', t, 1); });
    tl.k(clipA, 'width', t, X1 - X0 + 2);
    tl.k(wsClipA, 'width', t, W1 - W0 + 2);
    tl.k(chosenPaths, 'opacity', t, 0.18); tl.k(hotPaths, 'opacity', t, 0.25); tl.k(recPath, 'opacity', t, 0.25);
  }
  // One decoding step on the draft block: n accepted of K, the target adds its own token.
  function draftStep(tl, t, accepted, color, wordsList, pace) {
    var i, q = pace || 1;
    for (i = 0; i < K; i++) {
      tl.h(cells[i].st, 'state', t - 0.001, 0);
      tl.h(cells[i].st, 'state', t + i * 0.05 * q, 1);
      tl.h(cells[i].mk, 'mark', t - 0.001, 0);
      if (wordsList) tl.set(cells[i].word, 'text', wordsList[i].trim());
    }
    tl.h(cells[K].st, 'state', t - 0.001, 0);
    var tv = t + (K * 0.05 + 0.25) * q;
    for (i = 0; i < K; i++) {
      var ti = tv + i * 0.06 * q;
      if (i < accepted) { tl.h(cells[i].st, 'state', ti, 2); tl.h(cells[i].mk, 'mark', ti, 1); }
      else if (i === accepted) { tl.h(cells[i].st, 'state', ti, 3); tl.h(cells[i].mk, 'mark', ti, 2); }
      else tl.h(cells[i].st, 'state', ti, 4);
    }
    var tb = tv + (K * 0.06 + 0.05) * q;
    tl.h(cells[K].st, 'state', tb, 1);
    return tb + 0.1 * q;
  }

  // ---------------------------------------------------------------- the three modes
  var BUILD = {};
  BUILD.original = function (tl) {
    cellColor = C.orig;
    buildAnswer('orig', E.steps.original);
    tl.set(drSub, 'text', 'reads the whole input');
    tl.set(noWs, 'opacity', 1);
    tl.set(cells[K].word, 'text', '+1');
    var t = 0;
    tl.cap(t, 'The next words of the answer need a sentence <b>' + fmt(E.back_input) + ' tokens back</b> in the ' + fmt(N) + '-token input: ' + words(E.needed.text));
    tl.fade(needPulse, 0.1, 0.5, 0, 1); tl.fade(needPulse, 1.2, 1.6, 1, 0);
    tl.fade(backIn, 0.3, 0.8, 0, 1);
    t = 2.0;
    tl.cap(t, 'The original DFlash drafter attends over <b>all ' + fmt(N) + ' tokens</b>. It was trained on inputs of at most ' + tok(R) + ' tokens, its effective range <i>R</i>: the needed sentence lies far beyond it.');
    tl.fade(readAll, t, t + 0.5, 0, 1);
    tl.fade(rBandIn, t + 0.4, t + 0.9, 0, 1);
    tl.fade(drGlow, t + 0.4, t + 0.8, 0, 1); tl.fade(drGlow, t + 1.4, t + 1.8, 1, 0);
    t = 4.0;
    tl.fade(toBlock, t - 0.3, t, 0, 1);
    tl.fade(verify, t + 0.3, t + 0.6, 0, 1);
    tl.fade(bonusTag, t + 0.3, t + 0.6, 0, 1);
    var steps = E.steps.original, ntok = E.step_tokens.original;
    steps.forEach(function (c, i) {
      var acc = ntok[i] - 1;
      var tEnd = draftStep(tl, t, acc, C.orig, null, i === 0 ? 1 : 0.6);
      tl.h(chunkAnims[i], 'show', tEnd, 1);
      tl.h(meterO, 'n', tEnd, i + 1);
      tl.h(acceptTag, 'text', t, '');
      tl.h(acceptTag, 'text', tEnd, acc + ' of ' + K + ' accepted');
      if (i === 0) tl.cap(t, '<b>Step 1.</b> The drafter proposes ' + K + ' tokens; the target keeps them up to the first wrong one and adds one of its own. Here ' + acc + ' accepted: ' + words(c) + '.');
      if (i === 3) tl.cap(t, '<b>Step 4.</b> ' + acc + ' accepted: ' + words(c) + '. Without the far sentence, the drafter guesses only what the recent text suggests.');
      if (i === 7) tl.cap(t, '<b>Step 8.</b> ' + acc + ' accepted: ' + words(c) + '. The year comes digit by digit, one step each.');
      t = tEnd + (i === 0 || i === 3 || i === 7 ? 1.4 : 0.3);
    });
    tl.k(acceptTag, 'opacity', 4.0, 1);
    tl.cap(t, '<b>' + nOrig + ' steps</b> for this sentence. Over the whole answer, the original drafter produces <b>' + E.tau_answer.original.toFixed(2) + '</b> tokens per step (' + E.n_steps_answer.original + ' steps).');
    tl.T = t + 1.6;
  };

  BUILD.step = function (tl) {
    cellColor = C.fl;
    buildAnswer('fl', E.steps.freelong);
    tl.set(drSub, 'text', 'reads only the working set');
    tl.set(chunkAnims[0], 'show', 1);
    tl.set(cells[K].word, 'text', E.step.bonus.trim());
    var t = 0;
    tl.cap(t, 'The answer continues after ' + words(E.steps.freelong[0]) + '. The next words need a sentence <b>' + fmt(E.back_input) + ' tokens back</b> in the ' + fmt(N) + '-token input, beyond the drafter\'s effective range <i>R</i> = ' + tok(R) + '.');
    tl.fade(needPulse, 0.1, 0.5, 0, 1); tl.fade(needPulse, 1.2, 1.6, 1, 0);
    tl.fade(backIn, 0.3, 0.8, 0, 1);
    tl.fade(rBandIn, 0.6, 1.1, 0, 1);
    t = 2.2;
    tl.cap(t, 'After every verification step, <b>' + WORD[CFG.heads] + ' semantic retrieval heads</b> of target layer ' + CFG.layer + ' score the input: the queries of the ' + CFG.queries +
      ' most recent tokens attend over the keys the target has already cached. No extra target run.');
    tl.fade(layerGlow, t, t + 0.4, 0, 1);
    heads.forEach(function (h, i) { tl.h(h, 'fill', t + 0.1 + i * 0.1, C.fl); });
    tl.fade(headsLink, t + 0.3, t + 0.7, 0, 1);
    tl.fade(scoreLabel, t + 0.5, t + 0.9, 0, 1);
    tl.k(barsA, 'opacity', t, 1);
    tl.k(clipA, 'width', t + 0.6, 0); tl.k(clipA, 'width', t + 2.8, X1 - X0 + 2);
    tl.k(sweep, 'opacity', t + 0.55, 0); tl.k(sweep, 'opacity', t + 0.65, 1); tl.k(sweep, 'opacity', t + 2.8, 1); tl.k(sweep, 'opacity', t + 3.0, 0);
    tl.k(sweep, 'x', t + 0.6, X0); tl.k(sweep, 'x', t + 2.8, X1);
    t = 5.3;
    tl.cap(t, 'Each sentence takes the score of its best token. Whole sentences fill the ' + CFG.budget_label + '-token budget, best first; the rest is dropped. The needed sentence ranks <b>' +
      E.needed.rank + ' of ' + fmt(E.needed.n_segments) + '</b>.');
    tl.fade(keptA, t, t + 0.6, 0, 1); tl.fade(bestA, t + 0.3, t + 0.8, 0, 1); tl.fade(recentA, t + 0.5, t + 1, 0, 1);
    tl.fade(layerGlow, t, t + 0.4, 1, 0); tl.fade(headsLink, t, t + 0.4, 1, 0);
    t = 7.2;
    tl.cap(t, 'The chosen sentences move, <b>in text order</b>, right before the most recent tokens, and the working set is <b>renumbered from 0</b>: each sentence keeps its inner distances and only comes closer to the end.');
    tl.fade(wsA, t, t + 0.4, 0, 1);
    tl.fade(chosenPaths, t + 0.2, t + 0.8, 0, 1);
    tl.k(wsClipA, 'width', t + 0.3, 0); tl.k(wsClipA, 'width', t + 2.0, xWs(hotStart) - W0 + 1);
    tl.k(chosenPaths, 'opacity', t + 2.2, 1); tl.k(chosenPaths, 'opacity', t + 2.6, 0.18);
    move(tl, needDots[0], curvePts(xIn((ns[0] + ns[1]) / 2), xWs((E.needed.ws[0][0] + E.needed.ws[0][1]) / 2)), t + 0.5, t + 1.5);
    t = 9.8;
    tl.cap(t, CFG.copies === 2 ? 'Two more copies of the <b>best ' + WORD[CFG.hot] + '</b> sentences form the <b>hot block</b>, and the ' + CFG.recent + ' most recent tokens close the working set at position ' + fmt(WS - 1) + '.'
      : 'The hot block and the recent tokens close the working set.');
    tl.fade(hotPaths, t, t + 0.5, 0, 1); tl.fade(hotA, t + 0.3, t + 0.8, 0, 1);
    tl.fade(recPath, t + 0.6, t + 1.0, 0, 1); tl.fade(recA, t + 0.8, t + 1.2, 0, 1);
    tl.fade(partsA, t + 0.9, t + 1.4, 0, 1);
    tl.k(wsClipA, 'width', t + 0.3, W1 - W0 + 2);
    move(tl, needDots[1], curvePts(xIn((ns[0] + ns[1]) / 2), xWs((E.needed.ws[1][0] + E.needed.ws[1][1]) / 2)), t + 0.2, t + 1.1);
    move(tl, needDots[2], curvePts(xIn((ns[0] + ns[1]) / 2), xWs((E.needed.ws[2][0] + E.needed.ws[2][1]) / 2)), t + 0.35, t + 1.25);
    tl.k(hotPaths, 'opacity', t + 1.6, 1); tl.k(hotPaths, 'opacity', t + 2.0, 0.25);
    tl.k(recPath, 'opacity', t + 1.6, 1); tl.k(recPath, 'opacity', t + 2.0, 0.25);
    t = 12.2;
    tl.cap(t, 'The needed sentence was <b>' + fmt(E.back_input) + '</b> tokens back, beyond <i>R</i>. In the working set its last copy starts <b>' + fmt(E.back_ws) + ' tokens back</b>: the whole set lies within <i>R</i>.');
    tl.fade(wsBand, t, t + 0.5, 0, 1); tl.fade(backWs, t + 0.3, t + 0.8, 0, 1);
    t = 14.4;
    tl.cap(t, 'The DFlash drafter reads only these ' + fmt(WS) + ' tokens and drafts ' + K + ' tokens: ' + words(E.step.drafts.join('')) + '.');
    tl.fade(wsToDr, t, t + 0.4, 0, 1);
    tl.fade(drGlow, t + 0.2, t + 0.5, 0, 1); tl.fade(drGlow, t + 1.4, t + 1.8, 1, 0);
    tl.fade(toBlock, t + 0.4, t + 0.7, 0, 1);
    var tEnd = draftStep(tl, t + 0.8, E.step.accepted, C.fl, E.step.drafts);
    // hold the verification marks until the caption about them
    t = 16.6;
    tl.cap(t, 'The target verifies them against the <b>full input</b>: <b>' + E.step.accepted + ' of ' + K + ' accepted</b>, and it adds its own token ' + words(E.step.bonus) +
      '. The output is the target\'s own. FreeLong then selects again for the next step.');
    tl.fade(verify, t, t + 0.4, 0, 1);
    tl.fade(bonusTag, t, t + 0.4, 0, 1);
    tl.h(acceptTag, 'text', t, E.step.accepted + ' of ' + K + ' accepted');
    tl.k(acceptTag, 'opacity', t, 0); tl.k(acceptTag, 'opacity', t + 0.3, 1);
    tl.h(chunkAnims[1], 'show', t + 0.4, 1);
    void tEnd;
    tl.T = t + 2.6;
  };

  BUILD.decode = function (tl) {
    cellColor = C.fl;
    buildAnswer('fl', E.steps.freelong);
    tl.set(drSub, 'text', 'reads only the working set');
    tl.set(cells[K].word, 'text', '+1');
    sceneDone(tl, 0);
    tl.set(meterO, 'n', nOrig);
    var t = 0;
    tl.cap(t, 'FreeLong writes the same sentence. After every step, the retrieval heads score the input again and FreeLong builds a new working set; the drafter reads only that.');
    tl.k(acceptTag, 'opacity', 0, 1);
    t = 1.6;
    var steps = E.steps.freelong, ntok = E.step_tokens.freelong;
    steps.forEach(function (c, i) {
      // re-selection: a quick sweep over the scores and a refresh of the working set
      tl.k(clipA, 'width', t - 0.01, X1 - X0 + 2); tl.k(clipA, 'width', t, 0); tl.k(clipA, 'width', t + 0.5, X1 - X0 + 2);
      tl.k(sweep, 'x', t, X0); tl.k(sweep, 'x', t + 0.5, X1);
      tl.k(sweep, 'opacity', t - 0.01, 0); tl.k(sweep, 'opacity', t + 0.05, 1); tl.k(sweep, 'opacity', t + 0.5, 1); tl.k(sweep, 'opacity', t + 0.6, 0);
      tl.k(wsA, 'opacity', t + 0.45, 1); tl.k(wsA, 'opacity', t + 0.6, 0.45); tl.k(wsA, 'opacity', t + 0.85, 1);
      var acc = ntok[i] - 1;
      tl.cap(t, '<b>Step ' + (i + 1) + '.</b> New working set, new draft: ' + acc + ' of ' + K + ' accepted, plus the target\'s token: ' + words(c) + '.');
      var tEnd = draftStep(tl, t + 0.9, acc, C.fl, null);
      tl.h(chunkAnims[i], 'show', tEnd, 1);
      tl.h(meterF, 'n', tEnd, i + 1);
      tl.h(acceptTag, 'text', t + 0.8, '');
      tl.h(acceptTag, 'text', tEnd, acc + ' of ' + K + ' accepted');
      t = tEnd + 1.3;
    });
    tl.cap(t, '<b>' + nFl + ' steps</b> for this sentence, against ' + nOrig + ' with the original drafter. Over the whole answer: <b>' + E.tau_answer.freelong.toFixed(2) + '</b> against ' +
      E.tau_answer.original.toFixed(2) + ' tokens per step (' + E.n_steps_answer.freelong + ' against ' + E.n_steps_answer.original + ' steps).');
    tl.T = t + 2.2;
  };

  // ---------------------------------------------------------------- rendering
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var state = { mode: 'original', t: 0, playing: false, userPaused: false, visible: false, speed: 1, tl: null, last: 0, hold: 0, raf: 0, capIdx: -1, dragging: false, view: 'anim' };

  function resetAll() {
    anims.forEach(function (o) { Object.keys(o.defaults).forEach(function (p) { o.apply(p, o.defaults[p]); }); });
  }
  function render(t) {
    var tl = state.tl;
    for (var k = 0; k < tl.list.length; k++) {
      var tr = tl.list[k];
      var v = value(tr, t);
      if (typeof v === 'number') v = Math.round(v * 1000) / 1000;
      if (v !== tr.last) { tr.last = v; tr.o.apply(tr.p, v); }
    }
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
    BUILD[state.mode](tl);
    tl.done();
    tl.statics.forEach(function (s) { s[0].apply(s[1], s[2]); });
    tl.list.forEach(function (tr) { tr.last = null; });
    state.tl = tl;
    state.hold = 0;
    state.capIdx = -1;
    ui.scrub.max = tl.T.toFixed(2);
    ui.ticks.replaceChildren();
    tl.caps.forEach(function (c, j) {
      var b = document.createElement('button');
      b.type = 'button';
      b.className = 'anim-tick';
      b.style.left = 'calc(8px + (100% - 16px) * ' + (c.t / tl.T).toFixed(4) + ')';
      b.setAttribute('aria-label', 'Jump to step ' + (j + 1));
      b.addEventListener('click', function () { seek(c.t + 0.001); });
      ui.ticks.appendChild(b);
    });
    ui.rowO.hidden = state.mode === 'step';
    ui.rowF.hidden = state.mode !== 'decode';
    ui.meter.hidden = state.mode === 'step';
    ui.note.textContent = state.mode === 'step' ? '' : 'Steps to write “' + E.steps.freelong.join('').trim() + '”';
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
    follow(true);
  }
  var PLAY_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 2.5v11l9-5.5z" fill="currentColor"/></svg>';
  var PAUSE_ICON = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 2.5h3v11h-3zM9.5 2.5h3v11h-3z" fill="currentColor"/></svg>';
  function syncPlayButton() {
    ui.play.innerHTML = state.playing ? PAUSE_ICON : PLAY_ICON;
    ui.play.setAttribute('aria-label', state.playing ? 'Pause animation' : 'Play animation');
  }
  function setMode(mode) {
    state.mode = mode;
    ui.mode.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-mode') === mode)); });
    build();
  }
  var TOUR = ['original', 'step', 'decode'];
  function advance() { setMode(TOUR[(TOUR.indexOf(state.mode) + 1) % TOUR.length]); }

  // On narrow screens the diagram scrolls sideways; follow the action unless the reader scrolls.
  var wrap = svg.parentNode, userScrolledAt = 0;
  ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) { wrap.addEventListener(ev, function () { userScrolledAt = Date.now(); }, { passive: true }); });
  function focusX() {
    for (var k = 0; k < dots.length; k++) if (dots[k].op > 0.5) return dots[k].cx;
    var sw = +sweep.node.getAttribute('opacity');
    if (sw > 0.5) return +sweep.node.getAttribute('x1');
    var c = state.tl.caps[state.capIdx] || {};
    return /drafts|verifies|Step/.test(c.html || '') ? CELL_X0 + 200 : null;
  }
  function follow(jump) {
    if (wrap.scrollWidth <= wrap.clientWidth + 4 || (!jump && Date.now() - userScrolledAt < 4000)) return;
    var fx = focusX();
    if (fx == null) return;
    var scale = svg.getBoundingClientRect().width / 1280;
    var target = Math.max(0, Math.min(wrap.scrollWidth - wrap.clientWidth, fx * scale - wrap.clientWidth / 2));
    wrap.scrollLeft += jump ? target - wrap.scrollLeft : (target - wrap.scrollLeft) * 0.08;
  }
  function frame(ts) {
    state.raf = 0;
    if (!state.playing) return;
    var dt = state.last ? Math.min(0.1, (ts - state.last) / 1000) : 0;
    state.last = ts;
    if (state.t >= state.tl.T) {
      state.hold += dt;
      if (state.hold > 2.2) { advance(); state.t = 0; state.hold = 0; }
    } else state.t = Math.min(state.tl.T, state.t + dt * state.speed);
    render(state.t);
    follow();
    state.raf = requestAnimationFrame(frame);
  }
  var capBox = ui.cap.parentNode;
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
  if (ui.view) bindGroup(ui.view, 'data-view', function (v) { // no view toggle since 12-12: the paper figure is always shown above the animation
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
  } else state.visible = true;

  build();
  syncPlayButton();
  maybeAutoplay();

  // Small hook for scripted checks and screenshots.
  window.FreeLongAnim = {
    show: function (mode) { setMode(mode); },
    seek: function (t) { pause(); seek(t); },
    duration: function () { return state.tl.T; },
    captions: function () { return state.tl.caps.map(function (c) { return c.t; }); },
    caption: function () { return ui.cap.textContent; },
    pause: pause
  };
})();
