# OFF DA HOOK SALON SUITES — REMAINING SEO & PERFORMANCE RECOMMENDATIONS
**Date:** November 12, 2026  
**Scope:** Items intentionally **not** auto-implemented because they require owner decisions, external DNS/credentials, or visible design/copy changes.

---

## 1. High-Priority Owner Decisions Required

1. **Resolve Custom Domain DNS vs. `offdahook.vercel.app` Canonical Host (`BLOCKER`):**  
   The codebase currently sets `canonical`, `og:url`, `sitemap.xml`, `robots.txt`, and JSON-LD to `https://www.offdahookhairsalon.com`. If `offdahookhairsalon.com` is not yet pointed to Vercel in DNS, search engines crawling `https://offdahook.vercel.app/` will defer indexing to `www.offdahookhairsalon.com`. Either connect `www.offdahookhairsalon.com` in Vercel + DNS before requesting GSC indexing, or explicitly authorize switching canonicals/sitemap to `https://offdahook.vercel.app`.
2. **Reconcile Conflicting Operating Hours (`careers.html` line 878):**  
   Five pages (`about.html`, `contact.html`, `gallery.html`, `services.html`, `shop.html`) state **Tue–Fri 9:30 AM – 6:30 PM, Sat 8:30 AM – 5:00 PM**, whereas [`careers.html`](file:///Users/macos/Downloads/offdahook/careers.html#L878) footer states **Tues–Sat 8:00 AM – 7:00 PM**. Confirm authoritative salon hours so `careers.html` can be corrected cleanly.
3. **Replace Generic Social Links (`facebook.com`, `tiktok.com`):**  
   Hero/footer icons on public pages link to generic `https://www.facebook.com` and `https://www.tiktok.com` homepages. Provide Shawnese's actual Facebook/TikTok profile URLs (or approve removing unused icons) and append verified URLs to `HairSalon.sameAs` JSON-LD.

---

## 2. Technical & Performance Recommendations (For Next Authorized Cycle)

1. **Direct Clean URL Internal Links vs. `308` Redirects on Vercel:**  
   Because `vercel.json` enables `"cleanUrls": true`, internal `<a href="about.html">` links trigger one `308` redirect (`/about.html -> /about`) on Vercel. They were preserved so local `python3 -m http.server` testing (per `readme.md`) continues working cleanly. Once deployed on Vercel (`npm start` uses `serve`), updating internal `<a href="...">` links from `*.html` to clean routes (`/about`, `/services`, etc.) would eliminate internal redirect hops.
2. **Video & Image Payload Optimization (`styles.css` / `assets/videos` / `assets/daimage`):**  
   - Several `.mp4` reels in `assets/videos/` are 3 MB – 8.2 MB (`reel_dbwzpbrnhzl.mp4` 8.2 MB, `reel_dydkjbezfyu.mp4` 6.8 MB), and main page `index.html` is ~195 KB with `styles.css` at ~193 KB and `main.js` at ~184 KB. Converting large raster `.jpeg`/`.png` gallery images to `.webp`/`.avif` with `<picture>` fallbacks and compressing hero/gallery videos can reduce transfer weight once tested in Lighthouse.
   - Adding `content-visibility: auto` on below-the-fold sections and auditing unused CSS in `styles.css` can further improve INP/LCP on mobile devices after baseline Lighthouse measurement.
3. **Service Card Typo & Pricing Formatting Cleanup (Requires Content Approval):**  
   In [`services.html`](file:///Users/macos/Downloads/offdahook/services.html), a few imported StyleSeat titles contain raw capitalization/spelling typos (e.g., `"Natural hair triim"`, `"Wig custmization"`, `"loc retwist"`). Normalizing capitalization/typos improves perceived quality and keyword clarity once Shawnese approves copy edits.
4. **Individual Product & Service Landing Pages (Optional Future Growth):**  
   Currently all 12 products live cleanly on `/shop` and all services live on `/services`. If Shawnese wants dedicated organic landing pages targeting specific high-value keywords (e.g., `/services/silk-press-rosedale`, `/services/microlocs-queens`, `/shop/xxxtra-strength-regrowth-serum`), that should be planned separately with approved copy and design.
5. **Visual QA & Lighthouse Benchmarking on Vercel Preview (`NOT TESTED` Locally):**  
   Capture real Chromium `1440×900` and `390×844` screenshots, inspect `curl -I` HTTP status codes and `X-Robots-Tag` headers on the deployed Preview URL, validate live JSON-LD via Google Rich Results Test, and record actual Lighthouse LCP/INP/CLS scores.
