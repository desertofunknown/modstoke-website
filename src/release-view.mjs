import { escapeHtml as e } from '../scripts/model.mjs';
import { translator } from './i18n.mjs';
import { bundlePath } from '../scripts/bundles.mjs';
import { megabytes, shortDate } from './layout.mjs';
import { emblem, gamePath } from './game-art.mjs';

export function selectedRelease(index, product) {
  return index.releases.find(record => record.releaseId === index.latest[product]) || null;
}

// Managers before 0.4 only know Sons of the Forest.
export function managerForAllGames(index) {
  const manager = index && selectedRelease(index, 'manager');
  return Boolean(manager) && !/^0\.[0-3]\./.test(manager.version);
}

// A release whose file was taken off the server for now says why instead of linking to it.
export function offlineNotice(record, i) {
  return record?.offline ? i.t(`release.offline.${record.offline}`, { version: e(record.version) }) : '';
}

function releaseEvidence(record, i) {
  const artifact=record.artifacts[0];
  const signing=artifact.signatureStatus==='verified'
    ? artifact.signingEvidence?.publisher ? i.t('release.signatureReviewedFor',{publisher:e(artifact.signingEvidence.publisher)}) : i.t('release.signatureReviewed')
    : artifact.signatureStatus==='unsigned-preview'
      ? i.t('release.previewUnsigned',{reason:e(artifact.unsignedReason)})
      : i.t('release.signatureNotRecorded');
  const labels={cleanSource:'cleanSource',licenses:'licenses',build:'build',install:'install',game:'game',multiplayer:'multiplayer',hostedFetch:'hostedFetch'};
  const states={passed:'passed',pending:'pending','not-applicable':'notApplicable'};
  const checks=Object.entries(labels).map(([key,label])=>{
    const value=record.validation?.[key];
    return i.t('release.checkLine',{label:i.t(`release.checks.${label}`),state:i.t(`release.state.${states[value]||'notRecorded'}`)});
  }).join(i.t('release.checkSeparator'));
  return `<p class="release-signing">${signing} ${i.t('release.checksumNote')}</p><p class="release-validation">${i.t('release.validation',{checks})}</p>`;
}

function previewWarning(record, i) {
  if (record.channel !== 'preview') return '';
  const artifact = record.artifacts[0];
  const pending = ['game', 'multiplayer']
    .filter(key => record.validation?.[key] === 'pending')
    .map(key => i.t(`release.pending.${key}`));
  const unsigned = artifact.signatureStatus === 'unsigned-preview'
    ? ` ${i.t('release.packageUnsigned', { reason: e(artifact.unsignedReason) })}`
    : '';
  const unfinished = pending.length ? ` ${i.t('release.pendingChecks', { checks: pending.join(i.t('release.listSeparator')) })}` : '';
  return `<p class="release-warning">${i.t('release.previewBuild')}${unsigned}${unfinished} ${i.t('release.reviewDetails')}</p>`;
}

function releaseNotes(record, i) {
  return typeof record.changelog==='string' && record.changelog.trim()
    ? `<p class="release-changelog">${i.own(`releaseNotes.${record.releaseId}`) || e(record.changelog)}</p>`
    : `<p class="release-changelog">${i.t('release.noNotes')}</p>`;
}

const fileFacts = (record, i) => {
  const { size, signatureStatus, signingEvidence } = record.artifacts[0];
  const signed = signatureStatus !== 'verified' ? i.t('release.page.unsigned')
    : signingEvidence?.publisher ? i.t('release.page.signedBy', { publisher: e(signingEvidence.publisher) }) : i.t('release.page.signed');
  return `<p class="file-line">${e(megabytes(size))} · ${signed} · <time datetime="${e(record.publishedUtc)}">${e(shortDate(record.publishedUtc, i))}</time></p>`;
};

// The file, or why there is none for now.
const getFile = (record, name, i, quiet = false) => record.offline
  ? `<p class="release-warning">${offlineNotice(record, i)}</p>`
  : `${previewWarning(record, i)}<div class="actions"><a class="button${quiet ? ' button-quiet' : ''}" href="${e(record.artifacts[0].sitePath)}" download="${e(record.artifacts[0].fileName)}">${i.t('release.page.get', { name, version: e(record.version) })}</a></div>`;

function managerCard(record, shot, i) {
  return `<section class="download-main">
  <div><h2>Modstoke Manager <span class="mono">${e(record.version)}</span></h2>
    <p>${i.t('release.page.manager')}</p>
    ${getFile(record, 'Manager', i)}
    ${fileFacts(record, i)}
    <p><a class="inline-link" href="${i.href('/guides/install-modstoke-manager/')}">${i.t('release.page.guide')}</a></p></div>
  ${shot}
</section>`;
}

// The loader starts in every edition, also in one its mods don't fit, so a ZIP is only linked next to this line.
export const onlyFor = (bundle, name, i, more = '') => `<p class="bundle-only"><strong>${i.t('games.bundle.only', { game: e(name), version: e(bundle.gameVersion) })}</strong> ${more}</p>`;

const gameCard = (game, inside, i) => `<article class="download-game game-${e(game.id)}"><h3>${emblem(game.id)}<a href="${i.href(gamePath(game))}">${e(game.name)}</a></h3>${inside}</article>`;

function bundleCard(game, bundle, i) {
  return gameCard(game, `<p>${i.count('release.page.zip', bundle.mods.length, { version: e(bundle.version) })}</p>
    <p class="file-line">${e(megabytes(bundle.size))}${bundle.signed ? ` · ${i.t('release.page.signedBy', { publisher: 'OpenACAI Inc' })}` : ''} · <time datetime="${e(bundle.publishedUtc)}">${e(shortDate(bundle.publishedUtc, i))}</time></p>
    ${onlyFor(bundle, bundle.edition || game.name, i, i.t(`games.${game.id}.wrong`, { dll: '<code>avicap32.dll</code>', folder: '<code>gps5_mods</code>' }))}
    <div class="actions"><a class="button button-quiet" href="${bundlePath(bundle)}">${i.t('games.bundle.download')}</a><a class="inline-link" href="${i.href(gamePath(game))}#download">${i.t('release.page.steps')}</a></div>`, i);
}

// The games with a file first, and a line for each that has none yet.
function gameFiles(loader, bundles, games, i) {
  const zips = games.flatMap(game => bundles.filter(bundle => bundle.game === game.id).map(bundle => bundleCard(game, bundle, i)));
  const loaders = games.filter(game => game.status === 'released' && loader)
    .map(game => gameCard(game, `<p>${i.t('release.page.loader', { version: e(loader.version) })}</p>${fileFacts(loader, i)}${getFile(loader, 'Loader', i, true)}`, i));
  const none = games.filter(game => game.status !== 'released' && !bundles.some(bundle => bundle.game === game.id))
    .map(game => `<p class="download-none"><a class="inline-link" href="${i.href(gamePath(game))}">${e(game.name)}</a> ${i.t('release.page.none', { loader: e(game.loader) })}</p>`);
  return `<div class="download-grid">${zips.join('')}${loaders.join('')}</div>${none.join('')}`;
}

// Every file there has been, with what was checked and its checksum.
function releaseRecord(record, index, game, i) {
  const artifact = record.artifacts[0];
  const selected = index.latest[record.product] === record.releaseId;
  const needs = record.product === 'loader'
    ? `<p>${record.compatibility.testedGameBuilds.length ? i.t('release.testedBuilds', { game: e(game), builds: record.compatibility.testedGameBuilds.map(e).join(i.t('release.listSeparator')) }) : i.t('release.noTestedBuilds')} ${i.t('release.requiresManager', { version: e(record.compatibility.minManagerVersion) })}</p>` : '';
  return `<details class="release-record"><summary><strong>${record.product === 'loader' ? 'Loader' : 'Manager'} <span class="mono">${e(record.version)}</span></strong> <time datetime="${e(record.publishedUtc)}">${e(shortDate(record.publishedUtc, i))}</time>${selected ? ` <span class="release-now">${i.t('release.page.current')}</span>` : ''}</summary>
    <div id="${e(record.releaseId)}">${record.offline ? `<p class="release-warning">${offlineNotice(record, i)}</p>` : previewWarning(record, i)}${releaseNotes(record, i)}${needs}
    <p>${i.t('release.packageLine', { file: record.offline ? e(artifact.fileName) : `<a href="${e(artifact.sitePath)}" download="${e(artifact.fileName)}">${e(artifact.fileName)}</a>`, size: artifact.size, hash: `<code>${e(artifact.sha256)}</code>` })}</p>
    <p>${i.t('release.publishedCommit', { date: e(record.publishedUtc.slice(0, 10)), commit: `<code>${e(record.sourceCommit)}</code>` })}</p>${releaseEvidence(record, i)}</div></details>`;
}

export function renderReleasePage(index, game, i = translator('en'), { bundles = [], games = [], shot = '' } = {}) {
  const manager = selectedRelease(index, 'manager');
  const loader = selectedRelease(index, 'loader');
  if (!manager && !loader) return null;
  return `<header class="page-hero compact"><h1>${i.t('release.page.title')}</h1><p class="page-lede">${i.t('release.page.lede')}</p></header>
${manager ? managerCard(manager, shot, i) : ''}
<section class="download-games" id="games"><h2>${i.t('release.page.games')}</h2><p>${i.t('release.page.gamesNote')}</p>${gameFiles(loader, bundles, games, i)}</section>
<section class="release-history"><h2>${i.t('release.page.all')}</h2><p>${i.t('release.page.allNote')}</p>${index.releases.map(record => releaseRecord(record, index, game, i)).join('')}</section>`;
}
