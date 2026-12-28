/* LEND project page: one decoding round and one whole answer, animated on two real runs (data.js, examples).
   Timeline engine and player from the FreeLong page. What the runs did not store is drawn schematically and said so in the note. */
(function () {
  'use strict';
  var D = window.LEND, svg = document.getElementById('method-anim');
  if (!D || !svg) return;
  var NS = 'http://www.w3.org/2000/svg';
  var $ = function (id) { return document.getElementById(id); };
  var ui = { play: $('anim-play'), restart: $('anim-restart'), scrub: $('anim-scrub'), ticks: $('anim-ticks'), speed: $('anim-speed'), step: $('anim-step'), cap: $('anim-cap'),
    mode: $('anim-mode'), example: $('anim-example'), panel: $('anim-panel'), task: $('anim-task'), answers: $('anim-answers'), note: $('anim-note'),
    box: { DSpark: $('ans-ds'), LendSpark: $('ans-lend') }, text: { DSpark: $('text-ds'), LendSpark: $('text-lend') }, count: { DSpark: $('count-ds'), LendSpark: $('count-lend') } };
  var C = { ds: '#FA9E3B', dsFill: '#FEF0DF', dsText: '#8A4A22', lend: '#9C4DC2', lendFill: '#F4EAF9', lendText: '#671BAD', need: '#E9A820', needFill: '#FFF7E2', needText: '#7A5500',
    ink: '#22262B', muted: '#5E656D', strip: '#E4E8EF', stripEdge: '#C3CAD6', target: '#D5DAE3', line: '#9AA3B0', cell: '#FFFFFF', cellEdge: '#C3CAD6' };
  var X0 = 40, X1 = 1240, K = 7, F = D.fills;
  var ROUND = 3;                                                  // D.round: 4K, 32K, 128K, 1M

  function fmt(n) { return n.toLocaleString('en-US'); }
  function kTok(n) { return n >= 1000 ? Math.round(n / 1000) + 'K' : String(n); }
  function esc(s) { return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;'); }
  function gib(n) { return (n / Math.pow(2, 30)).toFixed(1).replace(/\.0$/, '') + ' GiB'; }
  function shown(tok) { return tok === ' ' ? '␣' : tok.replace(/\n/g, '↵').replace(/\t/g, '⇥').trim() || '␣'; }
  function code(s) { return '<code>' + esc(s) + '</code>'; }

  // ---------------------------------------------------------------- element helpers
  var uid = 0, anims = [], root, defs;
  function mk(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { if (attrs[k] != null) n.setAttribute(k, attrs[k]); });
    (parent || root).appendChild(n);
    return n;
  }
  function txt(x, y, s, attrs, parent) {
    var t = mk('text', Object.assign({ x: x, y: y, 'font-size': 14.5, fill: C.ink }, attrs || {}), parent);
    t.textContent = s;
    return t;
  }
  function group(parent) { return mk('g', {}, parent); }
  function A(node, defaults, apply) {
    var o = { id: 'a' + (uid++), node: node, defaults: defaults || {} };
    o.apply = apply || function (p, v) { if (p === 'text') node.textContent = v; else node.setAttribute(p, v); };
    anims.push(o);
    return o;
  }
  function fadeObj(node, start) { return A(node, { opacity: start == null ? 0 : start }); }
  function rbox(x, y, w, h, fill, edge, parent, extra) { return mk('rect', Object.assign({ x: x, y: y, width: w, height: h, rx: 9, fill: fill, stroke: edge, 'stroke-width': 1.5 }, extra || {}), parent); }
  function arrow(pts, color, parent, w) {
    var id = 'arr' + color.slice(1);
    if (!defs.querySelector('#' + id)) {
      var m = mk('marker', { id: id, viewBox: '0 0 10 10', refX: 8.5, refY: 5, markerWidth: 9, markerHeight: 9, orient: 'auto-start-reverse', markerUnits: 'userSpaceOnUse' }, defs);
      mk('path', { d: 'M0,0 L10,5 L0,10 z', fill: color }, m);
    }
    return mk('path', { d: 'M' + pts.map(function (p) { return p[0] + ',' + p[1]; }).join(' L'), fill: 'none', stroke: color, 'stroke-width': w || 1.8, 'marker-end': 'url(#' + id + ')', 'stroke-linejoin': 'round' }, parent);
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
  // ---------------------------------------------------------------- the example and its answer boxes
  var E, KEY;
  function xs(p) { return X0 + p / E.n * (X1 - X0); }
  function starts(d) { var p = 0; return E.acc[d].map(function (a) { var s = p; p += a + 1; return s; }); }
  function piece(a, b) { return E.tokens.slice(a, b).join(''); }
  // The answer of one drafter: earlier text plain, then chunks that appear with the timeline.
  function answer(d, cls, prefix, chunks) {
    var pre = ui.text[d];
    pre.replaceChildren(document.createTextNode(prefix));
    return chunks.map(function (c, i) {
      var s = document.createElement('span');
      s.className = 'chunk ' + cls + (i % 2 ? ' alt' : '');
      s.textContent = c;
      s.hidden = true;
      pre.appendChild(s);
      return A(s, { show: 0 }, function (p, v) { s.hidden = v < 0.5; pre.dirty = true; });
    });
  }
  function countObj(d) { return A(ui.count[d], { text: '' }); }

  // ---------------------------------------------------------------- shared scenery
  // The input to scale, the places the answer depends on, and the last 128 tokens.
  function inputStrip(tl) {
    txt(X0, 16, 'Input: ' + fmt(E.n) + ' tokens', { 'font-weight': 700, 'font-size': 15.5 });
    txt(X1, 16, 'drawn to scale', { 'text-anchor': 'end', fill: C.muted, 'font-size': 13 });
    mk('rect', { x: X0, y: 30, width: X1 - X0, height: 24, rx: 5, fill: C.strip, stroke: C.stripEdge });
    var g = group(), px = xs(E.source_first);
    var wide = E.source.reduce(function (m, s) { return Math.max(m, s.length); }, 0) * 7.9 + 24;
    var head = (E.file ? E.file + ', ' : 'The sentence with the answer, ') + kTok(E.back) + ' tokens before the end';
    wide = Math.max(wide, head.length * 7.1 + 24);
    var bx = Math.max(X0, Math.min(px - wide / 2, X1 - 150 - wide)), bh = 26 + 19 * E.source.length, by = 74;
    mk('path', { d: 'M' + px + ',54 L' + px + ',' + by, stroke: C.need, 'stroke-width': 2 }, g);
    mk('rect', { x: px - 2.5, y: 27, width: 5, height: 30, rx: 2, fill: C.need }, g);
    rbox(bx, by, wide, bh + 8, C.needFill, C.need, g);
    txt(bx + 12, by + 16, head, { 'font-size': 13, 'font-weight': 700, fill: C.needText }, g);
    E.source.forEach(function (s, i) { txt(bx + 12, by + 37 + 19 * i, s, { 'font-size': 13, 'class': 'mono', 'xml:space': 'preserve', style: 'white-space:pre' }, g); });
    if (E.issue) {
      mk('rect', { x: X0 - 1, y: 27, width: 5, height: 30, rx: 2, fill: C.need }, g);
      mk('path', { d: 'M' + (X0 + 1.5) + ',54 L' + (X0 + 1.5) + ',' + by, stroke: C.need, 'stroke-width': 2 }, g);
      rbox(X0, by, 236, 46, C.needFill, C.need, g);
      txt(X0 + 12, by + 16, 'The issue, at the very start', { 'font-size': 13, 'font-weight': 700, fill: C.needText }, g);
      txt(X0 + 12, by + 34, '“Bug in posix implementation …”', { 'font-size': 13 }, g);
    }
    var near = group();
    mk('rect', { x: X1 - 3, y: 27, width: 4, height: 30, rx: 1.5, fill: C.ink }, near);
    mk('path', { d: 'M' + (X1 - 1) + ',57 L' + (X1 - 1) + ',72', stroke: C.ink, 'stroke-width': 1.6 }, near);
    txt(X1, 82, 'the last tokens,', { 'text-anchor': 'end', 'font-size': 13.5 }, near);
    txt(X1, 99, 'then the answer', { 'text-anchor': 'end', 'font-size': 13.5 }, near);
    var o = fadeObj(g);
    tl.fade(o, 0.6, 1.3, 0, 1);
    return o;
  }
  var CY = 408, CH = 40, CW = 108, CG = 7, CX = 232;
  function cellX(i) { return CX + i * (CW + CG); }
  // The draft row: seven drafts and the target's own token. a = accepted drafts; later drafts were not stored in the runs.
  function draftRow(tl, t, d, color, fill, ink) {
    var at = E.round_at, a = E.acc[d][E.rounds[d]], name = d;
    var lab = fadeObj(group());
    txt(X0, CY + CH / 2 - 9, name + ' drafts', { 'font-weight': 700 }, lab.node);
    txt(X0, CY + CH / 2 + 10, 'seven tokens', { fill: C.muted, 'font-size': 13.5 }, lab.node);
    tl.fade(lab, t, t + 0.4, 0, 1);
    for (var i = 0; i < K; i++) {
      var g = fadeObj(group()), ok = i < a, r = rbox(cellX(i), CY, CW, CH, fill, color, g.node);
      if (ok) txt(cellX(i) + CW / 2, CY + CH / 2, shown(E.tokens[at + i]), { 'text-anchor': 'middle', 'font-size': 14, 'class': 'mono', fill: C.ink }, g.node);
      else txt(cellX(i) + CW / 2, CY + CH / 2, '…', { 'text-anchor': 'middle', fill: C.muted }, g.node);
      tl.fade(g, t + 0.3 + i * 0.12, t + 0.6 + i * 0.12, 0, 1);
      var v = fadeObj(group());
      txt(cellX(i) + CW / 2, CY + CH + 17, ok ? '✓' : (i === a ? '✗' : 'dropped'), { 'text-anchor': 'middle', 'font-size': ok || i === a ? 16 : 12.5, 'font-weight': 700, fill: ok ? '#1F7A4D' : (i === a ? '#C2410C' : C.muted) }, v.node);
      tl.fade(v, t + 2.2 + i * 0.12, t + 2.4 + i * 0.12, 0, 1);
      if (!ok) { var dim = A(r, { opacity: 1 }); tl.k(dim, 'opacity', t + 2.2, 1); tl.k(dim, 'opacity', t + 2.8, 0.45); }
    }
    var own = fadeObj(group()), ox = cellX(K) + 6;
    rbox(ox, CY, 176, CH, C.target, C.line, own.node);
    txt(ox + 88, CY + CH / 2, shown(E.tokens[at + a]), { 'text-anchor': 'middle', 'font-size': 14, 'class': 'mono' }, own.node);
    txt(ox + 88, CY + CH + 17, 'the target’s own token', { 'text-anchor': 'middle', 'font-size': 12.5, fill: C.muted }, own.node);
    tl.fade(own, t + 3.2, t + 3.6, 0, 1);
    var sum = fadeObj(group());
    txt(X0, 496, 'This step: ' + a + ' of ' + K + ' drafts accepted, ' + (a + 1) + ' tokens gained', { 'font-size': 17, 'font-weight': 800, fill: ink }, sum.node);
    tl.fade(sum, t + 3.7, t + 4.2, 0, 1);
    return t + 4.4;
  }
  function roundCaption(d) {
    var a = E.acc[d][E.rounds[d]], at = E.round_at;
    if (a === K) return 'The target checks the seven drafts in one pass and accepts <b>all of them</b>. With its own next token, the step adds ' + code(piece(at, at + a + 1).trim()) + '.';
    return 'The target checks the seven drafts in one pass and accepts <b>' + (a === 0 ? 'none' : a === 1 ? 'only the first' : 'the first ' + a) + '</b>. It adds its own token, and the step gives ' + code(piece(at, at + a + 1).trim()) + '.';
  }
  function averages(d) {
    return 'Over this whole answer, ' + d + ' gets <b>' + E.tau[d].toFixed(2) + '</b> tokens per step. Its average on ' + (KEY === 'code' ? 'LongSWE' : 'RULER') + ' at ' + F.max_len + ' tokens is ' + E.tau_set[d].toFixed(2) + '.';
  }
  var INTRO = {
    code: 'The target has read the issue and the repository, and is explaining the bug. What the next words depend on is far back: the function in question lies <b>{back} tokens</b> before the end.',
    needle: 'The target has read the input and is writing the answer. The sentence that holds it lies <b>{back} tokens</b> before the end.'
  };
  function intro() { return INTRO[KEY].replace('{back}', kTok(E.back)); }

  // ---------------------------------------------------------------- the three modes
  var BUILD = {};
  BUILD.ds = function (tl) {
    var at = E.round_at, a = E.acc.DSpark[E.rounds.DSpark];
    inputStrip(tl);
    var ch = answer('DSpark', 'ds', piece(0, at), [piece(at, at + a + 1)]), cnt = countObj('DSpark');
    tl.set(cnt, 'text', 'round ' + (E.rounds.DSpark + 1) + ' of ' + E.acc.DSpark.length);
    tl.cap(0, intro());
    // its own cache, five layers, every position
    var g = fadeObj(group()), y = 196, clip = mk('clipPath', { id: 'ds-clip' }, defs), cr = mk('rect', { x: X0, y: y - 6, width: 0, height: 92 }, clip);
    txt(X0, y - 18, 'DSpark’s own KV cache: every position in each of its five layers, ' + gib(E.n * D.kv.draft), { 'font-weight': 700, fill: C.dsText }, g.node);
    for (var l = 0; l < 5; l++) mk('rect', { x: X0, y: y + l * 14, width: X1 - X0, height: 11, rx: 3, fill: '#FDD7AC', stroke: C.ds, 'stroke-width': 1, 'clip-path': 'url(#ds-clip)' }, g.node);
    var sweep = A(cr, { width: 0 });
    tl.fade(g, 4.2, 4.6, 0, 1);
    tl.k(sweep, 'width', 4.4, 0); tl.k(sweep, 'width', 7.0, X1 - X0 + 2);
    tl.cap(4.2, 'DSpark reads the input a second time. Its own KV cache holds all ' + fmt(E.n) + ' positions and takes <b>' + gib(E.n * D.kv.draft) + '</b>.');
    // the draft layers
    var b = fadeObj(group());
    rbox(440, 306, 400, 56, C.dsFill, C.ds, b.node);
    txt(640, 324, 'DSpark: five draft layers', { 'text-anchor': 'middle', 'font-weight': 700 }, b.node);
    txt(640, 345, 'trained on sequences of at most ' + F.train_len + ' tokens', { 'text-anchor': 'middle', 'font-size': 13.5, fill: C.muted }, b.node);
    arrow([[640, 270], [640, 302]], C.ds, b.node, 2.2);
    arrow([[640, 364], [640, 402]], C.line, b.node);
    tl.fade(b, 8.6, 9.2, 0, 1);
    tl.cap(8.6, 'Its layers were trained on sequences of at most <b>' + F.train_len + ' tokens</b>. Here they have to find the right place among ' + kTok(E.n) + '.');
    var t = draftRow(tl, 12.6, 'DSpark', C.ds, C.dsFill, C.dsText);
    tl.cap(12.6, 'DSpark drafts seven tokens.');
    tl.cap(14.8, roundCaption('DSpark'));
    tl.h(ch[0], 'show', 16.2, 1);
    tl.cap(t + 2.4, averages('DSpark'));
    tl.T = t + 6.4;
  };

  BUILD.lend = function (tl) {
    var at = E.round_at, a = E.acc.LendSpark[E.rounds.LendSpark];
    inputStrip(tl);
    var ch = answer('LendSpark', 'lend', piece(0, at), [piece(at, at + a + 1)]), cnt = countObj('LendSpark');
    tl.set(cnt, 'text', 'round ' + (E.rounds.LendSpark + 1) + ' of ' + E.acc.LendSpark.length);
    tl.cap(0, intro());
    // near read
    var n = fadeObj(group());
    rbox(964, 250, 262, 78, C.dsFill, C.ds, n.node);
    txt(1095, 268, 'Near read: learned', { 'text-anchor': 'middle', 'font-weight': 700 }, n.node);
    txt(1095, 289, 'the last ' + F.window + ' tokens', { 'text-anchor': 'middle', 'font-size': 13.5 }, n.node);
    txt(1095, 309, 'own KV cache: ' + F.kv_ours, { 'text-anchor': 'middle', 'font-size': 13.5, 'font-weight': 700, fill: C.dsText }, n.node);
    arrow([[X1 + 4, 42], [X1 + 18, 42], [X1 + 18, 289], [1230, 289]], C.ds, n.node, 2.2);
    tl.fade(n, 4.2, 4.8, 0, 1);
    tl.cap(4.2, '<b>Near read.</b> Each draft layer attends to the last ' + F.window + ' tokens with its own trained heads. Its KV cache stays at <b>' + F.kv_ours + '</b> at any input length.');
    // the target's cache of the reader
    var c = fadeObj(group()), y = 196;
    txt(X0, y - 17, 'The target’s KV cache at layer ' + F.layer + ', key–value head ' + F.kv_head + ': the reader. It is there already.', { 'font-weight': 700, fill: C.lendText }, c.node);
    mk('rect', { x: X0, y: y, width: X1 - X0, height: 22, rx: 5, fill: C.lendFill, stroke: C.lend, 'stroke-width': 1.2 }, c.node);
    tl.fade(c, 8.4, 9, 0, 1);
    var cx = xs;
    // far read
    var f = fadeObj(group());
    rbox(300, 250, 330, 78, C.lendFill, C.lend, f.node);
    txt(465, 268, 'Far read: borrowed', { 'text-anchor': 'middle', 'font-weight': 700 }, f.node);
    txt(465, 289, 'frozen copies of the reader’s ' + F.heads + ' heads,', { 'text-anchor': 'middle', 'font-size': 13.5 }, f.node);
    txt(465, 309, 'asked by the drafter’s own states', { 'text-anchor': 'middle', 'font-size': 13.5 }, f.node);
    tl.fade(f, 9.4, 10, 0, 1);
    tl.cap(8.4, '<b>Far read.</b> The target has cached the whole input. Frozen copies of one of its head groups, the reader, turn the states of the draft block into queries and look for what they need.');
    // picked blocks: 1,024 positions in blocks of 64, the places are schematic except the ones the answer depends on
    var nb = parseInt(F.sel.replace(',', ''), 10) / parseInt(F.block, 10), marks = [E.source_first], seed = 7;
    if (E.issue) marks.push(E.issue_first);
    while (marks.length < nb) { seed = (seed * 16807) % 2147483647; marks.push(seed / 2147483647 * E.n); }
    var pk = fadeObj(group()), px = cx(E.source_first);
    marks.forEach(function (p, i) { mk('rect', { x: cx(p) - 2, y: y - 3, width: 5, height: 28, rx: 1.5, fill: i < (E.issue ? 2 : 1) ? C.need : C.lend, stroke: '#fff', 'stroke-width': 0.8 }, pk.node); });
    arrow(px > 320 && px < 610 ? [[px, y + 26], [px, 247]] : [[px, y + 26], [px, 235], [465, 235], [465, 247]], C.lend, pk.node, 2.2);
    tl.fade(pk, 13.4, 14.2, 0, 1);
    tl.cap(13.4, 'On long inputs, the reader’s own scores first pick ' + F.sel + ' of the ' + fmt(E.n) + ' positions, in blocks of ' + F.block + '. All draft layers then read only these.');
    // shares of the far read on the needle, measured on this question
    if (E.shares) {
      var s = fadeObj(group());
      txt(X0, 250, 'Far read on the answer’s', { 'font-size': 13, 'font-weight': 700, fill: C.lendText }, s.node);
      txt(X0, 267, 'sentence, by draft layer', { 'font-size': 13, 'font-weight': 700, fill: C.lendText }, s.node);
      E.shares.forEach(function (v, i) {
        var bx = X0 + i * 46, h = 34 * v;
        mk('rect', { x: bx, y: 334 - h, width: 34, height: Math.max(1, h), rx: 2, fill: C.lend }, s.node);
        txt(bx + 17, 326 - h, Math.round(100 * v) + '%', { 'text-anchor': 'middle', 'font-size': 12.5, 'font-weight': 700 }, s.node);
        txt(bx + 17, 345, String(i + 1), { 'text-anchor': 'middle', 'font-size': 12.5, fill: C.muted }, s.node);
      });
      tl.fade(s, 15.6, 16.2, 0, 1);
    }
    // gate and sum
    var g = fadeObj(group());
    mk('circle', { cx: 797, cy: 289, r: 21, fill: '#fff', stroke: C.ink, 'stroke-width': 1.6 }, g.node);
    txt(797, 289, '⊙', { 'text-anchor': 'middle', 'font-size': 22 }, g.node);
    txt(797, 256, 'gate', { 'text-anchor': 'middle', 'font-weight': 700, 'font-size': 14 }, g.node);
    arrow([[632, 289], [773, 289]], C.lend, g.node, 2.2);
    arrow([[962, 289], [821, 289]], C.ds, g.node, 2.2);
    mk('circle', { cx: 797, cy: 352, r: 14, fill: '#fff', stroke: C.ink, 'stroke-width': 1.6 }, g.node);
    txt(797, 352, '+', { 'text-anchor': 'middle', 'font-size': 20 }, g.node);
    arrow([[797, 311], [797, 335]], C.lend, g.node, 2.2);
    arrow([[1095, 330], [1095, 352], [814, 352]], C.ds, g.node, 2.2);
    arrow([[797, 367], [797, 403]], C.line, g.node);
    tl.fade(g, 18, 18.7, 0, 1);
    tl.cap(18, '<b>Gate.</b> The near read decides, token by token, how much of the far read to take. The two are then added.');
    var t = draftRow(tl, 22.4, 'LendSpark', C.lend, C.lendFill, C.lendText);
    tl.cap(22.4, 'LendSpark drafts seven tokens' + (KEY === 'code' ? ', in words that the input does not contain but that follow from what the function does.' : '.'));
    tl.cap(24.8, roundCaption('LendSpark'));
    tl.h(ch[0], 'show', 26, 1);
    tl.cap(t + 2.6, averages('LendSpark'));
    tl.T = t + 6.8;
  };

  // The whole answer: one bar per round, as wide as a round takes and as high as the tokens it gives.
  BUILD.race = function (tl) {
    var R = D.round, nTok = E.tokens.length, lanes = [
      { k: 'Target alone', ms: R['Target alone'].ms[ROUND], gains: E.tokens.map(function () { return 1; }), color: '#8B95A5' },
      { k: 'DSpark', ms: R.DSpark.draft[ROUND] + R.DSpark.verify[ROUND], gains: E.acc.DSpark.map(function (a) { return a + 1; }), color: C.ds },
      { k: 'LendSpark', ms: R.LendSpark.draft[ROUND] + R.LendSpark.verify[ROUND], gains: E.acc.LendSpark.map(function (a) { return a + 1; }), color: C.lend }];
    lanes.forEach(function (l) { l.total = l.ms * l.gains.length; });
    var Tmax = Math.max.apply(null, lanes.map(function (l) { return l.total; })), PX0 = 190, PX1 = 1130, play = 9, t0 = 3.2;
    var x = function (ms) { return PX0 + ms / Tmax * (PX1 - PX0); };
    inputStrip(tl);
    lanes.forEach(function (l, i) {
      var base = 244 + i * 100, unit = 7.5, w = x(l.ms) - PX0;
      txt(X0, base - 26, l.k, { 'font-weight': 700, 'font-size': 15.5 });
      txt(X0, base - 6, i ? l.gains.length + ' rounds' : nTok + ' tokens', { fill: C.muted, 'font-size': 13.5 });
      mk('path', { d: 'M' + PX0 + ',' + (base + 1) + ' H' + PX1, stroke: C.stripEdge }, null);
      var clip = mk('clipPath', { id: 'lane' + i }, defs), cr = mk('rect', { x: PX0, y: base - 70, width: 0, height: 72 }, clip), g = mk('g', { 'clip-path': 'url(#lane' + i + ')' });
      var gap = w > 6 ? 1.6 : w > 3 ? 0.8 : 0.5;
      l.gains.forEach(function (n, j) { mk('rect', { x: (PX0 + j * w).toFixed(2), y: base - n * unit, width: (w - gap).toFixed(2), height: n * unit, rx: w > 6 ? 1.5 : 0, fill: l.color }, g); });
      var o = A(cr, { width: 0 }), end = fadeObj(group());
      var s = l.total / 1000, te = t0 + l.total / Tmax * play;
      tl.k(o, 'width', t0, 0); tl.k(o, 'width', te, x(l.total) - PX0);
      txt(x(l.total) + 9, base - 12, (s < 1 ? s.toFixed(2) : s.toFixed(1)) + ' s', { 'font-weight': 800, 'font-size': 16, fill: i === 2 ? C.lendText : C.ink }, end.node);
      tl.fade(end, te, te + 0.3, 0, 1);
      l.te = te;
    });
    txt(PX0, 476, 'Each bar is one round: its width is the time of the round, its height the number of tokens it adds.', { fill: C.muted, 'font-size': 13.5 });
    ['DSpark', 'LendSpark'].forEach(function (d, i) {
      var st = starts(d), l = lanes[i + 1], ch = answer(d, i ? 'lend' : 'ds', '', st.map(function (s, j) { return piece(s, s + E.acc[d][j] + 1); })), cnt = countObj(d);
      tl.h(cnt, 'text', t0, '0 rounds');
      ch.forEach(function (o, j) { var t = t0 + (j + 1) * l.ms / Tmax * play; tl.h(o, 'show', t, 1); tl.h(cnt, 'text', t, (j + 1) + ' of ' + st.length + ' rounds'); });
    });
    var sec = function (l) { var s = l.total / 1000; return (s < 1 ? s.toFixed(2) : s.toFixed(1)) + ' s'; }, speed = play * 1000 / Tmax;
    tl.cap(0, 'Now the whole answer: <b>' + nTok + ' tokens</b>. All three write exactly the same text, since the target checks every token.');
    tl.cap(t0, 'LendSpark is done after <b>' + E.acc.LendSpark.length + ' rounds</b>, DSpark after ' + E.acc.DSpark.length + '. (Playback: ' + (speed >= 1.15 ? 'about ' + (speed < 3 ? speed.toFixed(1) : Math.round(speed)) + ' times slower than real time' : 'about real time') + '.)');
    tl.cap(t0 + play + 0.6, '<b>' + sec(lanes[2]) + '</b> with LendSpark, ' + sec(lanes[1]) + ' with DSpark and ' + sec(lanes[0]) + ' for the target alone. At this length, one round takes ' + (lanes[1].ms + 1e-9).toFixed(1) + ' ms with DSpark and ' + lanes[2].ms.toFixed(1) + ' ms with LendSpark; the target alone needs ' + lanes[0].ms.toFixed(1) + ' ms per token.');
    tl.T = t0 + play + 6;
  };

  // ---------------------------------------------------------------- rendering
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var state = { mode: 'ds', example: 'code', t: 0, playing: false, userPaused: false, visible: false, speed: 1, tl: null, last: 0, hold: 0, raf: 0, capIdx: -1, dragging: false };
  var NOTE = {
    stored: 'Drafts after the first rejected one were not recorded and are drawn as “…”.',
    picked: 'Which blocks were picked was not recorded: their places are schematic.',
    race: 'Tokens per round are those of this run. The width of a bar is the mean time of a round at ' + F.max_len + ' tokens (RULER, one H100 GPU, SGLang); the time of this request itself was not recorded.'
  };
  function setText() {
    var which = KEY === 'code' ? 'LongSWE, ' + E.repo + ', ' + E.instance : 'RULER, NIAH-Single-3';
    ui.task.innerHTML = KEY === 'code' ?
      '<b>Task:</b> here are an issue and ' + fmt(E.n) + ' tokens of the ' + esc(E.repo) + ' repository. Fix the bug. <b>Issue:</b> ' + esc(E.issue) + '.' :
      '<b>Question</b> after ' + fmt(E.n) + ' tokens of input: ' + esc(E.question);
    ui.note.textContent = 'A real run with Qwen3.5-4B (' + which + '). ' + (state.mode === 'race' ? NOTE.race : state.mode === 'lend' ? (E.acc.LendSpark[E.rounds.LendSpark] < K ? NOTE.stored + ' ' : '') + NOTE.picked + (E.shares ? ' The shares of the far read are measured on this question, with every position read.' : '') : NOTE.stored);
    ui.box.DSpark.hidden = state.mode === 'lend';
    ui.box.LendSpark.hidden = state.mode === 'ds';
    ui.answers.classList.toggle('pair', state.mode === 'race');
    ui.answers.classList.toggle('short', KEY === 'needle' || state.mode !== 'race');
  }
  function resetAll() { anims.forEach(function (o) { Object.keys(o.defaults).forEach(function (p) { o.apply(p, o.defaults[p]); }); }); }
  function render(t) {
    var tl = state.tl;
    for (var k = 0; k < tl.list.length; k++) {
      var tr = tl.list[k], v = tr.linear ? lin(tr, t) : value(tr, t);
      if (typeof v === 'number') v = Math.round(v * 1000) / 1000;
      if (v !== tr.last) { tr.last = v; tr.o.apply(tr.p, v); }
    }
    ['DSpark', 'LendSpark'].forEach(function (d) { var p = ui.text[d]; if (p.dirty) { p.dirty = false; p.scrollTop = p.scrollHeight; } });
    var idx = 0;
    for (k = 0; k < tl.caps.length; k++) if (tl.caps[k].t <= t + 1e-6) idx = k;
    if (idx !== state.capIdx) {
      state.capIdx = idx;
      ui.cap.innerHTML = tl.caps[idx].html;                         // built in this file from data.js, tokens escaped
      ui.step.textContent = (idx + 1) + ' / ' + tl.caps.length;
      Array.prototype.forEach.call(ui.ticks.children, function (b, j) { b.classList.toggle('on', j <= idx); });
    }
    if (!state.dragging) ui.scrub.value = t;
  }
  function lin(tr, t) {
    var a = tr.kf[0], b = tr.kf[tr.kf.length - 1];
    return t <= a[0] ? a[1] : t >= b[0] ? b[1] : a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]);
  }
  function build() {
    KEY = state.example; E = D.examples[KEY];
    svg.replaceChildren(); anims = [];
    root = svg; defs = mk('defs'); root = mk('g');
    ui.text.DSpark.replaceChildren(); ui.text.LendSpark.replaceChildren();
    setText();
    var tl = new TL();
    BUILD[state.mode](tl);
    tl.done();
    resetAll();
    tl.statics.forEach(function (s) { s[0].apply(s[1], s[2]); });
    tl.list.forEach(function (tr) { tr.last = null; tr.linear = tr.p === 'width' && state.mode === 'race'; });   // the lanes run at constant speed
    ['DSpark', 'LendSpark'].forEach(function (d) { ui.text[d].dirty = true; });
    state.tl = tl; state.hold = 0; state.capIdx = -1;
    ui.scrub.max = tl.T.toFixed(2);
    ui.ticks.replaceChildren();
    tl.caps.forEach(function (c, j) {
      var b = document.createElement('button');
      b.type = 'button'; b.className = 'anim-tick';
      b.style.left = 'calc(8px + (100% - 16px) * ' + (c.t / tl.T).toFixed(4) + ')';
      b.setAttribute('aria-label', 'Jump to step ' + (j + 1));
      b.addEventListener('click', function () { seek(c.t + 0.001); });
      ui.ticks.appendChild(b);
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
  function setExample(key) {
    state.example = key;
    ui.example.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', String(b.getAttribute('data-example') === key)); });
    setMode('ds');
  }
  var TOUR = ['ds', 'lend', 'race'];
  function advance() { setMode(TOUR[(TOUR.indexOf(state.mode) + 1) % TOUR.length]); }

  // On narrow screens the diagram scrolls sideways; follow the action unless the reader scrolls.
  var wrap = svg.parentNode, userScrolledAt = 0;
  ['pointerdown', 'wheel', 'touchstart'].forEach(function (ev) { wrap.addEventListener(ev, function () { userScrolledAt = Date.now(); }, { passive: true }); });
  function focusX() {
    var c = state.capIdx;
    if (state.mode === 'race') return 420;
    if (state.mode === 'ds') return c === 0 ? xs(E.source_first) : c < 3 ? 640 : 420;
    return [xs(E.source_first), 1100, 465, 465, 797, 420, 420, 300][c] || 420;
  }
  function follow(jump) {
    if (wrap.scrollWidth <= wrap.clientWidth + 4 || (!jump && Date.now() - userScrolledAt < 4000)) return;
    var scale = svg.getBoundingClientRect().width / 1280;
    var target = Math.max(0, Math.min(wrap.scrollWidth - wrap.clientWidth, focusX() * scale - wrap.clientWidth / 2));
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
  function maybeAutoplay() { if (!reduceMotion && state.visible && !state.userPaused) play(); }
  function bindGroup(g, attr, onPick) {
    g.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[' + attr + ']');
      if (btn) { onPick(btn.getAttribute(attr)); maybeAutoplay(); }
    });
  }
  bindGroup(ui.mode, 'data-mode', setMode);
  bindGroup(ui.example, 'data-example', setExample);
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
  window.LendAnim = {
    show: function (mode, example) { if (example) setExample(example); setMode(mode); },
    seek: function (t) { pause(); seek(t); },
    duration: function () { return state.tl.T; },
    captions: function () { return state.tl.caps.map(function (c) { return c.t; }); },
    caption: function () { return ui.cap.textContent; },
    pause: pause
  };
})();
