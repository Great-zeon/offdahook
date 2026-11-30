# OFF DA HOOK SALON SUITES — GOOGLE SEARCH CONSOLE & ANALYTICS SETUP GUIDE
**Prepared For:** Shawnese Parker & Lead Developer  
**Date:** November 12, 2026  
**Prerequisite:** Confirm final live domain (`https://www.offdahookhairsalon.com/` vs. `https://offdahook.vercel.app/`) before adding or verifying a Search Console property.

---

## 1. Domain & DNS Verification Before Search Console Setup

1. Confirm `offdahookhairsalon.com` ownership and connect `www.offdahookhairsalon.com` (and apex `offdahookhairsalon.com` redirecting `301` -> `https://www.offdahookhairsalon.com`) inside **Vercel Project Settings → Domains**.
2. Once `https://www.offdahookhairsalon.com/` resolves with valid HTTPS and `curl -I https://www.offdahookhairsalon.com/sitemap.xml` returns `HTTP 200`, proceed to Search Console below. *(If launch proceeds temporarily on `https://offdahook.vercel.app/`, update `canonical`, `og:url`, JSON-LD URLs, `robots.txt`, and `sitemap.xml` to `https://offdahook.vercel.app` first so canonicals match the live host.)*

---

## 2. Google Search Console (GSC) Onboarding Steps

1. Sign in to [Google Search Console](https://search.google.com/search-console) under Shawnese's official Google account (`offdahookhairsalon@gmail.com` or her business Google Workspace account).
2. **Add Property:**
   - Recommended: Choose **Domain property** (`offdahookhairsalon.com`) so `www`, non-`www`, and all subdomains are covered under one verification record.
   - Alternative (URL-prefix only, e.g. for `https://offdahook.vercel.app/`): Choose **URL prefix** and upload Google's HTML verification file or add the DNS TXT / meta tag after owner sign-off.
3. **Verify Ownership via DNS:**
   - Copy the exact `google-site-verification=...` TXT record provided by Google Search Console and add it to the domain's registrar DNS zone. Click **Verify**.
4. **Submit Sitemap:**
   - Open **Indexing → Sitemaps**, enter `sitemap.xml` (`https://www.offdahookhairsalon.com/sitemap.xml`), and click **Submit**.
   - Confirm status shows **Success** and lists **9 discovered URLs** (`/`, `/services`, `/shop`, `/about`, `/gallery`, `/contact`, `/careers`, `/privacy`, `/terms`).
5. **Inspect Priority Pages & Request Indexing:**
   - Run **URL Inspection** on `/`, `/services`, `/shop`, and `/contact` -> **Test Live URL** -> verify **"URL is available to Google"** and **User-declared canonical == Google-selected canonical** -> click **Request Indexing**.
6. **Monitor Coverage & Core Web Vitals:**
   - Weekly during the first 30 days, inspect **Pages (Indexing)** for any `Page with redirect`, `Duplicate without user-selected canonical`, or `Blocked by robots.txt` anomalies, plus **Enhancements / Merchant Listings / Core Web Vitals / Search Results (clicks, impressions, CTR, average position)**.

---

## 3. Google Analytics 4 (GA4) Readiness (Optional — Requires Owner Consent & Measurement ID)

No GA4 measurement ID is present or invented in the repository. When Shawnese creates a GA4 property (`G-XXXXXXXXXX`):
- Load `https://www.googletagmanager.com/gtag/js?id=<REAL_MEASUREMENT_ID>` with `async` in `<head>` across the 9 public pages (or via Vercel Analytics / lightweight consented tag).
- Do **not** add tracking scripts to `admin.html`.
- Update [`privacy.html`](file:///Users/macos/Downloads/offdahook/privacy.html) if cookie-based analytics are enabled.

---

## 4. Google Business Profile (GBP) Alignment Checklist

Do not create a duplicate Google Business Profile if one already exists for `Off Da Hook Salon Suites` / `Off Da Hook Hair Salon`. In the owner's verified GBP dashboard:
1. Ensure Business Name (`Off Da Hook Salon Suites`), Address (`25300 Rockaway Blvd, Suite #192, Rosedale, NY 11422`), Phone (`(347) 238-1602`), and Primary Category (`Hair salon`) match the website and `HairSalon` JSON-LD identically.
2. Confirm exact hours in GBP match the hours shown on [`contact.html`](file:///Users/macos/Downloads/offdahook/contact.html) (`Tue–Fri 9:30 AM – 6:30 PM`, `Sat 8:30 AM – 5:00 PM`) and update [`careers.html`](file:///Users/macos/Downloads/offdahook/careers.html#L878) if needed.
3. Point the GBP **Website** field to `https://www.offdahookhairsalon.com/` and **Appointment link** to `https://www.styleseat.com/m/v/stylist101` or `https://www.offdahookhairsalon.com/contact`.
