import { setTimeout } from 'node:timers/promises';
import { readFile, readdir, mkdir, writeFile, copyFile, mkdtemp, rename, rmdir } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolve, dirname, basename } from 'node:path';
import { validate } from './model.mjs';
import { assetName } from './assets.mjs';
import { projectKnowledgeSnapshot } from '../src/project-knowledge-view.mjs';
import { sitemap, robots } from '../src/seo.mjs';
import { validateReleaseIndex, verifiedArtifacts, verifyCopiedArtifact, loaderManifest, packageInventoryPath } from './releases.mjs';
import { validateStoreCatalog, availableMedia, mediaVariants, managerCatalogs } from './store.mjs';
import { validateBundles, withBundles, editionCatalog, bundleFiles } from './bundles.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const data = validate(JSON.parse(await readFile(resolve(root, 'data/site.json'), 'utf8')));
const releaseIndex = validateReleaseIndex(JSON.parse(await readFile(resolve(root, 'data/releases.json'), 'utf8')));
const projectKnowledge = projectKnowledgeSnapshot(JSON.parse(await readFile(resolve(root, 'data/project-knowledge.json'), 'utf8')), releaseIndex);
// PAGES_ONLY leaves the Manager and Loader files out: they stay on the server when only the pages change.
const pagesOnly = process.env.PAGES_ONLY === '1';
const hostedArtifacts = pagesOnly ? [] : await verifiedArtifacts(root, releaseIndex);
const reviewed = validateStoreCatalog(JSON.parse(await readFile(resolve(root, 'data/store/catalog.json'), 'utf8')));
const bundles = validateBundles(JSON.parse(await readFile(resolve(root, 'data/bundles.json'), 'utf8')), data.games, reviewed);
const catalog = withBundles(reviewed, bundles);
const bundled = await bundleFiles(root, bundles);
const media = await availableMedia(root, catalog);
import { renderPages } from '../src/templates.mjs';
import { languageScript } from '../src/layout.mjs';
import { sceneFiles } from '../src/game-art.mjs';
import { worldFiles } from '../src/world-view.mjs';
const assetBytes = {};
const assets = {};
for(const name of ['style.css','app.js','servers.css','servers.js','guides.css','support.js','bans.css','bans.js',...(data.assembly?['assembly.css','assembly.js']:[]),'world.css','world.js']) {
 assetBytes[name]=await readFile(resolve(root,'src',name));
 // The pages and the script draw a term's seal with the same code.
 if(name==='assembly.js') assetBytes[name]=Buffer.concat([Buffer.from((await readFile(resolve(root,'src/seal.mjs'),'utf8')).replace('export function','function')),assetBytes[name]]);
 assets[name]=assetName(name,assetBytes[name]);
}
// Written from the site's list of languages, so it never disagrees with the pages.
assetBytes['lang.js']=Buffer.from(languageScript());
assets['lang.js']=assetName('lang.js',assetBytes['lang.js']);
const screenshots = {};
for(const file of [...worldFiles,...['1600.webp','1600.jpg','800.webp'].map(end=>`games/gps5-trailer-${end}`),'manager-overview.webp','manager-overview-800.webp','manager-trailer.jpg','manager-trailer.webp','manager-trailer-800.webp','loader-trailer.jpg','loader-trailer.webp','loader-trailer-800.webp','modstoke-social.jpg','modstoke-logo.png',...sceneFiles,...mediaVariants('/assets/tools/loader-mods-menu-1600.webp').map(path=>path.slice('/assets/'.length))]) {
 try { screenshots[file]=await readFile(resolve(root,'src/assets',file)); }
 catch(error) { if(error.code!=='ENOENT') throw error; }
}
const toolShots = mediaVariants('/assets/tools/loader-mods-menu-1600.webp').every(path=>screenshots[path.slice('/assets/'.length)]) ? ['loader-mods-menu'] : [];
const pages = renderPages(data, assets, {screenshots:Object.keys(screenshots), releaseIndex, projectKnowledge, catalog, bundles, media, toolShots});
// Windows refuses to move a folder while a virus scan still has one of its files open.
async function move(from, to, tries = 20) {
  try { await rename(from, to); }
  catch (error) {
    if (error.code !== 'EPERM' || !tries) throw error;
    await setTimeout(100);
    await move(from, to, tries - 1);
  }
}
const lock = resolve(root, '.build-lock');
await mkdir(lock); // Refuse concurrent publishers rather than interleave output.
let previous;
let movedPrevious = false;
try {
const staging = await mkdtemp(resolve(root, '.build-stage-')); 
for (const [path,html] of pages) {
 const out=resolve(staging,path.slice(1)); await mkdir(out,{recursive:true}); await writeFile(resolve(out,'index.html'),html);
}
for(const name of Object.keys(assets)) await writeFile(resolve(staging,assets[name]),assetBytes[name]);
await writeFile(resolve(staging,'asset-manifest.json'),JSON.stringify(assets,null,2)+'\n');
await writeFile(resolve(staging,'release-index.json'),JSON.stringify(releaseIndex,null,2)+'\n');
for(const [game,list] of Object.entries({...managerCatalogs(catalog,media),...managerCatalogs(editionCatalog(reviewed,bundles),media)})) { await mkdir(resolve(staging,'store',game),{recursive:true}); await writeFile(resolve(staging,'store',game,'catalog.json'),JSON.stringify(list,null,2)+'\n'); }
await mkdir(resolve(staging,'community'),{recursive:true});
await writeFile(resolve(staging,'community/knowledge.json'),JSON.stringify(projectKnowledge,null,2)+'\n');
await copyFile(resolve(root,'src/favicon.svg'),resolve(staging,'favicon.svg'));
await writeFile(resolve(staging,'sitemap.xml'),sitemap(pages.map(([path])=>path)));
await writeFile(resolve(staging,'robots.txt'),robots);
await mkdir(resolve(staging,'assets'),{recursive:true});
for(const [file,bytes] of Object.entries(screenshots)) { await mkdir(dirname(resolve(staging,'assets',file)),{recursive:true}); await writeFile(resolve(staging,'assets',file),bytes); }
for(const path of media) for(const variant of mediaVariants(path)) { const target=resolve(staging,variant.slice(1)); await mkdir(dirname(target),{recursive:true}); await copyFile(resolve(root,'src',variant.slice(1)),target); }
await mkdir(resolve(staging,'fonts'),{recursive:true});
for(const file of await readdir(resolve(root,'src/fonts'))) if(/\.woff2$|^LICENSE\.txt$/.test(file)) await copyFile(resolve(root,'src/fonts',file),resolve(staging,'fonts',file));
for (const {metadata,source} of [...hostedArtifacts, ...bundled]) {
 const target=resolve(staging,'.'+metadata.sitePath);
 await mkdir(dirname(target),{recursive:true});
 await copyFile(source,target);
 await verifyCopiedArtifact(target,metadata);
}
for (const record of releaseIndex.releases.filter(x=>x.product==='loader')) {
 const manifest=await loaderManifest(root,record,process.env.PUBLIC_ORIGIN);
 const bundle=hostedArtifacts.find(x=>x.record.releaseId===record.releaseId);
 if (bundle) {
  const inventory=await packageInventoryPath(root,record.releaseId);
  execFileSync(process.env.PYTHON || (process.platform==='win32'?'python':'python3'),[
   resolve(root,'scripts/verify-loader-zip.py'), bundle.source,
   resolve(root,'data/loader-manifests',`${record.releaseId}.json`),
   inventory,
   record.bundled.sdk.assemblyPath,record.bundled.client?.installPath ?? '',record.releaseId
  ],{stdio:'inherit'});
 }
 const output=resolve(staging,'releases/loader',record.version,'OpenACAILoader.manifest.json');
 await mkdir(dirname(output),{recursive:true});
 await writeFile(output,JSON.stringify(manifest,null,2)+'\n');
 if (record.releaseId===releaseIndex.latest.loader) {
  const latest=resolve(staging,'releases/loader/latest/OpenACAILoader.manifest.json');
  await mkdir(dirname(latest),{recursive:true});
  await writeFile(latest,JSON.stringify(manifest,null,2)+'\n');
 }
}
// Never serve residual files from an older output tree. Keep all previous bytes
// outside the serving root rather than deleting unknown/user-added content.
await mkdir(resolve(root, '.build-backups'), { recursive: true });
previous = resolve(root, '.build-backups', basename(staging));
try { await move(resolve(root, 'dist'), previous); movedPrevious = true; }
catch (error) { if (error.code !== 'ENOENT') throw error; }
try { await move(staging, resolve(root, 'dist')); }
catch (error) {
  if (movedPrevious) await move(previous, resolve(root, 'dist'));
  throw error;
}
console.log(`Built ${pages.length} pages and ${hostedArtifacts.length + bundled.length} verified release artifacts from a fresh allowlisted staging tree. Previous output preserved outside dist.`);
} finally { await rmdir(lock); }
