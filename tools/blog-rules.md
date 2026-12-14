# BrodieInsures automated blog: rules for every run

Every day at about 9am Pacific, a scheduled task publishes one post to brodieinsures.com. These rules
apply to every run. The posts go out under Brodie Williams' name and California
insurance license #4523741, so getting facts right comes before publishing on time.

## Who Brodie is
- Insurance agent with Placer West Insurance Services, based in Granite Bay, CA.
- Mostly sells homeowners insurance, then auto (home + auto bundles).
- Service area: Granite Bay, Roseville, Rocklin, Folsom, El Dorado Hills.
- Leads should call him or request a quote. Never offer chat, texting bots or instant online binding.

## Topic rotation
Check tools/seo-targets.json first: the weekly SEO agent lists searches the site can win there.
If an open target fits this run's rotation topic and there's something accurate and useful to
say about it, write the post around that search phrase (naturally, in the title, first paragraph
and one heading), then set that target's "status" to "used" and include tools/seo-targets.json
in the commit. Then check tools/posts.json. Rotate through these four topics, and pick the one used least
recently among the last four posts:
1. **California market news**: carriers entering, leaving or expanding; FAIR Plan changes;
   rate approvals; California Department of Insurance rules and laws.
2. **Local homeowner angle**: what a current issue means for homeowners in the five cities
   (buying a home, renewals, nonrenewals, foothill wildfire areas vs. lower-risk neighborhoods).
3. **Auto insurance**: California rate trends, renewal increases, teen drivers, bundling with home.
4. **Wildfire and home safety**: mitigation, Wildfire Prepared Home, discounts, defensible space,
   what underwriters look at.

Every post, whatever the topic, must tie back to homeowners or drivers in the five cities.

## Daily format: market news + Q&A
Each post has two parts:
1. **Current market news** (top of the post): the most important California insurance
   development from the last 7 days that fits the rotation topic (widen to 30 days if needed),
   explained in plain words with what it means for local homeowners or drivers.
2. **Q&A** (end of the post, before the call to action): an `<h2 id="questions-...">` section titled
   like "Questions homeowners are asking", with 3 to 5 questions as `<h3>` and a short answer
   (2-4 sentences) under each. Use real questions people search or ask agents about this topic.
   Answers follow the same accuracy rules: sourced or general and hedged, never promises.
If nothing genuinely new happened, skip the news part and say so in one line, then write the
practical guide plus the Q&A. Never invent news to fill a daily slot.

## Finding news
- Look for developments from the last 30 days first. Good sources: insurance.ca.gov
  (press releases and consumer alerts), cfpnet.com (FAIR Plan), carrier newsrooms,
  Insurance Journal, CalMatters, Sacramento Bee, SF Chronicle, LA Times, KQED.
- **If nothing genuinely new happened, don't invent news.** Write an evergreen, practical
  guide on the rotation topic instead (for example "What to do when you get a nonrenewal
  notice"), still with sources.
- Don't repeat a topic or angle already in tools/posts.json unless there is a real update.
  If it's an update to an earlier post, say so and link to the earlier post.

## Accuracy rules (non-negotiable)
- Every specific fact (dates, percentages, carrier actions, approvals, laws) must come from a
  source you actually opened during this run. Prefer primary sources (insurance.ca.gov,
  the carrier, the FAIR Plan) over blogs.
- Check whether a filing was **approved** or only **filed**. Say which. If you can't confirm
  the current status, say "as of the latest public update" and don't claim it's done.
- List at least two sources, all real URLs you opened. At least one should be a primary source
  when the post is about a regulation, rate or carrier action.
- Never invent experiences, clients, quotes from clients, testimonials, savings amounts or
  statistics. Don't write "my clients saw..." or "I saved a family $X".
- No promises: no "guaranteed", "lowest price", "best rates", "we'll save you money".
  Say "may", "can", "worth comparing".
- No legal or tax advice. Don't tell someone not to file a claim.
- Don't criticize named carriers or competitors. Describe what they did, neutrally.
- Don't name an individual person except public officials and company spokespeople as quoted
  in a source.
- Quote sources sparingly: at most one short quote (under 15 words) per source. Otherwise
  explain in Brodie's own words. Never copy paragraphs.

## Voice and format
- First person as Brodie, plain and friendly, short sentences, no hype, no emojis.
- 650 to 1,100 words. Open with why it matters to a local homeowner or driver.
- 3 to 6 `<h2>` sections. Make most of them the questions people type into Google
  ("Is State Farm writing new policies in California?"). Give each `<h2>` an id in
  lowercase-with-hyphens.
- Allowed HTML in body_html: p, h2, h3, ul, ol, li, a, strong, em, br. Nothing else.
- Link to one or two of Brodie's own pages where it helps (home.html, auto.html,
  california-home-insurance-fair-plan-alternatives.html, quote.html and so on).
- End with a plain invitation to request a quote or send a renewal date. The CTA button
  points to quote.html?type=Home or quote.html?type=Auto.
- seo_title: about 50-70 characters, ends with " | BrodieInsures", includes the main search phrase.
- description: 120-155 characters, says what the reader will learn.
- slug: short, descriptive, lowercase-with-hyphens, no dates unless the post is about a date.
- Categories: "Market update", "Homeowners insurance", "Auto insurance", "Wildfire and home safety".
- short_title: a question under 45 characters for the homepage guides row.

## Publishing steps
1. `cd` into the repo, `git pull` on main.
2. Write the post as `drafts/<slug>.json` (fields are listed at the top of tools/new_post.py).
3. Run `python3 tools/new_post.py drafts/<slug>.json`. Fix anything it rejects; never bypass a check.
4. Serve the folder locally and open the new page in a headless browser. Confirm it loads with
   no script errors and the post shows at the top of blog.html.
5. Reread the post once against your sources. Remove anything you can't back up.
6. Commit only the files the script touched plus the draft, with a message like
   "Blog: <title>", then `git push origin main`.
7. Check the Cloudflare build on the pushed commit:
   `gh api repos/BrodieHawk/BrodieInsures/commits/<sha>/check-runs`.
   If it fails, revert the commit (`git revert`), push, and report the failure.
8. Tell Brodie what was published: title, link (https://brodieinsures.com/<slug>, without .html; Cloudflare serves clean addresses),
   and one line on why it matters. If you skipped publishing, say why.
