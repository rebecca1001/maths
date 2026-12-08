// Levels: a hidden XP total turns into a level the child sees (Level N and a thin bar, never the XP numbers).
// XP comes from doing things in the game, not from stars. It resets every school year (1 September);
// stars, characters, rockets and badges are never touched by the reset.
// Pure functions only, so they are easy to test. The game wires them in (see game.js).

export const XP_GAIN = {
  round: 30,        // finishing a round
  correct: 2,       // each right answer
  best: 25,         // more right answers than any earlier round
  firstToday: 25,   // first round of the day
  buy: 50,          // buying a character or rocket
  badge: 50,        // each new badge
  rank: 100,        // each rank-up
};

// School year runs 1 September to 31 August. Key looks like "2026-27".
export function schoolYearKey(t = Date.now()) {
  const d = new Date(t), y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1;
  return y + '-' + String((y + 1) % 100).padStart(2, '0');
}

// XP needed to go from `level` to `level + 1`, rounded to 5: 130 at level 1, about 270 at level 10, 585 at
// level 50, 740 at level 75, 880 at level 100. It rises quickly at first and then flattens, so it is always a bit
// harder than the level before but never a wall. Tuned for about 10 rounds a day at ~75 XP a round:
// about level 5 on day 1, level 27 after 10 days, level 100 in roughly 70 school days. No top level.
export const XP_BASE = 130, XP_STEP = 30, XP_POWER = 0.7;
export const xpToNext = (level) =>
  Math.round((XP_BASE + XP_STEP * Math.pow(Math.max(1, Math.floor(level)) - 1, XP_POWER)) / 5) * 5;

// Total XP needed to reach a level (level 1 = 0).
export const xpAtLevel = (level) => {
  let sum = 0;
  for (let l = 1; l < Math.max(1, Math.floor(level)); l++) sum += xpToNext(l);
  return sum;
};

// {level, into, need, frac}: current level, XP into it, XP the level takes, 0..1 bar fill.
export function levelInfo(xp) {
  xp = Math.max(0, Number(xp) || 0);
  let level = 1, floor = 0;
  while (xp >= floor + xpToNext(level)) { floor += xpToNext(level); level++; }
  const into = xp - floor, need = xpToNext(level);
  return { level, into, need, frac: Math.min(1, into / need) };
}

// Stars paid for reaching a level (small, so the shop still takes a while to clear).
export const levelReward = (level) => 10 + level;

// Make sure the player has XP fields, and start fresh in a new school year.
export function ensureXp(p, now = Date.now()) {
  const key = schoolYearKey(now);
  if (p.xpYear !== key) { p.xpYear = key; p.xp = 0; p.lvlPaid = 1; }
  if (!Number.isFinite(p.xp) || p.xp < 0) p.xp = 0;
  if (!Number.isFinite(p.lvlPaid) || p.lvlPaid < 1) p.lvlPaid = levelInfo(p.xp).level;
  return p;
}

export function addXP(p, amount, now = Date.now()) {
  ensureXp(p, now);
  const n = Math.round(Number(amount) || 0);
  if (n > 0) p.xp += n;
  return p.xp;
}

// Pay stars for every level reached but not yet paid, once each. Returns the levels paid, e.g. [3, 4].
// Also adds the stars to the balance. Safe to call as often as you like.
export function settleLevels(p, now = Date.now()) {
  ensureXp(p, now);
  const cur = levelInfo(p.xp).level, paid = [];
  for (let l = p.lvlPaid + 1; l <= cur; l++) {
    paid.push(l);
    p.coins = (p.coins || 0) + levelReward(l);
  }
  if (paid.length) { p.lvlPaid = cur; p.maxCoins = Math.max(p.maxCoins || 0, p.coins); }
  return paid;
}
