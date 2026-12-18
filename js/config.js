// ConnecticutianX Public Site Configuration (Zero API Keys Required)
// Edit these plain links & sponsor settings whenever you add sponsors or affiliate links.

export const SITE_CONFIG = {
  siteUrl: 'https://connecticutianx.com',
  liveDataBaseUrl: 'https://raw.githubusercontent.com/centennialist/connecticutianx/main',
  trafficApiUrl: '/.netlify/functions/ctroads',
  socialLinks: {
    instagram: 'https://www.instagram.com/connecticutianx/',
    tiktok: 'https://www.tiktok.com/@connecticutianx',
    facebook: 'https://www.facebook.com/ConnecticutianX',
    youtube: 'https://www.youtube.com/@connecticutianx',
    x: 'https://x.com/ConnecticutianX'
  },
  // Forms submit automatically via Netlify Forms when hosted on Netlify (zero setup, zero API keys).
  // Optionally paste a Formspree or Beehiiv action URL below if hosting elsewhere:
  endpoints: {
    newsletterFormUrl: '',
    sponsorFormUrl: '',
    tipFormUrl: ''
  },
  // Optional Traffic & View Tracking (leave blank if using Cloudflare Web Analytics auto-inject or Netlify Analytics)
  analytics: {
    cloudflareBeaconToken: '',
    ga4MeasurementId: 'G-ZHJ2CS9PHK'
  },
  // Presenting Sponsor Banner (displayed cleanly below the Live CT News Wire)
  // Swap these fields when a Connecticut business books the slot:
  sponsorBanner: {
    enabled: true,
    isHouseAd: true,
    eyebrow: 'PRESENTING SPONSOR · CONNECTICUTIANX GAZETTE',
    title: 'Put Your Connecticut Business in Front of 285K+ Monthly Local Readers',
    copy: 'Category-exclusive placement across our hourly CT Crime & Public Safety Wire, Weekly Briefing newsletter, and daily social reels. Ideal for CT injury firms, security installers, auto body & local services.',
    ctaLabel: 'View Media Kit & Rates →',
    ctaUrl: 'advertise.html'
  },
  // Contextual Affiliate & Safety Picks:
  // 1) Free Option: Sign up for Amazon Associates and paste your Store ID into amazonTag (e.g. 'connecticutianx-20').
  // 2) Or replace any item.url directly with a SimpliSafe, Ring, or Vantrue affiliate link.
  affiliates: {
    amazonTag: 'connecticutia-20',
    disclosure: 'As an Amazon Associate I earn from qualifying purchases. Reader Support: Some product links above are affiliate recommendations that help fund ConnecticutianX at no extra cost to you.',
    items: [
      {
        key: 'dashcam',
        eyebrow: 'COMMUTER PROTECTION · I-95 / I-84 / MERRITT',
        title: 'Best-Rated 4K Dual-Channel Dashcams for CT Motorists',
        copy: 'Connecticut State Police routinely ask commuters for dashcam footage after hit-and-runs and wrong-way incidents. Front + rear night-vision recording protects you on the highway.',
        ctaLabel: 'Shop Top 4K Dual Dashcams →',
        url: 'https://www.amazon.com/s?k=4k+dual+dashcam+night+vision'
      },
      {
        key: 'security',
        eyebrow: 'HOME & DRIVEWAY SECURITY',
        title: 'Floodlight & License-Plate Exterior Security Cameras',
        copy: 'Clear driveway footage and motion floodlights remain the #1 deterrent and investigative lead across Fairfield, New Haven, and Hartford neighborhoods.',
        ctaLabel: 'Compare Floodlight Cameras →',
        url: 'https://www.amazon.com/s?k=outdoor+floodlight+security+camera+4k'
      }
    ]
  }
};
