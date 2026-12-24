import { escapeHtml as e } from '../scripts/model.mjs';
import { selectedRelease } from './release-view.mjs';
import { arrow, discordUrl, megabytes } from './layout.mjs';
import { emblem, scene } from './game-art.mjs';
import { amount, figure, modCard, shown } from './mods-view.mjs';
import { translator } from './i18n.mjs';

export function managerButton(releaseIndex, i) {
  const manager = releaseIndex && selectedRelease(releaseIndex, 'manager');
  return manager ? `<a class="button" href="${i.href(`/releases/#${manager.releaseId}`)}">${i.t('home.hero.download', { version: e(manager.version) })}</a>` : '';
}

export function managerFile(releaseIndex, i) {
  const artifact = releaseIndex && selectedRelease(releaseIndex, 'manager')?.artifacts[0];
  return artifact ? `<p class="hero-file mono">${i.t(artifact.signatureStatus === 'verified' ? 'home.hero.fileSigned' : 'home.hero.file', { size: e(megabytes(artifact.size)) })}</p>` : '';
}

// The steps for a game whose loader and mods are out.
function setup(files, i) {
  return `<section class="wrap block setup">
  <div>
    <h2>${i.t('home.setup.title')}</h2>
    <ol class="steps">
      <li><strong>${i.t('home.setup.manager.title')}</strong> ${i.t('home.setup.manager.body')}</li>
      <li><strong>${i.t('home.setup.loader.title')}</strong> ${i.t('home.setup.loader.body')}</li>
      <li><strong>${i.t('home.setup.mods.title')}</strong> ${i.t('home.setup.mods.body')}</li>
    </ol>
    <p>${i.t('home.setup.backup', { guide: `<a href="${i.href('/guides/install-modstoke-manager/')}">${i.t('home.setup.guideLink')}</a>` })}</p>
  </div>
  ${managerShot(files, i)}
</section>`;
}

export function managerShot(files, i) {
  if (!files.includes('manager-overview.webp')) return '';
  return `<figure class="setup-shot"><img src="/assets/manager-overview.webp" srcset="/assets/manager-overview-800.webp 800w, /assets/manager-overview.webp 1400w" sizes="(max-width: 900px) 100vw, 660px" width="1400" height="869" alt="${i.t('front.manager.shotAlt')}" loading="lazy" decoding="async"></figure>`;
}

function points(game, i) {
  const key = `games.${game.id}`;
  const list = [1, 2, 3, 4].filter(n => i.has(`${key}.points.${n}.title`));
  if (!list.length) return '';
  return `<section class="wrap block">
  <h2 class="points-title">${i.t(`${key}.points.title`)}</h2>
  <div class="points">${list.map(n => `<div><h3>${i.t(`${key}.points.${n}.title`)}</h3><p>${i.t(`${key}.points.${n}.body`)}</p></div>`).join('')}</div>
</section>`;
}

function world(i) {
  const link = (path, key) => `<a class="tile" href="${i.href(path)}"><h3>${i.t(`games.world.${key}.title`)}</h3><p>${i.t(`games.world.${key}.body`)}</p></a>`;
  return `<section class="wrap block">
  <h2 class="points-title">${i.t('games.world.title')}</h2>
  <div class="tiles">${link('/servers/', 'find')}${link('/hosting/', 'rent')}${link('/guides/', 'guides')}</div>
</section>`;
}

export function renderGame(game, { catalog, present, releaseIndex, files }, i = translator('en')) {
  const mods = shown(catalog).filter(mod => mod.game === game.id);
  const released = game.status === 'released';
  const measured = mods.find(mod => mod.measured);
  return `<section class="game-hero">
  ${scene(game.id, files, { eager: true, alt: i.t(`games.${game.id}.alt`) })}
  <div class="wrap game-hero-text">
    <p class="eyebrow">${released ? e(game.loader) : i.t('store.inDevelopment')}</p>
    <h1>${emblem(game.id)}<span>${e(game.name)}</span></h1>
    <p class="lede">${i.t(`games.${game.id}.lede`)}</p>
    <div class="actions">
      ${released ? managerButton(releaseIndex, i) : `<a class="button" href="${discordUrl}">${i.t('store.follow')} ${arrow}</a>`}
      <a class="button button-quiet" href="#mods">${i.count('games.seeMods', mods.length)}</a>
    </div>
    ${released ? managerFile(releaseIndex, i) : ''}
  </div>
</section>
${measured ? `<section class="wrap figures" aria-label="${i.t('store.measured')}">
  <dl>${measured.measured.rows.slice(1, 5).map((row, n) => `<div><dt>${figure(i, measured, `rows.${n + 1}`, row.label)}</dt><dd><strong>${amount(i, row.with)}</strong> <span>${i.t('store.was', { value: amount(i, row.without) })}</span></dd></div>`).join('')}</dl>
  <p>${figure(i, measured, 'note', measured.measured.note)} <a href="${i.href(`/mods/${measured.slug}/`)}">${i.t('store.allFigures')}</a></p>
</section>` : ''}
<section class="wrap block" id="mods">
  <div class="block-head"><h2>${i.t('mods.list.title')}</h2>${released ? `<a class="text-link" href="${i.href('/mods/')}">${i.t('store.allGames')}</a>` : ''}</div>
  ${released ? '' : `<p class="block-note">${i.t('store.notOut')}</p>`}
  <div class="mod-grid">
${mods.map(mod => modCard(mod, game, present, i, { showGame: false })).join('\n')}
  </div>
</section>
${released ? setup(files, i) + '\n' + world(i) : points(game, i)}
<p class="wrap legal-line">${i.t('games.notAffiliated', { game: e(game.name), maker: e(game.maker) })}</p>`;
}
