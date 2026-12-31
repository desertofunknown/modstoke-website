import { escapeHtml as e } from '../scripts/model.mjs';
import { gamePath, sceneImage } from './game-art.mjs';
import { LANGUAGES, translator } from './i18n.mjs';

export const origin = 'https://modstoke.com';
const PAGES = { '/': 'front', '/mods/': 'store', '/tools/': 'tools', '/docs/': 'docs', '/releases/': 'releases', '/hosting/': 'hosting', '/support/': 'support', '/servers/': 'servers', '/404/': 'notFound', '/gps5/assembly/': 'assembly', '/gps5/world/': 'world' };
const LOCALES = { en: 'en_US', de: 'de_DE', fr: 'fr_FR', es: 'es_ES', it: 'it_IT', pt: 'pt_BR', pl: 'pl_PL', cs: 'cs_CZ', ru: 'ru_RU', tr: 'tr_TR', sv: 'sv_SE', fi: 'fi_FI', ja: 'ja_JP', ko: 'ko_KR', 'zh-Hans': 'zh_CN', 'zh-Hant': 'zh_TW' };

// Pages kept out of search results and the sitemap: the account pages, the page of one term, and terms that newer ones replace.
const UNLISTED = ['/404/', '/bans/mine/', '/bans/appeal/', '/gps5/assembly/mine/', '/gps5/assembly/term/', '/terms/2026-11-12/'];
const slugs = LANGUAGES.map(l => l.slug).filter(Boolean);
const english = path => (slugs.includes(path.split('/')[1]) ? path.slice(path.indexOf('/', 1)) : path);

// The head of a page in one language: its title and description, its address in this language and
// in every other one, so search engines show each person the page in theirs.
export function seoHead(path, label, description, i = translator('en'), game = null) {
 const page = PAGES[path] || (game && path === gamePath(game) ? `games.${game.id}` : null);
 // The label and description come in escaped, like all text from the language files.
 const title = page ? i.t(`seo.${page}.title`) : i.t('seo.pageTitle', { page: label });
 const summary = page ? i.t(`seo.${page}.description`) : description;
 if (!summary) throw new Error(`Missing page description: ${path}`);
 const canonical = origin + i.prefix + path;
 const unlisted = UNLISTED.includes(path);
 const alternates = unlisted ? '' : LANGUAGES.map(l => `<link rel="alternate" hreflang="${l.code}" href="${origin}${l.slug ? '/' + l.slug : ''}${path}">`).join('')
  + `<link rel="alternate" hreflang="x-default" href="${origin}${path}">`;
 const graph = [{
  '@type': 'WebPage', '@id': canonical + '#webpage', url: canonical,
  name: title, description: summary, inLanguage: i.code,
  isPartOf: { '@id': origin + '/#website' },
  ...(game ? { about: { '@type': 'VideoGame', name: game.name } } : {}),
 }];
 const image = game ? { url: origin + sceneImage(game.id), width: 1200, height: 675, alt: i.t(`games.${game.id}.alt`) } : { url: origin + '/assets/modstoke-social.jpg', width: 1200, height: 630, alt: i.t('seo.familyImageAlt') };
 if (path === '/') {
  graph.push({ '@type': 'WebSite', '@id': origin + '/#website', url: origin + '/',
   name: 'Modstoke', description: summary, inLanguage: i.code, publisher: { '@id': origin + '/#organization' } },
   { '@type': 'Organization', '@id': origin + '/#organization', name: 'Modstoke', url: origin + '/',
    description: i.t('seo.family'),
    logo: { '@type': 'ImageObject', url: origin + '/assets/modstoke-logo.png', width: 512, height: 512 },
    parentOrganization: { '@type': 'Organization', name: 'OpenACAI', url: 'https://openacai.com/' } });
 } else if (path !== '/404/') {
  const trail = [{ '@type': 'ListItem', position: 1, name: 'Modstoke', item: origin + i.prefix + '/' }];
  if (path.startsWith('/guides/') && path !== '/guides/') trail.push({ '@type': 'ListItem', position: 2, name: i.t('nav.guides'), item: origin + i.prefix + '/guides/' });
  if (path.startsWith('/mods/') && path !== '/mods/') trail.push({ '@type': 'ListItem', position: 2, name: i.t('nav.mods'), item: origin + i.prefix + '/mods/' });
  if (game && path.startsWith(gamePath(game)) && path !== gamePath(game)) trail.push({ '@type': 'ListItem', position: 2, name: game.name, item: origin + i.prefix + gamePath(game) });
  trail.push({ '@type': 'ListItem', position: trail.length + 1, name: label, item: canonical });
  graph.push({ '@type': 'BreadcrumbList', itemListElement: trail });
 }
 const plain = value => typeof value === 'string' ? value.replace(/&(amp|lt|gt|quot|#39);/g, (_, x) => ({ amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'" }[x])) : value;
 const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }, (k, v) => plain(v)).replaceAll('<', '\\u003c').replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029');
 return `<title>${title}</title><meta name="description" content="${summary}"><link rel="canonical" href="${canonical}">${alternates}${unlisted ? '<meta name="robots" content="noindex,follow">' : ''}<meta property="og:type" content="website"><meta property="og:site_name" content="Modstoke"><meta property="og:locale" content="${LOCALES[i.code]}"><meta property="og:title" content="${title}"><meta property="og:description" content="${summary}"><meta property="og:url" content="${canonical}"><meta property="og:image" content="${image.url}"><meta property="og:image:width" content="${image.width}"><meta property="og:image:height" content="${image.height}"><meta property="og:image:alt" content="${image.alt}"><meta name="twitter:card" content="summary_large_image"><meta name="twitter:title" content="${title}"><meta name="twitter:description" content="${summary}"><meta name="twitter:image" content="${image.url}"><meta name="twitter:image:alt" content="${image.alt}"><script type="application/ld+json">${json}</script>`;
}

export function sitemap(paths) {
 const entries = paths.filter(path => !UNLISTED.includes(english(path))).map(path => `<url><loc>${origin}${path}</loc></url>`).join('');
 return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${entries}</urlset>\n`;
}

export const robots = `User-agent: *\nAllow: /\n\nSitemap: ${origin}/sitemap.xml\n`;
