/* DeclareViT project page: interactive figures. All numbers are taken from the paper. */
(function () {
  'use strict';

  // ---------------------------------------------------------------- helpers
  function el(tag, attrs, children) {
    var node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        if (k === 'class') node.className = attrs[k];
        else if (k === 'text') node.textContent = attrs[k];
        else if (k === 'style') node.style.cssText = attrs[k];
        else node.setAttribute(k, attrs[k]);
      });
    }
    (children || []).forEach(function (c) { if (c) node.appendChild(c); });
    return node;
  }
  function svgEl(tag, attrs) {
    var node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    Object.keys(attrs || {}).forEach(function (k) { node.setAttribute(k, attrs[k]); });
    return node;
  }
  function fmt(v, d) { return v.toFixed(d); }
  // Header cell; renders "S_MAC" as S with a MAC subscript.
  function th(text) {
    var cell = el('th');
    var parts = text.split('S_MAC');
    if (parts.length === 1) { cell.textContent = text; return cell; }
    cell.appendChild(document.createTextNode(parts[0] + 'S'));
    cell.appendChild(el('sub', { text: 'MAC' }));
    cell.appendChild(document.createTextNode(parts[1]));
    return cell;
  }

  // Segmented control: buttons with aria-pressed; calls onChange(value).
  function bindSegmented(id, attr, onChange) {
    var group = document.getElementById(id);
    if (!group) return;
    group.addEventListener('click', function (e) {
      var btn = e.target.closest('button[' + attr + ']');
      if (!btn) return;
      group.querySelectorAll('button').forEach(function (b) { b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'); });
      onChange(btn.getAttribute(attr));
    });
  }
  function setSegmented(id, attr, value) {
    var group = document.getElementById(id);
    group.querySelectorAll('button').forEach(function (b) {
      b.setAttribute('aria-pressed', b.getAttribute(attr) === String(value) ? 'true' : 'false');
    });
  }

  // Shared tooltip. Content is built with DOM nodes (textContent), never innerHTML.
  var tooltip = document.getElementById('tooltip');
  // side 'left' opens the tooltip to the left of the pointer (used near a chart's right edge).
  function showTooltip(x, y, nodes, side) {
    tooltip.replaceChildren.apply(tooltip, nodes);
    tooltip.classList.add('show');
    var pad = 14;
    var w = tooltip.offsetWidth, h = tooltip.offsetHeight;
    var left = side === 'left' ? x - w - pad : x + pad, top = y + pad;
    if (left + w > window.innerWidth - 8) left = x - w - pad;
    if (left < 8) left = x + pad;
    if (top + h > window.innerHeight - 8) top = y - h - pad;
    tooltip.style.left = Math.max(8, left) + 'px';
    tooltip.style.top = Math.max(8, top) + 'px';
  }
  function hideTooltip() { tooltip.classList.remove('show'); }
  function anchorPoint(node) {
    var r = node.getBoundingClientRect();
    return [r.left + r.width / 2, r.top + r.height / 2];
  }

  // Sequential blue ramp (light -> dark) for magnitude.
  var RAMP = [
    [0.00, [243, 247, 253]], [0.10, [205, 226, 251]], [0.25, [158, 197, 244]], [0.40, [109, 167, 236]],
    [0.55, [57, 135, 229]], [0.70, [37, 106, 191]], [0.85, [24, 79, 149]], [1.00, [13, 54, 107]]
  ];
  function rampColor(v) {
    v = Math.max(0, Math.min(1, v));
    for (var i = 1; i < RAMP.length; i++) {
      if (v <= RAMP[i][0]) {
        var a = RAMP[i - 1], b = RAMP[i], t = (v - a[0]) / (b[0] - a[0]);
        var c = a[1].map(function (x, j) { return Math.round(x + (b[1][j] - x) * t); });
        return 'rgb(' + c.join(',') + ')';
      }
    }
    return 'rgb(13,54,107)';
  }

  // ---------------------------------------------------------------- 1. gradient-conflict heatmaps
  var CONFLICT = {
    cls: {
      labels: ['@2', '@4', '@6', '@8', '@10', 'Final'],
      epochs: [
        [[null, .04, .65, .54, .11, .82], [.04, null, .14, .09, .07, .93], [.65, .14, null, .00, .26, .35],
         [.54, .09, .00, null, .02, .58], [.11, .07, .26, .02, null, .53], [.82, .93, .35, .58, .53, null]],
        [[null, .00, .23, .37, .46, .44], [.00, null, .00, .00, .04, .05], [.23, .00, null, .00, .00, .00],
         [.37, .00, .00, null, .00, .00], [.46, .04, .00, .00, null, .00], [.44, .05, .00, .00, .00, null]],
        [[null, .00, .11, .32, .46, .42], [.00, null, .00, .00, .00, .04], [.11, .00, null, .00, .00, .00],
         [.32, .00, .00, null, .00, .00], [.46, .00, .00, .00, null, .00], [.42, .04, .00, .00, .00, null]]
      ]
    },
    ours: {
      labels: ['@2', '@4', '@6', '@8', '@10'],
      epochs: [
        [[null, .00, .00, .04, .09], [.00, null, .00, .00, .02], [.00, .00, null, .00, .02],
         [.04, .00, .00, null, .02], [.09, .02, .02, .02, null]],
        [[null, .00, .00, .16, .21], [.00, null, .00, .00, .02], [.00, .00, null, .00, .00],
         [.16, .00, .00, null, .00], [.21, .02, .00, .00, null]],
        [[null, .00, .00, .00, .02], [.00, null, .00, .00, .00], [.00, .00, null, .00, .00],
         [.00, .00, .00, null, .00], [.02, .00, .00, .00, null]]
      ]
    }
  };
  var EPOCH_NAMES = ['epoch 1', 'epoch 10', 'epoch 100'];
  var CONFLICT_CAPTIONS = [
    'At epoch 1, [CLS]-based exits conflict with the final objective in 82% (@2) and 93% (@4) of minibatches. DeclareViT’s exits stay between 0.00 and 0.09 on the parameters they share.',
    'At epoch 10, many [CLS] pairs have aligned, but @2–Final still conflicts in 44% of minibatches. Most DeclareViT pairs remain at or near zero; the largest is 0.21 (@2–@10).',
    'At epoch 100, @2–Final still conflicts in 42% of minibatches on backbone block 2. All DeclareViT pairs are between 0.00 and 0.02, and the frozen backbone receives no exit gradient at all.'
  ];

  function buildHeatmap(containerId, spec, which) {
    var root = document.getElementById(containerId);
    var n = spec.labels.length;
    root.style.gridTemplateColumns = '44px repeat(' + n + ', minmax(0, 1fr))';
    root.style.maxWidth = (44 + n * 62) + 'px'; // same cell size in both matrices
    root.appendChild(el('div'));
    spec.labels.forEach(function (l) { root.appendChild(el('div', { class: 'hm-label', text: l })); });
    var cells = [];
    for (var i = 0; i < n; i++) {
      root.appendChild(el('div', { class: 'hm-label row', text: spec.labels[i] }));
      for (var j = 0; j < n; j++) {
        var cell = el('div', { class: 'hm-cell' + (i === j ? ' diag' : ''), role: 'gridcell' });
        if (i !== j) {
          cell.tabIndex = 0;
          (function (cell, i, j) {
            function show(x, y) {
              var v = spec.epochs[state.epoch][i][j];
              showTooltip(x, y, [
                el('div', { class: 'tt-value', text: fmt(v, 2) }),
                el('div', { class: 'tt-label', text: 'conflict rate, ' + spec.labels[i] + ' vs ' + spec.labels[j] }),
                el('div', { class: 'tt-label', text: (which === 'cls' ? '[CLS]-based exits' : 'DeclareViT') + ', ' + EPOCH_NAMES[state.epoch] })
              ]);
            }
            cell.addEventListener('pointermove', function (e) { show(e.clientX, e.clientY); });
            cell.addEventListener('pointerleave', hideTooltip);
            cell.addEventListener('focus', function () { var p = anchorPoint(cell); show(p[0], p[1]); });
            cell.addEventListener('blur', hideTooltip);
          })(cell, i, j);
        } else {
          cell.textContent = '–';
        }
        root.appendChild(cell);
        cells.push({ node: cell, i: i, j: j });
      }
    }
    return function update(epoch) {
      cells.forEach(function (c) {
        if (c.i === c.j) return;
        var v = spec.epochs[epoch][c.i][c.j];
        c.node.style.backgroundColor = rampColor(v);
        c.node.style.color = v >= 0.45 ? '#ffffff' : '#22314d';
        c.node.textContent = fmt(v, 2);
        c.node.setAttribute('aria-label', spec.labels[c.i] + ' vs ' + spec.labels[c.j] + ': ' + fmt(v, 2));
      });
    };
  }

  var state = { epoch: 0 };
  var updCls = buildHeatmap('heatmap-cls', CONFLICT.cls, 'cls');
  var updOurs = buildHeatmap('heatmap-ours', CONFLICT.ours, 'ours');
  function renderConflict() {
    updCls(state.epoch);
    updOurs(state.epoch);
    document.getElementById('conflict-caption').textContent = CONFLICT_CAPTIONS[state.epoch];
  }
  document.getElementById('conflict-scale').style.background =
    'linear-gradient(90deg,' + RAMP.map(function (s) { return 'rgb(' + s[1].join(',') + ') ' + (s[0] * 100) + '%'; }).join(',') + ')';
  bindSegmented('epoch-toggle', 'data-epoch', function (v) { state.epoch = +v; renderConflict(); });
  renderConflict();

  // ---------------------------------------------------------------- 2. main results table (Table 1)
  // Each row: [name, cifarAcc, cifarS, inAcc, inS, foodAcc, foodS, kind]
  var TABLE1 = {
    vit: [
      ['ViT (full depth)', 91.93, 1.00, 81.77, 1.00, 91.04, 1.00, 'ref'],
      ['SDN', 88.29, 1.89, 79.20, 1.63, 89.22, 2.01],
      ['BYOT', 88.31, 1.70, 79.53, 1.64, 88.73, 1.93],
      ['ViT-EE', 88.53, 1.48, 78.56, 1.36, 88.72, 1.66],
      ['LGViT', 88.18, 1.75, 79.21, 1.36, 89.85, 1.60],
      ['COSEE', 88.48, 1.96, 79.38, 1.66, 89.44, 2.07],
      ['DMPO', 89.98, 2.07, 80.52, 1.68, 89.62, 2.20],
      ['EnViT†', 89.23, 2.05, 80.45, 1.72, 89.15, 2.20],
      ['DeclareViT (ours)', 90.02, 2.10, 80.55, 1.79, 90.31, 2.57, 'ours']
    ],
    deit: [
      ['DeiT (full depth)', 89.90, 1.00, 83.38, 1.00, 89.96, 1.00, 'ref'],
      ['SDN', 88.53, 1.61, 78.50, 1.57, 89.01, 1.68],
      ['BYOT', 87.06, 1.51, 78.03, 1.54, 88.35, 1.74],
      ['ViT-EE', 88.19, 1.24, 79.13, 1.20, 88.53, 1.42],
      ['LGViT', 88.46, 1.40, 78.85, 1.36, 88.77, 1.51],
      ['COSEE', 88.61, 1.55, 78.70, 1.58, 88.80, 1.70],
      ['DMPO', 88.87, 1.55, 80.99, 1.35, 88.89, 1.67],
      ['DeclareViT (ours)', 88.95, 1.69, 81.96, 1.59, 89.57, 2.15, 'ours']
    ],
    swin: [
      ['Swin (full depth)', 92.47, 1.00, 83.59, 1.00, 93.68, 1.00, 'ref'],
      ['SDN', 90.65, 1.23, 79.31, 1.57, 91.07, 1.72],
      ['BYOT', 87.39, 1.20, 78.40, 1.56, 89.83, 1.50],
      ['ViT-EE', 90.61, 1.42, 80.51, 1.52, 90.42, 2.07],
      ['LGViT', 90.55, 1.38, 81.23, 1.50, 91.75, 1.84],
      ['COSEE', 88.25, 1.35, 79.66, 1.57, 90.04, 1.67],
      ['DMPO', 90.62, 1.62, 81.59, 1.44, 91.39, 2.20],
      ['DeclareViT (ours)', 90.81, 1.73, 82.71, 1.58, 92.37, 2.49, 'ours']
    ]
  };

  // Marks best / second-best per column among non-reference rows (ties share the mark).
  function rankColumns(rows, cols, higherBetter) {
    var marks = rows.map(function () { return {}; });
    cols.forEach(function (c, ci) {
      var vals = [];
      rows.forEach(function (r) { if (r.kind !== 'ref') vals.push(r.v[c]); });
      var uniq = vals.filter(function (v, k) { return vals.indexOf(v) === k; })
        .sort(function (a, b) { return (higherBetter[ci] ? b - a : a - b); });
      rows.forEach(function (r, ri) {
        if (r.kind === 'ref') return;
        if (r.v[c] === uniq[0]) marks[ri][c] = 'best';
        else if (r.v[c] === uniq[1]) marks[ri][c] = 'second';
      });
    });
    return marks;
  }

  function renderTable1(backbone) {
    var table = document.getElementById('results-table');
    var rows = TABLE1[backbone].map(function (r) { return { name: r[0], v: r.slice(1, 7), kind: r[7] || '' }; });
    var marks = rankColumns(rows, [0, 1, 2, 3, 4, 5], [true, true, true, true, true, true]);
    var head1 = el('tr', null, [el('th', { text: '' }),
      el('th', { colspan: '2', text: 'CIFAR-100' }), el('th', { colspan: '2', text: 'ImageNet-1K' }), el('th', { colspan: '2', text: 'Food-101' })]);
    var head2 = el('tr', null, [el('th', { text: 'Method' })]);
    for (var k = 0; k < 3; k++) {
      head2.appendChild(th('Acc. (%) ↑'));
      head2.appendChild(th('S_MAC ↑'));
    }
    var tbody = el('tbody');
    rows.forEach(function (r, ri) {
      var tr = el('tr', { class: r.kind }, [el('td', { text: r.name })]);
      r.v.forEach(function (v, c) {
        tr.appendChild(el('td', { class: marks[ri][c] || '', text: c % 2 === 0 ? fmt(v, 2) : fmt(v, 2) + '×' }));
      });
      tbody.appendChild(tr);
    });
    table.replaceChildren(el('thead', null, [head1, head2]), tbody);
  }
  bindSegmented('backbone-toggle', 'data-backbone', renderTable1);
  renderTable1('vit');

  // ---------------------------------------------------------------- 3. wall-clock bars (Table 2)
  // [name, acc, S_MAC, gpu ms, gpu std, gpu S, cpu ms, cpu std, cpu S, kind]
  var TABLE2 = [
    ['ViT (full depth)', 81.77, 1.00, 14.62, 0.04, 1.00, 246.42, 3.85, 1.00, 'ref'],
    ['SDN', 79.20, 1.63, 9.43, 0.02, 1.55, 152.40, 1.47, 1.62],
    ['BYOT', 79.53, 1.64, 9.41, 0.02, 1.55, 152.60, 1.48, 1.61],
    ['ViT-EE', 78.56, 1.36, 11.19, 0.01, 1.31, 184.33, 2.00, 1.34],
    ['LGViT', 79.21, 1.36, 12.17, 0.00, 1.20, 196.38, 1.79, 1.25],
    ['COSEE', 79.38, 1.66, 9.29, 0.01, 1.57, 149.37, 0.63, 1.65],
    ['DMPO', 80.52, 1.68, 9.85, 0.03, 1.48, 151.41, 0.32, 1.63],
    ['DeclareViT (ours)', 80.55, 1.79, 9.20, 0.00, 1.59, 144.63, 0.70, 1.70, 'ours']
  ];
  var DEVICE_NOTES = {
    gpu: 'NVIDIA Quadro RTX 6000. DeclareViT runs in 9.20 ms per image against 14.62 ms for the unbranched ViT, the largest speed-up among early-exit methods, while also keeping the highest accuracy.',
    cpu: 'Intel Xeon Platinum 8480+, single thread. DeclareViT runs in 144.63 ms per image against 246.42 ms for the unbranched ViT, again the fastest early-exit method.'
  };
  var BAR_DOMAIN = 2.0;
  function renderLatency(device) {
    var grid = document.getElementById('latency-grid');
    var off = device === 'gpu' ? 3 : 6;
    var rows = TABLE2.slice().sort(function (a, b) {
      if ((a[9] === 'ref') !== (b[9] === 'ref')) return a[9] === 'ref' ? -1 : 1;
      return a[off + 2] - b[off + 2];
    });
    grid.replaceChildren.apply(grid, rows.map(function (r) {
      var s = r[off + 2];
      var fill = el('div', { class: 'latency-bar-fill', style: '--w:' + (s / BAR_DOMAIN * 100).toFixed(1) + '%' });
      var value = el('div', { class: 'latency-value' }, [
        el('b', { text: fmt(s, 2) + '×' }),
        el('span', { text: fmt(r[off], 2) + ' ± ' + fmt(r[off + 1], 2) + ' ms' })
      ]);
      return el('div', { class: 'latency-row ' + (r[9] || ''), role: 'listitem',
        'aria-label': r[0] + ': ' + fmt(s, 2) + 'x wall-clock speed-up, ' + fmt(r[off], 2) + ' ms, accuracy ' + fmt(r[1], 2) + '%' }, [
        el('div', { class: 'latency-method', text: r[0] }),
        el('div', { class: 'latency-acc', text: fmt(r[1], 2) + '% acc.' }),
        el('div', { class: 'latency-bar-track' }, [fill]),
        value
      ]);
    }));
    grid.setAttribute('role', 'list');
    document.getElementById('latency-note').textContent = DEVICE_NOTES[device];
  }
  bindSegmented('device-toggle', 'data-device', renderLatency);
  renderLatency('gpu');

  // ---------------------------------------------------------------- 4. per-exit accuracy chart (Table 3)
  var EXIT_X = ['@2', '@4', '@6', '@8', '@10', 'Final'];
  var HEADS = [
    { name: 'Exit query (ours)', color: '#2a78d6', ours: true, v: [60.10, 70.08, 75.71, 79.03, 81.20, 81.77], acc: 80.55, s: 1.79, p: '107M' },
    { name: '[CLS] + Linear', color: '#eb6834', v: [19.05, 42.56, 53.49, 62.57, 71.67, 81.77], acc: 78.40, s: 1.28, p: '90M' },
    { name: '[CLS] + MLP', color: '#1baf7a', v: [29.70, 50.33, 60.32, 67.12, 73.83, 81.77], acc: 79.01, s: 1.43, p: '96M' },
    { name: 'Transformer encoder', color: '#eda100', v: [60.02, 69.75, 75.02, 78.29, 80.56, 81.77], acc: 79.66, s: 1.56, p: '132M' },
    { name: 'Patch tokens + CNN', color: '#e87ba4', v: [51.29, 61.92, 69.26, 74.83, 79.60, 81.77], acc: 79.63, s: 1.48, p: '158M' }
  ];

  function renderExitChart() {
    var legend = document.getElementById('exit-legend');
    HEADS.forEach(function (h) {
      legend.appendChild(el('span', { class: 'legend-item' + (h.ours ? ' ours' : '') }, [
        el('span', { class: 'legend-key', style: 'background:' + h.color }), document.createTextNode(h.name)
      ]));
    });

    var W = 820, H = 340, m = { l: 46, r: 24, t: 16, b: 36 };
    var iw = W - m.l - m.r, ih = H - m.t - m.b;
    var yMin = 10, yMax = 90;
    function xs(i) { return m.l + (iw * i) / (EXIT_X.length - 1); }
    function ys(v) { return m.t + ih * (1 - (v - yMin) / (yMax - yMin)); }

    var svg = svgEl('svg', { viewBox: '0 0 ' + W + ' ' + H, role: 'img',
      'aria-label': 'Per-exit top-1 accuracy for five exit-head designs; exit queries are highest at every exit.' });
    [20, 40, 60, 80].forEach(function (t) {
      svg.appendChild(svgEl('line', { x1: m.l, x2: W - m.r, y1: ys(t), y2: ys(t), stroke: '#e1e0d9', 'stroke-width': 1 }));
      var lab = svgEl('text', { x: m.l - 10, y: ys(t) + 4, 'text-anchor': 'end', 'font-size': 12, fill: '#898781' });
      lab.textContent = t + '%';
      svg.appendChild(lab);
    });
    svg.appendChild(svgEl('line', { x1: m.l, x2: W - m.r, y1: ys(yMin), y2: ys(yMin), stroke: '#c3c2b7', 'stroke-width': 1 }));
    EXIT_X.forEach(function (x, i) {
      var lab = svgEl('text', { x: xs(i), y: H - 10, 'text-anchor': 'middle', 'font-size': 13, fill: '#52514e', 'font-weight': 600 });
      lab.textContent = x;
      svg.appendChild(lab);
    });

    var cross = svgEl('line', { y1: m.t, y2: m.t + ih, stroke: '#898781', 'stroke-width': 1, opacity: 0 });
    svg.appendChild(cross);

    HEADS.slice().reverse().forEach(function (h) {
      var d = h.v.map(function (v, i) { return (i ? 'L' : 'M') + xs(i).toFixed(1) + ',' + ys(v).toFixed(1); }).join('');
      svg.appendChild(svgEl('path', { d: d, fill: 'none', stroke: h.color, 'stroke-width': h.ours ? 3 : 2,
        'stroke-linejoin': 'round', 'stroke-linecap': 'round' }));
      h.v.forEach(function (v, i) {
        svg.appendChild(svgEl('circle', { cx: xs(i), cy: ys(v), r: h.ours ? 5 : 4, fill: h.color, stroke: '#ffffff', 'stroke-width': 2 }));
      });
    });

    var hit = svgEl('rect', { x: m.l - 20, y: m.t, width: iw + 40, height: ih, fill: 'transparent', tabindex: 0,
      'aria-label': 'Chart hover area; use left and right arrow keys to read values per exit' });
    svg.appendChild(hit);

    var area = document.getElementById('exit-chart');
    area.appendChild(svg);

    var cur = -1;
    function showAt(i, clientX, clientY) {
      cur = i;
      cross.setAttribute('x1', xs(i));
      cross.setAttribute('x2', xs(i));
      cross.setAttribute('opacity', 1);
      var sorted = HEADS.slice().sort(function (a, b) { return b.v[i] - a.v[i]; });
      var nodes = [el('div', { class: 'tt-head', text: 'Exit ' + EXIT_X[i] })];
      sorted.forEach(function (h) {
        nodes.push(el('div', { class: 'tt-row' }, [
          el('span', { class: 'tt-key', style: 'background:' + h.color }),
          el('span', { class: 'tt-value', text: fmt(h.v[i], 2) }),
          el('span', { class: 'tt-label', text: h.name })
        ]));
      });
      showTooltip(clientX, clientY, nodes, i >= EXIT_X.length / 2 ? 'left' : null);
    }
    function clear() { cross.setAttribute('opacity', 0); hideTooltip(); cur = -1; }
    hit.addEventListener('pointermove', function (e) {
      var r = svg.getBoundingClientRect();
      var sx = (e.clientX - r.left) * (W / r.width);
      var i = Math.round(((sx - m.l) / iw) * (EXIT_X.length - 1));
      i = Math.max(0, Math.min(EXIT_X.length - 1, i));
      showAt(i, e.clientX, e.clientY);
    });
    hit.addEventListener('pointerleave', clear);
    hit.addEventListener('blur', clear);
    hit.addEventListener('keydown', function (e) {
      if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
      e.preventDefault();
      var i = cur < 0 ? 0 : cur + (e.key === 'ArrowRight' ? 1 : -1);
      i = Math.max(0, Math.min(EXIT_X.length - 1, i));
      var r = svg.getBoundingClientRect();
      showAt(i, r.left + xs(i) * (r.width / W), r.top + m.t * (r.height / H) + 40);
    });

    // Table view (Table 3).
    var table = document.getElementById('exit-table');
    var head = el('tr', null, [el('th', { text: 'Exit head' })]);
    EXIT_X.forEach(function (x) { head.appendChild(el('th', { text: x })); });
    ['Acc. (%) ↑', 'S_MAC ↑', '#Params ↓'].forEach(function (t) { head.appendChild(th(t)); });
    var rows = HEADS.map(function (h) { return { kind: h.ours ? 'ours' : '', v: h.v.concat([h.acc, h.s, parseInt(h.p, 10)]), h: h }; });
    var marks = rankColumns(rows, [0, 1, 2, 3, 4, 6, 7, 8], [true, true, true, true, true, true, true, false]);
    var tbody = el('tbody');
    rows.forEach(function (r, ri) {
      var tr = el('tr', { class: r.kind }, [el('td', { text: r.h.name })]);
      r.v.forEach(function (v, c) {
        var txt = c === 7 ? fmt(v, 2) + '×' : c === 8 ? v + 'M' : fmt(v, 2);
        tr.appendChild(el('td', { class: marks[ri][c] || '', text: txt }));
      });
      tbody.appendChild(tr);
    });
    table.replaceChildren(el('thead', null, [head]), tbody);
  }
  renderExitChart();

  // ---------------------------------------------------------------- 5. ablation cards (Table 4)
  var ABLATIONS = [
    { title: '(a) Query-branch components', cols: ['Acc. ↑', 'S_MAC ↑'], hb: [true, true], rows: [
      ['w/o FFN', 80.41, 1.60], ['Pooling readout', 80.53, 1.48], ['Token injection', 79.82, 1.46], ['Ours', 80.55, 1.79, 'ours']] },
    { title: '(b) Query accumulation', cols: ['Acc. ↑', 'S_MAC ↑'], hb: [true, true], rows: [
      ['One-shot', 80.44, 1.71], ['Accumulative (ours)', 80.55, 1.79, 'ours']] },
    { title: '(c) Parameter sharing', cols: ['#Params ↓', 'Acc. ↑', 'S_MAC ↑'], hb: [false, true, true], rows: [
      ['None', 138, 80.79, 1.83], ['Cross-attn.', 126, 80.66, 1.83], ['FFN', 119, 80.65, 1.79], ['Both (ours)', 107, 80.55, 1.79, 'ours']] },
    { title: '(d) Training protocol', cols: ['Acc. ↑', 'S_MAC ↑'], hb: [true, true], rows: [
      ['Joint-attached', 80.12, 1.67], ['Joint-detached', 80.23, 1.72], ['Two-stage (ours)', 80.55, 1.79, 'ours']] }
  ];
  (function renderAblations() {
    var grid = document.getElementById('ablation-grid');
    ABLATIONS.forEach(function (a) {
      var nc = a.cols.length;
      var rows = a.rows.map(function (r) { return { name: r[0], v: r.slice(1, 1 + nc), kind: r[1 + nc] || '' }; });
      var idx = a.cols.map(function (_, i) { return i; });
      var marks = rankColumns(rows, idx, a.hb);
      var head = el('tr', null, [th('Variant')].concat(a.cols.map(function (c) { return th(c); })));
      var tbody = el('tbody');
      rows.forEach(function (r, ri) {
        var tr = el('tr', { class: r.kind }, [el('td', { text: r.name })]);
        r.v.forEach(function (v, c) {
          var label = a.cols[c];
          var txt = label.indexOf('Params') >= 0 ? v + 'M' : label.indexOf('S_MAC') >= 0 ? fmt(v, 2) + '×' : fmt(v, 2);
          // Only mark a single best: a column where every row ties carries no information.
          tr.appendChild(el('td', { class: marks[ri][c] === 'best' ? 'best' : '', text: txt }));
        });
        tbody.appendChild(tr);
      });
      grid.appendChild(el('div', { class: 'ablation-card' }, [
        el('h4', { text: a.title }),
        el('table', null, [el('thead', null, [head]), tbody])
      ]));
    });
  })();

  // ---------------------------------------------------------------- 6. attention viewer (Appendix H)
  var SAMPLES = {
    imagenet1k: [
      ['imagenet1k_0', 'Border terrier', '0.079', '0.046'], ['imagenet1k_1', 'warthog', '0.079', '0.029'],
      ['imagenet1k_2', 'bison', '0.079', '0.031'], ['imagenet1k_3', 'dogsled', '0.079', '0.028'],
      ['imagenet1k_4', 'ice cream', '0.079', '0.018'], ['imagenet1k_5', 'submarine', '0.079', '0.028']
    ],
    cifar100: [
      ['cifar100_0', 'otter', '0.072', '0.086'], ['cifar100_1', 'poppy', '0.072', '0.095'],
      ['cifar100_2', 'pear', '0.072', '0.061'], ['cifar100_3', 'bowl', '0.072', '0.086'],
      ['cifar100_4', 'cup', '0.072', '0.065'], ['cifar100_5', 'willow tree', '0.072', '0.063']
    ],
    food101: [
      ['food101_0', 'spring rolls', '0.089', '0.133'], ['food101_1', 'crab cakes', '0.089', '0.117'],
      ['food101_2', 'carrot cake', '0.089', '0.101'], ['food101_3', 'bread pudding', '0.089', '0.101'],
      ['food101_4', 'peking duck', '0.089', '0.103'], ['food101_5', 'macarons', '0.089', '0.080']
    ]
  };
  var EXITS = ['@2', '@4', '@6', '@8', '@10'];
  var ATT = 'static/images/attention/';
  var view = { dataset: 'imagenet1k', sample: 1, exit: 0 };

  var thumbRow = document.getElementById('thumb-row');
  var stripGrid = document.getElementById('strip-grid');

  function renderThumbs() {
    thumbRow.replaceChildren.apply(thumbRow, SAMPLES[view.dataset].map(function (s, k) {
      var b = el('button', { type: 'button', class: 'thumb', 'aria-pressed': k === view.sample ? 'true' : 'false',
        'aria-label': 'Show sample: ' + s[1] }, [
        el('img', { src: ATT + s[0] + '_input.jpg', alt: '', loading: 'lazy' }),
        el('span', { text: s[1] })
      ]);
      b.addEventListener('click', function () { view.sample = k; renderThumbs(); renderSample(); });
      return b;
    }));
  }

  function renderSample() {
    var s = SAMPLES[view.dataset][view.sample];
    var e = view.exit;
    document.getElementById('attn-input').src = ATT + s[0] + '_input.jpg';
    document.getElementById('attn-gt').textContent = '· GT: ' + s[1];
    document.getElementById('attn-cls').src = ATT + s[0] + '_cls_' + e + '.webp';
    document.getElementById('attn-query').src = ATT + s[0] + '_query_' + e + '.webp';
    document.getElementById('attn-diff').src = ATT + s[0] + '_diff_' + e + '.webp';
    document.getElementById('att-max').textContent = '≥ ' + s[2];
    document.getElementById('diff-min').textContent = '−' + s[3];
    document.getElementById('diff-max').textContent = '+' + s[3];

    var nodes = [el('div')];
    EXITS.forEach(function (x) { nodes.push(el('div', { class: 'strip-head', text: x })); });
    [['cls', 'Backbone [CLS]'], ['query', 'Exit query'], ['diff', 'Query − [CLS]']].forEach(function (row) {
      nodes.push(el('div', { class: 'strip-rowlabel', text: row[1] }));
      EXITS.forEach(function (x, k) {
        var b = el('button', { type: 'button', class: 'strip-col' + (k === e ? ' active' : ''),
          'aria-label': row[1] + ' attention at exit ' + x + '; select exit ' + x }, [
          el('img', { src: ATT + s[0] + '_' + row[0] + '_' + k + '.webp', alt: '', loading: 'lazy' })
        ]);
        b.addEventListener('click', function () { selectExit(k); });
        nodes.push(b);
      });
    });
    stripGrid.replaceChildren.apply(stripGrid, nodes);
  }
  function selectExit(k) {
    view.exit = k;
    setSegmented('exit-toggle', 'data-exit', k);
    renderSample();
  }
  bindSegmented('dataset-toggle', 'data-dataset', function (v) { view.dataset = v; view.sample = 0; renderThumbs(); renderSample(); });
  bindSegmented('exit-toggle', 'data-exit', function (v) { view.exit = +v; renderSample(); });
  setSegmented('exit-toggle', 'data-exit', view.exit);
  renderThumbs();
  renderSample();

  // Compare slider (same mechanics as INSID3).
  document.querySelectorAll('.image-compare').forEach(function (block) {
    var slider = block.querySelector('.compare-slider');
    var fg = block.querySelector('.compare-fg');
    var divider = block.querySelector('.compare-divider');
    function update(value) {
      var clip = 'inset(0 ' + (100 - value) + '% 0 0)';
      fg.style.clipPath = clip;
      fg.style.webkitClipPath = clip;
      divider.style.left = value + '%';
    }
    update(parseFloat(slider.value));
    slider.addEventListener('input', function (e) { update(parseFloat(e.target.value)); });
  });

  // ---------------------------------------------------------------- 7. BibTeX copy
  var copyBtn = document.getElementById('copy-bibtex');
  copyBtn.addEventListener('click', function () {
    var text = document.getElementById('bibtex').textContent;
    function done() { copyBtn.textContent = 'Copied'; setTimeout(function () { copyBtn.textContent = 'Copy'; }, 1500); }
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(done, function () { selectFallback(); });
    } else {
      selectFallback();
    }
    function selectFallback() {
      var range = document.createRange();
      range.selectNodeContents(document.getElementById('bibtex'));
      var sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
      try { document.execCommand('copy'); done(); } catch (err) { /* text stays selected for manual copy */ }
    }
  });
})();
