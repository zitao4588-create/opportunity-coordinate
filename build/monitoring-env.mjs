import { loadEnv } from 'vite';

export const MONITORING_ENV_NAMES = Object.freeze([
  'NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_TOKEN',
  'NEXT_PUBLIC_UMAMI_SCRIPT_URL',
  'NEXT_PUBLIC_UMAMI_WEBSITE_ID',
  'GOOGLE_SITE_VERIFICATION',
]);

const monitoringEnvPrefixes = [
  'NEXT_PUBLIC_CLOUDFLARE_WEB_ANALYTICS_',
  'NEXT_PUBLIC_UMAMI_',
  'GOOGLE_SITE_VERIFICATION',
];

export function resolveMonitoringDefines({ mode, envDir, processEnv = process.env }) {
  const fileEnv = loadEnv(mode, envDir, monitoringEnvPrefixes);
  return Object.fromEntries(
    MONITORING_ENV_NAMES.flatMap((name) => {
      const value = processEnv[name] ?? fileEnv[name];
      return value === undefined ? [] : [[`process.env.${name}`, JSON.stringify(value)]];
    }),
  );
}
