import { $, esc } from './dom';
import {
  analyze, clearances, footprintD, footprintW, frontEdge, rectOf, rotated, snapTo,
  type Analysis, type Clearance, type Furniture, type Rect, type Room,
} from './logic';

const svg = $('plan') as unknown as SVGSVGElement;
const NS = 'http://www.w3.org/2000/svg';
const COLORS = ['#5b8def', '#e3a33b', '#4bae7f', '#b07cd8', '#e0716b', '#3fb1c0', '#c49a6c', '#8a95a8'];
const PRESETS: [string, number, number][] = [
  ['シングルベッド', 97, 195], ['ダブルベッド', 140, 195], ['ソファ(3人)', 180, 85], ['ソファ(2人)', 140, 80],
  ['デスク', 120, 60], ['チェア', 50, 50], ['ダイニングテーブル', 135, 80], ['ローテーブル', 100, 50],
  ['本棚', 80, 30], ['テレビ台', 150, 40], ['冷蔵庫', 65, 70], ['洗濯機', 64, 60],
];

interface Point { x: number; y: number }

// ---- 状態（メモリのみ） ----
const room: Room = { w: 360, d: 270 };
let items: Furniture[] = [];
let nextId = 1;
let selectedId: number | null = null;
let measuring = false;
let measures: { a: Point; b: Point }[] = [];
let measureStart: Point | null = null;
let hoverPt: Point | null = null;

const snapStep = () => Number($<HTMLSelectElement>('snap').value);
const snap = (v: number) => snapTo(v, snapStep());
const aisle = () => Number($<HTMLInputElement>('aisle').value) || 0;
const selected = () => items.find(i => i.id === selectedId);

function addItem(name: string, w: number, d: number): Furniture {
  const f: Furniture = {
    id: nextId, name, w, d, rot: 0, color: COLORS[(nextId - 1) % COLORS.length],
    x: snap(Math.max(0, (room.w - w) / 2)), y: snap(Math.max(0, (room.d - d) / 2)),
  };
  nextId++;
  items.push(f);
  selectedId = f.id;
  render();
  return f;
}

// ---- 描画 ----
function el<K extends keyof SVGElementTagNameMap>(
  tag: K, attrs: Record<string, string | number>, parent?: Element, text?: string,
): SVGElementTagNameMap[K] {
  const e = document.createElementNS(NS, tag);
  for (const k in attrs) e.setAttribute(k, String(attrs[k]));
  if (text != null) e.textContent = text;
  parent?.appendChild(e);
  return e;
}

/** 両端に止めの付いた寸法線とラベルを描く */
function dimLine(g: Element, x1: number, y1: number, x2: number, y2: number, label: string, color: string, fs: number): void {
  const sw = fs / 8;
  el('line', { x1, y1, x2, y2, stroke: color, 'stroke-width': sw }, g);
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const nx = -(y2 - y1) / len * fs / 2.5, ny = (x2 - x1) / len * fs / 2.5;
  for (const [x, y] of [[x1, y1], [x2, y2]]) {
    el('line', { x1: x - nx, y1: y - ny, x2: x + nx, y2: y + ny, stroke: color, 'stroke-width': sw }, g);
  }
  el('text', {
    x: (x1 + x2) / 2, y: (y1 + y2) / 2, 'font-size': fs * .95, 'text-anchor': 'middle', 'dominant-baseline': 'middle',
    fill: color, 'font-weight': 700, stroke: 'var(--room)', 'stroke-width': fs / 3, 'paint-order': 'stroke',
  }, g, label);
}

function render(): void {
  const pad = Math.max(room.w, room.d) * 0.06;
  const fs = Math.max(room.w, room.d) / 42;   // 部屋の大きさに合わせた文字サイズ（cm 単位）
  svg.setAttribute('viewBox', `${-pad} ${-pad} ${room.w + pad * 2} ${room.d + pad * 2}`);
  svg.innerHTML = '';
  const defs = el('defs', {}, svg);
  const hatch = el('pattern', { id: 'hatch', width: fs / 1.5, height: fs / 1.5, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  el('rect', { width: fs / 1.5, height: fs / 1.5, fill: 'rgba(200,52,52,.25)' }, hatch);
  el('line', { x1: 0, y1: 0, x2: 0, y2: fs / 1.5, stroke: 'var(--ng)', 'stroke-width': fs / 6 }, hatch);

  // 部屋と方眼（50cm）
  el('rect', { x: 0, y: 0, width: room.w, height: room.d, fill: 'var(--room)' }, svg);
  const grid = el('g', { stroke: 'var(--grid)', 'stroke-width': fs / 12 }, svg);
  for (let x = 50; x < room.w; x += 50) el('line', { x1: x, y1: 0, x2: x, y2: room.d }, grid);
  for (let y = 50; y < room.d; y += 50) el('line', { x1: 0, y1: y, x2: room.w, y2: y }, grid);
  el('rect', { x: 0, y: 0, width: room.w, height: room.d, fill: 'none', stroke: 'var(--wall)', 'stroke-width': fs / 2.5 }, svg);
  el('text', { x: room.w / 2, y: -pad / 2.6, 'font-size': fs, 'text-anchor': 'middle', fill: 'var(--muted)' }, svg, `${room.w} cm`);
  el('text', { x: -pad / 2.6, y: room.d / 2, 'font-size': fs, 'text-anchor': 'middle', fill: 'var(--muted)', transform: `rotate(-90 ${-pad / 2.6} ${room.d / 2})` }, svg, `${room.d} cm`);

  const analysis = analyze(room, items);

  // 家具
  for (const f of items) {
    const r = rectOf(f), w = footprintW(f), d = footprintD(f);
    const g = el('g', { class: 'furn', 'data-id': f.id }, svg);
    const isBad = analysis.problems.has(f.id), isSel = f.id === selectedId;
    el('rect', {
      x: r.l, y: r.t, width: w, height: d, rx: Math.min(w, d) * .04,
      fill: f.color, 'fill-opacity': .55,
      stroke: isBad ? 'var(--ng)' : isSel ? 'var(--text)' : f.color,
      'stroke-width': isSel ? fs / 4 : fs / 7, 'stroke-dasharray': isBad && !isSel ? `${fs / 2} ${fs / 4}` : 'none',
    }, g);
    const [x1, y1, x2, y2] = frontEdge(f);
    el('line', { x1, y1, x2, y2, stroke: f.color, 'stroke-width': fs / 2.5, 'stroke-linecap': 'round' }, g);
    const lfs = Math.min(fs, w / Math.max(4, f.name.length) * 1.2, d / 2.6);
    el('text', { x: r.l + w / 2, y: r.t + d / 2 - lfs * .55, 'font-size': lfs, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: 'var(--text)', 'font-weight': 600 }, g, f.name);
    el('text', { x: r.l + w / 2, y: r.t + d / 2 + lfs * .65, 'font-size': lfs * .85, 'text-anchor': 'middle', 'dominant-baseline': 'middle', fill: 'var(--muted)' }, g, `${f.w}×${f.d}`);
  }
  for (const o of analysis.overlaps) {
    el('rect', { x: o.l, y: o.t, width: o.r - o.l, height: o.b - o.t, fill: 'url(#hatch)', 'pointer-events': 'none' }, svg);
  }

  // 選択中の家具の周囲距離
  const sel = selected();
  const dimG = el('g', { 'pointer-events': 'none' }, svg);
  if (sel && !measuring) drawClearances(dimG, rectOf(sel), clearances(room, items, sel), fs);

  // 計測線
  const mG = el('g', { 'pointer-events': 'none' }, svg);
  for (const m of measures) {
    const len = Math.hypot(m.b.x - m.a.x, m.b.y - m.a.y);
    dimLine(mG, m.a.x, m.a.y, m.b.x, m.b.y, `${Math.round(len)} cm`, len < aisle() ? 'var(--ng)' : 'var(--ok)', fs);
  }
  if (measuring && measureStart) {
    el('circle', { cx: measureStart.x, cy: measureStart.y, r: fs / 3, fill: 'var(--ok)' }, mG);
    if (hoverPt) {
      const len = Math.hypot(hoverPt.x - measureStart.x, hoverPt.y - measureStart.y);
      dimLine(mG, measureStart.x, measureStart.y, hoverPt.x, hoverPt.y, `${Math.round(len)} cm`, 'var(--muted)', fs);
    }
  }

  renderStatus(analysis);
  renderList(analysis);
  renderProps();
}

function drawClearances(g: Element, a: Rect, c: ReturnType<typeof clearances>, fs: number): void {
  const col = (v: Clearance) => (v.d < aisle() ? 'var(--ng)' : 'var(--dim)');
  const cx = (a.l + a.r) / 2, cy = (a.t + a.b) / 2;
  if (c.left.d > 0) dimLine(g, a.l - c.left.d, cy, a.l, cy, String(Math.round(c.left.d)), col(c.left), fs);
  if (c.right.d > 0) dimLine(g, a.r, cy, a.r + c.right.d, cy, String(Math.round(c.right.d)), col(c.right), fs);
  if (c.top.d > 0) dimLine(g, cx, a.t - c.top.d, cx, a.t, String(Math.round(c.top.d)), col(c.top), fs);
  if (c.bottom.d > 0) dimLine(g, cx, a.b, cx, a.b + c.bottom.d, String(Math.round(c.bottom.d)), col(c.bottom), fs);
}

function renderStatus({ overlaps, problems }: Analysis): void {
  const out = [...problems.values()].filter(v => v.includes('はみ出し')).length;
  const parts: string[] = [];
  if (overlaps.length) parts.push(`重なり ${overlaps.length}か所`);
  if (out) parts.push(`部屋からはみ出し ${out}件`);
  $('status').innerHTML = measuring
    ? `<div class="notice warn">計測モード：平面図上の2点をクリックすると距離を測れます（${snapStep()}cm単位で吸着）。もう一度ボタンを押すと終了します。</div>`
    : parts.length ? `<div class="notice ng">⚠ ${parts.join('、')}があります。</div>`
    : items.length ? '<div class="notice ok">重なり・はみ出しはありません。</div>'
    : '<div class="notice">右の「家具を追加」から家具を置いてください。</div>';
}

function renderList({ problems }: Analysis): void {
  $('furnList').innerHTML = items.length ? items.map(f => `<tr data-id="${f.id}" class="${f.id === selectedId ? 'sel' : ''}">
    <td><span style="display:inline-block;width:10px;height:10px;border-radius:2px;background:${f.color};margin-right:6px"></span>${esc(f.name)}</td>
    <td>${f.w}×${f.d}</td><td>${Math.round(f.x)}, ${Math.round(f.y)}</td><td>${f.rot}°</td>
    <td>${problems.get(f.id)?.map(p => `<span class="badge ng">${p}</span>`).join(' ') ?? '<span class="badge ok">OK</span>'}</td></tr>`).join('')
    : '<tr><td colspan="5" class="muted">家具がありません。</td></tr>';
}

function renderProps(): void {
  const f = selected();
  $('propCard').hidden = !f;
  if (!f) return;
  // 入力中の欄は書き換えない（カーソル位置が飛ばないように）
  const set = (id: string, v: string | number) => {
    const input = $<HTMLInputElement>(id);
    if (document.activeElement !== input) input.value = String(v);
  };
  set('pName', f.name); set('pW', f.w); set('pD', f.d); set('pX', Math.round(f.x)); set('pY', Math.round(f.y));
  const c = clearances(room, items, f), need = aisle();
  const row = (label: string, v: Clearance) =>
    `<div class="row between"><span>${label}：${esc(v.what)}まで</span><strong style="color:${v.d < need ? 'var(--ng)' : 'var(--ok)'}">${Math.round(v.d)} cm${v.d >= 0 && v.d < need ? '（狭い）' : ''}</strong></div>`;
  $('clearance').innerHTML = '<div class="muted" style="margin-bottom:4px">周囲の空き</div>' +
    row('左', c.left) + row('右', c.right) + row('上', c.top) + row('下', c.bottom);
}

// ---- 操作 ----
function svgPoint(e: PointerEvent): Point {
  const p = svg.createSVGPoint();
  p.x = e.clientX;
  p.y = e.clientY;
  return p.matrixTransform(svg.getScreenCTM()!.inverse());
}
const clampToRoom = (p: Point): Point => ({
  x: Math.max(0, Math.min(room.w, snap(p.x))),
  y: Math.max(0, Math.min(room.d, snap(p.y))),
});

let drag: { f: Furniture; dx: number; dy: number; pid: number } | null = null;
svg.addEventListener('pointerdown', e => {
  const pt = svgPoint(e);
  if (measuring) {
    const sp = clampToRoom(pt);
    if (!measureStart) measureStart = sp;
    else {
      measures.push({ a: measureStart, b: sp });
      measureStart = null;
      hoverPt = null;
      $('clearMeasure').hidden = false;
    }
    render();
    return;
  }
  const g = (e.target as Element).closest<SVGGElement>('.furn');
  const f = g && items.find(i => i.id === Number(g.dataset.id));
  if (!f) { selectedId = null; render(); return; }
  selectedId = f.id;
  items = items.filter(i => i !== f).concat(f);   // 選択した家具を最前面へ
  drag = { f, dx: pt.x - f.x, dy: pt.y - f.y, pid: e.pointerId };
  svg.setPointerCapture(e.pointerId);   // svg の中身は再描画で作り直すので、svg 自体でポインタを捕捉する
  render();
});
svg.addEventListener('pointermove', e => {
  if (measuring && measureStart) {
    hoverPt = clampToRoom(svgPoint(e));
    render();
    return;
  }
  if (!drag || e.pointerId !== drag.pid) return;
  const pt = svgPoint(e);
  const nx = snap(pt.x - drag.dx), ny = snap(pt.y - drag.dy);
  if (nx !== drag.f.x || ny !== drag.f.y) {
    drag.f.x = nx;
    drag.f.y = ny;
    render();
  }
});
const endDrag = () => { drag = null; };
svg.addEventListener('pointerup', endDrag);
svg.addEventListener('pointercancel', endDrag);

function toggleMeasure(): void {
  measuring = !measuring;
  measureStart = null;
  hoverPt = null;
  $('measureBtn').classList.toggle('active', measuring);
  svg.classList.toggle('measuring', measuring);
  render();
}
$('measureBtn').onclick = toggleMeasure;
$('clearMeasure').onclick = () => { measures = []; $('clearMeasure').hidden = true; render(); };

function rotate(f: Furniture): void {
  Object.assign(f, rotated(f, snapStep()));
  render();
}
function remove(): void {
  items = items.filter(i => i.id !== selectedId);
  selectedId = null;
  render();
}
$('rotate').onclick = () => { const f = selected(); if (f) rotate(f); };
$('dup').onclick = () => {
  const f = selected();
  if (!f) return;
  const c = { ...f, id: nextId++, x: f.x + 20, y: f.y + 20 };
  items.push(c);
  selectedId = c.id;
  render();
};
$('del').onclick = remove;

function bindNum(id: string, apply: (f: Furniture, v: number) => void): void {
  const input = $<HTMLInputElement>(id);
  input.addEventListener('input', () => {
    const f = selected(), v = Number(input.value);
    if (!f || input.value === '' || !Number.isFinite(v)) return;
    apply(f, v);
    render();
  });
}
$<HTMLInputElement>('pName').addEventListener('input', e => {
  const f = selected();
  if (f) { f.name = (e.target as HTMLInputElement).value || '家具'; render(); }
});
bindNum('pW', (f, v) => { if (v > 0) f.w = v; });
bindNum('pD', (f, v) => { if (v > 0) f.d = v; });
bindNum('pX', (f, v) => { f.x = v; });
bindNum('pY', (f, v) => { f.y = v; });

$('furnList').addEventListener('click', e => {
  const tr = (e.target as Element).closest<HTMLElement>('tr[data-id]');
  if (tr) { selectedId = Number(tr.dataset.id); render(); }
});

for (const [id, key] of [['roomW', 'w'], ['roomD', 'd']] as const) {
  $<HTMLInputElement>(id).addEventListener('input', e => {
    const v = Number((e.target as HTMLInputElement).value);
    if (v >= 50 && v <= 5000) { room[key] = v; render(); }
  });
}
$('aisle').addEventListener('input', render);
$('snap').addEventListener('change', render);

$('presets').innerHTML = PRESETS.map(([n, w, d], i) => `<button data-i="${i}">${n}<small>${w}×${d}</small></button>`).join('');
$('presets').addEventListener('click', e => {
  const b = (e.target as Element).closest<HTMLButtonElement>('button');
  if (b) addItem(...PRESETS[Number(b.dataset.i)]);
});
$('addCustom').onclick = () => {
  const w = Number($<HTMLInputElement>('cW').value), d = Number($<HTMLInputElement>('cD').value);
  if (!(w > 0 && d > 0)) return alert('幅と奥行きは0より大きい数値で入力してください。');
  addItem($<HTMLInputElement>('cName').value.trim() || '家具', w, d);
};

document.addEventListener('keydown', e => {
  if ((e.target as Element).matches?.('input, textarea, select')) return;
  if (e.key === 'Escape' && measuring) { toggleMeasure(); return; }
  const f = selected();
  if (!f) return;
  const s = snapStep();
  const moves: Record<string, [number, number]> = { ArrowLeft: [-s, 0], ArrowRight: [s, 0], ArrowUp: [0, -s], ArrowDown: [0, s] };
  const mv = moves[e.key];
  if (mv) {
    e.preventDefault();
    f.x += mv[0];
    f.y += mv[1];
    render();
  } else if (e.key === 'r' || e.key === 'R') rotate(f);
  else if (e.key === 'Delete' || e.key === 'Backspace') { e.preventDefault(); remove(); }
});

// 初期配置の例
Object.assign(addItem('シングルベッド', 97, 195), { x: 0, y: 0 });
Object.assign(addItem('デスク', 120, 60), { x: 240, y: 0 });
Object.assign(addItem('本棚', 80, 30), { x: 280, y: 240 });
selectedId = items[1].id;
render();

$('exportPlan').onclick = () => {
  const drawing = svg.cloneNode(true) as SVGSVGElement;
  const colors = getComputedStyle(svg);
  for (const name of ['--room', '--grid', '--wall', '--text', '--muted', '--ng', '--ok']) {
    drawing.style.setProperty(name, colors.getPropertyValue(name).trim());
  }
  drawing.style.fontFamily = 'system-ui, sans-serif';
  const xml = new XMLSerializer().serializeToString(drawing);
  const href = URL.createObjectURL(new Blob([xml], { type: 'image/svg+xml' }));
  Object.assign(document.createElement('a'), { href, download: 'room-plan.svg' }).click();
  setTimeout(() => URL.revokeObjectURL(href), 1000);
};
