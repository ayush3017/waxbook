import { build } from 'vite';
import { mkdir, readFile, writeFile } from 'node:fs/promises';

// The desktop handoff is a single local file, with no dev server or network dependency.
const result = await build({
  build: { write: false, rolldownOptions: { output: { codeSplitting: false } } },
});
const chunks = result.output;
const js = chunks.find((c) => c.type === 'chunk' && c.isEntry).code;
const css = chunks.find((c) => c.fileName.endsWith('.css')).source;
const icon = (await readFile('public/favicon.svg')).toString('base64');
const html = chunks
  .find((c) => c.fileName === 'index.html')
  .source.toString()
  .replace('./favicon.svg', 'data:image/svg+xml;base64,' + icon)
  .replace(
    /<script type="module"[^>]+><\/script>/,
    () => '<script type="module">' + js.replaceAll('</script', '<\\/script') + '</script>'
  )
  .replace(/<link rel="stylesheet"[^>]*>/, () => '<style>' + css + '</style>');
if (html.includes('src="./assets/') || html.includes('href="./assets/'))
  throw Error('Standalone page still references external bundles.');
await mkdir('marketing-output', { recursive: true });
await writeFile('marketing-output/Waxbook.html', html);
