'use strict';
// The header's menus close on Escape and on a click elsewhere.
const menus = [...document.querySelectorAll('.site-header details')];
const closeMenus = keep => menus.forEach(menu => { if (menu !== keep) menu.open = false; });
document.addEventListener('click', event => closeMenus(event.target.closest?.('.site-header details')));
document.addEventListener('keydown', event => {
  const open = event.key === 'Escape' && menus.find(menu => menu.open);
  if (open) { open.open = false; open.querySelector('summary').focus(); }
});

// The store's filters. The page lists every mod without this script; the controls only appear when it
// runs. What is picked goes into the address, so a filtered list can be shared.
const form = document.querySelector('.list-tools');
const search = document.querySelector('#mod-search');
const role = document.querySelector('#role-filter');
const state = document.querySelector('#state-filter');
const status = document.querySelector('#search-status');
const text = JSON.parse(document.querySelector('#site-text')?.textContent || '{}');
const lang = document.documentElement?.lang || undefined;
const fallback = {
  'client.app.count': { other: '{count} mods' },
  'client.app.countOf': { other: '{shown} of {count} mods' },
};
const number = new Intl.NumberFormat(lang);
const count = (key, values) => {
  const forms = text[key] ?? fallback[key];
  const form = forms?.[new Intl.PluralRules(lang).select(values.count)] ?? forms?.other ?? key;
  return form.replace(/\{(\w+)\}/g, (all, name) => values[name] === undefined ? all : number.format(values[name]));
};
if (form && search && role && state && status) {
  const cards = [...document.querySelectorAll('[data-mod-name]')];
  const tabs = [...document.querySelectorAll('.game-tabs a')];
  const none = document.querySelector('.no-match');
  let game = 'all';

  const update = () => {
    const words = search.value.trim().toLocaleLowerCase().split(/\s+/);
    let shown = 0;
    for (const card of cards) {
      const name = card.dataset.modName.toLocaleLowerCase();
      const matches = words.every(word => name.includes(word)) && (game === 'all' || card.dataset.game === game) &&
        (state.value === 'all' || card.dataset.state === state.value) && (role.value === 'all' || card.dataset.role === role.value);
      card.hidden = !matches;
      if (matches) shown++;
    }
    for (const tab of tabs) {
      if (tab.dataset.game === game) tab.setAttribute('aria-current', 'true');
      else tab.removeAttribute('aria-current');
    }
    none.hidden = shown > 0;
    status.textContent = shown === cards.length
      ? count('client.app.count', { count: cards.length })
      : count('client.app.countOf', { count: cards.length, shown });
  };

  const read = () => {
    const query = new URLSearchParams(location.search);
    const pick = (select, value) => { select.value = value; if (select.selectedIndex < 0) select.value = 'all'; };
    search.value = query.get('q') || '';
    pick(state, query.get('status') || 'all');
    pick(role, query.get('multiplayer') || 'all');
    game = tabs.some(tab => tab.dataset.game === query.get('game')) ? query.get('game') : 'all';
    update();
  };

  const write = add => {
    const query = new URLSearchParams();
    if (game !== 'all') query.set('game', game);
    if (search.value.trim()) query.set('q', search.value.trim());
    if (state.value !== 'all') query.set('status', state.value);
    if (role.value !== 'all') query.set('multiplayer', role.value);
    const address = location.pathname + (query.size ? `?${query}` : '');
    history[add ? 'pushState' : 'replaceState'](null, '', address);
    update();
  };

  search.addEventListener('input', () => write());
  state.addEventListener('change', () => write(true));
  role.addEventListener('change', () => write(true));
  form.addEventListener('submit', event => event.preventDefault());
  for (const tab of tabs) tab.addEventListener('click', event => {
    if (event.ctrlKey || event.metaKey || event.shiftKey || event.button) return;
    event.preventDefault();
    game = tab.dataset.game;
    write(true);
  });
  none.querySelector('button').addEventListener('click', () => {
    game = state.value = role.value = 'all';
    search.value = '';
    write(true);
    search.focus();
  });
  window.addEventListener('popstate', read);
  read();
}
