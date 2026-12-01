# Andrew Denty Portfolio – Codebase Notes

## Architecture

Static HTML site — no build process, no templating engine, no package manager. Hosted on GitHub Pages at www.andrewdenty.com (see `CNAME`).

The site is a deliberately minimal portfolio (inspired by cameroncollis.com):

- **`index.html`** — the homepage: a short intro under the header (`.intro`, grey; its links only show on hover), then a single list of Work, Personal Projects, Writing (the two blogs' home pages, no dates), contact links and location
- **`thingtesting.html`**, **`airtame.html`** — case studies (one page per company, one `<h2>` per project)
- **`work.html`** — the work page, in the homepage style: one row per project (title, years, a short description) with its 16:9 image to the right, which drops under the text on phones. Its own styles are in `assets/css/work.css`. The homepage's "Work" heading links to it (`.group-link`)
- **`404.html`** — not-found page (root-relative paths, since GitHub Pages serves it at any URL)
- **`assets/css/site.css`** — all styles for the pages above
- **`assets/js/site.js`** — loaded on every page: the light/dark toggle, plus homepage interactions (hover previews, copy email, the location sky: a "Copenhagen" group whose one line shows the local time beside a dot the colour of the sky there, worked out from the sun's height; hover, or a tap on phones, swaps the time for that sky's name. Colours and names live in `SKY_COLOURS` and `skyNameFor`) that no-op elsewhere
- **`assets/img/previews/`** — 16:9 project thumbnails (~1344px wide) used by the homepage hover preview and the work page, plus the ShopMy logo

Analytics: Google Analytics 4 (`G-NEJHC6WCBP`) loaded from `googletagmanager.com` on every page.

### Redirects

`portfolio.html` (to `/work.html`), `thingtesting-overview.html`, `thingtesting-try-it.html`, `airtame-homescreen.html` and `airtame-desktop-app.html` are meta-refresh redirect stubs to the new pages, so old links keep working. Don't add content to them.

### Legacy pages

`honeycomb-design-system.html`, `readyroll-getting-started.html`, `redgate-in-the-box.html`, `3t-software-labs.html` and `airtame-clock.html` are older case studies. They are not linked from the new site or listed in `sitemap.xml`, and still use the old stack: `assets/css/style.css`, `assets/js/shared.js` (header/footer/lightbox injection), self-hosted Bootstrap 5.3.3 and DM Sans in `assets/fonts/`. Leave that stack alone unless working on those pages.

## Design system (`site.css`)

Tokens live on `:root`. Keep to them; the restraint is the point.

| Token | Value | Usage |
|-------|-------|-------|
| `--color-text-primary` | `#1f1f29` | Titles, body text |
| `--color-text-secondary` | `#5d5c71` | Group titles, intro, captions, sub-headings |
| `--color-text-muted` | `#a6a5b5` | Dates/meta next to item titles |
| `--color-background` | `#fdfdfd` | Page background |
| `--color-background-hover` | `#f3f3f6` | Item hover, preview backing |
| `--color-accent` | `#22bee3` | Selection, focus rings, article link hover (brand cyan) |

Dark values (`#ebebf0` / `#9897ab` / `#5b5a6b` on `#131316`, hover `#1e1e23`) mirror the light contrast ratios. `--color-bezel` stays dark in both themes. `--color-sky-ring` is a faint outline on the sky dot, so a night sky stays visible in dark mode.

**Typography:** the platform's system font (SF Pro on Apple devices), no web fonts. No italics. Sizes: 13px labels (weight 500), 14px body, 15px article `h2`, 17px article `h1`.

**Layout:** header and pages max 1200px wide with 56px side padding (40px ≤900px, 24px ≤640px). Homepage is a 360px list column plus a sticky preview panel (hidden ≤640px). Articles: 640px copy column, 1000px media.

**Homepage rhythm:** a heading's text sits 19px above the first line of what follows it, and there are 50px from the end of one group to the next heading. The intro follows the same rule, with the name in the header as its heading.

## Light and dark appearance

The site follows the system setting (`prefers-color-scheme`). The header toggle (a half-filled circle that turns over; hovering shows "Dark"/"Light") overrides it and saves the choice to `localStorage` key `theme`. Toggling back to match the system clears the saved choice, so the site follows the system again.

- **CSS:** dark tokens are declared twice in `site.css`, under `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) }` and under `:root[data-theme="dark"]`. Keep the two blocks identical, and only ever change colours through tokens.
- **Every page** needs, in `<head>`: `<meta name="color-scheme" content="light dark">`, the two `theme-color` metas (light `#fdfdfd`, dark `#131316`), the small inline script before the stylesheet (applies a saved choice before first paint, adds the `js` class), and `site.js` with `defer`. Copy them from `index.html`.
- **Every page header** includes the `.theme-control` block after the brand link (copy from `index.html`). It's hidden when JavaScript is off.
- `THEME_COLORS` in `site.js` must match the two `--color-background` values.
- Switching cross-fades via the View Transitions API where supported; otherwise it's instant.

## Homepage list items

Each entry is an `<li class="item-row">` inside a group's `<ul class="item-list">`:

```html
<!-- Internal page -->
<li class="item-row">
  <a class="item" href="/airtame.html"><span class="item-title">Airtame</span><span class="item-meta">2018–2020</span></a>
</li>

<!-- External link: add item-row--icon, target/rel, the hidden "(opens in a new tab)" text and the arrow svg (copy from an existing row) -->
```

Dates use an en dash; roles that are still going end in "present" (`2025–present`), so they don't read as finished.

**Hover previews:** give a project's row `data-preview="/assets/img/previews/<name>.webp"`. Pointing at the item (or tabbing to it) fades that thumbnail into a 16:9 frame in the panel, always in the same spot, level with the first heading. While it shows, it zooms in 2%, the motion from the old work page. Thumbnails are cropped to fill the frame, so make them 16:9 and ~1344px wide to stay sharp on retina screens (`cwebp -q 82 -resize 1344 0 in.webp -o out.webp`). For a logo, add `data-preview-kind="logo"`: it sits 72px wide in the middle of the grey frame.

Item titles must fit on one line at 360px (roughly 40 characters with a date) or they truncate on desktop.

## Case studies

Alternate `<div class="article-copy">` blocks (headings, paragraphs, lists) with `<figure class="article-media">` blocks (images, optional `<figcaption class="article-caption">`). Inside copy: `h2` = project, `h3` = grey section label (Problem, Research…), `h4` = bold sub-label. Side-by-side images go in `<div class="media-grid">` (add `media-grid--3` for three). `article-media--narrow` keeps an image to the 640px column. Bare TV-screen screenshots get `class="is-screen"` for a thin bezel. Always set `width`/`height` on images and `loading="lazy" decoding="async"` below the fold. End with the `article-end` "More work" nav.
