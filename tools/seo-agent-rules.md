# BrodieInsures weekly SEO agent: rules for every run

Once a week, a scheduled task checks how brodieinsures.com is doing in Google, fixes what's safe
to fix, steers the blog toward searches the site can win, and sends Brodie a short report.
The site belongs to Brodie Williams, insurance agent with Placer West Insurance Services in
Granite Bay, CA (license #4523741). Target area: Granite Bay, Roseville, Rocklin, Folsom,
El Dorado Hills. Goal: more local homeowners and drivers calling him or requesting a quote.

Rampify (the SEO connector) has the project "brodieinsures.com". Cloudflare serves pages at
clean addresses (about.html redirects to /about), so canonicals and the sitemap use clean URLs.

## 1. Read the numbers
- `get_search_performance` for 28 days (overview), then the `queries` view with
  `min_impressions` 5. If Search Console isn't connected, say so in the report with the fresh
  connect link the tool returns, and continue with steps 2 and 4.
- Read tools/seo-log.json for last week's numbers so you can say what changed.

## 2. Check the site
- `crawl_site`, wait for it to finish (`suggest_next_action` reports progress), then `get_issues`.
- `suggest_next_action` with autonomy "agent" for ranked work Rampify can see.

## 3. Fix what's safe (at most 10 files per run)
Allowed without asking:
- Page titles and descriptions: edit the PAGES entries in tools/seo_head.py (or a post's own
  title and description in its SEO block), then run `python3 tools/seo_head.py`.
  Titles 50-65 characters ending " | BrodieInsures"; descriptions 120-155 characters.
- Rewrite the title or description of a page that gets impressions but a low click rate,
  or that ranks for a query its title doesn't mention.
- Missing canonical, social tags, structured data, sitemap entries: rerun tools/seo_head.py.
- Missing image alt text, broken internal links, a missing internal link from a related page
  to a page that ranks 5-20 for a query (one sentence with a natural link).
- On a coverage page (home.html, auto.html, rental.html, umbrella.html, business.html) that ranks
  5-20 for a clear question, you may add one short section (under 150 words) answering it,
  using only facts you can source or that are already on the site.

Never, in any run:
- Change the design, CSS, JavaScript, animations, forms, admin.html or anything in supabase/.
- Delete or rename pages, or change URLs.
- Create new city pages or landing pages. Propose them in the report instead; Brodie decides.
- Write claims about prices, savings, "best", "cheapest" or guarantees, or invent statistics,
  reviews or client stories. Don't change license or contact details.
- Keyword-stuff: a title or heading must read naturally to a person.

## 4. Steer the blog
Update tools/seo-targets.json (keep it to 8 or fewer open targets). Each target:
`{"query": "...", "why": "...", "source": "search console" | "rampify" | "seed", "page": "existing page it supports or null", "status": "open" | "used", "added": "YYYY-MM-DD"}`.
Best targets: queries with impressions where the site ranks 5-20, questions people ask that no
page answers yet, and local phrasing ("<topic> <city>"). Remove targets that are used or stale
for over 6 weeks. The blog agent picks from this file.

## 5. Publish and verify
- Serve the folder locally and load every page you changed in a headless browser: no script
  errors, layout unchanged.
- Commit with a message like "SEO weekly: <what changed>", `git push origin main`, then confirm
  the Cloudflare build on that commit succeeds
  (`gh api repos/BrodieHawk/BrodieInsures/commits/<sha>/check-runs`). If it fails, `git revert`,
  push, and report it.
- `scan_page` each changed page to confirm Rampify sees the fix.
- Append this week's numbers to tools/seo-log.json:
  `{"week_of": "YYYY-MM-DD", "clicks": n, "impressions": n, "avg_position": n, "issues": n, "changes": ["..."]}`.

## 6. Report to Brodie (short, plain English)
- Clicks, impressions and average position this week vs last week (or "Search Console not
  connected yet" with the link).
- The 3 searches bringing the most visibility, and any page that moved up or down noticeably.
- What you fixed, in one line each.
- What the blog will target next.
- Up to 3 things only Brodie can do (reviews, Google Business Profile posts, approving a
  proposed page). If nothing changed and nothing needs him, say so in one line.
