"""Change a published blog post. Run by the blog-admin GitHub Action, or by hand:

    python3 tools/manage_post.py unpublish SLUG
    python3 tools/manage_post.py restore SLUG
    python3 tools/manage_post.py edit SLUG --title "New headline" --summary "New card text"

unpublish  takes the post off the site: moves SLUG.html to drafts/unpublished/, removes its card
           from blog.html, its links from the homepage and other posts, and its sitemap entry.
           tools/posts.json keeps the entry, marked "unpublished": true, so it can be restored.
restore    puts an unpublished post back where it was in date order.
edit       changes the headline (blog card, article heading, related links) and/or the card summary.
"""
import argparse
import html
import json
import re
import shutil
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import new_post  # noqa: E402
import seo_head  # noqa: E402

ROOT = new_post.ROOT
LOG = new_post.LOG
PARKED = ROOT / "drafts" / "unpublished"
BLOG = ROOT / "blog.html"
MARKER = '<section class="wrap section blog-posts" aria-label="Blog articles">'


def fail(msg):
    sys.exit("manage_post.py: " + msg)


def load():
    return json.loads(LOG.read_text())


def live(posts):
    return [p for p in posts if not p.get("unpublished")]


def find(posts, slug):
    if not re.fullmatch(r"[a-z0-9]+(-[a-z0-9]+)*", slug or ""):
        fail("invalid slug")
    for p in posts:
        if p["slug"] == slug:
            return p
    fail(f"{slug} is not in tools/posts.json")


def card_pattern(slug):
    return re.compile(r'\n[ \t]*<article class="blog-post-card[^"]*">(?:(?!</article>).)*?href="'
                      + re.escape(slug) + r'\.html".*?</article>', re.S)


def guide_link_pattern(slug):
    return re.compile(r'\n[ \t]*<a class="blog-guide-link" href="' + re.escape(slug) + r'\.html">.*?</a>', re.S)


def feature_first_card(s):
    """Make sure the first card on blog.html is the large featured one."""
    if '<article class="blog-post-card blog-featured">' in s:
        return s
    start = s.find(MARKER)
    first = s.find('<article class="blog-post-card">', start)
    if first == -1:
        return s
    end = s.find("</article>", first)
    card = s[first:end]
    card = card.replace('<article class="blog-post-card">', '<article class="blog-post-card blog-featured">', 1)
    card = re.sub(r'<a class="blog-read" href="([^"]+)">', r'<a class="btn" href="\1">', card, count=1)
    return s[:first] + card + s[end:]


def card_html(post, featured):
    link = (f'<a class="btn" href="{post["slug"]}.html">Read the article <span aria-hidden="true">↗</span></a>'
            if featured else
            f'<a class="blog-read" href="{post["slug"]}.html">Read the article <span aria-hidden="true">↗</span></a>')
    return f'''
            <article class="blog-post-card{' blog-featured' if featured else ''}">
                <img class="blog-cover" src="{post["image"]}" alt="{html.escape(post["image_alt"])}">
                <div class="blog-post-copy">
                    <p class="eyebrow">{html.escape(post["category"])}</p>
                    <h2><a href="{post["slug"]}.html">{html.escape(post["title"])}</a></h2>
                    <p>{html.escape(post.get("card_summary", ""))}</p>
                    {link}
                </div>
            </article>'''


def unpublish(posts, post):
    slug = post["slug"]
    page = ROOT / f"{slug}.html"
    if post.get("unpublished") or not page.exists():
        fail(f"{slug} is not currently published")
    s = BLOG.read_text()
    s, removed = card_pattern(slug).subn("", s)
    if not removed:
        fail(f"could not find the {slug} card in blog.html")
    BLOG.write_text(feature_first_card(s))
    for other in ROOT.glob("*.html"):
        if other.name in (page.name, "index.html"):
            continue
        text = other.read_text()
        new = guide_link_pattern(slug).sub("", text)
        if new != text:
            other.write_text(new)
    PARKED.mkdir(parents=True, exist_ok=True)
    shutil.move(str(page), str(PARKED / page.name))
    post["unpublished"] = True
    new_post.update_home_guides(live(posts))


def restore(posts, post):
    slug = post["slug"]
    parked = PARKED / f"{slug}.html"
    if not post.get("unpublished") or not parked.exists():
        fail(f"{slug} is not an unpublished post")
    if (ROOT / f"{slug}.html").exists():
        fail(f"{slug}.html already exists on the site")
    shutil.move(str(parked), str(ROOT / f"{slug}.html"))
    post.pop("unpublished", None)
    order = [p["slug"] for p in sorted(live(posts), key=lambda p: p["date"], reverse=True)]
    position = order.index(slug)
    s = BLOG.read_text()
    if position == 0:
        first = s.find('<article class="blog-post-card blog-featured">')
        if first != -1:
            end = s.find("</article>", first)
            card = s[first:end].replace('<article class="blog-post-card blog-featured">', '<article class="blog-post-card">', 1)
            card = re.sub(r'<a class="btn" href="([^"]+\.html)">', r'<a class="blog-read" href="\1">', card, count=1)
            s = s[:first] + card + s[end:]
        s = s.replace(MARKER, MARKER + card_html(post, True), 1)
    else:
        before = order[position - 1]
        m = card_pattern(before).search(s)
        if not m:
            fail(f"could not place {slug} in blog.html")
        s = s[:m.end()] + card_html(post, False) + s[m.end():]
    BLOG.write_text(s)
    new_post.update_home_guides(sorted(live(posts), key=lambda p: p["date"], reverse=True))


def edit(posts, post, title, summary):
    slug = post["slug"]
    page = ROOT / f"{slug}.html"
    if title is not None:
        title = " ".join(title.split())
        if not 10 <= len(title) <= 140:
            fail("headline should be 10-140 characters")
    if summary is not None:
        summary = " ".join(summary.split())
        if not 20 <= len(summary) <= 300:
            fail("summary should be 20-300 characters")
    if title is None and summary is None:
        fail("nothing to change")
    s = BLOG.read_text()
    m = card_pattern(slug).search(s)
    card = m.group(0) if m else None
    if title is not None:
        old = post["title"]
        if card:
            card = re.sub(r'(<h2><a href="' + re.escape(slug) + r'\.html">).*?(</a></h2>)',
                          lambda g: g.group(1) + html.escape(title) + g.group(2), card, count=1, flags=re.S)
        if page.exists():
            text = page.read_text()
            text = re.sub(r"(<h1[^>]*>).*?(</h1>)", lambda g: g.group(1) + html.escape(title) + g.group(2),
                          text, count=1, flags=re.S)
            page.write_text(text)
        for other in ROOT.glob("*.html"):
            if other.name in (page.name, "index.html"):
                continue
            text = other.read_text()
            new = re.sub(r'(<a class="blog-guide-link" href="' + re.escape(slug) + r'\.html">.*?<span>)'
                         + re.escape(html.escape(old)),
                         lambda g: g.group(1) + html.escape(title), text, flags=re.S)
            if new != text:
                other.write_text(new)
        post["title"] = title
    if summary is not None:
        if card:
            card = re.sub(r'(</h2>\s*<p>).*?(</p>)', lambda g: g.group(1) + html.escape(summary) + g.group(2),
                          card, count=1, flags=re.S)
        post["card_summary"] = summary
    if m:
        s = s[:m.start()] + card + s[m.end():]
        BLOG.write_text(s)


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("action", choices=["unpublish", "restore", "edit"])
    parser.add_argument("slug")
    parser.add_argument("--title")
    parser.add_argument("--summary")
    args = parser.parse_args()
    posts = load()
    post = find(posts, args.slug)
    touched = [BLOG, ROOT / "index.html", LOG, ROOT / "sitemap.xml"] + list(ROOT.glob("*.html"))
    backup = {p: p.read_text() for p in set(touched) if p.exists()}
    try:
        if args.action == "unpublish":
            unpublish(posts, post)
        elif args.action == "restore":
            restore(posts, post)
        else:
            edit(posts, post, args.title or None, args.summary or None)
        LOG.write_text(json.dumps(posts, indent=2, ensure_ascii=False) + "\n")
        if (ROOT / f"{args.slug}.html").exists():
            seo_head.apply(f"{args.slug}.html")
        seo_head.apply("blog.html")
        seo_head.write_sitemap()
    except BaseException:
        for p, text in backup.items():
            p.write_text(text)
        parked = PARKED / f"{args.slug}.html"
        if (ROOT / f"{args.slug}.html").exists() and parked.exists():
            parked.unlink()
        raise
    print(f"{args.action}: {args.slug} done.")


if __name__ == "__main__":
    main()
