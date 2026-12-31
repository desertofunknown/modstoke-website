import { escapeHtml as e } from '../scripts/model.mjs';
import { latestRelease } from '../scripts/store.mjs';
import { arrow, discordUrl, picture, shortDate } from './layout.mjs';
import { emblem, gamePath, scene } from './game-art.mjs';
import { translator } from './i18n.mjs';

const roleKeys = { client: 'client', host: 'host', 'all-players': 'allPlayers', solo: 'solo' };
const dedicatedKeys = { supported: 'supported', unsupported: 'unsupported' };
const settingsKeys = { 'host-synced': 'hostSynced', 'per-player': 'perPlayer', none: 'none' };
const word = (i, group, keys, value) => i.t(`mods.${group}.${keys[value] || 'notStated'}`);
const own = (i, mod, field) => i.own(`catalog.${mod.id}.${field}`);
// A picture's alt text or caption, escaped; translations name the picture by its file.
export const mediaText = (i, mod, item, field) => i.own(`catalog.${mod.id}.media.${item.path.split('/').pop().replace(/-1600\.webp$/, '')}.${field}`) || e(item[field]);

export const modPath = mod => `/mods/${mod.slug}/`;
export const shown = catalog => catalog.mods.filter(mod => mod.status !== 'yanked');
const nexusUrl = (mod, game) => mod.crossRefs?.nexusModId ? `https://www.nexusmods.com/${game.nexusGame}/mods/${mod.crossRefs.nexusModId}` : null;
const shortName = mod => mod.name.replace(/^Modstoke /, '');
// Escaped text, ready to put in a page.
const loaderNeed = (release, i) => {
  const modstoke = release.runsOn.find(entry => entry.loader === 'modstoke');
  const minimum = modstoke && /^>=([^ ]+)$/.exec(modstoke.range);
  return minimum ? i.t('mods.loaderOrNewer', { version: e(minimum[1].replace(/-.*$/, '')) }) : modstoke ? i.t('mods.loaderRange', { range: e(modstoke.range) }) : 'RedLoader';
};

// Plain-text description: blank lines split blocks, a block whose every line starts with "- " is a list.
// Text that is already escaped (a translation from i.own) is passed with escaped set.
export function renderDescription(text, escaped = false) {
  const esc = line => (escaped ? line : e(line)).replace(/https:\/\/[^\s<>()]*[^\s<>().,;:]/g, url => `<a href="${url}">${url.replace(/^https:\/\/|\/$/g, '')}</a>`);
  return text.split(/\n{2,}/).map(block => {
    const lines = block.split('\n');
    if (lines.every(line => line.startsWith('- '))) return `<ul>${lines.map(line => `<li>${esc(line.slice(2))}</li>`).join('')}</ul>`;
    return `<p>${lines.map(esc).join('<br>')}</p>`;
  }).join('\n');
}

// A mod without pictures gets its strongest fact on its game's colours.
function cover(mod, present, i, sizes, eager = false) {
  const item = mod.media[0];
  if (item && present.has(item.path)) return picture(item.path, mediaText(i, mod, item, 'alt'), { sizes, eager, width: item.width, height: item.height });
  if (mod.fact) return `<span class="fact-cover">${emblem(mod.game)}<strong>${own(i, mod, 'fact.value') || e(mod.fact.value)}</strong><span>${own(i, mod, 'fact.label') || e(mod.fact.label)}</span></span>`;
  return '';
}

const roleOf = mod => mod.status === 'listed' ? latestRelease(mod).multiplayer.role || 'unknown' : '';

export function modCard(mod, game, present, i, { showGame = true, heading = 'h3' } = {}) {
  const release = mod.status === 'listed' ? latestRelease(mod) : null;
  const summary = own(i, mod, 'summary');
  return `<article class="mod-card game-${e(game.id)}" data-game="${e(game.id)}" data-state="${mod.status === 'listed' ? 'ready' : 'upcoming'}" data-role="${e(roleOf(mod))}" data-date="${e(release?.publishedUtc || '')}" data-mod-name="${e(`${mod.name} ${game.name} ${mod.summary} ${mod.tags.join(' ')}`)}${summary ? ` ${summary}` : ''}">
  <div class="mod-card-cover" aria-hidden="true">${cover(mod, present, i, '(max-width: 760px) 100vw, (max-width: 1100px) 50vw, 400px')}</div>
  <div class="mod-card-body">
    ${showGame ? `<p class="mod-card-game">${emblem(game.id)}${e(game.name)}</p>` : ''}
    <${heading}><a href="${i.href(modPath(mod))}">${e(shortName(mod))}</a></${heading}>
    <p>${summary || e(mod.summary)}</p>
    <p class="mod-card-foot">${release ? `<span class="mono">${e(release.version)}</span>${release.multiplayer.role ? `<span>${word(i, 'role', roleKeys, release.multiplayer.role)}</span>` : ''}` : `<span class="soon">${i.t('store.inDevelopment')}</span>`}</p>
  </div>
</article>`;
}

export function renderModList({ catalog, games }, present, i = translator('en')) {
  const mods = shown(catalog);
  const roles = [...new Set(mods.map(roleOf).filter(Boolean))];
  const game = id => games.find(entry => entry.id === id);
  // Without scripts the tabs lead to each game's own page.
  const tab = (href, id, label, count) => `<a href="${href}" data-game="${id}"${id === 'all' ? ' aria-current="true"' : ` class="game-${e(id)}"`}>${id === 'all' ? '' : emblem(id)}<span>${label}</span><span class="mono">${count}</span></a>`;
  return `<section class="page-head wrap store-head">
  <h1>${i.t('mods.list.title')}</h1>
  <p class="lede">${i.t('store.lede')}</p>
</section>
<section class="wrap mods-list">
  <nav class="game-tabs" aria-label="${i.t('store.byGame')}">${tab(i.href('/mods/'), 'all', i.t('store.allGames'), mods.length)}${games.map(entry => tab(`${i.href(gamePath(entry))}#mods`, entry.id, e(entry.name), mods.filter(mod => mod.game === entry.id).length)).join('')}</nav>
  <form class="list-tools" role="search">
    <label class="search"><span class="sr-only">${i.t('mods.list.search')}</span><input id="mod-search" type="search" placeholder="${i.t('mods.list.search')}" autocomplete="off"></label>
    <label><span class="sr-only">${i.t('mods.label.status')}</span><select id="state-filter"><option value="all">${i.t('store.state.any')}</option><option value="ready">${i.t('store.state.ready')}</option><option value="upcoming">${i.t('store.inDevelopment')}</option></select></label>
    <label><span class="sr-only">${i.t('mods.label.multiplayer')}</span><select id="role-filter"><option value="all">${i.t('mods.list.anyMultiplayer')}</option>${roles.map(role => `<option value="${e(role)}">${word(i, 'role', roleKeys, role)}</option>`).join('')}</select></label>
    <p id="search-status" role="status">${i.count('mods.list.count', mods.length)}</p>
  </form>
  <div class="mod-grid">
${mods.map(mod => modCard(mod, game(mod.game), present, i, { heading: 'h2' })).join('\n')}
  </div>
  <div class="no-match" hidden><p>${i.t('store.noMatch')}</p><button class="button button-quiet" type="button" id="clear-filters">${i.t('store.clear')}</button></div>
</section>`;
}

function gallery(mod, present, i) {
  const items = mod.media.slice(1).filter(item => present.has(item.path));
  if (!items.length) return '';
  return `<section class="gallery" aria-label="${i.t('mods.page.gallery')}">
${items.map(item => {
  const alt = mediaText(i, mod, item, 'alt');
  const img = picture(item.path, alt, { sizes: '(max-width: 700px) 50vw, 260px', width: item.width, height: item.height });
  const href = item.kind === 'video' ? `https://www.youtube.com/watch?v=${item.youtubeId}` : item.path.replace(/-1600\.webp$/, '-1600.jpg');
  const label = item.kind === 'video' ? i.t('mods.page.watchTrailer') : i.t('mods.page.openFullSize');
  return `<figure class="${item.kind === 'video' ? 'shot video' : 'shot'}"><a href="${e(href)}" aria-label="${label}: ${alt}">${img}${item.kind === 'video' ? '<span class="play" aria-hidden="true"></span>' : ''}</a>${item.caption ? `<figcaption>${mediaText(i, mod, item, 'caption')}</figcaption>` : item.kind === 'video' ? `<figcaption>${i.t('mods.page.trailerCaption')}</figcaption>` : ''}</figure>`;
}).join('\n')}
</section>${mod.picturesFrom ? `
    <p class="gallery-note">${i.t('mods.page.picturesFrom', { version: e(mod.picturesFrom) })}</p>` : ''}`;
}

const aside = (rows, foot, i) => `<aside class="mod-details" aria-label="${i.t('mods.page.details')}">
  <h2>${i.t('mods.page.details')}</h2>
  <dl>${rows.map(([key, value]) => `<div><dt>${key}</dt><dd>${value}</dd></div>`).join('')}</dl>
  ${foot}
</aside>`;

const gameLink = (game, i) => `<a href="${i.href(gamePath(game))}">${e(game.name)}</a>`;

function details(mod, game, release, i) {
  const nexus = nexusUrl(mod, game);
  const mp = release.multiplayer;
  return aside([
    [i.t('store.game'), gameLink(game, i)],
    [i.t('mods.label.version'), `<span class="mono">${e(release.version)}</span>`],
    [i.t('mods.label.status'), i.t(release.channel === 'preview' ? 'mods.status.preview' : release.version.startsWith('0.') ? 'mods.status.experimental' : 'mods.status.stable')],
    [i.t('mods.label.updated'), e(shortDate(release.publishedUtc, i))],
    [i.t('mods.label.needs'), `<a href="${i.href('/tools/#loader')}">${i.t('mods.needsModstoke', { need: loaderNeed(release, i) })}</a>`],
    [i.t('mods.label.multiplayer'), word(i, 'role', roleKeys, mp.role)],
    [i.t('mods.label.dedicatedServer'), word(i, 'dedicated', dedicatedKeys, mp.dedicatedServer)],
    [i.t('mods.label.settings'), word(i, 'settings', settingsKeys, mp.settings)],
    [i.t('mods.label.madeBy'), 'OpenACAI'],
    [i.t('mods.label.licence'), mod.license ? e(mod.license.replace(/-only$/, '')) : i.t('mods.notStated')],
    [i.t('mods.label.source'), mod.sourceUrl ? `<a href="${e(mod.sourceUrl)}">${e(mod.sourceUrl.replace(/^https:\/\//, ''))}</a>` : i.t('mods.page.sourceNotPublic')],
    [i.t('mods.label.aiAssistance'), i.t(mod.aiAssisted ? 'mods.page.aiYes' : 'mods.page.aiNo')],
  ], `${nexus ? `<a class="button button-block" href="${nexus}">${i.t('mods.page.downloadOnNexus')} ${arrow}</a>` : ''}
  <p class="aside-note">${i.t('mods.page.storeNote')}</p>`, i);
}

const bundleLink = (game, i, cls = 'button') => `<a class="${cls}" href="${i.href(gamePath(game))}#download">${i.t('games.bundle.download')}</a>`;

const bundleDetails = (mod, game, release, i) => aside([
  [i.t('store.game'), gameLink(game, i)],
  [i.t('mods.label.version'), `<span class="mono">${e(release.version)}</span>`],
  [i.t('mods.label.status'), i.t('mods.status.preview')],
  [i.t('mods.label.updated'), e(shortDate(release.publishedUtc, i))],
  [i.t('mods.label.needs'), `${e(game.name)} ${e(mod.bundle.gameVersion)}`],
  [i.t('mods.label.madeBy'), 'OpenACAI'],
  [i.t('mods.label.source'), i.t('mods.page.sourceNotPublic')],
  [i.t('mods.label.aiAssistance'), i.t('games.bundle.ai')],
], bundleLink(game, i, 'button button-block'), i);

const upcomingDetails = (mod, game, i) => aside([
  [i.t('store.game'), gameLink(game, i)],
  [i.t('mods.label.status'), i.t('store.inDevelopment')],
  [i.t('mods.label.needs'), e(game.loader)],
  [i.t('mods.label.madeBy'), 'OpenACAI'],
], `<a class="button button-block" href="${discordUrl}">${i.t('store.follow')} ${arrow}</a>
  <p class="aside-note">${i.t('store.notOut')}</p>`, i);

// One text of a mod's measured figures, such as `note` or the label of row 2.
export const figure = (i, mod, field, text) => own(i, mod, `measured.${field}`) || e(text);

// A measured value with the language's own decimal mark: 2.6 s, 2,6 s.
export const amount = (i, value) => e(value.replace(/(\d)\.(\d)/g, `$1${(0.1).toLocaleString(i.code)[1]}$2`));

function measured(mod, i) {
  if (!mod.measured) return '';
  const { rows, note, without } = mod.measured;
  return `<section class="prose measured">
      <h2>${i.t('store.measured')}</h2>
      <table><thead><tr><td></td><th scope="col">${figure(i, mod, 'without', without)}</th><th scope="col">${figure(i, mod, 'with', mod.measured.with)}</th></tr></thead><tbody>${rows.map((row, n) => `<tr><th scope="row">${figure(i, mod, `rows.${n}`, row.label)}</th><td>${amount(i, row.without)}</td><td>${amount(i, row.with)}</td></tr>`).join('')}</tbody></table>
      <p>${figure(i, mod, 'note', note)}</p>
    </section>`;
}

function changes(mod, release, i) {
  const changelog = own(i, mod, `changelog.${release.version}`);
  return `<section class="prose" id="v${e(release.version)}">
      <h2>${i.t('mods.page.whatsNew', { version: `<span class="mono">${e(release.version)}</span>` })}</h2>
      <ul>${(changelog ? changelog.split('\n') : release.changelog.split('\n').map(e)).map(line => `<li>${line}</li>`).join('')}</ul>
    </section>`;
}

function install(mod, i) {
  return `<section class="prose">
      <h2>${i.t('mods.page.install')}</h2>
      <ol>
        <li>${i.t('mods.page.installStep1', { loader: `<a href="${i.href('/tools/#loader')}">${i.t('mods.loaderLink')}</a>`, manager: `<a href="${i.href('/tools/#manager')}">${i.t('mods.page.managerLink')}</a>` })}</li>
        <li>${i.t('mods.page.installStep2', { name: e(shortName(mod)), exe: '<code>SonsOfTheForest.exe</code>' })}</li>
        <li>${i.t('mods.page.installStep3')}</li>
      </ol>
      <p>${i.t('mods.page.installNote', { guide: `<a href="${i.href('/guides/sons-of-the-forest-mod-troubleshooting/')}">${i.t('mods.page.troubleshootingGuide')}</a>`, discord: `<a href="${discordUrl}">Discord</a>` })}</p>
    </section>`;
}

const bundleInstall = (game, i) => `<section class="prose">
      <h2>${i.t('mods.page.install')}</h2>
      <p>${i.t('games.bundle.install', { page: `<a href="${i.href(gamePath(game))}#download">${e(game.name)}</a>` })}</p>
    </section>`;

export function renderModPage(mod, game, present, files, i = translator('en')) {
  const release = mod.status === 'listed' ? latestRelease(mod) : null;
  const nexus = nexusUrl(mod, game);
  const description = own(i, mod, 'description');
  const meta = release
    ? i.t('mods.page.meta', { version: `<span class="mono">${e(release.version)}</span>`, date: e(shortDate(release.publishedUtc, i)) })
    : i.t('store.upcomingMeta');
  return `<section class="mod-hero">
  ${scene(game.id, files, { eager: true })}
  <div class="wrap">
    <nav class="crumbs" aria-label="${i.t('mods.page.breadcrumb')}"><a href="${i.href('/mods/')}">${i.t('mods.list.title')}</a><span aria-hidden="true">/</span><a href="${i.href(gamePath(game))}">${e(game.name)}</a><span aria-hidden="true">/</span><span>${e(shortName(mod))}</span></nav>
    <h1>${e(mod.name)}</h1>
    <p class="lede">${own(i, mod, 'summary') || e(mod.summary)}</p>
    <p class="mod-head-meta">${meta}</p>
    <div class="actions">
      ${nexus ? `<a class="button" href="${nexus}">${i.t('mods.page.downloadOnNexus')} ${arrow}</a>` : mod.bundle ? bundleLink(game, i) : ''}
      ${release ? `<a class="text-link" href="#v${e(release.version)}">${i.t('mods.page.whatsNew', { version: e(release.version) })}</a>` : `<a class="button" href="${discordUrl}">${i.t('store.follow')} ${arrow}</a>`}
    </div>
  </div>
</section>
<div class="wrap mod-layout">
  <div class="mod-main">
    <figure class="mod-cover">${cover(mod, present, i, '(max-width: 1000px) 100vw, 860px', true)}</figure>
    ${gallery(mod, present, i)}
    ${measured(mod, i)}
    <section class="prose">
      <h2>${i.t('mods.page.about')}</h2>
      ${description ? renderDescription(description, true) : renderDescription(mod.description)}
    </section>
    ${mod.inTesting ? `<section class="testing"><h2>${i.t('mods.page.inTesting')}</h2><p>${own(i, mod, 'inTesting') || e(mod.inTesting)}</p></section>` : ''}
    ${release ? changes(mod, release, i) + '\n    ' + (mod.bundle ? bundleInstall(game, i) : install(mod, i)) : ''}
  </div>
  ${!release ? upcomingDetails(mod, game, i) : mod.bundle ? bundleDetails(mod, game, release, i) : details(mod, game, release, i)}
</div>
<p class="wrap legal-line">${i.t('games.notAffiliated', { game: e(game.name), maker: e(game.maker) })}</p>`;
}
