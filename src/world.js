// The map on /gps5/world/. Its data is src/assets/world/gps5.json, which scripts/art/world.py makes.
(() => {
  const section = document.getElementById('world');
  if (!section) return;

  const stage = section.querySelector('.world-stage');
  const canvas = stage.querySelector('canvas');
  const context = canvas.getContext('2d');
  const tip = stage.querySelector('.world-tip');
  const panel = section.querySelector('.world-panel');
  const picker = panel.querySelector('select');
  const about = panel.querySelector('.world-country');
  const calm = matchMedia('(prefers-reduced-motion: reduce)');

  const lang = document.documentElement.lang || undefined;
  const text = JSON.parse(document.getElementById('site-text')?.textContent || '{}');
  const number = value => new Intl.NumberFormat(lang).format(value);
  const fill = (template, values) => template.replace(/\{(\w+)\}/g, (all, name) => values?.[name] ?? all);
  const t = (key, values) => fill(text[`world.app.${key}`], values);
  const names = Object.fromEntries([...picker.options].filter(option => option.value).map(option => [option.value, option.textContent]));

  const KINDS = ['air', 'land', 'naval', 'airport'], AIRPORT = 3;
  const COLOURS = { land: '#1b2634', coast: '#2c3d52', roads: '#4d8fd1', bases: '#ffab5e', airports: '#c7a4ff' };
  const NORTH = -1.3, SOUTH = 1.12, EDGE = 2.62; // where the map ends, as projected
  const USUAL = 210, CLOSEST = 19000; // pixels a unit: the world on a desktop, and as close as it goes

  const el = (tag, className, ...children) => {
    const node = document.createElement(tag);
    if (className) node.className = className;
    node.append(...children.filter(Boolean));
    return node;
  };
  const button = (code, ...children) => {
    const node = el('button', '', ...children);
    node.type = 'button';
    node.addEventListener('click', () => choose(code));
    return node;
  };

  // Equal Earth: every country as large as it is next to the others.
  function project(lon, lat) {
    const [a1, a2, a3, a4] = [1.340264, -0.081106, 0.000893, 0.003796];
    const p = Math.asin(Math.sqrt(3) / 2 * Math.sin(lat * Math.PI / 180)), q = p ** 6;
    const x = 2 * Math.sqrt(3) * lon * Math.PI / 180 * Math.cos(p) / (3 * (9 * a4 * q * p * p + 7 * a3 * q + 3 * a2 * p * p + a1));
    return [x, -(a4 * q * p ** 3 + a3 * q * p + a2 * p ** 3 + a1 * p)];
  }

  // Each point after a line's first is stored as the step from the one before.
  function outline(lines, scale, close) {
    const path = new Path2D();
    for (const line of lines) {
      let lon = 0, lat = 0;
      for (let n = 0; n < line.length; n += 2) {
        lon += line[n]; lat += line[n + 1];
        const [x, y] = project(lon / scale, lat / scale);
        if (n) path.lineTo(x, y); else path.moveTo(x, y);
      }
      if (close) path.closePath();
    }
    return path;
  }

  let map, width = 0, height = 0, view = null, chosen = '', pointed = null, lit = 0, moving = 0, waiting = 0;
  const shown = { cities: true, bases: true, airports: true, roads: true };

  function read(data) {
    const cities = [], sites = [];
    for (const [code, country] of Object.entries(data.countries)) {
      for (const [lon, lat, people, name] of country.cities) cities.push({ code, lon, people, name, at: project(lon / 100, lat / 100), layer: 'cities' });
      for (const [lon, lat, kind, owner] of country.bases) sites.push({ code, lon, kind, owner, at: project(lon / 100, lat / 100), layer: kind === AIRPORT ? 'airports' : 'bases' });
    }
    cities.sort((a, b) => b.people - a.people);
    return { countries: data.countries, real: new Set(data.realRoads), cities, sites, land: outline(data.land, 20, true), roads: outline(data.roads, 50, false) };
  }

  const glow = (() => {
    const size = 64, sprite = Object.assign(document.createElement('canvas'), { width: size, height: size });
    const paint = sprite.getContext('2d'), shade = paint.createRadialGradient(32, 32, 0, 32, 32, 32);
    [[0, '#fff'], [0.16, '#f2faff'], [0.24, 'rgb(150 205 255 / .5)'], [0.5, 'rgb(90 160 235 / .14)'], [1, 'rgb(90 160 235 / 0)']].forEach(stop => shade.addColorStop(...stop));
    paint.fillStyle = shade;
    paint.fillRect(0, 0, size, size);
    return sprite;
  })();

  const spot = ([x, y]) => [(x - view.x) * view.k + width / 2, (y - view.y) * view.k + height / 2];
  const closeness = () => view.k / USUAL;
  const radius = place => (place.layer === 'cities' ? 1 + Math.sqrt(Math.min(place.people, 6000)) / 26 : 2) * Math.min(2.4, closeness() ** 0.3);
  // Night falls from the east when the map opens.
  const light = place => Math.max(0, Math.min(1, (lit * 1.25 - (18000 - place.lon) / 36000) * 5));
  const its = place => !chosen || place.code === chosen || place.owner === chosen;

  function mark({ kind, layer }, x, y, r) {
    context.beginPath();
    if (layer === 'airports') {
      context.moveTo(x - r, y); context.lineTo(x + r, y); context.moveTo(x, y - r); context.lineTo(x, y + r);
      context.stroke();
    } else {
      context.moveTo(x, y - r * 1.25); context.lineTo(x + r * 1.25, y); context.lineTo(x, y + r * 1.25); context.lineTo(x - r * 1.25, y);
      context.fill();
    }
  }

  function draw() {
    waiting = 0;
    const dense = canvas.width / width;
    context.setTransform(dense, 0, 0, dense, 0, 0);
    context.clearRect(0, 0, width, height);

    const zoom = dense * view.k;
    context.setTransform(zoom, 0, 0, zoom, dense * (width / 2 - view.x * view.k), dense * (height / 2 - view.y * view.k));
    context.lineJoin = 'round';
    context.fillStyle = COLOURS.land;
    context.fill(map.land);
    context.strokeStyle = COLOURS.coast;
    context.lineWidth = 0.8 / view.k;
    context.stroke(map.land);
    if (shown.roads) {
      context.globalAlpha = lit * 0.85;
      context.strokeStyle = COLOURS.roads;
      context.lineWidth = Math.min(2.4, 0.9 * closeness() ** 0.3) / view.k;
      context.stroke(map.roads);
    }
    context.setTransform(dense, 0, 0, dense, 0, 0);

    const near = ([x, y]) => x > -20 && y > -20 && x < width + 20 && y < height + 20;
    context.fillStyle = COLOURS.bases;
    context.strokeStyle = COLOURS.airports;
    context.lineWidth = 1.4;
    for (const place of map.sites) {
      const at = spot(place.at);
      if (!shown[place.layer] || !near(at)) continue;
      context.globalAlpha = light(place) * (its(place) ? 0.95 : 0.16);
      mark(place, ...at, radius(place));
    }
    if (shown.cities) {
      context.globalCompositeOperation = 'lighter';
      for (const place of map.cities) {
        const at = spot(place.at);
        if (!near(at)) continue;
        const r = radius(place) * Math.min(4, 2.9 * closeness() ** 0.25);
        context.globalAlpha = light(place) * (its(place) ? 0.95 : 0.16);
        context.drawImage(glow, at[0] - r, at[1] - r, r * 2, r * 2);
      }
      context.globalCompositeOperation = 'source-over';
    }
    context.globalAlpha = 1;
    if (chosen && shown.bases) reach();
    if (shown.cities && lit === 1 && (chosen || closeness() > 3)) label(near);
    if (pointed) ring(spot(pointed.at));
  }

  // Lines from a country to its bases in others.
  function reach() {
    const own = map.cities.filter(place => place.code === chosen);
    if (!own.length) return;
    const middle = axis => own.map(place => place.at[axis]).sort((a, b) => a - b)[own.length >> 1];
    const from = spot([middle(0), middle(1)]);
    context.strokeStyle = COLOURS.bases;
    context.lineWidth = 1.2;
    context.globalAlpha = 0.7;
    for (const { at } of map.sites.filter(place => place.owner === chosen)) {
      const to = spot(at), far = Math.hypot(to[0] - from[0], to[1] - from[1]);
      context.beginPath();
      context.moveTo(...from);
      context.quadraticCurveTo((from[0] + to[0]) / 2, (from[1] + to[1]) / 2 - far * 0.22, ...to);
      context.stroke();
    }
    context.globalAlpha = 1;
  }

  // Names from the largest city down, wherever one still fits.
  function label(near) {
    const taken = [];
    context.font = '500 12px Roboto, "Segoe UI", Arial, sans-serif';
    context.textBaseline = 'middle';
    context.lineWidth = 3;
    context.strokeStyle = 'rgb(10 13 18 / .85)';
    context.fillStyle = '#dfe7f1';
    for (const place of map.cities) {
      if (taken.length >= 70) break;
      if (chosen && place.code !== chosen) continue;
      const at = spot(place.at);
      if (!near(at)) continue;
      const x = at[0] + radius(place) + 5, y = at[1], end = x + context.measureText(place.name).width;
      if (end > width || taken.some(box => x < box[2] + 8 && end > box[0] - 8 && Math.abs(y - box[1]) < 15)) continue;
      taken.push([x, y, end]);
      context.strokeText(place.name, x, y);
      context.fillText(place.name, x, y);
    }
  }

  function ring([x, y]) {
    context.strokeStyle = '#fff';
    context.lineWidth = 1.5;
    context.beginPath();
    context.arc(x, y, radius(pointed) + 5, 0, Math.PI * 2);
    context.stroke();
  }

  const redraw = () => { waiting ||= requestAnimationFrame(draw); };

  function held({ x, y, k }) {
    const scale = Math.max(whole().k, Math.min(CLOSEST, k));
    return { x: Math.max(-EDGE, Math.min(EDGE, x)), y: Math.max(NORTH, Math.min(SOUTH, y)), k: scale };
  }

  // The panel lies on the map where there is room for both.
  const covered = () => (getComputedStyle(panel).position === 'absolute' ? panel.offsetWidth + 24 : 0);

  function framed(left, top, right, bottom, most = Infinity) {
    const side = covered(), margin = Math.min(60, width * 0.08);
    const k = Math.min(most, (width - side - 2 * margin) / (right - left), (height - 2 * margin) / (bottom - top));
    return { x: (left + right) / 2 + side / 2 / k, y: (top + bottom) / 2, k };
  }

  const whole = () => {
    const side = covered(), k = Math.min((width - side - 24) / (EDGE * 2), (height - 40) / (SOUTH - NORTH));
    return { x: side / 2 / k - 0.02, y: (NORTH + SOUTH) / 2, k };
  };

  // A phone starts closer in: the whole world is a narrow strip there.
  const first = () => {
    const all = whole();
    return width < 640 ? { x: 0.35, y: -0.35, k: Math.max(all.k, height / 1.75) } : all;
  };

  function go(to, time = 700) {
    cancelAnimationFrame(moving);
    const from = view, target = held(to), began = performance.now();
    canvas.style.touchAction = target.k > first().k * 1.05 ? 'none' : 'pan-y';
    if (calm.matches || !time) { view = target; redraw(); return; }
    const step = now => {
      const part = Math.min(1, (now - began) / time), ease = part < 0.5 ? 4 * part ** 3 : 1 - (2 - 2 * part) ** 3 / 2;
      const k = from.k * (target.k / from.k) ** ease;
      // Moves with the zoom, so the target stays in the picture.
      const way = Math.abs(target.k - from.k) < 1e-6 ? ease : (1 / from.k - 1 / k) / (1 / from.k - 1 / target.k);
      view = { x: from.x + (target.x - from.x) * way, y: from.y + (target.y - from.y) * way, k };
      draw();
      if (part < 1) moving = requestAnimationFrame(step);
    };
    moving = requestAnimationFrame(step);
  }

  function zoomBy(factor, x = width / 2, y = height / 2, time = 220) {
    const k = held({ ...view, k: view.k * factor }).k;
    const at = [view.x + (x - width / 2) / view.k, view.y + (y - height / 2) / view.k];
    go({ x: at[0] - (x - width / 2) / k, y: at[1] - (y - height / 2) / k, k }, time);
  }

  // Leaves out the places far from the rest, such as Hawaii or Réunion.
  function around(code) {
    const points = [...map.cities, ...map.sites].filter(place => place.code === code).map(place => place.at);
    const ends = axis => {
      const sorted = points.map(at => at[axis]).sort((a, b) => a - b), part = share => sorted[Math.floor((sorted.length - 1) * share)];
      const far = points.length < 8 ? Infinity : 1.5 * (part(0.75) - part(0.25));
      const close = sorted.filter(value => value >= part(0.25) - far && value <= part(0.75) + far);
      return [close[0], close[close.length - 1]];
    };
    const [left, right] = ends(0), [top, bottom] = ends(1), least = 0.02;
    return framed(Math.min(left, right - least), Math.min(top, bottom - least), Math.max(right, left + least), Math.max(bottom, top + least), USUAL * 28);
  }

  const figure = (label, value) => el('div', '', el('dt', '', label), el('dd', '', value));
  const largest = (rows, most) => el('ol', 'world-bars', ...rows.map(([name, value, count, code]) => {
    const row = [el('span', '', name), el('span', 'mono', value)];
    const bar = Object.assign(el('i'), { ariaHidden: 'true' });
    bar.style.width = `${Math.max(2, count / most * 100)}%`;
    return el('li', '', code ? button(code, ...row, bar) : el('div', '', ...row, bar));
  }));

  function world() {
    const rows = Object.entries(map.countries).map(([code, { cities }]) => [names[code], number(cities.length), cities.length, code]).sort((a, b) => b[2] - a[2]).slice(0, 8);
    about.replaceChildren(
      el('dl', 'world-figures', figure(t('allCities'), number(map.cities.length)), figure(t('sites'), number(map.sites.length)), figure(t('countries'), number(Object.keys(map.countries).length))),
      el('h3', '', t('most')), largest(rows, rows[0][2]));
  }

  function country(code) {
    const { cities, bases, regions } = map.countries[code];
    const airports = bases.filter(base => base[2] === AIRPORT).length;
    const others = (key, list) => {
      const sums = new Map();
      for (const other of list) sums.set(other, (sums.get(other) ?? 0) + 1);
      const rows = [...sums].sort((a, b) => b[1] - a[1]).map(([other, count]) => el('li', '', button(other, el('span', '', names[other]), el('span', 'mono', number(count)))));
      return rows.length ? [el('h3', '', t(key)), el('ul', 'world-others', ...rows)] : [];
    };
    const back = button('', t('back'));
    back.className = 'text-link';
    about.replaceChildren(...[
      el('h2', '', names[code]),
      el('dl', 'world-figures', figure(t('cities'), number(cities.length)), figure(t('bases'), number(bases.length - airports)), figure(t('airports'), number(airports)), regions && figure(t('regions'), number(regions))),
      el('p', '', t(map.real.has(code) ? 'real' : 'game')),
      ...others('abroad', map.sites.filter(site => site.owner === code).map(site => site.code)),
      ...others('foreign', bases.filter(base => base[3]).map(base => base[3])),
      cities.length && el('h3', '', t('largest')),
      cities.length && largest(cities.slice(0, 6).map(([, , people, name]) => [name, number(people * 1000), people]), cities[0][2]),
      back,
    ].filter(Boolean));
  }

  function choose(code, time) {
    chosen = Object.hasOwn(map.countries, code) ? code : '';
    picker.value = chosen;
    point(null);
    if (chosen) country(chosen); else world();
    history.replaceState(null, '', chosen ? `#${chosen}` : location.pathname + location.search);
    go(chosen ? around(chosen) : first(), time);
  }

  function find(x, y, reach) {
    let best = null, least = reach;
    for (const place of [...map.sites, ...map.cities]) {
      if (!shown[place.layer]) continue;
      const at = spot(place.at), far = Math.hypot(at[0] - x, at[1] - y) - radius(place);
      if (far < least) { least = far; best = place; }
    }
    return best;
  }

  function point(place) {
    if (place === pointed) return;
    pointed = place;
    tip.hidden = !place;
    canvas.style.cursor = place ? 'pointer' : '';
    if (place) {
      tip.replaceChildren(el('strong', '', place.name ?? t(`kinds.${KINDS[place.kind]}`)), el('span', '', names[place.code]),
        ...[place.name && t('people', { count: number(place.people * 1000) }), place.owner && t('owner', { country: names[place.owner] })].filter(Boolean).map(line => el('span', '', line)));
      const [x, y] = spot(place.at), half = tip.offsetWidth / 2;
      tip.style.left = `${Math.max(half + 8, Math.min(width - half - 8, x))}px`;
      tip.style.top = `${y < 110 ? y + 14 : y - 14 - tip.offsetHeight}px`;
    }
    redraw();
  }

  const fingers = new Map();
  let dragged = false;
  const inside = event => { const box = canvas.getBoundingClientRect(); return [event.clientX - box.left, event.clientY - box.top]; };

  canvas.addEventListener('pointerdown', event => {
    if (event.button) return;
    if (!fingers.size) dragged = false;
    fingers.set(event.pointerId, inside(event));
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener('pointermove', event => {
    const at = inside(event), before = fingers.get(event.pointerId);
    if (!before) { if (event.pointerType === 'mouse') point(find(...at, 9)); return; }
    if (!dragged && Math.hypot(at[0] - before[0], at[1] - before[1]) < 4) return;
    dragged = true;
    point(null);
    if (fingers.size === 2) {
      const [, other] = [...fingers].find(([id]) => id !== event.pointerId);
      const apart = place => Math.hypot(place[0] - other[0], place[1] - other[1]);
      zoomBy(apart(at) / Math.max(1, apart(before)), other[0], other[1], 0);
    } else if (fingers.size === 1) {
      go({ x: view.x - (at[0] - before[0]) / view.k, y: view.y - (at[1] - before[1]) / view.k, k: view.k }, 0);
    }
    fingers.set(event.pointerId, at);
  });
  canvas.addEventListener('pointerup', event => {
    if (!fingers.delete(event.pointerId) || dragged || fingers.size) return;
    const place = find(...inside(event), event.pointerType === 'mouse' ? 9 : 22);
    if (place && place.code !== chosen) choose(place.code);
    else point(place);
  });
  canvas.addEventListener('pointercancel', event => fingers.delete(event.pointerId));
  canvas.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse' && !fingers.size) point(null); });
  canvas.addEventListener('dblclick', event => zoomBy(2.4, ...inside(event), 350));
  // A plain wheel scrolls the page past the map. A trackpad's pinch comes with ctrlKey set.
  canvas.addEventListener('wheel', event => {
    if (!event.ctrlKey && !event.metaKey) return;
    event.preventDefault();
    zoomBy(Math.exp(-event.deltaY * (event.deltaMode ? 0.05 : Math.abs(event.deltaY) < 40 ? 0.012 : 0.003)), ...inside(event), 0);
  }, { passive: false });
  canvas.addEventListener('keydown', event => {
    const step = 90 / view.k;
    const act = {
      ArrowLeft: () => go({ ...view, x: view.x - step }, 160), ArrowRight: () => go({ ...view, x: view.x + step }, 160),
      ArrowUp: () => go({ ...view, y: view.y - step }, 160), ArrowDown: () => go({ ...view, y: view.y + step }, 160),
      '+': () => zoomBy(1.6), '=': () => zoomBy(1.6), '-': () => zoomBy(1 / 1.6), 0: () => choose(''), Escape: () => choose(''),
    }[event.key];
    if (!act || event.ctrlKey || event.metaKey || event.altKey) return;
    event.preventDefault();
    act();
  });

  stage.querySelector('.world-zoom').addEventListener('click', event => {
    const act = event.target.closest('button')?.dataset.zoom;
    if (act === 'all') choose('');
    else if (act) zoomBy(act === 'in' ? 2 : 0.5);
  });
  section.querySelector('.world-layers').addEventListener('change', event => {
    shown[event.target.dataset.layer] = event.target.checked;
    point(null);
    redraw();
  });
  picker.addEventListener('change', () => choose(picker.value));
  addEventListener('hashchange', () => {
    const code = location.hash.slice(1);
    if (!map || !Object.hasOwn(map.countries, code)) return;
    choose(code);
    section.scrollIntoView({ block: 'start' });
  });

  function measure() {
    const dense = Math.min(2, devicePixelRatio || 1);
    [width, height] = [stage.clientWidth, stage.clientHeight];
    [canvas.width, canvas.height] = [Math.round(width * dense), Math.round(height * dense)];
  }

  function open() {
    const began = performance.now();
    const step = now => {
      lit = calm.matches ? 1 : Math.min(1, (now - began) / 1900);
      draw();
      if (lit < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  fetch(section.dataset.places).then(response => (response.ok ? response.json() : Promise.reject(new Error(`${response.status}`)))).then(data => {
    map = read(data);
    for (const part of [canvas, panel, ...section.querySelectorAll('.world-zoom, .world-layers')]) part.hidden = false;
    section.classList.add('world-ready');
    measure();
    view = first();
    choose(location.hash.slice(1), 0);
    new ResizeObserver(() => {
      if (stage.clientWidth === width && stage.clientHeight === height) return;
      measure();
      choose(chosen, 0);
    }).observe(stage);
    open();
  }).catch(error => console.error('The map did not load', error)); // the picture and the list stay
})();
