// Samodzielny dokument z osadzonym kodem, fontami i obsługą PDF.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Script } from 'node:vm';
const base = dirname(fileURLToPath(import.meta.url));
const txt = (file) => readFileSync(join(base, file), 'utf8').replace(/\r\n/g, '\n');
const b64 = (file) => readFileSync(join(base, file)).toString('base64');
const png = (file) => 'data:image/png;base64,' + b64('assets/' + file);
const escape = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const css = [
  'styles',
  'workspace',
  'import',
  'electric',
  'hybrid',
  'energy',
  'heat',
  'vent',
  'quote',
  'storage',
  'plan-touch',
  'building',
  'study',
]
  .map((n) => '\n/* ' + n + ' */\n' + txt(n + '.css'))
  .join('\n');
const mod = [
  'levels',
  'project-data',
  'branch-symbol',
  'project',
  'geometry',
  'editplan',
  'point-edit',
  'plan-touch',
  'ecalc',
  'electric',
  'hybrid',
  'backup',
  'heat',
  'house',
  'design',
  'drain',
  'study',
  'rooms',
  'sizing',
  'drain-view',
  'network',
  'network-view',
  'energy',
  'vent',
  'reports',
  'plan-tables',
  'planpdf',
  'quote',
  'storage',
  'floor-ui',
  'scene',
  'workspace',
];
const js = mod.map((n) => '\n// ' + n + '.js\n' + txt(n + '.js')).join('\n;\n');
const generator = txt('lib/jspdf.umd.min.js').replace(/\/\/# sourceMappingURL=.*/g, '');
const values = {
  MIT: escape(txt('../LICENSE')),
  CSS: css,
  JS: js,
  JP: generator,
  LREG: b64('lib/Lato-Regular.ttf'),
  LBOLD: b64('lib/Lato-Bold.ttf'),
  JPLICENSE: escape(txt('lib/JSPDF-LICENSE.txt')),
  LLICENSE: escape(txt('lib/Lato-OFL.txt')),
  BRAND: png('logo.png'),
  PDFJS: b64('lib/pdf.min.mjs'),
  WORKER: b64('lib/pdf.worker.min.mjs'),
  LICENSE: escape(txt('lib/PDFJS-LICENSE.txt')),
};
const page = txt('template.html').replace(/@@([A-Z]+)@@/g, (_, k) => {
  if (k === 'HASH') return '@@HASH@@';
  if (!Object.hasOwn(values, k)) throw Error('Nieznany znacznik: ' + k);
  return values[k];
});
const script = page.split('<script>')[1].split('</script>')[0];
const hash = createHash('sha256').update(script).digest('base64');
const build = page.replace('@@HASH@@', hash);
if (/@@[A-Z]+@@/.test(build) || build.split('</script>').length !== 2) throw Error('Błąd składania HTML');
new Script(script, { filename: 'InstalPlan.html' });
export default build;
