// A player's own network bans, from /api/bans/v1. /bans/mine/ lists them and /bans/appeal/#b_…
// shows the one the game linked to. The ban's id is read from the fragment only, and whatever the
// API returns is put on the page as text.
(() => {
  const app = document.querySelector('#bans-app');
  if (!app) return;

  // Cloudflare Turnstile site key for the appeal form. Empty: no widget, and no token is sent.
  // A key also needs https://challenges.cloudflare.com in script-src and frame-src for /bans/.
  const TURNSTILE_SITE_KEY = '';

  const API = '/api/bans/v1';
  const BAN_ID = /^b_[A-Za-z0-9_-]{22}$/;
  const MAX_TEXT = 4000;
  const CATEGORIES = ['movement', 'damage', 'items', 'building', 'evasion', 'other'];
  const STATUSES = ['active', 'under_appeal', 'lifted', 'expired'];
  const APPEAL_STATES = ['open', 'upheld', 'shortened', 'lifted'];

  const view = app.dataset.view;
  const lang = document.documentElement.lang || undefined;
  const text = JSON.parse(document.getElementById('site-text')?.textContent || '{}');
  const t = (key, values) => String(text[`client.bans.${key}`] ?? key).replace(/\{(\w+)\}/g, (all, name) => values?.[name] ?? all);
  const counted = (key, n) => {
    const forms = text[`client.bans.${key}`];
    return String(forms?.[new Intl.PluralRules(lang).select(n)] ?? forms?.other ?? key).replace('{count}', new Intl.NumberFormat(lang).format(n));
  };
  const format = new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeStyle: 'short' });
  const date = ms => format.format(new Date(ms));
  const category = ban => t(`category.${CATEGORIES.includes(ban.category) ? ban.category : 'other'}`);

  const status = app.querySelector('#bans-status');
  const signin = app.querySelector('#bans-signin');
  const list = app.querySelector('#bans-list');
  const account = app.querySelector('#bans-account');
  const more = app.querySelector('#bans-more');

  let bans = [];

  // Children given as strings become text nodes, never markup.
  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter(child => child != null && child !== false));
    return node;
  };
  // Text a moderator or the player wrote. Moderators write in English whatever the page's language.
  const written = (tag, className, value, english) => {
    const node = el(tag, className, String(value ?? ''));
    if (english && lang !== 'en') node.lang = 'en';
    return node;
  };
  const say = message => { status.textContent = message; };
  const wanted = () => (BAN_ID.test(location.hash.slice(1)) ? location.hash.slice(1) : null);

  const post = (path, body) => fetch(API + path, body ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) } : { method: 'POST' });

  function signedOut(message) {
    bans = [];
    list.replaceChildren();
    if (account) account.hidden = true;
    if (more) more.hidden = true;
    const id = view === 'appeal' && wanted();
    signin.querySelector('#bans-signin-link').href = `${API}/auth/steam${id ? `?next=${id}` : ''}`;
    signin.hidden = false;
    say(message || '');
  }

  function failed() {
    const retry = el('button', 'button button-quiet', t('retry'));
    retry.type = 'button';
    retry.addEventListener('click', () => load());
    list.replaceChildren(el('p', '', retry));
    say(t('failed'));
  }

  // after, when given, is called once the new list is drawn: it says what happened and moves focus.
  async function load(after) {
    if (view === 'appeal' && !wanted()) {
      signin.hidden = true;
      list.replaceChildren();
      more.hidden = false;
      return say(t('badLink'));
    }
    if (!after) say(t('loading'));
    let response;
    try {
      response = await fetch(`${API}/me/bans`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
      if (response.status === 401) return signedOut(after && t('error.signedOut'));
      if (!response.ok) throw new Error(response.status);
      bans = (await response.json()).bans;
      if (!Array.isArray(bans)) throw new Error('unexpected reply');
    } catch {
      return failed();
    }
    signin.hidden = true;
    if (account) account.hidden = false;
    if (more) more.hidden = false;
    const shown = view === 'appeal' ? bans.filter(ban => ban.id === wanted()) : bans;
    list.replaceChildren(...shown.map(banCard));
    if (after) after();
    else say(shown.length ? (view === 'appeal' ? '' : counted('count', shown.length)) : t(view === 'appeal' ? 'notFound' : 'none'));
  }

  function banCard(ban, n) {
    const heading = el('h2', '', t('heading', { category: category(ban) }));
    heading.id = `ban-${n}`;
    heading.tabIndex = -1;
    const state = el('dd', '', t(`status.${STATUSES.includes(ban.status) ? ban.status : 'active'}`));
    if (ban.suspended) state.append(' ', el('strong', '', t('suspended')));
    const facts = el('dl', 'ban-facts',
      el('div', '', el('dt', '', t('state')), state),
      el('div', '', el('dt', '', t('from')), el('dd', '', date(ban.starts))),
      el('div', '', el('dt', '', t('until')), el('dd', '', ban.expires == null ? t('permanent') : date(ban.expires))),
      el('div', 'ban-reason', el('dt', '', t('reason')), written('dd', '', ban.summary, true)));
    const card = el('article', 'ban', heading, facts, ...(ban.appeals || []).map((appeal, m) => appealThread(ban, appeal, `${n}-${m}`)));
    card.setAttribute('aria-labelledby', heading.id);
    card.dataset.ban = ban.id;
    if (ban.can_appeal) card.append(appealForm(ban, n));
    else if (ban.appeal_from > Date.now()) card.append(el('p', 'ban-note', t('appealFrom', { date: date(ban.appeal_from) })));
    return card;
  }

  function appealThread(ban, appeal, n) {
    const open = appeal.state === 'open';
    const heading = el('h3', '', t('appeal.title', { date: date(appeal.opened) }));
    heading.id = `appeal-${n}`;
    const thread = el('section', 'ban-appeal', heading,
      el('p', 'ban-appeal-state', t(`appeal.state.${APPEAL_STATES.includes(appeal.state) ? appeal.state : 'open'}`)));
    thread.setAttribute('aria-labelledby', heading.id);
    const messages = (appeal.messages || []).map(message => {
      const moderator = message.author === 'moderator';
      const stamp = el('time', '', date(message.at));
      stamp.dateTime = new Date(message.at).toISOString();
      return el('li', moderator ? 'from-moderator' : 'from-player',
        el('p', 'ban-message-by', el('strong', '', t(moderator ? 'appeal.moderator' : 'appeal.you')), ' ', stamp),
        written('p', 'ban-written', message.text, moderator));
    });
    if (messages.length) thread.append(el('ol', 'ban-messages', ...messages));
    if (appeal.decided != null) thread.append(el('p', 'ban-note', t('appeal.decided', { date: date(appeal.decided) })));
    if (appeal.explanation) thread.append(el('div', 'ban-explanation', el('h4', '', t('appeal.explanation')), written('p', 'ban-written', appeal.explanation, true)));
    if (open) thread.append(writeForm({
      id: `message-${n}`, label: t('form.messageLabel'), button: t('form.sendMessage'),
      send: value => post(`/appeals/${encodeURIComponent(appeal.id)}/messages`, { text: value }),
      done: t('form.messageSent'), ban,
    }));
    return thread;
  }

  function appealForm(ban, n) {
    const form = writeForm({
      id: `appeal-text-${n}`, label: t('form.appealLabel'), hint: t('form.appealHint', { max: new Intl.NumberFormat(lang).format(MAX_TEXT) }), button: t('form.send'), rows: 8,
      send: (value, token) => post(`/bans/${encodeURIComponent(ban.id)}/appeal`, token ? { text: value, turnstile: token } : { text: value }),
      done: t('form.sent'), ban, turnstile: Boolean(TURNSTILE_SITE_KEY),
    });
    return el('section', 'ban-appeal', el('h3', '', t('form.appealTitle')), form);
  }

  const REFUSALS = { 400: 'error.invalid', 403: 'error.refused', 409: 'error.cantAppeal', 429: 'error.full' };

  // One labelled box and a button. Its own line of status says why something wasn't sent; when it
  // was, the list is drawn again and the page's status line says so.
  function writeForm({ id, label, hint, button, rows = 4, send, done, ban, turnstile }) {
    const box = el('textarea');
    box.id = id;
    box.name = 'text';
    box.rows = rows;
    box.maxLength = MAX_TEXT;
    box.required = true;
    const caption = el('label', '', label);
    caption.htmlFor = id;
    const note = el('p', 'ban-form-status');
    note.id = `${id}-status`;
    note.setAttribute('role', 'status');
    const submit = el('button', 'button', button);
    submit.type = 'submit';
    const form = el('form', 'ban-form', caption, box);
    form.noValidate = true;
    let described = note.id;
    if (hint) {
      const help = el('p', 'ban-hint', hint);
      help.id = `${id}-hint`;
      described = `${help.id} ${note.id}`;
      form.append(help);
    }
    box.setAttribute('aria-describedby', described);
    const check = turnstile ? turnstileWidget() : null;
    if (check) form.append(check.holder);
    form.append(el('div', 'actions', submit), note);

    form.addEventListener('submit', async event => {
      event.preventDefault();
      const value = box.value.trim();
      if (!value) { note.textContent = t('form.empty'); box.focus(); return; }
      submit.disabled = true;
      note.textContent = t('form.sending');
      let response;
      try { response = await send(value, check?.token()); } catch { response = null; }
      if (response?.status === 401) return signedOut(t('error.signedOut'));
      if (!response?.ok) {
        submit.disabled = false;
        check?.reset();
        note.textContent = t(REFUSALS[response?.status] || 'error.other');
        return;
      }
      load(() => {
        say(done);
        list.querySelector(`[data-ban="${CSS.escape(ban.id)}"] h2`)?.focus();
      });
    });
    return form;
  }

  // Only used with a site key. Turnstile's script is loaded the first time a form asks for it.
  let turnstileScript;
  function turnstileWidget() {
    const holder = el('div', 'ban-turnstile');
    let token = '';
    let widget;
    turnstileScript ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
      script.onload = resolve;
      script.onerror = reject;
      document.head.append(script);
    });
    turnstileScript.then(() => {
      widget = window.turnstile.render(holder, { sitekey: TURNSTILE_SITE_KEY, theme: 'dark', language: lang?.toLowerCase(), callback: value => { token = value; }, 'expired-callback': () => { token = ''; } });
    }).catch(() => {});
    return { holder, token: () => token, reset: () => { token = ''; if (widget != null) window.turnstile.reset(widget); } };
  }

  if (account) {
    const result = account.querySelector('#bans-account-result');
    const erase = account.querySelector('#bans-erase');
    const ask = account.querySelector('#bans-erase-ask');
    const tell = (...lines) => result.replaceChildren(...lines.filter(Boolean));
    const asking = open => {
      ask.hidden = !open;
      erase.setAttribute('aria-expanded', String(open));
    };

    account.querySelector('#bans-export').addEventListener('click', async () => {
      try {
        const response = await fetch(`${API}/me/export`, { headers: { Accept: 'application/json' }, cache: 'no-store' });
        if (response.status === 401) return signedOut(t('error.signedOut'));
        if (!response.ok) throw new Error(response.status);
        const link = el('a');
        link.href = URL.createObjectURL(new Blob([JSON.stringify(await response.json(), null, 2)], { type: 'application/json' }));
        link.download = 'modstoke-bans-data.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 60000);
        tell(el('p', '', t('exported')));
      } catch {
        tell(el('p', '', t('exportFailed')));
      }
    });

    erase.addEventListener('click', () => {
      asking(ask.hidden);
      if (!ask.hidden) ask.querySelector('#bans-erase-yes').focus();
    });
    ask.querySelector('#bans-erase-no').addEventListener('click', () => { asking(false); erase.focus(); });
    ask.querySelector('#bans-erase-yes').addEventListener('click', async () => {
      asking(false);
      erase.focus();
      let reply;
      try {
        const response = await post('/me/erase');
        if (response.status === 401) return signedOut(t('error.signedOut'));
        if (!response.ok) throw new Error(response.status);
        reply = await response.json();
      } catch {
        return tell(el('p', '', t('eraseFailed')));
      }
      // The bans as they were before, so a kept one can be named by its category.
      const before = bans;
      const kept = (reply.kept || []).map(item => {
        const ban = item.what === 'ban' && before.find(one => one.id === item.id);
        const line = item.what === 'report' ? t('keptReview')
          : ban && item.why === 'active' ? t('keptActive', { category: category(ban) })
          : ban && item.why === 'under_appeal' ? t('keptAppeal', { category: category(ban) })
          : t('keptOther');
        return el('li', '', line, item.deleted != null && ` ${t('goes', { date: date(item.deleted) })}`);
      });
      load(() => {
        say('');
        tell(el('p', '', counted('removed', Number(reply.removed) || 0)), kept.length ? el('p', '', t('keptTitle')) : null, kept.length ? el('ul', '', ...kept) : null);
      });
    });

    account.querySelector('#bans-signout').addEventListener('click', async () => {
      try {
        const response = await post('/auth/signout');
        if (!response.ok && response.status !== 401) throw new Error(response.status);
      } catch {
        return tell(el('p', '', t('error.other')));
      }
      asking(false);
      tell();
      signedOut(t('signedOutNow'));
      signin.querySelector('#bans-signin-link').focus();
    });
  }

  if (view === 'appeal') window.addEventListener('hashchange', () => load());
  load();
})();
