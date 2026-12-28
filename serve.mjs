import { createServer } from 'node:http';
import html from './app/build.mjs';

const port = Number(process.env.PORT || 4173);
createServer((req, res) => {
  if (!['/', '/index.html'].includes(req.url)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
    'Referrer-Policy': 'no-referrer',
    'X-Content-Type-Options': 'nosniff',
  });
  res.end(html);
}).listen(port, '127.0.0.1', () => console.log(`InstalPlan → http://127.0.0.1:${port}/`));
