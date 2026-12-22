"""Collect explicit public SoundCloud user metrics, honoring robots.txt."""
import argparse
import json
import re
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urlparse

import scrapy
from scrapy.crawler import CrawlerProcess
from scrapy.exceptions import IgnoreRequest
from scrapling import Selector

ROOT = Path(__file__).resolve().parents[2]


def seeds():
    source = (ROOT / "netlify/functions/_shared/soundcloudHosts.ts").read_text()
    match = re.search(r"\.\.\.\[(.*?)\]\.map\(handle", source, re.S)
    if not match:
        raise ValueError("Cannot locate SoundCloud reference handles")
    return ["https://soundcloud.com/" + h for h in re.findall(r"'([^']+)'", match[1])]


def metrics(html, url):
    # SoundCloud embeds public hydration data as JSON. Match the user identity
    # before reading counts, so related profiles cannot contaminate results.
    doc = Selector(html)
    handle = urlparse(url).path.strip("/").lower()
    for script in doc.css("script::text").getall():
        match = re.search(r"window\.__sc_hydration\s*=\s*(\[.*\])\s*;?", script, re.S)
        if not match:
            continue
        try:
            entries, _ = json.JSONDecoder().raw_decode(match[1])
        except (ValueError, TypeError):
            continue
        for entry in entries:
            if not isinstance(entry, dict) or entry.get("hydratable") != "user":
                continue
            user = entry.get("data") or {}
            permalink = str(user.get("permalink", "")).lower()
            if permalink != handle:
                continue
            def count(key):
                value = user.get(key)
                return value if type(value) is int and value >= 0 else None
            return {"followers": count("followers_count"), "following": count("followings_count")}
    return None


class Hosts(scrapy.Spider):
    name = "soundcloud_hosts"
    custom_settings = {
        "ROBOTSTXT_OBEY": True,
        "USER_AGENT": "GroundUpAnalytics/1.0",
        "CONCURRENT_REQUESTS_PER_DOMAIN": 1,
        "DOWNLOAD_DELAY": 2,
        "DOWNLOAD_TIMEOUT": 25,
        "RETRY_TIMES": 1,
        "LOG_LEVEL": "INFO",
        "TELNETCONSOLE_ENABLED": False,
    }

    def __init__(self, output, **kwargs):
        super().__init__(**kwargs)
        self.output = Path(output)
        self.rows = []

    async def start(self):
        for url in seeds():
            yield scrapy.Request(url, callback=self.parse, errback=self.failed,
                                 cb_kwargs={"original": url}, dont_filter=True)

    def parse(self, response, original):
        data = metrics(response.text, original) if response.status == 200 else None
        self.rows.append({"profileUrl": original, "sourceUrl": response.url,
                          "checkedAt": datetime.now(timezone.utc).isoformat(),
                          "status": "pending" if data else "unavailable",
                          "followers": None, "following": None, "trackPlays": None,
                          **(data or {})})

    def failed(self, failure):
        original = failure.request.cb_kwargs["original"]
        reason = "crawl disallowed" if failure.check(IgnoreRequest) else failure.type.__name__
        self.rows.append({"profileUrl": original, "status": "unavailable", "reason": reason})

    def closed(self, reason):
        self.output.write_text(json.dumps(self.rows, indent=2) + "\n")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--output", required=True)
    args = parser.parse_args()
    process = CrawlerProcess()
    process.crawl(Hosts, output=args.output)
    process.start()
