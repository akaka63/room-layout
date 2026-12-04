import { describe, expect, it } from 'vitest';
import {
  analyze, clearances, footprintD, footprintW, frontEdge, overlapRect, rectOf, rotated, snapTo,
  type Furniture, type Room,
} from './logic';

const room: Room = { w: 360, d: 270 };
const item = (id: number, x: number, y: number, w: number, d: number, rot: Furniture['rot'] = 0, name = `家具${id}`): Furniture =>
  ({ id, name, w, d, x, y, rot, color: '#000' });

describe('footprint / rectOf', () => {
  it('90° 回転で幅と奥行きが入れ替わる', () => {
    const f = item(1, 10, 20, 100, 50, 90);
    expect([footprintW(f), footprintD(f)]).toEqual([50, 100]);
    expect(rectOf(f)).toEqual({ l: 10, t: 20, r: 60, b: 120 });
  });
  it('180° では入れ替わらない', () => {
    const f = item(1, 0, 0, 100, 50, 180);
    expect([footprintW(f), footprintD(f)]).toEqual([100, 50]);
  });
});

describe('overlapRect', () => {
  it('重なる部分を返す', () => {
    expect(overlapRect({ l: 0, t: 0, r: 10, b: 10 }, { l: 5, t: 5, r: 20, b: 20 })).toEqual({ l: 5, t: 5, r: 10, b: 10 });
  });
  it('辺が接しているだけなら null', () => {
    expect(overlapRect({ l: 0, t: 0, r: 10, b: 10 }, { l: 10, t: 0, r: 20, b: 10 })).toBeNull();
  });
});

describe('analyze', () => {
  it('重なりとはみ出しを家具ごとに記録する', () => {
    const a = item(1, 0, 0, 100, 100), b = item(2, 50, 50, 100, 100), c = item(3, 300, 0, 100, 50);
    const r = analyze(room, [a, b, c]);
    expect(r.overlaps).toEqual([{ l: 50, t: 50, r: 100, b: 100 }]);
    expect(r.problems.get(1)).toEqual(['重なり']);
    expect(r.problems.get(2)).toEqual(['重なり']);
    expect(r.problems.get(3)).toEqual(['はみ出し']);
  });
  it('問題がなければ空', () => {
    const r = analyze(room, [item(1, 0, 0, 100, 100), item(2, 100, 0, 100, 100)]);
    expect(r.overlaps).toEqual([]);
    expect(r.problems.size).toBe(0);
  });
});

describe('clearances', () => {
  it('家具がなければ四方の壁までの距離', () => {
    const f = item(1, 100, 50, 60, 40);
    const c = clearances(room, [f], f);
    expect([c.left.d, c.right.d, c.top.d, c.bottom.d]).toEqual([100, 200, 50, 180]);
    expect(c.left.what).toBe('壁');
  });
  it('正面に向き合う一番近い家具までの距離を使う', () => {
    const f = item(1, 100, 100, 50, 50);
    const near = item(2, 200, 120, 30, 30, 0, '本棚');  // 右側・縦方向に重なる
    const far = item(3, 300, 100, 30, 30);
    const offside = item(4, 160, 0, 30, 30);           // 右上だが縦方向に重ならない → 右の対象外
    const c = clearances(room, [f, near, far, offside], f);
    expect(c.right).toEqual({ d: 50, what: '本棚' });
    expect(c.top).toEqual({ d: 100, what: '壁' });
  });
  it('壁からはみ出しているとマイナス', () => {
    const f = item(1, -10, 0, 50, 50);
    expect(clearances(room, [f], f).left.d).toBe(-10);
  });
});

describe('rotated', () => {
  it('中心を保って 90° 回転する', () => {
    const f = item(1, 100, 100, 100, 50);   // 中心 (150, 125)
    expect(rotated(f, 1)).toEqual({ rot: 90, x: 125, y: 75 });
  });
  it('270° の次は 0°', () => {
    expect(rotated(item(1, 0, 0, 10, 10, 270), 1).rot).toBe(0);
  });
  it('移動単位に吸着する', () => {
    // 中心 (48.5, 97.5) → 回転後の左上 (-49, 49) → 5cm 単位で (-50, 50)
    expect(rotated(item(1, 0, 0, 97, 195), 5)).toEqual({ rot: 90, x: -50, y: 50 });
  });
});

describe('snapTo / frontEdge', () => {
  it('移動単位の倍数に丸める', () => {
    expect(snapTo(12, 5)).toBe(10);
    expect(snapTo(13, 5)).toBe(15);
  });
  it('向きに応じて正面の辺を返す', () => {
    expect(frontEdge(item(1, 0, 0, 10, 20, 0))).toEqual([0, 20, 10, 20]);
    expect(frontEdge(item(1, 0, 0, 10, 20, 90))).toEqual([0, 0, 0, 10]);
  });
});
