import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadEnvFile } from 'node:process';
import { handleChat } from './gemini-chat.mjs';
import { handleMaterials } from './materials.mjs';
import { handlePlan } from './plan.mjs';

try {
  loadEnvFile(fileURLToPath(new URL('.env.local', import.meta.url)));
} catch (error) {
  if (error.code !== 'ENOENT') throw new Error('Could not load .env.local. Check the file format and permissions.');
}

const root = join(fileURLToPath(new URL('.', import.meta.url)), 'dist');
const port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = createServer(async (request, response) => {
  try {
    const requestPath = decodeURIComponent((request.url || '/').split('?')[0]);
    if (requestPath === '/api/chat') return await handleChat(request, response, port);
    if (requestPath === '/api/plan') return await handlePlan(request, response, port);
    if (requestPath.startsWith('/api/notebooks/')) return await handleMaterials(request, response, port, requestPath);
    const assetPath = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '');
    const filePath = normalize(join(root, assetPath));
    const withinRoot = relative(root, filePath);
    if (withinRoot.startsWith('..') || isAbsolute(withinRoot)) { response.writeHead(403); response.end('Forbidden'); return; }
    const body = await readFile(filePath);
    response.writeHead(200, { 'content-type': types[extname(filePath)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
    response.end(body);
  } catch {
    response.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
    response.end('Not found');
  }
});

server.on('error', (error) => {
  console.error(`Cannot start Veritas Tutor: ${error.code || error.message}`);
  if (error.code === 'EADDRINUSE') console.error(`Port ${port} is already in use. Close the other preview or set PORT to a different port.`);
  process.exitCode = 1;
});
server.listen(port, '127.0.0.1', () => console.log(`Veritas Tutor local prototype: http://127.0.0.1:${port}/\nKeep this terminal open. Press Ctrl+C to stop.`));
