import { readFileSync } from 'node:fs';
import { escapeHtml as e } from '../scripts/model.mjs';
import { translator } from './i18n.mjs';
import { sealShapes } from './seal.mjs';

// The Assembly: a seat for each country of GPS5, and the terms players chose to keep there. The build
// draws the chamber and everything that needs no records; assembly.js adds those from /api/records/v1.
// data/assembly.json says what is measured, and has to say the same as services/records/rules/gps5.json
// in the modstoke-hosting repository.
export const rules = JSON.parse(readFileSync(new URL('../data/assembly.json', import.meta.url), 'utf8'));
export const fields = Object.keys(rules.fields);
export const ASSEMBLY = '/gps5/assembly/';
export const personalPages = [`${ASSEMBLY}mine/`, `${ASSEMBLY}term/`];
export const clientText = path => (path.startsWith(ASSEMBLY) ? ['assembly.app.', 'assembly.fields.', 'assembly.figures.', 'assembly.names.', 'assembly.measure.'] : []);

// A made-up term, for the places that show what a seal looks like.
const EXAMPLE = { values: [74, 61, 38, 57, 34, 45, 63, 71], years: 12 };

const ROWS = 8, INNER = 212, OUTER = 474, CENTRE = 500, FLOOR = 492;

// Where each country sits: from west to east by the angle, and the further north the further back.
export function seats() {
  const radii = Array.from({ length: ROWS }, (_, row) => INNER + (OUTER - INNER) * row / (ROWS - 1));
  const codes = Object.keys(rules.seats).sort((a, b) => rules.seats[a][1] - rules.seats[b][1] || (a < b ? -1 : 1));
  const around = radii.reduce((sum, radius) => sum + radius, 0);
  const counts = radii.map(radius => Math.round(codes.length * radius / around));
  counts[ROWS - 1] += codes.length - counts.reduce((sum, count) => sum + count, 0);
  const places = radii.flatMap((radius, row) => Array.from({ length: counts[row] }, (_, n) => ({ radius, angle: Math.PI * n / (counts[row] - 1) })));
  places.sort((a, b) => a.angle - b.angle || a.radius - b.radius);
  const seated = [];
  for (let from = 0; from < codes.length; from += ROWS) {
    const north = codes.slice(from, from + ROWS).sort((a, b) => rules.seats[b][0] - rules.seats[a][0]);
    places.slice(from, from + ROWS).sort((a, b) => b.radius - a.radius).forEach(({ radius, angle }, n) => seated.push({
      code: north[n], x: Math.round(CENTRE - radius * Math.cos(angle)), y: Math.round(FLOOR - radius * Math.sin(angle)),
    }));
  }
  return seated;
}

// The game has its own codes for Kosovo, the Isle of Man and the Channel Islands. The last have no other.
const usual = { KO: 'XK', XM: 'IM' };
const own = { XJ: true };
export function countryName(code, i, names = new Intl.DisplayNames(i.code, { type: 'region' })) {
  return own[code] ? i.t(`assembly.names.${code}`) : e(names.of(usual[code] ?? code));
}

const seal = (values, years, { title = '', cls = '', labels = null } = {}) => `<svg class="seal ${cls}" viewBox="${labels ? '-190 -128 380 256' : '-106 -106 212 212'}"${title ? ` role="img" aria-label="${title}"` : ' aria-hidden="true"'}><g class="seal-shapes">${sealShapes(values, { years, fine: true })}</g>${labels ? sealLabels(labels) : ''}</svg>`;

function sealLabels(names) {
  return `<g class="seal-labels">${names.map((name, n) => {
    const angle = Math.PI * 2 * n / names.length, x = 112 * Math.sin(angle), y = -114 * Math.cos(angle);
    return `<text x="${x.toFixed(1)}" y="${(y + 4).toFixed(1)}" text-anchor="${Math.abs(x) < 1 ? 'middle' : x > 0 ? 'start' : 'end'}">${name}</text>`;
  }).join('')}</g>`;
}

const crumbs = (i, trail) => `<nav class="guide-breadcrumbs" aria-label="${i.t('legal.breadcrumb')}"><ol><li><a href="${i.href('/gps5/')}">Geo-Political Simulator 5</a></li>${trail.map(([label, path]) => (path ? `<li><a href="${i.href(path)}">${label}</a></li>` : `<li aria-current="page">${label}</li>`)).join('')}</ol></nav>`;
const data = values => `<script type="application/json" id="assembly-data">${JSON.stringify(values)}</script>`;

function main(i) {
  const t = (key, values) => i.t(`assembly.${key}`, values);
  const name = field => t(`fields.${field}`);
  const region = new Intl.DisplayNames(i.code, { type: 'region' });
  const seated = seats();
  const countries = seated.map(seat => [seat.code, countryName(seat.code, i, region)]).sort((a, b) => a[1].localeCompare(b[1], i.code));
  const half = fields.length / 2;
  const questions = fields.slice(0, half).map((first, n) => {
    const second = fields[n + half];
    return `<fieldset class="measure-question" data-first="${first}" data-second="${second}">
      <legend>${t('measure.between', { first: name(first), second: name(second) })}</legend>
      <div class="measure-scale"><span>${name(first)}</span><input type="range" min="-5" max="5" value="0" step="1" aria-label="${t('measure.between', { first: name(first), second: name(second) })}" aria-valuetext="${t('measure.both')}"><span>${name(second)}</span></div>
      <label class="measure-skip"><input type="checkbox"> ${t('measure.skip')}</label>
    </fieldset>`;
  }).join('');
  const choice = key => `<li><span class="switch-picture" aria-hidden="true"></span><div><h3>${t(`choice.${key}.title`)}</h3><p>${t(`choice.${key}.body`)}</p></div></li>`;
  const body = `<div class="assembly" id="assembly" data-view="main">
<section class="wrap chamber-head">
  ${crumbs(i, [[t('page.title')]])}
  <p class="eyebrow">${t('page.eyebrow')}</p>
  <h1>${t('page.title')}</h1>
  <p class="lede">${t('page.lede', { seats: seated.length })}</p>
</section>
<section class="wrap chamber" aria-label="${t('page.title')}">
  <svg class="chamber-seats" viewBox="0 0 1000 510" role="img" aria-label="${t('page.chamber')}">
    <g>${seated.map(seat => `<circle data-seat="${seat.code}" cx="${seat.x}" cy="${seat.y}" r="13"/>`).join('')}</g>
    <circle class="chamber-chosen" r="19" cx="-50" cy="-50"/>
    <g class="seal seal-shapes" id="chamber-seal" transform="translate(500 392) scale(1.12)">${sealShapes(fields.map(() => 50), { fine: true })}</g>
  </svg>
  <div class="chamber-below">
    <div class="chamber-find"><label for="chamber-country">${t('page.find')}</label><select id="chamber-country"><option value="">${t('page.pick')}</option>${countries.map(([code, label]) => `<option value="${code}">${label}</option>`).join('')}</select></div>
    <div class="chamber-seat" id="chamber-seat" role="status"><p class="chamber-soon">${t('page.soon')}</p></div>
    <div class="chamber-vote"><p id="chamber-vote"></p><ul class="chamber-key"><li class="better">${t('page.better')}</li><li class="worse">${t('page.worse')}</li><li class="empty">${t('page.empty')}</li></ul></div>
  </div>
  <noscript><p class="aside-note">${t('page.noscript')}</p></noscript>
</section>
<section class="wrap block measure" id="measure" hidden>
  <div class="measure-text"><h2>${t('measure.title')}</h2><p>${t('measure.body')}</p><button class="button button-quiet" type="button" id="measure-reset" hidden>${t('measure.reset')}</button></div>
  <form class="measure-questions" id="measure-questions">${questions}</form>
</section>
<section class="wrap block terms" id="terms" hidden>
  <h2>${t('list.title')}</h2>
  <p class="terms-about">${t('list.body')}</p>
  <form class="list-tools terms-tools" id="terms-tools">
    <label><span>${t('list.country')}</span><select name="country"><option value="">${t('list.all')}</option></select></label>
    <label><span>${t('list.mark')}</span><select name="mark"></select></label>
    <label><span>${t('list.play')}</span><select name="play"></select></label>
    <label><span>${t('list.from')}</span><select name="from"><option value="">${t('list.best')}</option><option value="worst">${t('list.worst')}</option></select></label>
  </form>
  <p class="terms-status" id="terms-status" role="status"></p>
  <ol class="terms-list" id="terms-list"></ol>
</section>
<section class="wrap block choice">
  <div class="choice-text"><h2>${t('choice.title')}</h2><p>${t('choice.body')}</p>
    <div class="actions"><a class="button" href="${i.href(`${ASSEMBLY}how/`)}">${t('choice.how')}</a><a class="button button-quiet" href="${i.href(`${ASSEMBLY}mine/`)}">${t('choice.mine')}</a></div></div>
  <div><p class="choice-off">${t('choice.off')}</p><ul class="choice-switches">${['keep', 'show', 'count'].map(choice).join('')}</ul></div>
</section>
</div>
${data({ marks: rules.marks, fields })}`;
  return [ASSEMBLY, t('page.title'), '', body];
}

// How far a figure has to move to count 75, in words.
function step(figure, i) {
  const rule = rules.figures[figure];
  const number = (value, options) => new Intl.NumberFormat(i.code, options).format(value);
  const up = rule.better > 0, sign = { signDisplay: 'exceptZero' };
  if (rule.target != null) return i.t('assembly.steps.closer', { change: number(rule.step * 100), target: number(rule.target, { style: 'percent' }) });
  const change = up ? rule.step : -rule.step;
  if (rule.change === 'yearly') return i.t('assembly.steps.yearly', { change: number(change, { style: 'percent', ...sign }) });
  if (rule.change === 'share') return number(change, { style: 'percent', ...sign });
  if (rule.unit === 'percent') return i.t('assembly.steps.points', { change: number(change * 100, sign) });
  if (rule.unit === 'years') return number(change, { style: 'unit', unit: 'year', unitDisplay: 'long', ...sign });
  return number(change, sign);
}

function how(i) {
  const t = (key, values) => i.t(`assembly.how.${key}`, values);
  const name = field => i.t(`assembly.fields.${field}`);
  const strong = key => `<strong>${t(key)}</strong>`;
  const half = fields.length / 2;
  const slider = (field, n) => `<label><span>${name(field)}</span><input type="range" min="0" max="100" value="${EXAMPLE.values[n]}" data-field="${field}"><output>${EXAMPLE.values[n]}</output></label>`;
  const table = `<div class="scroll-x"><table class="measured-table"><thead><tr><th scope="col">${t('measured.field')}</th><th scope="col">${t('measured.figure')}</th><th scope="col">${t('measured.step')}</th></tr></thead><tbody>${fields.map(field => rules.fields[field].map((figure, n) => `<tr>${n ? '' : `<th scope="rowgroup" rowspan="${rules.fields[field].length}">${name(field)}</th>`}<td>${i.t(`assembly.figures.${figure}`)}</td><td>${step(figure, i)}</td></tr>`).join('')).join('')}</tbody></table></div>`;
  const played = key => `<li>${t(`play.${key}`, { name: `<strong>${i.t(`assembly.app.play.${key}`)}</strong>` })}</li>`;
  const sections = [
    ['seal', `<p>${t('seal.text')}</p><p>${t('seal.pairs')}</p>
      <div class="seal-try" id="seal-try">${seal(EXAMPLE.values, EXAMPLE.years, { title: i.t('assembly.page.example'), labels: fields.map(name) })}
        <p class="seal-note">${i.t('assembly.page.example')} ${t('seal.try')}</p>
        <div class="seal-sliders">${fields.slice(0, half).map((field, n) => slider(field, n) + slider(fields[n + half], n + half)).join('')}
        <label class="seal-term"><span>${t('seal.years')}</span><input type="range" min="0" max="40" value="${EXAMPLE.years}" id="seal-years"><output>${EXAMPLE.years}</output></label></div></div>`],
    ['measured', `<p>${t('measured.text')}</p>${table}<p>${t('measured.text2')}</p>`],
    ['compare', `<p>${t('compare.text')}</p>`],
    ['play', `<p>${t('play.text')}</p><ul>${['straight', 'open', 'sandbox'].map(played).join('')}</ul>`],
    ['sent', `<p>${t('sent.text')}</p><ul>${['figures', 'events', 'world'].map(key => `<li>${t(`sent.${key}`)}</li>`).join('')}</ul><p>${strong('sent.never')}</p><p>${t('sent.yours', { notice: `<a href="${i.href('/privacy/assembly/')}">${t('sent.notice')}</a>` })}</p>`],
    ['switch', `<ul>${['on', 'off', 'gone'].map(key => `<li>${t(`switch.${key}`, { lead: strong(`switch.${key}Lead`) })}</li>`).join('')}</ul><p>${t('switch.same')}</p><p>${t('switch.age')}</p>`],
    ['trust', `<p>${t('trust.text')}</p><p>${t('trust.separate')}</p>`],
    ['account', `<p>${t('account.text')}</p><p><a class="inline-link" href="${i.href(`${ASSEMBLY}mine/`)}">${i.t('assembly.choice.mine')}</a></p>`],
  ];
  const body = `<div class="wrap" id="assembly" data-view="how">${crumbs(i, [[i.t('assembly.page.title'), ASSEMBLY], [t('title')]])}
    <header class="page-hero compact guide-hero"><p class="eyebrow">${i.t('assembly.page.title')}</p><h1>${t('title')}</h1><p class="page-lede">${t('description')}</p></header>
    <div class="guide-layout"><nav class="guide-contents" aria-label="${i.t('legal.onThisPage')}"><h2>${i.t('legal.onThisPage')}</h2><ol>${sections.map(([id]) => `<li><a href="#${id}">${t(`${id}.title`)}</a></li>`).join('')}</ol></nav><article class="guide-body">${sections.map(([id, html]) => `<section id="${id}"><h2>${t(`${id}.title`)}</h2>${html}</section>`).join('')}</article></div></div>
${data({ marks: rules.marks, fields })}`;
  return [`${ASSEMBLY}how/`, t('title'), t('description'), body];
}

// A player's own record and a single term are drawn by assembly.js.
function personal(view, i) {
  const title = i.t(`assembly.${view}.title`), description = i.t(`assembly.${view}.description`);
  const body = `<div class="wrap assembly-${view}" id="assembly" data-view="${view}" data-home="${i.href(ASSEMBLY)}" data-term="${i.href(`${ASSEMBLY}term/`)}">${crumbs(i, [[i.t('assembly.page.title'), ASSEMBLY], [title]])}
    <header class="page-hero compact guide-hero"><p class="eyebrow">${i.t('assembly.page.title')}</p><h1 id="assembly-title">${title}</h1><p class="page-lede" id="assembly-lede">${description}</p></header>
    <noscript><p class="aside-note">${i.t('assembly.page.noscript')}</p></noscript>
    <p class="assembly-status" id="assembly-status" role="status"></p>
    <div id="assembly-body"></div>
    <p class="assembly-links"><a href="${i.href(`${ASSEMBLY}how/`)}">${i.t('assembly.choice.how')}</a><a href="${i.href('/privacy/assembly/')}">${i.t('assembly.how.sent.noticeLink')}</a></p></div>
${data({ marks: rules.marks, fields, figures: rules.figures, groups: rules.fields })}`;
  return [`${ASSEMBLY}${view}/`, title, description, body];
}

export function assemblyTeaser(i) {
  const t = key => i.t(`assembly.${key}`);
  return `<section class="wrap block assembly-teaser" id="assembly">
  <figure>${seal(EXAMPLE.values, EXAMPLE.years, { title: t('page.example'), labels: fields.map(field => t(`fields.${field}`)) })}<figcaption>${t('page.example')}</figcaption></figure>
  <div><p class="eyebrow">${t('page.eyebrow')}</p><h2>${t('teaser.title')}</h2><p>${t('teaser.body')}</p>
    <div class="actions"><a class="button" href="${i.href(ASSEMBLY)}">${t('teaser.link')}</a><a class="button button-quiet" href="${i.href(`${ASSEMBLY}how/`)}">${t('how.title')}</a></div></div>
</section>`;
}

export function renderAssembly(i = translator('en')) {
  return [main(i), how(i), personal('mine', i), personal('term', i)];
}
