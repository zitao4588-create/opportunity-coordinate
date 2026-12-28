import { chromium } from 'playwright-core';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';

const origin = 'http://127.0.0.1:3728';
const images = join(process.env.RUNNER_TEMP, 'preview', 'images');
await mkdir(images, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome' });
try {
  for (const [device, width, height, theme] of [
    ['desktop', 1440, 960, 'light'],
    ['mobile', 390, 844, 'dark'],
  ]) {
    const context = await browser.newContext({
      viewport: { width, height }, reducedMotion: 'reduce', serviceWorkers: 'block',
    });
    await context.route('**/*', route => new URL(route.request().url()).origin === origin
      ? route.continue() : route.abort());
    await context.addInitScript(value => {
      localStorage.setItem('opportunity-coordinate:theme:v1', value);
    }, theme);
    const page = await context.newPage();
    const routes = new Map([['home', '/'], ['radar', '/radar'], ['cases', '/cases']]);
    for (const [name, path] of routes) {
      const response = await page.goto(origin + path, { waitUntil: 'load' });
      if (!response?.ok()) throw new Error(path + ' HTTP ' + response?.status());
      await page.locator('h1').first().waitFor({ state: 'attached' });
      await page.evaluate(() => document.fonts.ready);
      if (name === 'home') {
        const detail = await page.locator('a[href^="/opportunities/"]').first().getAttribute('href');
        if (!detail) throw new Error('Missing featured opportunity');
        routes.set('detail', detail);
      }
      await page.screenshot({ path: join(images, device + '-' + name + '.png'), animations: 'disabled' });
      if (await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2)) {
        throw new Error(device + ' horizontal overflow on ' + path);
      }
      console.log(device, path, response.status());
    }
    await context.close();
  }
} finally {
  await browser.close();
}
