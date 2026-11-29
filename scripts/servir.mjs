// Gera o site e mostra no navegador, só no seu computador, para conferir antes de publicar.
// Uso: npm run ver   (depois abra http://localhost:4321 ; Ctrl+C para parar)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { RAIZ } from './lib.mjs';

execFileSync(process.execPath, [path.join(RAIZ, 'scripts', 'gerar-site.mjs')], { stdio: 'inherit' });

const SITE = path.join(RAIZ, '_site');
const PORTA = Number(process.env.PORT) || 4321;
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif',
  '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.json': 'application/json',
};

http.createServer((req, res) => {
  let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  let arquivo = path.normalize(path.join(SITE, rel));
  if (!arquivo.startsWith(SITE)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(arquivo) && fs.statSync(arquivo).isDirectory()) arquivo = path.join(arquivo, 'index.html');
  if (!fs.existsSync(arquivo)) {
    res.writeHead(404, { 'Content-Type': TIPOS['.html'] });
    res.end(fs.readFileSync(path.join(SITE, '404.html')));
    return;
  }
  res.writeHead(200, { 'Content-Type': TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream' });
  fs.createReadStream(arquivo).pipe(res);
}).listen(PORTA, () => {
  console.log(`\nSite rodando em http://localhost:${PORTA}  (Ctrl+C para parar)`);
});
