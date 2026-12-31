import { escapeHtml as e } from '../scripts/model.mjs';
import { bundleAnchor, bundlePath } from '../scripts/bundles.mjs';
import { managerForAllGames, offlineNotice, onlyFor, selectedRelease } from './release-view.mjs';
import { arrow, discordUrl, megabytes, picture, shortDate } from './layout.mjs';
import { emblem, scene } from './game-art.mjs';
import { amount, figure, modCard, modPath, shown } from './mods-view.mjs';
import { translator } from './i18n.mjs';
import { assemblyTeaser } from './assembly-view.mjs';
import { worldTeaser } from './world-view.mjs';

export function managerButton(releaseIndex, i) {
  const manager = releaseIndex && selectedRelease(releaseIndex, 'manager');
  return manager ? `<a class="button" href="${i.href('/releases/')}">${i.t('home.hero.download', { version: e(manager.version) })}</a>` : '';
}

export function managerFile(releaseIndex, i) {
  const artifact = releaseIndex && selectedRelease(releaseIndex, 'manager')?.artifacts[0];
  return artifact ? `<p class="hero-file mono">${i.t(artifact.signatureStatus === 'verified' ? 'home.hero.fileSigned' : 'home.hero.file', { size: e(megabytes(artifact.size)) })}</p>` : '';
}

// The steps for a game whose loader and mods are out.
function setup(files, releaseIndex, i) {
  const loader = releaseIndex && selectedRelease(releaseIndex, 'loader');
  return `<section class="wrap block setup">
  <div>
    <h2>${i.t('home.setup.title')}</h2>
    <ol class="steps">
      <li><strong>${i.t('home.setup.manager.title')}</strong> ${i.t('home.setup.manager.body')}</li>
      <li><strong>${i.t('home.setup.loader.title')}</strong> ${i.t('home.setup.loader.body')}</li>
      <li><strong>${i.t('home.setup.mods.title')}</strong> ${i.t('home.setup.mods.body')}</li>
    </ol>
    ${loader?.offline ? `<p class="release-warning">${offlineNotice(loader, i)}</p>` : ''}
    <p>${i.t('home.setup.backup', { guide: `<a href="${i.href('/guides/install-modstoke-manager/')}">${i.t('home.setup.guideLink')}</a>` })}</p>
  </div>
  ${managerShot(files, i)}
</section>`;
}

export function managerShot(files, i) {
  if (!files.includes('manager-overview.webp')) return '';
  return `<figure class="setup-shot"><img src="/assets/manager-overview.webp" srcset="/assets/manager-overview-800.webp 800w, /assets/manager-overview.webp 1400w" sizes="(max-width: 900px) 100vw, 660px" width="1400" height="869" alt="${i.t('front.manager.shotAlt')}" loading="lazy" decoding="async"></figure>`;
}

const editionsOf = { gps5: ['Geo-Political Simulator 2026 Edition', 'Geo-Political Simulator 2027 Edition'] };
const bundleFile = (bundle, i) => `<p class="hero-file mono">${i.t(bundle.signed ? 'games.bundle.fileSigned' : 'games.bundle.file', { size: e(megabytes(bundle.size)), version: e(bundle.gameVersion) })}</p>`;

function bundleButton(bundle, name, i, more = '') {
  return `${onlyFor(bundle, name, i, more)}
    <div class="actions"><a class="button" href="${bundlePath(bundle)}">${i.t('games.bundle.downloadFor', { game: e(name) })}</a></div>`;
}

function bundleContents(bundle, mods, i) {
  const rows = [[i.t('games.bundle.loader'), bundle.version], ...bundle.mods.map(own => {
    const mod = mods.find(entry => entry.package === own.package);
    return [`<a href="${i.href(modPath(mod))}">${e(mod.name)}</a>`, own.version, own.parts];
  })];
  return `<div class="prose measured">
    <h2>${i.t('games.bundle.contents')}</h2>
    <table><tbody>${rows.map(([name, version, parts]) => `<tr><th scope="row">${name}${parts ? ` <small>${i.t('games.bundle.parts', { count: parts[0], total: parts[1] })}</small>` : ''}</th><td class="mono">${e(version)}</td></tr>`).join('')}</tbody></table>
    <p class="bundle-hash mono">SHA-256 ${e(bundle.sha256)}</p>
  </div>`;
}

// An edition's own ZIP, and which of the first game's mods it doesn't have.
function editionSetup(edition, first, mods, i) {
  const missing = first.mods.filter(own => !edition.mods.some(entry => entry.package === own.package)).map(own => mods.find(mod => mod.package === own.package).name);
  const list = new Intl.ListFormat(i.code, { type: 'conjunction' }).format(missing);
  return `<section class="wrap block setup bundle" id="${bundleAnchor(edition)}">
  <div>
    <h2>${e(edition.edition)}</h2>
    ${bundleFile(edition, i)}
    ${missing.length ? `<p>${i.t('games.bundle.smaller', { mods: e(list) })}</p>` : ''}
    ${bundleButton(edition, edition.edition, i)}
  </div>
  ${bundleContents(edition, mods, i)}
</section>`;
}

// The download, steps and known problems of a game whose loader and mods come in one ZIP.
function bundleSetup(game, bundle, editions, mods, releaseIndex, i) {
  const key = `games.${game.id}`;
  const code = text => `<code>${text}</code>`;
  const names = { version: e(bundle.gameVersion), exe: code('_start.exe'), dll: code('avicap32.dll'), folder: code('gps5_mods'), setting: code('renderer = opengl'), file: code('gps5_mods/_config/vulkan.cfg'), on: code('new_interface = true'), off: code('new_interface = false'), cfg: code('gps5_mods/_config/interface.cfg'), record: code('.country_ai'), config: code('_config'), loader: code('_loader') };
  const has = id => bundle.mods.some(own => own.package === id);
  const missing = editionsOf[game.id]?.filter(name => !editions.some(entry => entry.edition === name)) || [];
  // The second note is about the editions that aren't out yet.
  const about = { 2: missing.length, 10: has('interface'), 11: has('country_ai'), 12: bundle.mods.some(own => own.earlier), 14: has('real_places') };
  const note = n => n === 2 && editions.length ? i.t('games.bundle.notYet', { edition: e(missing[0]) }) : i.t(`${key}.known.${n}`, names);
  const notes = Object.entries({ start: [1, 2, 13, 6], saves: [3, 8, 4, 11, 14], settings: [12, 10, 5, 9] })
    .map(([group, list]) => [group, list.filter(n => i.has(`${key}.known.${n}`) && (about[n] ?? true))]);
  return `<section class="wrap block setup bundle" id="download">
  <div>
    <h2>${i.t('home.setup.title')}</h2>
    <ol class="steps">${[1, 2, 3].map(n => `<li><strong>${i.t(`${key}.install.${n}.title`)}</strong> <span>${i.t(`${key}.install.${n}.body`, names)}</span></li>`).join('')}</ol>
    ${bundleButton(bundle, game.name, i, i.t(`${key}.wrong`, names))}
    ${managerForAllGames(releaseIndex) ? `<p class="bundle-manager">${i.t('games.bundle.manager', { manager: `<a href="${i.href('/tools/#manager')}">Manager</a>` })}</p>` : ''}
  </div>
  ${bundleContents(bundle, mods, i)}
</section>
<section class="wrap block bundle-known">
  <div class="block-head"><h2>${i.t('games.bundle.known')}</h2><p>${i.t('games.bundle.help', { discord: `<a href="${discordUrl}">Discord</a>` })}</p></div>
  <div class="notes">${notes.map(([group, list]) => `<div><h3>${i.t(`games.bundle.notes.${group}`)}</h3><ul>${list.map(n => `<li>${note(n)}</li>`).join('')}</ul></div>`).join('')}</div>
</section>
${editions.map(entry => editionSetup(entry, bundle, mods, i)).join('\n')}`;
}

const trailers = { gps5: { id: 'T4WUdw98uA8', parts: [['0:10', 'manager'], ['0:25', 'start'], ['0:48', 'Interface'], ['1:10', 'Performance'], ['1:21', 'Vulkan']] } };

function trailer(game, files, i) {
  const film = trailers[game.id], key = `games.${game.id}.trailer`;
  if (!film || !files.includes(`games/${game.id}-trailer-1600.webp`)) return '';
  const url = `https://www.youtube.com/watch?v=${film.id}`;
  const seconds = time => time.split(':').reduce((sum, part) => sum * 60 + Number(part), 0);
  const watch = i.t('tools.trailer.watch', { name: e(game.name) });
  return `<section class="wrap block film">
  <figure class="shot video"><a href="${url}" aria-label="${watch}">${picture(`/assets/games/${game.id}-trailer-1600.webp`, i.t('tools.trailer.alt', { name: e(game.name) }), { sizes: '(max-width: 900px) 100vw, 760px' })}<span class="play" aria-hidden="true"></span></a></figure>
  <div><h2>${i.t(`${key}.title`)}</h2><p>${i.t(`${key}.body`)}</p>
    <ol class="film-parts">${film.parts.map(([time, part]) => `<li><a href="${url}&amp;t=${seconds(time)}s"><span class="mono">${time}</span> ${i.has(`${key}.${part}`) ? i.t(`${key}.${part}`) : part}</a></li>`).join('')}</ol>
    <p class="film-note">${i.t('tools.trailer.caption', { name: e(game.name) })}</p></div>
</section>`;
}

// What changed in each ZIP, from the mods' own changelogs.
function news(mods, i) {
  const days = new Map();
  for (const mod of mods) for (const release of mod.releases) {
    const day = release.publishedUtc.slice(0, 10);
    days.set(day, [...(days.get(day) || []), { mod, release }]);
  }
  const dates = [...days.keys()].sort().reverse();
  if (dates.length < 2) return '';
  const first = dates[dates.length - 1];
  const change = ({ mod, release }) => {
    const lines = (i.own(`catalog.${mod.id}.changelog.${release.version}`) || e(release.changelog)).split('\n');
    const head = `<strong>${e(mod.name)}</strong> <span class="mono">${e(release.version)}</span><span class="news-line">${lines[0]}</span>`;
    return lines.length === 1 ? `<div class="news-mod"><p>${head}</p></div>`
      : `<details class="news-mod"><summary>${head}<span class="news-more">${i.count('games.news.more', lines.length - 1)}</span></summary><ul>${lines.slice(1).map(line => `<li>${line}</li>`).join('')}</ul></details>`;
  };
  const names = list => new Intl.ListFormat(i.code, { type: 'conjunction' }).format(list.map(({ mod }) => `<a href="${i.href(modPath(mod))}">${e(mod.name)}</a>`));
  return `<section class="wrap block news" id="news">
  <h2>${i.t('games.news.title')}</h2>
${dates.map((day, n) => `  <div class="news-day"><h3><time datetime="${day}">${e(shortDate(day, i))}</time>${n ? '' : ` <span>${i.t('games.news.latest')}</span>`}</h3>
    ${day === first ? `<p>${i.t('games.news.first', { mods: names(days.get(day)) })}</p>` : `<div class="news-mods">${days.get(day).sort((a, b) => b.release.changelog.length - a.release.changelog.length).map(change).join('')}</div>`}</div>`).join('\n')}
</section>`;
}

function points(game, releaseIndex, i) {
  const key = `games.${game.id}`;
  const list = [1, 2, 3, 4].filter(n => i.has(`${key}.points.${n}.title`));
  if (!list.length) return '';
  return `<section class="wrap block">
  <h2 class="points-title">${i.t(`${key}.points.title`)}</h2>
  <div class="points">${list.map(n => `<div><h3>${i.t(`${key}.points.${n}.title`)}</h3><p>${i.t(managerForAllGames(releaseIndex) && i.has(`${key}.points.${n}.bodyNow`) ? `${key}.points.${n}.bodyNow` : `${key}.points.${n}.body`)}</p></div>`).join('')}</div>
</section>`;
}

function world(i) {
  const link = (path, key) => `<a class="tile" href="${i.href(path)}"><h3>${i.t(`games.world.${key}.title`)}</h3><p>${i.t(`games.world.${key}.body`)}</p></a>`;
  return `<section class="wrap block">
  <h2 class="points-title">${i.t('games.world.title')}</h2>
  <div class="tiles">${link('/servers/', 'find')}${link('/hosting/', 'rent')}${link('/guides/', 'guides')}</div>
</section>`;
}

export function renderGame(game, { catalog, bundles, present, releaseIndex, files, assembly }, i = translator('en')) {
  const mods = shown(catalog).filter(mod => mod.game === game.id);
  const released = game.status === 'released';
  const bundle = bundles.find(entry => entry.game === game.id && !entry.edition);
  const editions = bundles.filter(entry => entry.game === game.id && entry.edition);
  const measured = mods.find(mod => mod.measured);
  return `<section class="game-hero">
  ${scene(game.id, files, { eager: true, alt: i.t(`games.${game.id}.alt`) })}
  <div class="wrap game-hero-text">
    <p class="eyebrow">${bundle ? `${e(game.loader)} ${e(bundle.version)}` : released ? e(game.loader) : i.t('store.inDevelopment')}</p>
    <h1>${emblem(game.id)}<span>${e(game.name)}</span></h1>
    <p class="lede">${i.t(`games.${game.id}.lede`)}</p>
    <div class="actions">
      ${released ? managerButton(releaseIndex, i) : bundle ? `<a class="button" href="#download">${i.t('games.bundle.download')}</a>` : `<a class="button" href="${discordUrl}">${i.t('store.follow')} ${arrow}</a>`}
      <a class="button button-quiet" href="#mods">${i.count('games.seeMods', mods.length)}</a>${editions.map(entry => `
      <a class="button button-quiet" href="#${bundleAnchor(entry)}">${e(entry.edition)}</a>`).join('')}
    </div>
    ${released ? managerFile(releaseIndex, i) : bundle ? bundleFile(bundle, i) : ''}
  </div>
</section>
${measured ? `<section class="wrap figures" aria-label="${i.t('store.measured')}">
  <dl>${measured.measured.rows.slice(1, 5).map((row, n) => `<div><dt>${figure(i, measured, `rows.${n + 1}`, row.label)}</dt><dd><strong>${amount(i, row.with)}</strong> <span>${i.t('store.was', { value: amount(i, row.without) })}</span></dd></div>`).join('')}</dl>
  <p>${figure(i, measured, 'note', measured.measured.note)} <a href="${i.href(`/mods/${measured.slug}/`)}">${i.t('store.allFigures')}</a></p>
</section>` : ''}
${bundle ? trailer(game, files, i) : ''}
<section class="wrap block" id="mods">
  <div class="block-head"><h2>${i.t('mods.list.title')}</h2>${released ? `<a class="text-link" href="${i.href('/mods/')}">${i.t('store.allGames')}</a>` : ''}</div>
  ${released || bundle ? '' : `<p class="block-note">${i.t('store.notOut')}</p>`}
  <div class="mod-grid">
${mods.map(mod => modCard(mod, game, present, i, { showGame: false })).join('\n')}
  </div>
</section>
${released ? setup(files, releaseIndex, i) + '\n' + world(i) : (game.id === 'gps5' ? worldTeaser(files, i) + '\n' : '') + (bundle ? `${news(mods.filter(mod => mod.bundle), i)}\n${bundleSetup(game, bundle, editions, mods, releaseIndex, i)}\n` : '') + (assembly && game.id === 'gps5' ? assemblyTeaser(i) + '\n' : '') + points(game, releaseIndex, i)}
<p class="wrap legal-line">${i.t('games.notAffiliated', { game: e(game.name), maker: e(game.maker) })}</p>`;
}
