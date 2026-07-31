#!/usr/bin/env node
/**
 * Turns Claude Design exports (_source/*.dc.html) into deployable static pages
 * (demos/<Id>/index.html).
 *
 * Re-runnable: drop a fresh export into _source/, add/update its entry in
 * demos.json, run `node build.mjs`. Nothing else needs editing.
 *
 * What it changes in each export:
 *   1. Points the dc-runtime at locally vendored React instead of unpkg.
 *   2. Adds noindex/nofollow — these are simulated companies in regulated
 *      sectors and must never surface in search results.
 *   3. Loads the shared demo switcher.
 *   4. Injects hash routing so the SPA's internal pages are deep-linkable.
 */

import { readFile, writeFile, mkdir, readdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = dirname(fileURLToPath(import.meta.url));
const SRC_DIR = join(ROOT, '_source');
const OUT_DIR = join(ROOT, 'demos');

const RUNTIME_TAG = '<script src="./support.js"></script>';

/** Head block replacing the export's relative support.js reference. */
function headBlock(demo) {
  return [
    '<meta name="robots" content="noindex,nofollow,noarchive">',
    // Vendored React must load first: dc-runtime's loadReactUmd() short-circuits
    // when window.React/ReactDOM already exist, so it never reaches unpkg.
    '<script src="/shared/react.production.min.js"></script>',
    '<script src="/shared/react-dom.production.min.js"></script>',
    '<script src="/shared/support.js"></script>',
    `<script defer src="/shared/switcher.js" data-demo-id="${demo.id}"></script>`,
  ].join('\n');
}

/**
 * The export drives its own navigation off `state.page`, which is invisible to
 * the URL. These lifecycle methods mirror it into `#/<page>` so a demo page can
 * be linked to directly and survives a refresh.
 *
 * Only known page names are honoured — the designs also use plain anchor links
 * such as `#portal`, and treating those as routes would blank the page.
 */
function routerMethods(pages) {
  return `
  /* --- injected by build.mjs: deep-linkable pages via #/<page> --- */
  static __DC_PAGES = ${JSON.stringify(pages)};
  __dcPageFromHash() {
    const h = (location.hash || '').replace(/^#\\/?/, '');
    return Component.__DC_PAGES.includes(h) ? h : null;
  }
  componentDidMount() {
    const p = this.__dcPageFromHash();
    if (p && p !== this.state.page) this.setState({ page: p });
    this.__dcOnHash = () => {
      const n = this.__dcPageFromHash();
      if (n && n !== this.state.page) { this.setState({ page: n }); scrollTo(0, 0); }
    };
    addEventListener('hashchange', this.__dcOnHash);
  }
  componentDidUpdate() {
    const p = this.state.page;
    if (!p) return;
    const target = p === 'home' ? location.pathname : location.pathname + '#/' + p;
    if (location.pathname + location.hash !== target) history.replaceState(null, '', target);
  }
  componentWillUnmount() { removeEventListener('hashchange', this.__dcOnHash); }
`;
}

/** Recover the SPA's page names from the export itself. */
function detectPages(html) {
  const found = new Set(['home']);
  for (const m of html.matchAll(/\bpage\s*===\s*'([a-zA-Z][\w-]*)'/g)) found.add(m[1]);
  for (const m of html.matchAll(/\bpage\s*:\s*'([a-zA-Z][\w-]*)'/g)) found.add(m[1]);
  return [...found];
}

function transform(html, demo) {
  if (!html.includes(RUNTIME_TAG)) {
    throw new Error(`expected ${RUNTIME_TAG} in the export — did the dc format change?`);
  }
  let out = html.replace(RUNTIME_TAG, headBlock(demo));

  const anchor = 'class Component extends DCLogic {';
  if (!out.includes(anchor)) {
    throw new Error('no `class Component extends DCLogic {` found — cannot inject routing');
  }
  const pages = detectPages(out);
  out = out.replace(anchor, anchor + routerMethods(pages));

  return { html: out, pages };
}

const manifest = JSON.parse(await readFile(join(ROOT, 'demos.json'), 'utf8'));
const sources = existsSync(SRC_DIR) ? await readdir(SRC_DIR) : [];
let failures = 0;

for (const demo of manifest) {
  const srcPath = join(SRC_DIR, demo.source);
  if (!existsSync(srcPath)) {
    console.error(`  FAIL  ${demo.id}: _source/${demo.source} not found`);
    failures++;
    continue;
  }
  try {
    const { html, pages } = transform(await readFile(srcPath, 'utf8'), demo);
    await mkdir(join(OUT_DIR, demo.id), { recursive: true });
    await writeFile(join(OUT_DIR, demo.id, 'index.html'), html, 'utf8');
    console.log(`  ok    /${demo.id}  (${(html.length / 1024).toFixed(0)} KB, pages: ${pages.join(', ')})`);
  } catch (err) {
    console.error(`  FAIL  ${demo.id}: ${err.message}`);
    failures++;
  }
}

const claimed = new Set(manifest.map((d) => d.source));
for (const f of sources.filter((f) => f.endsWith('.dc.html') && !claimed.has(f))) {
  console.warn(`  warn  _source/${f} is not referenced by demos.json — not built`);
}

console.log(failures ? `\n${failures} demo(s) failed.` : `\n${manifest.length} demo(s) built.`);
process.exit(failures ? 1 : 0);
