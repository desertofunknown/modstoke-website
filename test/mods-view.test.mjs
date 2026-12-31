import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import { amount, renderDescription, renderModList } from '../src/mods-view.mjs';
import { translator } from '../src/i18n.mjs';
import { renderPages } from '../src/templates.mjs';
import { managerCatalogs, validateStoreCatalog } from '../scripts/store.mjs';
import { validateReleaseIndex } from '../scripts/releases.mjs';

const json = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const site = await json('../data/site.json');
const catalog = validateStoreCatalog(await json('../data/store/catalog.json'));
const releaseIndex = validateReleaseIndex(await json('../data/releases.json'));
const assets = { 'style.css': 'style.test.css', 'app.js': 'app.test.js', 'servers.css': 's.css', 'servers.js': 's.js', 'guides.css': 'g.css' };
const manager = releaseIndex.releases.find(record => record.releaseId === releaseIndex.latest.manager);
const allMedia = new Set(catalog.mods.flatMap(mod => mod.media.map(item => item.path)));
const render = (options = {}) => Object.fromEntries(renderPages(site, assets, { releaseIndex, catalog, media: allMedia, screenshots: [], ...options }));

test('descriptions are escaped plain text with paragraphs and dash lists only', () => {
  const html = renderDescription('First <b>line</b>\nsecond line\n\n- one & two\n- three\n\n- mixed\nnot a list');
  assert.match(html, /<p>First &lt;b&gt;line&lt;\/b&gt;<br>second line<\/p>/);
  assert.match(html, /<ul><li>one &amp; two<\/li><li>three<\/li><\/ul>/);
  assert.match(html, /<p>- mixed<br>not a list<\/p>/);
  assert.equal(renderDescription('From GeoNames (https://www.geonames.org/), and https://modstoke.com/a.'), '<p>From GeoNames (<a href="https://www.geonames.org/">www.geonames.org</a>), and <a href="https://modstoke.com/a">modstoke.com/a</a>.</p>');
});

test('the Manager gets a list per game, by the ids its store installs', () => {
  const lists = managerCatalogs(catalog, allMedia);
  assert.deepEqual(Object.keys(lists).sort(), ['gps5', 'rounds']);
  const mod = lists.gps5.mods.find(entry => entry.id === 'world_data');
  assert.equal(mod.page, '/mods/gps5.world-data/');
  assert.ok(mod.summary.length <= 90);
  assert.deepEqual(mod.changes, []);
  const pictures = lists.gps5.mods.find(entry => entry.id === 'interface').media;
  assert.deepEqual(Object.keys(pictures[0]), ['kind', 'path', 'alt']);
  assert.equal(lists.rounds.mods[0].name, 'Sibling Rivalry');
  assert.deepEqual(managerCatalogs(catalog, new Set()).gps5.mods.find(entry => entry.id === 'interface').media, []);

  const released = structuredClone(catalog);
  const release = (version, day) => ({ ...structuredClone(catalog.mods[0].releases[0]), version, publishedUtc: `2026-12-${day}T10:00:00Z`, changelog: `About ${version}.` });
  released.mods.find(entry => entry.package === 'vulkan').releases = [release('0.9.0', '20'), release('0.10.0', '24')];
  assert.deepEqual(managerCatalogs(released, allMedia).gps5.mods.find(entry => entry.id === 'vulkan').changes[0], { version: '0.10.0', date: '2026-12-24', text: 'About 0.10.0.' });

  const broken = structuredClone(catalog);
  broken.mods.find(entry => entry.package === 'vulkan').package = 'interface';
  assert.throws(() => validateStoreCatalog(broken), /package id/);
});

test('the catalog validator accepts the data file and rejects broken records', () => {
  const broken = edit => { const copy = structuredClone(catalog); edit(copy.mods[0]); return () => validateStoreCatalog(copy); };
  assert.throws(broken(mod => { mod.slug = 'Other'; }), /slug/);
  assert.throws(broken(mod => { mod.releases[0].package = { fileName: 'x.zip' }; }), /signed store pipeline/);
  assert.throws(broken(mod => { mod.media[0].kind = 'video'; }), /cover/);
  assert.throws(broken(mod => { mod.releases[0].multiplayer.role = 'everyone'; }), /multiplayer/);
  assert.throws(broken(mod => { mod.releases[0].version = '1.0'; }), /version/);
});

test('the mod list works without scripts and escapes its data', () => {
  const fixture = structuredClone(catalog);
  fixture.mods[0].name = 'Client <test>';
  const html = renderModList({ catalog: fixture, games: site.games }, new Set());
  assert.match(html, /<form class="list-tools" role="search">/);
  assert.equal((html.match(/<article class="mod-card /g) || []).length, catalog.mods.length);
  for (const game of site.games) assert.ok(html.includes(`href="/${game.id}/#mods" data-game="${game.id}"`), game.id);
  assert.match(html, /Client &lt;test&gt;/);
  assert.doesNotMatch(html, /<img\b/);
});

test('an upcoming mod has a page that offers nothing to download', () => {
  const pages = render();
  const upcoming = catalog.mods.filter(mod => mod.status === 'upcoming');
  for (const mod of upcoming) {
    const html = pages[`/mods/${mod.slug}/`];
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1, mod.slug);
    assert.match(html, /In development, by OpenACAI/);
    assert.doesNotMatch(html, /nexusmods\.com|<h2>Install/, mod.slug);
    for (const row of mod.measured?.rows || []) assert.ok(html.includes(`<td>${row.with}</td>`), `${mod.slug}: ${row.label}`);
  }
  const broken = structuredClone(catalog);
  const mod = broken.mods.find(entry => entry.status === 'upcoming');
  mod.releases = [catalog.mods[0].releases[0]];
  assert.throws(() => validateStoreCatalog(broken), /upcoming mod has no releases/);
  mod.releases = []; mod.game = 'chess';
  assert.throws(() => validateStoreCatalog(broken), /unknown game/);
});

test('every game has a page in its own colour with its own mods and says whose game it is', () => {
  const pages = render();
  for (const game of site.games) {
    const html = pages[`/${game.id}/`];
    assert.ok(html.includes(`<body class="game-${game.id}">`), game.id);
    for (const mod of catalog.mods) assert.equal(html.includes(`href="/mods/${mod.slug}/"`), mod.game === game.id, `${game.id}: ${mod.slug}`);
    assert.ok(html.includes(`Not affiliated with or endorsed by ${game.maker}.`));
    assert.equal(html.includes(`Download Manager ${manager.version}`), game.status === 'released', game.id);
  }
});

test('every listed mod gets a page with its version anchor, details and Nexus link', () => {
  const pages = render();
  for (const mod of catalog.mods.filter(entry => entry.status === 'listed')) {
    const html = pages[`/mods/${mod.slug}/`];
    const version = mod.releases[0].version;
    assert.ok(html, mod.slug);
    assert.equal((html.match(/<h1[ >]/g) || []).length, 1);
    assert.ok(html.includes(`id="v${version}"`), `${mod.slug} anchor`);
    assert.ok(html.includes(`https://www.nexusmods.com/sonsoftheforest/mods/${mod.crossRefs.nexusModId}`));
    assert.match(html, /Dedicated server/);
    if (!mod.license) assert.match(html, /Licence<\/dt><dd>Not stated/);
  }
});

test('pages without media files render no image references', () => {
  const pages = render({ media: new Set() });
  for (const [path, html] of Object.entries(pages)) assert.doesNotMatch(html, /<img\b|srcset="\/assets\//, path);
});

test('the home page lists the games, the mods that are out and the current releases from data', () => {
  const home = render()['/'];
  for (const game of site.games) assert.ok(home.includes(`<a class="game-panel game-${game.id}" href="/${game.id}/">`));
  for (const mod of catalog.mods.filter(entry => entry.status === 'listed')) assert.ok(home.includes(`href="/mods/${mod.slug}/"`));
  const manager = releaseIndex.releases.find(record => record.releaseId === releaseIndex.latest.manager);
  assert.ok(home.includes(`Download Manager ${manager.version}`));
  assert.match(home, /class="ledger"/);
});

// Runs app.js on a small store page: a tab per game, the two filters and three mods.
async function store(address = '/mods/') {
  const element = extra => ({ attributes: {}, handlers: {}, hidden: false, addEventListener(type, fn) { this.handlers[type] = fn; }, setAttribute(name, value) { this.attributes[name] = value; }, removeAttribute(name) { delete this.attributes[name]; }, focus() {}, ...extra });
  const select = values => Object.defineProperty(element({ value: 'all' }), 'selectedIndex', { get() { return values.indexOf(this.value); } });
  const cards = [['Client tablet', 'forest', 'ready', 'all-players'], ['Admin roster', 'forest', 'ready', 'host'], ['Performance saves', 'gps5', 'upcoming', '']]
    .map(([modName, game, state, role]) => ({ dataset: { modName, game, state, role }, hidden: false }));
  const tabs = ['all', 'forest', 'gps5'].map(game => element({ dataset: { game } }));
  const clear = element();
  const page = { '.list-tools': element({}), '#mod-search': element({ value: '' }), '#role-filter': select(['all', 'all-players', 'host']), '#state-filter': select(['all', 'ready', 'upcoming']), '#search-status': { textContent: '' }, '.no-match': { hidden: true, querySelector: () => clear } };
  const location = new URL(address, 'https://modstoke.com');
  const go = (_, __, to) => { location.href = new URL(to, location).href; };
  const window = element();
  vm.runInNewContext(await readFile(new URL('../src/app.js', import.meta.url), 'utf8'), { window, location, URLSearchParams, history: { pushState: go, replaceState: go },
    document: { addEventListener() {}, querySelector: name => page[name], querySelectorAll: name => ({ '[data-mod-name]': cards, '.game-tabs a': tabs })[name] || [] } });
  const pick = (name, value, type = 'change') => { page[name].value = value; page[name].handlers[type](); };
  const click = target => target.handlers.click({ preventDefault() {}, button: 0 });
  return { page, tabs, clear, window, location, pick, click, shown: () => cards.filter(card => !card.hidden).map(card => card.dataset.modName) };
}

test('the store filters by game, status, multiplayer and search, and keeps the choice in the address', async () => {
  const { page, tabs, clear, location, pick, click, shown } = await store();
  pick('#mod-search', 'ROSTER admin', 'input');
  assert.deepEqual(shown(), ['Admin roster']);
  assert.equal(location.search, '?q=ROSTER+admin');
  pick('#role-filter', 'all-players');
  assert.deepEqual(shown(), []);
  assert.equal(page['.no-match'].hidden, false);
  assert.match(page['#search-status'].textContent, /0 of 3/);
  click(clear);
  assert.equal(shown().length, 3);
  assert.equal(location.search, '');
  click(tabs[2]);
  assert.deepEqual(shown(), ['Performance saves']);
  assert.equal(tabs[2].attributes['aria-current'], 'true');
  assert.equal(tabs[0].attributes['aria-current'], undefined);
  assert.equal(location.search, '?game=gps5');
  pick('#state-filter', 'ready');
  assert.deepEqual(shown(), []);
});

test('a shared store address opens with its filters, and an unknown value is ignored', async () => {
  const shared = await store('/mods/?game=forest&multiplayer=host');
  assert.deepEqual(shared.shown(), ['Admin roster']);
  assert.equal(shared.page['#role-filter'].value, 'host');
  shared.location.search = '';
  shared.window.handlers.popstate();
  assert.equal(shared.shown().length, 3);
  assert.equal((await store('/mods/?game=chess&status=lost')).shown().length, 3);
});

test('measured values use the decimal mark of the language', () => {
  assert.equal(amount(translator('en'), '2.6 s'), '2.6 s');
  assert.equal(amount(translator('de'), '2.6 s'), '2,6 s');
  assert.equal(amount(translator('ja'), '194 fps'), '194 fps');
});
