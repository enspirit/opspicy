// The browser the tests drive: the Chrome that is installed (or the one `CHROME` names), headless,
// and a page of it opened on the explorer's document by `file://`, as the explorer is really used.
import { after, before } from 'node:test';
import { chromium } from 'playwright-core';
import type { Browser, BrowserContext, Page } from 'playwright-core';
import type { Built } from './suite.ts';

/** What is said when there is no Chrome to drive: a test run that did not look at the page is never green. */
const NO_CHROME = 'The browser tests need Chrome: install Google Chrome, or set CHROME to the path of a Chrome or Chromium executable.';

/** How long a Chrome has to start: far more than it takes, far less than the three minutes Playwright would wait. */
const STARTS_WITHIN = 30_000;

/**
 * Starts the browser, or fails saying what to install or set. The test files each start one, side
 * by side, and a machine that starts a dozen at once sometimes leaves one waiting: a Chrome that
 * did not start in time is started once more, where one that is not there fails at once.
 */
export async function launch(): Promise<Browser> {
  const executablePath = process.env.CHROME || undefined;
  const start = (): Promise<Browser> => chromium.launch({ ...(executablePath ? { executablePath } : { channel: 'chrome' }), timeout: STARTS_WITHIN });
  try {
    return await start().catch((error: unknown) => (/timeout/i.test(String(error)) ? start() : Promise.reject(error)));
  } catch (error) {
    throw new Error(`${NO_CHROME} (${String(error instanceof Error ? error.message : error).split('\n')[0]})`);
  }
}

export interface Options {
  width?: number;
  height?: number;
  colorScheme?: 'light' | 'dark';
  /** False reads the page as it is without its script. */
  script?: boolean;
}

/** A page of the browser on the document, with what went wrong in it written down. */
export interface Reader {
  page: Page;
  context: BrowserContext;
  /** Every error of the console and every error of the page, since the reader was made. */
  errors: string[];
  /** Opens the document afresh at an address (`#op-CreateBoard`, or nothing for the overview), with nothing kept by the browser. */
  open(hash?: string): Promise<void>;
  /** Changes the address inside the document, and returns when the page has followed it. */
  go(hash: string): Promise<void>;
  /** Presses a key as the reader would, on what has the focus. */
  press(key: string): Promise<void>;
  /** What the browser keeps under a key, as text. */
  stored(key: string, module?: 'localStorage' | 'sessionStorage'): Promise<string | null>;
  close(): Promise<void>;
}

/** A reader on a document, in a context of its own. */
export async function readerOf(browser: Browser, built: Built, options: Options = {}): Promise<Reader> {
  const context = await browser.newContext({
    viewport: { width: options.width ?? 1360, height: options.height ?? 900 },
    colorScheme: options.colorScheme ?? 'light',
    javaScriptEnabled: options.script !== false,
    timezoneId: 'Europe/Brussels',
    locale: 'en-GB',
  });
  const page = await context.newPage();
  // A runner of CI is slower than a desk, and runs the test files side by side: a wait that is long enough there.
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on('console', (message) => message.type() === 'error' && errors.push(`console: ${message.text()}`));
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  const address = (hash: string): string => `${built.url}${hash ? `#${hash.replace(/^#/, '')}` : ''}`;
  return {
    page,
    context,
    errors,
    async open(hash = '') {
      if (options.script !== false) {
        await page.goto(built.url);
        await page.evaluate(() => (localStorage.clear(), sessionStorage.clear()));
      }
      await page.goto('about:blank');
      await page.goto(address(hash));
      await page.waitForLoadState('load');
      if (options.script !== false) await page.waitForSelector('html.js');
    },
    async go(hash) {
      const wanted = `#${hash.replace(/^#/, '')}`;
      await page.evaluate(
        (to) =>
          new Promise<void>((done) => {
            if (location.hash === to) return done();
            addEventListener('hashchange', () => setTimeout(done), { once: true });
            location.hash = to;
          }),
        wanted,
      );
    },
    press: (key) => page.keyboard.press(key),
    stored: (key, module = 'localStorage') => page.evaluate(([where, name]) => window[where as 'localStorage'].getItem(name as string), [module, key]),
    close: () => context.close(),
  };
}

/** For a test file: one browser and one reader, made before its tests and closed after them; what the reader is for is read when a test runs. */
export function useReader(built: Built, options: Options = {}): () => Reader {
  let browser: Browser | undefined;
  let reader: Reader | undefined;
  before(async () => {
    browser = await launch();
    reader = await readerOf(browser, built, options);
  });
  after(async () => {
    await reader?.close();
    await browser?.close();
  });
  return () => reader!;
}
