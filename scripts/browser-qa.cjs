// Optional: needs Playwright and a Chromium browser. Checks the built site while scripts/serve.mjs runs.
//   BASE=http://localhost:4173 CHROMIUM_PATH=/usr/bin/chromium node scripts/browser-qa.cjs [--shots DIR]
const { chromium } = require('playwright');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const base = process.env.BASE || 'http://localhost:4173';
const shots = process.argv.includes('--shots') ? process.argv[process.argv.indexOf('--shots') + 1] : '';
const widths = [360, 768, 1024, 1440];
const languages = ['de', 'fr', 'es', 'it', 'pt', 'pl', 'cs', 'ru', 'tr', 'sv', 'fi', 'ja', 'ko', 'zh-hans', 'zh-hant'];
const failures = [];

async function each(list, workers, run) {
  const queue = [...list];
  await Promise.all(Array.from({ length: workers }, async () => { while (queue.length) await run(queue.shift()); }));
}

async function checkPage(context, { route, width }) {
  const page = await context.newPage();
  const label = `${width} ${route}`;
  const problem = text => failures.push(`${label}: ${text}`);
  page.on('pageerror', error => problem(error.message));
  page.on('console', message => { if (message.type() === 'error' && !/^Failed to load|\/api\//.test(message.text())) problem(message.text()); });
  await page.setViewportSize({ width, height: width < 700 ? 800 : 900 });
  // The live services aren't part of a local copy.
  page.on('response', reply => { if (reply.status() >= 400 && !reply.url().includes('/api/')) problem(`${reply.status()} ${reply.url()}`); });
  const response = await page.goto(base + route);
  if (response.status() !== 200) problem(`status ${response.status()}`);
  const found = await page.evaluate(async () => {
    const visible = node => node.checkVisibility() && node.getClientRects().length;
    const name = node => `${node.tagName.toLowerCase()}.${node.className} "${node.textContent.trim().slice(0, 40)}"`;
    // Lazy pictures load only near the screen, so ask for all of them.
    const images = [...document.images];
    for (const image of images) image.loading = 'eager';
    await Promise.all(images.map(image => image.decode().catch(() => {})));
    return {
      headings: document.querySelectorAll('h1').length,
      wide: document.documentElement.scrollWidth > innerWidth
        ? [...document.querySelectorAll('body *')].filter(node => visible(node) && node.getBoundingClientRect().right > innerWidth + 1).slice(0, 3).map(name) : [],
      cut: [...document.querySelectorAll('.button, .game-tabs a, nav a, summary, h1, h2, h3')].filter(node => visible(node) && !node.classList.contains('sr-only') && node.scrollWidth > node.clientWidth + 4 && getComputedStyle(node).display !== 'inline').slice(0, 3).map(name),
      broken: images.filter(image => !image.naturalWidth).map(image => image.currentSrc || image.src),
      anchors: [...document.querySelectorAll('a[href*="#"]')].filter(link => link.pathname === location.pathname && link.hash && !document.getElementById(decodeURIComponent(link.hash.slice(1)))).map(link => link.hash),
    };
  });
  if (found.headings !== 1) problem(`${found.headings} h1`);
  for (const kind of ['wide', 'cut', 'broken', 'anchors']) if (found[kind].length) problem(`${kind}: ${found[kind].join(' | ')}`);
  await page.close();
}

async function checkMenus(context) {
  const page = await context.newPage();
  await page.goto(base + '/gps5/');
  const games = page.locator('.games-menu');
  await games.locator('summary').focus();
  await page.keyboard.press('Enter');
  assert.equal(await games.locator('a').first().isVisible(), true, 'Games opens from the keyboard');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.closest('.games-menu') !== null), true, 'Tab goes into the menu');
  await page.keyboard.press('Escape');
  assert.equal(await games.locator('a').first().isVisible(), false, 'Escape closes Games');
  assert.equal(await page.evaluate(() => document.activeElement.tagName), 'SUMMARY', 'Escape gives the focus back');
  await games.locator('summary').click();
  if (shots) await page.screenshot({ path: path.join(shots, 'games-menu.png') });
  await page.mouse.click(700, 800);
  assert.equal(await games.locator('a').first().isVisible(), false, 'A click elsewhere closes Games');
  await page.setViewportSize({ width: 390, height: 844 });
  await page.locator('.menu summary').click();
  assert.equal(await page.locator('.menu-games a').count(), 3);
  if (shots) await page.screenshot({ path: path.join(shots, 'phone-menu.png') });
  await page.close();
}

async function checkStore(context) {
  const page = await context.newPage();
  const cards = () => page.locator('.mod-card:visible').count();
  await page.goto(base + '/mods/');
  const all = await cards();
  await page.locator('.game-tabs a[data-game="gps5"]').click();
  const gps5 = await cards();
  assert.ok(gps5 > 0 && gps5 < all, 'A game tab narrows the list');
  assert.match(page.url(), /game=gps5/);
  await page.locator('#state-filter').selectOption('ready');
  assert.equal(await cards(), await page.locator('.mod-card[data-game="gps5"][data-state="ready"]').count(), 'The status filter works within a game');
  await page.locator('.game-tabs a[data-game="rounds"]').click();
  assert.equal(await cards(), 0);
  assert.equal(await page.locator('.no-match').isVisible(), true);
  await page.locator('#clear-filters').click();
  assert.equal(await cards(), all);
  await page.goto(base + '/mods/?game=rounds');
  assert.equal(await cards(), 1, 'A shared address keeps the filter');
  await page.close();
  const plain = await context.browser().newContext({ javaScriptEnabled: false });
  const still = await plain.newPage();
  await still.goto(base + '/mods/');
  assert.equal(await still.locator('.list-tools').isVisible(), false);
  await still.locator('.game-tabs a[data-game="gps5"]').click();
  assert.match(still.url(), /\/gps5\/#mods$/, 'Without scripts a tab opens the game page');
  await plain.close();
}

async function weigh(browser) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 } });
  for (const route of ['/', '/sons-of-the-forest/', '/gps5/', '/mods/', '/mods/gps5.interface/']) {
    const page = await context.newPage();
    const session = await context.newCDPSession(page);
    await session.send('Network.enable');
    await session.send('Network.setCacheDisabled', { cacheDisabled: true });
    let bytes = 0, files = 0;
    session.on('Network.loadingFinished', event => { bytes += event.encodedDataLength; files++; });
    await page.goto(base + route, { waitUntil: 'networkidle' });
    const shift = await page.evaluate(() => new Promise(done => { new PerformanceObserver(list => done(list.getEntries().reduce((sum, entry) => sum + entry.value, 0))).observe({ type: 'layout-shift', buffered: true }); setTimeout(() => done(0), 300); }));
    console.log(`${route} first view on a phone: ${Math.round(bytes / 1024)} KB in ${files} files, layout shift ${shift.toFixed(3)}`);
    await page.close();
  }
  await context.close();
}

(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH || undefined, headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 }, colorScheme: 'dark' });
  const paths = [...(await (await context.request.get(base + '/sitemap.xml')).text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map(match => new URL(match[1]).pathname);
  const translated = /^\/(de|fr|es|it|pt|pl|cs|ru|tr|sv|fi|ja|ko|zh-hans|zh-hant)\//;
  const english = paths.filter(route => !translated.test(route));
  const main = ['', 'mods/', 'sons-of-the-forest/', 'rounds/', 'gps5/', 'mods/gps5.performance/', 'servers/', 'hosting/', 'tools/'];
  const jobs = [
    ...english.flatMap(route => widths.map(width => ({ route, width }))),
    ...languages.flatMap(code => main.flatMap(route => [360, 768, 970, 1200].map(width => ({ route: `/${code}/${route}`, width })))),
  ];
  await each(jobs, 8, job => checkPage(context, job));
  await checkMenus(context);
  await checkStore(context);
  const missing = await context.request.get(base + '/missing');
  assert.equal(missing.status(), 404);
  await weigh(browser);
  if (shots) {
    fs.mkdirSync(shots, { recursive: true });
    await each(['', 'gps5/', 'rounds/', 'sons-of-the-forest/', 'mods/', 'mods/gps5.interface/'].flatMap(route => [390, 768, 1440].map(width => ({ route, width }))), 6, async ({ route, width }) => {
      const page = await context.newPage();
      await page.setViewportSize({ width, height: 900 });
      await page.goto(`${base}/${route}`);
      await page.evaluate(async () => { for (const image of document.images) image.loading = 'eager'; await Promise.all([...document.images].map(image => image.decode().catch(() => {}))); });
      await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.screenshot({ path: path.join(shots, `${route.replaceAll('/', '_') || 'home'}-${width}.png`), fullPage: true });
      await page.close();
    });
  }
  await browser.close();
  console.log(`${jobs.length} page checks, ${failures.length} problems`);
  for (const line of failures) console.log('  ' + line);
  process.exitCode = failures.length ? 1 : 0;
})().catch(error => { console.error(error); process.exit(1); });
