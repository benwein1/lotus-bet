import { readFileSync } from 'fs';
import { join } from 'path';

import palette from '../theme-colors.json';

/**
 * The palette exists twice — as CSS custom properties for Tailwind, and as
 * plain values for the React Native APIs that take a colour string. These
 * tests are what stop the two drifting.
 */
describe('theme', () => {
  it('defines the same tokens in both schemes', () => {
    expect(Object.keys(palette.dark)).toEqual(Object.keys(palette.light));
  });

  it('has a generated global.css that matches theme-colors.json', () => {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const { css } = require('../scripts/build-theme-css.js') as { css: string };
    const onDisk = readFileSync(join(__dirname, '..', 'global.css'), 'utf8');

    // If this fails, run `npm run theme`.
    expect(onDisk).toBe(css);
  });

  /**
   * Contrast, measured rather than eyeballed.
   *
   * Light mode was failing fifteen of these when they were first written —
   * the accent, both directions and the tertiary label all sat between 2.5:1
   * and 4.4:1 on white, which is the whole of the "light mode reads flatter"
   * complaint stated numerically. A screenshot will not tell you that; this
   * will, and it will say so again if a colour is ever nudged back.
   *
   * 4.5:1 is WCAG AA for body text. 3:1 is the large-text and
   * UI-boundary threshold, used only where the token is only ever rendered
   * large.
   */
  describe('contrast', () => {
    const channel = (value: number): number => {
      const s = value / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };

    function luminance(color: string): number {
      const hex = /^#([0-9a-f]{6})$/i.exec(color.trim());
      const rgb = hex
        ? [0, 2, 4].map((i) => parseInt(hex[1]!.slice(i, i + 2), 16))
        : /rgba?\(([^)]+)\)/
            .exec(color)![1]!
            .split(',')
            .slice(0, 3)
            .map(Number);

      const [r, g, b] = rgb.map(channel) as [number, number, number];
      return 0.2126 * r + 0.7152 * g + 0.0722 * b;
    }

    function ratio(a: string, b: string): number {
      const la = luminance(a);
      const lb = luminance(b);
      const [hi, lo] = la > lb ? [la, lb] : [lb, la];
      return (hi + 0.05) / (lo + 0.05);
    }

    type Token = keyof typeof palette.light;
    const pairs: [string, Token, Token, number][] = [
      ['body on canvas', 'text', 'canvas', 4.5],
      ['body on surface', 'text', 'surface', 4.5],
      ['secondary on canvas', 'textSecondary', 'canvas', 4.5],
      ['secondary on surface', 'textSecondary', 'surface', 4.5],
      ['secondary on sunken', 'textSecondary', 'sunken', 4.5],
      ['tertiary on canvas', 'textTertiary', 'canvas', 4.5],
      ['tertiary on surface', 'textTertiary', 'surface', 4.5],
      ['accent on canvas', 'accent', 'canvas', 4.5],
      ['accent on surface', 'accent', 'surface', 4.5],
      ['accent on its own tint', 'accent', 'accentSoft', 4.5],
      ['a white label on the accent', 'accentInk', 'accent', 4.5],
      ['positive on canvas', 'positive', 'canvas', 4.5],
      ['positive on its own tint', 'positive', 'positiveSoft', 4.5],
      ['negative on canvas', 'negative', 'canvas', 4.5],
      ['negative on its own tint', 'negative', 'negativeSoft', 4.5],
      ['side A on its own tint', 'sideA', 'sideASoft', 4.5],
      ['a label on a side A fill', 'sideAInk', 'sideA', 4.5],
      ['side B on its own tint', 'sideB', 'sideBSoft', 4.5],
      ['a label on a side B fill', 'sideBInk', 'sideB', 4.5],
      // Percentages either side of the odds bar are 20px+ bold.
      ['side A on canvas, large', 'sideA', 'canvas', 3],
      ['side B on canvas, large', 'sideB', 'canvas', 3],
      // A bet or group with no photo sets its own title on one of these.
      ['a title on the blue cover', 'onMedia', 'coverBlue', 4.5],
      ['a title on the deep blue cover', 'onMedia', 'coverDeep', 4.5],
      ['a title on the green cover', 'onMedia', 'coverGreen', 4.5],
      ['a title on the red cover', 'onMedia', 'coverRed', 4.5],
      ['a title on the mint cover', 'markInk', 'coverMint', 4.5],
      ['a title on the sand cover', 'markInk', 'coverSand', 4.5],
    ];

    for (const scheme of ['light', 'dark'] as const) {
      for (const [what, fg, bg, min] of pairs) {
        it(`${scheme}: ${what} clears ${min}:1`, () => {
          expect(ratio(palette[scheme][fg], palette[scheme][bg])).toBeGreaterThanOrEqual(min);
        });
      }
    }
  });
});

/**
 * The native splash is drawn by the OS, before any JavaScript runs, so its
 * background comes from `app.json` rather than from the palette. That makes it
 * the one colour in the app that can drift away from `theme-colors.json`
 * without anything failing — and it did: the splash stayed `#FFFFFF` when the
 * light canvas became Linen, so every cold launch flashed white and then
 * jumped, at exactly the moment `AnimatedSplash` exists to make seamless.
 *
 * It is only visible on a real cold start, which is why it survived a design
 * pass and is asserted here instead.
 */
describe('native splash', () => {
  const splash = (() => {
    const app = JSON.parse(
      readFileSync(join(__dirname, '..', 'app.json'), 'utf8')
    ) as { expo: { plugins: unknown[] } };

    const entry = app.expo.plugins.find(
      (p): p is [string, { backgroundColor: string; dark?: { backgroundColor: string } }] =>
        Array.isArray(p) && p[0] === 'expo-splash-screen'
    );
    if (!entry) throw new Error('expo-splash-screen is not configured in app.json');
    return entry[1];
  })();

  it('starts on the same ground the app paints in light mode', () => {
    expect(splash.backgroundColor.toUpperCase()).toBe(palette.light.canvas.toUpperCase());
  });

  it('starts on the same ground the app paints in dark mode', () => {
    expect(splash.dark?.backgroundColor.toUpperCase()).toBe(palette.dark.canvas.toUpperCase());
  });
});
