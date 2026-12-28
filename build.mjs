import { mkdirSync, writeFileSync } from 'node:fs';
import html from './app/build.mjs';

const dist = new URL('./dist/', import.meta.url);
mkdirSync(dist, { recursive: true });
writeFileSync(new URL('index.html', dist), html);
console.log('Gotowe: dist/index.html');
