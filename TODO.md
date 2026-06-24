### Quick polish

1. don't like the review failed parses. looks a bit gross, make it look more clickable and less like the whole thing failed.

### Larger implementation

1. Preserve previous briefs when a new brief is not generated, mark stale briefs clearly, and add a brief backlog instead of replacing one row.
2. Add a non-AI feed so users can read subscribed RSS stories without sync/parse.
3. Avoid crawling already parsed websites. Track crawl/page errors, mark sources as botted/down, and fall back to RSS-only parsing where needed.
4. Add anti-botting measures for crawler runs: fingerprinting, better browser naming, and possibly VPN/proxy support in the worker container.
5. Give model cards an expiry date, such as 30 days, so forgotten sync setups do not spend indefinitely.
6. Add non-RSS source support by scraping one layer deep from regular article/feed pages.
7. Add a clean time-range filter to the backlog.
8. Store a raw RSS feed archive so users can browse it and re-parse later with different models.
9. Make the briefing window customizable and pass that window clearly to the LLM.
10. Perform security analysis on containers and routes, including auth and rate-limit checks around parsing/sync routes.
11. Make Today's Articles use a rolling past-24-hours window, or offer a switch between calendar day and past 24 hours.
12. Add images where useful in headlines, briefs, feeds, and article cards.
13. work on prompt engineering. better summarisation prompts, better and more robust brief prompts, tighter rating schemes. maybe include shock factor as part of impact?

### Done

1. Added multiple Today's Brief tabs: general plus user categories.
2. Added impact/relevance brief focus controls and separate category brief syncs.
3. Made feed sort controls more obvious and tactile for impact, relevance, newest, and oldest.
4. Stored raw score dimensions and added score breakdown hover/details.
5. Added source-specific feed view from the Sources tab.
6. Added preferences subtitle and cleaned up the save preferences area.
7. Fixed stale sync notifications after canceling a sync.
8. Converted old Headlines flow into Today's Brief and added a top Headlines view for highest-impact recent stories.
9. Changed missing-LLM account badges to "Action required".
10. Fixed in-app back navigation so it does not fall through to login.
11. Moved theme selection count into the Themes panel and only shows the required-count warning when under the minimum.
12. Added optional model input/output token costs and model cost summaries. Average cost per sync remains unavailable until usage events are linked to sync jobs.
13. Removed the Both brief focus option and gave Impact/Relevance distinct selected colors.
14. Kept the current app page when refreshing.
15. Used compact number formatting in compact UI surfaces such as model cards, source cards, filter counts, and nav badges.
16. Showed clearer failed-parse details after syncs.
17. Cleaned up source feed open affordances and individual source sync feedback.
18. Made sync settings save state visible.
19. Added new-brief badges for generated briefs that have not been viewed.
20. Clarified that Today's Brief uses today's calendar-day article window.
21. Added search and overflow handling for long theme/category lists.
22. Removed repeated "brief" wording from category brief titles.
23. Removed "Active feeds" from the single-source summary.
24. Showed last-synced timing in article and brief sync controls.
25. Split Today's Brief back into one overall daily brief and added weekly category signals below it.

### Feature backlog

1. Add article like/dislike feedback and use embeddings, clustering, similarity scores, bandits, or logistic ranking to improve recommendations over time.
2. Make it more mobile friendly: have a system kind of like tiktok where you scroll or swipe through today's articles that are recommneded for you, and then when you get to the end there is some cool effect or something.