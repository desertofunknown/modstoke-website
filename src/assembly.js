// The Assembly's pages, with the records from /api/records/v1. The build puts sealShapes (seal.mjs)
// in front of this file. Whatever the API returns goes on the page as text, or as numbers into a seal.
(() => {
  const page = document.querySelector('#assembly[data-view]');
  if (!page) return;

  const API = '/api/records/v1';
  const TERM_ID = /^t_[A-Za-z0-9_-]{16}$/;
  const YEAR = 365.25;
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const { marks, fields, figures, groups } = JSON.parse(document.getElementById('assembly-data').textContent);

  const lang = document.documentElement.lang || undefined;
  const text = JSON.parse(document.getElementById('site-text')?.textContent || '{}');
  const fill = (template, values) => template.replace(/\{(\w+)\}/g, (all, name) => values?.[name] ?? all);
  const t = (key, values) => fill(String(text[`assembly.${key}`] ?? key), values);
  const number = (value, options) => new Intl.NumberFormat(lang, options).format(value);
  const counted = (key, count, values) => {
    const forms = text[`assembly.${key}`];
    return fill(String(forms?.[new Intl.PluralRules(lang).select(count)] ?? forms?.other ?? key), { count: number(count), ...values });
  };
  const regions = new Intl.DisplayNames(lang, { type: 'region' });
  const usual = { KO: 'XK', XM: 'IM' };
  const country = code => text[`assembly.names.${code}`] ?? regions.of(usual[code] ?? code);
  const time = days => (days < 365 ? number(days, { style: 'unit', unit: 'day', unitDisplay: 'long' })
    : number(days / YEAR, { style: 'unit', unit: 'year', unitDisplay: 'long', maximumFractionDigits: 0, roundingMode: 'floor' }));
  const date = (began, days) => new Intl.DateTimeFormat(lang, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(Date.parse(`${began}T00:00:00Z`) + days * 864e5));
  const points = value => number(value, { maximumFractionDigits: 0 });

  // Children given as strings become text nodes, never markup.
  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter(child => child != null && child !== false));
    return node;
  };
  const link = (label, href, className) => Object.assign(el('a', className, label), { href });
  const button = (label, act, quiet = true) => {
    const node = el('button', quiet ? 'button button-quiet' : 'button', label);
    node.type = 'button';
    node.addEventListener('click', act);
    return node;
  };
  const svg = (className, viewBox, inside) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    node.setAttribute('class', className);
    node.setAttribute('viewBox', viewBox);
    node.setAttribute('aria-hidden', 'true');
    node.innerHTML = inside;
    return node;
  };
  const inOrder = values => fields.map(field => values?.[field] ?? 50);
  const smallSeal = (values, days) => svg('seal small', '-106 -106 212 212', sealShapes(inOrder(values), { years: Math.floor(days / YEAR) }));

  // The answer, or null when it can't be reached or read. A refusal has its status and nothing thrown.
  async function ask(path, options) {
    const answer = await fetch(API + path, options);
    return { ok: answer.ok, status: answer.status, value: answer.status === 204 ? null : await answer.json().catch(() => null) };
  }
  const post = (path, body = {}) => ask(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    .catch(() => ({ ok: false, status: 0, value: null }));

  const views = { main, how, term, mine };
  views[page.dataset.view]();

  function main() {
    const find = document.querySelector('#chamber-country');
    const chamber = page.querySelector('.chamber-seats');
    const chosenMark = page.querySelector('.chamber-chosen');
    const card = document.querySelector('#chamber-seat');
    const soon = card.firstElementChild;
    const heart = document.querySelector('#chamber-seal');
    const vote = document.querySelector('#chamber-vote');
    const questions = [...document.querySelectorAll('.measure-question')];
    const reset = document.querySelector('#measure-reset');
    const tools = document.querySelector('#terms-tools');
    const status = document.querySelector('#terms-status');
    const list = document.querySelector('#terms-list');
    const places = [...chamber.querySelectorAll('[data-seat]')].map(node => ({ node, code: node.dataset.seat, x: Number(node.getAttribute('cx')), y: Number(node.getAttribute('cy')) }));
    let seats = {}, chosen = '', shown = '', asked = 0, wait = 0;

    // Each question gives both of its fields 5 parts in the middle, and takes from one towards the other's end.
    const weights = () => Object.fromEntries(questions.flatMap(question => {
      const { first, second } = question.dataset;
      const lean = Number(question.querySelector('[type=range]').value), skipped = question.querySelector('[type=checkbox]').checked;
      return [[first, skipped ? 0 : Math.min(5, 5 - lean)], [second, skipped ? 0 : Math.min(5, 5 + lean)]];
    }));
    const overall = (values, parts) => {
      const all = fields.reduce((sum, field) => sum + parts[field], 0);
      return 50 + fields.reduce((sum, field) => sum + ((values[field] ?? 50) - 50) * parts[field], 0) / all;
    };

    function readAddress() {
      const query = new URLSearchParams(location.search);
      const part = field => { const value = Number(query.get(field) ?? 5); return Number.isInteger(value) && value >= 0 && value <= 5 ? value : 5; };
      for (const question of questions) {
        const first = part(question.dataset.first), second = part(question.dataset.second);
        question.querySelector('[type=checkbox]').checked = !first && !second;
        question.querySelector('[type=range]').value = first || second ? second - first : 0;
      }
      for (const select of tools.elements) if ([...select.options].some(option => option.value === query.get(select.name))) select.value = query.get(select.name);
    }

    function writeAddress() {
      const query = new URLSearchParams();
      for (const [field, part] of Object.entries(weights())) if (part !== 5) query.set(field, part);
      for (const select of tools.elements) if (select.value && select.value !== '0') query.set(select.name, select.value);
      history.replaceState(null, '', location.pathname + (query.size ? `?${query}` : '') + location.hash);
    }

    function describeQuestions() {
      const answered = questions.filter(question => !question.querySelector('[type=checkbox]').checked);
      for (const question of questions) {
        const range = question.querySelector('[type=range]'), skip = question.querySelector('[type=checkbox]');
        const lean = Number(range.value), field = t(`fields.${lean < 0 ? question.dataset.first : question.dataset.second}`);
        range.disabled = skip.checked;
        // One question has to be left.
        skip.disabled = answered.length === 1 && answered[0] === question;
        range.style.setProperty('--from', `${50 + Math.min(0, lean) * 10}%`);
        range.style.setProperty('--to', `${50 + Math.max(0, lean) * 10}%`);
        range.setAttribute('aria-valuetext', lean ? t(Math.abs(lean) === 5 ? 'measure.only' : 'measure.more', { field }) : t('measure.both'));
      }
      reset.hidden = Object.values(weights()).every(part => part === 5);
    }

    function colour() {
      const parts = weights();
      let better = 0, worse = 0;
      for (const { node, code } of places) {
        const seat = seats[code], value = seat ? overall(seat.fields, parts) : 50;
        node.classList.toggle('led', Boolean(seat));
        node.classList.toggle('better', Boolean(seat) && value >= 50);
        node.classList.toggle('worse', value < 50);
        node.setAttribute('fill-opacity', seat ? (.4 + .6 * Math.min(1, Math.abs(value - 50) / 22)).toFixed(2) : 0);
        if (seat) value < 50 ? worse++ : better++;
      }
      const empty = places.length - better - worse;
      vote.replaceChildren(...(better + worse ? [el('strong', 'better', counted('app.vote.better', better)), ', ', el('strong', 'worse', counted('app.vote.worse', worse)), ', '] : []),
        counted('app.vote.empty', empty));
    }

    function show(code) {
      if (code === shown) return;
      shown = code;
      const seat = seats[code], place = places.find(entry => entry.code === code);
      chosenMark.setAttribute('cx', place?.x ?? -50);
      chosenMark.setAttribute('cy', place?.y ?? -50);
      heart.innerHTML = sealShapes(inOrder(seat?.fields), { years: Math.floor((seat?.days || 0) / YEAR), fine: true });
      if (!code) return card.replaceChildren(soon);
      const here = button(t('app.seat.list'), () => {
        tools.elements.country.value = code;
        loadTerms();
        document.querySelector('#terms').scrollIntoView();
      });
      card.replaceChildren(el('h2', '', country(code)), ...(seat
        ? [el('p', '', t('app.led', { name: seat.name, time: time(seat.days) }), ' ', el('span', 'chamber-terms', counted('app.seat.terms', seat.terms))),
          el('p', 'actions', link(t('app.seat.open'), `${location.pathname}term/#${seat.id}`, 'button'), seat.terms > 1 && here)]
        : [el('p', '', t('app.seat.empty'))]));
    }

    function choose(code) {
      chosen = code;
      find.value = code;
      show(code);
    }

    const nearest = event => {
      const at = new DOMPoint(event.clientX, event.clientY).matrixTransform(chamber.getScreenCTM().inverse());
      const [seat, distance] = places.map(place => [place, Math.hypot(place.x - at.x, place.y - at.y)]).sort((a, b) => a[1] - b[1])[0];
      return distance < 40 ? seat.code : '';
    };
    chamber.addEventListener('pointermove', event => { if (event.pointerType === 'mouse') show(nearest(event) || chosen); });
    chamber.addEventListener('pointerleave', () => show(chosen));
    chamber.addEventListener('click', event => { const code = nearest(event); if (code) choose(code); });
    find.addEventListener('change', () => choose(find.value));

    function row(entry, n) {
      const bar = el('span', entry.overall < 50 ? 'term-bar worse' : 'term-bar better', el('span'));
      bar.firstChild.style.width = `${Math.min(50, Math.abs(entry.overall - 50) * 1.6)}%`;
      const item = el('li', '', el('span', 'term-place', number(n + 1)), smallSeal(entry.fields, entry.days),
        el('div', 'term-who', link(entry.name, `${location.pathname}term/#${entry.id}`), el('span', '', `${country(entry.country)}, ${time(entry.days)}, ${t(`app.play.${entry.play}`)}`)),
        bar, el('strong', 'term-overall', number(entry.overall, { minimumFractionDigits: 1, maximumFractionDigits: 1 })));
      item.dataset.term = entry.id;
      item.addEventListener('pointerenter', event => { if (event.pointerType === 'mouse') chosenMarkAt(entry.country); });
      item.addEventListener('pointerleave', () => chosenMarkAt(shown));
      return item;
    }
    const chosenMarkAt = code => {
      const place = places.find(entry => entry.code === code);
      chosenMark.setAttribute('cx', place?.x ?? -50);
      chosenMark.setAttribute('cy', place?.y ?? -50);
    };

    // Rows that are still there slide to their new place, so it shows what an answer changed.
    function drawTerms(terms) {
      const before = new Map([...list.children].map(item => [item.dataset.term, item.getBoundingClientRect().top]));
      list.replaceChildren(...terms.map(row));
      status.textContent = terms.length ? '' : t('app.none');
      if (calm.matches) return;
      for (const item of list.children) {
        const from = before.get(item.dataset.term), move = from == null ? 0 : from - item.getBoundingClientRect().top;
        if (move) item.animate([{ transform: `translateY(${move}px)` }, { transform: 'none' }], { duration: 420, easing: 'cubic-bezier(.2,.8,.2,1)' });
      }
    }

    async function loadTerms() {
      writeAddress();
      const turn = ++asked;
      const query = new URLSearchParams(weights());
      for (const select of tools.elements) if (select.value) query.set(select.name, select.value);
      const answer = await ask(`/games/gps5/terms?${query}`).catch(() => null);
      if (turn !== asked) return;
      if (answer?.ok) return drawTerms(answer.value.terms);
      list.replaceChildren();
      status.replaceChildren(t('app.failed'), ' ', button(t('app.retry'), loadTerms));
    }

    async function load() {
      const answer = await ask('/games/gps5').catch(() => null);
      if (!answer?.ok) return card.replaceChildren(el('p', '', t('app.failed')), el('p', 'actions', button(t('app.retry'), load)));
      seats = answer.value.seats;
      card.replaceChildren(soon);
      colour();
      const { totals } = answer.value, parts = weights();
      if (totals) page.querySelector('.chamber-key').before(el('p', 'chamber-totals', t('app.totals', { terms: number(totals.terms), years: number(Math.floor(totals.days / YEAR)) })));
      const first = Object.keys(seats).sort((a, b) => overall(seats[b].fields, parts) - overall(seats[a].fields, parts))[0];
      // Until somebody shows a term there is nothing to weigh or to list.
      if (!first) return;
      for (const id of ['measure', 'terms']) document.getElementById(id).hidden = false;
      if (!chosen) choose(first);
      loadTerms();
    }

    function answered() {
      describeQuestions();
      colour();
      clearTimeout(wait);
      wait = setTimeout(loadTerms, 180);
    }

    const option = (label, value) => new Option(label, value);
    tools.elements.country.append(...[...find.options].slice(1).map(entry => entry.cloneNode(true)));
    tools.elements.mark.append(option(t('app.mark.0'), '0'), ...marks.map(mark => option(mark < 365 ? t('app.mark.days', { count: number(mark) }) : counted('app.mark.years', Math.round(mark / YEAR)), mark)));
    tools.elements.play.append(option(t('app.play.all'), ''), ...['straight', 'open', 'sandbox'].map(play => option(t(`app.play.${play}`), play)));
    tools.addEventListener('change', loadTerms);
    tools.addEventListener('submit', event => event.preventDefault());
    document.querySelector('#measure-questions').addEventListener('input', answered);
    reset.addEventListener('click', () => {
      for (const question of questions) {
        question.querySelector('[type=range]').value = 0;
        question.querySelector('[type=checkbox]').checked = false;
      }
      answered();
    });
    find.value = '';
    readAddress();
    describeQuestions();
    load();
    if (!calm.matches) {
      for (const { node, x } of places) node.style.animationDelay = `${Math.round(x * .7)}ms`;
      chamber.classList.add('arriving');
    }
  }

  function how() {
    const shapes = page.querySelector('#seal-try .seal-shapes');
    const sliders = [...page.querySelectorAll('#seal-try input')];
    page.querySelector('#seal-try').addEventListener('input', event => {
      event.target.nextElementSibling.textContent = number(event.target.value);
      const values = Object.fromEntries(sliders.filter(slider => slider.dataset.field).map(slider => [slider.dataset.field, Number(slider.value)]));
      shapes.innerHTML = sealShapes(inOrder(values), { years: Number(sliders.at(-1).value), fine: true });
    });
  }

  function status(message, ...more) {
    document.querySelector('#assembly-status').replaceChildren(message, ...more);
  }

  // A figure in its own unit.
  function amount(name, value) {
    if (value == null) return '–';
    switch (figures[name].unit) {
      case 'percent': return number(value, { style: 'percent', maximumFractionDigits: 1 });
      case 'dollars': return number(value, { style: 'currency', currency: 'USD', currencyDisplay: 'narrowSymbol', maximumFractionDigits: 0 });
      case 'years': return number(value, { style: 'unit', unit: 'year', unitDisplay: 'long', maximumFractionDigits: 1 });
      case 'area': return `${number(value, { maximumFractionDigits: 0 })} km²`;
      case 'tonnes': return `${number(value, { maximumFractionDigits: 1 })} t`;
      case 'relation': return number(value, { maximumFractionDigits: 2, signDisplay: 'exceptZero' });
      default: return number(value, { maximumFractionDigits: 1 });
    }
  }

  function term() {
    const title = document.querySelector('#assembly-title'), lede = document.querySelector('#assembly-lede');
    const place = document.querySelector('#assembly-body');
    let frame = 0;

    async function load() {
      cancelAnimationFrame(frame);
      const id = location.hash.slice(1);
      place.replaceChildren();
      if (!TERM_ID.test(id)) return status(t('app.term.wrong'));
      status(t('app.loading'));
      const answer = await ask(`/terms/${id}`).catch(() => null);
      if (!answer || answer.status >= 500) return status(t('app.failed'), ' ', button(t('app.retry'), load));
      if (!answer.ok) return status(t('app.term.missing'));
      status('');
      draw(answer.value);
    }

    function draw(found) {
      const { readings, events } = found, last = readings.length - 1;
      title.textContent = country(found.country);
      document.title = `${title.textContent}, ${found.name} | Modstoke`;
      lede.textContent = t('app.term.leader', { name: found.name });

      const facts = el('ul', 'term-facts', ...[
        `${date(found.began, 0)} – ${date(found.began, found.days)}`, time(found.days), t(`app.ended.${found.ended ?? 'none'}`), t(`app.play.${found.play}`),
        found.rewinds > 0 && counted('app.term.rewinds', found.rewinds), t('app.term.edition', { edition: found.edition }),
      ].filter(Boolean).map(fact => el('li', '', fact)));

      const big = svg('seal', '-190 -128 380 256', '<g></g><g class="seal-labels"></g>');
      const [shapes, labels] = big.children;
      fields.forEach((field, n) => {
        const angle = Math.PI * 2 * n / fields.length, x = 112 * Math.sin(angle);
        const label = document.createElementNS(big.namespaceURI, 'text');
        label.setAttribute('x', x.toFixed(1));
        label.setAttribute('y', (4 - 114 * Math.cos(angle)).toFixed(1));
        label.setAttribute('text-anchor', Math.abs(x) < 1 ? 'middle' : x > 0 ? 'start' : 'end');
        label.textContent = t(`fields.${field}`);
        labels.append(label);
      });

      const when = el('p', 'term-when');
      const scrub = el('input');
      Object.assign(scrub, { type: 'range', min: 0, max: last, step: 'any', value: last });
      scrub.setAttribute('aria-label', t('app.term.scrub'));
      const play = button(t('app.term.play'), () => (frame ? stop() : run()), false);
      const across = day => `${100 * day / Math.max(1, found.days)}%`;
      const ticks = el('div', 'term-ticks', ...events.map(event => { const tick = Object.assign(el('span'), { title: t(`app.events.${event.kind}`) }); tick.style.insetInlineStart = across(event.day); return tick; }));

      const lines = {};
      const half = fields.length / 2;
      const fieldBox = field => {
        const measured = readings.filter(reading => reading.fields[field] != null);
        const value = el('strong');
        const box = el('section', 'term-field', el('h3', '', t(`fields.${field}`), ' ', value));
        if (!measured.length) return box.append(el('p', '', t('app.term.unmeasured'))), box;
        const path = measured.map(({ day, fields: at }) => `${(100 * day / Math.max(1, found.days)).toFixed(2)},${(40 - .4 * at[field]).toFixed(2)}`).join(' ');
        const chart = svg('term-line', '0 0 100 40', `<path class="found" d="M0 20H100"/><polyline points="${path}"/><path class="now" d="M0 0V40"/>`);
        chart.setAttribute('preserveAspectRatio', 'none');
        const rows = groups[field].filter(name => readings[0].figures[name] != null).map(name => [name, el('dd')]);
        box.append(chart, el('dl', '', ...rows.map(([name, cell]) => el('div', '', el('dt', '', t(`figures.${name}`)), cell))));
        lines[field] = { value, rows, now: chart.lastElementChild, box };
        return box;
      };
      const boxes = el('div', 'term-fields', ...fields.slice(0, half).flatMap((field, n) => [fieldBox(field), fieldBox(fields[n + half])]));

      // at is a place between two readings, so playing a term runs smoothly.
      function show(at) {
        const from = readings[Math.floor(at)], to = readings[Math.ceil(at)], part = at - Math.floor(at);
        const day = Math.round(from.day + (to.day - from.day) * part);
        const near = part < .5 ? from : to;
        const now = Object.fromEntries(fields.map(field => [field, (from.fields[field] ?? 50) * (1 - part) + (to.fields[field] ?? 50) * part]));
        shapes.innerHTML = sealShapes(inOrder(now), { years: Math.floor(day / YEAR), fine: true });
        when.replaceChildren(el('strong', '', date(found.began, day)), ' ', t('app.term.day', { day: number(day) }));
        scrub.setAttribute('aria-valuetext', date(found.began, day));
        for (const [field, line] of Object.entries(lines)) {
          line.value.textContent = points(now[field]);
          line.box.classList.toggle('worse', now[field] < 49.5);
          line.box.classList.toggle('better', now[field] > 50.5);
          line.now.setAttribute('transform', `translate(${100 * day / Math.max(1, found.days)} 0)`);
          for (const [name, cell] of line.rows) cell.replaceChildren(el('span', '', amount(name, readings[0].figures[name])), ' → ', el('strong', '', amount(name, near.figures[name])));
        }
      }
      function stop() {
        cancelAnimationFrame(frame);
        frame = 0;
        play.textContent = t('app.term.play');
      }
      function run() {
        const start = Number(scrub.value) >= last ? 0 : Number(scrub.value), length = Math.min(12000, 1500 + last * 90) * (1 - start / last);
        let began;
        play.textContent = t('app.term.pause');
        frame = requestAnimationFrame(function next(now) {
          began ??= now;
          const at = Math.min(last, start + (last - start) * (now - began) / length);
          scrub.value = at;
          show(at);
          if (at >= last) stop();
          else frame = requestAnimationFrame(next);
        });
      }
      const go = at => { stop(); scrub.value = at; show(at); };
      scrub.addEventListener('input', () => { stop(); show(Number(scrub.value)); });

      const happened = events.map(event => {
        const name = t(`app.events.${event.kind}`);
        const next = readings.findIndex(reading => reading.day >= event.day);
        return el('li', '', button(event.country ? t('app.events.with', { event: name, country: country(event.country) }) : name, () => go(next < 0 ? last : next)), ' ', el('span', '', date(found.began, event.day)));
      });
      const mods = Object.entries(found.mods);
      place.replaceChildren(...[
        found.mine && el('p', 'aside-note', t('app.term.mine')), facts,
        el('div', 'term-stage', big, el('div', 'term-control', when, last > 0 && el('div', 'term-scrub', scrub, ticks), last > 0 && play)),
        boxes,
        happened.length && el('section', 'term-events', el('h2', '', t('app.term.events')), el('ol', '', ...happened)),
        found.others.length && el('section', 'term-others', el('h2', '', t('app.term.others')), el('ul', '', ...found.others.map(other => el('li', '', link(`${country(other.country)}, ${other.name}`, `#${other.id}`))))),
        mods.length && el('p', 'term-mods', `${t('app.term.mods')}: ${mods.map(([name, version]) => `${name} ${version}`).join(', ')}`),
      ].filter(Boolean));
      show(last);
    }
    addEventListener('hashchange', load);
    load();
  }

  function mine() {
    const place = document.querySelector('#assembly-body');
    const word = (key, values) => t(`app.mine.${key}`, values);
    const wrong = answer => (answer.status === 429 ? word('tooMany') : word('other'));

    async function load() {
      status(t('app.loading'));
      const answer = await ask('/me').catch(() => null);
      if (answer?.ok) { status(''); return draw(answer.value); }
      if (answer?.status !== 401) { place.replaceChildren(); return status(t('app.failed'), ' ', button(t('app.retry'), load)); }
      status('');
      signIn();
    }

    function signIn() {
      const code = el('input');
      Object.assign(code, { type: 'text', id: 'mine-code', autocomplete: 'off', autocapitalize: 'characters', spellcheck: false, required: true, maxLength: 40 });
      const label = Object.assign(el('label', '', word('code')), { htmlFor: code.id });
      const form = el('form', 'mine-form', el('p', '', word('signIn')), label, code, el('button', 'button', word('open')));
      form.addEventListener('submit', async event => {
        event.preventDefault();
        const answer = await post('/sign-in', { code: code.value });
        if (answer.ok) return load();
        status(answer.status === 403 ? word('wrongCode') : wrong(answer));
        code.focus();
      });
      place.replaceChildren(el('section', 'mine-box', form));
    }

    // Asks in place before something is deleted: the question takes the button's position.
    function asking(label, question, yes, act) {
      const holder = el('div', 'mine-ask');
      const closed = () => { holder.replaceChildren(button(label, open)); holder.firstChild.focus(); };
      const open = () => {
        const no = button(word('eraseNo'), closed);
        holder.replaceChildren(el('p', '', question), el('div', 'actions', button(yes, act, false), no));
        no.focus();
      };
      holder.append(button(label, open));
      return holder;
    }

    function draw(me) {
      const change = async body => {
        const answer = await post('/me', body);
        if (answer.ok) { status(word('saved')); draw(answer.value); return true; }
        if (answer.status === 401) load();
        else status(answer.status === 409 ? word('nameTaken') : answer.status === 400 ? word('nameWrong') : wrong(answer));
        return false;
      };

      const terms = me.terms.map(entry => el('li', '', smallSeal(entry.fields, entry.days),
        el('div', 'term-who', link(country(entry.country), `${page.dataset.term}#${entry.id}`), el('span', '', `${time(entry.days)}, ${t(`app.ended.${entry.ended ?? 'none'}`)}, ${t(`app.play.${entry.play}`)}`)),
        asking(word('deleteTerm'), word('deleteTermAsk'), word('deleteTermYes'), async () => {
          const answer = await post(`/terms/${entry.id}/delete`);
          answer.ok ? load() : status(wrong(answer));
        })));

      const switches = ['keep', 'public', 'counted'].map(what => {
        const box = el('input');
        Object.assign(box, { type: 'checkbox', id: `mine-${what}`, checked: me[what] });
        box.setAttribute('role', 'switch');
        box.setAttribute('aria-describedby', `mine-${what}-note`);
        box.addEventListener('change', async () => { if (await change({ [what]: box.checked })) document.getElementById(box.id).focus(); else box.checked = !box.checked; });
        const note = Object.assign(el('p', '', word(`${what}Note`)), { id: `mine-${what}-note` });
        return el('li', '', box, el('div', '', Object.assign(el('label', '', word(what)), { htmlFor: box.id }), note));
      });

      const name = Object.assign(el('input'), { type: 'text', id: 'mine-name', value: me.name, maxLength: 24, required: true, autocomplete: 'off', spellcheck: false });
      const naming = el('form', 'mine-form', Object.assign(el('label', '', word('name')), { htmlFor: name.id }), name, el('p', '', word('nameNote')), el('button', 'button button-quiet', word('save')));
      naming.addEventListener('submit', event => { event.preventDefault(); change({ name: name.value }); });

      // A code or key takes the place of the button that asked for it.
      const making = (label, path, shown) => {
        const holder = el('div', 'mine-code');
        holder.append(button(label, async () => {
          const answer = await post(path);
          if (answer.ok) holder.replaceChildren(...shown(answer.value));
          else if (answer.status === 401) load();
          else status(wrong(answer));
        }));
        return holder;
      };

      const save = async () => {
        const answer = await ask('/me/export').catch(() => null);
        if (!answer?.ok) return status(word('other'));
        const file = URL.createObjectURL(new Blob([JSON.stringify(answer.value, null, 2)], { type: 'application/json' }));
        Object.assign(document.createElement('a'), { href: file, download: 'modstoke-record.json' }).click();
        setTimeout(() => URL.revokeObjectURL(file), 1000);
      };

      place.replaceChildren(...[
        me.hidden && el('p', 'aside-note', word('hidden')),
        el('section', 'mine-box', el('h2', '', word('terms')), terms.length ? el('ul', 'mine-terms', ...terms) : el('p', '', word('noTerms'))),
        el('section', 'mine-box', el('h2', '', word('choices')), el('ul', 'mine-switches', ...switches), el('p', 'mine-same', word('same')), naming),
        el('section', 'mine-box', el('h2', '', word('devices')),
          making(word('getCode'), '/me/link', made => [el('p', 'mono mine-shown', made.code), el('p', '', word('devicesNote', { minutes: number(made.minutes) }))]),
          el('h2', '', word('recovery')), el('p', '', word('recoveryNote'), ' ', me.recovery && word('recoveryMade')),
          making(word('makeKey'), '/me/recovery', made => [el('p', 'mono mine-shown', made.key)])),
        el('section', 'mine-box', el('h2', '', word('data')),
          el('div', 'actions', button(word('export'), save), button(word('signOut'), async () => { await post('/sign-out'); load(); })),
          asking(word('erase'), word('eraseAsk'), word('eraseYes'), async () => {
            const answer = await post('/me/erase');
            if (!answer.ok) return status(wrong(answer));
            place.replaceChildren();
            status(word('erased'));
          })),
      ].filter(Boolean));
    }
    load();
  }
})();
