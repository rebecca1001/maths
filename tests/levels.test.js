import { describe, it, expect } from 'vitest';
import { XP_GAIN, schoolYearKey, xpToNext, xpAtLevel, levelInfo, levelReward, ensureXp, addXP, settleLevels } from '../src/levels.js';

const t = (y, m, d) => new Date(y, m - 1, d, 12).getTime();

describe('school year key', () => {
  it('starts on 1 September', () => {
    expect(schoolYearKey(t(2026, 8, 31))).toBe('2025-26');
    expect(schoolYearKey(t(2026, 9, 1))).toBe('2026-27');
    expect(schoolYearKey(t(2026, 12, 7))).toBe('2026-27');
    expect(schoolYearKey(t(2027, 6, 30))).toBe('2026-27');
    expect(schoolYearKey(t(2099, 10, 1))).toBe('2099-00');
  });
});

describe('level curve', () => {
  it('starts at 130 XP and never gets easier', () => {
    expect(xpToNext(1)).toBe(130);
    expect(xpAtLevel(1)).toBe(0);
    expect(xpAtLevel(2)).toBe(130);
    for (let l = 1; l < 200; l++) expect(xpToNext(l + 1)).toBeGreaterThanOrEqual(xpToNext(l));
    expect(xpToNext(10)).toBeGreaterThan(xpToNext(1));
    expect(xpToNext(50)).toBeGreaterThan(xpToNext(10));
    expect(xpToNext(100)).toBeGreaterThan(xpToNext(50));
  });
  it('flattens out: the top levels are not a wall', () => {
    expect(xpToNext(100)).toBeLessThan(1000);                 // about 12 rounds
    expect(xpToNext(100)).toBeLessThan(4 * xpToNext(10));
    expect(xpToNext(100) - xpToNext(75)).toBeLessThan(xpToNext(25) - xpToNext(1)); // rises slower late than early
  });
  it('xpAtLevel agrees with summing xpToNext', () => {
    let sum = 0;
    for (let l = 1; l <= 120; l++) { expect(xpAtLevel(l)).toBe(sum); sum += xpToNext(l); }
  });
  it('the first levels take a couple of rounds, not one', () => {
    const round = XP_GAIN.round + XP_GAIN.correct * 18 + XP_GAIN.firstToday;
    expect(levelInfo(round).level).toBe(1);
    expect(levelInfo(2 * round).level).toBeGreaterThanOrEqual(2);
  });
  it('pacing for about 10 rounds a day (~75 XP a round)', () => {
    const perDay = 10 * 75 + XP_GAIN.firstToday;
    expect(levelInfo(perDay).level).toBeGreaterThanOrEqual(4);       // a good first day
    expect(levelInfo(perDay).level).toBeLessThanOrEqual(7);
    expect(levelInfo(5 * perDay).level).toBeGreaterThan(levelInfo(perDay).level);
    const d100 = xpAtLevel(100) / perDay;                            // school days to reach level 100
    expect(d100).toBeGreaterThan(55); expect(d100).toBeLessThan(90);
    const early = levelInfo(10 * perDay).level - 1, late = levelInfo(100 * perDay).level - levelInfo(90 * perDay).level;
    expect(early).toBeGreaterThan(late);                             // still slows down over time
  });
  it('levelInfo reports progress inside a level', () => {
    expect(levelInfo(0)).toEqual({ level: 1, into: 0, need: 130, frac: 0 });
    expect(levelInfo(129).level).toBe(1);
    const x = levelInfo(130 + 40);
    expect(x.level).toBe(2); expect(x.into).toBe(40); expect(x.need).toBe(xpToNext(2)); expect(x.frac).toBeCloseTo(40 / xpToNext(2));
  });
  it('is safe with bad input', () => {
    expect(levelInfo(undefined).level).toBe(1);
    expect(levelInfo(-50).level).toBe(1);
    expect(levelInfo('abc').level).toBe(1);
    expect(levelInfo(NaN).level).toBe(1);
  });
});

describe('year reset', () => {
  it('starts new players at zero', () => {
    const p = ensureXp({ coins: 0 }, t(2026, 11, 20));
    expect(p).toMatchObject({ xp: 0, xpYear: '2026-27', lvlPaid: 1 });
  });
  it('resets XP and level in a new school year but keeps stars', () => {
    const p = { coins: 500, maxCoins: 900, xp: 5000, xpYear: '2026-27', lvlPaid: 17, owned: ['blob', 'mint'] };
    ensureXp(p, t(2027, 9, 2));
    expect(p).toMatchObject({ xp: 0, xpYear: '2027-28', lvlPaid: 1, coins: 500, maxCoins: 900 });
    expect(p.owned).toEqual(['blob', 'mint']);
  });
  it('does not reset inside the same year', () => {
    const p = { xp: 300, xpYear: '2026-27', lvlPaid: 3 };
    ensureXp(p, t(2027, 6, 20));
    expect(p).toMatchObject({ xp: 300, lvlPaid: 3 });
  });
  it('repairs bad saved values', () => {
    const p = { xp: 'lots', xpYear: '2026-27', lvlPaid: -4 };
    ensureXp(p, t(2026, 10, 1));
    expect(p.xp).toBe(0); expect(p.lvlPaid).toBe(1);
  });
});

describe('settleLevels', () => {
  const now = t(2026, 12, 7);
  it('pays nothing until a level is reached', () => {
    const p = { coins: 10 };
    addXP(p, xpAtLevel(2) - 1, now);
    expect(settleLevels(p, now)).toEqual([]);
    expect(p.coins).toBe(10);
  });
  it('pays each level once, and not again', () => {
    const p = { coins: 0 };
    addXP(p, xpAtLevel(2), now);
    expect(settleLevels(p, now)).toEqual([2]);
    expect(p.coins).toBe(levelReward(2));
    expect(settleLevels(p, now)).toEqual([]);
    expect(p.coins).toBe(levelReward(2));
  });
  it('pays every level crossed in one go', () => {
    const p = { coins: 5 };
    addXP(p, xpAtLevel(5), now);
    expect(settleLevels(p, now)).toEqual([2, 3, 4, 5]);
    expect(p.coins).toBe(5 + levelReward(2) + levelReward(3) + levelReward(4) + levelReward(5));
    expect(p.maxCoins).toBe(p.coins);
  });
  it('a new year starts over and pays again from level 2', () => {
    const p = { coins: 0 };
    addXP(p, xpAtLevel(3) + 10, now); settleLevels(p, now);
    const later = t(2027, 9, 10);
    addXP(p, xpAtLevel(2), later);
    expect(settleLevels(p, later)).toEqual([2]);
  });
  it('ignores negative or junk XP', () => {
    const p = { coins: 0 };
    addXP(p, -100, now); addXP(p, NaN, now); addXP(p, 'x', now);
    expect(p.xp).toBe(0);
  });
});
