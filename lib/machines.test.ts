import { describe, expect, it } from 'vitest';
import { stations, complete, suggestion, week, type Lift } from './machines';
const row: Lift = { name: 'Leg press', lb: 50, reps: 12, easy: true, at: 1 };
describe('Machine day', () => {
  it('leaves the starting weight blank', () => expect(suggestion([], 5)).toBeNull());
  it('advances one available step after two easy sets', () =>
    expect(suggestion([row, row], 5)).toEqual({ lb: 55, up: true }));
  it('holds when effort, weight, step or reps are unsuitable', () => {
    for (const patch of [{ easy: false }, { reps: 11 }, { lb: 55 }])
      expect(suggestion([{ ...row, ...patch }, row], 5)?.up).toBe(false);
    for (const step of [0, 10, NaN, -1]) expect(suggestion([row, row], step)?.up).toBe(false);
    expect(suggestion([row], 5)?.up).toBe(false);
  });
  it('counts alternatives once per station', () => {
    const full = stations.flatMap((s) => [0, 1].map(() => ({ ...row, name: s[1] })));
    expect(complete(full)).toBe(true);
    expect(complete(full.slice(1))).toBe(false);
  });
  it('keeps Sunday in the same local week across New Year', () => {
    expect(week(new Date(2027, 0, 3, 23, 59))).toEqual([
      '2026-12-28',
      '2026-12-29',
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
      '2027-01-03',
    ]);
  });
});
