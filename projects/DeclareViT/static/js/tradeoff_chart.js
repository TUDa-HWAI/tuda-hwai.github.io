/* Accuracy–S_MAC trade-off charts, drawn from the paper's PGFPlots data in static/js/tradeoff_data.js.
   Every panel uses the same frame, margins and 12-point accuracy span, so curves are directly comparable. */
(function () {
  'use strict';

  var DATA = window.DECLAREVIT_TRADEOFF;
  var grid = document.getElementById('tc-grid');
  if (!DATA || !grid) return;
  var NS = 'http://www.w3.org/2000/svg';

  var DATASETS = [
    { key: 'cifar100', name: 'CIFAR-100' },
    { key: 'imagenet', name: 'ImageNet-1K' },
    { key: 'food101', name: 'Food-101' }
  ];
  var BACKBONE_NAME = { vit: 'ViT-B/16', deit: 'DeiT-B/16', swin: 'Swin-B' };
  // One fixed colour per method (validated categorical order) plus a marker shape as a second cue.
  var METHODS = [
    { key: 'ours', name: 'DeclareViT (ours)', color: '#2a78d6', shape: 'circle', ours: true },
    { key: 'vitee', name: 'ViT-EE', color: '#eb6834', shape: 'square' },
    { key: 'envit', name: 'EnViT†', color: '#1baf7a', shape: 'star' },
    { key: 'dmpo', name: 'DMPO', color: '#eda100', shape: 'pentagon' },
    { key: 'cosee', name: 'COSEE', color: '#e87ba4', shape: 'plus' },
    { key: 'byot', name: 'BYOT', color: '#008300', shape: 'triangle' },
    { key: 'lgvit', name: 'LGViT', color: '#6250d6', shape: 'triangleDown' },
    { key: 'sdn', name: 'SDN', color: '#e34948', shape: 'diamond' }
  ];
  var REF_COLOR = '#8a8f99';

  var W = 360, H = 286, M = { l: 50, r: 14, t: 14, b: 48 };
  var PW = W - M.l - M.r, PH = H - M.t - M.b;
  var reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------------------------------------------------------------- helpers
  function svgEl(tag, attrs, parent) {
    var n = document.createElementNS(NS, tag);
    Object.keys(attrs || {}).forEach(function (k) { n.setAttribute(k, attrs[k]); });
    if (parent) parent.appendChild(n);
    return n;
  }
  function htmlEl(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }
  function polygon(points) { return points.map(function (p) { return p[0].toFixed(2) + ',' + p[1].toFixed(2); }).join(' '); }
  function regular(n, r, rot) {
    var pts = [];
    for (var k = 0; k < n; k++) { var a = rot + k * 2 * Math.PI / n; pts.push([r * Math.cos(a), r * Math.sin(a)]); }
    return pts;
  }
  // Marker centred at (x, y); s is roughly the radius.
  function marker(shape, x, y, s, color, parent) {
    var g = svgEl('g', { transform: 'translate(' + x.toFixed(2) + ',' + y.toFixed(2) + ')' }, parent);
    var a = { fill: color, stroke: '#ffffff', 'stroke-width': 1.6, 'stroke-linejoin': 'round' };
    var up = -Math.PI / 2;
    if (shape === 'circle') { a.r = s; svgEl('circle', a, g); return g; }
    var pts;
    if (shape === 'square') pts = [[-s * 0.9, -s * 0.9], [s * 0.9, -s * 0.9], [s * 0.9, s * 0.9], [-s * 0.9, s * 0.9]];
    else if (shape === 'triangle') pts = regular(3, s * 1.3, up).map(function (p) { return [p[0], p[1] + s * 0.18]; });
    else if (shape === 'triangleDown') pts = regular(3, s * 1.3, -up).map(function (p) { return [p[0], p[1] - s * 0.18]; });
    else if (shape === 'diamond') pts = [[0, -s * 1.3], [s * 1.1, 0], [0, s * 1.3], [-s * 1.1, 0]];
    else if (shape === 'pentagon') pts = regular(5, s * 1.15, up);
    else if (shape === 'star') {
      pts = [];
      for (var k = 0; k < 10; k++) {
        var rr = k % 2 ? s * 0.62 : s * 1.5, ang = up + k * Math.PI / 5;
        pts.push([rr * Math.cos(ang), rr * Math.sin(ang)]);
      }
    } else if (shape === 'plus') {
      var q = s * 0.45, L = s * 1.25;
      pts = [[-q, -L], [q, -L], [q, -q], [L, -q], [L, q], [q, q], [q, L], [-q, L], [-q, q], [-L, q], [-L, -q], [-q, -q]];
    }
    a.points = polygon(pts);
    svgEl('polygon', a, g);
    return g;
  }
  function mathText(x, y, cls, parent, parts) {
    var t = svgEl('text', { x: x, y: y, 'class': cls }, parent);
    parts.forEach(function (p) {
      var span = svgEl('tspan', p[1] === 'sub' ? { 'font-size': '72%', dy: 3.5 } : p[1] === 'back' ? { dy: -3.5 } : {}, t);
      if (p[2]) span.setAttribute('font-style', 'italic');
      span.textContent = p[0];
    });
    return t;
  }

  // ---------------------------------------------------------------- state
  var state = { backbone: 'vit', hidden: {}, focus: null, panels: [] };
  var tooltip = document.getElementById('tooltip');
  var legend = document.getElementById('tc-legend');

  function showTooltip(x, y, nodes) {
    if (!tooltip) return;
    tooltip.replaceChildren.apply(tooltip, nodes);
    tooltip.classList.add('show');
    var pad = 14, w = tooltip.offsetWidth, h = tooltip.offsetHeight;
    var left = x + pad, top = y + pad;
    if (left + w > window.innerWidth - 8) left = x - w - pad;
    if (top + h > window.innerHeight - 8) top = y - h - pad;
    tooltip.style.left = Math.max(8, left) + 'px';
    tooltip.style.top = Math.max(8, top) + 'px';
  }
  function hideTooltip() { if (tooltip) tooltip.classList.remove('show'); }

  function applyFocus() {
    state.panels.forEach(function (p) {
      p.groups.forEach(function (g) {
        g.node.style.opacity = !state.focus || g.key === state.focus ? '1' : (g.key === 'backbone' ? '0.45' : '0.13');
      });
    });
  }
  function setFocus(key) { state.focus = key; applyFocus(); }

  // ---------------------------------------------------------------- one panel
  function buildPanel(bb, ds) {
    var P = DATA[bb] && DATA[bb][ds.key];
    var wrap = htmlEl('div', 'tc-panel');
    wrap.appendChild(htmlEl('div', 'tc-title', ds.name));
    var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, 'class': 'tc-svg', role: 'img',
      'aria-label': 'Top-1 accuracy against MAC speed-up on ' + ds.name + ' with ' + BACKBONE_NAME[bb] + '. Hover a point to read its values.' });
    wrap.appendChild(svg);
    var panel = { svg: svg, groups: [], points: [] };
    if (!P) {
      svgEl('rect', { x: M.l, y: M.t, width: PW, height: PH, rx: 8, 'class': 'tc-empty' }, svg);
      svgEl('text', { x: M.l + PW / 2, y: M.t + PH / 2, 'class': 'tc-axis-title' }, svg).textContent = 'No curve data';
      return { el: wrap, panel: panel };
    }
    function sx(v) { return M.l + (v - P.x[0]) / (P.x[1] - P.x[0]) * PW; }
    function sy(v) { return M.t + (1 - (v - P.y[0]) / (P.y[1] - P.y[0])) * PH; }

    P.xticks.forEach(function (v) {
      svgEl('line', { x1: sx(v), y1: M.t, x2: sx(v), y2: M.t + PH, 'class': 'tc-grid-v' }, svg);
      svgEl('text', { x: sx(v), y: M.t + PH + 14, 'class': 'tc-xtick' }, svg).textContent = v.toFixed(1);
    });
    P.yticks.forEach(function (v) {
      svgEl('line', { x1: M.l, y1: sy(v), x2: W - M.r, y2: sy(v), 'class': 'tc-grid-h' }, svg);
      svgEl('text', { x: M.l - 8, y: sy(v), 'class': 'tc-ytick' }, svg).textContent = String(v);
    });
    svgEl('line', { x1: M.l, y1: M.t + PH, x2: W - M.r, y2: M.t + PH, 'class': 'tc-axis' }, svg);
    mathText(M.l + PW / 2, H - 9, 'tc-axis-title', svg, [['MAC speed-up  ', ''], ['S', '', true], ['MAC', 'sub']]);
    var yt = svgEl('text', { x: 0, y: 0, 'class': 'tc-axis-title', transform: 'translate(13,' + (M.t + PH / 2) + ') rotate(-90)' }, svg);
    yt.textContent = 'Top-1 accuracy (%)';

    var layer = svgEl('g', {}, svg);
    METHODS.slice().reverse().forEach(function (m) {
      var pts = P.series[m.key];
      if (!pts || state.hidden[m.key]) return;
      var g = svgEl('g', { 'class': 'tc-series' }, layer);
      var d = pts.map(function (p, i) { return (i ? 'L' : 'M') + sx(p[0]).toFixed(2) + ',' + sy(p[1]).toFixed(2); }).join('');
      svgEl('path', { d: d, 'class': 'tc-line', stroke: m.color, 'stroke-width': m.ours ? 3 : 1.8 }, g);
      pts.forEach(function (p) {
        marker(m.shape, sx(p[0]), sy(p[1]), m.ours ? 4.4 : 3.5, m.color, g);
        panel.points.push({ m: m, x: p[0], y: p[1], px: sx(p[0]), py: sy(p[1]) });
      });
      panel.groups.push({ key: m.key, node: g });
    });
    var ref = P.series.backbone && P.series.backbone[0];
    if (ref) {
      var rg = svgEl('g', { 'class': 'tc-series' }, layer);
      marker('triangle', sx(ref[0]), sy(ref[1]), 4.6, REF_COLOR, rg);
      panel.groups.push({ key: 'backbone', node: rg });
      panel.points.push({ m: { key: 'backbone', name: BACKBONE_NAME[bb] + ', full depth', color: REF_COLOR }, x: ref[0], y: ref[1], px: sx(ref[0]), py: sy(ref[1]) });
    }
    var ring = svgEl('circle', { r: 8, fill: 'none', 'stroke-width': 2, opacity: 0, 'pointer-events': 'none' }, svg);

    // Hover: the nearest point within reach, so readers do not have to hit a 7px marker.
    svg.addEventListener('pointermove', function (ev) {
      var ctm = svg.getScreenCTM();
      if (!ctm) return;
      var pt = svg.createSVGPoint();
      pt.x = ev.clientX; pt.y = ev.clientY;
      var v = pt.matrixTransform(ctm.inverse());
      var best = null, bd = 22 * 22;
      panel.points.forEach(function (q) {
        if (state.hidden[q.m.key]) return;
        var dd = (q.px - v.x) * (q.px - v.x) + (q.py - v.y) * (q.py - v.y);
        if (dd < bd) { bd = dd; best = q; }
      });
      if (!best) { ring.setAttribute('opacity', 0); hideTooltip(); if (!state.legendFocus) setFocus(null); return; }
      ring.setAttribute('cx', best.px);
      ring.setAttribute('cy', best.py);
      ring.setAttribute('stroke', best.m.color);
      ring.setAttribute('opacity', 1);
      setFocus(best.m.key);
      var key = htmlEl('span', 'tt-key');
      key.style.background = best.m.color;
      var head = htmlEl('div', 'tt-row tt-head');
      head.appendChild(key);
      head.appendChild(document.createTextNode(best.m.name));
      var r1 = htmlEl('div', 'tt-row');
      r1.appendChild(htmlEl('span', 'tt-value', best.y.toFixed(2) + '%'));
      r1.appendChild(htmlEl('span', 'tt-label', 'top-1 accuracy'));
      var r2 = htmlEl('div', 'tt-row');
      r2.appendChild(htmlEl('span', 'tt-value', best.x.toFixed(2) + '×'));
      r2.appendChild(htmlEl('span', 'tt-label', 'MAC speed-up on ' + ds.name));
      showTooltip(ev.clientX, ev.clientY, [head, r1, r2]);
    });
    svg.addEventListener('pointerleave', function () {
      ring.setAttribute('opacity', 0);
      hideTooltip();
      if (!state.legendFocus) setFocus(null);
    });
    return { el: wrap, panel: panel };
  }

  // ---------------------------------------------------------------- legend, table view, render
  function legendKey(m) {
    var s = svgEl('svg', { viewBox: '0 0 28 14', 'class': 'tc-key', 'aria-hidden': 'true' });
    svgEl('line', { x1: 1.5, y1: 7, x2: 26.5, y2: 7, stroke: m.color, 'stroke-width': m.ours ? 3 : 2, 'stroke-linecap': 'round' }, s);
    marker(m.shape, 14, 7, m.ours ? 4.2 : 3.6, m.color, s);
    return s;
  }

  function buildLegend() {
    legend.replaceChildren();
    METHODS.forEach(function (m) {
      var present = DATASETS.some(function (ds) { return DATA[state.backbone][ds.key] && DATA[state.backbone][ds.key].series[m.key]; });
      if (!present) return;
      var b = htmlEl('button', 'tc-item' + (m.ours ? ' ours' : ''));
      b.type = 'button';
      b.setAttribute('aria-pressed', state.hidden[m.key] ? 'false' : 'true');
      b.setAttribute('aria-label', (state.hidden[m.key] ? 'Show ' : 'Hide ') + m.name.replace('†', ''));
      b.appendChild(legendKey(m));
      b.appendChild(htmlEl('span', 'tc-name', m.name));
      b.addEventListener('click', function () {
        state.hidden[m.key] = !state.hidden[m.key];
        state.legendFocus = false;
        render(false);
      });
      b.addEventListener('mouseenter', function () { if (!state.hidden[m.key]) { state.legendFocus = true; setFocus(m.key); } });
      b.addEventListener('mouseleave', function () { state.legendFocus = false; setFocus(null); });
      b.addEventListener('focus', function () { if (!state.hidden[m.key]) { state.legendFocus = true; setFocus(m.key); } });
      b.addEventListener('blur', function () { state.legendFocus = false; setFocus(null); });
      legend.appendChild(b);
    });
    var ref = htmlEl('span', 'tc-item tc-ref');
    var rs = svgEl('svg', { viewBox: '0 0 28 14', 'class': 'tc-key', 'aria-hidden': 'true' });
    marker('triangle', 14, 7, 4.2, REF_COLOR, rs);
    ref.appendChild(rs);
    ref.appendChild(htmlEl('span', 'tc-name', BACKBONE_NAME[state.backbone] + ' (full depth)'));
    legend.appendChild(ref);
  }

  function render(animate) {
    hideTooltip();
    state.focus = null;
    state.panels = [];
    grid.replaceChildren();
    DATASETS.forEach(function (ds) {
      var built = buildPanel(state.backbone, ds);
      grid.appendChild(built.el);
      state.panels.push(built.panel);
    });
    if (animate && !reduceMotion) drawIn();
    buildLegend();
  }

  // Lines draw from left to right and markers fade in once the panels are in the page.
  function drawIn() {
    var paths = grid.querySelectorAll('.tc-line');
    Array.prototype.forEach.call(paths, function (p) {
      var len = p.getTotalLength();
      p.style.strokeDasharray = len + ' ' + len;
      p.style.strokeDashoffset = String(len);
    });
    grid.getBoundingClientRect(); // commit the start state before transitioning
    Array.prototype.forEach.call(paths, function (p) {
      p.classList.add('draw');
      p.style.strokeDashoffset = '0';
      p.addEventListener('transitionend', function done() {
        p.classList.remove('draw');
        p.style.strokeDasharray = '';
        p.style.strokeDashoffset = '';
        p.removeEventListener('transitionend', done);
      });
    });
    Array.prototype.forEach.call(grid.querySelectorAll('.tc-svg'), function (s) { s.classList.add('enter'); });
  }

  var toggle = document.getElementById('backbone-toggle');
  if (toggle) {
    var pressed = toggle.querySelector('button[aria-pressed="true"]');
    if (pressed) state.backbone = pressed.getAttribute('data-backbone');
    toggle.addEventListener('click', function (ev) {
      var btn = ev.target.closest('button[data-backbone]');
      if (!btn || btn.getAttribute('data-backbone') === state.backbone) return;
      state.backbone = btn.getAttribute('data-backbone');
      render(true);
    });
  }
  render(true);
})();
