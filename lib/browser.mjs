// Chrome: the installed one when there is one, otherwise a copy downloaded once
// into the user's cache. Hosted builds run without any network access.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { Browser, computeExecutablePath, detectBrowserPlatform, install } from '@puppeteer/browsers';
import puppeteer from 'puppeteer-core';
import { PUPPETEER_REVISIONS } from 'puppeteer-core/internal/revisions.js';
import { ISOLATED, ROOT } from './brand.mjs';

const INSTALLED = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/snap/bin/chromium',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  ...[process.env.PROGRAMFILES, process.env['PROGRAMFILES(X86)'], process.env.LOCALAPPDATA]
    .filter(Boolean)
    .map((dir) => join(dir, 'Google/Chrome/Application/chrome.exe')),
];

let found;
/** Path of Chrome: CHROME_PATH, the usual locations, or the downloaded copy. */
export const chromePath = () => (found ??= findChrome().catch((e) => {
  found = undefined; // a failed download can be tried again
  throw e;
}));

async function findChrome() {
  const { CHROME_PATH } = process.env;
  if (CHROME_PATH) {
    if (!existsSync(CHROME_PATH)) throw new Error(`Chrome not found: CHROME_PATH is ${CHROME_PATH}`);
    return CHROME_PATH;
  }
  const installed = !process.env.MD_PDF_DOWNLOAD_CHROME && INSTALLED.find((p) => existsSync(p));
  if (installed) return installed;

  const target = {
    browser: Browser.CHROME,
    buildId: PUPPETEER_REVISIONS.chrome,
    cacheDir: join(process.env.XDG_CACHE_HOME || join(homedir(), '.cache'), 'mcp-md-pdf-generator'),
    platform: detectBrowserPlatform(),
  };
  const path = computeExecutablePath(target);
  if (existsSync(path)) return path;
  console.error(`Chrome not found: downloading version ${target.buildId} into ${target.cacheDir} (first use only)…`);
  try {
    await install(target);
  } catch (e) {
    throw new Error(`Chrome not found, and its download failed (${e.message}). Install Chrome or Chromium, or set CHROME_PATH.`);
  }
  return path;
}

/** Chrome for Marp, which starts it itself and takes no extra arguments. */
export async function marpChromePath() {
  const chrome = await chromePath();
  if (!ISOLATED) return chrome;
  process.env.MD_PDF_CHROME = chrome; // read by the script
  return join(ROOT, 'lib/chrome-offline.sh');
}

export async function launch() {
  const executablePath = ISOLATED ? await marpChromePath() : await chromePath();
  const options = {
    executablePath,
    headless: true,
    args: [
      '--font-render-hinting=none',
      ...(ISOLATED ? [] : ['--allow-file-access-from-files']),
      ...(process.env.CHROME_NO_SANDBOX ? ['--no-sandbox'] : []),
    ],
  };
  try {
    return await puppeteer.launch(options);
  } catch (e) {
    throw new Error(explain(e.message, await chromePath()));
  }
}

/** The two usual failures of Chrome on Linux, without its stack trace. */
function explain(message, chrome) {
  if (/No usable sandbox/.test(message)) {
    return `Chrome cannot start its sandbox on this system (${chrome}). Install Chrome from its official package, use the Docker image, or set CHROME_NO_SANDBOX=1 if you only build documents you trust.`;
  }
  const library = message.match(/error while loading shared libraries: ([^:\s]+)/)?.[1];
  if (library) return `Chrome needs a system library that is missing: ${library}. Install Chrome or Chromium from your package manager, or use the Docker image.`;
  return message;
}
