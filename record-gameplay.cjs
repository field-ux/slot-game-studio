/**
 * record-gameplay.cjs
 * Serves the built slot game and records a gameplay session using Playwright.
 * Run from the paperclip directory: node record-gameplay.cjs
 */

const http = require('http');
const fs = require('fs');
const path = require('path');
const { chromium } = require('@playwright/test');

const GAME_ROOT = path.join(__dirname);
const DIST_DIR = path.join(GAME_ROOT, 'packages', 'game-client', 'dist');
const VIDEO_DIR = path.join(GAME_ROOT, 'packages', 'game-client');
const PORT = 7890;

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.json': 'application/json',
};

function startServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let urlPath = req.url.split('?')[0];
      if (urlPath === '/') urlPath = '/index.html';
      const filePath = path.join(DIST_DIR, urlPath);
      const ext = path.extname(filePath);
      fs.readFile(filePath, (err, data) => {
        if (err) {
          res.writeHead(404);
          res.end('Not found: ' + urlPath);
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(PORT, '127.0.0.1', () => {
      console.log(`Serving dist at http://127.0.0.1:${PORT}`);
      resolve(server);
    });
  });
}

async function main() {
  const server = await startServer();

  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 600, height: 760 },
    recordVideo: {
      dir: VIDEO_DIR,
      size: { width: 600, height: 760 },
    },
  });

  const page = await context.newPage();

  // Capture console logs from the game
  page.on('console', msg => console.log('[browser]', msg.text()));
  page.on('pageerror', err => console.error('[browser error]', err.message));

  console.log('Navigating to game...');
  try {
    await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle', timeout: 20000 });
  } catch (e) {
    console.log('networkidle timeout (ok for canvas apps), continuing...');
  }

  // Wait for game to initialise
  console.log('Waiting for game to load...');
  await page.waitForTimeout(4000);

  // Screenshot after load
  await page.screenshot({ path: path.join(VIDEO_DIR, 'gameplay-screenshot.png') });
  console.log('Screenshot saved: gameplay-screenshot.png');

  // Find the canvas and click the SPIN button area
  const canvas = page.locator('canvas#game-canvas');
  const box = await canvas.boundingBox().catch(() => null);

  if (box) {
    console.log(`Canvas: x=${box.x.toFixed(0)} y=${box.y.toFixed(0)} w=${box.width.toFixed(0)} h=${box.height.toFixed(0)}`);
    // SPIN button is centered horizontally, in the footer (~80% down the canvas height)
    const spinX = box.x + box.width / 2;
    const spinY = box.y + box.height * 0.82;

    for (let i = 1; i <= 5; i++) {
      console.log(`Spin ${i}: clicking at (${spinX.toFixed(0)}, ${spinY.toFixed(0)})`);
      await page.mouse.click(spinX, spinY);
      await page.waitForTimeout(3000);
    }
  } else {
    console.warn('Canvas element not found; waiting for animations...');
    await page.waitForTimeout(15000);
  }

  // Final screenshot
  await page.screenshot({ path: path.join(VIDEO_DIR, 'gameplay-final.png') });
  console.log('Final screenshot saved: gameplay-final.png');

  await context.close(); // finalises video
  await browser.close();
  server.close();

  // Rename video to friendly name
  const files = fs.readdirSync(VIDEO_DIR).filter(f => f.endsWith('.webm') && !f.includes('gameplay-recording'));
  if (files.length > 0) {
    files.sort();
    const latest = files[files.length - 1];
    const src = path.join(VIDEO_DIR, latest);
    const dst = path.join(VIDEO_DIR, 'gameplay-recording.webm');
    fs.renameSync(src, dst);
    const stats = fs.statSync(dst);
    console.log(`Video saved: gameplay-recording.webm (${(stats.size / 1024).toFixed(1)} KB)`);
  } else {
    console.log('No .webm video found.');
  }
}

main().catch(err => {
  console.error('Fatal:', err);
  process.exit(1);
});
