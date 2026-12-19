#!/usr/bin/env python3
"""Automated Connecticut crime, traffic, court, and public safety RSS aggregator.

Uses 100% Python 3 standard library — zero external packages, zero API keys.
Strictly excludes courant.com / Hartford Courant.
"""

from __future__ import annotations

import hashlib
import html
import json
import re
import sys
import urllib.request
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from pathlib import Path
from typing import Any

try:
    from zoneinfo import ZoneInfo

    EASTERN_TZ = ZoneInfo("America/New_York")
except Exception:
    EASTERN_TZ = timezone(timedelta(hours=-5))

ROOT_DIR = Path(__file__).resolve().parent.parent
WIRE_FILE = ROOT_DIR / "data" / "wire.json"
FEATURED_FILE = ROOT_DIR / "data" / "featured.json"
YOUTUBE_CHANNEL_ID = "UC3A4XgkhZSAXVymtisuX6uQ"
YOUTUBE_FEED_URL = f"https://www.youtube.com/feeds/videos.xml?channel_id={YOUTUBE_CHANNEL_ID}"

USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)

CT_FEEDS: list[dict[str, str]] = [
    {
        "name": "Google News · CT Crime & Police",
        "url": "https://news.google.com/rss/search?q=Connecticut+(police+OR+arrest+OR+charged+OR+shooting+OR+robbery+OR+warrant)+-site:courant.com+-site:nytimes.com+-site:nypost.com+-site:nbcnewyork.com+-site:facebook.com+when:3d&hl=en-US&gl=US&ceid=US:en",
        "default_category": "CRIME",
    },
    {
        "name": "Google News · CT Traffic & Safety",
        "url": "https://news.google.com/rss/search?q=Connecticut+(crash+OR+%22I-84%22+OR+%22I-95%22+OR+%22I-91%22+OR+%22Merritt+Parkway%22+OR+%22Route+8%22+OR+%22Route+15%22+OR+CTDOT)+-site:courant.com+-site:nytimes.com+-site:nypost.com+-site:nbcnewyork.com+-site:facebook.com+when:2d&hl=en-US&gl=US&ceid=US:en",
        "default_category": "TRAFFIC",
    },
    {
        "name": "Google News · CT Courts & Dockets",
        "url": "https://news.google.com/rss/search?q=Connecticut+(sentenced+OR+arraigned+OR+%22Superior+Court%22+OR+indicted+OR+%22pleads+guilty%22)+-site:courant.com+-site:nytimes.com+-site:nypost.com+-site:nbcnewyork.com+-site:facebook.com+when:5d&hl=en-US&gl=US&ceid=US:en",
        "default_category": "COURT",
    },
    {
        "name": "WFSB Eyewitness News 3",
        "url": "https://www.wfsb.com/arc/outboundfeeds/rss/?outputType=xml",
        "default_category": "CRIME",
    },
    {
        "name": "WTNH News 8",
        "url": "https://www.wtnh.com/news/connecticut/feed/",
        "default_category": "CRIME",
    },
    {
        "name": "NBC Connecticut",
        "url": "https://www.nbcconnecticut.com/news/local/feed/",
        "default_category": "CRIME",
    },
    {
        "name": "News 12 Connecticut",
        "url": "https://news.google.com/rss/search?q=site:connecticut.news12.com+(police+OR+arrest+OR+charged+OR+crash+OR+court+OR+fire+OR+sentenced+OR+highway+OR+scam+OR+shooting)+when:4d&hl=en-US&gl=US&ceid=US:en",
        "default_category": "CRIME",
    },
    {
        "name": "CT News Junkie",
        "url": "https://ctnewsjunkie.com/feed/",
        "default_category": "ALERT",
    },
]

# All 169 Connecticut municipalities + key villages mapped to counties
CT_TOWN_TO_COUNTY: dict[str, str] = {
    # Fairfield County (23 towns + villages)
    "Bridgeport": "Fairfield County",
    "Stamford": "Fairfield County",
    "Norwalk": "Fairfield County",
    "Danbury": "Fairfield County",
    "Fairfield": "Fairfield County",
    "Greenwich": "Fairfield County",
    "Stratford": "Fairfield County",
    "Shelton": "Fairfield County",
    "Trumbull": "Fairfield County",
    "Westport": "Fairfield County",
    "Monroe": "Fairfield County",
    "Newtown": "Fairfield County",
    "Sandy Hook": "Fairfield County",
    "Bethel": "Fairfield County",
    "Brookfield": "Fairfield County",
    "Ridgefield": "Fairfield County",
    "Darien": "Fairfield County",
    "New Canaan": "Fairfield County",
    "Wilton": "Fairfield County",
    "Easton": "Fairfield County",
    "Redding": "Fairfield County",
    "Weston": "Fairfield County",
    "New Fairfield": "Fairfield County",
    "Sherman": "Fairfield County",
    "Cos Cob": "Fairfield County",
    "Southport": "Fairfield County",
    "Byram": "Fairfield County",
    # New Haven County (27 towns + villages)
    "New Haven": "New Haven County",
    "Waterbury": "New Haven County",
    "Meriden": "New Haven County",
    "Milford": "New Haven County",
    "West Haven": "New Haven County",
    "Hamden": "New Haven County",
    "Wallingford": "New Haven County",
    "Yalesville": "New Haven County",
    "Naugatuck": "New Haven County",
    "Cheshire": "New Haven County",
    "Branford": "New Haven County",
    "East Haven": "New Haven County",
    "North Haven": "New Haven County",
    "North Branford": "New Haven County",
    "Northford": "New Haven County",
    "Ansonia": "New Haven County",
    "Derby": "New Haven County",
    "Seymour": "New Haven County",
    "Southbury": "New Haven County",
    "Prospect": "New Haven County",
    "Wolcott": "New Haven County",
    "Guilford": "New Haven County",
    "Madison": "New Haven County",
    "Orange": "New Haven County",
    "Oxford": "New Haven County",
    "Beacon Falls": "New Haven County",
    "Bethany": "New Haven County",
    "Middlebury": "New Haven County",
    "Woodbridge": "New Haven County",
    "Quinnipiac": "New Haven County",
    # Hartford County (29 towns + villages)
    "Hartford": "Hartford County",
    "New Britain": "Hartford County",
    "West Hartford": "Hartford County",
    "Bristol": "Hartford County",
    "Manchester": "Hartford County",
    "East Hartford": "Hartford County",
    "Enfield": "Hartford County",
    "Southington": "Hartford County",
    "Plantsville": "Hartford County",
    "Glastonbury": "Hartford County",
    "Newington": "Hartford County",
    "Wethersfield": "Hartford County",
    "Windsor": "Hartford County",
    "South Windsor": "Hartford County",
    "Farmington": "Hartford County",
    "Unionville": "Hartford County",
    "Simsbury": "Hartford County",
    "Tariffville": "Hartford County",
    "Avon": "Hartford County",
    "Plainville": "Hartford County",
    "Berlin": "Hartford County",
    "Kensington": "Hartford County",
    "Rocky Hill": "Hartford County",
    "Bloomfield": "Hartford County",
    "Suffield": "Hartford County",
    "Canton": "Hartford County",
    "Collinsville": "Hartford County",
    "Granby": "Hartford County",
    "East Windsor": "Hartford County",
    "Broad Brook": "Hartford County",
    "Windsor Locks": "Hartford County",
    "Marlborough": "Hartford County",
    "Burlington": "Hartford County",
    "East Granby": "Hartford County",
    "Hartland": "Hartford County",
    # Middlesex County (15 towns + villages)
    "Middletown": "Middlesex County",
    "Cromwell": "Middlesex County",
    "Old Saybrook": "Middlesex County",
    "Clinton": "Middlesex County",
    "East Hampton": "Middlesex County",
    "Portland": "Middlesex County",
    "Durham": "Middlesex County",
    "Haddam": "Middlesex County",
    "East Haddam": "Middlesex County",
    "Moodus": "Middlesex County",
    "Essex": "Middlesex County",
    "Ivoryton": "Middlesex County",
    "Westbrook": "Middlesex County",
    "Middlefield": "Middlesex County",
    "Killingworth": "Middlesex County",
    "Chester": "Middlesex County",
    "Deep River": "Middlesex County",
    # Litchfield County (26 towns + villages)
    "Torrington": "Litchfield County",
    "New Milford": "Litchfield County",
    "Watertown": "Litchfield County",
    "Oakville": "Litchfield County",
    "Winchester": "Litchfield County",
    "Winsted": "Litchfield County",
    "Litchfield": "Litchfield County",
    "Plymouth": "Litchfield County",
    "Thomaston": "Litchfield County",
    "Terryville": "Litchfield County",
    "New Hartford": "Litchfield County",
    "Harwinton": "Litchfield County",
    "Woodbury": "Litchfield County",
    "Bantam": "Litchfield County",
    "Barkhamsted": "Litchfield County",
    "Riverton": "Litchfield County",
    "Bethlehem": "Litchfield County",
    "Bridgewater": "Litchfield County",
    "Canaan": "Litchfield County",
    "Falls Village": "Litchfield County",
    "North Canaan": "Litchfield County",
    "Colebrook": "Litchfield County",
    "Cornwall": "Litchfield County",
    "Goshen": "Litchfield County",
    "Morris": "Litchfield County",
    "Norfolk": "Litchfield County",
    "Roxbury": "Litchfield County",
    "Salisbury": "Litchfield County",
    "Lakeville": "Litchfield County",
    "Sharon": "Litchfield County",
    "Warren": "Litchfield County",
    "Washington": "Litchfield County",
    # New London County (21 towns + villages)
    "New London": "New London County",
    "Norwich": "New London County",
    "Taftville": "New London County",
    "Groton": "New London County",
    "Stonington": "New London County",
    "Pawcatuck": "New London County",
    "Mystic": "New London County",
    "Waterford": "New London County",
    "East Lyme": "New London County",
    "Niantic": "New London County",
    "Montville": "New London County",
    "Uncasville": "New London County",
    "Colchester": "New London County",
    "Ledyard": "New London County",
    "Griswold": "New London County",
    "Jewett City": "New London County",
    "Old Lyme": "New London County",
    "Preston": "New London County",
    "Salem": "New London County",
    "Lebanon": "New London County",
    "Bozrah": "New London County",
    "Franklin": "New London County",
    "Lisbon": "New London County",
    "Lyme": "New London County",
    "North Stonington": "New London County",
    "Sprague": "New London County",
    "Baltic": "New London County",
    "Voluntown": "New London County",
    # Tolland County (13 towns + villages)
    "Vernon": "Tolland County",
    "Rockville": "Tolland County",
    "Mansfield": "Tolland County",
    "Storrs": "Tolland County",
    "Tolland": "Tolland County",
    "Ellington": "Tolland County",
    "Coventry": "Tolland County",
    "Stafford": "Tolland County",
    "Stafford Springs": "Tolland County",
    "Somers": "Tolland County",
    "Hebron": "Tolland County",
    "Bolton": "Tolland County",
    "Willington": "Tolland County",
    "Columbia": "Tolland County",
    "Andover": "Tolland County",
    "Union": "Tolland County",
    # Windham County (15 towns + villages)
    "Willimantic": "Windham County",
    "Windham": "Windham County",
    "Killingly": "Windham County",
    "Danielson": "Windham County",
    "Plainfield": "Windham County",
    "Moosup": "Windham County",
    "Wauregan": "Windham County",
    "Putnam": "Windham County",
    "Thompson": "Windham County",
    "Quinebaug": "Windham County",
    "Brooklyn": "Windham County",
    "Canterbury": "Windham County",
    "Pomfret": "Windham County",
    "Woodstock": "Windham County",
    "Ashford": "Windham County",
    "Sterling": "Windham County",
    "Chaplin": "Windham County",
    "Eastford": "Windham County",
    "Hampton": "Windham County",
    "Scotland": "Windham County",
}

SORTED_TOWNS = sorted(CT_TOWN_TO_COUNTY.keys(), key=len, reverse=True)

SAFETY_KEYWORDS = {
    "police",
    "arrest",
    "arrested",
    "charged",
    "charges",
    "trooper",
    "state police",
    "shooting",
    "shot",
    "stabbing",
    "robbery",
    "burglary",
    "carjacking",
    "assault",
    "homicide",
    "murder",
    "fatal",
    "crash",
    "collision",
    "wrong-way",
    "pursuit",
    "chase",
    "suspect",
    "warrant",
    "court",
    "sentenced",
    "arraigned",
    "pleads guilty",
    "indicted",
    "fire",
    "hazmat",
    "rescue",
    "silver alert",
    "amber alert",
    "i-84",
    "i-95",
    "i-91",
    "i-395",
    "merritt",
    "route 8",
    "route 15",
    "route 9",
    "ctdot",
    "dwi",
    "dui",
    "missing",
    "fraud",
    "scam",
    "theft",
    "stolen",
    "gun",
    "weapon",
    "fentanyl",
    "overdose",
}

EXCLUDED_TOPICS = (
    "flu cases",
    "vaccination",
    "vaccinations",
    "drummer",
    "musician",
    "album",
    "concert",
    "uconn",
    "basketball",
    "football",
    "baseball",
    "lottery",
    "powerball",
    "mega millions",
    "restaurant",
    "recipe",
    "forecast",
    "snowfall totals",
)

STOPWORDS = {
    "a", "an", "the", "in", "on", "at", "of", "for", "to", "and", "or", "with",
    "after", "over", "from", "by", "as", "is", "are", "was", "were", "man",
    "woman", "police", "say", "says", "ct", "connecticut", "new", "report",
    "update", "breaking", "two", "three", "near", "into", "out",
}


TRUSTED_CT_PUBLISHERS = {
    "wfsb 3",
    "wtnh 8",
    "nbc ct",
    "fox 61",
    "news 12 ct",
    "ct insider",
    "ct post",
    "ct news junkie",
    "new haven register",
    "greenwich time",
    "stamford advocate",
    "the hour",
    "news-times",
    "the day",
    "norwich bulletin",
    "record-journal",
    "republican-american",
    "middletown press",
    "journal inquirer",
    "ct mirror",
    "register citizen",
    "doingitlocal",
    "west hartford news",
    "ctpublic",
    "connecticut public",
}

BLOCKED_OUT_OF_STATE_PUBLISHERS = (
    "nytimes.com",
    "the new york times",
    "nypost.com",
    "new york post",
    "nydailynews.com",
    "new york daily news",
    "nbcnewyork.com",
    "nbc new york",
    "abc7ny.com",
    "cbsnews.com/newyork",
    "newsday.com",
    "lohud.com",
    "silive.com",
    "gothamist.com",
    "pix11.com",
    "fox5ny.com",
    "bostonglobe.com",
    "the boston globe",
    "wcvb.com",
    "wcvb",
    "whdh.com",
    "wpri.com",
    "turnto10.com",
    "houstonchronicle.com",
    "houston chronicle",
    "ksnv.com",
    "ksnv",
    "fox10phoenix.com",
    "fox 10 news",
    "nbcnews.com",
    "nbc news",
    "pbs.org",
    "pbs",
    "cnn.com",
    "foxnews.com",
    "facebook.com",
    "instagram.com",
    "tiktok.com",
    "x.com",
    "twitter.com",
)

FALSE_TOWN_COLLISIONS_RE = re.compile(
    r"\b(?:washington,?\s*d\.?c\.?|district\s+of\s+columbia|washington\s+post|"
    r"brooklyn,?\s*n\.?y\.?|brooklyn\s+bridge|"
    r"portland,?\s*(?:ore\.?|oregon|me\.?|maine)|"
    r"orange\s+(?:county|cones?|vests?)|agent\s+orange|"
    r"madison\s+(?:square|ave\.?|avenue)|greenwich\s+village|"
    r"columbia\s+university|lyme\s+disease|"
    r"(?:credit|labor|teachers'?|police|student|trade|state|western|european)\s+union|"
    r"state\s+of\s+the\s+union|union\s+station|"
    r"(?:kentucky|demolition|roller)\s+derby|sterling\s+silver|"
    r"salem\s+witch|woodstock\s+festival|the\s+hamptons|"
    r"new\s+york|new\s+jersey|united\s+nations|soviet\s+union)\b",
    re.IGNORECASE,
)

# Municipalities that double as common surnames, first names, English nouns, countries, or major non-CT cities
AMBIGUOUS_TOWNS: set[str] = {
    "Thompson",
    "Washington",
    "Clinton",
    "Madison",
    "Franklin",
    "Warren",
    "Monroe",
    "Morris",
    "Sterling",
    "Sharon",
    "Bethany",
    "Preston",
    "Vernon",
    "Chester",
    "Seymour",
    "Shelton",
    "Bolton",
    "Stafford",
    "Brooklyn",
    "Lebanon",
    "Berlin",
    "Lisbon",
    "Scotland",
    "Orange",
    "Union",
    "Prospect",
    "Columbia",
    "Derby",
    "Lyme",
    "Portland",
    "Bristol",
    "Manchester",
    "Windsor",
    "Oxford",
    "Plymouth",
    "Norfolk",
    "Salem",
    "Hampton",
    "Woodstock",
    "Avon",
    "Essex",
    "Kent",
    "Sherman",
    "Putnam",
    "Canaan",
    "Cornwall",
    "Goshen",
    "Salisbury",
    "Sprague",
    "Canterbury",
    "Chaplin",
    "Ashford",
    "Pomfret",
    "Somers",
    "Bethlehem",
    "Bridgewater",
    "Roxbury",
    "Plainfield",
}

PERSON_TITLES_BEFORE_RE = re.compile(
    r"(?:Mr|Mrs|Ms|Dr|Rev|Prof|Sgt|Lt|Capt|Det|Sen|Rep|Gov)\.?\s+$|"
    r"\b(?:Judge|Justice|Chief|Officer|Trooper|Sergeant|Lieutenant|Captain|Detective|"
    r"Senator|Representative|Governor|Mayor|President|Attorney|Lawyer|CEO|CFO|COO|"
    r"Coach|Pastor|Father|Mother)\s+$",
    re.IGNORECASE,
)

GEO_OR_LEAD_WORDS = {
    "in", "near", "from", "at", "of", "to", "north", "south", "east", "west",
    "new", "old", "greater", "downtown", "central", "upper", "lower", "route",
    "exit", "interstate", "town", "city", "village", "lake", "mount", "fort",
    "port", "camp", "point", "via", "across", "between", "through", "outside",
    "around", "into", "toward", "towards", "on", "by", "for", "over", "under",
    "after", "before", "during", "police", "troopers", "firefighters", "suspect",
    "victim", "man", "woman", "two", "three", "former", "ex", "watch", "video",
    "photos", "update", "breaking", "live", "bodycam", "dashcam", "fatal",
    "deadly", "serious", "massive", "major", "stolen", "suspected", "accused",
    "arrest", "warrant", "crash", "fire", "shooting", "robbery", "pursuit",
    "charges", "guilty", "sentenced", "the", "a", "an", "and", "or",
}

PERSON_VICTIM_OF_RE = re.compile(
    r"\b(?:killing|murder|death|slaying|shooting|assassination|trial|arrest|case|family|widow|lawyer|attorney|estate)\s+of\s+(?:[A-Z][a-z]+\s+)?$"
)

PERSON_POSSESSIVE_AFTER_RE = re.compile(
    r"^['’]s\s+(?:murder|killing|death|slaying|shooting|trial|case|attorney|lawyer|defense|family|wife|husband|son|daughter|estate|body|widow|mother|father)\b",
    re.IGNORECASE,
)

LOCATIVE_PREP_BEFORE_RE = re.compile(
    r"\b(?:in|near|from|outside|through|into|across|around|between|towards?|at)\s+$",
    re.IGNORECASE,
)

OF_BEFORE_RE = re.compile(r"\bof\s+$", re.IGNORECASE)

STATE_SUFFIX_AFTER_RE = re.compile(r"^,\s*(?:Conn\.?|CT|Connecticut)\b", re.IGNORECASE)

CIVIC_NOUN_AFTER_RE = re.compile(
    r"^\s+(?:police|PD|fire|FD|EMS|man|men|woman|women|people|resident|residents|"
    r"teen|boy|girl|driver|motorist|couple|family|home|house|apartment|school|"
    r"high\s+school|middle\s+school|elementary|town|mayor|first\s+selectman|"
    r"selectman|selectwoman|council|officials|department|troopers|crash|shooting|"
    r"fire|robbery|stabbing|road|street|ave|avenue|blvd|parkway|turnpike|bridge|"
    r"exit|station|mall|plaza|center|village|line|border|stretch|area|section|"
    r"court|jail|prison|hospital|library|church|store|shop|restaurant|hotel|motel|"
    r"bar|club|park|beach|lake|river|pond|green|depot|borough|city|county|"
    r"public\s+schools|board\s+of\s+education|firefighters|officers|investigators|"
    r"detectives|attorney|prosecutors|suspect|victim|mother|father|parent|teacher|"
    r"student|coach|pastor|therapist|business|bank|gas\s+station|pharmacy|auto|dealership|"
    r"superintendent|principal|dispatch|chief)\b",
    re.IGNORECASE,
)

NYC_HEADLINE_BLOCK_RE = re.compile(
    r"\b(?:nyc|new york city|manhattan|bronx|queens|staten island|nypd|fdny|mayor adams|subway)\b",
    re.IGNORECASE,
)

OUT_OF_STATE_SIGNALS_RE = re.compile(
    r"\b(?:new york city|nyc|nypd|fdny|con edison|coned|mayor adams|manhattan|bronx|queens|staten island|long island|"
    r"westchester|rockland county|putnam county,?\s*n\.?y\.?|new jersey|boston|providence|worcester|"
    r"springfield,?\s*mass|brown university|rhode island|massachusetts|texas|houston|pearland|nevada|"
    r"henderson|florida|california|milwaukee|haiti|russian court|james comey|trump administration|"
    r"luigi mangione|brian thompson|unitedhealthcare|united healthcare|alvin bragg|altoona|"
    r"midtown manhattan|times square|capitol hill|white house|pentagon|mar-a-lago|pennsylvania police)\b",
    re.IGNORECASE,
)

OUT_OF_STATE_DATELINE_RE = re.compile(
    r"^(?:new york|washington|boston|providence|milwaukee|los angeles|chicago|miami|houston)\s*(?:\(|—|-)",
    re.IGNORECASE,
)

CT_CONFIRMATION_RE = re.compile(
    r"(?:\bconnecticut\b|\bconn\.?\b|,\s*ct\b|\bct\s+state\s+police\b|\bctdot\b|\bctdol\b|"
    r"\bdistrict\s+of\s+connecticut\b|\bmerritt\s+parkway\b|\btroop\s+[a-z]\b|\bsuperior\s+court\b|"
    r"\breemployct\b|\bgov\.?\s*(?:ned\s+)?lamont\b|\bsandy\s+hook\b)",
    re.IGNORECASE,
)


def is_excluded_source(url: str = "", publisher: str = "", title: str = "", summary: str = "") -> bool:
    """Strictly exclude courant.com / Hartford Courant and blocked out-of-state/national domains everywhere."""
    haystack = f"{url} {publisher} {title} {summary}".lower()
    if "courant.com" in haystack or "hartford courant" in haystack:
        return True
    pub_and_url = f"{url} {publisher}".lower()
    if any(blocked in pub_and_url for blocked in BLOCKED_OUT_OF_STATE_PUBLISHERS):
        return True
    # Strict Facebook/social URL rejection
    if publisher.strip().lower() in ("facebook", "instagram", "tiktok", "x"):
        return True
    return False


def strip_html(raw: str) -> str:
    """Decode HTML entities, strip tags cleanly, and collapse whitespace."""
    if not raw:
        return ""
    unescaped = html.unescape(raw)
    no_tags = re.sub(r"<[^>]+>", " ", unescaped)
    no_tags = html.unescape(no_tags)
    return re.sub(r"\s+", " ", no_tags).strip()


def clean_headline(title: str) -> tuple[str, str]:
    """Split trailing ' - Publisher' suffix added by Google News RSS."""
    cleaned = re.sub(r"\s+", " ", html.unescape(title)).strip()
    if " - " in cleaned:
        parts = cleaned.rsplit(" - ", 1)
        if 2 <= len(parts[1]) <= 45:
            return parts[0].strip(), parts[1].strip()
    return cleaned, ""


def clean_summary(desc: str, headline: str, publisher: str) -> str:
    """Remove Google News duplicate headline/publisher blobs so summaries stay meaningful."""
    text = strip_html(desc)
    if not text:
        return ""

    # Strip trailing publisher if Google News appended it
    if publisher and text.lower().endswith(publisher.lower()):
        text = text[: -len(publisher)].strip(" -–—|")

    # Strip exact or near-exact leading headline repetition
    low_text = text.lower()
    low_head = headline.lower()
    if low_text == low_head:
        return ""
    if low_text.startswith(low_head):
        remainder = text[len(headline) :].strip(" -–—:·|")
        # If remainder is just another headline+publisher list from Google News <ol>
        if len(remainder) < 35 or len(remainder.split()) < 6:
            return ""
        text = remainder

    # If >75% of words already appear in headline+publisher, omit redundant summary
    head_words = set(re.findall(r"[a-z0-9]+", f"{headline} {publisher}".lower()))
    text_words = re.findall(r"[a-z0-9]+", text.lower())
    if text_words:
        overlap = sum(1 for w in text_words if w in head_words) / len(text_words)
        if overlap >= 0.78 and len(text_words) <= 28:
            return ""

    if len(text) > 320:
        cut = text[:317].rsplit(" ", 1)[0]
        return f"{cut}..."
    return text


def find_ct_town_in_text(text: str) -> str | None:
    """Return the first context-verified Connecticut municipality in text, avoiding person names and common nouns."""
    if not text:
        return None
    sanitized = FALSE_TOWN_COLLISIONS_RE.sub(" ", text)

    for town in SORTED_TOWNS:
        pattern = re.compile(rf"\b(?:{re.escape(town)}|{re.escape(town.upper())})\b")
        for match in pattern.finditer(sanitized):
            start, end = match.start(), match.end()
            before = sanitized[:start]
            after = sanitized[end:]

            # Reject if used immediately after a person title (e.g. "CEO Thompson", "Judge Morris")
            if PERSON_TITLES_BEFORE_RE.search(before):
                continue

            # Reject if preceded by a capitalized first name (e.g. "Brian Thompson", "John Bolton")
            prev_word_match = re.search(r"([A-Za-z][A-Za-z'’-]*)\s+$", before)
            if prev_word_match:
                prev_word = prev_word_match.group(1)
                if (
                    len(prev_word) >= 2
                    and prev_word[0].isupper()
                    and not prev_word.isupper()
                    and prev_word.lower() not in GEO_OR_LEAD_WORDS
                    and prev_word not in CT_TOWN_TO_COUNTY
                    and before[max(0, prev_word_match.start() - 2) : prev_word_match.start()].strip() != ""
                ):
                    continue
                # Also catch sentence-start "Brian Thompson ..." where prev_word is a given name (not a geo/lead word)
                if (
                    prev_word_match.start() == 0
                    and town in AMBIGUOUS_TOWNS
                    and prev_word[0].isupper()
                    and not prev_word.isupper()
                    and prev_word.lower() not in GEO_OR_LEAD_WORDS
                    and prev_word not in CT_TOWN_TO_COUNTY
                ):
                    continue

            # Reject person + age ("Thompson, 50,") or victim/possessive crime phrasing
            if re.match(r"^,\s*\d{1,3}\b", after):
                continue
            if PERSON_POSSESSIVE_AFTER_RE.search(after):
                continue
            if PERSON_VICTIM_OF_RE.search(before):
                continue

            # For ambiguous town names (surnames, common nouns, non-CT places), require positive CT civic/geo context
            if town in AMBIGUOUS_TOWNS:
                has_locative = bool(LOCATIVE_PREP_BEFORE_RE.search(before))
                has_safe_of = bool(OF_BEFORE_RE.search(before)) and not bool(PERSON_VICTIM_OF_RE.search(before))
                has_state_suffix = bool(STATE_SUFFIX_AFTER_RE.search(after))
                is_dateline = start == 0 and bool(re.match(r"^\s*(?:,|—|–|-|:|\()", after))
                has_civic_noun = bool(CIVIC_NOUN_AFTER_RE.search(after))
                if not (has_locative or has_safe_of or has_state_suffix or is_dateline or has_civic_noun):
                    continue

            return town

    return None


def detect_town_and_county(headline: str, summary: str = "") -> tuple[str, str]:
    """Identify Connecticut town & county, stripping out-of-state place collisions and matching headline FIRST."""
    for target_text in (headline, summary):
        matched_town = find_ct_town_in_text(target_text)
        if matched_town:
            return matched_town, CT_TOWN_TO_COUNTY[matched_town]

    combined = f"{headline} {summary}"
    highway_match = re.search(
        r"\b(I-84|I-95|I-91|I-395|Merritt Parkway|Route \d+)\b",
        combined,
        re.IGNORECASE,
    )
    if highway_match:
        hwy = highway_match.group(1)
        normalized = hwy.title() if "route" in hwy.lower() or "merritt" in hwy.lower() else hwy.upper()
        return normalized, "Statewide / Highway"

    return "Connecticut", "Statewide"


def has_ct_town_in_text(text: str) -> bool:
    """Return True if a known CT municipality appears cleanly in text."""
    return find_ct_town_in_text(text) is not None


def is_connecticut_story(headline: str, summary: str, url: str, publisher: str, town: str) -> bool:
    """Enforce strict Connecticut-only relevance across all RSS feeds."""
    combined = f"{headline} {summary}"
    if any(topic in combined.lower() for topic in EXCLUDED_TOPICS):
        return False
    if not any(kw in combined.lower() for kw in SAFETY_KEYWORDS):
        return False
    if NYC_HEADLINE_BLOCK_RE.search(headline):
        return False
    if OUT_OF_STATE_DATELINE_RE.search(summary.strip()) and not has_ct_town_in_text(headline):
        return False

    pub_low = publisher.lower()
    is_trusted_ct = pub_low in TRUSTED_CT_PUBLISHERS
    headline_has_ct_town = has_ct_town_in_text(headline)
    ct_confirmed = bool(CT_CONFIRMATION_RE.search(f"{headline} {summary} {url}"))

    if OUT_OF_STATE_SIGNALS_RE.search(combined):
        if not (is_trusted_ct and (headline_has_ct_town or ct_confirmed) and ("connecticut-new york line" in combined.lower() or headline_has_ct_town)):
            return False

    if is_trusted_ct:
        return town != "Connecticut" or ct_confirmed

    # Non-local or wire outlets (Patch, DailyVoice, DOJ, etc.) MUST name a CT town in the headline AND confirm Connecticut
    return headline_has_ct_town and ct_confirmed


def classify_story(text: str, default_cat: str = "CRIME") -> str:
    """Classify story into CRIME, TRAFFIC, COURT, or ALERT."""
    low = text.lower()
    if any(
        k in low
        for k in (
            "crash",
            "collision",
            "i-84",
            "i-95",
            "i-91",
            "i-395",
            "merritt",
            "tractor-trailer",
            "lane closed",
            "lanes closed",
            "wrong-way",
            "pedestrian struck",
            "hit-and-run",
            "highway",
            "ctdot",
            "route ",
        )
    ) or re.search(r"\btraffic\b", low):
        return "TRAFFIC"
    if any(
        k in low
        for k in (
            "sentenced",
            "sentencing",
            "pleads guilty",
            "pleaded guilty",
            "arraigned",
            "arraignment",
            "verdict",
            "trial",
            "prosecutor",
            "guilty",
            "bond",
            "indicted",
            "court",
            "superior court",
            "federal court",
            "judge",
            "lawsuit",
            "attorney general",
            "convicted",
            "charges dropped",
        )
    ):
        return "COURT"
    if any(
        k in low
        for k in (
            "arrest",
            "charged",
            "shooting",
            "shot",
            "stabbing",
            "robbery",
            "burglary",
            "carjacking",
            "assault",
            "murder",
            "homicide",
            "gun",
            "firearm",
            "fentanyl",
            "warrant",
            "stolen",
            "theft",
        )
    ):
        return "CRIME"
    if any(
        k in low
        for k in (
            "fire",
            "rescue",
            "hazmat",
            "silver alert",
            "amber alert",
            "missing",
            "scam",
            "warning",
            "evacuated",
            "advisory",
        )
    ):
        return "ALERT"
    return default_cat


def normalize_tokens(headline: str) -> set[str]:
    words = re.findall(r"[a-z0-9]+", headline.lower())
    return {w for w in words if len(w) > 2 and w not in STOPWORDS}


def jaccard_similarity(a: set[str], b: set[str]) -> float:
    if not a or not b:
        return 0.0
    return len(a & b) / len(a | b)


def parse_pub_datetime(raw: str) -> datetime:
    if raw:
        raw_clean = raw.strip()
        try:
            dt = parsedate_to_datetime(raw_clean)
            if dt.tzinfo is None:
                dt = dt.replace(tzinfo=timezone.utc)
            return dt.astimezone(timezone.utc)
        except Exception:
            pass
        try:
            iso_dt = datetime.fromisoformat(raw_clean.replace("Z", "+00:00"))
            if iso_dt.tzinfo is None:
                iso_dt = iso_dt.replace(tzinfo=timezone.utc)
            return iso_dt.astimezone(timezone.utc)
        except Exception:
            pass
    return datetime.now(timezone.utc)


def format_eastern(dt: datetime, uppercase: bool = False) -> str:
    local_dt = dt.astimezone(EASTERN_TZ)
    tz_abbr = local_dt.tzname() or "EST"
    month = local_dt.strftime("%b")
    day = local_dt.day
    hour = local_dt.strftime("%I").lstrip("0") or "12"
    minute = local_dt.strftime("%M")
    ampm = local_dt.strftime("%p")
    label = f"{month} {day} · {hour}:{minute} {ampm} {tz_abbr}"
    return label.upper() if uppercase else label


def fetch_url_text(url: str, timeout: int = 12) -> str:
    req = urllib.request.Request(
        url,
        headers={
            "User-Agent": USER_AGENT,
            "Accept": "application/rss+xml, application/xml, text/xml;q=0.9, */*;q=0.8",
        },
    )
    with urllib.request.urlopen(req, timeout=timeout) as resp:
        raw_bytes = resp.read()
        charset = resp.headers.get_content_charset() or "utf-8"
        return raw_bytes.decode(charset, errors="replace")


def parse_rss_xml(xml_text: str, feed_name: str, default_category: str, max_items: int) -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    root = ET.fromstring(xml_text)

    nodes = root.findall(".//item")
    is_atom = False
    if not nodes:
        nodes = root.findall(".//{http://www.w3.org/2005/Atom}entry")
        is_atom = True

    for node in nodes[: max_items * 2]:
        if is_atom:
            raw_title = (node.findtext("{http://www.w3.org/2005/Atom}title") or "").strip()
            link_el = node.find("{http://www.w3.org/2005/Atom}link")
            link = (link_el.attrib.get("href", "") if link_el is not None else "").strip()
            raw_desc = (
                node.findtext("{http://www.w3.org/2005/Atom}summary")
                or node.findtext("{http://www.w3.org/2005/Atom}content")
                or ""
            )
            pub_raw = node.findtext("{http://www.w3.org/2005/Atom}updated") or ""
            source_name = feed_name
        else:
            raw_title = (node.findtext("title") or "").strip()
            link = (node.findtext("link") or "").strip()
            raw_desc = node.findtext("description") or ""
            pub_raw = node.findtext("pubDate") or ""
            source_el = node.find("source")
            source_name = source_el.text.strip() if source_el is not None and source_el.text else feed_name

        if not raw_title or not link:
            continue

        headline, trailing_pub = clean_headline(raw_title)
        if trailing_pub and source_name == feed_name:
            source_name = trailing_pub
        source_name = normalize_publisher(source_name)

        summary = clean_summary(raw_desc, headline, source_name)
        image_url = extract_image_url(node, raw_desc)

        if is_excluded_source(link, source_name, headline, summary):
            continue

        town, county = detect_town_and_county(headline, summary)
        combined = f"{headline} {summary}".lower()
        if not is_connecticut_story(headline, summary, link, source_name, town):
            continue

        matched_cat = classify_story(combined, "" if "Google News" not in feed_name else default_category)
        if not matched_cat:
            continue
        category = matched_cat

        pub_dt = parse_pub_datetime(pub_raw)

        items.append(
            {
                "headline": headline,
                "url": link,
                "publisher": source_name,
                "summary": summary,
                "imageUrl": image_url,
                "published_dt": pub_dt,
                "publishedAt": pub_dt.isoformat(),
                "publishedDisplay": format_eastern(pub_dt),
                "town": town,
                "county": county,
                "category": category,
            }
        )
        if len(items) >= max_items:
            break

    return items


def normalize_publisher(name: str) -> str:
    """Normalize station aliases so WFSB/WTNH/NBC CT deduplicate cleanly."""
    clean = re.sub(r"\s+", " ", (name or "")).strip()
    low = clean.lower()
    if "wfsb" in low or "eyewitness news 3" in low:
        return "WFSB 3"
    if "wtnh" in low or "news 8" in low:
        return "WTNH 8"
    if "nbcconnecticut" in low or "nbc connecticut" in low or "nbc ct" in low:
        return "NBC CT"
    if "ct news junkie" in low or "ctnewsjunkie" in low:
        return "CT News Junkie"
    if "ct insider" in low or "ctinsider" in low:
        return "CT Insider"
    if "ctpost" in low:
        return "CT Post"
    if "patch" in low:
        return "Patch"
    if "fox 61" in low or "fox61" in low:
        return "FOX 61"
    if "news 12" in low or "news12" in low:
        return "News 12 CT"
    return clean


def extract_image_url(node: ET.Element, raw_desc: str = "") -> str:
    """Extract a valid article image URL from RSS media tags or description markup."""
    candidates: list[str] = []
    for tag in (
        "{http://search.yahoo.com/mrss/}content",
        "{http://search.yahoo.com/mrss/}thumbnail",
        "enclosure",
    ):
        for el in node.findall(tag):
            url = (el.attrib.get("url") or "").strip()
            media_type = (el.attrib.get("type") or "").lower()
            if url and (not media_type or media_type.startswith("image/") or tag != "enclosure"):
                candidates.append(url)

    # Also check nested <media:group>/<media:content>
    for el in node.findall(".//{http://search.yahoo.com/mrss/}content"):
        url = (el.attrib.get("url") or "").strip()
        if url:
            candidates.append(url)

    if raw_desc:
        for match in re.findall(r'<img[^>]+src=["\'](https?://[^"\']+)["\']', html.unescape(raw_desc), re.IGNORECASE):
            candidates.append(match.strip())

    blocked_hosts = ("news.google.com", "googleusercontent.com", "gstatic.com", "ggpht.com", "doubleclick.net")
    for url in candidates:
        low = url.lower()
        if any(host in low for host in blocked_hosts):
            continue
        if low.startswith("http://") or low.startswith("https://"):
            return url
    return ""


def _is_google_redirect(url: str) -> bool:
    return "news.google.com" in (url or "").lower()


def _pick_primary_source(sources: list[dict[str, str]]) -> dict[str, str]:
    for s in sources:
        if not _is_google_redirect(s.get("url", "")):
            return s
    return sources[0]


def cluster_stories(raw_items: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Group matching stories across outlets, prefer direct URLs, and sort recency-first."""
    clusters: list[dict[str, Any]] = []
    cluster_tokens: list[set[str]] = []

    for item in raw_items:
        tokens = normalize_tokens(item["headline"])
        matched_idx = None
        for idx, existing_tokens in enumerate(cluster_tokens):
            same_town = (
                clusters[idx]["town"].lower() == item["town"].lower()
                or clusters[idx]["town"] == "Connecticut"
                or item["town"] == "Connecticut"
            )
            sim = jaccard_similarity(tokens, existing_tokens)
            if sim >= 0.42 or (same_town and sim >= 0.30 and len(tokens & existing_tokens) >= 3):
                matched_idx = idx
                break

        src_entry = {
            "publisher": item["publisher"],
            "title": item["headline"],
            "url": item["url"],
        }

        if matched_idx is None:
            uid = hashlib.sha1(item["headline"].lower().encode("utf-8")).hexdigest()[:10]
            clusters.append(
                {
                    "id": f"ct-{uid}",
                    "headline": item["headline"],
                    "summary": item["summary"],
                    "imageUrl": item["imageUrl"],
                    "town": item["town"],
                    "county": item["county"],
                    "category": item["category"],
                    "published_dt": item["published_dt"],
                    "publishedAt": item["publishedAt"],
                    "publishedDisplay": item["publishedDisplay"],
                    "primaryUrl": item["url"],
                    "primaryPublisher": item["publisher"],
                    "sourceCount": 1,
                    "sources": [src_entry],
                }
            )
            cluster_tokens.append(tokens)
        else:
            c = clusters[matched_idx]
            pub_key = item["publisher"].lower()
            existing_by_pub = {s["publisher"].lower(): i for i, s in enumerate(c["sources"])}
            if pub_key in existing_by_pub:
                idx_existing = existing_by_pub[pub_key]
                # Replace Google redirect with direct outlet URL for same station
                if _is_google_redirect(c["sources"][idx_existing]["url"]) and not _is_google_redirect(item["url"]):
                    c["sources"][idx_existing] = src_entry
            else:
                c["sources"].append(src_entry)

            c["sourceCount"] = len({s["publisher"].lower() for s in c["sources"]})

            primary = _pick_primary_source(c["sources"])
            c["primaryUrl"] = primary["url"]
            c["primaryPublisher"] = primary["publisher"]

            if not c["imageUrl"] and item["imageUrl"]:
                c["imageUrl"] = item["imageUrl"]
            if c["town"] == "Connecticut" and item["town"] != "Connecticut":
                c["town"] = item["town"]
                c["county"] = item["county"]
            if len(item["summary"]) > len(c["summary"]):
                c["summary"] = item["summary"]
            if item["publishedAt"] > c["publishedAt"]:
                c["publishedAt"] = item["publishedAt"]
                c["publishedDisplay"] = item["publishedDisplay"]
                c["published_dt"] = item["published_dt"]
            cluster_tokens[matched_idx] |= tokens

    # Recency-first with a fair 3-hour boost for multi-source stories
    clusters.sort(
        key=lambda x: x["published_dt"] + timedelta(hours=3 if x["sourceCount"] >= 2 else 0),
        reverse=True,
    )
    for c in clusters:
        c.pop("published_dt", None)
    return clusters


def fetch_youtube_shorts(limit: int = 6) -> list[dict[str, Any]]:
    """Fetch latest public YouTube Shorts via zero-API-key Atom feed."""
    xml_text = fetch_url_text(YOUTUBE_FEED_URL, timeout=12)
    root = ET.fromstring(xml_text)
    ns = {
        "a": "http://www.w3.org/2005/Atom",
        "yt": "http://www.youtube.com/xml/schemas/2015",
        "m": "http://search.yahoo.com/mrss/",
    }
    case_tags = {
        "CRIME": "CRIME DISPATCH",
        "TRAFFIC": "HIGHWAY WATCH",
        "COURT": "COURT DOCKET",
        "ALERT": "PUBLIC SAFETY",
    }
    shorts: list[dict[str, Any]] = []

    for entry in root.findall("a:entry", ns)[:limit]:
        video_id = (entry.findtext("yt:videoId", "", ns) or "").strip()
        if not re.fullmatch(r"[A-Za-z0-9_-]{6,20}", video_id):
            continue

        title = strip_html(entry.findtext("a:title", "", ns) or "")
        if not title:
            continue

        pub_raw = entry.findtext("a:published", "", ns) or ""
        pub_dt = parse_pub_datetime(pub_raw)
        link_el = entry.find("a:link", ns)
        href = (
            link_el.attrib.get("href", "").strip()
            if link_el is not None
            else f"https://www.youtube.com/shorts/{video_id}"
        )

        raw_desc = entry.findtext("m:group/m:description", "", ns) or ""
        desc = strip_html(raw_desc)
        # Strip trailing hashtag clusters and sign-off duplication for clean card summaries
        desc = re.sub(r"(?:Drop your thoughts below\.\s*)?Stay Sharp,\s*Connecticut\.?.*$", "", desc, flags=re.IGNORECASE).strip()
        desc = re.sub(r"(?:\s+#\w+)+\s*$", "", desc).strip()
        if len(desc) > 320:
            cut = desc[:317].rsplit(" ", 1)[0]
            desc = f"{cut}..."

        town, county = detect_town_and_county(title, desc)
        category = classify_story(f"{title} {desc}", "CRIME") or "CRIME"

        shorts.append(
            {
                "id": f"yt-{video_id}",
                "youtubeId": video_id,
                "isShort": "/shorts/" in href,
                "shortLabel": town,
                "town": town,
                "county": county,
                "category": category,
                "caseTag": case_tags.get(category, "DISPATCH"),
                "headline": title,
                "summary": desc,
                "publishedAt": pub_dt.isoformat(),
                "publishedLabel": format_eastern(pub_dt),
                "image": f"https://i.ytimg.com/vi/{video_id}/oar2.jpg",
                "fallbackImage": f"https://i.ytimg.com/vi/{video_id}/hqdefault.jpg",
                "links": {
                    "youtube": href,
                    "facebook": "https://www.facebook.com/ConnecticutianX",
                    "instagram": "https://www.instagram.com/connecticutianx/",
                    "tiktok": "https://www.tiktok.com/@connecticutianx",
                },
            }
        )

    return shorts


def main() -> int:
    raw_items: list[dict[str, Any]] = []
    errors: list[str] = []

    for feed in CT_FEEDS:
        try:
            xml_text = fetch_url_text(feed["url"], timeout=12)
            parsed = parse_rss_xml(xml_text, feed["name"], feed["default_category"], max_items=18)
            raw_items.extend(parsed)
        except Exception as exc:
            errors.append(f"{feed['name']}: {exc}")

    clustered = cluster_stories(raw_items)[:40]

    if not clustered:
        print("ERROR: No Connecticut stories fetched; leaving existing data/wire.json untouched.", file=sys.stderr)
        if errors:
            print("Feed errors:", "; ".join(errors), file=sys.stderr)
        return 1

    # Final safety sweep ensuring zero courant.com leaks
    clean_items: list[dict[str, Any]] = []
    for item in clustered:
        item["sources"] = [
            s for s in item["sources"] if not is_excluded_source(s.get("url", ""), s.get("publisher", ""), s.get("title", ""))
        ]
        if not item["sources"] or is_excluded_source(item["primaryUrl"], item["primaryPublisher"], item["headline"], item["summary"]):
            continue
        item["sourceCount"] = len({s["publisher"].lower() for s in item["sources"]})
        clean_items.append(item)

    now_utc = datetime.now(timezone.utc)
    payload = {
        "updatedAt": now_utc.isoformat(),
        "updatedDisplay": format_eastern(now_utc, uppercase=True),
        "feedsScanned": len(CT_FEEDS),
        "storyCount": len(clean_items),
        "multiSourceCount": sum(1 for c in clean_items if c["sourceCount"] >= 2),
        "items": clean_items,
    }

    WIRE_FILE.parent.mkdir(parents=True, exist_ok=True)
    WIRE_FILE.write_text(json.dumps(payload, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")

    sitemap_file = ROOT_DIR / "sitemap.xml"
    lastmod_date = now_utc.astimezone(EASTERN_TZ).strftime("%Y-%m-%d")
    sitemap_xml = (
        '<?xml version="1.0" encoding="UTF-8"?>\n'
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n'
        "  <url>\n"
        "    <loc>https://connecticutianx.com/</loc>\n"
        f"    <lastmod>{lastmod_date}</lastmod>\n"
        "    <changefreq>hourly</changefreq>\n"
        "    <priority>1.0</priority>\n"
        "  </url>\n"
        "  <url>\n"
        "    <loc>https://connecticutianx.com/traffic.html</loc>\n"
        f"    <lastmod>{lastmod_date}</lastmod>\n"
        "    <changefreq>hourly</changefreq>\n"
        "    <priority>0.9</priority>\n"
        "  </url>\n"
        "  <url>\n"
        "    <loc>https://connecticutianx.com/advertise.html</loc>\n"
        f"    <lastmod>{lastmod_date}</lastmod>\n"
        "    <changefreq>weekly</changefreq>\n"
        "    <priority>0.7</priority>\n"
        "  </url>\n"
        "</urlset>\n"
    )
    sitemap_file.write_text(sitemap_xml, encoding="utf-8")

    print(
        f"Updated {WIRE_FILE} with {len(clean_items)} CT stories "
        f"({payload['multiSourceCount']} multi-source) from {len(raw_items)} raw feed items."
    )

    try:
        shorts = fetch_youtube_shorts(limit=6)
        if shorts:
            FEATURED_FILE.parent.mkdir(parents=True, exist_ok=True)
            FEATURED_FILE.write_text(json.dumps(shorts, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
            print(f"Updated {FEATURED_FILE} with {len(shorts)} YouTube Shorts.")
        else:
            print("YouTube Shorts warning: 0 entries returned; keeping existing data/featured.json.")
    except Exception as exc:
        print(f"YouTube Shorts warning: {exc}")

    if errors:
        print("Feed warnings:", "; ".join(errors))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
