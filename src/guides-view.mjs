import { escapeHtml as e } from '../scripts/model.mjs';
import { offlineNotice, selectedRelease } from './release-view.mjs';
import { discordUrl } from './layout.mjs';
import { emblem } from './game-art.mjs';
import { translator } from './i18n.mjs';

const installPath = '/guides/install-modstoke-manager/';
const troubleshootingPath = '/guides/sons-of-the-forest-mod-troubleshooting/';
export const gps5GuidePath = '/guides/geo-political-simulator-5-mods/';

function breadcrumbs(current, i) {
  return `<nav class="guide-breadcrumbs" aria-label="${i.t('guides.breadcrumb')}"><ol><li><a href="${i.href('/')}">${i.t('guides.home')}</a></li>${current ? `<li><a href="${i.href('/guides/')}">${i.t('guides.guides')}</a></li><li aria-current="page">${current}</li>` : `<li aria-current="page">${i.t('guides.guides')}</li>`}</ol></nav>`;
}

function hero(title, description, current, i) {
  return `${breadcrumbs(current, i)}<header class="page-hero compact guide-hero"><p class="eyebrow">${i.t('guides.eyebrow')}</p><h1>${title.replace('Geo-Political', '<span class="whole">$&</span>')}</h1><p class="page-lede">${description}</p></header>`;
}

function contents(items, i) {
  return `<nav class="guide-contents" aria-label="${i.t('guides.onThisPage')}"><h2>${i.t('guides.onThisPage')}</h2><ol>${items.map(([id, label]) => `<li><a href="#${id}">${label}</a></li>`).join('')}</ol></nav>`;
}

const backupSteps = i => `<ol class="guide-steps">
  <li>${i.t('guides.backup.exit')}</li>
  <li>${i.t('guides.backup.find', { path: '<code>%USERPROFILE%\\AppData\\LocalLow\\Endnight\\SonsOfTheForest</code>', saves: '<code>Saves</code>' })}</li>
  <li>${i.t('guides.backup.copy', { saves: '<code>Saves</code>' })}</li>
  <li>${i.t('guides.backup.verify')}</li>
</ol><p>${i.t('guides.backup.note')}</p>`;

// The loader's folder, files and settings are those of the README in its ZIP.
function gps5Guide(bundle, i) {
  const t = (key, values) => i.t(`guides.gps5.${key}`, values);
  const code = text => `<code>${text}</code>`;
  const names = {
    exe: code('_start.exe'), dll: code('avicap32.dll'), folder: code('gps5_mods'), config: code('_config'), loader: code('_loader'),
    version: e(bundle.gameVersion), record: code('.country_ai'), path: code('Documents\\Geo-Political Simulator 5\\profiles'),
    log: code('gps5_mods\\loader.log'), crashes: code('gps5_mods\\_crashes'), file: code('vulkan.cfg'), line: code('renderer = opengl'),
    manager: `<a href="${i.href('/releases/')}">Modstoke Manager</a>`, zip: `<a href="${i.href('/gps5/')}#download">${t('install.zip')}</a>`,
    discord: `<a href="${discordUrl}">Discord</a>`,
  };
  const steps = (key, count) => `<ol class="guide-steps">${Array.from({ length: count }, (_, n) => `<li>${t(`${key}.${n + 1}`, names)}</li>`).join('')}</ol>`;
  const table = (head, rows) => `<div class="scroll-x"><table class="guide-table-${head.length}"><thead><tr>${head.map(key => `<th scope="col">${t(key)}</th>`).join('')}</tr></thead><tbody>${rows.map(([first, ...rest]) => `<tr><th scope="row">${first}</th>${rest.map(cell => `<td>${cell}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  const setting = (key, file, line) => [t(`choose.${key}`), code(file), code(line)];
  const sections = {
    install: `<h3>${t('install.managerTitle')}</h3>${steps('install.manager', 3)}<h3>${t('install.handTitle')}</h3>${steps('install.hand', 4)}<p>${t('install.version', names)}</p>`,
    saves: `<p>${t('saves.where', names)}</p><p>${t('saves.record', names)}</p><p>${t('saves.places')}</p>`,
    choose: `<p>${t('choose.mods', names)}</p><p>${t('choose.settings', names)}</p>${table(['choose.want', 'choose.file', 'choose.line'], [setting('interface', 'interface.cfg', 'new_interface = false'), setting('vulkan', 'vulkan.cfg', 'renderer = opengl'), setting('countries', 'country_ai.cfg', 'enabled = false')])}`,
    console: `<p>${t('console.open')}</p>${table(['console.type', 'console.get'], ['help', 'measures FR', 'opinions GR TR', 'answers', 'regions NO'].map(command => [code(command), t(`console.${command.split(' ')[0]}`)]))}<p>${t('console.codes')}</p><div class="guide-callout"><p>${t('console.careful')}</p></div>`,
    update: `<p>${t('update.manager')}</p><p>${t('update.hand', names)}</p><p>${t('update.remove', names)}</p>`,
    help: `<dl class="guide-definitions">${['start', 'picture', 'crash', 'slow'].map(key => `<div><dt>${t(`help.${key}.title`)}</dt><dd>${t(`help.${key}.text`, names)}</dd></div>`).join('')}</dl><p>${t('help.report', names)}</p><p>${t('help.private')}</p>`,
  };
  const title = t('title'), description = t('description');
  const body = `${hero(title, description, t('crumb'), i)}
    <div class="guide-layout">${contents(Object.keys(sections).map(id => [id, t(`${id}.short`)]), i)}<article class="guide-body">${Object.entries(sections).map(([id, html]) => `<section id="${id}"><h2>${t(`${id}.title`)}</h2>${html}</section>`).join('')}</article></div>`;
  return [gps5GuidePath, title, description, body, 'gps5'];
}

export function renderGuides(releaseIndex, i = translator('en'), bundles = []) {
  const manager = selectedRelease(releaseIndex, 'manager');
  const loader = selectedRelease(releaseIndex, 'loader');
  const artifact = manager?.artifacts[0];
  const signed = artifact?.signatureStatus === 'verified';
  const currentManager = manager ? i.t('guides.managerVersion', { version: e(manager.version) }) : i.t('guides.managerPreview');
  const releases = i.href('/releases/');
  const installHref = i.href(installPath);
  const troubleshootingHref = i.href(troubleshootingPath);
  const checksum = artifact ? `<p>${i.t('guides.checksum.open')}</p><pre><code>${e(`Get-FileHash -LiteralPath '.\\${artifact.fileName.replaceAll("'", "''")}' -Algorithm SHA256`)}</code></pre><p>${i.t('guides.checksum.compare', { hash: '<code>Hash</code>', release: `<a href="${releases}">${i.t('guides.checksum.releasePage')}</a>`, manager: currentManager })}</p><p class="guide-hash"><code>${e(artifact.sha256)}</code></p><p>${i.t('guides.checksum.differs', { reference: `<a href="https://learn.microsoft.com/en-us/powershell/module/microsoft.powershell.utility/get-filehash">${i.t('guides.checksum.reference')}</a>` })}</p>` : `<p>${i.t('guides.checksum.none', { releases: `<a href="${releases}">${i.t('guides.checksum.releases')}</a>` })}</p>`;

  const bundle = bundles.find(entry => entry.game === 'gps5' && !entry.edition);
  const gps5 = bundle && gps5Guide(bundle, i);
  const indexTitle = i.t('guides.list.title');
  const indexDescription = i.t('guides.list.description');
  const card = (href, title, text, parts) => `<article class="guide-card"><h3><a href="${href}">${title}</a></h3><p>${text}</p><ul class="guide-parts">${parts.map(([id, label]) => `<li><a href="${href}#${id}">${label}</a></li>`).join('')}</ul></article>`;
  const shelf = (id, name, cards) => `<section class="guide-shelf game-${id}"><h2>${emblem(id)}<span>${name}</span></h2><div class="guide-card-grid">${cards.join('')}</div></section>`;
  const index = `${hero(indexTitle, indexDescription, null, i)}
    ${gps5 ? shelf('gps5', 'Geo-Political Simulator 5', [card(i.href(gps5GuidePath), gps5[1], gps5[2], ['install', 'saves', 'choose', 'console', 'update', 'help'].map(id => [id, i.t(`guides.gps5.${id}.short`)]))]) : ''}
    ${shelf('sons-of-the-forest', 'Sons of the Forest', [
      card(installHref, i.t('guides.index.installTitle'), i.t('guides.index.installText'), [['backup-saves', i.t('guides.install.toc.backup')], ['download-manager', i.t('guides.install.toc.download')], ['check-download', i.t('guides.install.toc.check')], ['install-manager', i.t('guides.install.toc.install')]]),
      card(troubleshootingHref, i.t('guides.index.troubleTitle'), i.t('guides.index.troubleText'), [['manager-problems', i.t('guides.trouble.toc.manager')], ['loader-and-mods', i.t('guides.trouble.toc.loader')], ['restore-game', i.t('guides.trouble.toc.restore')], ['report-problem', i.t('guides.trouble.toc.report')]]),
    ])}
    <p class="guide-footer-note">${i.t('guides.index.footer', { docs: `<a href="${i.href('/docs/')}">${i.t('guides.index.docs')}</a>` })}</p>`;

  const installTitle = i.t('guides.install.title');
  const installDescription = i.t('guides.install.description');
  const install = `${hero(installTitle, installDescription, i.t('guides.install.crumb'), i)}
    <div class="guide-layout">${contents([['before-you-start', i.t('guides.install.toc.before')], ['backup-saves', i.t('guides.install.toc.backup')], ['download-manager', i.t('guides.install.toc.download')], ['check-download', i.t('guides.install.toc.check')], ['install-manager', i.t('guides.install.toc.install')], ['next-steps', i.t('guides.install.toc.next')]], i)}<article class="guide-body">
      <section id="before-you-start"><h2>${i.t('guides.install.before.title')}</h2><p>${i.t('guides.install.before.intro', { manager: currentManager })}</p><div class="guide-callout">${signed ? `<p>${i.t('guides.install.before.signed', { publisher: e(artifact.signingEvidence.publisher) })}</p>` : `<p>${i.t('guides.install.before.unsigned')}</p>`}</div><p>${i.t('guides.install.before.scope')} ${loader ? offlineNotice(loader, i) || i.t('guides.install.before.scopeLoader') : i.t('guides.install.before.scopeNoLoader')}</p></section>
      <section id="backup-saves"><h2>${i.t('guides.install.backupTitle')}</h2>${backupSteps(i)}</section>
      <section id="download-manager"><h2>${i.t('guides.install.download.title')}</h2><ol class="guide-steps"><li>${i.t('guides.install.download.open', { releases: `<a href="${releases}">${i.t('guides.install.download.releases')}</a>` })}</li><li>${i.t('guides.install.download.read')} ${artifact ? i.t('guides.install.download.filename', { file: `<code>${e(artifact.fileName)}</code>` }) : i.t('guides.install.download.noFile')}</li><li>${i.t('guides.install.download.get')}</li></ol><p>${i.t('guides.install.download.note')}</p></section>
      <section id="check-download"><h2>${i.t('guides.install.checkTitle')}</h2>${checksum}</section>
      <section id="install-manager"><h2>${i.t('guides.install.setup.title')}</h2><ol class="guide-steps"><li>${i.t('guides.install.setup.run', { run: i.t(signed ? 'guides.install.setup.runSigned' : 'guides.install.setup.runUnsigned') })}</li><li>${i.t('guides.install.setup.open')}</li><li>${i.t('guides.install.setup.select', { exe: '<code>SonsOfTheForest.exe</code>' })}</li><li>${i.t('guides.install.setup.status')}</li></ol><p>${i.t('guides.install.setup.note')}</p></section>
      <section id="next-steps"><h2>${i.t('guides.install.next.title')}</h2><p>${loader ? offlineNotice(loader, i) || i.t('guides.install.next.loader') : i.t('guides.install.next.noLoader')}</p><p>${i.t('guides.install.next.elsewhere')}</p><p>${i.t('guides.install.next.continue', { troubleshooting: `<a href="${troubleshootingHref}">${i.t('guides.install.next.troubleshooting')}</a>`, docs: `<a href="${i.href('/docs/')}#players">${i.t('guides.install.next.docs')}</a>` })}</p></section>
    </article></div>`;

  const troubleshootingTitle = i.t('guides.trouble.title');
  const troubleshootingDescription = i.t('guides.trouble.description');
  const troubleshooting = `${hero(troubleshootingTitle, troubleshootingDescription, i.t('guides.trouble.crumb'), i)}
    <div class="guide-layout">${contents([['identify-problem', i.t('guides.trouble.toc.identify')], ['protect-saves', i.t('guides.trouble.toc.protect')], ['manager-problems', i.t('guides.trouble.toc.manager')], ['loader-and-mods', i.t('guides.trouble.toc.loader')], ['restore-game', i.t('guides.trouble.toc.restore')], ['report-problem', i.t('guides.trouble.toc.report')]], i)}<article class="guide-body">
      <section id="identify-problem"><h2>${i.t('guides.trouble.identify.title')}</h2><p>${i.t('guides.trouble.identify.intro')}</p><dl class="guide-definitions"><div><dt>${i.t('guides.trouble.identify.managerTerm')}</dt><dd>${i.t('guides.trouble.identify.manager', { link: `<a href="#manager-problems">${i.t('guides.trouble.identify.managerLink')}</a>` })}</dd></div><div><dt>${i.t('guides.trouble.identify.loaderTerm')}</dt><dd>${i.t('guides.trouble.identify.loader')}</dd></div><div><dt>${i.t('guides.trouble.identify.gameTerm')}</dt><dd>${i.t('guides.trouble.identify.game', { link: `<a href="#loader-and-mods">${i.t('guides.trouble.identify.gameLink')}</a>` })}</dd></div></dl><p>${i.t('guides.trouble.identify.catalog')}</p></section>
      <section id="protect-saves"><h2>${i.t('guides.trouble.protect.title')}</h2>${backupSteps(i)}<p>${i.t('guides.trouble.protect.note')}</p></section>
      <section id="manager-problems"><h2>${i.t('guides.trouble.manager.title')}</h2><ul><li>${i.t('guides.trouble.manager.version', { releases: `<a href="${releases}">${i.t('guides.trouble.manager.releases')}</a>` })}</li><li>${i.t('guides.trouble.manager.publisher')}</li><li>${i.t('guides.trouble.manager.incomplete', { check: `<a href="${installHref}#check-download">${i.t('guides.trouble.manager.checkLink')}</a>` })}</li><li>${i.t('guides.trouble.manager.find', { exe: '<code>SonsOfTheForest.exe</code>' })}</li><li>${i.t('guides.trouble.manager.error')}</li></ul></section>
      <section id="loader-and-mods"><h2>${i.t('guides.trouble.loader.title')}</h2><ol class="guide-steps"><li>${i.t('guides.trouble.loader.read')}</li><li>${i.t('guides.trouble.loader.compare')}</li><li>${i.t('guides.trouble.loader.update')}</li><li>${i.t('guides.trouble.loader.isolate')}</li></ol><p>${i.t('guides.trouble.loader.combine')}</p><p>${i.t('guides.trouble.loader.notes', { link: `<a href="${i.href('/docs/')}#compatibility">${i.t('guides.trouble.loader.notesLink')}</a>` })}</p></section>
      <section id="restore-game"><h2>${i.t('guides.trouble.restore.title')}</h2><ol class="guide-steps"><li>${i.t('guides.trouble.restore.close', { backup: `<a href="#protect-saves">${i.t('guides.trouble.restore.backupLink')}</a>` })}</li><li>${i.t('guides.trouble.restore.remove')}</li><li>${i.t('guides.trouble.restore.verify', { properties: `<strong>${i.t('guides.trouble.restore.properties')}</strong>`, installed: `<strong>${i.t('guides.trouble.restore.installed')}</strong>`, integrity: `<strong>${i.t('guides.trouble.restore.integrity')}</strong>`, support: `<a href="https://help.steampowered.com/en/faqs/view/0C48-FCBD-DA71-93EB/">${i.t('guides.trouble.restore.support')}</a>` })}</li><li>${i.t('guides.trouble.restore.leftover')}</li><li>${i.t('guides.trouble.restore.launch')}</li></ol><p>${i.t('guides.trouble.restore.stop')}</p></section>
      <section id="report-problem"><h2>${i.t('guides.trouble.report.title')}</h2><p>${i.t('guides.trouble.report.intro')}</p><ul><li>${i.t('guides.trouble.report.versions')}</li><li>${i.t('guides.trouble.report.error')}</li><li>${i.t('guides.trouble.report.steps')}</li><li>${i.t('guides.trouble.report.scope')}</li><li>${i.t('guides.trouble.report.last')}</li></ul><p>${i.t('guides.trouble.report.outro', { guide: `<a href="${installHref}">${i.t('guides.trouble.report.guideLink')}</a>` })}</p></section>
    </article></div>`;

  return [
    ['/guides/', indexTitle, indexDescription, index],
    ...(gps5 ? [gps5] : []),
    [installPath, installTitle, installDescription, install],
    [troubleshootingPath, troubleshootingTitle, troubleshootingDescription, troubleshooting],
  ];
}
