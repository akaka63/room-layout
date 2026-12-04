export interface Room {
  /** 横幅（cm） */
  w: number;
  /** 奥行き（cm） */
  d: number;
}

export type Rotation = 0 | 90 | 180 | 270;

export interface Furniture {
  id: number;
  name: string;
  /** 家具そのものの幅（cm） */
  w: number;
  /** 家具そのものの奥行き（cm） */
  d: number;
  /** 回転後の外形の左上（部屋の左上が原点、cm） */
  x: number;
  y: number;
  rot: Rotation;
  color: string;
}

export interface Rect { l: number; t: number; r: number; b: number }

export type Problem = 'はみ出し' | '重なり';

/** 平面図上の横幅（90°・270°回転なら奥行きと入れ替わる） */
export const footprintW = (f: Furniture): number => (f.rot % 180 ? f.d : f.w);
/** 平面図上の縦幅 */
export const footprintD = (f: Furniture): number => (f.rot % 180 ? f.w : f.d);

export function rectOf(f: Furniture): Rect {
  return { l: f.x, t: f.y, r: f.x + footprintW(f), b: f.y + footprintD(f) };
}

/** 2つの長方形が重なる部分。辺が接しているだけなら重なりではない（null） */
export function overlapRect(a: Rect, b: Rect): Rect | null {
  const l = Math.max(a.l, b.l), r = Math.min(a.r, b.r), t = Math.max(a.t, b.t), bb = Math.min(a.b, b.b);
  return r > l && bb > t ? { l, t, r, b: bb } : null;
}

export function isOutside(room: Room, f: Furniture): boolean {
  const r = rectOf(f);
  return r.l < 0 || r.t < 0 || r.r > room.w || r.b > room.d;
}

export interface Analysis {
  /** 重なっている部分の長方形 */
  overlaps: Rect[];
  /** 家具ID → 問題の種類 */
  problems: Map<number, Problem[]>;
}

/** すべての家具について、部屋からのはみ出しと家具どうしの重なりを調べる */
export function analyze(room: Room, items: Furniture[]): Analysis {
  const overlaps: Rect[] = [];
  const problems = new Map<number, Problem[]>();
  const flag = (id: number, p: Problem) => {
    const list = problems.get(id) ?? [];
    if (!list.includes(p)) list.push(p);
    problems.set(id, list);
  };
  for (const f of items) if (isOutside(room, f)) flag(f.id, 'はみ出し');
  for (let i = 0; i < items.length; i++) {
    for (let j = i + 1; j < items.length; j++) {
      const o = overlapRect(rectOf(items[i]), rectOf(items[j]));
      if (o) {
        overlaps.push(o);
        flag(items[i].id, '重なり');
        flag(items[j].id, '重なり');
      }
    }
  }
  return { overlaps, problems };
}

export interface Clearance {
  /** 空きの距離（cm）。マイナスは壁からはみ出している */
  d: number;
  /** 何までの距離か（「壁」または家具名） */
  what: string;
}

export interface Clearances { left: Clearance; right: Clearance; top: Clearance; bottom: Clearance }

/**
 * 家具の上下左右それぞれで、最も近い障害物（壁または家具）までの距離を求める。
 * その方向に正面から向き合う（反対の軸で範囲が重なる）家具だけを対象にする。
 */
export function clearances(room: Room, items: Furniture[], target: Furniture): Clearances {
  const a = rectOf(target);
  const res: Clearances = {
    left: { d: a.l, what: '壁' },
    right: { d: room.w - a.r, what: '壁' },
    top: { d: a.t, what: '壁' },
    bottom: { d: room.d - a.b, what: '壁' },
  };
  for (const other of items) {
    if (other === target) continue;
    const o = rectOf(other);
    const vOverlap = o.t < a.b && o.b > a.t;
    const hOverlap = o.l < a.r && o.r > a.l;
    if (vOverlap && o.r <= a.l && a.l - o.r < res.left.d) res.left = { d: a.l - o.r, what: other.name };
    if (vOverlap && o.l >= a.r && o.l - a.r < res.right.d) res.right = { d: o.l - a.r, what: other.name };
    if (hOverlap && o.b <= a.t && a.t - o.b < res.top.d) res.top = { d: a.t - o.b, what: other.name };
    if (hOverlap && o.t >= a.b && o.t - a.b < res.bottom.d) res.bottom = { d: o.t - a.b, what: other.name };
  }
  return res;
}

export const snapTo = (v: number, step: number): number => Math.round(v / step) * step;

/** 中心を保ったまま 90° 回転した位置と向きを返す */
export function rotated(f: Furniture, step: number): Pick<Furniture, 'x' | 'y' | 'rot'> {
  const cx = f.x + footprintW(f) / 2, cy = f.y + footprintD(f) / 2;
  const rot = ((f.rot + 90) % 360) as Rotation;
  const next = { ...f, rot };
  return { rot, x: snapTo(cx - footprintW(next) / 2, step), y: snapTo(cy - footprintD(next) / 2, step) };
}

/** 正面（rot=0 で下辺）の辺の両端の座標 [x1, y1, x2, y2] */
export function frontEdge(f: Furniture): [number, number, number, number] {
  const r = rectOf(f);
  switch (f.rot) {
    case 0: return [r.l, r.b, r.r, r.b];
    case 90: return [r.l, r.t, r.l, r.b];
    case 180: return [r.l, r.t, r.r, r.t];
    case 270: return [r.r, r.t, r.r, r.b];
  }
}
