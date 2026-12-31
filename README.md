# Modstoke website

A community-oriented website for Modstoke, the free modding tools project by OpenACAI. It covers Sons of the Forest, ROUNDS and Geo-Political Simulator 5.

This repository contains the static site: a page per game, the mod pages, tool overviews, guides and creator notes. It does not contain Manager, Loader, SDK or mod binaries.

Join the [Modstoke Discord](https://discord.gg/T2Tjh5ECS) to connect with the community. The permanent invite opens in #welcome.

## Requirements

- Node.js 24
- Python 3 for ZIP packaging and for checking a future Loader release archive

There are no npm dependencies and no database or credentials are required.

## Development

```sh
npm run check
npm run dev
```

Open http://127.0.0.1:4173 on the same computer. Set `PORT` to change the port. The server binds to loopback. Restart it after editing source; there is no hot-reload service.

```sh
npm run build
```

The build writes `dist/`. Serve that directory through a web server rather than opening HTML through `file://`.

## Project layout

- `src/templates.mjs`: assembles every route from the views below
- `src/layout.mjs`: page shell, release strip, header, phone menu and footer
- `src/home-view.mjs`, `src/games-view.mjs`, `src/mods-view.mjs`, `src/tools-view.mjs`, `src/docs-view.mjs`: page content
- `src/game-art.mjs`: each game's emblem and scene picture; `scripts/art/`: how the drawn scenes and the share picture are made
- `src/style.css`: site styles; `src/fonts/`: Roboto subsets (Apache 2.0, licence alongside)
- `src/app.js`: the mod list filter
- `src/guides-view.mjs`, `src/guides.css`: the guides, sorted by game
- `src/release-view.mjs`: the downloads page: the Manager, each game's files, and every version with its checks
- `src/world-view.mjs`, `src/world.js`, `src/world.css`: `/gps5/world/`, a map of what Real Places adds to Geo-Political Simulator 5. `scripts/art/world.py` makes its data and picture in `src/assets/world/` from the released mod and Natural Earth
- `src/servers-view.mjs`, `src/servers.js`: the community server directory, read from `/api/community/v1`
- `src/app-policies-view.mjs`: the `/apps/` privacy and terms pages
- `src/bans-view.mjs`, `src/bans.js`, `src/bans.css`: network bans for players. `/bans/` explains them; `/bans/mine/` and `/bans/appeal/#b_…` show a player their own from `/api/bans/v1` after Steam sign-in
- `src/project-knowledge-view.mjs`, `data/project-knowledge.json`: dated project facts, published at `/community/knowledge.json` for Sentinel
- `src/seo.mjs`: sitemap, robots and page metadata
- `src/i18n.mjs`, `src/lang/`: the site's text in the game's sixteen languages (see below)
- `src/legal/`: the terms, the privacy policy and the bans privacy notice. Terms that a newer version replaces stay in `terms-<their date>.md`
- `src/legal/<code>/`: translations of the terms, the privacy policy and the bans privacy notice, shown under a note that the English applies
- `data/store/catalog.json`: the mods of every game, in the store catalog format shared with the Manager
- `data/site.json`: brand, the games in the order they're shown, and `assembly`: `false` leaves the Assembly's pages, scripts and links out of the build
- `data/releases.json`: reviewed product download selection
- `data/bundles.json`: games whose loader and mods come in one ZIP, with the version of each mod in it
- `deploy/caddy/modstoke.caddy`: the site's Caddy block
- `scripts/`: build, local server, packaging and checks
- `test/`: Node test-runner tests
- `docs/`: architecture and hosting notes

## Languages

Every page is built once per language: English at `/`, the others under their own folder (`/fr/hosting/`, `/zh-hans/`). The text lives in `src/lang/<code>.json`, in the same format as the Modstoke Loader's and the panel's language files: nested keys, `{name}` placeholders, counted text as an object of plural forms (`one`, `few`, `many`, `other`), and `_` keys or whole-line `//` comments for notes. `en.json` is the source; a key missing from another language shows in English, and a key missing from English stops the build. Text that comes from the data files is translated in the same file and shows in English until it is: mods under `catalog.<mod id>` (`summary`, `description`, `inTesting`, `changelog.<version>`, `fact.value` / `label`, `measured.with` / `without` / `note` / `rows.<row, from 0>`, and `media.<picture file>.alt` / `caption`), release notes under `releaseNotes.<release id>`, and the Docs topics under `knowledge.topics.<topic id>` (`facts` one per line).

To fix a translation, edit its file and rebuild. To add a language, add it to `LANGUAGES` in `src/i18n.mjs`, write its file and add its locale to `LOCALES` in `src/seo.mjs`.

`lang.js` (written by the build from `src/layout.mjs`) picks the language before a page is drawn: the one chosen in the header's language menu on every page, and on a first visit to an English address the browser's, else the one of the country Cloudflare reports. Links into another language are followed as given, crawlers are not redirected, and each page lists its other languages with `hreflang`.

## Publication state

Product downloads use the validated `data/releases.json` adapter; it currently selects Manager 0.5.0 and Loader 0.4.2-net11-preview. Mods are listed from `data/store/catalog.json` and download from Nexus Mods until the store can host signed packages. A mod with the status `upcoming` is shown as in development, without a version or a download. The legacy `mods` and `releases` arrays in `data/site.json` stay empty. A screenshot of a desktop catalog is not an approval to copy those entries or distribute their files.

The SDK interfaces live with the Loader. A Loader release is selected only when one ZIP contains the Loader and SDK (and the client companion, if one is bundled), with its per-file manifest and package inventory. Admin has a public repository with project documentation; its source import is pending, and there is no downloadable Admin package here. See [release publication](docs/release-publication.md) for the exact file, index and verification gates.

The local server includes empty catalog/category response fixtures to support integration work. They are not a production backend or an updater service. See [architecture](docs/architecture.md).

## Product screenshots

Screenshot binaries are excluded from the public source bundle. The site builds without them and does not render broken images or placeholder screenshots.

For an authorized visual preview, optional captures can be supplied at:

- `src/assets/manager-overview.webp`, with an `-800` size
- `src/assets/games/`, the scene of each game that has no capture of its own, and a frame of its trailer
- `src/assets/admin-world-preview.webp`, with `-1200` and `-800` sizes (or `.png`)

Review the complete image for account names, player identifiers, credentials and private desktop content before adding it. The existing captions distinguish a development capture from a released product; do not remove those qualifications without checking the facts. Merely adding an image locally does not authorize publishing it.

## Checks

`npm run check` runs syntax checks, unit tests, a static build and HTTP smoke tests. Coverage includes empty and synthetic populated catalog states, internal links, image-copy integrity when images are present, release-index gates, traversal/symlink handling and content-hashed asset references.

`npm run test:browser` is optional. It requires Playwright and Chromium in the execution environment and a running local server. Browser checks do not replace manual review of desktop and phone layouts.

## Build output and caching

Every build uses a fresh output tree. Previous output is preserved in `.build-backups/` outside the serving root, including unknown files. Do not publish that backup directory. Review and manage its disk usage separately.

CSS and JavaScript use content-derived filenames. Read [hosting and cache requirements](docs/cache-and-deployment.md) before deployment. This project does not provision hosting, change DNS or configure a live server.

## Contributing

Keep changes focused and include the relevant checks. Do not add fabricated catalog entries, download counts, release versions or compatibility claims. Keep development fixtures in tests. Obtain approval before adding third-party assets, product packages, authentication or public upload functionality.

A project source-code license has not yet been selected. Public repository visibility alone is not a license grant.
