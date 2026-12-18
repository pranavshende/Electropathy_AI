import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { chromium } = require(path.resolve(process.cwd(), 'server/node_modules/playwright-core'));

const TARGET_URL = process.env.MOBILE_TEST_URL || 'http://127.0.0.1:4173';
const CHROME_PATH =
  process.env.CHROME_PATH ||
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';

const VIEWPORTS = [
  { name: 'Android-360x800', width: 360, height: 800 },
  { name: 'iPhone-390x844', width: 390, height: 844 },
];

async function run() {
  const browser = await chromium.launch({
    executablePath: CHROME_PATH,
    headless: true,
    args: ['--no-sandbox', '--disable-gpu'],
  });

  let checks = 0;
  try {
    for (const vp of VIEWPORTS) {
      const context = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        hasTouch: true,
        isMobile: true,
      });
      const page = await context.newPage();

      const pageErrors = [];
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 20000 });
      await page.waitForSelector('input', { timeout: 10000 });
      checks++;

      // 1. Zero horizontal overflow on Auth / Login screen
      const overflow = await page.evaluate(() => ({
        scrollWidth: document.documentElement.scrollWidth,
        innerWidth: window.innerWidth,
      }));
      assert.ok(
        overflow.scrollWidth <= overflow.innerWidth + 1,
        `${vp.name}: Horizontal overflow detected (${overflow.scrollWidth} > ${overflow.innerWidth})`
      );
      checks++;

      // 2. All .input-field inputs must have >= 16px font-size on mobile to prevent iOS auto-zoom
      const inputFonts = await page.evaluate(() =>
        Array.from(document.querySelectorAll('.input-field')).map((el) => ({
          id: el.id || el.getAttribute('placeholder') || 'input',
          fontSize: parseFloat(getComputedStyle(el).fontSize || '0'),
        }))
      );
      for (const item of inputFonts) {
        assert.ok(
          item.fontSize >= 16,
          `${vp.name}: Input "${item.id}" fontSize ${item.fontSize}px < 16px`
        );
      }
      checks++;

      // 3. Language switcher EN -> HI -> MR renders cleanly with zero overflow
      for (const langLabel of ['हिं', 'मरा', 'EN']) {
        const btn = page.locator('button', { hasText: langLabel }).first();
        if (await btn.count()) {
          await btn.click();
          const langOverflow = await page.evaluate(
            () => document.documentElement.scrollWidth <= window.innerWidth + 1
          );
          assert.ok(langOverflow, `${vp.name}: Overflow after switching to ${langLabel}`);
        }
      }
      checks++;

      // 4. Zero-PHI check in localStorage
      const storageKeys = await page.evaluate(() => Object.keys(localStorage));
      for (const k of storageKeys) {
        const val = await page.evaluate((key) => localStorage.getItem(key) || '', k);
        assert.ok(
          !val.includes('chiefComplaint') && !val.includes('diagnosisName'),
          `${vp.name}: Unexpected clinical PHI in localStorage key ${k}`
        );
      }
      checks++;

      assert.equal(pageErrors.length, 0, `${vp.name}: Uncaught page errors: ${pageErrors.join('; ')}`);
      checks++;

      await context.close();
    }

    console.log(`PASS: mobileViewportE2ETest (${checks}/${checks} checks passed across 360x800 & 390x844)`);
  } finally {
    await browser.close();
  }
}

run().catch((err) => {
  console.error('FAIL: mobileViewportE2ETest', err);
  process.exit(1);
});
