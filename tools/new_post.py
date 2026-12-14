"""Publish a blog post from a JSON file.

    python3 tools/new_post.py drafts/my-post.json

The JSON file holds:
  slug          url name, lowercase-with-hyphens (becomes slug.html)
  title         headline shown on the page (H1)
  seo_title     <title> for Google, about 60 characters, ends with " | BrodieInsures"
  description   meta description, 120-155 characters
  category      eyebrow label: "Market update", "Homeowners insurance", "Auto insurance" or "Wildfire and home safety"
  card_summary  one or two sentences for the blog page card
  takeaway      short "where to start" box text
  takeaway_label  optional, defaults to "The short version"
  body_html     article body: <p>, <h2 id="...">, <ul>/<li>, <a href="..."> only
  cta_text      button text, for example "Request a home quote"
  cta_href      for example "quote.html?type=Home"
  image         one of the files in assets/ (see IMAGES below), or omit to pick by category
  image_alt     alt text for the image
  sources       list of {"title": "...", "url": "https://..."}
  date          optional YYYY-MM-DD, defaults to today (Pacific time)

The script writes slug.html, adds the post to the top of blog.html, refreshes the
homepage guides row, updates tools/posts.json, and regenerates SEO tags and the sitemap.
"""
import html
import json
import re
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import seo_head  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
TEMPLATE = ROOT / "tools" / "post_template.html"
LOG = ROOT / "tools" / "posts.json"

IMAGES = {
    "Homeowners insurance": [("assets/homeowners-house.jpg", "Craftsman-style home with a landscaped front yard"),
                             ("assets/blog-home-coverage.jpg", "Single-family home with a front yard"),
                             ("assets/blog-homebuyer.jpg", "House in a residential neighborhood")],
    "Market update": [("assets/blog-home-coverage.jpg", "Single-family home with a front yard"),
                      ("assets/homeowners-house.jpg", "Craftsman-style home with a landscaped front yard"),
                      ("assets/blog-homebuyer.jpg", "House in a residential neighborhood")],
    "Wildfire and home safety": [("assets/homeowners-house.jpg", "Home surrounded by oak trees"),
                                 ("assets/blog-home-coverage.jpg", "Single-family home with a front yard")],
    "Auto insurance": [("assets/france-auto-overlook.jpg", "Cars parked at a coastal overlook")],
}
CTA_TYPES = {"Home", "Auto", "Renters", "Umbrella", "Business"}
ALLOWED_TAGS = {"p", "h2", "h3", "ul", "ol", "li", "a", "strong", "em", "br"}


def fail(msg):
    sys.exit("new_post.py: " + msg)


def pacific_today():
    return (datetime.now(timezone.utc) - timedelta(hours=8)).date().isoformat()


def check_body(body):
    for tag in re.findall(r"</?([a-zA-Z0-9]+)", body):
        if tag.lower() not in ALLOWED_TAGS:
            fail(f"body_html uses <{tag}>; only {sorted(ALLOWED_TAGS)} are allowed")
    if re.search(r"<script|on\w+=|style=", body, re.I):
        fail("body_html must not contain scripts, event handlers or inline styles")
    for href in re.findall(r'href="([^"]+)"', body):
        if href.startswith("http") and not href.startswith("https://"):
            fail(f"link must be https: {href}")
        if not href.startswith("https://") and not (ROOT / href.split("?")[0].split("#")[0]).exists():
            fail(f"internal link points to a missing page: {href}")
    if body.count("<h2") < 2:
        fail("body_html needs at least two <h2> sections")
    words = len(re.sub(r"<[^>]+>", " ", body).split())
    if words < 500:
        fail(f"body is {words} words; write at least 500")
    return words


def indent(block, spaces):
    pad = " " * spaces
    return "\n".join(pad + line.strip() if line.strip() else "" for line in block.strip().splitlines())


def related_cards(posts, exclude):
    cards = []
    for p in posts:
        if p["slug"] == exclude:
            continue
        cards.append(
            f'<a class="blog-guide-link" href="{p["slug"]}.html">\n'
            f'    <img src="{p["image"]}" alt="{html.escape(p["image_alt"])}" loading="lazy">\n'
            f'    <span>{html.escape(p["title"])} <span aria-hidden="true">↗</span></span>\n'
            f"</a>")
        if len(cards) == 2:
            break
    return "\n".join(cards)


def load_log():
    if LOG.exists():
        return json.loads(LOG.read_text())
    return []


def update_blog_index(post):
    path = ROOT / "blog.html"
    s = path.read_text()
    marker = '<section class="wrap section blog-posts" aria-label="Blog articles">'
    if marker not in s:
        fail("could not find the article list in blog.html")
    # The old featured card becomes a regular card.
    s = s.replace('<article class="blog-post-card blog-featured">', '<article class="blog-post-card">', 1)
    s = re.sub(r'<a class="btn" href="([^"]+\.html)">([^<]*)<span aria-hidden="true">↗</span></a>',
               r'<a class="blog-read" href="\1">\2<span aria-hidden="true">↗</span></a>', s, count=1)
    card = f'''
            <article class="blog-post-card blog-featured">
                <img class="blog-cover" src="{post["image"]}" alt="{html.escape(post["image_alt"])}">
                <div class="blog-post-copy">
                    <p class="eyebrow">{html.escape(post["category"])}</p>
                    <h2><a href="{post["slug"]}.html">{html.escape(post["title"])}</a></h2>
                    <p>{html.escape(post["card_summary"])}</p>
                    <a class="btn" href="{post["slug"]}.html">Read the article <span aria-hidden="true">↗</span></a>
                </div>
            </article>'''
    s = s.replace(marker, marker + card, 1)
    path.write_text(s)


def update_home_guides(posts):
    path = ROOT / "index.html"
    s = path.read_text()
    m = re.search(r'(<div class="blog-guide-grid">)(.*?)(\n\s*</div>\n\s*</div>\n\s*</section>)', s, re.S)
    if not m:
        return
    cards = []
    for p in posts[:3]:
        cards.append(
            f'                    <a class="blog-guide-link" href="{p["slug"]}.html">\n'
            f'                        <img src="{p["image"]}" alt="{html.escape(p["image_alt"])}" loading="lazy">\n'
            f'                        <span>{html.escape(p["short_title"])} <span aria-hidden="true">↗</span></span>\n'
            f'                    </a>')
    s = s[:m.start(2)] + "\n" + "\n".join(cards) + s[m.end(2):]
    path.write_text(s)


def main(src):
    data = json.loads(Path(src).read_text())
    for key in ("slug", "title", "seo_title", "description", "category", "card_summary", "takeaway",
                "body_html", "cta_text", "cta_href", "sources"):
        if not data.get(key):
            fail(f"missing {key}")
    slug = data["slug"]
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug):
        fail("slug must be lowercase words joined by hyphens")
    out = ROOT / f"{slug}.html"
    if out.exists():
        fail(f"{slug}.html already exists; choose a new slug")
    if not 110 <= len(data["description"]) <= 160:
        fail(f"description is {len(data['description'])} characters; aim for 120-155")
    if len(data["sources"]) < 2:
        fail("list at least two sources")
    for src_item in data["sources"]:
        if not src_item.get("url", "").startswith("https://"):
            fail(f"source needs an https url: {src_item}")
    if not data["cta_href"].startswith("quote.html"):
        fail("cta_href should point to quote.html")
    words = check_body(data["body_html"])

    log = load_log()
    category = data["category"]
    if not data.get("image"):
        choices = IMAGES.get(category, IMAGES["Homeowners insurance"])
        last = log[0]["image"] if log else ""
        pick = next((c for c in choices if c[0] != last), choices[0])
        data["image"] = pick[0]
        data["image_alt"] = data.get("image_alt") or pick[1]
    if not (ROOT / data["image"]).exists():
        fail(f"image {data['image']} does not exist")
    day = data.get("date") or pacific_today()
    date_text = datetime.strptime(day, "%Y-%m-%d").strftime("%B %-d, %Y")

    sources = "\n".join(
        f'                        <li><a href="{html.escape(s["url"])}">{html.escape(s["title"])}</a></li>'
        for s in data["sources"])
    page = TEMPLATE.read_text()
    fills = {
        "SEO_TITLE": html.escape(data["seo_title"]),
        "DESCRIPTION": html.escape(data["description"]),
        "DATE": day,
        "DATE_TEXT": date_text,
        "CATEGORY": html.escape(category),
        "TITLE": html.escape(data["title"]),
        "IMAGE": data["image"],
        "IMAGE_ALT": html.escape(data["image_alt"]),
        "TAKEAWAY_LABEL": html.escape(data.get("takeaway_label") or "The short version"),
        "TAKEAWAY": html.escape(data["takeaway"]),
        "BODY": indent(data["body_html"], 16),
        "CTA_HREF": data["cta_href"],
        "CTA_TEXT": html.escape(data["cta_text"]),
        "SOURCES": sources,
        "RELATED": "",
    }
    entry = {
        "slug": slug, "title": data["title"], "short_title": data.get("short_title") or data["title"],
        "category": category, "date": day, "image": data["image"], "image_alt": data["image_alt"],
        "sources": [s["url"] for s in data["sources"]], "topic": data.get("topic", ""),
        "card_summary": data["card_summary"],
    }
    posts = [entry] + log
    shown = [p for p in posts if not p.get("unpublished")]  # see tools/manage_post.py
    fills["RELATED"] = indent(related_cards(shown, slug), 20)
    for k, v in fills.items():
        page = page.replace("{{" + k + "}}", v)
    if "{{" in page:
        fail("template placeholder left unfilled: " + re.search(r"\{\{\w+\}\}", page).group(0))
    # All-or-nothing: if any step fails, restore every file this run touched.
    touched = [ROOT / "blog.html", ROOT / "index.html", LOG, ROOT / "sitemap.xml"]
    backup = {p: p.read_text() for p in touched if p.exists()}
    try:
        out.write_text(page)
        update_blog_index(entry)
        update_home_guides(shown)
        LOG.write_text(json.dumps(posts, indent=2, ensure_ascii=False) + "\n")
        seo_head.apply(f"{slug}.html")
        seo_head.apply("blog.html")
        seo_head.write_sitemap()
    except Exception:
        out.unlink(missing_ok=True)
        for p, text in backup.items():
            p.write_text(text)
        raise
    print(f"Published {slug}.html ({words} words).")


if __name__ == "__main__":
    if len(sys.argv) != 2:
        fail("usage: python3 tools/new_post.py path/to/post.json")
    main(sys.argv[1])
