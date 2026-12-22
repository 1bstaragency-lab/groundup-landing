# Public SoundCloud analytics

The weekly GitHub Actions workflow uses Scrapy for requests and robots.txt enforcement and Scrapling to parse public page data. It reads the SoundCloud URLs from the existing host reference list. Instagram URLs are excluded.

Install with `python -m pip install -r tools/soundcloud/requirements.txt`. Run `python tools/soundcloud/crawl.py --output work/soundcloud-results.json` after creating the work directory. Run `python tools/soundcloud/export.py work/soundcloud-results.json` to refresh the admin review snapshot.

Only explicit counts from the matching user hydration record are collected. Disallowed, missing and unparseable profiles remain unavailable. Track plays are not collected by this crawler. New snapshots require admin review before being marked verified. The workflow needs repository contents write access and permission to push to main. Branch protection may require a different delivery process.
