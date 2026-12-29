// Preloaded into tools/shots.cjs by positions.cjs. Notes the game's own player
// and camera at each screenshot, read from the instrumented copy of the ward
// and not from the tool, plus any request that leaves the page.
const fs = require('fs');
const { chromium } = require('playwright');
const { SHOT_TRACE, SHOT_METAL } = process.env;
const note = (row) => fs.appendFileSync(SHOT_TRACE, JSON.stringify(row) + '\n');

const launch = chromium.launch.bind(chromium);
chromium.launch = async (options) => {
  const browser = await launch(SHOT_METAL ? { ...options, args: ['--use-angle=metal'] } : options);
  const newPage = browser.newPage.bind(browser);
  browser.newPage = async (o) => {
    const page = await newPage(o);
    note({ page: true });
    page.on('request', (r) => /^(file|data|blob):/.test(r.url()) || note({ network: r.url() }));
    page.on('websocket', (w) => note({ network: w.url() }));
    const screenshot = page.screenshot.bind(page);
    page.screenshot = async (o) => {
      note({ file: require('path').basename(o.path), ...(await page.evaluate(() => window.__shotPose())) });
      return screenshot(o);
    };
    return page;
  };
  return browser;
};
