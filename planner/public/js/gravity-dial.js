import { clock, label, dueLabel, pinPoint, place, targetTime, when, springPath } from './gravity-core.js';
import { act, esc, button, iconButton, icon, dot, meta } from './gravity-ui.js';

const tone = (original, light, dark) => !document.documentElement.dataset.dayfold ? original : document.documentElement.dataset.theme === 'light' ? light : dark;
const tau = 2 * Math.PI;
const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
const rad = (degrees) => (degrees * Math.PI) / 180;
const angle = (f, t) => rad(130 + 280 * clamp((t - f.open) / Math.max(1, f.end - f.open), 0, 1));
const xy = (r, a) => [r * Math.cos(a), r * Math.sin(a)];
const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const point = (ctx, x, y, r, fill) => {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.arc(x, y, r, 0, tau);
  ctx.fill();
};
const line = (ctx, r1, r2, a, width, color) => {
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.moveTo(...xy(r1, a));
  ctx.lineTo(...xy(r2, a));
  ctx.stroke();
};
const arc = (ctx, r, from, to, width, color) => {
  if (to <= from) return;
  ctx.lineWidth = width;
  ctx.strokeStyle = color;
  ctx.beginPath();
  ctx.arc(0, 0, r, from, to);
  ctx.stroke();
};
function prepare(canvas, w, h) {
  const ratio = Math.min(3, window.devicePixelRatio || 1);
  canvas.width = Math.round(w * ratio);
  canvas.height = Math.round(h * ratio);
  canvas.style.width = w + 'px';
  canvas.style.height = h + 'px';
  const ctx = canvas.getContext('2d');
  ctx.scale(ratio, ratio);
  return ctx;
}

// A small family of deformed closed curves. Absolute angular positions remain
// stable while the density of the contours responds to the remaining time.
function contours(ctx, r, f, focused) {
  const fresh = clamp(f.free / Math.max(f.limit, 1), 0, 1);
  const k = focused ? 1.07 : 1;
  const pts = Math.max(244, Math.floor(r * 1.75));
  const a = ctx.createLinearGradient(-r, -0.1 * r, r, 0.24 * r);
  a.addColorStop(0, tone('#53b5a2', '#579fa4', '#9b4150'));
  a.addColorStop(0.34, tone('#85dbb4', '#6e9c85', '#c54254'));
  a.addColorStop(0.67, tone('#bce98a', '#658b70', '#f15d5b'));
  a.addColorStop(1, tone('#dbfd69', '#c69251', '#f38e69'));
  const count = clamp(Math.round(r * 0.16), 22, 55);
  ctx.save();
  for (let n = 0; n < count; n++) {
    const l = n / (count - 1);
    ctx.beginPath();
    for (let i = 0; i <= pts; i++) {
      const t = (tau * i) / pts;
      const b =
        Math.sin(t * 3 + 0.8 + l * 2.64) * 0.044 +
        Math.sin(2 * t + l * 1.1 + fresh * 2) * 0.029 +
        Math.sin(5 * t + 1.5 - l * 1.9) * 0.022 +
        Math.sin(8 * t + 0.9 * l) * 0.009;
      const extent = 0.635 + l * 0.271 + b * k * (0.76 + 0.58 * Math.sin(l * Math.PI));
      const x = r * extent * Math.cos(t);
      const y = r * (extent + 0.055 * Math.cos(3 * t + l)) * Math.sin(t);
      if (!i) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.closePath();
    ctx.globalAlpha = 0.14 + 0.45 * Math.pow(Math.sin(l * Math.PI), 0.76);
    ctx.strokeStyle = a;
    ctx.lineWidth = 0.47 + Math.min(r / 600, 0.4);
    ctx.stroke();
  }
  ctx.restore();
}

function face(canvas, size, f, slots, selected) {
  const ctx = prepare(canvas, size + 36, size + 36),
    r = 0.393 * size,
    start = rad(130),
    end = rad(410);
  canvas.style.left = canvas.style.top = '-18px';
  ctx.translate(size / 2 + 18, size / 2 + 18);
  const compact = size < 430;
  contours(ctx, r, f, !!slots.length);
  arc(ctx, r, start, end, compact ? 9 : 13, tone('#252b29', '#dfdcd3', '#452331'));
  arc(ctx, r - 2, start, end, 0.75, tone('#343d36', '#cac7bd', '#6f3747'));
  arc(ctx, r, start, angle(f, f.start), compact ? 10 : 14, tone('#181c1c', '#ede9e2', '#2d1620'));
  arc(ctx, r - 13, start, end, 0.65, tone('#47504b', '#9d9a92', '#8d5563'));
  // Quarter-hour minor indices. Hour labels are local, including DST changes.
  const span = f.end - f.open;
  if (span > 0) {
    const step = span > 1120 ? 15 : span > 660 ? 10 : 5;
    for (let m = f.open; m <= f.end; m += step) {
      const a = angle(f, m),
        hour = (m - f.open) % 60 === 0,
        half = (m - f.open) % 30 === 0;
      line(
        ctx,
        r + 10,
        r + (hour ? 21 : half ? 17 : 14),
        a,
        hour ? 1.65 : 0.85,
        hour ? tone('#9aa19a', '#696258', '#c3a4a5') : half ? tone('#748078', '#8d8982', '#ac7c81') : tone('#4b514f', '#c0b9b1', '#7f4956'),
      );
    }
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'center';
    ctx.font = (compact ? '10' : '11') + 'px "Desk Mono",monospace';
    const every = span > 960 || (compact && span > 600) ? 180 : span > 540 ? 120 : 60;
    for (let m = f.open; m <= f.end; m += every) {
      if (m < f.end && f.end - m < every * 0.69) break;
      const [x, y] = xy(r + (compact ? 30 : 36), angle(f, m));
      ctx.fillStyle = m < f.start ? tone('#79817f', '#857c74', '#b2858d') : tone('#c4cbc7', '#5b524b', '#efd6cd');
      ctx.fillText(when(f, m).slice(0, 2), x, y);
    }
    if (span % every !== 0) {
      ctx.fillStyle = tone('#c4cbc7', '#5b524b', '#efd6cd');
      ctx.fillText(when(f, f.end).slice(0, 2), ...xy(r + (compact ? 30 : 36), end));
    }
  }
  for (const entry of [...f.entries, ...slots]) {
    const a = angle(f, entry.start),
      b = angle(f, entry.end);
    const color = entry.task ? tone('#d9ff64', '#156254', '#ff756e') : entry.event ? tone('#83c3fa', '#28638f', '#90c8ed') : entry.desk ? tone('#70dfbc', '#278369', '#7fd7b5') : tone('#c7b1fb', '#755fac', '#c9b5fc');
    if (b <= a) continue;
    const gap = Math.min((b - a) * 0.13, 0.005);
    arc(ctx, r, a + gap, b - gap, entry.task ? (compact ? 14 : 19) : compact ? 9 : 13, color);
    if (entry.task) {
      for (let m = a + 0.019; m < b - 0.008; m += 5 / r) line(ctx, r - 6, r + 6, m, 0.7, tone('#748934', '#e3f1e4', '#853344'));
      line(ctx, r - 12, r + 19, a, 1, tone('#e4ff8e', '#137260', '#ec797d'));
      point(ctx, ...xy(r, a), 4.2, tone('#0c1011', '#fffbf7', '#190c13'));
      point(ctx, ...xy(r, a), 2.45, tone('#e6ffa1', '#096457', '#ff8988'));
    }
  }
  if (f.open < f.start && f.start < f.end) {
    const now = angle(f, f.start);
    line(ctx, r - 16, r + 19, now, 1.3, tone('#fff', '#0d2c27', '#ffefdd'));
    point(ctx, ...xy(r, now), 5.4, tone('#101211', '#fffdf7', '#1b0e16'));
    point(ctx, ...xy(r, now), 3.6, tone('#f8faf6', '#1a4a3e', '#ffefe1'));
  }
  if (selected?.due && selected.due > f.zero && selected.due < f.next) {
    const a = angle(f, (selected.due - f.zero) / 60000);
    line(ctx, r - 15, r + 23, a, 1.7, tone('#ffa37d', '#ac4a1c', '#ffae83'));
    point(ctx, ...xy(r + 24, a), 3, tone('#ffa37d', '#ac4a1c', '#ffae83'));
  }
}
function mountTags(nodes, tasks, f, selected) {
  nodes.innerHTML = tasks
    .map(
      (t) =>
        '<button type="button" class="gd-satellite' +
        (t.id === selected?.id ? ' is-selected' : '') +
        '" draggable="false" data-throw="' +
        esc(t.id) +
        '"' +
        act('select', t.id) +
        ' style="--tc:' +
        t.color +
        '" title="' +
        esc(t.title + ' · ' + label(t.minutes) + ' · ' + dueLabel(t, f)) +
        '">' +
        '<span class="gd-atop">' +
        dot(t.color) +
        '<span>' +
        esc(t.list) +
        '</span><small>' +
        esc(label(t.minutes)) +
        '</small></span>' +
        '<span class="gd-aname">' +
        esc(t.title) +
        '</span></button>',
    )
    .join('');
}
function falloff(p1, p2, target, r) {
  const dx = p2[0] - p1[0],
    dy = p2[1] - p1[1];
  const px = target[0] - p1[0],
    py = target[1] - p1[1];
  const t = clamp((px * dx + py * dy) / Math.max(1, dx * dx + dy * dy), 0, 1);
  const closest = [p1[0] + dx * t, p1[1] + dy * t];
  return Math.hypot(closest[0] - target[0], closest[1] - target[1]) < r;
}

export function deskCanvas(f, queued, preview, view) {
  return (
    '<section class="gd-surface" aria-label="Day canvas">' +
    '<div class="gd-grid"></div><div class="gd-world">' +
    '<canvas class="gd-links" aria-hidden="true"></canvas><div class="gd-dial">' +
    '<canvas aria-hidden="true"></canvas><div class="gd-core">' +
    '<div class="gd-label">' +
    (preview?.length ? 'After preview' : 'Focus available') +
    '</div>' +
    '<div class="gd-remaining" data-remaining>' +
    label(Math.max(0, f.free - (preview || []).reduce((n, b) => n + b.end - b.start, 0))) +
    '</div>' +
    '<div class="gd-subtime">' +
    (f.free === 0 && f.start === f.end
      ? 'Workday closed'
      : label(f.booked) + ' booked · ' + label(f.budget) + ' limit') +
    '</div>' +
    button('pane', 'View timeline', { value: 'timeline', symbol: 'clock', cls: 'gd-compare-open' }) +
    '</div></div>' +
    '<div class="gd-nodes"></div><div class="gd-aim" hidden></div></div>' +
    '<div class="gd-banner"><div class="gd-boardtitle"><h1>' +
    esc(view) +
    '</h1>' +
    '<p>' +
    esc(when(f, f.open) + ' – ' + when(f, f.end)) +
    '<i></i>' +
    esc(queued) +
    ' unscheduled</p></div>' +
    '<div class="gd-btools">' +
    iconButton('prevSet', 'left', 'Previous tasks') +
    iconButton('nextSet', 'right', 'Next tasks') +
    '</div></div>' +
    '<div class="gd-hint">' +
    icon('move', 14) +
    '<span>Drag a task to a time or select it to preview</span></div>' +
    '<div class="gd-base">' +
    '<div class="gd-key">' +
    dot(tone('#83c3fa', '#28638f', '#90c8ed')) +
    'Calendar ' +
    dot(tone('#c7b1fb', '#755fac', '#c9b5fc')) +
    'Planner ' +
    dot(tone('#70dfbc', '#278369', '#7fd7b5')) +
    'Desk ' +
    dot(tone('#d9ff64', '#156254', '#ff756e')) +
    'Preview</div>' +
    '<div class="gd-zoom">' +
    iconButton('out', 'minus', 'Zoom out') +
    button('fit', '100%', { title: 'Reset view', cls: 'gd-zoom-value' }) +
    iconButton('in', 'plus', 'Zoom in') +
    iconButton('tidy', 'center', 'Fit and reset task positions') +
    '</div></div>' +
    '<div class="gd-float" hidden></div></section>'
  );
}

export function attachCanvas(root, options) {
  const { frame: f, candidates, selected, view, slots, drop, move, announce } = options;
  const surface = root.querySelector('.gd-surface'),
    world = surface.querySelector('.gd-world'),
    dial = world.querySelector('.gd-dial');
  const grid = surface.querySelector('.gd-grid'),
    cue = surface.querySelector('.gd-aim'),
    nodes = world.querySelector('.gd-nodes');
  const ghost = surface.querySelector('.gd-float'),
    links = surface.querySelector('.gd-links');
  const controller = new AbortController(),
    signal = controller.signal;
  const on = (el, type, fn, opts = {}) => el.addEventListener(type, fn, { ...opts, signal });
  let w = 0,
    h = 0,
    size = 0,
    x = 0,
    y = 0,
    badge = 0,
    drag = null,
    lastKey = '',
    drawId = 0;
  const center = () => [x + size / 2, y + size / 2];
  const camera = () => {
    world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.scale + ')';
    const cell = 20 * view.scale;
    grid.style.backgroundSize = cell + 'px ' + cell + 'px';
    grid.style.backgroundPosition = view.x + 'px ' + view.y + 'px';
    surface.querySelector('.gd-zoom-value').textContent = Math.round(view.scale * 100) + '%';
  };
  function guides() {
    const ctx = prepare(links, w, h);
    const [cx, cy] = center();
    for (const node of nodes.children) {
      const t = f.pool.find((t) => t.id === node.dataset.throw);
      if (!t) continue;
      const px = node.offsetLeft + node.offsetWidth / 2,
        py = node.offsetTop + node.offsetHeight / 2;
      const a = Math.atan2(py - cy, px - cx);
      const [dx, dy] = xy(size * 0.399, a);
      const is = selected?.id === t.id;
      const preview = slots.find((b) => b.task.id === t.id);
      const [pxTime, pyTime] = preview ? pinPoint(size, preview.start, f) : [0, 0];
      const fx = preview ? x + pxTime : cx + dx,
        fy = preview ? y + pyTime : cy + dy;
      ctx.strokeStyle = t.color;
      ctx.globalAlpha = is ? 0.86 : 0.38;
      ctx.lineWidth = is ? 1.45 : 0.85;
      ctx.setLineDash(is ? [] : [2.5, 4]);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.bezierCurveTo((px + fx) / 2, py, (px + fx) / 2, fy, fx, fy);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.globalAlpha = is ? 1 : 0.8;
      point(ctx, fx, fy, 3.1, tone('#0d1110', '#fffdfa', '#140a0d'));
      point(ctx, fx, fy, 1.7, t.color);
    }
  }
  function layout() {
    if (!surface.isConnected || drag) return;
    w = surface.clientWidth;
    h = surface.clientHeight;
    if (w < 1 || h < 1) return;
    const tucked = w < 590,
      narrow = w < 850,
      short = h < 565;
    const count = tucked ? 2 : narrow || short ? 4 : 6;
    const list = candidates.slice(0, count);
    if (selected && !selected.scheduled && !list.some((t) => t.id === selected.id)) list.splice(0, 1, selected);
    mountTags(nodes, list, f, selected);
    const gap = clamp(w * 0.027, 13, 42);
    const horizontal = narrow ? w - 202 : Math.min(w * 0.7, (w / 2 - gap - 188) / 0.393);
    size = tucked
      ? Math.max(242, Math.min(w - 28, h - 184))
      : Math.max(274, Math.min(horizontal, h - (short ? 96 : 110), 895));
    x = (w - size) / 2;
    y = tucked ? 55 + Math.max(0, h - 184 - size) * 0.48 : (h - size) / 2 + (short ? 0 : 7);
    badge = tucked ? (w - gap * 3) / 2 : clamp((w - size * 0.9) / 2 - 29, narrow ? 112 : 144, 226);
    dial.style.left = x + 'px';
    dial.style.top = y + 'px';
    dial.style.width = dial.style.height = size + 'px';
    dial.style.setProperty('--dial', size + 'px');
    face(dial.querySelector('canvas'), size, f, slots, selected);
    let index = 0;
    for (const el of nodes.children) {
      const side = index % 2,
        slot = Math.floor(index / 2);
      const ry = count === 6 ? [0.26, 0.485, 0.72][slot] : [0.26, 0.753][slot];
      const px = side ? w - badge - gap : gap,
        py = tucked ? Math.min(h - 136, y + size + 7) : h * ry - 31;
      const pos = view.positions[el.dataset.throw];
      el.style.width = badge + 'px';
      el.style.left = Math.round(pos ? pos[0] * w : px) + 'px';
      el.style.top = Math.round(pos ? pos[1] * h : py) + 'px';
      index++;
    }
    surface.classList.toggle('gd-tiny', w < 675 || h < 545);
    surface.classList.toggle('gd-tucked', tucked);
    surface.querySelector('.gd-btools').hidden = candidates.length <= count;
    view.count = count;
    guides();
    camera();
  }
  const resize = new ResizeObserver(layout);
  resize.observe(surface);
  layout();
  function local(e) {
    const rect = surface.getBoundingClientRect();
    return [(e.clientX - rect.left - view.x) / view.scale, (e.clientY - rect.top - view.y) / view.scale];
  }
  function hit(p, velocity) {
    const [cx, cy] = center(),
      dx = p[0] - cx,
      dy = p[1] - cy,
      r = 0.393 * size;
    const distance = Math.hypot(dx, dy);
    const projected = p.map((z, i) => z + (velocity[i] * 155) / view.scale);
    const [vx, vy] = velocity;
    const speed = Math.hypot(vx, vy);
    const thrown = speed > 0.52 && falloff(p, projected, [cx, cy], r * 0.84);
    if (distance > r * 1.155 && !thrown) return null;
    const aim =
      distance < r * 0.47 || (thrown && distance > r * 1.155)
        ? drag.task.due && drag.task.due >= f.zero && drag.task.due < f.next
          ? Math.round((drag.task.due - f.zero) / 60000) - drag.task.minutes
          : f.start
        : targetTime(dx, dy, f);
    return clamp(Math.round(aim / 5) * 5, f.start, f.end);
  }
  function preview(target) {
    if (target == null) {
      cue.hidden = true;
      surface.classList.remove('aiming');
      lastKey = '';
      return;
    }
    const slot = place(
      f,
      drag.task,
      target,
      slots.filter((b) => b.task.id !== drag.task.id),
    );
    const key = drag.task.id + ':' + target;
    if (lastKey === key) return;
    lastKey = key;
    cue.hidden = false;
    surface.classList.add('aiming');
    cue.classList.toggle('is-blocked', !!slot.why);
    cue.textContent =
      slot.why ||
      (slot.start !== target ? when(f, target) + ' → ' : '') + when(f, slot.start) + ' – ' + when(f, slot.end);
    const [tx, ty] = pinPoint(size, slot.start ?? target, f);
    cue.style.left = x + tx + 'px';
    cue.style.top = y + ty + 'px';
  }
  const reset = () => {
    drag?.el?.classList.remove('in-flight');
    ghost.hidden = true;
    cue.hidden = true;
    lastKey = '';
    surface.classList.remove('panning', 'aiming');
    drag = null;
  };
  on(root, 'pointerdown', (e) => {
    if (drag || e.button !== 0) return;
    const el = e.target.closest('[data-throw]');
    if (!el && (!surface.contains(e.target) || e.target.closest('button,input,textarea,select'))) return;
    const task = el && f.pool.find((t) => t.id === el.dataset.throw);
    if (el && !task) return;
    const d = {
      task,
      el,
      id: e.pointerId,
      x: e.clientX,
      y: e.clientY,
      px: e.clientX,
      py: e.clientY,
      time: e.timeStamp,
      origin: local(e),
      offset: [view.x, view.y],
      velocity: [0, 0],
      moved: false,
    };
    drag = d;
  });
  on(window, 'pointermove', (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!drag.moved && Math.hypot(dx, dy) < 6) return;
    if (!drag.moved) {
      drag.moved = true;
      try {
        surface.setPointerCapture(e.pointerId);
      } catch {}
      if (!drag.task) surface.classList.add('panning');
      else {
        drag.el.classList.add('in-flight');
        ghost.hidden = false;
        ghost.style.setProperty('--tc', drag.task.color);
        ghost.textContent = drag.task.title;
      }
    }
    if (!drag.task) {
      view.x = drag.offset[0] + dx;
      view.y = drag.offset[1] + dy;
      camera();
      return;
    }
    const delta = Math.max(4, e.timeStamp - drag.time);
    drag.velocity = [(e.clientX - drag.px) / delta, (e.clientY - drag.py) / delta].map(
      (v, i) => v * 0.57 + drag.velocity[i] * 0.43,
    );
    drag.time = e.timeStamp;
    drag.px = e.clientX;
    drag.py = e.clientY;
    ghost.style.left = e.clientX + 'px';
    ghost.style.top = e.clientY + 'px';
    preview(hit(local(e), [0, 0]));
  });
  on(window, 'pointerup', (e) => {
    if (!drag || drag.id !== e.pointerId) return;
    if (!drag.moved || !drag.task) {
      reset();
      return;
    }
    const p = local(e),
      item = drag.task;
    const target = hit(p, e.timeStamp - drag.time > 90 ? [0, 0] : drag.velocity);
    if (target == null) {
      if (drag.el.classList.contains('gd-satellite') && p[0] > 0 && p[0] < w && p[1] > 0 && p[1] < h) {
        view.positions[item.id] = [(p[0] - badge / 2) / w, (p[1] - 30) / h];
        move(view.positions);
      } else announce('Drop inside the dial to preview a time.');
      reset();
      layout();
      return;
    }
    const slot = place(
      f,
      item,
      target,
      slots.filter((b) => b.task.id !== item.id),
    );
    if (!slot.why && !reduced()) {
      const rect = surface.getBoundingClientRect(),
        [tx, ty] = pinPoint(size, slot.start, f);
      const fly = ghost.cloneNode(true);
      fly.classList.add('gd-arrival');
      root.append(fly);
      const ax = rect.left + view.x + (x + tx) * view.scale - e.clientX,
        ay = rect.top + view.y + (y + ty) * view.scale - e.clientY;
      const launch = e.timeStamp - drag.time > 90 ? [0, 0] : drag.velocity;
      const path = springPath(ax, ay, ...launch);
      const frames = path.map(([u, v], i) => {
        const q = i / (path.length - 1);
        return {
          transform:
            'translate(-50%,-50%) translate(' +
            u +
            'px,' +
            v +
            'px) scale(' +
            (1 - 0.9 * Math.sin((q * Math.PI) / 2)) +
            ')',
          opacity: 1 - clamp((q - 0.5) * 2, 0, 1),
        };
      });
      fly.animate(frames, { duration: 500, easing: 'linear' }).finished.then(
        () => fly.remove(),
        () => fly.remove(),
      );
    }
    reset();
    drop(item.id, target);
  });
  on(window, 'pointercancel', reset);
  on(window, 'blur', reset);
  function zoom(factor, origin = [w / 2, h / 2]) {
    const scale = clamp(view.scale * factor, 0.42, 2.8),
      r = scale / view.scale;
    view.x = origin[0] - (origin[0] - view.x) * r;
    view.y = origin[1] - (origin[1] - view.y) * r;
    view.scale = scale;
    camera();
  }
  on(
    surface,
    'wheel',
    (e) => {
      if (drag) return;
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = surface.getBoundingClientRect();
        zoom(Math.exp(-e.deltaY * 0.009), [e.clientX - r.x, e.clientY - r.y]);
      } else {
        view.x -= e.shiftKey && !e.deltaX ? e.deltaY : e.deltaX;
        view.y -= e.shiftKey ? 0 : e.deltaY;
        camera();
      }
    },
    { passive: false },
  );
  document.fonts.ready.then(() => {
    if (!signal.aborted) drawId = requestAnimationFrame(layout);
  });
  return {
    cancel() {
      const active = !!drag?.moved;
      reset();
      return active;
    },
    zoom,
    fit(tidy) {
      Object.assign(view, { x: 0, y: 0, scale: 1 });
      if (tidy) {
        view.positions = {};
        move(view.positions);
      }
      layout();
    },
    dispose() {
      controller.abort();
      cancelAnimationFrame(drawId);
      resize.disconnect();
      reset();
    },
  };
}
