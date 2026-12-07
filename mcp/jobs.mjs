// Runs builds and previews in worker processes, a few at a time.
import { fork } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromePath } from '../lib/browser.mjs';

const WORKER = fileURLToPath(new URL('./worker.mjs', import.meta.url));
const TIMEOUT = 3 * 60_000;
const MAX_WAITING = 20;
const WINDOWS = process.platform === 'win32';

const running = new Set();
const waiting = [];
const maxRunning = () => Number(process.env.MD_PDF_MAX_JOBS) || 2;

/** Ends a worker and the Chrome it started: they share a process group. */
function kill(child) {
  try {
    if (WINDOWS) child.kill('SIGKILL');
    else process.kill(-child.pid, 'SIGKILL');
  } catch {
    // already gone
  }
}
process.on('exit', () => running.forEach(kill));

/** `isolated`: the Markdown is not trusted, see ISOLATED in lib/brand.mjs. */
export async function runJob(job, { isolated = false } = {}) {
  if (running.size + waiting.length >= maxRunning() + MAX_WAITING) throw new Error('The server is busy: try again in a moment');
  // Looked up here, so that two jobs never download Chrome at the same time.
  const chrome = job.kind === 'preview' ? undefined : await chromePath();
  return new Promise((resolve, reject) => {
    waiting.push({ job, chrome, isolated, resolve, reject });
    next();
  });
}

function next() {
  if (!waiting.length || running.size >= maxRunning()) return;
  const { job, chrome, isolated, resolve, reject } = waiting.shift();
  const { MD_PDF_TOKEN, ...env } = process.env; // builds have no use for the server's secret
  if (chrome) env.CHROME_PATH = chrome;
  if (isolated) env.MD_PDF_ISOLATED = '1';
  // Chrome and Marp leave temporary files behind: they go into a folder of the job.
  const temp = mkdtempSync(join(tmpdir(), 'md-pdf-job-'));
  Object.assign(env, { TMPDIR: temp, TEMP: temp, TMP: temp });
  // stdout may carry the MCP protocol: workers only get stderr.
  const child = fork(WORKER, { env, detached: !WINDOWS, stdio: ['ignore', 'ignore', 'inherit', 'ipc'] });
  running.add(child);

  let done = false;
  const finish = (settle, value) => {
    if (done) return;
    done = true;
    clearTimeout(timer);
    kill(child);
    running.delete(child);
    rmSync(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 50 });
    settle(value);
    next();
  };
  const timer = setTimeout(() => finish(reject, new Error(`Stopped after ${TIMEOUT / 60_000} minutes`)), TIMEOUT);
  child.once('message', ({ result, error }) => (error ? finish(reject, new Error(error)) : finish(resolve, result)));
  child.once('error', (e) => finish(reject, e));
  child.once('exit', (code, signal) => finish(reject, new Error(`The build stopped unexpectedly (${signal ?? `code ${code}`})`)));
  child.send(job, (e) => e && finish(reject, e));
}
