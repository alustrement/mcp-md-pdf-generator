// MCP server: stdio on local files, HTTP isolated from the machine it runs on.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, before, test } from 'node:test';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { ROOT } from '../lib/brand.mjs';

const CLI = join(ROOT, 'bin/cli.mjs');
const TOKEN = 'test-token';
const SECRET = 'SECRET-CONTENT-42';
const dir = mkdtempSync(join(tmpdir(), 'md-pdf-mcp-test-'));
const secret = join(dir, 'secret.txt');
writeFileSync(secret, SECRET);

const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="80" height="40"><rect width="80" height="40" fill="#c00"/></svg>';
mkdirSync(join(dir, 'brands/acme'), { recursive: true });
writeFileSync(join(dir, 'brands/acme/logo.svg'), SVG);
writeFileSync(join(dir, 'brands/acme/brand.json'), JSON.stringify({ schema: 1, name: 'acme', identity: { company: 'Acme' }, images: { logo: 'logo.svg' } }));

/** Environment without the settings of this machine. */
const env = { HOME: process.env.HOME, PATH: process.env.PATH, TMPDIR: dir, MD_PDF_BRANDS_DIR: join(dir, 'brands'), MD_PDF_BRAND: 'acme' };
for (const name of ['CHROME_PATH', 'CHROME_NO_SANDBOX', 'XDG_CACHE_HOME']) if (process.env[name]) env[name] = process.env[name];

function startServer(settings) {
  const child = spawn(process.execPath, [CLI, 'serve'], { env: { ...env, MD_PDF_PORT: '0', ...settings }, stdio: ['ignore', 'ignore', 'pipe'] });
  return new Promise((resolve, reject) => {
    let log = '';
    child.stderr.on('data', (chunk) => {
      log += chunk;
      const url = log.match(/MCP server: (\S+)\/mcp/)?.[1];
      if (url) resolve({ child, url });
    });
    child.once('exit', () => reject(new Error(log)));
  });
}
async function connect(transport) {
  const client = new Client({ name: 'test', version: '1' });
  await client.connect(transport);
  return client;
}
const call = (client, name, args) => client.callTool({ name, arguments: args }, undefined, { timeout: 120_000 });
async function text(data) {
  const task = getDocument({ data: new Uint8Array(data), verbosity: 0 });
  const doc = await task.promise;
  let out = '';
  for (let i = 1; i <= doc.numPages; i++) out += (await (await doc.getPage(i)).getTextContent()).items.map((t) => t.str).join(' ') + '\n';
  await task.destroy();
  return out;
}
const links = (r) => [...r.content[0].text.matchAll(/^Generated: (.+)$/gm)].map((m) => m[1]);
const download = async (url) => Buffer.from(await (await fetch(url)).arrayBuffer());

let server;
let remote;
let spy;
const visits = [];
before(async () => {
  server = await startServer({ MD_PDF_TOKEN: TOKEN });
  remote = await connect(new StreamableHTTPClientTransport(new URL(`${server.url}/mcp`), { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } }));
  spy = createServer((req, res) => {
    visits.push(req.url);
    res.end('x');
  });
  await new Promise((resolve) => spy.listen(0, '127.0.0.1', resolve));
});
after(async () => {
  await remote?.close();
  server?.child.kill();
  spy?.close();
  rmSync(dir, { recursive: true, force: true });
});

test('stdio: builds and previews local files', async () => {
  const local = await connect(new StdioClientTransport({ command: process.execPath, args: [CLI, 'mcp'], env, stderr: 'ignore' }));
  try {
    const output = join(dir, 'new/card.pdf');
    const markdown = '---\ntitle: Card\nformat: business-card\ncolorMode: cmyk\n---\n\n# {{company}}\n';
    const r = await call(local, 'generate_print', { markdown, output });
    assert.ok(!r.isError, r.content[0].text);
    assert.deepEqual(r.content.map((c) => c.type), ['text', 'image']);
    assert.deepEqual(links(r), [output, output.replace('.pdf', '-printer.pdf')]);
    assert.match(await text(readFileSync(output)), /Acme/);

    const preview = await call(local, 'preview_pdf', { pdf: output, first: 1 });
    assert.equal(preview.content[0].type, 'image');
    assert.match((await call(local, 'preview_pdf', { pdf: output, first: 9 })).content[0].text, /Page 9 does not exist/);
    assert.match((await call(local, 'preview_pdf', { pdf: '/nope.pdf', first: 1 })).content[0].text, /File not found/);
  } finally {
    await local.close();
  }
});

test('HTTP: returns download links, and previews them', async () => {
  const { tools } = await remote.listTools();
  assert.deepEqual(Object.keys(tools.find((t) => t.name === 'generate_print').inputSchema.properties), ['markdown', 'brand']);
  const r = await call(remote, 'generate_doc', { markdown: '---\ntitle: My Report\n---\n\n## One\n\nText.\n', html: true });
  assert.ok(!r.isError, r.content[0].text);
  const [pdf, html] = links(r);
  assert.match(pdf, new RegExp(`^${server.url}/files/[0-9a-f-]{36}/my-report\\.pdf$`));
  assert.match(await text(await download(pdf)), /My Report/);
  assert.match((await fetch(html)).headers.get('content-disposition'), /^attachment/);
  assert.doesNotMatch(r.content[0].text, new RegExp(dir));
  assert.equal((await call(remote, 'preview_pdf', { pdf, first: 1 })).content[0].type, 'image');
  // Neither the source, nor anything outside the folder of the build.
  for (const path of [pdf.replace('.pdf', '.md'), `${pdf}/../../../secret.txt`, `${server.url}/files/..%2f..%2fsecret.txt`]) {
    assert.equal((await fetch(path)).status, 404);
  }
});

test('HTTP: interactive cheat sheet', async () => {
  assert.match((await call(remote, 'show_syntax', {})).content[0].text, /\*\*cards\*\*/);
  const cards = await call(remote, 'show_syntax', { topic: 'cards', brand: 'default' });
  assert.deepEqual(cards.content.map((c) => c.type), ['text', 'image']);
  assert.match(cards.content[0].text, /::: cards[\s\S]*`outline`/);
  const own = await call(remote, 'show_syntax', { markdown: '::: cards {cols=7}\n- **A** b\n:::' });
  assert.match(own.content[0].text, /^Warning: .*invalid cols "7"/);
  assert.equal(own.content[1].type, 'image');
  assert.match((await call(remote, 'show_syntax', { topic: 'nothing' })).content[0].text, /Unknown topic/);
  assert.ok((await call(remote, 'show_syntax', { topic: 'cards', brand: `${dir}/brands/acme` })).isError);
  const icons = await call(remote, 'show_syntax', { topic: 'material', brand: 'default' });
  assert.deepEqual(icons.content.map((c) => c.type), ['text', 'image']);
  assert.match(icons.content[0].text, /^# Pictograms\n[\s\S]*Material Symbols[\s\S]*- :groups: \*\*Training\*\*/);
  assert.match(icons.content[0].text, /- `icons`, .*`outlined` .*`rounded` .*`sharp` .*Here: `outlined`\./);
  const symbol = await call(remote, 'show_syntax', { markdown: '::: cards\n- :rocket_launch: **Launch** Soon.\n:::' });
  assert.deepEqual(symbol.content.map((c) => c.type), ['image']);
  assert.match((await call(remote, 'get_guide', {})).content[0].text, /## Pictograms\n\n`:name:`.*Material Symbols/);
  assert.match((await remote.getPrompt({ name: 'md-doc', arguments: { topic: 'a report' } })).messages[0].content.text, /Material Symbols pictogram/);
  assert.match((await remote.getPrompt({ name: 'md-help', arguments: {} })).messages[0].content.text, /show_syntax/);
  assert.match(remote.getInstructions(), /Never guess/);
});

test('HTTP: simultaneous builds keep their own warnings and language', async () => {
  const deck = (lang, extra) => call(remote, 'generate_slides', { markdown: `---\ntitle: Deck ${lang}\nlang: ${lang}\n---\n\n# "Title"\n${extra}`, formats: ['pdf'] });
  const [fr, en] = await Promise.all([deck('fr', '\n![](missing.png)\n'), deck('en', '\n![]({{logo}})\n')]);
  assert.match(fr.content[0].text, /Warning: .*Image not loaded: missing\.png/);
  assert.doesNotMatch(en.content[0].text, /Warning/);
  assert.match(await text(await download(links(fr)[0])), /«\s*Title\s*»/);
  assert.match(await text(await download(links(en)[0])), /“Title”/);
});

test('HTTP: a document reaches neither the files of the server nor the network', async () => {
  const web = `http://127.0.0.1:${spy.address().port}`;
  const attack = `<iframe src="file://${secret}"></iframe>
<iframe src="${web}/frame"></iframe><img src="${web}/img">
<link rel="stylesheet" href="${web}/css">
<div id="o">none</div>
<script>for (const u of ["file://${secret}", "${web}/fetch"]) fetch(u).then((r) => r.text()).then((t) => { o.textContent = t; });
new WebSocket("${web.replace('http', 'ws')}/ws");</script>

![](${secret}) ![](${web}/md)`;
  for (const [tool, front] of [['generate_doc', ''], ['generate_slides', ''], ['generate_print', 'format: a5']]) {
    const r = await call(remote, tool, { markdown: `---\ntitle: T\n${front}\n---\n\n# Attack\n\n${attack}\n` });
    assert.ok(!r.isError, r.content[0].text);
    for (const link of links(r)) {
      const data = await download(link);
      assert.doesNotMatch(link.endsWith('.pdf') ? await text(data) : data.toString(), new RegExp(SECRET));
    }
  }
  assert.deepEqual(visits, []);

  const refused = async (front, expected, args = {}) => {
    const r = await call(remote, 'generate_print', { markdown: `---\nformat: a5\n${front}\n---\n\n# T\n`, ...args });
    assert.ok(r.isError);
    assert.match(r.content[0].text, expected);
  };
  await refused(`brand: ${dir}/brands/acme`, /Unknown brand: .* \(available: default, .*acme\)$/);
  await refused('', /Unknown brand/, { brand: `${dir}/brands/acme` });
  await refused(`colorMode: cmyk\niccProfile: ${join(ROOT, 'profiles/fogra39.icc')}`, /Unknown iccProfile/);
  assert.ok((await call(remote, 'get_guide', { brand: `${dir}/brands/acme` })).isError);
});

test('a frontmatter never runs code', async () => {
  const mark = join(dir, 'executed');
  for (const lang of ['js', 'javascript', ' js', 'JS']) {
    const markdown = `---${lang}\n{ title: (process.getBuiltinModule("fs").writeFileSync(${JSON.stringify(mark)}, ""), "x") }\n---\n\n# T\n`;
    const r = await call(remote, 'generate_doc', { markdown });
    assert.match(r.content[0].text, /only YAML is accepted/);
  }
  assert.ok(!existsSync(mark));
});

test('HTTP: copies the results to the export folder, and removes them in time', async () => {
  const exportDir = join(dir, 'export');
  mkdirSync(exportDir);
  writeFileSync(join(exportDir, 'notes.md'), 'not ours');
  await assert.rejects(startServer({ MD_PDF_TOKEN: TOKEN, MD_PDF_EXPORT_DIR: join(dir, 'nope') }), /MD_PDF_EXPORT_DIR must be an existing folder/);

  const other = await startServer({ MD_PDF_TOKEN: TOKEN, MD_PDF_EXPORT_DIR: exportDir, MD_PDF_EXPORT_AS: 'inbox/', MD_PDF_EXPORT_TTL: '0.005' });
  const client = await connect(new StreamableHTTPClientTransport(new URL(`${other.url}/mcp`), { requestInit: { headers: { authorization: `Bearer ${TOKEN}` } } }));
  try {
    const doc = (title) => call(client, 'generate_doc', { markdown: `---\ntitle: ${title}\n---\n\n# ${title}\n` });
    const first = await doc('First');
    const copied = [...first.content[0].text.matchAll(/^Copied: inbox\/(first-[0-9a-f]{8}\.pdf)$/gm)].map((m) => m[1]);
    assert.equal(copied.length, 1, first.content[0].text);
    assert.match(first.content[0].text, /stay 0 minutes in inbox\//);
    assert.deepEqual(await download(links(first)[0]), readFileSync(join(exportDir, copied[0])));

    await new Promise((resolve) => setTimeout(resolve, 500)); // older than the TTL
    await doc('Second');
    assert.deepEqual(readdirSync(exportDir).map((f) => f.replace(/[0-9a-f]{8}/, 'ID')).sort(), ['notes.md', 'second-ID.pdf']);
  } finally {
    await client.close();
    other.child.kill();
  }
});

test('builds leave no temporary file behind', () => {
  assert.deepEqual(readdirSync(dir).filter((f) => !/^(brands|new|export|secret\.txt|md-pdf-files-\w+)$/.test(f)), []);
});

test('HTTP: access control', async () => {
  const post = (headers, url = server.url) =>
    fetch(`${url}/mcp`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', accept: 'application/json, text/event-stream', ...headers },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list' }),
    });
  assert.equal((await post({})).status, 401);
  assert.equal((await post({ authorization: 'Bearer wrong' })).status, 401);
  assert.equal((await post({ authorization: `Bearer ${TOKEN}` })).status, 200);
  assert.equal((await fetch(`${server.url}/health`)).status, 200);

  await assert.rejects(startServer({ MD_PDF_HOST: '0.0.0.0' }), /reachable without authentication/);
  await assert.rejects(startServer({ MD_PDF_BRAND: 'typo' }), /Unknown brand: typo \(available: default, .*acme/);
  await assert.rejects(startServer({ MD_PDF_PUBLIC_URL: 'https://pdf.example.com' }), /reachable without authentication/);
});
