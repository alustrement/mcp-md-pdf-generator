// Where the sources and the results of the tools live.
//   localFiles   paths chosen by the user, on their own machine (stdio)
//   hostedFiles  one random folder per build, served for a limited time (HTTP), and
//                optionally a copy of the results in a folder of the operator's choice
import { randomUUID } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readdirSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { basename, dirname, join, resolve } from 'node:path';

export const DEFAULT_DIR = join(homedir(), 'Documents', 'mcp-md-pdf-generator');
const expandHome = (p) => p.replace(/^~(?=$|\/)/, homedir());

const slug = (s) =>
  s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')
    .slice(0, 60) || 'document';

/** File name, without extension, taken from the title of the document. */
function nameOf(markdown, kind) {
  const title = markdown.match(/^title:\s*(.+)$/m)?.[1] ?? markdown.match(/^#\s+(.+)$/m)?.[1] ?? kind;
  return slug(title.replace(/==|["']/g, '')) + (kind === 'doc' ? '' : `.${kind}`);
}

export function localFiles() {
  const expand = (p) => resolve(expandHome(p));
  return {
    hosted: false,
    brandRef: (ref) => ref && expandHome(ref),
    /** .md file to build: existing source, or provided content written to disk. */
    prepare({ source, markdown, output }, kind) {
      if (!!source === !!markdown) throw new Error('Provide either `source` (path to a .md) or `markdown` (content).');
      if (source) {
        const md = expand(source);
        if (!existsSync(md)) throw new Error(`File not found: ${md}`);
        const out = output && expand(output);
        if (out) mkdirSync(dirname(out), { recursive: true });
        return { md, out };
      }
      const base = output ? expand(output).replace(/\.(pdf|md|html)$/i, '') : join(DEFAULT_DIR, nameOf(markdown, kind));
      mkdirSync(dirname(base), { recursive: true });
      writeFileSync(`${base}.md`, markdown);
      return { md: `${base}.md`, out: `${base}.pdf` };
    },
    locate: (file) => file,
    find(ref) {
      const file = expand(ref);
      if (!existsSync(file)) throw new Error(`File not found: ${file}`);
      return file;
    },
  };
}

const REF = /(?:^|\/)files\/([0-9a-f-]{36})\/([a-z0-9.-]+\.(?:pdf|html))$/;
const EXPORTED = /^[a-z0-9.-]+-[0-9a-f]{8}\.(?:pdf|html)$/;

/**
 * Copies of the results in a folder that outlives the download links, for the user's
 * other tools (a notes server, a synced folder). Only results go there, never sources.
 * Copies older than `ttlMinutes` are removed; nothing else in the folder is touched.
 */
function exportFolder({ dir, as, ttlMinutes }) {
  const sweep = () => {
    for (const name of readdirSync(dir).filter((n) => EXPORTED.test(n))) {
      const path = join(dir, name);
      if (Date.now() - statSync(path).mtimeMs > ttlMinutes * 60_000) rmSync(path, { force: true });
    }
  };
  setInterval(sweep, 60_000).unref();
  return {
    as,
    ttlMinutes,
    /** Copies `file` of the build `id`; returns its address as seen by the other tools. */
    copy(file, id) {
      sweep();
      const name = basename(file).replace(/(\.[a-z]+)$/, `-${id.slice(0, 8)}$1`);
      const part = join(dir, `.${name}.part`); // hidden until complete
      copyFileSync(file, part);
      renameSync(part, join(dir, name));
      return `${as}/${name}`;
    },
  };
}

/** `exports`: { dir, as, ttlMinutes } to also copy the results there (see exportFolder). */
export function hostedFiles({ ttlMinutes, exports }) {
  const root = mkdtempSync(join(tmpdir(), 'md-pdf-files-'));
  const remove = (path) => rmSync(path, { recursive: true, force: true });
  process.on('exit', () => remove(root));
  setInterval(() => {
    for (const id of readdirSync(root)) {
      if (Date.now() - statSync(join(root, id)).mtimeMs > ttlMinutes * 60_000) remove(join(root, id));
    }
  }, 60_000).unref();
  const exported = exports && exportFolder(exports);

  /** File behind a download address or path, or null. */
  const lookup = (ref) => {
    const [, id, name] = String(ref).match(REF) ?? [];
    const file = id && join(root, id, name);
    return file && existsSync(file) ? file : null;
  };
  return {
    lookup,
    /** Files as seen by the tools; `baseUrl` is the public address of the server. */
    at: (baseUrl) => ({
      hosted: true,
      ttlMinutes,
      brandRef: (ref) => ref,
      prepare({ markdown }, kind) {
        const dir = join(root, randomUUID());
        mkdirSync(dir);
        const base = join(dir, nameOf(markdown, kind));
        writeFileSync(`${base}.md`, markdown);
        return { md: `${base}.md`, out: `${base}.pdf` };
      },
      locate: (file) => `${baseUrl}/files/${basename(dirname(file))}/${basename(file)}`,
      exports: exported && {
        as: exported.as,
        ttlMinutes: exported.ttlMinutes,
        copy: (file) => exported.copy(file, basename(dirname(file))),
      },
      find(ref) {
        const file = lookup(ref);
        if (!file) throw new Error(`Unknown or expired file: ${ref} (files are kept ${ttlMinutes} minutes)`);
        return file;
      },
    }),
  };
}
