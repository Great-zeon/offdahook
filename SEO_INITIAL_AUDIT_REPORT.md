# OFF DA HOOK SALON SUITES — INITIAL TECHNICAL SEO AUDIT REPORT (BASELINE)
**Audit Date:** November 12, 2026  
**Repository:** `Great-zeon/offdahook`  
**Audited Baseline Commit:** `bd28f5759cf32c4016516b708e08fb9bfd485cab` (`origin/main`)  
**Scope:** Complete discovery & baseline evaluation prior to SEO modifications.

---

## 1. Architecture & Rendering Discovery

| Component | Baseline Observation |
| :--- | :--- |
| **Stack / Languages** | Static HTML5, CSS3 ([`styles.css`](file:///Users/macos/Downloads/offdahook/styles.css)), Vanilla JavaScript ([`main.js`](file:///Users/macos/Downloads/offdahook/main.js)), Service Worker ([`sw.js`](file:///Users/macos/Downloads/offdahook/sw.js)), Node.js Vercel Serverless Functions ([`api/`](file:///Users/macos/Downloads/offdahook/api)), PostgreSQL schema ([`schema.sql`](file:///Users/macos/Downloads/offdahook/schema.sql)). |
| **Hosting & Routing** | Vercel (`vercel.json` sets `"version": 2`, `"cleanUrls": true`, `"trailingSlash": false`). Legacy unused host config files also exist (`CNAME`, `.htaccess`, `_headers`). |
| **Rendering Strategy** | Static multi-page HTML (SSR/SSG-equivalent crawlable HTML on all 9 public pages, including full 12-item catalog in `shop.html` and full service catalog in `services.html`). Dynamic API enrichment runs client-side in `main.js` (`/api/products` stock updates) without hiding primary HTML copy. |
| **Public Pages (9)** | `index.html`, `about.html`, `services.html`, `gallery.html`, `shop.html`, `contact.html`, `careers.html`, `privacy.html`, `terms.html`. |
| **Non-Public / Utility Pages (3)** | `admin.html` (`noindex, nofollow`), `404.html`, `carrers.html` (typo meta-refresh page redirecting to `careers.html`). |
| **Analytics / GSC Verification** | None configured in repository (no GA4 snippet, no GSC meta verification tag). |

---

## 2. Baseline Crawlability & Indexability Findings

| Area | Baseline Finding | Risk / Classification |
| :--- | :--- | :---: |
| **Canonical & Sitemap vs. `cleanUrls: true`** | `vercel.json` enables `"cleanUrls": true` (causing `/page.html` requests on Vercel to return `308 Permanent Redirect -> /page`), yet [`sitemap.xml`](file:///Users/macos/Downloads/offdahook/sitemap.xml) and all 9 public `<link rel="canonical">` tags pointed to `https://www.offdahookhairsalon.com/*.html`. | **FAIL** *(Canonical-to-redirect & sitemap redirect conflict on Vercel)* |
| **Canonical Host vs. Owner DNS Status** | Repo `CNAME`, `robots.txt`, `sitemap.xml`, and canonicals target `https://www.offdahookhairsalon.com/`, while staging/deployment docs point to `https://offdahook.vercel.app/` and `offdahookhairsalon.com` DNS confirmation (`OWN-04`) is still pending. If `www.offdahookhairsalon.com` is not yet live on Vercel DNS, `offdahook.vercel.app` defers indexing to a non-resolving domain. | **BLOCKED** *(Requires owner domain/DNS confirmation)* |
| **`robots.txt` Coverage Gaps** | [`robots.txt`](file:///Users/macos/Downloads/offdahook/robots.txt) blocked `/admin.html` and `/api/` but omitted `/admin` (clean URL route), `/carrers`, and `/carrers.html`. | **FAIL** |
| **Typo Route (`carrers.html`)** | [`carrers.html`](file:///Users/macos/Downloads/offdahook/carrers.html) served a `0s` `<meta http-equiv="refresh">` without `noindex` and without server-side `301` redirect rules in `vercel.json`. | **FAIL** |
| **Missing `noindex` on `404.html` & HTTP Header Protection** | [`404.html`](file:///Users/macos/Downloads/offdahook/404.html) lacked `<meta name="robots" content="noindex, follow">`; `vercel.json` had no `X-Robots-Tag` headers on `/api/*`, `/admin*`, or `/404*`. | **FAIL** |
| **Structured Data (JSON-LD)** | **0** `<script type="application/ld+json">` blocks across all 12 HTML files (`HairSalon`, `WebSite`, `Product`, `Service`, `OfferCatalog`, `Person`, `FAQPage`, `BreadcrumbList` all missing). | **FAIL** |
| **Open Graph & Twitter Metadata** | All public pages used relative `og:image` paths (e.g., `assets/daimage/shawneseparker.jpeg`) instead of absolute HTTPS URLs, omitted `og:url` on 9/9 pages, omitted `og:site_name`/`og:locale`, and lacked `twitter:card` tags completely. | **FAIL** |
| **Titles & Meta Descriptions** | Multiple titles exceeded 70 chars (`about.html` 74, `careers.html` 80, `gallery.html` 75, `index.html` 73, `services.html` 72, `shop.html` 77); meta descriptions exceeded ~160 chars (`index.html` 241, `services.html` 200, `about.html` 196, `contact.html` 188, `privacy.html` 183, `terms.html` 181, `careers.html` 171, `gallery.html` 169). | **FAIL** |
| **Heading Hierarchy Skips** | `shop.html` jumped `H1 -> H3` (`Loc Buffet Bundle Package` without an `H2` section heading); `gallery.html` jumped `H2 -> H4` on 4 reel cards; `careers.html` used `<h4>` in footer unlike `<div class="footer-col-title">` on all other pages. | **FAIL** |
| **Invalid Nested Anchors** | **21** nested `<a href="tel:3472381602">` elements wrapped inside outer `<a href="tel:3472381602">` buttons across 7 pages (`index.html`, `about.html`, `services.html`, `gallery.html`, `shop.html`, `contact.html`, `careers.html`), plus 1 `target="_blank"` link missing `rel="noopener"` in `admin.html`. | **FAIL** |
| **Missing Image Dimensions & Early Lazy Loading** | 12 product/comparison `<img>` tags in `index.html`, 1 in `about.html`, and 1 in `gallery.html` lacked `width`/`height`; 3 images in `index.html` and `about.html` had duplicate `loading` attributes; above-the-fold hero/top-fold images used `loading="lazy"` on `about.html` (`shawneseparker.jpeg`, `wife.jpeg`, `grand.jpeg`), `gallery.html` (`after1.png`–`before2.png`), and `shop.html` (`loc-buffet-bundle-package-enhanced.jpg`). | **FAIL** |
| **Service Worker `/api/*` Interception** | [`sw.js`](file:///Users/macos/Downloads/offdahook/sw.js) applied stale-while-revalidate caching to all same-origin `GET` requests, including `/api/*` endpoints. | **FAIL** |
| **Operating Hours NAP Discrepancy** | `about.html`, `contact.html`, `gallery.html`, `services.html`, and `shop.html` state **Tue–Fri 9:30 AM – 6:30 PM, Sat 8:30 AM – 5:00 PM**, whereas [`careers.html`](file:///Users/macos/Downloads/offdahook/careers.html#L878) footer states **Tues–Sat 8:00 AM – 7:00 PM**. | **FAIL** *(Awaiting owner verification)* |
| **Placeholder Social Links** | Hero/footer social icon buttons in public pages link to generic `https://www.facebook.com` and `https://www.tiktok.com` rather than verified Off Da Hook profile URLs. | **FAIL** *(Design/link cleanup needs owner profiles)* |
