// Frontmatter: YAML only. gray-matter also runs JavaScript frontmatters (---js),
// which would let any document execute code on the machine that builds it.
import { readFileSync } from 'node:fs';
import matter from 'gray-matter';

const refuse = () => {
  throw new Error('Unsupported frontmatter language: only YAML is accepted');
};

export const readSource = (file) => parseSource(readFileSync(file, 'utf8'));

export function parseSource(src) {
  const language = src.match(/^\uFEFF?---(?!-)([^\r\n]*)/)?.[1].trim();
  if (language && !/^ya?ml$/i.test(language)) refuse();
  // The options also turn off gray-matter's cache, which returns shared objects.
  return matter(src, { engines: { javascript: refuse, js: refuse, json: refuse } });
}

export const writeSource = (content, data) => matter.stringify(content, data);
