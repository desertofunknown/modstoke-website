import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { bundlePath, editionCatalog, validateBundles, withBundles } from '../scripts/bundles.mjs';
import { managerCatalogs, validateStoreCatalog } from '../scripts/store.mjs';
import { validateReleaseIndex } from '../scripts/releases.mjs';
import { renderPages } from '../src/templates.mjs';
import { LANGUAGES } from '../src/i18n.mjs';

const json = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const site = await json('../data/site.json');
const catalog = validateStoreCatalog(await json('../data/store/catalog.json'));
const releaseIndex = validateReleaseIndex(await json('../data/releases.json'));
const assets = { 'style.css': 'style.test.css', 'app.js': 'app.test.js', 'servers.css': 's.css', 'servers.js': 's.js', 'guides.css': 'g.css' };
const sample = () => ({ schema: 1, bundles: [{
  game: 'gps5', version: '0.12', gameVersion: '1.18', publishedUtc: '2026-12-25T06:00:00Z', fileName: 'Sample.zip', size: 5000000, sha256: 'a'.repeat(64), signed: true,
  mods: [{ package: 'performance', version: '1.10', changelog: 'First public release.' }, { package: 'skip_intro', version: '1.1', changelog: 'First public release.' }],
}] });
const edition = year => {
  const [bundle] = sample().bundles;
  const mods = bundle.mods.map(mod => ({ ...mod, brief: `Made for ${year}.`, description: `About it in ${year}.` }));
  return { ...bundle, edition: `Geo-Political Simulator ${year} Edition`, version: '0.13', mods };
};
const bundles = validateBundles(sample(), site.games, catalog);
const render = list => Object.fromEntries(renderPages(site, assets, { releaseIndex, catalog: withBundles(catalog, list), bundles: list, media: new Set(), screenshots: [] }));

test('the data file is valid', async () => {
  validateBundles(await json('../data/bundles.json'), site.games, catalog);
});

test('a bundle needs a reviewed file and mods the catalog knows', () => {
  const broken = edit => { const data = sample(); edit(data.bundles[0]); return () => validateBundles(data, site.games, catalog); };
  assert.throws(broken(bundle => { bundle.game = 'chess'; }), /unknown/);
  assert.throws(broken(bundle => { bundle.sha256 = ''; }), /sha256/);
  assert.throws(broken(bundle => { bundle.fileName = '../x.zip'; }), /fileName/);
  assert.throws(broken(bundle => { delete bundle.signed; }), /signed/);
  assert.throws(broken(bundle => { bundle.mods[0].package = 'nothing'; }), /upcoming mod/);
  assert.throws(broken(bundle => { bundle.mods[1].package = 'performance'; }), /upcoming mod/);
});

test('a bundle is on its game page and the downloads page, always next to the version it is for', () => {
  const pages = render(bundles);
  const file = `href="${bundlePath(bundles[0])}"`;
  for (const { slug } of LANGUAGES) {
    const base = slug ? `/${slug}` : '';
    const html = pages[`${base}/gps5/`];
    assert.equal(html.split(file).length - 1, 1, slug);
    const beside = html.slice(html.indexOf('class="bundle-only"'), html.indexOf(file));
    assert.ok(beside.length < 900 && ['1.18', '2026', '2027', '<code>avicap32.dll</code>', '<code>gps5_mods</code>'].every(text => beside.includes(text)), slug);
    const downloads = pages[`${base}/releases/`];
    assert.equal(downloads.split(file).length - 1, 1, slug);
    const near = downloads.slice(downloads.indexOf('class="bundle-only"'), downloads.indexOf(file));
    assert.ok(near.length < 900 && ['1.18', '2026', '2027', '<code>avicap32.dll</code>'].every(text => near.includes(text)), slug);
    assert.ok(html.includes('a'.repeat(64)) && html.includes('<code>avicap32.dll</code>'), slug);
    assert.doesNotMatch(html.slice(html.indexOf('<main')), /\{(?:version|size|dll|exe|folder|file|setting|on|off|cfg|config|loader|record|discord|page)\}/, slug);
    assert.ok(pages[`${base}/mods/gps5.performance/`].includes(`href="${base}/gps5/#download"`), slug);
  }
  assert.match(pages['/mods/gps5.performance/'], /id="v1\.10"/);
  assert.match(pages['/mods/gps5.interface/'], /In development, by OpenACAI/);
  assert.doesNotMatch(pages['/mods/gps5.interface/'].split('<main')[1], /#download/);
  assert.ok(!pages['/rounds/'].includes('/downloads/gps5/'));
  assert.match(pages['/'], /2 mods, ready to play/);
});

test('an edition gets its own ZIP on the same page, and the page says which one is missing', () => {
  const [base] = sample().bundles;
  const page = list => render(validateBundles({ schema: 1, bundles: list }, site.games, catalog))['/gps5/'];
  assert.match(page([base]), /with the 2026 or 2027 Edition yet/);
  const one = page([base, edition(2026)]);
  assert.ok(one.includes('id="edition-2026"') && one.includes('href="/downloads/gps5-2026/0.13/Sample.zip"'));
  assert.match(one, /with Geo-Political Simulator 2027 Edition yet/);
  assert.doesNotMatch(one, /Not in it yet/);
  assert.ok(one.includes('href="#edition-2026"') && !page([base]).includes('href="#edition-'));
  const smaller = edition(2026);
  smaller.mods.pop();
  smaller.mods[0].parts = [5, 38];
  assert.match(page([base, smaller]), /Not in it yet: Skip Intro\./);
  assert.match(page([base, smaller]), /5 of 38 parts/);
  smaller.mods[0].parts = [38, 38];
  assert.throws(() => page([base, smaller]), /parts are/);
  assert.doesNotMatch(page([base, edition(2026), edition(2027)]), /Edition yet/);
  assert.throws(() => page([base, edition(2026), edition(2026)]), /repeated/);
});

test('an edition has a list of its own in the Manager, without the texts of the first game', () => {
  const list = [...sample().bundles, edition(2027)];
  const lists = managerCatalogs(editionCatalog(catalog, validateBundles({ schema: 1, bundles: list }, site.games, catalog)), new Set());
  assert.deepEqual(Object.keys(lists), ['gps5-2027']);
  assert.deepEqual(lists['gps5-2027'].mods.map(mod => [mod.id, mod.summary, mod.description]), [['performance', 'Made for 2027.', 'About it in 2027.'], ['skip_intro', 'Made for 2027.', 'About it in 2027.']]);
  assert.deepEqual(managerCatalogs(editionCatalog(catalog, bundles), new Set()), {});
  delete list[1].mods[0].brief;
  assert.throws(() => validateBundles({ schema: 1, bundles: list }, site.games, catalog), /its own brief/);
});

test('the pages only say the Manager covers every game once that version is out', () => {
  const pages = version => {
    const index = structuredClone(releaseIndex);
    index.releases.find(record => record.releaseId === index.latest.manager).version = version;
    return Object.fromEntries(renderPages(site, assets, { releaseIndex: index, catalog: withBundles(catalog, bundles), bundles, media: new Set(), screenshots: [] }));
  };
  for (const [version, covered] of [['0.3.9', false], ['0.4.0', true], ['1.0.0', true]]) {
    const all = pages(version);
    assert.equal(all['/'].includes('It covers all three games'), covered, version);
    assert.equal(all['/tools/'].includes('Still on 0.3 or older?'), covered, version);
    assert.equal(all['/gps5/'].includes('installs the loader and these mods for you'), covered, version);
    assert.equal(all['/rounds/'].includes('That comes with its next version'), !covered, version);
  }
});

test('a later ZIP keeps the versions and dates of its mods apart', () => {
  const first = '2026-12-25T06:00:00Z';
  const data = sample();
  Object.assign(data.bundles[0], { version: '0.12.2', publishedUtc: '2026-12-27T21:00:00Z' });
  data.bundles[0].mods = [
    { package: 'performance', version: '1.11', changelog: 'Faster.', earlier: [{ version: '1.10', publishedUtc: first, changelog: 'First public release.' }] },
    { package: 'skip_intro', version: '1.1', publishedUtc: first, changelog: 'First public release.' },
    { package: 'country_ai', version: '0.2', changelog: 'First version.' },
  ];
  const later = validateBundles(data, site.games, catalog);
  const changes = id => managerCatalogs(withBundles(catalog, later), new Set()).gps5.mods.find(mod => mod.id === id).changes;
  assert.deepEqual(changes('performance').map(entry => [entry.version, entry.date]), [['1.11', '2026-12-27'], ['1.10', '2026-12-25']]);
  assert.deepEqual(changes('skip_intro').map(entry => entry.date), ['2026-12-25']);
  const pages = render(later);
  for (const { slug } of LANGUAGES) {
    const html = pages[`${slug ? `/${slug}` : ''}/gps5/`];
    const update = html.split('<li>').find(line => line.includes('<code>_config</code>'));
    assert.ok(update?.includes('<code>gps5_mods</code>') && update.includes('<code>_loader</code>'), slug);
    assert.ok(html.includes('<code>.country_ai</code>'), slug);
  }
  assert.match(pages['/mods/gps5.performance/'], /id="v1\.11"/);
  assert.ok(!render(bundles)['/gps5/'].includes('<code>_config</code>'));
  const broken = structuredClone(data);
  broken.bundles[0].mods[0].earlier[0].publishedUtc = '2026-12-28T06:00:00Z';
  assert.throws(() => validateBundles(broken, site.games, catalog), /earlier versions/);
});

test('without a bundle there is nothing to download for the game', () => {
  const pages = render([]);
  assert.ok(!pages['/gps5/'].includes('id="download"') && !pages['/gps5/'].includes('/downloads/'));
  assert.match(pages['/mods/gps5.performance/'], /In development, by OpenACAI/);
});
