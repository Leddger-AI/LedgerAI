// A part of the build (vite.config.js). It stops when a page downloads more code
// than its limit, so a heavy library cannot slip into a page that hardly uses it.
// Sizes are KB of JavaScript and CSS after gzip. Lower a limit when a page gets
// smaller; raise one only on purpose. See docs/redesign-2027/phases/phase-13.md
import { gzipSync } from 'node:zlib';

const START = 130; // what every address needs before its page
const PAGE = 32; // a page on top of that
const PAGES = { 'src/pages/RosterPage.jsx': 620, 'src/pages/EmailPage.jsx': 45, 'src/pages/FormBuilderPage.jsx': 45, 'src/landing/book3d.js': 160 }; // the spreadsheet; the text editor's cleaner; drag and drop; three.js, after the words are there

export default function sizeLimits() {
  return {
    name: 'size-limits',
    apply: 'build',
    writeBundle(_options, bundle) {
      const files = Object.values(bundle).filter((file) => file.type === 'chunk');
      const size = (name) => { const file = bundle[name]; return file ? gzipSync(file.code ?? file.source).length / 1024 : 0; };
      const withImports = (chunk, seen = new Set()) => {
        if (!chunk || seen.has(chunk.fileName)) return seen;
        seen.add(chunk.fileName);
        chunk.viteMetadata?.importedCss.forEach((css) => seen.add(css));
        chunk.imports.forEach((name) => withImports(bundle[name], seen));
        return seen;
      };
      const sum = (names) => Math.round([...names].reduce((total, name) => total + size(name), 0));
      const entry = files.find((file) => file.isEntry);
      const start = withImports(entry);
      const sizes = [['start', sum(start), START]];
      for (const chunk of files) {
        const page = chunk.facadeModuleId?.replaceAll('\\', '/').match(/src\/(?:pages\/.*|\w+View\.jsx|account\/.*|forms\/.*\.jsx|landing\/.*)$/)?.[0];
        if (chunk.isDynamicEntry && page) sizes.push([page, sum([...withImports(chunk)].filter((name) => !start.has(name))), PAGES[page] || PAGE]);
      }
      if (process.env.SIZES) console.log(sizes.sort((a, b) => b[1] - a[1]).map(([name, kb, limit]) => `${String(kb).padStart(5)} of ${limit} KB  ${name}`).join('\n'));
      const over = sizes.filter(([, kb, limit]) => kb > limit);
      if (sizes.length < 20) throw new Error('The sizes of the pages could not be read.');
      if (over.length) throw new Error(`More code than the limit in scripts/size-limits.mjs:\n${over.map(([name, kb, limit]) => `${name}: ${kb} KB, limit ${limit} KB`).join('\n')}`);
    },
  };
}
