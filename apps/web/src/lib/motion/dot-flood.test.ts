import { describe, expect, it } from 'vitest';
import { dotGrid, dotScale, sectionOf, shouldFlood } from './dot-flood';

describe('dotGrid', () => {
  it('covers the whole screen with a staggered grid, the delay growing with the distance from the origin', () => {
    const dots = dotGrid(400, 300, { x: 0, y: 0 }, () => 0);
    expect(dots.length).toBeGreaterThan(100);
    const near = dots.find((d) => d.x === 0 && d.y === 0)!;
    const far = dots.reduce((a, b) => (a.x + a.y > b.x + b.y ? a : b));
    expect(near.delay).toBe(0);
    expect(far.delay).toBeGreaterThan(0.4);
    expect(Math.max(...dots.map((d) => d.x))).toBeGreaterThanOrEqual(400);
    expect(Math.max(...dots.map((d) => d.y))).toBeGreaterThanOrEqual(300);
  });
});

describe('dotScale', () => {
  it('grows each dot from nothing to full after its own delay when covering', () => {
    expect(dotScale(0, 0.2, 'cover')).toBe(0);
    expect(dotScale(0.2, 0.2, 'cover')).toBe(0);
    expect(dotScale(1, 0.2, 'cover')).toBe(1);
    expect(dotScale(0.35, 0.2, 'cover')).toBeGreaterThan(0);
  });

  it('shrinks them away the same way when revealing', () => {
    expect(dotScale(0, 0.2, 'reveal')).toBe(1);
    expect(dotScale(1, 0.2, 'reveal')).toBe(0);
  });

  it('is one wave: the dot nearest the click is first to grow and first to go, the farthest last in both', () => {
    const dots = dotGrid(400, 300, { x: 0, y: 0 }, () => 0);
    const near = dots.reduce((a, b) => (a.delay < b.delay ? a : b));
    const far = dots.reduce((a, b) => (a.delay > b.delay ? a : b));
    for (const t of [0.3, 0.5, 0.7]) {
      expect(dotScale(t, near.delay, 'cover')).toBeGreaterThanOrEqual(dotScale(t, far.delay, 'cover'));
      expect(dotScale(t, near.delay, 'reveal')).toBeLessThanOrEqual(dotScale(t, far.delay, 'reveal'));
    }
  });
});

describe('shouldFlood', () => {
  const base = {
    reducedMotion: false,
    automated: false,
    samePage: false,
    plainClick: true,
    sameOrigin: true,
    language: false,
    optOut: false,
  };
  it('floods a plain click to another page of the site', () => {
    expect(shouldFlood(base)).toBe(true);
  });
  it('leaves alone anything else: reduced motion, tests, the same page, new tabs, other sites, language links, opt-outs', () => {
    for (const k of ['reducedMotion', 'automated', 'samePage', 'language', 'optOut'] as const)
      expect(shouldFlood({ ...base, [k]: true })).toBe(false);
    for (const k of ['plainClick', 'sameOrigin'] as const)
      expect(shouldFlood({ ...base, [k]: false })).toBe(false);
  });
});

describe('sectionOf', () => {
  it('names the big part of the site, in any language', () => {
    expect(sectionOf('/')).toBe('');
    expect(sectionOf('/lv')).toBe('');
    expect(sectionOf('/c/tools')).toBe('c');
    expect(sectionOf('/ru/c/instrumenty')).toBe('c');
    expect(sectionOf('/dashboard/favorites')).toBe('dashboard');
    expect(sectionOf('/how-it-works')).toBe('how-it-works');
  });

  it('does not flood a move inside one part (tabs of My profile, categories of the catalog)', () => {
    const base = {
      reducedMotion: false,
      automated: false,
      samePage: false,
      plainClick: true,
      sameOrigin: true,
      language: false,
      optOut: false,
    };
    expect(shouldFlood({ ...base, sameSection: true })).toBe(false);
    expect(shouldFlood({ ...base, sameSection: false })).toBe(true);
  });
});
