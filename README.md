# ConnecticutianX (`connecticutianx.com`)

**Live Connecticut Crime, Highway & Public Safety Wire — Zero API Keys, Zero Monthly Hosting Cost.**

Hosted by **ConnecticutianX**, this static site combines a **Modern Newsroom** design (`connecticutianx.com`) with an **hourly automated 169-town Connecticut News Wire** (`data/wire.json`), auto-synced playable **YouTube Shorts** (`data/featured.json`), a mobile-first **Slide-Up Share Sheet**, Night/Day Edition mode (Night default), and ready-to-monetize slots for email capture, local business sponsors, and commuter/home safety gear.

Every hourly GitHub Actions update uses `[skip ci]` so Netlify builds cost **$0 / 0 credits**, while the site fetches the newest `wire.json` and `featured.json` straight from GitHub with automatic local fallback.

---

## Project Structure

```text
connecticutianx/
├── index.html                        # Main Modern Newsroom website + interactive CT county map
├── advertise.html                    # Dedicated 2026 Media Kit, rate cards & sponsor inquiry form
├── css/styles.css                    # Modern Newsroom Day & Night design system
├── js/
│   ├── config.js                     # Social URLs, sponsor banner, analytics IDs & affiliate links
│   └── app.js                        # Interactive CT map, 9:16 Reels, wire filters & forms
├── data/
│   ├── wire.json                     # Auto-generated hourly CT news feed (no courant.com)
│   └── featured.json                 # Your 3 spotlighted 9:16 ConnecticutianX Reels
├── assets/                           # Crest emblem, portrait & bespoke editorial photo plates
├── scripts/
│   └── fetch_ct_news.py              # Pure Python 3 stdlib news fetcher (0 pip packages, 0 API keys)
├── .github/workflows/
│   └── update-news.yml               # Runs fetch_ct_news.py every hour on GitHub for $0
└── refresh_news.command              # Double-click on Mac to refresh news locally anytime
```

---

## 3-Step Free Launch Guide (`connecticutianx.com`)

### Step 1: Push This Folder to GitHub (Enables Hourly Auto-Updates)
1. Create a free repository on GitHub (e.g. `connecticutianx-site`) and push this folder to the `main` branch.
2. In your GitHub repo, go to **Settings → Actions → General → Workflow permissions**, select **Read and write permissions**, and save.
3. GitHub Actions ([`.github/workflows/update-news.yml`](.github/workflows/update-news.yml)) will now run `python3 scripts/fetch_ct_news.py` **every hour** (and anytime you click **Run workflow** in the **Actions** tab), updating `data/wire.json` automatically with zero API keys.

### Step 2: Deploy for Free & Connect `connecticutianx.com`
1. Create a free **Netlify** account (recommended — makes all 4 site forms work out of the box with zero API keys) or **Cloudflare Pages** account.
2. Click **Add new site → Import an existing project** and select your GitHub repository.
   - **Build command:** leave empty
   - **Publish directory:** `.` (root folder)
3. Add your custom domain **`connecticutianx.com`** under **Domain management** and point your DNS records there.
4. Every time GitHub Actions updates `data/wire.json` (hourly), Netlify/Cloudflare automatically publishes the fresh feed within seconds.

### Step 3: Customize Featured Reels, Sponsors & Links
- **Weekly Newsletter, Sponsor Inquiries & Tips:** On Netlify, all 4 forms (`newsletter-hero`, `newsletter-banner`, `sponsor-inquiry`, `anonymous-tip`) appear automatically under **Site → Forms** in your Netlify dashboard. Want emails to forward to Formspree or Beehiiv instead? Just paste the URL into [`js/config.js`](js/config.js).
- **Spotlight Your Latest Reels:** Edit [`data/featured.json`](data/featured.json) with your latest Facebook/Instagram/TikTok/YouTube Reel URLs, headlines, and opening hooks.
- **Flip On a Paying Sponsor or Affiliate Links:** Edit `sponsorBanner` or `affiliates` in [`js/config.js`](js/config.js).

---

## Refreshing News Locally on Mac
Double-click [`refresh_news.command`](refresh_news.command) or run in Terminal:

```bash
python3 scripts/fetch_ct_news.py
```

Stay Sharp, Connecticut.
