const UMAMI_WEBSITE_ID_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const CLOUDFLARE_WEB_ANALYTICS_TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const GOOGLE_VERIFICATION_PATTERN = /^[A-Za-z0-9_-]{1,256}$/;

function optionalString(value) {
  if (typeof value !== 'string') return null;
  const normalized = value.trim();
  return normalized || null;
}

function httpsScriptUrl(value) {
  const candidate = optionalString(value);
  if (!candidate) return null;

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol !== 'https:' || parsed.username || parsed.password) return null;
    return parsed.href;
  } catch {
    return null;
  }
}

export function resolveMonitoringConfig(env = {}) {
  const scriptUrl = httpsScriptUrl(env.NEXT_PUBLIC_UMAMI_SCRIPT_URL);
  const websiteId = optionalString(env.NEXT_PUBLIC_UMAMI_WEBSITE_ID);
  const cloudflareToken = optionalString(env.NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN);
  const googleVerification = optionalString(env.GOOGLE_SITE_VERIFICATION);
  const cloudflare = cloudflareToken
    && CLOUDFLARE_WEB_ANALYTICS_TOKEN_PATTERN.test(cloudflareToken)
    ? { token: cloudflareToken }
    : null;

  return {
    cloudflare,
    // Cloudflare is the production default. Keeping Umami as a fallback avoids
    // double-counting if both providers are accidentally configured.
    umami: !cloudflare && scriptUrl && websiteId && UMAMI_WEBSITE_ID_PATTERN.test(websiteId)
      ? { scriptUrl, websiteId }
      : null,
    googleVerification: googleVerification && GOOGLE_VERIFICATION_PATTERN.test(googleVerification)
      ? googleVerification
      : null,
  };
}

export function getCloudflareScriptAttributes(cloudflare) {
  if (!cloudflare) return null;
  return {
    src: 'https://static.cloudflareinsights.com/beacon.min.js',
    type: 'module',
    defer: true,
    'data-cf-beacon': JSON.stringify({ token: cloudflare.token, spa: true }),
  };
}

export function getUmamiScriptAttributes(umami) {
  if (!umami) return null;
  return {
    src: umami.scriptUrl,
    defer: true,
    'data-website-id': umami.websiteId,
    'data-do-not-track': 'true',
    'data-exclude-search': 'true',
  };
}
