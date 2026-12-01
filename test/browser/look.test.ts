// How the page looks, at the widths a reader has and in both colour schemes: it never scrolls
// sideways, the theme is the system's unless one is chosen, and no page raises an error.
import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import type { Browser } from 'playwright-core';
import { launch, readerOf } from './browser.ts';
import type { Reader } from './browser.ts';
import { documentFile, pagesOf } from './suite.ts';

const built = documentFile();
let browser: Browser;
const readers: Reader[] = [];

before(async () => {
  browser = await launch();
});
after(async () => {
  for (const reader of readers) await reader.close();
  await browser?.close();
});

const reader = async (options: Parameters<typeof readerOf>[2]): Promise<Reader> => {
  const made = await readerOf(browser, built, options);
  readers.push(made);
  return made;
};

/** The pages of every kind, the overview and the Review page among them. */
const KINDS = ['home', 'module-boards', 'op-CreateBoard', 'agents', 'agent-Member', 'formal-mapping', 'types', 'dependency-analysis', 'states', 'runs', 'runs-module-boards', 'runs-CreateBoard', 'review-comments'];
const sideways = (r: Reader): Promise<number> => r.page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);

for (const colorScheme of ['light', 'dark'] as const) {
  for (const width of [1360, 760, 390]) {
    test(`no page scrolls sideways at ${width} pixels, in ${colorScheme}, with every formaldef open and a note open`, async () => {
      const r = await reader({ width, colorScheme });
      await r.open();
      await r.press('d');
      await r.go('op-CreateBoard');
      await r.page.locator('#clause-CreateBoard-ReqPre-2 .rb.nt').click();
      await r.page.locator('#op-CreateBoard tr.note-row').first().waitFor();
      const wide: string[] = [];
      for (const id of KINDS) {
        await r.go(id);
        if ((await sideways(r)) > 0) wide.push(id);
      }
      assert.deepEqual(wide, []);
      assert.deepEqual(r.errors, []);
    });
  }
}

test('no page raises an error in the console or in the page, whichever is visited', async () => {
  const r = await reader({});
  await r.open();
  for (const id of pagesOf(built)) await r.go(id);
  await r.go('review-comments');
  await r.go('type-Board');
  assert.deepEqual(r.errors, []);
});

/**
 * The contrast of what an element says against what is behind it, as it is painted: its colour
 * with the opacity of all it is in, over the grounds of all it is in, from the page up. 4.5 is
 * what a text needs to be read (WCAG 1.4.3), and a glyph on a button is one.
 */
const contrastOf = (r: Reader, selector: string): Promise<number> =>
  r.page.evaluate((selector) => {
    const context = document.createElement('canvas').getContext('2d', { willReadFrequently: true })!;
    const painted = (color: string): number[] => {
      context.clearRect(0, 0, 1, 1);
      context.fillStyle = color;
      context.fillRect(0, 0, 1, 1);
      const [red = 0, green = 0, blue = 0, alpha = 0] = context.getImageData(0, 0, 1, 1).data;
      return [red, green, blue, alpha / 255];
    };
    const over = (top: number[], under: number[]): number[] => [0, 1, 2].map((at) => top[at]! * top[3]! + under[at]! * (1 - top[3]!)).concat(1);
    const light = (colour: number[]): number => {
      const [red, green, blue] = colour.slice(0, 3).map((value) => (value / 255 <= 0.03928 ? value / 255 / 12.92 : ((value / 255 + 0.055) / 1.055) ** 2.4));
      return 0.2126 * red! + 0.7152 * green! + 0.0722 * blue!;
    };
    const inside: Element[] = [];
    for (let one: Element | null = document.querySelector(selector); one; one = one.parentElement) inside.unshift(one);
    const ground = inside.reduce((under, one) => over(painted(getComputedStyle(one).backgroundColor), under), [255, 255, 255, 1]);
    const ink = painted(getComputedStyle(inside.at(-1)!).color);
    const shown = over([...ink.slice(0, 3), ink[3]! * inside.reduce((opacity, one) => opacity * Number(getComputedStyle(one).opacity), 1)], ground);
    const [more, less] = [light(shown), light(ground)].sort((a, b) => b - a);
    return (more! + 0.05) / (less! + 0.05);
  }, selector);

for (const colorScheme of ['light', 'dark'] as const) {
  test(`the buttons of a row read at rest, in ${colorScheme}: nothing dims them under what a glyph needs`, async () => {
    const r = await reader({ colorScheme });
    await r.open('op-CreateBoard');
    await r.page.locator('#clause-CreateBoard-ReqPre-2 .rb.nt').click();
    await r.page.locator('#op-CreateBoard tr.note-row').first().waitFor();
    // The pointer away, and the focus too: what is measured is a button nobody is on.
    await r.page.mouse.move(0, 0);
    await r.page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur());
    for (const selector of ['#case-CreateBoard-examples-1 .rb.fd', '#case-CreateBoard-examples-1 .rb.run', '#case-CreateBoard-examples-1 .rb.nt', '#op-CreateBoard .note .rb[data-del]']) {
      const contrast = await contrastOf(r, selector);
      assert.ok(contrast >= 4.5, `${selector}: ${contrast.toFixed(2)}`);
    }
  });
}

const background = (r: Reader): Promise<number[]> => r.page.evaluate(() => (getComputedStyle(document.body).backgroundColor.match(/\d+/g) ?? []).map(Number));
const light = (rgb: number[]): boolean => (rgb[0]! + rgb[1]! + rgb[2]!) / 3 > 200;

/** What the button of the theme says, and which of its two icons shows. */
const themeButton = (r: Reader): Promise<[string | null, string[]]> => r.page.locator('#thm').evaluate((button) => [button.getAttribute('aria-label'), [...button.querySelectorAll('svg')].filter((icon) => getComputedStyle(icon).display !== 'none').map((icon) => icon.getAttribute('class') ?? '')]);

test('the theme is the system\'s, light or dark, until one is chosen; its button, at the end of the bar, shows the other', async () => {
  const bright = await reader({ colorScheme: 'light' });
  const night = await reader({ colorScheme: 'dark' });
  await bright.open();
  await night.open();
  assert.equal(light(await background(bright)), true);
  assert.equal(light(await background(night)), false);
  assert.deepEqual(await themeButton(bright), ['Switch to the dark theme', ['i-moon']]);
  assert.deepEqual(await themeButton(night), ['Switch to the light theme', ['i-sun']]);
  assert.equal(await night.page.evaluate(() => document.documentElement.dataset.theme), undefined);
  // The two icons end the bar of tools, at the right of the page: the theme, then opspicy on GitHub.
  const at = async (selector: string) => (await bright.page.locator(selector).boundingBox())!;
  const [note, theme, github, width] = [await at('#pnote'), await at('#thm'), await at('#github'), bright.page.viewportSize()!.width];
  assert.ok(note.x < theme.x && theme.x < github.x && github.x + github.width > width - 80 && theme.y < 60, JSON.stringify([note, theme, github]));
  assert.deepEqual([await bright.page.locator('#github').getAttribute('href'), await bright.page.locator('.side select').count()], ['https://github.com/enspirit/opspicy', 0]);
});

test('a click on its button gives the other theme, which is remembered after a reload; back to the system\'s, nothing is chosen any more', async () => {
  const r = await reader({ colorScheme: 'light' });
  await r.open();
  await r.page.click('#thm');
  const dark = await background(r);
  assert.equal(light(dark), false);
  assert.ok(Math.max(...dark) < 60, `dark is really dark: ${dark}`);
  assert.equal(await r.stored('opspicy.theme'), '"dark"');
  assert.deepEqual(await themeButton(r), ['Switch to the light theme', ['i-sun']]);
  await r.page.reload();
  assert.deepEqual(await themeButton(r), ['Switch to the light theme', ['i-sun']]);
  assert.equal(light(await background(r)), false);
  await r.page.click('#thm');
  assert.equal(light(await background(r)), true);
  assert.deepEqual([await r.stored('opspicy.theme'), await r.page.evaluate(() => document.documentElement.dataset.theme)], ['""', undefined]);
  await r.page.reload();
  assert.deepEqual(await themeButton(r), ['Switch to the dark theme', ['i-moon']]);
});
