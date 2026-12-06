// SkimPrefill project page: charts and tables drawn from window.SKIM (static/js/data.js, built by tools/build_data.py).
// Helpers follow the DeclareViT and TACKFlash pages; the animation of the method is in method_anim.js.
(function () {
  'use strict';

  const D = window.SKIM;
  const SVGNS = 'http://www.w3.org/2000/svg';
  // one colour per method, as in the paper's figures (palettes.json, "SkimPrefill")
  // phones get charts drawn for their width (text stays at its size), redrawn when the width crosses the breakpoint
  const PHONE = window.matchMedia ? window.matchMedia('(max-width: 560px)') : null;
  const phone = () => !!(PHONE && PHONE.matches);
  const MID = window.matchMedia ? window.matchMedia('(max-width: 900px)') : null;
  const mid = () => !!(MID && MID.matches);
  const COLOR = { 'Full input': '#222222', FastV: '#C9A227', FlexSelect: '#8E5BA8', SGP: '#B5651D', SpecPrefill: '#2A8FA3', SkimPrefill: '#2E7D4F' };
  const SHAPE = { 'Full input': 'ring', FastV: 'triangle', FlexSelect: 'square', SGP: 'circle', SpecPrefill: 'diamond', SkimPrefill: 'star' };
  const METHODS = ['Full input', 'FastV', 'FlexSelect', 'SGP', 'SpecPrefill', 'SkimPrefill'];
  const BASELINES = ['FastV', 'FlexSelect', 'SGP', 'SpecPrefill'];
  const TARGETS = D.targets;
  const CATS = D.categories;
  const PREP = '#b9c0cc';

  // ---------------------------------------------------------------- helpers
  function el(tag, attrs, children) {
    const node = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined || v === false) continue;
      if (k === 'text') node.textContent = v;
      else if (k === 'html') node.innerHTML = v;
      else node.setAttribute(k, v === true ? '' : v);
    }
    for (const child of [].concat(children || [])) {
      if (child === null || child === undefined) continue;
      node.appendChild(typeof child === 'string' ? document.createTextNode(child) : child);
    }
    return node;
  }
  function svgEl(tag, attrs, children) {
    const node = document.createElementNS(SVGNS, tag);
    for (const [k, v] of Object.entries(attrs || {})) {
      if (v === null || v === undefined) continue;
      if (k === 'text') node.textContent = v; else node.setAttribute(k, v);
      // stylesheet classes (index.css) set text-anchor and fill on chart text; an inline style wins over them
      if (tag === 'text' && (k === 'text-anchor' || k === 'fill')) node.style.setProperty(k, v);
    }
    for (const child of [].concat(children || [])) if (child) node.appendChild(child);
    return node;
  }
  const f1 = (v) => v.toFixed(1);
  const f2 = (v) => v.toFixed(2);
  const fx = (v) => f1(v) + '×';
  const fs = (v) => f2(v) + ' s';
  const fint = (v) => Math.round(v).toLocaleString('en-US');
  const fk = (v) => f1(v / 1000) + 'K';
  const signed = (v) => (v > 0 ? '+' : v < 0 ? '−' : '±') + f1(Math.abs(v));
  const rangeOf = (vals, fmt, unit) => {
    const lo = Math.min(...vals), hi = Math.max(...vals);
    return fmt(lo) === fmt(hi) ? fmt(lo) + (unit || '') : fmt(lo) + '–' + fmt(hi) + (unit || '');
  };
  const row = (target, name) => D.main[target].find((r) => r.name === name);
  const tta = (target, name) => D.tta[target].find((r) => r.name === name);
  function listJoin(items) { return items.length < 3 ? items.join(' and ') : items.slice(0, -1).join(', ') + ' and ' + items[items.length - 1]; }

  function bindSegmented(id, attr, onChange) {
    const root = document.getElementById(id);
    root.querySelectorAll('button').forEach((button) => {
      button.addEventListener('click', () => {
        root.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === button ? 'true' : 'false'));
        onChange(button.dataset[attr]);
      });
    });
    const pressed = root.querySelector('button[aria-pressed="true"]') || root.querySelector('button');
    return pressed.dataset[attr];
  }
  function segmented(id, attr, values, current, onChange, label) {
    const root = el('div', { class: 'segmented', id, role: 'group', 'aria-label': label },
      values.map((v) => el('button', { type: 'button', ['data-' + attr]: v, 'aria-pressed': v === current ? 'true' : 'false', text: v })));
    root.querySelectorAll('button').forEach((button) => button.addEventListener('click', () => {
      root.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', b === button ? 'true' : 'false'));
      onChange(button.dataset[attr]);
    }));
    return root;
  }

  const tooltip = document.getElementById('tooltip');
  function showTooltip(event, lines) {
    tooltip.replaceChildren(...lines.map((line) => (typeof line === 'string' ? el('div', { text: line }) : line)));
    tooltip.classList.add('show');
    const pad = 14;
    const w = tooltip.offsetWidth || 200, h = tooltip.offsetHeight || 80;
    let x = event.clientX + pad, y = event.clientY + pad;
    if (x + w > window.innerWidth - 8) x = event.clientX - w - pad;
    if (y + h > window.innerHeight - 8) y = event.clientY - h - pad;
    tooltip.style.left = Math.max(4, x) + 'px';
    tooltip.style.top = Math.max(4, y) + 'px';
  }
  function hideTooltip() { tooltip.classList.remove('show'); }
  function tipRow(color, label, value, bold) {
    return el('div', { class: 'tip-row' }, [
      el('span', { class: 'tip-key', style: `background:${color}` }),
      el(bold ? 'strong' : 'span', { text: label + ': ' }),
      el('span', { text: value }),
    ]);
  }
  function hover(node, lines) {
    node.addEventListener('mousemove', (e) => showTooltip(e, typeof lines === 'function' ? lines() : lines));
    node.addEventListener('mouseleave', hideTooltip);
    return node;
  }

  function marker(shape, x, y, color, size) {
    const r = size / 2;
    const common = { fill: color, stroke: '#ffffff', 'stroke-width': 1.6 };
    if (shape === 'ring') return svgEl('circle', { cx: x, cy: y, r: r * 0.85, fill: '#ffffff', stroke: color, 'stroke-width': 2.2 });
    if (shape === 'square') return svgEl('rect', { x: x - r * 0.85, y: y - r * 0.85, width: r * 1.7, height: r * 1.7, rx: 1.5, ...common });
    if (shape === 'diamond') return svgEl('path', { d: `M${x} ${y - r * 1.15}L${x + r * 1.15} ${y}L${x} ${y + r * 1.15}L${x - r * 1.15} ${y}Z`, ...common });
    if (shape === 'triangle') return svgEl('path', { d: `M${x} ${y - r * 1.2}L${x + r * 1.1} ${y + r * 0.8}L${x - r * 1.1} ${y + r * 0.8}Z`, ...common });
    if (shape === 'star') {
      const pts = [];
      for (let k = 0; k < 10; k++) {
        const rr = k % 2 ? r * 0.55 : r * 1.35, a = -Math.PI / 2 + k * Math.PI / 5;
        pts.push(`${(x + rr * Math.cos(a)).toFixed(1)},${(y + rr * Math.sin(a)).toFixed(1)}`);
      }
      return svgEl('polygon', { points: pts.join(' '), ...common });
    }
    return svgEl('circle', { cx: x, cy: y, r: r, ...common });
  }
  function legendKey(name, opts) {
    const o = opts || {};
    const s = svgEl('svg', { class: 'tc-key', viewBox: '0 0 24 12', 'aria-hidden': 'true' });
    if (o.line !== false) s.appendChild(svgEl('line', { x1: 1, y1: 6, x2: 23, y2: 6, stroke: o.color || COLOR[name], 'stroke-width': 2, 'stroke-dasharray': o.dash || null }));
    s.appendChild(marker(o.shape || SHAPE[name], 12, 6, o.color || COLOR[name], 9));
    return s;
  }
  function legendItems(items) {
    // items: [{name, color, shape, dash, line, ours}]
    return items.map((it) => el('span', { class: 'tc-item tc-ref' + (it.ours ? ' ours' : '') }, [legendKey(it.name, it), el('span', { class: 'tc-name', text: it.label || it.name })]));
  }
  function swatch(color, label, pattern) {
    return el('span', { class: 'seg-key' }, [el('span', { class: 'seg-swatch', style: pattern || `background:${color}` }), label]);
  }

  function tableParts(head, rows) {
    const thead = el('thead', {}, head.map((hr) => el('tr', {}, hr.map((c) => el('th', { colspan: c.colspan || null, class: c.cls || null, html: c.text })))));
    const tbody = el('tbody', {}, rows.map((r) => el('tr', { class: r.cls || null }, r.cells.map((c) => el('td', { class: c.cls || null, html: c.text })))));
    return [thead, tbody];
  }
  function table(id, head, rows) { document.getElementById(id).replaceChildren(...tableParts(head, rows)); }
  function tableEl(head, rows) { return el('table', { class: 'results-table compact' }, tableParts(head, rows)); }
  const methodCell = (name) => `<span class="method-key" style="background:${COLOR[name] || '#9aa3b2'}"></span>${name}`;

  // ---------------------------------------------------------------- numbers in the prose
  function fillFacts() {
    const S = D.setup, T = D.ttft_split;
    const sp = TARGETS.map((t) => row(t, 'SkimPrefill').speedup);
    const facts = {
      budget: S.budget_pct + '%',
      speedups: listJoin(sp.map(fx)),
      speedup_range: rangeOf(sp, f1, '×'),
      acc_moves: listJoin(TARGETS.map((t) => `${f1(row(t, 'Full input').avg)} → ${f1(row(t, 'SkimPrefill').avg)}`)),
      finding_n: String(D.finding.n),
      vl_full_ttft: fs(T['Full input'].total),
      vl_flex_select: fs(T.FlexSelect.select),
      vl_flex_prefill: fs(T.FlexSelect.prefill),
      vl_flex_ttft: fs(T.FlexSelect.total),
      vl_skim_select: fs(T.SkimPrefill.select),
      ev_fit: fint(S.ev_fit), ev_q: fint(S.ev_q),
      sel_layers: `the first ${S.selector_layers} of its ${S.selector_total_layers} layers`,
      gdn_of_run: S.gdn_of_run,
      head: String(S.head), layer: String(S.layer),
      q_tokens: String(S.q_tokens), n_calib: String(S.n_calib), alpha: S.alpha, tau: S.tau.replace('-', '−'), W: String(S.W),
      n_timing: String(S.n_timing), n_test: fint(S.n_test), n_datasets: String(S.n_datasets), max_reason: String(S.max_reason),
      ex_units: fint(D.example.n_images + D.example.n_text),
      paper_rev: D.paper_rev,
      acknowledgement: D.acknowledgement,
    };
    document.querySelectorAll('[data-fill]').forEach((n) => {
      const v = facts[n.dataset.fill];
      if (v === undefined) throw new Error('no fact ' + n.dataset.fill);
      n.textContent = v;
    });
    document.getElementById('abstract-text').textContent = D.abstract;
  }

  // ---------------------------------------------------------------- generic charts
  function hbarChart(groups, max, opts) {
    // HTML bar rows: groups [{label, bars: [{name, value, color, strong, extra, tip}]}]; opts {fmt, ref: {value, label}}
    const o = opts || {};
    const fmt = o.fmt || f1;
    // one width for the note column of every row, so that all tracks of a chart have the same length and scale
    const extraLen = Math.max(0, ...groups.flatMap((g) => g.bars.map((b) => (b.extra || '').length)));
    const box = el('div', { class: 'hbars', style: extraLen ? `--extra-w:${(0.47 * extraLen + 0.2).toFixed(1)}em` : null }, groups.map((g) => el('div', { class: 'hbar-group' }, [
      g.label ? el('div', { class: 'hbar-group-label', text: g.label }) : null,
      ...g.bars.map((b) => {
        const ref = g.ref !== undefined ? g.ref : o.ref ? o.ref.value : null;
        const track = el('span', { class: 'hbar-track' }, [
          el('span', { class: 'hbar-fill', style: `width:${Math.max(0, Math.min(100, 100 * b.value / max)).toFixed(1)}%;background:${b.color}` }),
          ref !== null && ref !== undefined ? el('span', { class: 'hbar-ref', style: `left:${(100 * ref / max).toFixed(1)}%` }) : null,
        ]);
        const r = el('div', { class: 'hbar' + (b.strong ? ' strong' : '') + (extraLen ? ' has-extra' : '') }, [
          el('span', { class: 'hbar-name', text: b.name }), track, el('span', { class: 'hbar-val', text: fmt(b.value) }),
          extraLen ? el('span', { class: 'hbar-extra', text: b.extra || '' }) : null,
        ]);
        return hover(r, b.tip || [el('strong', { text: b.name }), (g.label ? g.label + ': ' : '') + fmt(b.value)].concat(b.extra ? [b.extra] : [])
          .concat(ref !== null && ref !== undefined && o.ref ? [`${o.ref.label}: ${fmt(ref)}`] : []));
      }),
    ])));
    return box;
  }

  function placeLabels(items, bounds, obstacles) {
    // items: [{x, y, text, w}] in SVG units; picks a side for every label so that labels, markers and the drawn lines
    // (obstacles: small boxes along each line) do not overlap
    const boxes = items.map((it) => ({ x0: it.x - 8, x1: it.x + 8, y0: it.y - 8, y1: it.y + 8 })).concat(obstacles || []);
    const overlap = (a, b) => a.x0 < b.x1 && b.x0 < a.x1 && a.y0 < b.y1 && b.y0 < a.y1;
    const order = items.map((_, i) => i).sort((a, b) => (items[b].prio || 0) - (items[a].prio || 0));
    for (const i of order) {
      const it = items[i], w = it.w || it.text.length * 7.4, h = 15;
      const cands = [[12, 0, 'start'], [-12, 0, 'end'], [0, -17, 'middle'], [0, 18, 'middle'], [12, -14, 'start'], [12, 14, 'start'], [-12, -14, 'end'], [-12, 14, 'end']];
      let pick = null;
      for (const [dx, dy, anchor] of cands) {
        const x0 = anchor === 'start' ? it.x + dx : anchor === 'end' ? it.x + dx - w : it.x - w / 2;
        const b = { x0, x1: x0 + w, y0: it.y + dy - h / 2, y1: it.y + dy + h / 2 };
        if (b.x0 < bounds.x0 || b.x1 > bounds.x1 || b.y0 < bounds.y0 || b.y1 > bounds.y1) continue;
        if (boxes.some((o) => overlap(o, b))) continue;
        pick = { dx, dy, anchor, b };
        break;
      }
      if (!pick) pick = { dx: 12, dy: 0, anchor: 'start', b: { x0: it.x, x1: it.x, y0: it.y, y1: it.y } };
      boxes.push(pick.b);
      it.dx = pick.dx; it.dy = pick.dy; it.anchor = pick.anchor;
    }
    return items;
  }

  function scatterChart(opts) {
    // opts: {points: [{label, x, y, color, shape, bold, tip}], lines: [{xs, ys, color, dash}], xTicks, xMin, xMax, yMin, yMax, yTick,
    //        xTitle, yTitle, refY: {value, label}, W, H}
    const W = phone() ? 360 : opts.W || 560, H = phone() ? 330 : opts.H || 360, m = { l: 54, r: 18, t: 16, b: 50 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const lx = (v) => Math.log2(v);
    const X = (v) => m.l + iw * (lx(v) - lx(opts.xMin)) / (lx(opts.xMax) - lx(opts.xMin));
    const Y = (v) => m.t + ih * (1 - (v - opts.yMin) / (opts.yMax - opts.yMin));
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tc-svg', role: 'img', 'aria-label': opts.aria || `${opts.yTitle} against ${opts.xTitle}` });
    for (let v = opts.yMin; v <= opts.yMax + 1e-9; v += opts.yTick) {
      svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: 'tc-grid-h' }));
      svg.appendChild(svgEl('text', { x: m.l - 8, y: Y(v), class: 'tc-ytick', text: String(Math.round(v * 10) / 10) }));
    }
    opts.xTicks.forEach((v) => {
      svg.appendChild(svgEl('line', { x1: X(v), x2: X(v), y1: m.t, y2: m.t + ih, class: 'tc-grid-v' }));
      svg.appendChild(svgEl('text', { x: X(v), y: m.t + ih + 16, class: 'tc-xtick', text: v + '×' }));
    });
    svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + iw, y1: m.t + ih, y2: m.t + ih, class: 'tc-axis' }));
    svg.appendChild(svgEl('text', { x: m.l + iw / 2, y: H - 8, class: 'tc-axis-title', text: opts.xTitle }));
    svg.appendChild(svgEl('text', { x: 13, y: m.t + ih / 2, class: 'tc-axis-title', transform: `rotate(-90 13 ${m.t + ih / 2})`, text: opts.yTitle }));
    if (opts.refY) {
      svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + iw, y1: Y(opts.refY.value), y2: Y(opts.refY.value), class: 'ref-line' }));
    }
    (opts.lines || []).forEach((ln) => svg.appendChild(svgEl('polyline', { points: ln.xs.map((x, i) => `${X(x)},${Y(ln.ys[i])}`).join(' '), class: 'tc-line', stroke: ln.color, 'stroke-width': ln.width || 2, 'stroke-dasharray': ln.dash || null })));
    const pts = opts.points.map((p) => ({ ...p, px: X(p.x), py: Y(p.y) }));
    pts.forEach((p) => svg.appendChild(marker(p.shape, p.px, p.py, p.color, p.bold ? 14 : 11)));
    // points along every line and the reference line, so that no label sits on a line
    const along = (x0, y0, x1, y1) => {
      const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 6)), out = [];
      for (let i = 0; i <= n; i++) { const x = x0 + (x1 - x0) * i / n, y = y0 + (y1 - y0) * i / n; out.push({ x0: x - 2, x1: x + 2, y0: y - 2, y1: y + 2 }); }
      return out;
    };
    const obstacles = (opts.lines || []).flatMap((ln) => ln.xs.slice(1).flatMap((x, i) => along(X(ln.xs[i]), Y(ln.ys[i]), X(x), Y(ln.ys[i + 1]))));
    if (opts.refY) obstacles.push(...along(m.l, Y(opts.refY.value), m.l + iw, Y(opts.refY.value)));
    const labels = placeLabels(pts.filter((p) => p.label).map((p) => ({ x: p.px, y: p.py, text: p.label, prio: p.bold ? 2 : 1, w: p.label.length * (p.bold ? 7.9 : 7.3) })),
      { x0: m.l + 2, x1: W - 2, y0: 2, y1: m.t + ih - 2 }, obstacles);
    labels.forEach((l) => {
      const p = pts.find((q) => q.label === l.text);
      svg.appendChild(svgEl('text', { x: l.x + l.dx, y: l.y + l.dy, class: 'end-label' + (p.bold ? '' : ' muted-label'), 'text-anchor': l.anchor, fill: p.labelColor || null, text: l.text }));
    });
    pts.forEach((p) => svg.appendChild(hover(svgEl('circle', { cx: p.px, cy: p.py, r: 13, class: 'hit' }), p.tip || [el('strong', { text: p.label }), `${opts.yTitle}: ${f1(p.y)}`, `${opts.xTitle}: ${fx(p.x)}`])));
    return svg;
  }

  // ---------------------------------------------------------------- observations
  function analysisRow(meta) {
    // meta: {source, title, text, fig, table: [head, rows], wide, controls}
    return el('article', { class: 'analysis-row' + (meta.wide ? ' wide' : '') }, [
      el('div', { class: 'analysis-text' }, [el('div', { class: 'analysis-source', text: meta.source }), el('h3', { text: meta.title }), el('p', { html: meta.text })]),
      el('div', { class: 'analysis-fig' }, [meta.controls ? el('div', { class: 'row-controls' }, [meta.controls]) : null, meta.fig,
        meta.table ? el('details', { class: 'table-details' }, [el('summary', { text: 'Show as table' }), el('div', { class: 'table-wrap' }, [tableEl(...meta.table)])]) : null]),
    ]);
  }

  function stackBars(rowsIn, opts) {
    // HTML rows of stacked segments: rowsIn [{name, segs: [{value, color, label}], total, right, cls}]
    const max = opts.max;
    return el('div', { class: 'latency-grid' }, rowsIn.map((r) => {
      const track = el('div', { class: 'stack-track', style: `width:${(100 * r.total / max).toFixed(2)}%` },
        r.segs.filter((s) => s.value > 0).map((s) => el('span', { class: 'stack-seg', style: `width:${(100 * s.value / r.total).toFixed(2)}%;background:${s.color}` })));
      const node = el('div', { class: 'latency-row' + (r.cls ? ' ' + r.cls : '') }, [
        el('div', { class: 'latency-method', html: r.label || methodCell(r.name) }),
        el('div', { class: 'stack-cell' }, [track]),
        el('div', { class: 'latency-value', html: r.right }),
      ]);
      return hover(node, [el('strong', { text: r.name })].concat(r.segs.filter((s) => s.value !== null).map((s) => tipRow(s.color, s.label, s.fmt ? s.fmt(s.value) : fs(s.value)))).concat(r.tipExtra || []));
    }));
  }

  function renderObservations() {
    const rows = [];
    const S = D.setup;

    // 1. most of the wait is the target's prefill (Table 9, full input)
    const full = TARGETS.map((t) => ({ t, r: tta(t, 'Full input') }));
    const share = (r) => 100 * r.prefill / ((r.before || 0) + r.prefill);
    const vl = tta('Qwen3-VL-32B', 'Full input'), q9 = tta('Qwen3.5-9B', 'Full input'), gm = tta('Gemma-4-12B', 'Full input');
    const maxT = Math.max(...full.map(({ r }) => (r.before || 0) + r.prefill));
    rows.push(analysisRow({
      source: 'Section 3 · Table 9',
      title: 'Most of the wait for the first token is the target\'s prefill',
      text: `With the full input of about 105K tokens, Qwen3-VL-32B waits ${fs((vl.before) + vl.prefill)} for its first token, ${fs(vl.prefill)} of it in the prefill
        (${Math.round(share(vl))}%); Qwen3.5-9B spends ${fs(q9.prefill)} of ${fs(q9.before + q9.prefill)} there. Gemma-4-12B processes its images inside the request, so its
        ${fs(gm.prefill)} count as prefill. A selector that shortens the input can remove most of this wait, as long as choosing costs much less than the prefill.`,
      fig: el('div', {}, [
        el('div', { class: 'seg-legend' }, [swatch(PREP, 'Image preprocessing'), swatch(COLOR['Full input'], 'Target prefill')]),
        stackBars(full.map(({ t, r }) => ({
          name: t, label: t, total: (r.before || 0) + r.prefill,
          segs: [{ value: r.before || 0, color: PREP, label: 'Preprocessing' }, { value: r.prefill, color: COLOR['Full input'], label: 'Prefill' }],
          right: `<b>${fs((r.before || 0) + r.prefill)}</b><span>${Math.round(share(r))}% prefill</span>`,
        })), { max: maxT }),
      ]),
      table: [[[{ text: 'Target' }, { text: 'Preprocessing (s)' }, { text: 'Prefill (s)' }, { text: 'Time to first token (s)' }]],
        full.map(({ t, r }) => ({ cells: [{ text: t }, { text: r.before === null ? '– (in prefill)' : f2(r.before) }, { text: f2(r.prefill) }, { text: f2((r.before || 0) + r.prefill) }] }))],
    }));

    // 2. whole units (Figure 3: Qwen3-VL-32B, accuracy and generated tokens by selection level)
    const T3 = 'Qwen3-VL-32B';
    const levels = [{ label: 'token level', names: ['FastV', 'FlexSelect', 'SGP'] }, { label: 'block level (32 tokens)', names: ['SpecPrefill'] }, { label: 'unit level (images, paragraphs)', names: ['SkimPrefill'] }];
    const acc = (n) => row(T3, n).avg, gen = (n) => D.generation[n][T3].tokens;
    const fullAcc = acc('Full input'), fullGen = gen('Full input');
    const tokenGen = levels[0].names.map(gen);
    const accMax = Math.ceil(Math.max(...METHODS.map(acc)) / 10) * 10;
    const genMax = Math.ceil(Math.max(...METHODS.map(gen)) / 1000) * 1000;
    rows.push(analysisRow({
      source: `Section 3 · Figure 3 (${T3}, ${S.budget_pct}% of the tokens)`,
      title: 'The evidence lies in a few whole units',
      text: `The data files mark the evidence of ${fint(S.ev_q)} test questions: on average at most ${S.ev_share}% of the input tokens, and kept as whole units it fits in
        ${S.budget_pct}% of the tokens for ${fint(S.ev_fit)} of them. Token-level selection keeps tokens spread over most units, and the target then generates
        ${rangeOf(tokenGen, fk)} tokens per answer, against ${fk(fullGen)} with the full input. SpecPrefill's blocks also lengthen the answers (${fk(gen('SpecPrefill'))}) and lose
        ${f1(fullAcc - acc('SpecPrefill'))} points. Whole units give ${f1(acc('SkimPrefill'))} with ${fk(gen('SkimPrefill'))} tokens.`,
      fig: el('div', { class: 'family-panels' }, [
        el('div', {}, [el('div', { class: 'family-panel-title', text: 'Average accuracy' }),
          hbarChart(levels.map((lv) => ({ label: lv.label, bars: lv.names.map((n) => ({ name: n, value: acc(n), color: COLOR[n], strong: n === 'SkimPrefill' })) })), accMax,
            { ref: { value: fullAcc, label: 'Full input' } })]),
        el('div', {}, [el('div', { class: 'family-panel-title', text: 'Generated tokens per answer' }),
          hbarChart(levels.map((lv) => ({ label: lv.label, bars: lv.names.map((n) => ({ name: n, value: gen(n), color: COLOR[n], strong: n === 'SkimPrefill' })) })), genMax,
            { ref: { value: fullGen, label: 'Full input' }, fmt: fk })]),
      ]),
      table: [[[{ text: 'Method' }, { text: 'Kept unit' }, { text: 'Accuracy' }, { text: 'Generated tokens' }]],
        [{ cls: 'ref', cells: [{ text: 'Full input' }, { text: '–' }, { text: f1(fullAcc) }, { text: fk(fullGen) }] }]
          .concat(levels.flatMap((lv) => lv.names.map((n) => ({ cls: n === 'SkimPrefill' ? 'ours' : null, cells: [{ text: methodCell(n) }, { text: lv.label }, { text: f1(acc(n)) }, { text: fk(gen(n)) }] }))))],
    }));
    // dashed line legend for the reference
    rows[rows.length - 1].querySelector('.analysis-fig').insertBefore(el('div', { class: 'seg-legend' }, [
      el('span', { class: 'seg-key' }, [el('span', { class: 'seg-swatch', style: 'width:0;height:14px;border-left:1.5px dashed #6b7280;border-radius:0' }), 'dashed: the full input']),
    ]), rows[rows.length - 1].querySelector('.family-panels'));

    // 3. one early head finds them (Table 6, calibration documents)
    const ch = D.calib_heads;
    const ours = ch.find((r) => r.layer === S.layer);
    const others = ch.filter((r) => r !== ours);
    const bestText = ch.reduce((a, b) => (b.text > a.text ? b : a));
    const f = D.finding.models.find((m) => m.name === 'Qwen3.5-0.8B');
    rows.push(analysisRow({
      source: 'Section 4.2 · Table 6 and Figure 1',
      title: `One head of layer ${S.layer} of Qwen3.5-0.8B finds the evidence`,
      text: `The head is chosen on ${S.n_calib} synthetic documents of PG-19 paragraphs and ${S.calib_pictures} pictures each, with an image needle and, in a copy, text needles.
        For each full-attention layer, the best head's three top units hold the needle for this many questions. Head ${ours.head} of layer ${ours.layer} finds all
        ${ours.image} image needles, which no other head reaches, and ${ours.text} text needles; layer ${bestText.layer} finds more text needles (${bestText.text}) but would run
        ${bestText.layers_run} layers instead of ${ours.layers_run}. On MM-NIAH (Figure 1), this head ranks a needle among the top images for ${f.full.recall}% of the questions,
        ${f.half.recall}% at half resolution in ${fs(f.half.time)}.`,
      fig: calibChart(ch, ours),
      table: [[[{ text: 'Layer' }, { text: 'Head' }, { text: 'Layers run' }, { text: 'Image needles (of 50)' }, { text: 'Text needles (of 50)' }]],
        ch.map((r) => ({ cls: r === ours ? 'ours' : null, cells: [r.layer, r.head, r.layers_run, r.image, r.text].map((v) => ({ text: String(v) })) }))],
    }));
    void others;
    document.getElementById('obs-list').replaceChildren(...rows);
  }

  function calibChart(ch, ours) {
    const W = phone() ? 400 : 560, H = 300, m = { l: 44, r: 12, t: 30, b: 62 };
    const iw = W - m.l - m.r, ih = H - m.t - m.b;
    const n = ch.length, gw = iw / n, bw = gw * 0.3;
    const Y = (v) => m.t + ih * (1 - v / 50);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tc-svg', role: 'img', 'aria-label': 'Needles found by the best head of each full-attention layer of Qwen3.5-0.8B' });
    for (let v = 0; v <= 50; v += 10) {
      svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: 'tc-grid-h' }));
      svg.appendChild(svgEl('text', { x: m.l - 8, y: Y(v), class: 'tc-ytick', text: String(v) }));
    }
    ch.forEach((r, i) => {
      const cx = m.l + gw * (i + 0.5);
      const isOurs = r === ours;
      if (isOurs) svg.appendChild(svgEl('rect', { x: cx - gw / 2 + 3, y: m.t - 24, width: gw - 6, height: ih + 24 + 50, rx: 10, fill: '#eaf4ed' }));
      [['image', isOurs ? '#2E7D4F' : '#7fb08f'], ['text', isOurs ? '#1f5a37' : '#b9d3c1']].forEach(([k, c], j) => {
        const x = cx - bw - 2 + j * (bw + 4);
        const bar = svgEl('rect', { x, y: Y(r[k]), width: bw, height: Y(0) - Y(r[k]), fill: c, rx: 2 });
        svg.appendChild(bar);
        svg.appendChild(svgEl('text', { x: x + bw / 2, y: Y(r[k]) - 9, class: 'bar-label', text: String(r[k]) }));
      });
      svg.appendChild(svgEl('text', { x: cx, y: m.t + ih + 16, class: 'tc-xtick', 'font-weight': isOurs ? 800 : null, fill: isOurs ? '#1f5a37' : null, text: `L${r.layer} · h${r.head}` }));
      svg.appendChild(svgEl('text', { x: cx, y: m.t + ih + 34, class: 'tc-xtick', text: phone() ? `${r.layers_run} layers` : `${r.layers_run} layers run` }));
      svg.appendChild(hover(svgEl('rect', { x: cx - gw / 2, y: m.t, width: gw, height: ih, class: 'hit' }),
        [el('strong', { text: `Layer ${r.layer}, head ${r.head}` }), `Image needles: ${r.image} of 50`, `Text needles: ${r.text} of 50`, `Selector runs ${r.layers_run} layers`]));
    });
    svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + iw, y1: Y(0), y2: Y(0), class: 'tc-axis' }));
    svg.appendChild(svgEl('text', { x: 13, y: m.t + ih / 2, class: 'tc-axis-title', transform: `rotate(-90 13 ${m.t + ih / 2})`, text: 'questions with the needle in the top 3' }));
    const leg = el('div', { class: 'seg-legend' }, [swatch('#2E7D4F', 'image needles (of 50)'), swatch('#1f5a37', 'text needles (of 50)'),
      el('span', { class: 'seg-key', text: 'shaded: the head SkimPrefill uses' })]);
    return el('div', {}, [leg, svg]);
  }

  // ---------------------------------------------------------------- results
  function renderMain(target) {
    const rowsT = D.main[target];
    const full = row(target, 'Full input');
    const accs = rowsT.map((r) => r.avg);
    const yMin = Math.floor((Math.min(...accs) - 4) / 10) * 10, yMax = Math.ceil((Math.max(...accs) + 4) / 10) * 10;
    const legend = document.getElementById('main-legend');
    legend.replaceChildren(...legendItems(METHODS.map((n) => ({ name: n, line: false, ours: n === 'SkimPrefill' }))));
    document.getElementById('main-chart').replaceChildren(scatterChart({
      points: rowsT.map((r) => ({
        label: r.name, x: r.speedup, y: r.avg, color: COLOR[r.name], shape: SHAPE[r.name], bold: r.name === 'SkimPrefill',
        tip: [el('strong', { text: r.name }), `Selection by: ${r.by}`, `Average accuracy: ${f1(r.avg)}`, `Prefill speedup: ${fx(r.speedup)}`],
      })),
      xTicks: [1, 2, 4, 8, 16], xMin: 0.75, xMax: 16, yMin, yMax, yTick: 10, xTitle: 'prefill speedup', yTitle: 'average accuracy',
      refY: { value: full.avg }, aria: `Average accuracy against prefill speedup on ${target}`,
    }));
    const head = [[{ text: 'Method' }].concat(CATS.map((c) => ({ text: c }))).concat([{ text: 'Avg.' }, { text: 'Speedup' }])];
    table('main-table', head, rowsT.map((r) => ({
      cls: r.name === 'SkimPrefill' ? 'ours' : r.name === 'Full input' ? 'ref' : null,
      cells: [{ text: methodCell(r.name) }].concat(r.cats.concat([r.avg]).map((v, k) => ({ text: f1(v), cls: r.bold[k] ? 'best' : null })))
        .concat([{ text: fx(r.speedup), cls: r.bold[6] ? 'best' : null }]),
    })));
    const ours = row(target, 'SkimPrefill');
    const bestBase = BASELINES.map((n) => row(target, n)).reduce((a, b) => (b.avg > a.avg ? b : a));
    document.getElementById('main-note').innerHTML = `On ${target}, SkimPrefill reaches ${f1(ours.avg)} against ${f1(full.avg)} for the full input, at ${fx(ours.speedup)}; the most accurate
      baseline, ${bestBase.name}, reaches ${f1(bestBase.avg)} at ${fx(bestBase.speedup)}. Bold: best pruning method, as in the paper. Dashed line in the chart: the full input.`;
    renderDatasets(target);
  }

  function renderDatasets(target) {
    const groups = D.per_dataset;
    const k = { full: 0, ours: 5 };
    const items = [];
    groups.forEach((g) => { items.push({ head: g.category }); g.datasets.forEach((d) => items.push({ d, delta: d.values[target][k.ours] - d.values[target][k.full] })); });
    const maxAbs = Math.max(...items.filter((i) => i.d).map((i) => Math.abs(i.delta)));
    const lim = Math.ceil(maxAbs / 10) * 10;
    const ph = phone();
    const W = ph ? 380 : mid() ? 640 : 980, rowH = 22, headH = 26, m = ph ? { l: 150, r: 44, t: 26, b: 34 } : { l: 190, r: 56, t: 26, b: 34 };
    const H = m.t + m.b + items.reduce((a, i) => a + (i.head ? headH : rowH), 0);
    const iw = W - m.l - m.r;
    const X = (v) => m.l + iw * (v + lim) / (2 * lim);
    const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tc-svg', role: 'img', 'aria-label': `SkimPrefill minus the full input on each dataset, ${target}` });
    for (let v = -lim; v <= lim + 1e-9; v += lim / 2) {
      svg.appendChild(svgEl('line', { x1: X(v), x2: X(v), y1: m.t - 6, y2: H - m.b + 4, class: v === 0 ? 'tc-axis' : 'tc-grid-v' }));
      svg.appendChild(svgEl('text', { x: X(v), y: H - m.b + 18, class: 'tc-xtick', text: (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v) }));
    }
    svg.appendChild(svgEl('text', { x: X(-lim / 2), y: m.t - 14, class: 'tc-axis-title', text: ph ? '← below' : '← below the full input' }));
    svg.appendChild(svgEl('text', { x: X(lim / 2), y: m.t - 14, class: 'tc-axis-title', text: ph ? 'above →' : 'above the full input →' }));
    let y = m.t;
    items.forEach((it) => {
      if (it.head) {
        svg.appendChild(svgEl('text', { x: 6, y: y + headH / 2 + 2, class: 'cat-label', text: it.head }));
        y += headH;
        return;
      }
      const d = it.d, v = d.values[target], cy = y + rowH / 2;
      svg.appendChild(svgEl('text', { x: m.l - 10, y: cy, class: 'row-label', text: d.name }));
      const x0 = X(0), x1 = X(it.delta);
      svg.appendChild(svgEl('rect', { x: Math.min(x0, x1), y: cy - 7, width: Math.max(1.5, Math.abs(x1 - x0)), height: 14, rx: 2, fill: it.delta >= 0 ? COLOR.SkimPrefill : '#c77b6b' }));
      svg.appendChild(svgEl('text', { x: it.delta >= 0 ? x1 + 6 : x1 - 6, y: cy, class: 'tc-xtick', 'text-anchor': it.delta >= 0 ? 'start' : 'end', fill: '#3b4658', text: signed(it.delta) }));
      svg.appendChild(hover(svgEl('rect', { x: 0, y, width: W, height: rowH, class: 'hit' }),
        [el('strong', { text: `${d.name} · ${target}` })].concat(METHODS.map((n, j) => tipRow(COLOR[n], n, f1(v[j]), n === 'SkimPrefill')))));
      y += rowH;
    });
    document.getElementById('dataset-chart').replaceChildren(svg);
    const head = [[{ text: 'Dataset' }].concat(METHODS.map((n) => ({ text: n === 'SkimPrefill' ? 'SkimPrefill' : n })))];
    const rowsOut = [];
    groups.forEach((g) => {
      rowsOut.push({ cls: 'group-row', cells: [{ text: `<em>${g.category}</em>` }].concat(METHODS.map(() => ({ text: '' }))) });
      g.datasets.forEach((d) => rowsOut.push({ cells: [{ text: d.name }].concat(d.values[target].map((v, j) => ({ text: f1(v), cls: d.bold[target][j] ? 'best' : null }))) }));
    });
    table('dataset-table', head, rowsOut);
  }

  // ---------------------------------------------------------------- speed
  function renderSpeed(target) {
    const split = target === 'Qwen3-VL-32B';
    const T = D.ttft_split;
    const rowsIn = METHODS.map((n) => {
      const r = tta(target, n), main = row(target, n);
      const segs = split
        ? [{ value: T[n].prep, color: PREP, label: 'Preprocessing' }, { value: T[n].select, color: n === 'SkimPrefill' ? '#8cc4a1' : tint(COLOR[n]), label: n === 'FastV' ? 'Selection (inside the target)' : 'Selection' },
          { value: T[n].prefill, color: COLOR[n], label: 'Target prefill' }]
        : [{ value: r.before || 0, color: PREP, label: r.before === null ? 'Before the target (in the prefill)' : 'Before the target (preprocessing + selection)' },
          { value: r.prefill, color: COLOR[n], label: 'Target prefill' }];
      const total = split ? T[n].total : (r.before || 0) + r.prefill;
      return { name: n, total, segs, cls: n === 'SkimPrefill' ? 'ours' : n === 'Full input' ? 'ref' : null,
        right: `<b>${fs(total)}</b><span>${n === 'Full input' ? 'reference' : fx(main.speedup) + ' faster'}</span>` };
    }).sort((a, b) => b.total - a.total);
    const max = Math.max(...rowsIn.map((r) => r.total));
    document.getElementById('ttft-grid').replaceChildren(stackBars(rowsIn, { max }));
    document.getElementById('ttft-legend').replaceChildren(...(split
      ? [swatch(PREP, 'Image preprocessing'), swatch('#a7b0bf', 'Selection (lighter shade of each method)'), swatch('#3b4658', 'Target prefill')]
      : [swatch(PREP, 'Before the target: preprocessing and selection'), swatch('#3b4658', 'Target prefill (in each method\'s colour)')]));
    const ours = rowsIn.find((r) => r.name === 'SkimPrefill');
    const fullR = rowsIn.find((r) => r.name === 'Full input');
    document.getElementById('ttft-sub').textContent = split
      ? `Qwen3-VL-32B on two H100s, split into preprocessing, selection and the target's prefill (Figure 5 of the paper).`
      : `${target} on one H100: steps before the target and the target's prefill (Table 9 of the paper).`;
    const gemmaNote = target === 'Gemma-4-12B' ? ' Gemma-4-12B\'s images go to SGLang as they are and are processed inside the request, so for the full input and FastV that step counts in the prefill.' : '';
    const vlNote = split ? ` FlexSelect runs ${D.setup.flex_layers} of the target's ${D.setup.vl32_layers} layers over all tokens before it selects; SGP and SpecPrefill let a small model read the whole input and generate tokens; FastV selects inside the target.` : '';
    document.getElementById('ttft-note').textContent = `SkimPrefill waits ${fs(ours.total)} against ${fs(fullR.total)} for the full input.${vlNote}${gemmaNote}`;

    // time to the last answer token
    const ta = METHODS.map((n) => {
      const r = tta(target, n);
      return { name: n, total: r.total, cls: n === 'SkimPrefill' ? 'ours' : n === 'Full input' ? 'ref' : null,
        segs: [{ value: r.before || 0, color: PREP, label: 'Before the target' }, { value: r.prefill, color: tint(COLOR[n]), label: 'Prefill' },
          { value: r.decode, color: COLOR[n], label: 'Decode' }],
        tipExtra: [`Generated tokens: ${fint(r.tokens)}`, `${f1(r.ms_tok)} ms per token`],
        right: `<b>${f1(r.total)} s</b><span>${n === 'Full input' ? 'reference' : r.speedup.toFixed(2) + '×'} · ${fk(r.tokens)} tokens</span>` };
    }).sort((a, b) => b.total - a.total);
    document.getElementById('tta-grid').replaceChildren(stackBars(ta, { max: Math.max(...ta.map((r) => r.total)) }));
    document.getElementById('tta-legend').replaceChildren(swatch(PREP, 'Before the target'), swatch('#a7b0bf', 'Prefill (light)'), swatch('#3b4658', 'Decode (dark)'));
    document.getElementById('tta-sub').textContent = `${target}: from the request to the last answer token (Table 9). Each method generates as many tokens as its reasoning and answer in the accuracy run, so decoding takes as long as there.`;
    const sp = (t) => tta(t, 'SkimPrefill').speedup;
    const baseSp = TARGETS.flatMap((t) => BASELINES.map((n) => tta(t, n).speedup));
    document.getElementById('tta-note').textContent = `Every target thinks less with SkimPrefill. Over the three targets, it answers ${rangeOf(TARGETS.map(sp), f1, '×')} sooner than the full input, against ${rangeOf(baseSp, f1, '×')} for FastV, FlexSelect, SGP and SpecPrefill.`;
  }
  function tint(hex) {
    const n = parseInt(hex.slice(1), 16), c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => Math.round(v + (255 - v) * 0.5));
    return '#' + c.map((v) => v.toString(16).padStart(2, '0')).join('');
  }

  function renderLength() {
    const L = D.length;
    const lens = ['32K', '64K', '128K'];
    const panels = Object.keys(L).map((t) => {
      const W = phone() ? 360 : 460, H = 280, m = { l: 44, r: 10, t: 30, b: 40 };
      const iw = W - m.l - m.r, ih = H - m.t - m.b;
      const Y = (v) => m.t + ih * (1 - v / 80);
      const svg = svgEl('svg', { viewBox: `0 0 ${W} ${H}`, class: 'tc-svg', role: 'img', 'aria-label': `Accuracy at three input lengths, ${t}` });
      for (let v = 0; v <= 80; v += 20) {
        svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + iw, y1: Y(v), y2: Y(v), class: 'tc-grid-h' }));
        svg.appendChild(svgEl('text', { x: m.l - 8, y: Y(v), class: 'tc-ytick', text: String(v) }));
      }
      const gw = iw / 3, bw = gw * 0.3;
      lens.forEach((len, i) => {
        const d = L[t][len], cx = m.l + gw * (i + 0.5);
        [['full', COLOR['Full input']], ['ours', COLOR.SkimPrefill]].forEach(([k, c], j) => {
          const x = cx - bw - 2 + j * (bw + 4);
          svg.appendChild(svgEl('rect', { x, y: Y(d[k]), width: bw, height: Y(0) - Y(d[k]), fill: c, rx: 2 }));
        });
        svg.appendChild(svgEl('text', { x: cx + 2 + bw / 2, y: Y(d.ours) - 11, class: 'bar-label', fill: COLOR.SkimPrefill, text: fx(d.speedup) }));
        svg.appendChild(svgEl('text', { x: cx, y: m.t + ih + 16, class: 'tc-xtick', text: len + ' tokens' }));
        svg.appendChild(hover(svgEl('rect', { x: cx - gw / 2, y: m.t, width: gw, height: ih, class: 'hit' }),
          [el('strong', { text: `${t}, ${len}` }), tipRow(COLOR['Full input'], 'Full input', f1(d.full)), tipRow(COLOR.SkimPrefill, 'SkimPrefill', f1(d.ours), true), `Prefill speedup: ${fx(d.speedup)}`]));
      });
      svg.appendChild(svgEl('line', { x1: m.l, x2: m.l + iw, y1: Y(0), y2: Y(0), class: 'tc-axis' }));
      svg.appendChild(svgEl('text', { x: 13, y: m.t + ih / 2, class: 'tc-axis-title', transform: `rotate(-90 13 ${m.t + ih / 2})`, text: 'average accuracy' }));
      return el('div', { class: 'tc-panel' }, [el('div', { class: 'tc-title', text: t }), svg]);
    });
    document.getElementById('length-grid').replaceChildren(...panels);
    document.getElementById('length-legend').replaceChildren(...[['Full input', COLOR['Full input']], ['SkimPrefill', COLOR.SkimPrefill]].map(([n, c]) =>
      el('span', { class: 'tc-item tc-ref' + (n === 'SkimPrefill' ? ' ours' : '') }, [el('span', { class: 'seg-swatch', style: `background:${c}` }), el('span', { class: 'tc-name', text: n })])));
    table('length-table', [[{ text: 'Target' }, { text: 'Length' }, { text: 'Full input' }, { text: 'SkimPrefill' }, { text: 'Prefill speedup' }]],
      Object.keys(L).flatMap((t) => lens.map((len) => ({ cells: [{ text: t }, { text: len }, { text: f1(L[t][len].full) }, { text: f1(L[t][len].ours) }, { text: fx(L[t][len].speedup) }] }))));
  }

  // ---------------------------------------------------------------- analysis
  function renderAnalysis() {
    const rows = [];

    // evidence kept (Figure 4)
    const E = D.evidence;
    const evNames = ['SkimPrefill', 'FastV', 'FlexSelect', 'SGP', 'SpecPrefill'];
    const evFig = el('div', {});
    const drawEv = (t) => evFig.replaceChildren(hbarChart(E.categories.map((c) => ({
      label: `${c.label} (${c.n} q.)`, bars: evNames.map((n) => ({ name: n, value: E.values[t][c.key][n], color: COLOR[n], strong: n === 'SkimPrefill' })),
    })), 100, { fmt: (v) => v.toFixed(0) + '%' }));
    drawEv('Qwen3.5-9B');
    const imgPage = ['MM-NIAH image', 'Visual Haystack', 'DocQA'];
    const tokQ9 = imgPage.flatMap((k) => ['FlexSelect', 'SGP'].map((n) => E.values['Qwen3.5-9B'][k][n]));
    const s = (k) => E.values['Qwen3.5-9B'][k].SkimPrefill;
    rows.push(analysisRow({
      source: 'Evidence kept · Figure 4',
      title: 'SkimPrefill keeps most of the annotated evidence, with one input for every target',
      text: `Share of the annotated evidence tokens that each method keeps with ${D.setup.budget_pct}% of the tokens. SkimPrefill keeps ${s('MM-NIAH image')}% of the needle-image tokens,
        ${s('Visual Haystack')}% of the Visual Haystacks needles and ${s('DocQA')}% of the answer-page tokens. FlexSelect and SGP keep ${rangeOf(tokQ9, (v) => v.toFixed(0), '%')} of these image and page tokens
        on Qwen3.5-9B and less on Gemma-4-12B, where token-level selection leaves a few patches of most images.`,
      controls: segmented('ev-target', 'target', ['Qwen3.5-9B', 'Gemma-4-12B'], 'Qwen3.5-9B', drawEv, 'Target model'),
      fig: evFig,
      table: [[[{ text: 'Target' }, { text: 'Evidence' }].concat(evNames.map((n) => ({ text: n })))],
        ['Qwen3.5-9B', 'Gemma-4-12B'].flatMap((t) => E.categories.map((c) => ({ cells: [{ text: t }, { text: c.label }].concat(evNames.map((n) => ({ text: E.values[t][c.key][n] + '%' }))) })))],
    }));

    // ablations (Table 4)
    const A = D.ablation;
    const fullA = A.find((r) => r.name === 'Full input'), oursA = A.find((r) => r.name === 'SkimPrefill');
    const groupsA = [...new Set(A.filter((r) => r.group).map((r) => r.group))];
    const ab = (name) => A.find((r) => r.name === name);
    rows.push(analysisRow({
      source: 'Ablations · Table 4',
      title: 'Whole units and a good ranking are both needed',
      text: `With the same selector scores, keeping the top tokens instead of whole units falls far below the full input (${f1(ab('Top tokens, original positions').acc[0])} and
        ${f1(ab('Top tokens, original positions').acc[1])}), and evenly spaced whole units stay below it too (${f1(ab('Evenly spaced units').acc[0])} and ${f1(ab('Evenly spaced units').acc[1])}).
        A random head of layer ${D.setup.layer} drops to ${f1(ab('Random head of layer 7').acc[0])} and ${f1(ab('Random head of layer 7').acc[1])}. Whole units also lift the scores of SGP and FlexSelect,
        but at ${fx(ab("SGP's scores").speedup[0])} and ${fx(ab("FlexSelect's scores").speedup[0])} on Qwen3.5-9B.`,
      wide: true,
      fig: el('div', {}, [el('div', { class: 'seg-legend' }, [el('span', { class: 'seg-key' }, [el('span', { class: 'seg-swatch', style: 'width:0;height:14px;border-left:1.5px dashed #6b7280;border-radius:0' }), 'dashed: the full input'])]),
        el('div', { class: 'family-panels' }, ['Qwen3.5-9B', 'Gemma-4-12B'].map((t, k) => el('div', {}, [
          el('div', { class: 'family-panel-title', text: t }),
          hbarChart([{ label: null, bars: [{ name: 'SkimPrefill', value: oursA.acc[k], color: COLOR.SkimPrefill, strong: true, extra: fx(oursA.speedup[k]) }] }]
            .concat(groupsA.map((g) => ({ label: g, bars: A.filter((r) => r.group === g).map((r) => ({ name: r.name, value: r.acc[k], color: '#9aa3b2', extra: r.speedup[k] ? fx(r.speedup[k]) : null })) }))),
          70, { ref: { value: fullA.acc[k], label: 'Full input' } }),
        ])))]),
      table: [[[{ text: 'Variant' }, { text: 'Qwen3.5-9B acc.' }, { text: 'Speedup' }, { text: 'Gemma-4-12B acc.' }, { text: 'Speedup' }]],
        A.map((r) => ({ cls: r.name === 'SkimPrefill' ? 'ours' : r.name === 'Full input' ? 'ref' : null,
          cells: [{ text: r.group ? `<span class="muted">${r.group}:</span> ${r.name}` : r.name }, { text: f1(r.acc[0]) }, { text: r.speedup[0] ? fx(r.speedup[0]) : '–' }, { text: f1(r.acc[1]) }, { text: r.speedup[1] ? fx(r.speedup[1]) : '–' }] }))],
    }));

    // budget (Figure 6, Table 15)
    const B = D.budget;
    const budgetPanels = ['Gemma-4-12B', 'Qwen3-VL-32B'].map((t) => {
      const b = B[t];
      const half = ['half_050', 'half_100', 'half_150'].map((k) => b[k]), fullRes = ['full_050', 'full_100', 'full_150'].map((k) => b[k]);
      const all = half.concat(fullRes, [b.full, b.sgl, b.flexselect, b.spec]).map((p) => p.avg);
      const yMin = Math.floor(Math.min(...all) / 5) * 5 - (t === 'Gemma-4-12B' ? 0 : 0), yMax = Math.ceil(Math.max(...all) / 5) * 5;
      const pct = ['5%', '10%', '15%'];
      return el('div', { class: 'tc-panel' }, [el('div', { class: 'tc-title', text: t }), scatterChart({
        W: 480, H: 330,
        lines: [{ xs: half.map((p) => p.speedup), ys: half.map((p) => p.avg), color: COLOR.SkimPrefill, width: 2.5 }, { xs: fullRes.map((p) => p.speedup), ys: fullRes.map((p) => p.avg), color: '#9aa3b2', dash: '5 4' }],
        points: half.map((p, i) => ({ label: `${pct[i]}`, x: p.speedup, y: p.avg, color: COLOR.SkimPrefill, shape: 'star', bold: true, tip: [el('strong', { text: `SkimPrefill, ${pct[i]}, half resolution` }), `Average accuracy: ${f1(p.avg)}`, `Prefill speedup: ${fx(p.speedup)}`] }))
          .concat(fullRes.map((p, i) => ({ label: null, x: p.speedup, y: p.avg, color: '#9aa3b2', shape: 'circle', tip: [el('strong', { text: `Selector at full resolution, ${pct[i]}` }), `Average accuracy: ${f1(p.avg)}`, `Prefill speedup: ${fx(p.speedup)}`] })))
          .concat([['Full input', b.full], ['SGP', b.sgl], ['FlexSelect', b.flexselect], ['SpecPrefill', b.spec]].map(([n, p]) => ({ label: n, x: p.speedup, y: p.avg, color: COLOR[n], shape: SHAPE[n],
            tip: [el('strong', { text: n + (n === 'Full input' ? '' : ', 10%') }), `Average accuracy: ${f1(p.avg)}`, `Prefill speedup: ${fx(p.speedup)}`] }))),
        xTicks: [1, 2, 4, 8, 16], xMin: 0.75, xMax: 20, yMin, yMax, yTick: 5, xTitle: 'prefill speedup', yTitle: 'average accuracy',
      })]);
    });
    const bc = D.budget_categories;
    const g5 = bc['Gemma-4-12B'], v5 = bc['Qwen3-VL-32B'];
    const pick = (arr, n) => arr.find((r) => r.name === n);
    rows.push(analysisRow({
      source: 'Budget · Figure 6 and Table 15', wide: true,
      title: 'A larger budget helps Qwen3-VL-32B and hurts Gemma-4-12B',
      text: `From 5% to 15% of the tokens, Qwen3-VL-32B gains ${f1(pick(v5, '15%').avg - pick(v5, '5%').avg)} points, mostly in long-document VQA (${f1(pick(v5, '5%').cats[4])} to
        ${f1(pick(v5, '15%').cats[4])}), where more pages hold more of the evidence. Gemma-4-12B loses ${f1(pick(g5, '5%').avg - pick(g5, '15%').avg)} points but stays above its full input
        (${f1(pick(g5, 'Full input').avg)}) at every budget; its many-shot ICL score drops from ${f1(pick(g5, '5%').cats[2])} to ${f1(pick(g5, '15%').cats[2])} as its answers grow longer.
        Reading the images at full resolution (grey) changes the accuracy little and costs speed.`,
      fig: el('div', {}, [el('div', { class: 'tc-legend' }, legendItems([
        { name: 'SkimPrefill', label: 'SkimPrefill at 5 / 10 / 15%', ours: true, shape: 'star' }, { name: 'full-res', label: 'selector at full resolution', color: '#9aa3b2', shape: 'circle', dash: '5 4' },
        { name: 'Full input', line: false }, { name: 'SGP', label: 'SGP, 10%', line: false }, { name: 'FlexSelect', label: 'FlexSelect, 10%', line: false }, { name: 'SpecPrefill', label: 'SpecPrefill, 10%', line: false }])),
        el('div', { class: 'tc-grid two' }, budgetPanels)]),
      table: [[[{ text: 'Target' }, { text: 'Input' }].concat(CATS.map((c) => ({ text: c }))).concat([{ text: 'Avg.' }, { text: 'Speedup' }])],
        ['Qwen3-VL-32B', 'Gemma-4-12B'].flatMap((t) => bc[t].map((r) => {
          const key = { '5%': 'half_050', '10%': 'half_100', '15%': 'half_150' }[r.name];
          return { cls: r.name === '10%' ? 'ours' : null, cells: [{ text: t }, { text: r.name === 'Full input' ? r.name : 'SkimPrefill, ' + r.name }].concat(r.cats.map((v) => ({ text: f1(v) })))
            .concat([{ text: f1(r.avg) }, { text: key ? fx(B[t][key].speedup) : '1.0×' }]) };
        }))],
    }));

    // retrievers (Figure 8, Tables 13 and 14)
    const R = D.retrieval;
    const RC = { 'Full input': COLOR['Full input'], 'SigLIP 2': '#6c8ebf', 'ColEmbed V2 8B': '#4b5d7a', 'GME-2B': '#8fa1bd', SkimPrefill: COLOR.SkimPrefill };
    const RS = { 'Full input': 'ring', 'SigLIP 2': 'triangle', 'ColEmbed V2 8B': 'square', 'GME-2B': 'diamond', SkimPrefill: 'star' };
    const rv = (n) => R.find((r) => r.name === n);
    const ev = (n) => D.retrieval_evidence.find((r) => r.name === n).values;
    rows.push(analysisRow({
      source: 'Retrievers as scorers · Figure 8, Tables 13 and 14 (Qwen3.5-9B)',
      title: 'A retriever in place of the head is as accurate only when it is slower',
      text: `Each retriever ranks the same units, each against the question on its own. SigLIP 2 is about as fast (${fx(rv('SigLIP 2').speedup)}) but ${f1(rv('SkimPrefill').avg - rv('SigLIP 2').avg)} points
        less accurate; it loses most Visual Haystacks needles (${f1(ev('SigLIP 2')[2])}% kept against ${f1(ev('SkimPrefill')[2])}%). ColEmbed V2 8B and GME-2B, which encode each image with a larger model,
        fall ${f1(rv('SkimPrefill').avg - rv('ColEmbed V2 8B').avg)} and ${f1(rv('SkimPrefill').avg - rv('GME-2B').avg)} points below SkimPrefill at ${fx(rv('ColEmbed V2 8B').speedup)} and ${fx(rv('GME-2B').speedup)}.`,
      fig: el('div', {}, [el('div', { class: 'tc-legend' }, legendItems(R.map((r) => ({ name: r.name, color: RC[r.name], shape: RS[r.name], line: false, ours: r.name === 'SkimPrefill' })))),
        scatterChart({
          points: R.map((r) => ({ label: r.name, x: r.speedup, y: r.avg, color: RC[r.name], shape: RS[r.name], bold: r.name === 'SkimPrefill',
            tip: [el('strong', { text: r.name }), `Average accuracy: ${f1(r.avg)}`, `Prefill speedup: ${fx(r.speedup)}`].concat(CATS.map((c, k) => `${c}: ${f1(r.cats[k])}`)) })),
          xTicks: [1, 2, 4], xMin: 0.85, xMax: 5, yMin: 55, yMax: 65, yTick: 5, xTitle: 'prefill speedup', yTitle: 'average accuracy', refY: { value: rv('Full input').avg },
        })]),
      table: [[[{ text: 'Scorer' }].concat(CATS.map((c) => ({ text: c }))).concat([{ text: 'Avg.' }, { text: 'Speedup' }, { text: 'VH needles kept' }])],
        R.map((r) => ({ cls: r.name === 'SkimPrefill' ? 'ours' : r.name === 'Full input' ? 'ref' : null,
          cells: [{ text: r.name }].concat(r.cats.map((v) => ({ text: f1(v) }))).concat([{ text: f1(r.avg) }, { text: fx(r.speedup) }, { text: r.name === 'Full input' ? '–' : f1(ev(r.name)[2]) + '%' }]) }))],
    }));

    // selector size and resolution (Tables 11 and 12)
    const LS = D.larger_selectors, RES = D.resolution;
    const selRows = (k, t) => {
      const res = RES.find((r) => r.target === t);
      return [
        { name: 'Qwen3.5-0.8B, half res. (ours)', value: res.halfres[1], acc: res.halfres[0], color: COLOR.SkimPrefill, strong: true },
        { name: 'Qwen3.5-0.8B, full res.', value: res.fullres[1], acc: res.fullres[0], color: '#9aa3b2' },
        ...LS.filter((r) => r.name !== 'Full input' && !r.name.startsWith('Qwen3.5-0.8B')).map((r) => ({ name: `${r.name} (${r.layers} layers)`, value: r.speedup[k], acc: r.acc[k], color: '#c3c9d4' })),
      ].map((b) => ({ ...b, extra: `accuracy ${f1(b.acc)}` }));
    };
    const res9 = RES.find((r) => r.target === 'Qwen3.5-9B');
    const ls = (n) => LS.find((r) => r.name === n);
    const accGain = Math.max(...LS.filter((r) => r.name !== 'Full input').map((r) => r.acc[0] - ls('Qwen3.5-0.8B').acc[0]).concat(LS.filter((r) => r.name !== 'Full input').map((r) => r.acc[1] - ls('Qwen3.5-0.8B').acc[1])));
    rows.push(analysisRow({
      source: 'Selector size and resolution · Tables 11 and 12',
      title: 'A larger or sharper selector adds little accuracy and costs speed',
      text: `Halving the images raises the speedup by ${D.setup.res_gain}× and changes the average by less than one point on every target (Qwen3.5-9B:
        ${f1(res9.fullres[0])} at full, ${f1(res9.halfres[0])} at half resolution). Qwen3.5-2B and Qwen3-VL-2B, each calibrated on the same documents, run ${ls('Qwen3.5-2B').layers} layers instead of
        ${ls('Qwen3.5-0.8B').layers}, raise the average by at most ${f1(accGain)} points and lower the speedup; the full-attention Qwen3-VL-2B selects slower (${fs(ls('Qwen3-VL-2B').select)}) than the hybrid
        Qwen3.5-2B (${fs(ls('Qwen3.5-2B').select)}).`,
      fig: el('div', { class: 'family-panels stacked' }, ['Qwen3.5-9B', 'Gemma-4-12B'].map((t, k) => el('div', {}, [
        el('div', { class: 'family-panel-title', text: `${t}: prefill speedup` }),
        hbarChart([{ label: null, bars: selRows(k, t) }], Math.ceil(Math.max(...selRows(k, t).map((b) => b.value)) / 2) * 2, { fmt: fx }),
      ]))),
      table: [[[{ text: 'Selector' }, { text: 'Layers' }, { text: 'Qwen3.5-9B acc.' }, { text: 'Speedup' }, { text: 'Gemma-4-12B acc.' }, { text: 'Speedup' }]],
        [{ cls: 'ours', cells: [{ text: 'Qwen3.5-0.8B, half res. (ours)' }, { text: String(ls('Qwen3.5-0.8B').layers) }, { text: f1(RES[0].halfres[0]) }, { text: fx(RES[0].halfres[1]) }, { text: f1(RES[1].halfres[0]) }, { text: fx(RES[1].halfres[1]) }] },
          { cells: [{ text: 'Qwen3.5-0.8B, full res.' }, { text: String(ls('Qwen3.5-0.8B').layers) }, { text: f1(RES[0].fullres[0]) }, { text: fx(RES[0].fullres[1]) }, { text: f1(RES[1].fullres[0]) }, { text: fx(RES[1].fullres[1]) }] }]
          .concat(LS.filter((r) => r.name === 'Qwen3.5-2B' || r.name === 'Qwen3-VL-2B').map((r) => ({ cells: [{ text: r.name }, { text: String(r.layers) }, { text: f1(r.acc[0]) }, { text: fx(r.speedup[0]) }, { text: f1(r.acc[1]) }, { text: fx(r.speedup[1]) }] })))],
    }));

    // long documents (Table 5)
    const LD = D.longdocurl;
    const ld = (n) => LD.find((r) => r.name === n);
    const s10 = ld('SkimPrefill, 10%'), sgp = ld('SGP, 10%'), fullL = ld('Full input');
    rows.push(analysisRow({
      source: 'Failure analysis · Table 5 (100 LongDocURL questions)',
      title: 'Where it fails: long documents whose answer page is not kept',
      text: `LongDocURL documents have ${f1(fullL.pages)} pages on average at 128K tokens. With ${D.setup.budget_pct}% of the tokens, SkimPrefill keeps ${f1(s10.pages)} pages, and for ${s10.missed} of the 100 questions
        none of them holds the answer; SGP keeps a few tokens on nearly every page and stays ahead (${f1(sgp.acc[0])} against ${f1(s10.acc[0])} on Qwen3-VL-32B). A 15% budget leaves
        ${ld('SkimPrefill, 15%').missed} questions without an answer page. The gap lies in the page ranking.`,
      fig: el('div', { class: 'family-panels stacked' }, ['Qwen3-VL-32B', 'Gemma-4-12B'].map((t, k) => el('div', {}, [
        el('div', { class: 'family-panel-title', text: `${t}: accuracy` }),
        hbarChart([{ label: null, bars: LD.map((r) => ({ name: r.name, value: r.acc[k], color: r.name.startsWith('SkimPrefill') ? (r.name.endsWith('10%') ? COLOR.SkimPrefill : '#8cc4a1') : COLOR[r.name.split(',')[0]],
          strong: r.name === 'SkimPrefill, 10%', extra: r.pages !== null ? `${f1(r.pages)} pages · ${r.missed} missed` : null })) }], 100),
      ]))),
      table: [[[{ text: 'Method' }, { text: 'Pages kept' }, { text: 'Missed' }, { text: 'Qwen3-VL-32B' }, { text: 'Gemma-4-12B' }]],
        LD.map((r) => ({ cls: r.name === 'SkimPrefill, 10%' ? 'ours' : null, cells: [{ text: r.name }, { text: r.pages === null ? '' : f1(r.pages) }, { text: r.missed === null ? '' : String(r.missed) }, { text: f1(r.acc[0]) }, { text: f1(r.acc[1]) }] }))],
    }));

    // Gemma outputs (Figure 9)
    const G = D.gemma_outputs;
    const pctG = (n, k) => 100 * G.methods[n][k] / G.n;
    const KIND = [['answer', 'answered'], ['capped', 'hit the 32K limit'], ['broken', 'broken (reasoning tag opened again, or no answer)']];
    const shade = (n, k) => (k === 'answer' ? COLOR[n] : k === 'capped' ? tint(COLOR[n]) : '#e9ecf1');
    rows.push(analysisRow({
      source: 'Failure analysis · Figure 9 (Gemma-4-12B)',
      title: 'On Gemma-4-12B, single tokens break the outputs',
      text: `How the ${fint(G.n)} outputs of Gemma-4-12B end with ${D.setup.budget_pct}% of the tokens. Only ${Math.round(pctG('FastV', 'answer'))}% and ${Math.round(pctG('FlexSelect', 'answer'))}% of the outputs
        with FastV and FlexSelect give an answer, against ${Math.round(pctG('Full input', 'answer'))}% with the full input and ${Math.round(pctG('SkimPrefill', 'answer'))}% with SkimPrefill.
        With the same scores, whole units raise FlexSelect by ${f1(ab("FlexSelect's scores").acc[1] - row('Gemma-4-12B', 'FlexSelect').avg)} points and SGP by ${f1(ab("SGP's scores").acc[1] - row('Gemma-4-12B', 'SGP').avg)} (Tables 2 and 4).`,
      fig: el('div', {}, [el('div', { class: 'seg-legend' }, [swatch('#3b4658', 'answered (solid)'), swatch('#a7b0bf', 'hit the 32K limit (light)'), swatch('#e9ecf1', 'broken')]),
        stackBars(METHODS.map((n) => ({ name: n, total: 100, cls: n === 'SkimPrefill' ? 'ours' : n === 'Full input' ? 'ref' : null,
          segs: KIND.map(([k, label]) => ({ value: pctG(n, k), color: shade(n, k), label, fmt: (v) => `${Math.round(v)}% (${G.methods[n][k]})` })),
          right: `<b>${Math.round(pctG(n, 'answer'))}%</b><span>answered</span>` })), { max: 100 })]),
      table: [[[{ text: 'Method' }, { text: 'Answered' }, { text: 'Hit 32K limit' }, { text: 'Broken' }]],
        METHODS.map((n) => ({ cls: n === 'SkimPrefill' ? 'ours' : null, cells: [{ text: methodCell(n) }].concat(KIND.map(([k]) => ({ text: `${Math.round(pctG(n, k))}% (${G.methods[n][k]})` }))) }))],
    }));

    // without reasoning (Table 8)
    const NT = D.nothink;
    const nt = (n) => NT.find((r) => r.name === n);
    const gainsOff = TARGETS.map((t, k) => nt('SkimPrefill').off[k] - nt('Full input').off[k]);
    rows.push(analysisRow({
      source: 'Answers without reasoning · Table 8',
      title: 'The gain holds when the targets answer without reasoning',
      text: `Under MMLongBench's own generation settings (greedy, short answers; Qwen3-VL-32B-Instruct in place of the Thinking model), SkimPrefill stays above the full input on all three
        targets, by ${listJoin(gainsOff.map(f1))} points, and has the highest average of the pruning methods.`,
      fig: el('div', { class: 'family-panels' }, [['off', 'Without reasoning'], ['on', 'With reasoning (Table 2)']].map(([key, title]) => el('div', {}, [
        el('div', { class: 'family-panel-title', text: title }),
        hbarChart(TARGETS.map((t, k) => ({ label: t, bars: ['Full input', 'SkimPrefill'].map((n) => ({ name: n, value: nt(n)[key][k], color: COLOR[n], strong: n === 'SkimPrefill' })) })), 70),
      ]))),
      table: [[[{ text: 'Method' }].concat(TARGETS.flatMap((t) => [{ text: t + ' off' }, { text: 'on' }]))],
        NT.map((r) => ({ cls: r.name === 'SkimPrefill' ? 'ours' : null, cells: [{ text: methodCell(r.name) }].concat(r.off.flatMap((v, k) => [{ text: f1(v) }, { text: f1(r.on[k]) }])) }))],
    }));

    document.getElementById('analysis-list').replaceChildren(...rows);
  }

  // ---------------------------------------------------------------- hero numbers and Figure 1 (drawn on the page)
  function renderHero() {
    document.getElementById('hero-stats').replaceChildren(...TARGETS.map((t) => {
      const s = row(t, 'SkimPrefill'), f = row(t, 'Full input');
      return el('div', { class: 'hero-stat' }, [
        el('div', { class: 'hero-stat-big', text: fx(s.speedup) }),
        el('div', { class: 'hero-stat-label', text: 'faster prefill' }),
        el('div', { class: 'hero-stat-target', text: t }),
        el('div', { class: 'hero-stat-sub' }, [el('span', { class: 'acc-word', text: 'accuracy ' }), `${f1(f.avg)} → ${f1(s.avg)}`]),
      ]);
    }));
  }

  // Figure 1 of the paper: for each model, the best head of the best layer at full and half image resolution.
  // Colours follow the paper's figure: the selector (Qwen3.5-0.8B) green, the other models greys and blue-grey.
  const FIND_COLOR = { 'Qwen3.5-0.8B': ['#2E7D4F', '#7FB894'], 'Qwen3.5-9B': ['#3a3f4b', '#9aa0aa'],
    'Qwen3-VL-2B': ['#7d8390', '#c3c7cf'], 'Gemma-4-12B': ['#4f6f9f', '#a5b8d4'] };
  const TIME_CAP = 4;  // seconds; longer bars are cut and marked
  function renderFinding() {
    const F = D.finding;
    const head = el('div', { class: 'fg fc-head' }, [el('div'), el('div', { class: 'fr' }, [
      el('div'), el('span', { text: 'Needle in top 10% of the images' }), el('span', { text: 'Time to that layer' })])]);
    const groups = F.models.map((m) => el('div', { class: 'fg' }, [
      el('div', { class: 'fg-model', style: `color:${FIND_COLOR[m.name][0]}` }, [m.name, el('small', { text: `${m.layers} layers` })]),
      el('div', { class: 'fg-rows' }, ['full', 'half'].map((res, k) => {
        const v = m[res], ours = m.name === 'Qwen3.5-0.8B' && res === 'half';
        const col = FIND_COLOR[m.name][k];
        const capped = v.time > TIME_CAP;
        const tip = [`${m.name}, ${res} resolution, layer ${v.layer}`, `needle in top 10%: ${Math.round(v.recall)}%`, `time: ${fs(v.time)}`];
        const r = el('div', { class: 'fr' + (ours ? ' ours' : '') }, [
          el('div', { class: 'fr-var' }, [`${res}, L${v.layer}`, ours ? el('span', { class: 'fr-tag', text: 'SkimPrefill' }) : null]),
          el('div', { class: 'fbar-track' }, el('div', { class: 'fbar-fill', style: `width:${v.recall}%;background:${col}` })),
          el('div', { class: 'fr-val', text: Math.round(v.recall) + '%' }),
          el('div', { class: 'fbar-track' }, el('div', { class: 'fbar-fill' + (capped ? ' capped' : ''), style: `width:${Math.min(v.time / TIME_CAP, 1) * 100}%;background:${col}` })),
          el('div', { class: 'fr-val', text: fs(v.time) }),
        ]);
        r.addEventListener('pointermove', (e) => showTooltip(e, tip));
        r.addEventListener('pointerleave', hideTooltip);
        return r;
      })),
    ]));
    document.getElementById('finding-chart').replaceChildren(head, ...groups);
    bindSegmented('finding-view', 'view', (v) => {
      document.getElementById('finding-chart').hidden = v !== 'chart';
      document.getElementById('finding-paper').hidden = v !== 'paper';
    });
  }

  // ---------------------------------------------------------------- BibTeX and arXiv links
  function fillArxiv() {
    const ax = D.arxiv;
    document.querySelectorAll('[data-arxiv]').forEach((a) => { a.href = ax[a.dataset.arxiv]; });
    document.getElementById('bibtex').textContent = [
      '@misc{lin2026skimprefill,',
      '  title         = {Let a Small Model Read First: Faster Prefill for Long',
      '                   Interleaved Image-Text Inputs},',
      '  author        = {Lin, Xiaolin and Wu, Kai-Chiang and Li, Bing and Zhang, Grace Li},',
      '  year          = {2026},',
      `  eprint        = {${ax.id}},`,
      '  archivePrefix = {arXiv},',
      `  primaryClass  = {${ax.primary}},`,
      `  url           = {${ax.abs}}`,
      '}'].join('\n');
  }

  function bindCopy() {
    const button = document.getElementById('copy-bibtex');
    button.addEventListener('click', () => {
      const text = document.getElementById('bibtex').textContent;
      const show = (msg) => { button.textContent = msg; setTimeout(() => { button.textContent = 'Copy'; }, 1800); };
      const failed = () => show('Select the text to copy');
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(() => show('Copied'), failed);
        else failed();
      } catch (e) { failed(); }
    });
  }

  // ---------------------------------------------------------------- start
  function start() {
    fillFacts();
    fillArxiv();
    renderHero();
    renderFinding();
    renderObservations();
    renderMain(bindSegmented('main-target', 'target', renderMain));
    renderSpeed(bindSegmented('speed-target', 'target', renderSpeed));
    renderLength();
    renderAnalysis();
    bindCopy();
    const redraw = () => {
      const target = document.querySelector('#main-target button[aria-pressed="true"]').dataset.target;
      renderObservations(); renderMain(target); renderLength(); renderAnalysis();
    };
    [PHONE, MID].forEach((q) => { if (q && q.addEventListener) q.addEventListener('change', redraw); });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
