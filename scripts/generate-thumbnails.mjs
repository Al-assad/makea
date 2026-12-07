// Run with Playwright installed and a local Chrome browser available.
import { mkdir, writeFile } from 'node:fs/promises';
import { createServer } from 'vite';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE || 'playwright');
const server = await createServer({ server: { host: '127.0.0.1', port: 0 }, plugins: [{
  name: 'thumbnail-page',
  configureServer(server) {
    server.middlewares.use('/thumbnail-generator', (_req, res) => {
      res.setHeader('Content-Type', 'text/html');
      res.end('<!doctype html><title>Generate thumbnails</title>');
    });
  },
}] });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', headless: false });
  const page = await browser.newPage();
  page.on("console", msg => { if (msg.type() === "error") console.error(msg.text()); });
  page.on("pageerror", console.error);
  await page.goto(server.resolvedUrls.local[0] + 'thumbnail-generator');
  const ids = await page.evaluate(async () => {
    const { IKEA_CATALOG } = await import('/src/data/ikeaCatalog.ts');
    const { loadFurnitureModel } = await import('/src/models/index.ts');
    const { requestModelThumbnail } = await import('/src/three/thumbnailRenderer.ts');
    const items = new Map(IKEA_CATALOG.map(item => [item.playableModelId ?? item.id, item]));
    window.generateThumbnail = id => requestModelThumbnail(id, () => loadFurnitureModel(items.get(id)));
    return [...items.keys()];
  });
  await mkdir('src/assets/thumbnails', { recursive: true });
  for (const id of ids) {
    const url = await page.evaluate(id => window.generateThumbnail(id), id);
    if (!url.startsWith('data:image/webp;base64,')) throw Error('Failed to render ' + id + ' ' + url.slice(0, 32));
    await writeFile('src/assets/thumbnails/' + id + '.webp', Buffer.from(url.split(',')[1], 'base64'));
  }
  console.log('Generated', ids.length, 'thumbnails');
} finally {
  await browser?.close();
  await server.close();
}
