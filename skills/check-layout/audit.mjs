// Layout audit for the HMSI site. See SKILL.md for how to run it.
// Usage: node audit.mjs [/,/about] [360x800,1280x720]
import path from 'node:path';
import chromium, { inflate } from '@sparticuz/chromium';
import { chromium as playwright } from 'playwright-core';

const BASE = process.env.BASE || 'http://127.0.0.1:3100';
const routes = (process.argv[2] || '/,/about').split(',');
const sizes = (process.argv[3] || '320x640,360x800,375x812,768x1024,1024x768,1280x720,1366x768,1440x900,1920x1080')
  .split(',').map((size) => size.split('x').map(Number));

// The package unpacks its system libraries by itself only on Amazon Linux.
const executablePath = await chromium.executablePath();
await inflate(path.resolve('node_modules/@sparticuz/chromium/bin/al2023.tar.br'));
const env = { ...process.env, LD_LIBRARY_PATH: '/tmp/al2023/lib', FONTCONFIG_PATH: '/tmp/fonts', HOME: '/tmp' };
const browser = await playwright.launch({ executablePath, args: chromium.args, headless: true, env });

function inspect() {
  const vw = document.documentElement.clientWidth;
  const name = (el) => (el.textContent || el.getAttribute('aria-label') || el.tagName).trim().replace(/\s+/g, ' ').slice(0, 40);
  const shown = (el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden' && !el.closest('.sr-only,[aria-hidden="true"]');
  const textRects = (el) => {
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const rects = [];
    while (walker.nextNode()) {
      if (!walker.currentNode.textContent.trim()) continue;
      const range = document.createRange();
      range.selectNodeContents(walker.currentNode);
      rects.push(...range.getClientRects());
    }
    return rects.filter((r) => r.width > 1);
  };
  const lineCount = (el) => textRects(el).reduce((tops, r) => (tops.some((t) => Math.abs(t - r.top) < r.height / 2) ? tops : [...tops, r.top]), []).length;
  // The left and right limits of what the visitor can see of an element. Null if it can scroll into view.
  const limits = (el) => {
    let left = 0;
    let right = vw;
    for (let p = el; p && p !== document.body; p = p.parentElement) {
      const style = getComputedStyle(p);
      if (['auto', 'scroll'].includes(style.overflowX) || style.textOverflow === 'ellipsis') return null;
      if (['hidden', 'clip'].includes(style.overflowX)) {
        const box = p.getBoundingClientRect();
        left = Math.max(left, box.left);
        right = Math.min(right, box.right);
      }
    }
    return { left, right };
  };
  const outside = (rects, limit) => limit && rects.some((r) => r.right > limit.right + 1 || r.left < limit.left - 1);

  const all = [...document.body.querySelectorAll('*')].filter(shown);
  const buttons = all.filter((el) => el.matches('button, a[class*="rounded-full"]'));
  return {
    cutText: all.filter((el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim()) && outside(textRects(el), limits(el))).map(name),
    cutButtons: buttons.filter((el) => outside([el.getBoundingClientRect()], limits(el.parentElement)) || el.scrollWidth > el.clientWidth + 1).map(name),
    wrappedHeader: [...document.querySelectorAll('header a, header button')].filter((el) => shown(el) && el.getAttribute('aria-label') !== 'HMSI home' && lineCount(el) > 1).map(name),
    wrappedButtons: buttons.filter((el) => lineCount(el) > 1).map(name),
    // Stays 0 if a page hides overflow on html or body, so the edge checks above are still needed.
    sideways: document.documentElement.scrollWidth - vw,
  };
}

let failed = 0;
for (const [width, height] of sizes) {
  const page = await browser.newPage({ viewport: { width, height } });
  await page.route(/googletagmanager|google-analytics|googlesyndication|doubleclick/, (route) => route.abort());
  for (const route of routes) {
    await page.goto(BASE + route, { waitUntil: 'load' });
    await page.waitForTimeout(700);
    const result = await page.evaluate(inspect);
    const ok = result.sideways <= 0 && !result.cutText.length && !result.cutButtons.length && !result.wrappedHeader.length;
    if (!ok) failed += 1;
    console.log(ok ? 'ok  ' : 'FAIL', `${width}x${height}`, route, ok ? '' : JSON.stringify(result));
    if (ok && result.wrappedButtons.length) console.log('     two-line buttons:', result.wrappedButtons.join(' | '));
  }
  await page.close();
}
await browser.close();
console.log(failed ? `${failed} failed` : 'all passed');
process.exitCode = failed ? 1 : 0;
