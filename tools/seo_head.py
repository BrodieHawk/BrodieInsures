"""Rewrites the search-related <head> tags on every page.

Run from the repo root:  python3 tools/seo_head.py
Safe to run again: it replaces its own block (between the SEO markers) each time.
New blog posts are handled by tools/new_post.py, which calls this module.
"""
import html as htmllib
import json
import re
import subprocess
from datetime import date
from pathlib import Path

SITE = "https://brodieinsures.com"
ROOT = Path(__file__).resolve().parent.parent
DEFAULT_IMAGE = "assets/homeowners-house.jpg"
CITIES = ["Granite Bay", "Roseville", "Rocklin", "Folsom", "El Dorado Hills"]

AGENCY_ID = SITE + "/#agency"
PERSON_ID = SITE + "/about#brodie"

AGENCY = {
    "@context": "https://schema.org",
    "@type": "InsuranceAgency",
    "@id": AGENCY_ID,
    "name": "BrodieInsures",
    "alternateName": "Brodie Williams, Insurance Agent",
    "url": SITE + "/",
    "telephone": "+1-916-577-3401",
    "email": "brodie@placerwest.com",
    "image": SITE + "/assets/brodie-portrait-900.jpg",
    "logo": SITE + "/assets/brodie-favicon.png",
    "description": "Brodie Williams is a Granite Bay-based insurance agent with Placer West Insurance Services, "
                   "meeting clients by phone or in person by appointment and helping households compare home, auto, renters, umbrella and business insurance.",
    "address": {"@type": "PostalAddress", "addressLocality": "Granite Bay", "addressRegion": "CA", "addressCountry": "US"},
    "areaServed": [{"@type": "City", "name": c + ", CA"} for c in CITIES] + [{"@type": "State", "name": "California"}],
    "parentOrganization": {"@type": "InsuranceAgency", "name": "Placer West Insurance Services", "url": "https://www.placerwest.com", "address": {"@type": "PostalAddress", "streetAddress": "595 McBean Park Dr", "addressLocality": "Lincoln", "addressRegion": "CA", "postalCode": "95648", "addressCountry": "US"}},
    "employee": {"@id": PERSON_ID},
    "knowsAbout": ["Homeowners insurance", "Auto insurance", "Renters insurance", "Umbrella insurance",
                   "Business insurance", "California FAIR Plan"],
    "sameAs": ["https://www.instagram.com/brodieinsures/"],
}

PERSON = {
    "@context": "https://schema.org",
    "@type": "Person",
    "@id": PERSON_ID,
    "name": "Brodie Williams",
    "jobTitle": "Insurance Agent",
    "url": SITE + "/about",
    "image": SITE + "/assets/brodie-portrait-900.jpg",
    "telephone": "+1-916-577-3401",
    "worksFor": {"@id": AGENCY_ID},
    "homeLocation": {"@type": "Place", "name": "Granite Bay, CA"},
    "sameAs": ["https://www.instagram.com/brodieinsures/"],
}

# Page -> (title, description). Blog posts are read from their own markup instead.
PAGES = {
    "index.html": ("Insurance Agent in Granite Bay & Roseville, CA | BrodieInsures",
                   "Brodie Williams is an insurance agent in Granite Bay helping families in Roseville, Rocklin, "
                   "Folsom and El Dorado Hills compare home and auto insurance."),
    "about.html": ("About Brodie Williams of Placer West Insurance | BrodieInsures",
                   "Meet Brodie Williams, a Granite Bay-based insurance agent with Placer West Insurance Services "
                   "who helps local homeowners and drivers compare coverage."),
    "home.html": ("Home Insurance in Granite Bay, Roseville & Folsom | BrodieInsures",
                  "Compare homeowners insurance in Granite Bay, Roseville, Folsom and across California with a "
                  "local agent, including options outside the FAIR Plan."),
    "auto.html": ("Auto Insurance in Granite Bay & Roseville, CA | BrodieInsures",
                  "Compare California auto insurance with a local Granite Bay agent. Get help with limits, "
                  "deductibles and bundling your car with your home policy."),
    "rental.html": ("Renters Insurance in Granite Bay & Roseville, CA | BrodieInsures",
                    "Renters insurance for your belongings and liability. Compare options with a Granite Bay agent "
                    "and ask whether bundling with auto makes sense for you."),
    "umbrella.html": ("Umbrella Insurance in Granite Bay & Roseville, CA | BrodieInsures",
                      "Umbrella insurance adds liability protection above your home and auto policies. Compare "
                      "limits with a local agent in Granite Bay, CA."),
    "business.html": ("Business Insurance in Granite Bay & Roseville | BrodieInsures",
                      "Compare business insurance in California with a Granite Bay agent who reviews your "
                      "operations, contracts and required limits with you."),
    "coverage.html": ("Personal and Business Insurance in California | BrodieInsures",
                      "Explore home, auto, renters, umbrella and business insurance with a local California agent. "
                      "See what each policy covers and request a free quote."),
    "contact.html": ("Contact Brodie Williams | Insurance Agent in Granite Bay, CA",
                     "Call, text or email Brodie Williams, an insurance agent in Granite Bay, CA, about home, auto, "
                     "renters, umbrella or business coverage."),
    "quote.html": ("Free Home & Auto Insurance Quote, Granite Bay CA | BrodieInsures",
                   "Request a free home, auto, renters, umbrella or business insurance quote from Brodie Williams, "
                   "a local agent based in Granite Bay, CA."),
    "testimonials.html": ("Client Reviews of Brodie Williams, Granite Bay | BrodieInsures",
                          "Read reviews from clients who worked with Brodie Williams, a Granite Bay insurance agent, "
                          "on home and auto coverage, and share your own experience."),
    "resources.html": ("Insurance Carriers | BrodieInsures",
                       "Insurance carriers and partners available through Brodie Williams and Placer West Insurance "
                       "Services, including Mercury, Travelers and Progressive."),
    "blog.html": ("California Home and Auto Insurance Blog | BrodieInsures",
                  "Insurance news and practical guides for California homeowners and drivers from Brodie Williams, "
                  "a Granite Bay insurance agent."),
    "privacy.html": ("Privacy Policy | BrodieInsures",
                     "How BrodieInsures collects, uses and protects the information you share when you request a "
                     "quote or contact Brodie Williams."),
    "thank-you.html": ("Thank You | BrodieInsures", "Thanks for reaching out to Brodie Williams."),
}
NOINDEX = {"thank-you.html", "admin.html"}

WEBSITE = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    "@id": SITE + "/#website",
    "name": "BrodieInsures",
    "url": SITE + "/",
    "publisher": {"@id": AGENCY_ID},
    "inLanguage": "en-US",
}

SERVICES = {
    "home.html": "Homeowners insurance",
    "auto.html": "Auto insurance",
    "rental.html": "Renters insurance",
    "umbrella.html": "Umbrella insurance",
    "business.html": "Business insurance",
}

START = "<!-- SEO:start (generated by tools/seo_head.py) -->"
END = "<!-- SEO:end -->"


def plain(s):
    """Text read back from the page: undo HTML escaping (repeatedly, to repair older double-escaping)."""
    prev = None
    while prev != s:
        prev, s = s, htmllib.unescape(s)
    return s


def esc(s):
    return (s.replace("&", "&amp;").replace('"', "&quot;").replace("<", "&lt;").replace(">", "&gt;"))


def git_date(path, first=False):
    args = ["git", "log", "--format=%cs"]
    if first:
        args += ["--diff-filter=A"]
    out = subprocess.run(args + ["--", path], cwd=ROOT, capture_output=True, text=True).stdout.split()
    if not out:
        return date.today().isoformat()
    return out[-1] if first else out[0]


def is_post(html):
    return 'class="blog-article"' in html


def post_info(name, html):
    h1 = re.search(r"<h1[^>]*>(.*?)</h1>", html, re.S)
    headline = re.sub(r"<[^>]+>", "", h1.group(1)).strip() if h1 else name
    desc = re.search(r'<meta name="description" content="(.*?)"', html, re.S)
    cover = re.search(r'<img class="blog-cover" src="([^"]+)"', html)
    published = re.search(r'<meta name="article:published" content="([\d-]+)"', html)
    return {
        "title": plain(re.search(r"<title>(.*?)</title>", html, re.S).group(1).strip()),
        "headline": headline,
        "description": plain(desc.group(1).strip()) if desc else "",
        "image": cover.group(1) if cover else DEFAULT_IMAGE,
        "published": published.group(1) if published else git_date(name, first=True),
    }


def page_url(name):
    """Cloudflare serves pages without .html (about.html redirects to /about),
    so canonicals, the sitemap and structured data use the final address."""
    return SITE + "/" if name == "index.html" else f"{SITE}/{name[:-5]}"


def build_block(name, html):
    url = page_url(name)
    graphs = []
    if is_post(html):
        info = post_info(name, html)
        title, desc, image, og_type = info["title"], info["description"], info["image"], "article"
        graphs.append({
            "@context": "https://schema.org",
            "@type": "BlogPosting",
            "headline": info["headline"],
            "description": desc,
            "image": f"{SITE}/{image}",
            "datePublished": info["published"],
            "dateModified": max(info["published"], git_date(name)),
            "author": {"@type": "Person", "@id": PERSON_ID, "name": "Brodie Williams", "url": SITE + "/about"},
            "publisher": {"@id": AGENCY_ID},
            "mainEntityOfPage": url,
        })
    else:
        title, desc = PAGES.get(name, (None, None))
        if not title:
            t = re.search(r"<title>(.*?)</title>", html, re.S)
            d = re.search(r'<meta name="description" content="(.*?)"', html, re.S)
            title, desc = (plain(t.group(1).strip()) if t else name), (plain(d.group(1).strip()) if d else "")
        image, og_type = DEFAULT_IMAGE, "website"
        if name == "index.html":
            graphs += [AGENCY, WEBSITE]
        if name == "about.html":
            graphs.append({"@context": "https://schema.org", "@type": "AboutPage", "url": url,
                           "name": title, "mainEntity": {k: v for k, v in PERSON.items() if k != "@context"}})
        if name == "contact.html":
            graphs.append({"@context": "https://schema.org", "@type": "ContactPage", "url": url,
                           "name": title, "mainEntity": {"@id": AGENCY_ID}})
        if name == "blog.html":
            graphs.append({"@context": "https://schema.org", "@type": "CollectionPage", "url": url,
                           "name": title, "description": desc, "publisher": {"@id": AGENCY_ID},
                           "isPartOf": {"@id": SITE + "/#website"}, "inLanguage": "en-US"})
        if name in SERVICES:
            graphs.append({
                "@context": "https://schema.org",
                "@type": "Service",
                "serviceType": SERVICES[name],
                "name": SERVICES[name] + " in California",
                "url": url,
                "provider": {"@id": AGENCY_ID},
                "areaServed": [{"@type": "City", "name": c + ", CA"} for c in CITIES],
            })

    lines = [START, f"    <title>{esc(title)}</title>"]
    if desc:
        lines.append(f'    <meta name="description" content="{esc(desc)}">')
    if name in NOINDEX:
        lines.append('    <meta name="robots" content="noindex">')
    else:
        lines += [
            f'    <link rel="canonical" href="{url}">',
            f'    <meta property="og:type" content="{og_type}">',
            '    <meta property="og:site_name" content="BrodieInsures">',
            f'    <meta property="og:title" content="{esc(title)}">',
            f'    <meta property="og:description" content="{esc(desc)}">',
            f'    <meta property="og:url" content="{url}">',
            f'    <meta property="og:image" content="{SITE}/{image}">',
            '    <meta name="twitter:card" content="summary_large_image">',
        ]
    for g in graphs:
        lines.append('    <script type="application/ld+json">' + json.dumps(g, ensure_ascii=False) + "</script>")
    lines.append("    " + END)
    return "\n".join(lines)


def apply(name):
    path = ROOT / name
    html = path.read_text()
    # Capture the post's own description before removing old tags.
    block = build_block(name, html)
    if START in html:
        html = re.sub(re.escape(START) + r".*?" + re.escape(END), lambda m: block.strip(), html, count=1, flags=re.S)
    else:
        html = re.sub(r"[ \t]*<title>.*?</title>\n?", "", html, count=1, flags=re.S)
        html = re.sub(r'[ \t]*<meta name="description" content=".*?">\n?', "", html, count=1, flags=re.S)
        html = re.sub(r'[ \t]*<link rel="canonical"[^>]*>\n?', "", html)
        html = re.sub(r'[ \t]*<meta name="robots"[^>]*>\n?', "", html)
        html = re.sub(r'(<meta name="viewport"[^>]*>\n)', lambda m: m.group(1) + "    " + block.strip() + "\n", html, count=1)
    path.write_text(html)


def write_sitemap():
    pages = sorted(p.name for p in ROOT.glob("*.html") if p.name not in NOINDEX)
    order = ["index.html"] + [p for p in pages if p != "index.html"]
    rows = []
    for name in order:
        loc = page_url(name)
        rows.append(f"    <url><loc>{loc}</loc><lastmod>{git_date(name)}</lastmod></url>")
    (ROOT / "sitemap.xml").write_text('<?xml version="1.0" encoding="UTF-8"?>\n'
                                      '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
                                      + "\n".join(rows) + "\n</urlset>\n")


def run_all():
    for p in sorted(ROOT.glob("*.html")):
        apply(p.name)
    write_sitemap()


if __name__ == "__main__":
    run_all()
    print("SEO tags and sitemap updated.")
