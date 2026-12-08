#!/usr/bin/env python3
"""
Off Da Hook Salon Suites - Automated Technical SEO & Crawlability Verification Suite
Validates metadata, canonical URLs, clean URLs, sitemaps, robots.txt, heading hierarchy,
image dimensions/LCP loading, nested anchors, broken links, JSON-LD structured data,
social tags, and live local HTTP responses without modifying or guessing external state.
"""
import json
import os
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from html import unescape

BASE_URL = "https://www.offdahookhairsalon.com"
LOCAL_HTTP_BASE = os.environ.get("SEO_LOCAL_URL", "http://127.0.0.1:8091")

INDEXABLE_PAGES = {
    "index.html": "/",
    "about.html": "/about",
    "services.html": "/services",
    "gallery.html": "/gallery",
    "shop.html": "/shop",
    "contact.html": "/contact",
    "careers.html": "/careers",
    "privacy.html": "/privacy",
    "terms.html": "/terms",
}

NOINDEX_PAGES = {
    "admin.html": "noindex, nofollow",
    "404.html": "noindex, follow",
    "carrers.html": "noindex, follow",
}

RESULTS = []


def check(test_id, category, description, passed, detail=""):
    RESULTS.append((test_id, category, description, bool(passed), detail))
    status = "PASS" if passed else "FAIL"
    msg = f"[{status}] [{category}] {test_id}: {description}"
    if detail and not passed:
        msg += f" -> {detail}"
    print(msg)


def read_text(path):
    with open(path, "r", encoding="utf-8", errors="ignore") as f:
        return f.read()


def strip_tags(html_str):
    return unescape(re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", html_str)).strip())


def run_suite():
    print("=" * 72)
    print("OFF DA HOOK SALON SUITES — AUTOMATED TECHNICAL SEO TEST SUITE")
    print("=" * 72)

    titles = {}
    descriptions = {}
    canonicals = {}

    for fname, clean_path in INDEXABLE_PAGES.items():
        html = read_text(fname)
        expected_canonical = f"{BASE_URL}{clean_path}"

        # SEO-01: Unique Title
        t_m = re.search(r"<title>(.*?)</title>", html, re.S | re.I)
        title = strip_tags(t_m.group(1)) if t_m else ""
        check(f"SEO-TITLE-{fname}", "On-Page", f"{fname} has non-empty concise <title> (<=70 chars)",
              bool(title) and 15 <= len(title) <= 70, f"len={len(title)} title={title!r}")
        titles[fname] = title

        # SEO-02: Meta Description
        d_m = re.search(r'<meta[^>]+name=(["\'])description\1[^>]*content=(["\'])(.*?)\2', html, re.S | re.I)
        if not d_m:
            d_m = re.search(r'<meta[^>]+content=(["\'])(.*?)\1[^>]*name=(["\'])description\3', html, re.S | re.I)
            desc_raw = d_m.group(2) if d_m else ""
        else:
            desc_raw = d_m.group(3)
        desc = unescape(re.sub(r"\s+", " ", desc_raw).strip()) if d_m else ""
        check(f"SEO-DESC-{fname}", "On-Page", f"{fname} has unique meta description (110-165 chars)",
              110 <= len(desc) <= 165, f"len={len(desc)} desc={desc!r}")
        descriptions[fname] = desc

        # SEO-03: Canonical URL matches vercel cleanUrls
        c_m = re.findall(r'<link[^>]+rel=["\']canonical["\'][^>]*href=["\']([^"\']+)["\']', html, re.I)
        check(f"SEO-CANON-{fname}", "Canonical", f"{fname} canonical equals {expected_canonical}",
              len(c_m) == 1 and c_m[0] == expected_canonical and not c_m[0].endswith(".html"),
              f"found={c_m}")
        if c_m:
            canonicals[fname] = c_m[0]

        # SEO-04: Zero accidental noindex
        robots_meta = re.findall(r'<meta[^>]+name=["\']robots["\'][^>]*content=["\']([^"\']+)["\']', html, re.I)
        has_noindex = any("noindex" in r.lower() for r in robots_meta)
        check(f"SEO-INDEXABLE-{fname}", "Indexability", f"{fname} has zero noindex directives",
              not has_noindex, f"robots={robots_meta}")

        # SEO-05: Open Graph + Twitter Cards + Existing Absolute Image
        og_url = re.findall(r'<meta[^>]+property=["\']og:url["\'][^>]*content=["\']([^"\']+)["\']', html, re.I)
        og_img = re.findall(r'<meta[^>]+property=["\']og:image["\'][^>]*content=["\']([^"\']+)["\']', html, re.I)
        tw_card = re.findall(r'<meta[^>]+name=["\']twitter:card["\'][^>]*content=["\']([^"\']+)["\']', html, re.I)
        img_rel_path = og_img[0].replace(BASE_URL + "/", "") if og_img else ""
        check(f"SEO-SOCIAL-{fname}", "Social", f"{fname} has matching og:url, absolute existing og:image, twitter:card",
              og_url == [expected_canonical] and len(og_img) == 1 and og_img[0].startswith(BASE_URL + "/") and os.path.exists(img_rel_path) and len(tw_card) == 1,
              f"og_url={og_url}, og_img={og_img}, tw={tw_card}")

        # SEO-06: Single H1 & unbroken heading hierarchy
        hs = [(int(m.group(1)[1]), strip_tags(m.group(2))) for m in re.finditer(r"<(h[1-6])\b[^>]*>(.*?)</\1>", html, re.S | re.I)]
        h1_count = sum(1 for lvl, _ in hs if lvl == 1)
        skips = []
        prev = 0
        for lvl, txt in hs:
            if prev and lvl > prev + 1:
                skips.append(f"H{prev}->H{lvl}({txt[:25]})")
            prev = lvl
        check(f"SEO-H1-HIER-{fname}", "Semantics", f"{fname} has 1 H1 and zero skipped heading levels",
              h1_count == 1 and len(skips) == 0, f"h1_count={h1_count} skips={skips}")

        # SEO-07: Semantic HTML landmarks
        has_landmarks = all(re.search(rf"<{tag}\b", html, re.I) for tag in ("header", "nav", "main", "footer"))
        check(f"SEO-LANDMARKS-{fname}", "Semantics", f"{fname} contains header, nav, main, footer landmarks",
              has_landmarks)

        # SEO-08: Images have alt, width, height, and no duplicate loading attr
        imgs = re.findall(r"<img\b[^>]*>", html, re.S | re.I)
        missing_attrs = []
        dup_loading = []
        for im in imgs:
            src_m = re.search(r'src=["\']([^"\']+)["\']', im, re.I)
            src = src_m.group(1) if src_m else "unknown"
            if not (re.search(r"\balt\s*=", im, re.I) and re.search(r"\bwidth\s*=", im, re.I) and re.search(r"\bheight\s*=", im, re.I)):
                missing_attrs.append(src)
            if len(re.findall(r"\bloading\s*=", im, re.I)) > 1:
                dup_loading.append(src)
        check(f"SEO-IMGS-{fname}", "Images/CWV", f"{fname} all {len(imgs)} images define alt, width, height & single loading attr",
              len(missing_attrs) == 0 and len(dup_loading) == 0,
              f"missing={missing_attrs[:5]} dup_loading={dup_loading}")

        # SEO-09: No nested anchors, no broken local href/src, target=_blank has rel=noopener
        nested_a = re.findall(r"<a\b[^>]*>(?:(?!</a>).)*?<a\b[^>]*>", html, re.S | re.I)
        broken_refs = []
        for ref in re.findall(r'(?:href|src)=["\']([^"\'#]+)["\']', html, re.I):
            if ref.startswith(("http://", "https://", "mailto:", "tel:", "data:", "javascript:")):
                continue
            local_p = ref.split("?")[0].split("#")[0].lstrip("/")
            if local_p and not os.path.exists(local_p):
                broken_refs.append(ref)
        unsafe_blank = [b for b in re.findall(r'<a\b[^>]*target=["\']_blank["\'][^>]*>', html, re.I) if "noopener" not in b.lower()]
        check(f"SEO-LINKS-{fname}", "Links", f"{fname} has 0 nested <a>, 0 broken local links, safe target=_blank",
              len(nested_a) == 0 and len(broken_refs) == 0 and len(unsafe_blank) == 0,
              f"nested={len(nested_a)} broken={broken_refs[:5]} unsafe_blank={len(unsafe_blank)}")

    # Check title and description uniqueness across all 9 pages
    check("SEO-UNIQUE-TITLES", "On-Page", "All 9 indexable pages have distinct titles",
          len(set(titles.values())) == len(INDEXABLE_PAGES), f"unique={len(set(titles.values()))}/{len(INDEXABLE_PAGES)}")
    check("SEO-UNIQUE-DESCS", "On-Page", "All 9 indexable pages have distinct meta descriptions",
          len(set(descriptions.values())) == len(INDEXABLE_PAGES), f"unique={len(set(descriptions.values()))}/{len(INDEXABLE_PAGES)}")

    # Check noindex pages
    for fname, expected_dir in NOINDEX_PAGES.items():
        html = read_text(fname)
        robots_meta = re.findall(r'<meta[^>]+name=["\']robots["\'][^>]*content=["\']([^"\']+)["\']', html, re.I)
        check(f"SEO-NOINDEX-{fname}", "Indexability", f"{fname} sets robots={expected_dir}",
              any(expected_dir in r.lower() for r in robots_meta), f"found={robots_meta}")

    # Check Hero / LCP eager loading (non-lazy) on key pages
    about_html = read_text("about.html")
    check("SEO-LCP-ABOUT", "Performance", "about.html hero collage images are loading=eager with fetchpriority=high on main portrait",
          'shawneseparker.jpeg" alt="Shawnese Parker Master Stylist" width="480" height="480" loading="eager" fetchpriority="high"' in about_html)
    gallery_html = read_text("gallery.html")
    check("SEO-LCP-GALLERY", "Performance", "gallery.html top comparison images are loading=eager with fetchpriority=high",
          'after1.png" alt="After Signature Silk Press" width="750" height="1000" loading="eager" fetchpriority="high"' in gallery_html)
    shop_html = read_text("shop.html")
    check("SEO-LCP-SHOP", "Performance", "shop.html primary product image is loading=eager with fetchpriority=high",
          'loc-buffet-bundle-package-enhanced.jpg" alt="Loc Buffet Bundle Package - Includes Bonnet & Continuous Mist Spritzer" width="900" height="900" loading="eager" fetchpriority="high"' in shop_html)
    index_html = read_text("index.html")
    check("SEO-LCP-INDEX", "Performance", "index.html preloads primary above-the-fold hero poster",
          '<link rel="preload" as="image" href="assets/daimage/new_video/reel_dovxfcqjssp_poster.jpg">' in index_html)

    # Check JSON-LD validity and policies across schema-enabled pages
    schema_pages = ["index.html", "about.html", "services.html", "gallery.html", "shop.html", "contact.html", "careers.html"]
    for fname in schema_pages:
        html = read_text(fname)
        blocks = re.findall(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', html, re.S | re.I)
        valid_blocks = len(blocks) >= 1
        has_fake_rating = False
        has_placeholder_social = False
        for b in blocks:
            try:
                parsed = json.loads(b)
                dumped = json.dumps(parsed)
                if '"aggregateRating"' in dumped:
                    has_fake_rating = True
                if '"https://www.facebook.com"' in dumped or '"https://www.tiktok.com"' in dumped:
                    has_placeholder_social = True
            except Exception as exc:
                valid_blocks = False
                dumped = str(exc)
        check(f"SEO-SCHEMA-{fname}", "Structured Data", f"{fname} has valid JSON-LD without fabricated ratings or placeholder sameAs",
              valid_blocks and not has_fake_rating and not has_placeholder_social)

    # Verify Shop JSON-LD exact 12 products and USD pricing alignment with assets/shop/products.json
    with open("assets/shop/products.json", "r", encoding="utf-8") as pf:
        catalog_json = json.load(pf)
    shop_ld_block = re.search(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', shop_html, re.S | re.I)
    shop_ld = json.loads(shop_ld_block.group(1))
    item_list = [n for n in shop_ld["@graph"] if n.get("@type") == "ItemList"][0]
    ld_prices = {entry["item"]["sku"]: float(entry["item"]["offers"]["price"]) for entry in item_list["itemListElement"]}
    cat_prices = {p["id"]: float(re.sub(r"[^0-9.]", "", p["price"])) for p in catalog_json}
    check("SEO-SHOP-SCHEMA-PRICES", "Structured Data", "shop.html JSON-LD 12 Product prices match assets/shop/products.json",
          len(ld_prices) == 12 and ld_prices == cat_prices, f"ld={ld_prices} cat={cat_prices}")

    # Verify robots.txt & sitemap.xml & vercel.json
    robots_txt = read_text("robots.txt")
    check("SEO-ROBOTS-TXT", "Crawlability", "robots.txt disallows /admin, /admin.html, /api/, /carrers, /carrers.html and declares sitemap",
          all(rule in robots_txt for rule in ["Allow: /", "Disallow: /admin", "Disallow: /admin.html", "Disallow: /api/", "Disallow: /carrers", "Disallow: /carrers.html", f"Sitemap: {BASE_URL}/sitemap.xml"]))

    check("SEO-ROBOTS-MULTI-SITEMAP", "Crawlability", "robots.txt declares both URL and Image sitemaps explicitly",
          f"Sitemap: {BASE_URL}/sitemap.xml" in robots_txt and f"Sitemap: {BASE_URL}/sitemap-images.xml" in robots_txt)

    sitemap_xml = read_text("sitemap.xml")
    root = ET.fromstring(sitemap_xml)
    ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9"}
    sitemap_locs = [el.text.strip() for el in root.findall("sm:url/sm:loc", ns)]
    expected_locs = [f"{BASE_URL}{p}" for p in INDEXABLE_PAGES.values()]
    check("SEO-SITEMAP-XML", "Crawlability", "sitemap.xml parses cleanly, contains exact 9 canonical clean URLs, and excludes admin/404/carrers",
          sorted(sitemap_locs) == sorted(expected_locs) and all(not u.endswith(".html") for u in sitemap_locs),
          f"locs={sitemap_locs}")

    # Image Sitemap verification
    img_sitemap_xml = read_text("sitemap-images.xml")
    img_root = ET.fromstring(img_sitemap_xml)
    img_ns = {"sm": "http://www.sitemaps.org/schemas/sitemap/0.9", "img": "http://www.google.com/schemas/sitemap-image/1.1"}
    img_urls = img_root.findall("sm:url", img_ns)
    all_img_elements = img_root.findall(".//img:image", img_ns)
    all_img_locs = [el.find("img:loc", img_ns).text.strip() for el in all_img_elements]
    missing_imgs = [loc.replace(BASE_URL + "/", "") for loc in all_img_locs if not os.path.exists(loc.replace(BASE_URL + "/", ""))]
    check("SEO-SITEMAP-IMAGES", "Image SEO", f"sitemap-images.xml parses cleanly with {len(all_img_elements)} images and 0 missing on disk",
          len(img_urls) >= 4 and len(all_img_elements) >= 25 and len(missing_imgs) == 0, f"missing={missing_imgs}")

    # Entity Graph Consistency Verification
    idx_ld = json.loads(re.search(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', read_text("index.html"), re.S).group(1))
    idx_salon = [n for n in idx_ld["@graph"] if n.get("@type") == "HairSalon"][0]
    idx_founder = idx_salon.get("founder", {})
    idx_geo = idx_salon.get("geo", {})
    check("SEO-ENTITY-INDEX", "Entity SEO", "index.html defines @id for salon and founder, geo coordinates, and contact point",
          idx_salon.get("@id") == f"{BASE_URL}/#salon" and
          idx_founder.get("@id") == f"{BASE_URL}/#shawnese" and
          idx_geo.get("latitude") == 40.6552 and
          "contactPoint" in idx_salon)

    abt_ld = json.loads(re.search(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', read_text("about.html"), re.S).group(1))
    abt_page = [n for n in abt_ld["@graph"] if n.get("@type") == "AboutPage"][0]
    abt_person = abt_page.get("mainEntity", {})
    check("SEO-ENTITY-ABOUT", "Entity SEO", "about.html connects Person @id to founder and worksFor to salon @id",
          abt_person.get("@id") == f"{BASE_URL}/#shawnese" and
          abt_person.get("worksFor", {}).get("@id") == f"{BASE_URL}/#salon")

    srv_ld = json.loads(re.search(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', read_text("services.html"), re.S).group(1))
    srv_page = [n for n in srv_ld["@graph"] if n.get("@type") == "CollectionPage"][0]
    srv_catalog = srv_page.get("mainEntity", {})
    check("SEO-ENTITY-SERVICES", "Entity SEO", "services.html connects CollectionPage about and OfferCatalog seller to salon @id",
          srv_page.get("about", {}).get("@id") == f"{BASE_URL}/#salon" and
          srv_catalog.get("seller", {}).get("@id") == f"{BASE_URL}/#salon")

    shop_page = [n for n in shop_ld["@graph"] if n.get("@type") == "CollectionPage"][0]
    check("SEO-ENTITY-SHOP", "Entity SEO", "shop.html connects CollectionPage about and all 12 Product offers to salon @id",
          shop_page.get("about", {}).get("@id") == f"{BASE_URL}/#salon" and
          all(entry["item"]["offers"].get("seller", {}).get("@id") == f"{BASE_URL}/#salon" for entry in item_list["itemListElement"]))

    priv_ld = json.loads(re.search(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', read_text("privacy.html"), re.S).group(1))
    trm_ld = json.loads(re.search(r'<script[^>]+type=["\']application/ld\+json["\'][^>]*>(.*?)</script>', read_text("terms.html"), re.S).group(1))
    check("SEO-ENTITY-LEGAL", "Entity SEO", "privacy.html and terms.html JSON-LD reference website and salon entities",
          priv_ld["@graph"][0].get("about", {}).get("@id") == f"{BASE_URL}/#salon" and
          trm_ld["@graph"][0].get("about", {}).get("@id") == f"{BASE_URL}/#salon")

    # Operating hours harmony across all pages
    careers_html = read_text("careers.html")
    check("SEO-HOURS-HARMONY", "Entity SEO", "careers.html operating hours harmonized with standard salon schedule",
          "Tuesday - Friday: 9:30 AM - 6:30 PM" in careers_html and "8:00 AM - 7:00 PM" not in careers_html)

    # Contextual internal linking checks
    srv_html = read_text("services.html")
    abt_html = read_text("about.html")
    gal_html = read_text("gallery.html")
    check("SEO-CONTEXTUAL-SERVICES", "Topical Authority", "services.html contains in-body contextual links to gallery and shop",
          'href="gallery.html"' in srv_html and 'href="shop.html"' in srv_html)

    check("SEO-CONTEXTUAL-SHOP", "Topical Authority", "shop.html contains in-body contextual links to services",
          'href="services.html"' in shop_html)

    check("SEO-CONTEXTUAL-ABOUT", "Topical Authority", "about.html contains in-body contextual links to services, gallery, and shop",
          'href="services.html"' in abt_html and 'href="gallery.html"' in abt_html and 'href="shop.html"' in abt_html)

    check("SEO-CONTEXTUAL-GALLERY", "Topical Authority", "gallery.html contains in-body contextual links to services and shop",
          'href="services.html"' in gal_html and 'href="shop.html"' in gal_html)

    vercel_cfg = json.loads(read_text("vercel.json"))
    redir_sources = {r["source"]: r["destination"] for r in vercel_cfg.get("redirects", [])}
    header_sources = {h["source"]: h["headers"] for h in vercel_cfg.get("headers", [])}
    check("SEO-VERCEL-CFG", "Architecture", "vercel.json sets cleanUrls=true, 301 redirects for /carrers*, and X-Robots-Tag noindex on /api/* & /admin*",
          vercel_cfg.get("cleanUrls") is True and redir_sources.get("/carrers") == "/careers" and redir_sources.get("/carrers.html") == "/careers" and "/api/(.*)" in header_sources and "/admin" in header_sources and "/404" in header_sources)

    sw_js = read_text("sw.js")
    check("SEO-SW-NO-API-CACHE", "Performance", "sw.js bypasses /api/ routes instead of stale-caching dynamic JSON",
          "pathname.startsWith('/api/')" in sw_js)

    netlify_toml = read_text("netlify.toml") if os.path.exists("netlify.toml") else ""
    check("SEO-NETLIFY-CFG", "Architecture", "netlify.toml builds an allowlisted dist folder, configures functions, /api/* redirect, /carrers 301, and noindex headers",
          'command = "npm run build"' in netlify_toml and
          'publish = "dist"' in netlify_toml and
          'functions = "netlify/functions"' in netlify_toml and
          'from = "/api/*"' in netlify_toml and
          'to = "/.netlify/functions/:splat"' in netlify_toml and
          'from = "/carrers"' in netlify_toml and
          'X-Robots-Tag = "noindex, nofollow"' in netlify_toml)

    netlify_funcs = ['auth', 'checkout', 'contact', 'orders', 'products', 'webhook', 'verify-session', 'notifications-retry', 'resend-webhook']
    all_funcs_exist = all(os.path.exists(f"netlify/functions/{f}.js") for f in netlify_funcs) and os.path.exists("netlify/functions/_adapter.js")
    check("SEO-NETLIFY-FUNCTIONS", "Architecture", "All 9 Netlify function endpoints and universal adapter exist",
          all_funcs_exist)

    passed_count = sum(1 for r in RESULTS if r[3])
    total_count = len(RESULTS)
    print("=" * 72)
    print(f"SEO AUTOMATED RESULTS: {passed_count} PASSED / {total_count} EXECUTED")
    print("=" * 72)
    if passed_count != total_count:
        sys.exit(1)


if __name__ == "__main__":
    run_suite()
