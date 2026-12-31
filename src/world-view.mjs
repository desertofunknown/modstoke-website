import { readFileSync } from 'node:fs';
import { countryName } from './assembly-view.mjs';

// The map of everything Real Places adds to GPS5. scripts/art/world.py makes its data from the released
// mod, world.js draws it, and the table under it has the same in words.
export const WORLD = '/gps5/world/';
export const worldFiles = ['world/gps5.json', 'world/gps5-1600.webp', 'world/gps5-1600.jpg', 'world/gps5-800.webp'];
export const worldText = path => (path === WORLD ? ['world.app.'] : []);

const AIRPORT = 3;
const places = JSON.parse(readFileSync(new URL('./assets/world/gps5.json', import.meta.url), 'utf8'));

const worldPicture = (files, i, sizes) => !files.includes('world/gps5-1600.webp') ? '' : `<picture><source type="image/webp" srcset="/assets/world/gps5-800.webp 800w, /assets/world/gps5-1600.webp 1600w" sizes="${sizes}"><img src="/assets/world/gps5-1600.jpg" width="1600" height="900" alt="${i.t('world.alt')}" loading="lazy" decoding="async"></picture>`;

function countries(i) {
  const names = new Intl.DisplayNames(i.code, { type: 'region' });
  return Object.entries(places.countries).map(([code, { cities, bases, regions }]) => ({
    code, regions, name: countryName(code, i, names), cities: cities.length,
    bases: bases.filter(base => base[2] !== AIRPORT).length,
    airports: bases.filter(base => base[2] === AIRPORT).length,
    roads: places.realRoads.includes(code),
  })).sort((a, b) => a.name.localeCompare(b.name, i.code));
}

export function worldTeaser(files, i) {
  return `<section class="wrap block world-teaser">
  <a class="world-teaser-map" href="${i.href(WORLD)}" tabindex="-1" aria-hidden="true">${worldPicture(files, i, '(max-width: 900px) 100vw, 760px')}</a>
  <div><p class="eyebrow">Real Places</p><h2>${i.t('world.teaser.title')}</h2><p>${i.t('world.teaser.body')}</p>
    <div class="actions"><a class="button" href="${i.href(WORLD)}">${i.t('world.teaser.link')}</a></div></div>
</section>`;
}

export function renderWorld(files, i, mod) {
  const t = (key, values) => i.t(`world.${key}`, values);
  const list = countries(i);
  const layer = name => `<label class="world-layer world-${name}"><input type="checkbox" data-layer="${name}" checked><span>${t(`layers.${name}`)}</span></label>`;
  const zoom = (act, label, sign) => `<button type="button" data-zoom="${act}" aria-label="${label}" title="${label}">${sign}</button>`;
  const link = (href, label) => `<a href="${href}">${label}</a>`;
  const body = `<section class="wrap world-head">
  <nav class="guide-breadcrumbs" aria-label="${i.t('legal.breadcrumb')}"><ol><li><a href="${i.href('/gps5/')}">Geo-Political Simulator 5</a></li><li aria-current="page">${t('title')}</li></ol></nav>
  <div><h1>${t('title')}</h1><p class="lede">${t('lede')}</p></div>
</section>
<section class="world" id="world" data-places="/assets/world/gps5.json" aria-label="${t('title')}">
  <div class="world-stage">
    ${worldPicture(files, i, '100vw').replace('loading="lazy"', 'fetchpriority="high"')}
    <canvas tabindex="0" role="img" aria-label="${t('alt')} ${t('keys')}" hidden></canvas>
    <p class="world-tip" aria-hidden="true" hidden></p>
    <div class="world-zoom" hidden>${zoom('in', t('zoom.in'), '+')}${zoom('out', t('zoom.out'), '−')}${zoom('all', t('zoom.all'), '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>')}</div>
  </div>
  <fieldset class="world-layers" hidden><legend class="sr-only">${t('layers.title')}</legend>${['cities', 'bases', 'airports', 'roads'].map(layer).join('')}</fieldset>
  <div class="world-panel" hidden>
    <label class="world-find"><span>${t('find')}</span><select><option value="">${t('all')}</option>${list.map(({ code, name }) => `<option value="${code}">${name}</option>`).join('')}</select></label>
    <div class="world-country" aria-live="polite"></div>
  </div>
  <noscript><p class="wrap block-note">${t('noscript')}</p></noscript>
</section>
<section class="wrap block world-below">
  <div class="prose"><h2>${t('mod.title')}</h2><p>${t('mod.body')}</p><p>${t('mod.fewer')}</p>
    <div class="actions"><a class="button" href="${i.href('/gps5/')}#download">${i.t('games.bundle.download')}</a>${mod ? `<a class="button button-quiet" href="${i.href(`/mods/${mod.slug}/`)}">${t('mod.link')}</a>` : ''}</div></div>
  <div class="prose"><h2>${t('sources.title')}</h2><p>${t('sources.cities', { geonames: link('https://www.geonames.org', 'GeoNames'), licence: link('https://creativecommons.org/licenses/by/4.0/', 'CC BY 4.0') })}</p>
    <p>${t('sources.rest', { wikidata: link('https://www.wikidata.org', 'Wikidata'), ourairports: link('https://ourairports.com', 'OurAirports'), naturalearth: link('https://www.naturalearthdata.com', 'Natural Earth') })}</p><p>${t('sources.borders')}</p></div>
</section>
<section class="wrap block"><details class="world-list"><summary>${i.count('world.list.title', list.length)}</summary>
  <div class="scroll-x"><table><thead><tr><th scope="col">${t('list.country')}</th>${['cities', 'bases', 'airports'].map(key => `<th scope="col">${t(`layers.${key}`)}</th>`).join('')}<th scope="col">${t('list.regions')}</th><th scope="col">${t('layers.roads')}</th></tr></thead>
  <tbody>${list.map(({ code, name, cities, bases, airports, regions, roads }) => `<tr><th scope="row"><a href="#${code}">${name}</a></th>${[cities, bases, airports, regions].map(count => `<td>${count || '–'}</td>`).join('')}<td>${t(roads ? 'list.real' : 'list.game')}</td></tr>`).join('')}</tbody></table></div>
</details></section>`;
  return [WORLD, t('title'), '', body];
}
