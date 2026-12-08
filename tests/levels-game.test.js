import { describe, it, expect, beforeAll, vi } from 'vitest';
import { __test as g } from '../src/game.js';
import { loadPlayer, startRound } from './helpers.js';
import { levelInfo, XP_GAIN, levelReward } from '../src/levels.js';

const $ = id => document.getElementById(id);
// jsdom has no canvas: give the confetti a do-nothing drawing context.
beforeAll(() => {
  const ctx = new Proxy({}, { get: (t, k) => (k in t ? t[k] : () => ctx), set: (t, k, v) => ((t[k] = v), true) });
  window.HTMLCanvasElement.prototype.getContext = () => ctx;
  vi.stubGlobal('requestAnimationFrame', () => 0);
});

describe('levels in the game', () => {
  it('a finished round gives hidden XP, pays the level, and shows the bar', () => {
    const p = loadPlayer({});
    expect(p.xp).toBe(0);
    startRound({ c: 15, n: 16, ms: 15 * 3000 });
    const coins0 = p.coins || 0;
    g.finishRound(true);
    // 30 for the round + 2 x 15 right + 25 for the first round today (+ badge XP if any badge was earned)
    expect(p.xp).toBeGreaterThanOrEqual(XP_GAIN.round + XP_GAIN.correct * 15 + XP_GAIN.firstToday);
    expect(levelInfo(p.xp).level).toBeGreaterThanOrEqual(2);
    expect(p.lvlPaid).toBe(levelInfo(p.xp).level);
    expect(p.coins - coins0).toBeGreaterThanOrEqual(levelReward(2));
    const box = $('resLevel').textContent;
    expect(box).toContain('Level');
    expect(box).not.toMatch(/\bxp\b/i);
  });
  it('a second round the same day does not repeat the first-round-of-the-day bonus', () => {
    const p = loadPlayer({});
    startRound({ c: 10, n: 10, ms: 10 * 3000 }); g.finishRound(true);
    const xp1 = p.xp;
    startRound({ c: 10, n: 10, ms: 10 * 3000 }); g.finishRound(true);
    expect(p.xp - xp1).toBeLessThan(XP_GAIN.round + XP_GAIN.correct * 10 + XP_GAIN.firstToday);
    expect(p.xp - xp1).toBeGreaterThanOrEqual(XP_GAIN.round + XP_GAIN.correct * 10);
  });
  it('an abandoned round gives no XP', () => {
    const p = loadPlayer({});
    startRound({ c: 0, n: 0, ms: 0 }); g.finishRound(true);
    expect(p.xp).toBe(0);
  });
  it('the top bar shows Lv N and a bar between the logo and the name, never the XP numbers', () => {
    const p = loadPlayer({ xp: 100, xpYear: require_year() });
    g.renderTop();
    const pill = document.querySelector('#top .toplevel');
    expect(pill).toBeTruthy();
    expect(pill.textContent).toContain('Lv');
    expect(pill.textContent).toContain(String(levelInfo(p.xp).level));
    expect(pill.querySelector('.lvlbar i').style.width).toBe(Math.round(levelInfo(p.xp).frac * 100) + '%');
    expect(pill.textContent).not.toMatch(/xp|\d+\s*\/\s*\d+/i);
    const kids = [...document.getElementById('top').children].map(e => e.className);
    expect(kids.indexOf('toplevel')).toBeGreaterThan(kids.indexOf('brandwrap'));
    expect(kids.indexOf('toplevel')).toBeLessThan(kids.indexOf('top-actions'));
    expect(document.getElementById('playLvl')).toBeNull();
  });
});
function require_year() { const d = new Date(); const y = d.getMonth() >= 8 ? d.getFullYear() : d.getFullYear() - 1; return y + '-' + String((y + 1) % 100).padStart(2, '0'); }

describe('levels and the shop', () => {
  it('buying characters gives hidden XP and eventually levels the child up', () => {
    const p = loadPlayer({ coins: 3000 });
    const buyItem = id => { g.renderShop(); const b = document.querySelector(`#shop button[data-buy="${id}"]`); expect(b).toBeTruthy(); b.click(); };
    const coins0 = p.coins;
    buyItem('mint');
    expect(p.owned).toContain('mint');
    expect(p.xp).toBeGreaterThanOrEqual(XP_GAIN.buy);
    expect(p.coins).toBe(coins0 - 150);                 // 50 XP: no level yet, just the price
    buyItem('ninja');
    expect(p.coins).toBe(coins0 - 150 - 400);           // 100 XP: still level 1
    buyItem('alien');                                    // 150 XP crosses the 130 needed for level 2
    expect(levelInfo(p.xp).level).toBeGreaterThanOrEqual(2);
    expect(p.coins).toBe(coins0 - 150 - 400 - 600 + levelReward(2));
  });
});
