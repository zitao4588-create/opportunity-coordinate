import tailwindcss from '@tailwindcss/postcss';
import { fileURLToPath } from 'node:url';
import vinext from 'vinext';
import { defineConfig } from 'vite';
import { resolveMonitoringDefines } from './build/monitoring-env.mjs';

const workerConfig = {
  name: 'jihui',
  main: 'vinext/server/app-router-entry',
  compatibility_date: '2026-12-01',
  compatibility_flags: ['nodejs_compat'],
};

export default defineConfig(async ({ mode }) => {
  const monitoringDefines = resolveMonitoringDefines({
    mode,
    envDir: fileURLToPath(new URL('.', import.meta.url)),
  });
  const siteUrlDefine = process.env.NEXT_PUBLIC_SITE_URL
    ? { 'process.env.NEXT_PUBLIC_SITE_URL': JSON.stringify(process.env.NEXT_PUBLIC_SITE_URL) }
    : {};
  const releaseSha = process.env.RELEASE_SHA || process.env.GITHUB_SHA || 'local-dev';
  const releaseShaDefine = {
    'process.env.JIHUI_RELEASE_SHA': JSON.stringify(releaseSha),
  };

  // Keep Wrangler and Miniflare state project-local. These are non-secret tool
  // settings; application environment belongs in `.env*` files.
  process.env.WRANGLER_WRITE_LOGS ??= 'false';
  process.env.WRANGLER_LOG_PATH ??= '.wrangler/logs';
  process.env.MINIFLARE_REGISTRY_PATH ??= '.wrangler/registry';

  // Wrangler snapshots its log path while the Cloudflare plugin is imported.
  const { cloudflare } = await import('@cloudflare/vite-plugin');

  return {
    css: { postcss: { plugins: [tailwindcss()] } },
    define: { ...monitoringDefines, ...siteUrlDefine, ...releaseShaDefine },
    plugins: [
      vinext(),
      cloudflare({
        viteEnvironment: { name: 'rsc', childEnvironments: ['ssr'] },
        config: workerConfig,
      }),
    ],
  };
});
