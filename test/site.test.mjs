import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { LANGUAGES, translator } from '../src/i18n.mjs';
import { sealShapes } from '../src/seal.mjs';
import { renderPages } from '../src/templates.mjs';
import { sitemap as buildSitemap } from '../src/seo.mjs';
const root = new URL('../',import.meta.url);
const build = spawnSync(process.execPath,['scripts/build.mjs'],{cwd:root,encoding:'utf8'});
assert.equal(build.status,0,build.stderr);
const catalog=JSON.parse(await readFile(new URL('../data/store/catalog.json',import.meta.url),'utf8'));
const site=JSON.parse(await readFile(new URL('../data/site.json',import.meta.url),'utf8'));
// A pages-only build has no Manager or Loader files, so links to those that are on the server count.
const onServer=new Set(process.env.PAGES_ONLY==='1'?JSON.parse(await readFile(new URL('../data/releases.json',import.meta.url),'utf8')).releases.filter(record=>!record.offline).flatMap(record=>(record.artifacts||[record]).map(file=>file.sitePath)):[]);
const english=['index.html',...site.games.map(game=>`${game.id}/index.html`),'mods/index.html',...catalog.mods.map(mod=>`mods/${mod.slug}/index.html`),'tools/index.html','docs/index.html','releases/index.html','guides/index.html','guides/geo-political-simulator-5-mods/index.html','gps5/world/index.html','servers/index.html','hosting/index.html','support/index.html',...(site.assembly?['gps5/assembly/','gps5/assembly/how/','gps5/assembly/mine/','gps5/assembly/term/','privacy/assembly/'].map(page=>`${page}index.html`):[]),'404/index.html'];
// Every page is built once per language, English at the root and the others in a folder each.
const languages=[['','en'],...LANGUAGES.filter(l=>l.slug).map(l=>[l.slug+'/',l.code])];
const pages=languages.flatMap(([folder])=>english.map(page=>folder+page));
test('all pages contain accessible navigation and unique main heading',async()=>{
 for(const [folder,code] of languages){
  const i=translator(code);
  for(const page of english){
   const html=await readFile(new URL('../dist/'+folder+page,import.meta.url),'utf8');
   assert.equal((html.match(/<h1[ >]/g)||[]).length,1,folder+page);
   assert.match(html,new RegExp(`<html lang="${code}">`),folder+page);
   assert.match(html,/<main id="main"/);
   assert.match(html,/name="viewport"/);
   assert.ok(html.includes(`>${i.t('layout.skip')}</a>`),folder+page);
   assert.ok(html.includes('hreflang="x-default"')||page==='404/index.html'||html.includes('content="noindex,follow"'),folder+page);
  }
 }
});
test('all local links and fragments resolve',async()=>{
 const files=new Map();
 const read=target=>{if(!files.has(target))files.set(target,readFile(resolve(fileURLToPath(root),'dist','.'+target),'utf8'));return files.get(target);};
 for(const page of pages){
  const html=await readFile(new URL('../dist/'+page,import.meta.url),'utf8');
  for(const [,href] of html.matchAll(/href="([^"]+)"/g)){
   const url=new URL(href,'https://example.invalid/'+page.replace('index.html',''));
   // Canonical and social links name the public origin; other origins are external.
   if(url.origin==='https://modstoke.com') url.host='example.invalid';
   else if(url.origin!=='https://example.invalid') continue;
   const target=url.pathname.endsWith('/')?url.pathname+'index.html':url.pathname;
   if(onServer.has(target)) continue;
   const contents=await read(target);
   // On the world map the part after # is a country, which world.js picks from its list.
   const mark=url.pathname.endsWith('/gps5/world/')&&/^#[A-Z]{2}$/.test(url.hash)?`<option value="${url.hash.slice(1)}">`:`id="${url.hash.slice(1)}"`;
   if(url.hash) assert.ok(contents.includes(mark),`${page}: ${href}`);
  }
 }
});
test('ban pages are built in every language, in its own words, and only the personal ones are unlisted',async()=>{
 const sitemap=await readFile(new URL('../dist/sitemap.xml',import.meta.url),'utf8');
 assert.doesNotMatch(sitemap,/\/bans\/(mine|appeal)\/|\/404\//);
 assert.match(sitemap,/https:\/\/modstoke\.com\/bans\/<\/loc>/);
 assert.match(sitemap,/https:\/\/modstoke\.com\/privacy\/bans\/<\/loc>/);
 const english=JSON.parse(await readFile(new URL('../src/lang/en.json',import.meta.url),'utf8'));
 const texts=(tree,out=[])=>{for(const value of Object.values(tree)) typeof value==='string'?out.push(value):texts(value,out);return out;};
 for(const [folder,code] of languages){
  const own=JSON.parse(await readFile(new URL(`../src/lang/${code}.json`,import.meta.url),'utf8'));
  if(code!=='en') for(const [part,theirs] of [[english.bans,own.bans],[english.client.bans,own.client.bans]]){
   assert.ok(theirs&&texts(theirs).filter(text=>texts(part).includes(text)).length<8,code);
  }
  for(const page of ['bans/','bans/mine/','bans/appeal/','privacy/bans/']){
   const html=await readFile(new URL('../dist/'+folder+page+'index.html',import.meta.url),'utf8');
   assert.equal(html.includes('<meta name="robots" content="noindex,follow">'),page==='bans/mine/'||page==='bans/appeal/',folder+page);
   assert.equal((html.match(/<h1[ >]/g)||[]).length,1,folder+page);
   assert.equal(/<script src="\/bans\.[a-f0-9]{16}\.js" defer>/.test(html),page.length>5&&page.startsWith('bans/'),folder+page);
  }
  const home=await readFile(new URL('../dist/'+folder+'index.html',import.meta.url),'utf8');
  assert.doesNotMatch(home,/href="[^"]*\/bans\//,folder);
  if(code!=='en') assert.ok((await readFile(new URL('../dist/'+folder+'privacy/bans/index.html',import.meta.url),'utf8')).includes(translator(code).t('legal.translationNote')),code);
 }
});
test('the Assembly has one seat for each country, and only its personal pages are unlisted',async()=>{
 const built=renderPages({...site,assembly:true},{'assembly.js':'assembly.test.js'},{catalog,releaseIndex:{latest:{manager:null,loader:null},releases:[]}});
 const pagesOf=new Map(built);
 const sitemap=buildSitemap(built.map(([path])=>path));
 assert.doesNotMatch(sitemap,/\/assembly\/(mine|term)\//);
 for(const [folder] of languages){
  assert.ok(sitemap.includes(`<loc>https://modstoke.com/${folder}gps5/assembly/</loc>`)&&sitemap.includes(`<loc>https://modstoke.com/${folder}gps5/assembly/how/</loc>`),folder);
  const read=page=>pagesOf.get('/'+folder+page);
  const chamber=read('gps5/assembly/');
  const seats=[...chamber.matchAll(/data-seat="(\w\w)" cx="(\d+)" cy="(\d+)"/g)];
  assert.equal(new Set(seats.map(seat=>seat[1])).size,221,folder);
  assert.equal(new Set(seats.map(seat=>seat[2]+','+seat[3])).size,221,folder);
  for(const [,code] of seats) assert.match(chamber,new RegExp(`<option value="${code}">(?!${code}<)[^<]+</option>`),folder+code);
  for(const page of ['','how/','mine/','term/']){
   const html=read('gps5/assembly/'+page);
   assert.equal(html.includes('<meta name="robots" content="noindex,follow">'),page==='mine/'||page==='term/',folder+page);
   assert.match(html,/<script src="\/assembly\.test\.js" defer>/,folder+page);
  }
  assert.ok(read('gps5/').includes(`href="/${folder}gps5/assembly/"`)&&!read('gps5/').includes('src="/assembly.'),folder);
  assert.ok(read('privacy/assembly/'),folder);
 }
});
test('without the Assembly nothing on the site mentions it',{skip:site.assembly},async()=>{
 for(const file of ['sitemap.xml','asset-manifest.json',...pages]) assert.doesNotMatch(await readFile(new URL('../dist/'+file,import.meta.url),'utf8'),/(?:gps5|privacy)\/assembly|assembly\.(?:css|js|[a-f0-9]{16})|the Assembly/,file);
 await assert.rejects(readFile(new URL('../dist/gps5/assembly/index.html',import.meta.url)),{code:'ENOENT'});
});
test('the world map has every country of the mod in its list and its table, and gets its data from this site',async()=>{
 const {countries}=JSON.parse(await readFile(new URL('../src/assets/world/gps5.json',import.meta.url),'utf8'));
 const sitemap=await readFile(new URL('../dist/sitemap.xml',import.meta.url),'utf8');
 for(const [folder] of languages){
  assert.ok(sitemap.includes(`<loc>https://modstoke.com/${folder}gps5/world/</loc>`),folder);
  const html=await readFile(new URL('../dist/'+folder+'gps5/world/index.html',import.meta.url),'utf8');
  for(const code of Object.keys(countries)) assert.match(html,new RegExp(`<option value="${code}">(?!${code}<)[^<]+</option>`),folder+code);
  assert.equal((html.match(/<th scope="row">/g)||[]).length,Object.keys(countries).length,folder);
  assert.match(html,/<script src="\/world\.[a-f0-9]{16}\.js" defer>/,folder);
  assert.match(html,/data-places="\/assets\/world\/gps5\.json"/,folder);
 }
});
test('a seal is a circle for a country left as it was found, and takes nothing but numbers',()=>{
 const rim=shapes=>[...shapes.match(/class="seal-rim" d="([^"]+)"/)[1].matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map(([,x,y])=>Math.hypot(x,y));
 assert.ok(rim(sealShapes(Array(8).fill(50))).every(radius=>Math.abs(radius-56)<.1));
 assert.ok(Math.max(...rim(sealShapes([100,50,50,50,50,50,50,50])))>90);
 const odd=sealShapes(['"><script>',null,undefined,NaN,1e9,-5,{},50],{years:'"><b>',fine:true});
 assert.doesNotMatch(odd,/script|<b>|NaN|undefined|Infinity/);
});
test('new terms say when they start, and the ones they replace stay up until then',async()=>{
 for(const [folder,code] of languages){
  const [now,before]=await Promise.all(['terms/','terms/2026-11-12/'].map(page=>readFile(new URL('../dist/'+folder+page+'index.html',import.meta.url),'utf8')));
  assert.deepEqual([...now.matchAll(/<time datetime="([^"]+)"/g)].map(m=>m[1]),['2027-01-10','2027-01-10','2026-11-12'],code);
  assert.deepEqual([...before.matchAll(/<time datetime="([^"]+)"/g)].map(m=>m[1]),['2026-11-12','2027-01-10'],code);
  assert.ok(now.includes(`href="/${folder}terms/2026-11-12/"`)&&before.includes(`href="/${folder}terms/"`),code);
  const text=html=>html.slice(html.indexOf('<article'),html.indexOf('</article>'));
  for(const maker of ['Landfall','Eversim']) assert.ok(text(now).includes(maker)&&!text(before).includes(maker),code);
 }
});
test('no fake downloads, external scripts, or trackers',async()=>{
 const index=JSON.parse(await readFile(new URL('../data/releases.json',import.meta.url),'utf8'));
 for(const page of pages){
  const html=await readFile(new URL('../dist/'+page,import.meta.url),'utf8');
  assert.doesNotMatch(html,/<script[^>]+https?:|https?:\/\/[^"\s]*\.(exe|zip|msi)|download count|testimonials/i);
  if(!index.latest.manager && !index.latest.loader) assert.doesNotMatch(html,/href="\/downloads\//);
 }
});

test('fresh output excludes stale files and preserves their bytes outside publish root',async()=>{
 const { writeFile, readdir } = await import('node:fs/promises');
 const sentinel='user-added-stale-file.txt';
 await writeFile(new URL('../dist/'+sentinel,import.meta.url),'preserve these bytes');
 const result=spawnSync(process.execPath,['scripts/build.mjs'],{cwd:root,encoding:'utf8'});
 assert.equal(result.status,0,result.stderr);
 await assert.rejects(readFile(new URL('../dist/'+sentinel,import.meta.url)),{code:'ENOENT'});
 const backups=await readdir(new URL('../.build-backups/',import.meta.url));
 let preserved=false;
 for(const backup of backups){
  try { if(await readFile(new URL('../.build-backups/'+backup+'/'+sentinel,import.meta.url),'utf8')==='preserve these bytes')preserved=true; } catch(error){if(error.code!=='ENOENT')throw error;}
 }
 assert.equal(preserved,true);
});

test('the Manager screenshot is copied unchanged',async()=>{
 for(const name of ['manager-overview.webp']){
  let source;
  try { source=await readFile(new URL('../src/assets/'+name,import.meta.url)); }
  catch(error){if(error.code==='ENOENT')continue;throw error;}
  const output=await readFile(new URL('../dist/assets/'+name,import.meta.url));
  assert.deepEqual(output,source);
 }
});

test('all pages reference exact content-hashed assets and no unversioned files',async()=>{
 const { createHash }=await import('node:crypto');
 const manifest=JSON.parse(await readFile(new URL('../dist/asset-manifest.json',import.meta.url),'utf8'));
 for(const name of ['style.css','app.js']){
  const bytes=await readFile(new URL('../src/'+name,import.meta.url));
  const [stem,extension]=name.split('.');
  const expected=`${stem}.${createHash('sha256').update(bytes).digest('hex').slice(0,16)}.${extension}`;
  assert.equal(manifest[name],expected);
  assert.deepEqual(await readFile(new URL('../dist/'+expected,import.meta.url)),bytes);
  await assert.rejects(readFile(new URL('../dist/'+name,import.meta.url)),{code:'ENOENT'});
  for(const page of pages){
   const html=await readFile(new URL('../dist/'+page,import.meta.url),'utf8');
   assert.ok(html.includes(`"/${expected}"`),page);
   assert.ok(!html.includes(`"/${name}"`),page);
  }
 }
});
