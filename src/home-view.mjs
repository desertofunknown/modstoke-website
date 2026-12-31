import { escapeHtml as e } from '../scripts/model.mjs';
import { latestRelease } from '../scripts/store.mjs';
import { managerForAllGames, selectedRelease } from './release-view.mjs';
import { arrow, discordUrl, shortDate } from './layout.mjs';
import { emblem, gamePath, scene } from './game-art.mjs';
import { bundleAnchor } from '../scripts/bundles.mjs';
import { managerButton, managerFile, managerShot } from './games-view.mjs';
import { modCard, modPath, shown } from './mods-view.mjs';
import { translator } from './i18n.mjs';

function ledger({ games, catalog, bundles, releaseIndex }, i) {
  const rows = [];
  for (const product of ['manager', 'loader']) {
    const record = selectedRelease(releaseIndex, product);
    if (record) rows.push({ date: record.publishedUtc, name: product === 'manager' ? 'Manager' : 'Loader', version: record.version, href: i.href(`/releases/#${record.releaseId}`), note: i.t(product === 'manager' ? 'home.ledger.manager' : 'home.ledger.loader') });
  }
  for (const bundle of bundles) {
    const game = games.find(entry => entry.id === bundle.game);
    rows.push({ date: bundle.publishedUtc, name: bundle.edition || game.name, version: bundle.version, href: i.href(`${gamePath(game)}#${bundleAnchor(bundle)}`), note: i.t(bundle.mods.some(own => own.earlier) ? 'games.bundle.ledgerUpdate' : 'games.bundle.ledger') });
  }
  for (const mod of catalog.mods.filter(mod => mod.status === 'listed' && !mod.bundle)) {
    const release = latestRelease(mod);
    rows.push({ date: release.publishedUtc, name: mod.name.replace(/^Modstoke /, ''), version: release.version, href: i.href(`${modPath(mod)}#v${release.version}`), note: (i.own(`catalog.${mod.id}.changelog.${release.version}`) || e(release.changelog)).split('\n')[0] });
  }
  rows.sort((a, b) => b.date.localeCompare(a.date));
  return rows.map(row => `<li><time class="mono" datetime="${e(row.date)}">${e(shortDate(row.date, i))}</time><a href="${e(row.href)}">${e(row.name)} <span class="mono">${e(row.version)}</span></a><span>${row.note}</span></li>`).join('\n');
}

function panel(game, mods, files, i) {
  const ready = mods.filter(mod => mod.status === 'listed').length;
  const state = ready ? i.count('store.ready', ready) : i.t('store.inDevelopment');
  return `<a class="game-panel game-${e(game.id)}" href="${i.href(gamePath(game))}">
    ${scene(game.id, files, { eager: true, sizes: '(max-width: 760px) 100vw, 50vw' })}
    <span class="game-panel-text">${emblem(game.id)}<strong>${e(game.name)}</strong><span>${state}</span></span>
  </a>`;
}

export function renderHome({ games, catalog, bundles, present, releaseIndex, files }, i = translator('en')) {
  const mods = shown(catalog);
  const game = id => games.find(entry => entry.id === id);
  // Four mods, taking turns between the games so one with many doesn't fill the row.
  const cards = status => {
    const listed = mods.filter(mod => mod.status === status);
    const turn = mod => listed.filter(other => other.game === mod.game).indexOf(mod);
    return listed.sort((a, b) => turn(a) - turn(b)).slice(0, 4).map(mod => modCard(mod, game(mod.game), present, i)).join('\n');
  };
  const upcoming = cards('upcoming');

  return `<section class="wrap front">
  <h1>${i.t('home.hero.title')}</h1>
  <div>
    <p class="lede">${i.t('front.lede')}</p>
    <div class="actions">${managerButton(releaseIndex, i)}<a class="button button-quiet" href="${i.href('/mods/')}">${i.t('front.store')}</a></div>
    ${managerFile(releaseIndex, i)}
  </div>
</section>
<nav class="game-panels" aria-label="${i.t('front.pick')}">
  ${games.map(entry => panel(entry, mods.filter(mod => mod.game === entry.id), files, i)).join('\n  ')}
</nav>

<section class="wrap block">
  <div class="block-head"><h2>${i.t('front.ready')}</h2><a class="text-link" href="${i.href('/mods/')}">${i.t('home.mods.all')}</a></div>
  <div class="mod-grid four">
${cards('listed')}
  </div>
</section>
${upcoming ? `
<section class="wrap block">
  <div class="block-head"><h2>${i.t('front.works')}</h2></div>
  <p class="block-note">${i.t('front.worksNote', { discord: `<a href="${discordUrl}">Discord</a>` })}</p>
  <div class="mod-grid four">
${upcoming}
  </div>
</section>
` : ''}
<section class="wrap block setup">
  <div>
    <h2>${i.t('front.manager.title')}</h2>
    <p>${i.t('front.manager.what')}</p>
    <p>${i.t(managerForAllGames(releaseIndex) ? 'front.manager.nowAll' : 'front.manager.now')}</p>
    <div class="actions">${managerButton(releaseIndex, i)}<a class="text-link" href="${i.href('/tools/')}">${i.t('front.manager.more')}</a></div>
  </div>
  ${managerShot(files, i)}
</section>

<section class="wrap block">
  <div class="block-head"><h2>${i.t('home.releases.title')}</h2><a class="text-link" href="${i.href('/releases/')}">${i.t('home.releases.all')}</a></div>
  <ol class="ledger">
${ledger({ games, catalog, bundles, releaseIndex }, i)}
  </ol>
</section>

<section class="wrap block together">
  <div>
    <h2>${i.t('home.together.title')}</h2>
    <p>${i.t('home.together.body', { servers: `<a href="${i.href('/servers/')}">${i.t('home.together.serversLink')}</a>`, discord: `<a href="${discordUrl}">Discord</a>`, gamhon: `<a href="${i.href('/support/#gamhon')}">GAMHON</a>` })}</p>
  </div>
  <div class="actions"><a class="button button-quiet" href="${i.href('/servers/')}">${i.t('home.together.browse')}</a><a class="button button-quiet" href="${discordUrl}">${i.t('home.together.join')} ${arrow}</a></div>
</section>`;
}
