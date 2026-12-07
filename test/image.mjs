// Tries a Docker image as it is meant to run: read-only, unprivileged, with a brand
// mounted in /brands. Usage: npm run test:image -- <image>
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';

const image = process.argv[2];
if (!image) throw new Error('Usage: npm run test:image -- <image>');
const docker = (...args) => execFileSync('docker', args, { encoding: 'utf8' }).trim();

const brand = mkdtempSync(join(tmpdir(), 'md-pdf-brand-'));
chmodSync(brand, 0o755); // the container runs as another user
writeFileSync(join(brand, 'brand.json'), JSON.stringify({ schema: 1, name: 'acme', identity: { company: 'Acme' } }));

const id = docker(
  'run', '-d', '-p', '127.0.0.1::3000', '--read-only', '--tmpfs', '/tmp:size=1g', '--shm-size', '512m', '--cap-drop', 'ALL',
  '--security-opt', 'no-new-privileges:true', '-e', 'MD_PDF_TOKEN=test', '-e', 'MD_PDF_BRAND=acme', '-v', `${brand}:/brands/acme:ro`, image
);
try {
  const url = `http://${docker('port', id, '3000').split('\n')[0]}`;
  const up = () => fetch(`${url}/health`).then((r) => r.ok, () => false);
  for (let i = 0; !(await up()); i++) {
    assert.ok(i < 60, 'The server does not answer');
    await new Promise((resolve) => setTimeout(resolve, 500));
  }
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(new StreamableHTTPClientTransport(new URL(`${url}/mcp`), { requestInit: { headers: { authorization: 'Bearer test' } } }));
  const body = '# {{company}}\n\n```mermaid\nflowchart LR\n  A --> B\n```\n';
  for (const [kind, front, count] of [['doc', '', 1], ['slides', '', 2], ['print', 'format: a5\ncolorMode: cmyk\n', 2]]) {
    const r = await client.callTool({ name: `generate_${kind}`, arguments: { markdown: `---\ntitle: T\n${front}---\n\n${body}` } }, undefined, { timeout: 120_000 });
    const text = r.content[0].text;
    assert.ok(!r.isError, text);
    assert.doesNotMatch(text, /Warning/);
    assert.equal(r.content[1]?.type, 'image');
    const links = [...text.matchAll(/^Generated: (.+)$/gm)].map((m) => m[1]);
    assert.equal(links.length, count);
    for (const link of links) assert.equal((await fetch(link)).status, 200);
    console.log(`✔ ${kind}`);
  }
  await client.close();
} catch (e) {
  console.error(execFileSync('docker', ['logs', id], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'] }));
  throw e;
} finally {
  docker('rm', '-f', id);
  rmSync(brand, { recursive: true, force: true });
}
