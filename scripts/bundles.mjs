import { resolve } from 'node:path';
import { regularFileBelow, verifyCopiedArtifact } from './releases.mjs';

// Games whose loader and mods come as one ZIP that players unpack themselves (data/bundles.json).
const versionText = /^\d+\.\d+(?:\.\d+)?$/;
const utc = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/;

function fail(message) { throw new Error(`Bundles: ${message}`); }

// An edition is a game of its own on Steam that shares the page and the mods of its series.
const year = bundle => (bundle.edition ? /\d{4}/.exec(bundle.edition)[0] : '');
export const bundleAnchor = bundle => (bundle.edition ? `edition-${year(bundle)}` : 'download');
export const bundlePath = bundle => `/downloads/${bundle.game}${bundle.edition ? `-${year(bundle)}` : ''}/${bundle.version}/${bundle.fileName}`;

export function validateBundles(data, games, catalog) {
  if (data?.schema !== 1 || !Array.isArray(data.bundles)) fail('expected schema 1 and a list');
  const seen = new Set();
  for (const bundle of data.bundles) {
    if (bundle.edition !== undefined && !/^[A-Za-z -]+ \d{4} Edition$/.test(bundle.edition)) fail(`${bundle.game}: invalid edition`);
    const known = bundle.game + bundleAnchor(bundle);
    if (!games.some(game => game.id === bundle.game) || seen.has(known)) fail(`unknown or repeated game ${bundle.game}`);
    seen.add(known);
    if (!versionText.test(bundle.version || '') || !versionText.test(bundle.gameVersion || '')) fail(`${bundle.game}: version and gameVersion are required`);
    if (!utc.test(bundle.publishedUtc || '')) fail(`${bundle.game}: publishedUtc`);
    if (!/^[A-Za-z0-9._-]+\.zip$/.test(bundle.fileName || '') || !Number.isInteger(bundle.size) || !/^[a-f0-9]{64}$/.test(bundle.sha256 || '')) fail(`${bundle.game}: fileName, size and sha256 are required`);
    if (typeof bundle.signed !== 'boolean') fail(`${bundle.game}: say whether the files are signed`);
    if (!Array.isArray(bundle.mods) || !bundle.mods.length) fail(`${bundle.game}: a bundle lists its mods`);
    for (const { package: id, version, changelog, publishedUtc = bundle.publishedUtc, earlier = [], brief, description, parts } of bundle.mods) {
      const mod = catalog.mods.find(entry => entry.game === bundle.game && entry.package === id);
      if (!mod || mod.status !== 'upcoming' || bundle.mods.filter(entry => entry.package === id).length > 1) fail(`${bundle.game}: ${id} must be one upcoming mod of the catalog`);
      if (!versionText.test(version || '') || typeof changelog !== 'string' || !changelog.trim()) fail(`${bundle.game}: ${id} needs a version and a changelog`);
      // Newest first. A mod that didn't change since an earlier ZIP keeps the date it came out.
      const dates = [bundle.publishedUtc, publishedUtc, ...earlier.map(entry => entry.publishedUtc)];
      if (dates.some((date, n) => !utc.test(date || '') || (n && date > dates[n - 1])) || earlier.some(entry => !versionText.test(entry.version || '') || entry.version === version || !entry.changelog?.trim())) fail(`${bundle.game}: ${id} earlier versions`);
      // The catalog's texts have figures measured in the first game, so an edition says what its own mods do.
      if (bundle.edition && (!brief || brief.length > 90 || !description)) fail(`${bundle.edition}: ${id} needs its own brief and description`);
      if (parts && !(parts.length === 2 && parts.every(Number.isInteger) && 0 < parts[0] && parts[0] < parts[1])) fail(`${bundle.game}: ${id} parts are [how many it has, how many there are]`);
    }
  }
  return data.bundles;
}

function released(mod, bundle) {
  const { version, changelog, publishedUtc = bundle.publishedUtc, earlier = [] } = bundle.mods.find(entry => entry.package === mod.package);
  return [{ version, publishedUtc, changelog }, ...earlier].map(entry => ({ ...entry, channel: 'preview', multiplayer: { role: null, dedicatedServer: null, settings: null } }));
}

// The catalog with every mod that comes in a bundle listed at the version it has there.
export function withBundles(catalog, bundles) {
  const mods = catalog.mods.map(mod => {
    const bundle = bundles.find(entry => entry.game === mod.game && !entry.edition);
    if (!bundle?.mods.some(entry => entry.package === mod.package)) return mod;
    return { ...mod, status: 'listed', bundle, releases: released(mod, bundle) };
  });
  return { ...catalog, mods };
}

// The mods of each edition that is out, under the id its store has in the Manager (gps5-2027).
export function editionCatalog(catalog, bundles) {
  const mods = bundles.filter(entry => entry.edition).flatMap(bundle => bundle.mods.map(({ package: id, brief, description }) => {
    const mod = catalog.mods.find(entry => entry.game === bundle.game && entry.package === id);
    return { ...mod, game: `${bundle.game}-${year(bundle)}`, brief, description, media: [], releases: released(mod, bundle) };
  }));
  return { ...catalog, mods };
}

export async function bundleFiles(root, bundles) {
  const files = [];
  for (const bundle of bundles) {
    const found = await regularFileBelow(resolve(root, 'artifacts/hosted'), bundlePath(bundle).slice('/downloads/'.length));
    const metadata = { sitePath: bundlePath(bundle), size: bundle.size, sha256: bundle.sha256 };
    await verifyCopiedArtifact(found.path, metadata);
    files.push({ metadata, source: found.path });
  }
  return files;
}
