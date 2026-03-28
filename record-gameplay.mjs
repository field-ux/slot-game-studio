/**
 * record-gameplay.mjs
 * Serves the built slot game and records a short gameplay session using Playwright.
 */

import http from 'http';
import fs from 'fs';
import path from 'path';
import { chromium } from '@playwright/test';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.join(__dirname, 'packages', 'game-client', 'dist');
const PORT = 7890;
const VIDEO_DIR = path.join(__dirname, 'packages', 'game-client');

const MIME = {
  '.html': 'text/html',
  '.js': 'application/javascript',
  '.css': 'text/css',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.webm': 'video/webm',
  '.mp4': 'video/mp4',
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
          res.end('Not found');
          return;
        }
        res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
        res.end(data);
      });
    });
    server.listen(PORT, '127.0.0.1', () => {
      console.log(`Server running at http://127.0.0.1:${PORT}`);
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

  console.log('Navigating to game...');
  await page.goto(`http://127.0.0.1:${PORT}/`, { waitUntil: 'networkidle', timeout: 30000 });

  // Wait for loading screen to disappear (game initialised)
  await page.waitForTimeout(3000);

  // Take a screenshot to verify the game loaded
  await page.screenshot({ path: path.join(VIDEO_DIR, 'gameplay-screenshot.png') });
  console.log('Screenshot taken.');

  // Find and click the SPIN button several times to show gameplay
  // The SPIN button is a PixiJS canvas element — we click at the canvas center-bottom area
  const canvas = page.locator('canvas#game-canvas');
  const box = await canvas.boundingBox();

  if (box) {
    // Spin button is roughly at center-x, ~82% down the canvas (footer area)
    const spinX = box.x + box.width / 2;
    const spinY = box.y + box.height * 0.82;

    console.log(`Canvas at x=${box.x} y=${box.y} w=${box.width} h=${box.height}`);
    console.log(`Clicking spin at (${spinX.toFixed(0)}, ${spinY.toFixed(0)})`);

    for (let i = 0; i < 4; i++) {
      await page.mouse.click(spinX, spinY);
      console.log(`Spin ${i + 1} clicked`);
      await page.waitForTimeout(2500); // let spin animation play out
    }
  } else {
    console.warn('Canvas not found, waiting...');
    await page.waitForTimeout(10000);
  }

  // Take final screenshot
  await page.screenshot({ path: path.join(VIDEO_DIR, 'gameplay-final.png') });
  console.log('Final screenshot taken.');

  await context.close(); // finalizes video
  await browser.close();
  server.close();

  // Find the recorded video file
  const files = fs.readdirSync(VIDEO_DIR).filter(f => f.endsWith('.webm'));
  if (files.length > 0) {
    const latest = files.sort().pop();
    const videoPath = path.join(VIDEO_DIR, latest);
    console.log(`Video recorded: ${videoPath}`);
    // Rename to a friendly name
    const outPath = path.join(VIDEO_DIR, 'gameplay-recording.webm');
    fs.renameSync(videoPath, outPath);
    console.log(`Saved as: ${outPath}`);
  } else {
    console.log('No video file found.');
  }

  console.log('Done.');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
