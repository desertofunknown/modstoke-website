import { discordUrl } from './layout.mjs';
import { translator } from './i18n.mjs';

// Network bans, for players: /bans/ says how they work, /bans/mine/ lists a player's own after
// Steam sign-in, and /bans/appeal/#b_… is where the game's link lands. The two account pages are
// drawn by bans.js from /api/bans/v1; the ban's id stays in the fragment, so it never reaches a log.

const crumbs = (i, trail) => `<nav class="guide-breadcrumbs" aria-label="${i.t('legal.breadcrumb')}"><ol><li><a href="${i.href('/')}">${i.t('legal.home')}</a></li>${trail.map(([label, path]) => path ? `<li><a href="${i.href(path)}">${label}</a></li>` : `<li aria-current="page">${label}</li>`).join('')}</ol></nav>`;

const hero = (title, lede) => `<header class="page-hero compact guide-hero"><p class="eyebrow">MODSTOKE</p><h1>${title}</h1><p class="page-lede">${lede}</p></header>`;

function explainer(i) {
  const t = key => i.t(`bans.page.${key}`);
  const strong = key => `<strong>${t(key)}</strong>`;
  const labelled = key => `<li>${strong(`${key}.title`)} ${t(`${key}.text`)}</li>`;
  const email = '<a href="mailto:legal@openacai.com">legal@openacai.com</a>';
  const sections = [
    ['checks', `<p>${t('checks.where')}</p><p>${t('checks.how')}</p><ul>${['movement', 'damage', 'items'].map(key => labelled(`checks.${key}`)).join('')}</ul><p>${t('checks.limits')}</p>`],
    ['steps', `<ol>${labelled('steps.blocked')}<li>${i.t('bans.page.steps.jailed', { jailed: strong('steps.jailedLead') })}</li>${labelled('steps.never')}</ol>`],
    ['kinds', `<p>${i.t('bans.page.kinds.server', { ban: strong('kinds.serverBan') })}</p><p>${i.t('bans.page.kinds.network', { ban: strong('kinds.networkBan') })}</p><p>${t('kinds.owners')}</p>`],
    ['banned', `<p>${t('banned.told')}</p><p>${i.t('bans.page.banned.see', { signIn: `<a href="${i.href('/bans/mine/')}">${t('banned.signIn')}</a>` })}</p><ul><li>${t('banned.what')}</li><li>${t('banned.evidence')}</li><li>${t('banned.state')}</li></ul>`],
    ['appeal', `<ul><li>${t('appeal.open')}</li><li>${i.t('bans.page.appeal.person', { decides: strong('appeal.decides') })}</li><li>${t('appeal.time')}</li><li>${t('appeal.meanwhile')}</li><li>${t('appeal.lifted')}</li><li>${t('appeal.again')}</li></ul>`],
    ['data', `<p>${i.t('bans.page.data.text', { notice: `<a href="${i.href('/privacy/bans/')}">${t('data.notice')}</a>` })}</p>`],
    ['contact', `<p>${i.t('bans.page.contact.text', { discord: `<a href="${discordUrl}">${t('contact.discord')}</a>`, email })}</p>`],
  ];
  const title = t('title');
  const body = `${crumbs(i, [[title]])}
    ${hero(title, t('lede'))}
    <div class="guide-layout"><nav class="guide-contents" aria-label="${i.t('legal.onThisPage')}"><h2>${i.t('legal.onThisPage')}</h2><ol>${sections.map(([id]) => `<li><a href="#${id}">${t(`${id}.title`)}</a></li>`).join('')}</ol></nav><article class="guide-body">${sections.map(([id, html]) => `<section id="${id}"><h2>${t(`${id}.title`)}</h2>${html}</section>`).join('')}</article></div>`;
  return ['/bans/', title, t('lede'), body];
}

// view is "mine" or "appeal". Everything about a ban is added by bans.js once the player has signed in.
function account(view, i) {
  const t = key => i.t(`bans.app.${key}`);
  const title = i.t(`bans.${view}.title`);
  const description = i.t(`bans.${view}.description`);
  const data = view === 'mine' ? `
      <section class="bans-account" id="bans-account" aria-labelledby="bans-account-title" hidden>
        <h2 id="bans-account-title">${t('account')}</h2>
        <p>${i.t('bans.app.privacy', { notice: `<a href="${i.href('/privacy/bans/')}">${t('privacyLink')}</a>` })}</p>
        <div class="actions"><button class="button button-quiet" type="button" id="bans-export">${t('export')}</button><button class="button button-quiet" type="button" id="bans-erase" aria-expanded="false" aria-controls="bans-erase-ask">${t('erase')}</button><button class="button button-quiet" type="button" id="bans-signout">${t('signOut')}</button></div>
        <div class="bans-confirm" id="bans-erase-ask" role="group" aria-labelledby="bans-erase-text" hidden>
          <p id="bans-erase-text">${t('eraseAsk')}</p>
          <div class="actions"><button class="button" type="button" id="bans-erase-yes">${t('eraseYes')}</button><button class="button button-quiet" type="button" id="bans-erase-no">${t('eraseNo')}</button></div>
        </div>
        <div class="bans-result" id="bans-account-result" role="status"></div>
      </section>` : `
      <p class="bans-more" id="bans-more" hidden><a href="${i.href('/bans/mine/')}">${t('allBans')}</a></p>`;
  const body = `${crumbs(i, [[i.t('bans.page.title'), '/bans/'], [title]])}
    ${hero(title, description)}
    <div class="bans-app" id="bans-app" data-view="${view}">
      <noscript><p>${t('noscript')}</p></noscript>
      <p class="bans-status" id="bans-status" role="status"></p>
      <div class="bans-signin" id="bans-signin" hidden>
        <p>${t(view === 'mine' ? 'signInMine' : 'signInAppeal')}</p>
        <p><a class="button" id="bans-signin-link" href="/api/bans/v1/auth/steam">${t('signIn')}</a></p>
      </div>
      <div class="bans-list" id="bans-list"></div>${data}
      <p class="bans-about"><a href="${i.href('/bans/')}">${t('about')}</a></p>
    </div>`;
  return [`/bans/${view}/`, title, description, body];
}

export function renderBans(i = translator('en')) {
  return [explainer(i), account('mine', i), account('appeal', i)];
}
