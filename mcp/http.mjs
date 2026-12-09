// MCP server over HTTP (Streamable HTTP, stateless), for remote clients, started by
// `mcp-md-pdf-generator serve`:
//   POST /mcp              the protocol, behind a bearer token
//   GET  /files/<id>/<f>   generated files, at an unguessable address, for a limited time
//                          (and a copy in MD_PDF_EXPORT_DIR, if set, for the user's other tools)
//   GET  /health
// The Markdown received here is never trusted: builds are isolated from the files of
// the machine and from the network.
import { createHash, timingSafeEqual } from 'node:crypto';
import { accessSync, constants, createReadStream, statSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { basename } from 'node:path';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { listBrands, loadBrand } from '../lib/brand.mjs';
import { chromePath } from '../lib/browser.mjs';
import { hostedFiles } from './files.mjs';
import { createServer } from './tools.mjs';

const LOOPBACK = ['127.0.0.1', 'localhost', '[::1]', '::1'];
const MAX_BODY = 4 * 1024 * 1024;
const TYPES = { pdf: 'application/pdf', html: 'text/html; charset=utf-8' };

function settings(env) {
  const host = env.MD_PDF_HOST || '127.0.0.1';
  const port = Number(env.MD_PDF_PORT || 3000);
  const ttlMinutes = Number(env.MD_PDF_FILE_TTL || 60);
  const token = env.MD_PDF_TOKEN || '';
  const publicUrl = env.MD_PDF_PUBLIC_URL?.replace(/\/+$/, '');
  if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error(`Invalid MD_PDF_PORT: ${env.MD_PDF_PORT}`);
  if (!(ttlMinutes > 0)) throw new Error(`Invalid MD_PDF_FILE_TTL: ${env.MD_PDF_FILE_TTL} (expected: minutes)`);
  if (publicUrl && !/^https?:$/.test(URL.parse(publicUrl)?.protocol)) throw new Error(`Invalid MD_PDF_PUBLIC_URL: ${publicUrl}`);
  const publicHost = publicUrl && new URL(publicUrl).hostname;
  const exposed = !LOOPBACK.includes(host) || (publicHost && !LOOPBACK.includes(publicHost));
  if (exposed && !token && env.MD_PDF_AUTH !== 'none') {
    throw new Error(
      'This server would be reachable without authentication: set MD_PDF_TOKEN to a long random value, or MD_PDF_AUTH=none if a proxy in front of it already checks access.'
    );
  }
  return { host, port, ttlMinutes, token, publicUrl, publicHost, exposed, exports: exportSettings(env) };
}

function exportSettings(env) {
  const dir = env.MD_PDF_EXPORT_DIR;
  if (!dir) return undefined;
  const ttlMinutes = Number(env.MD_PDF_EXPORT_TTL || 1440);
  if (!(ttlMinutes > 0)) throw new Error(`Invalid MD_PDF_EXPORT_TTL: ${env.MD_PDF_EXPORT_TTL} (expected: minutes)`);
  try {
    if (!statSync(dir).isDirectory()) throw new Error('not a folder');
    accessSync(dir, constants.W_OK);
  } catch (e) {
    throw new Error(`MD_PDF_EXPORT_DIR must be an existing folder this server can write to: ${dir} (${e.code ?? e.message})`);
  }
  return { dir, as: (env.MD_PDF_EXPORT_AS || 'exports').replace(/\/+$/, ''), ttlMinutes };
}

const digest = (s) => createHash('sha256').update(s).digest();

/** Starts the server; resolves once it listens. */
export async function serve(env = process.env) {
  if (process.platform === 'win32') throw new Error('The HTTP server needs Linux or macOS: on Windows, use its Docker image');
  const { host, port, ttlMinutes, token, publicUrl, publicHost, exposed, exports } = settings(env);
  loadBrand(); // a wrong default brand must be noticed now, not by the first user
  await chromePath();
  const files = hostedFiles({ ttlMinutes, exports });

  const authorized = (req) => {
    if (!token) return true;
    const given = req.headers.authorization?.match(/^Bearer\s+(.+)$/i)?.[1];
    return !!given && timingSafeEqual(digest(given), digest(token));
  };
  // Without a token, a web page must not reach a local server through DNS rebinding.
  const knownHost = (req) => {
    const name = URL.parse(`http://${req.headers.host}`)?.hostname;
    return exposed || LOOPBACK.includes(name) || name === publicHost;
  };
  const reply = (res, status, message, headers = {}) => {
    res.writeHead(status, { 'content-type': 'application/json', ...headers });
    res.end(JSON.stringify(status < 400 ? { status: message } : { jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
  };

  const http = createHttpServer(async (req, res) => {
    try {
      const { pathname } = new URL(req.url, 'http://server');
      if (!knownHost(req)) return reply(res, 403, 'Unknown host');
      if (pathname === '/health') return reply(res, 200, 'ok');

      if (pathname.startsWith('/files/')) {
        const file = ['GET', 'HEAD'].includes(req.method) && files.lookup(pathname);
        if (!file) return reply(res, 404, 'Unknown or expired file');
        const name = basename(file);
        const type = name.split('.').pop();
        res.writeHead(200, {
          'content-type': TYPES[type],
          'content-length': statSync(file).size,
          // HTML decks run scripts: they are downloaded, never opened on this site.
          'content-disposition': `${type === 'pdf' ? 'inline' : 'attachment'}; filename="${name}"`,
          ...(type === 'html' && { 'content-security-policy': 'sandbox' }), // Chrome refuses sandboxed PDFs
          'x-content-type-options': 'nosniff',
          'cache-control': 'private, no-store',
          'referrer-policy': 'no-referrer',
        });
        if (req.method === 'HEAD') return res.end();
        return createReadStream(file).on('error', () => res.destroy()).pipe(res);
      }

      if (pathname !== '/mcp') return reply(res, 404, 'Not found');
      if (!authorized(req)) return reply(res, 401, 'Missing or wrong token', { 'www-authenticate': 'Bearer' });
      if (req.method !== 'POST') return reply(res, 405, 'Method not allowed', { allow: 'POST' });

      // Stateless: nothing to share between requests, so any replica could answer.
      const server = createServer(files.at(publicUrl ?? `http://${req.headers.host}`));
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, maxRequestBodySize: MAX_BODY });
      res.on('close', () => server.close());
      await server.connect(transport);
      await transport.handleRequest(req, res);
    } catch (e) {
      console.error(e);
      if (res.headersSent) res.destroy();
      else reply(res, 500, 'Internal error');
    }
  });
  await new Promise((resolve, reject) => http.once('error', reject).listen(port, host, resolve));
  const address = `http://${host.includes(':') ? `[${host}]` : host}:${http.address().port}`;
  console.error(`MCP server: ${publicUrl ?? address}/mcp (${token ? 'token required' : 'no authentication'})`);
  console.error(`Brands: ${listBrands().map((b) => b.name + (b.isDefault ? ' (default)' : '')).join(', ')}`);
  for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => process.exit(0)); // runs the cleanups
  return { http, address };
}
