# Opportunity Radar Monitoring Runbook

## Public data-health surface

- Route: `/monitoring`
- Published source: `public/data/monitoring/latest.json`
- The snapshot is generated from the public manifest, the formal library, the watchlist, and the latest ignored weekly review report.
- It is a published snapshot, not a live connector. A new local review becomes public only after validation, commit, version save, and deployment.
- Review errors never change an opportunity's business status automatically.

## Privacy-safe traffic analytics

The implementation follows the Open Source Commercial Radar pattern but must use a dedicated Umami website record for this site. Do not reuse the reference site's website ID because that would merge two products' traffic.

When all required values are configured in Sites, the build may load Umami and Search Console verification:

- `NEXT_PUBLIC_UMAMI_SCRIPT_URL`
- `NEXT_PUBLIC_UMAMI_WEBSITE_ID`
- `GOOGLE_SITE_VERIFICATION`

Without a valid script URL and website ID, Umami stays completely disabled. The event layer sends only five allow-listed event types and never sends search text, email, account identifiers, cookies, IP addresses, or full source URLs.

## Release checks

1. `npm run data:validate`
2. `npm run test:monitoring`
3. `npm run lint`
4. `npm run build`
5. Confirm `/monitoring` renders the current snapshot and labels limited review coverage accurately.
6. Confirm the Site access policy and deployment result separately.
