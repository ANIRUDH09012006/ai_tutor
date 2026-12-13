import { handleAssessment } from './assessment.mjs';
import { hosted, withSession } from './deployment.mjs';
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

const projectRoot = fileURLToPath(new URL('.', import.meta.url));
const root = join(projectRoot, 'dist');
const port = Number(process.env.PORT || 4173);
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon' };

const server = createServer(async (request, response) => {
  try {
    const requestPath = decodeURIComponent((request.url || '/').split('?')[0]);
    if(requestPath==='/health'){response.writeHead(200,{'content-type':'text/plain'});return response.end('ok');}
    if(requestPath.startsWith('/api/'))return await withSession(request,response,port,async()=>{
      if(requestPath==='/api/chat')return handleChat(request,response,port);
      if(requestPath==='/api/plan')return handlePlan(request,response,port);
      if(requestPath==='/api/assessment')return handleAssessment(request,response,port);
      if(requestPath.startsWith('/api/notebooks/'))return handleMaterials(request,response,port,requestPath);
      response.writeHead(404);response.end('Not found');
    });
    // Serve only the locally installed PDF.js runtime and its rendering assets.
    const pdfAsset=requestPath.match(/^\/_tutor\/pdfjs\/(build\/pdf(?:\.worker)?\.mjs|(?:cmaps|standard_fonts|wasm)\/[A-Za-z0-9_.-]+)$/);
    if(pdfAsset){
      const name=pdfAsset[1];
      if(name.split('/').some(p=>p==='.'||p==='..')){response.writeHead(403);return response.end('Forbidden');}
      const bytes=await readFile(join(projectRoot,'node_modules','pdfjs-dist',name));
      const type=extname(name)==='.mjs'?'text/javascript; charset=utf-8':extname(name)==='.wasm'?'application/wasm':'application/octet-stream';
      response.writeHead(200,{'content-type':type,'cache-control':'no-cache','x-content-type-options':'nosniff'});
      return response.end(bytes);
    }
    const enhancements = { '/_tutor/format.mjs':'tutor-render.mjs', '/_tutor/format.css':'tutor-render.css', '/_tutor/workspace.mjs':'tutor-workspace.mjs', '/_tutor/workspace.css':'tutor-workspace.css' };
    if (Object.hasOwn(enhancements, requestPath)) {
      const isScript = requestPath.endsWith('.mjs');
      const body = await readFile(join(projectRoot, enhancements[requestPath]));
      response.writeHead(200, { 'content-type': isScript ? 'text/javascript; charset=utf-8' : 'text/css; charset=utf-8', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });
      return response.end(body);
    }
    const assetPath = requestPath === '/' ? 'index.html' : requestPath.replace(/^\/+/, '');
    const filePath = normalize(join(root, assetPath));
    const withinRoot = relative(root, filePath);
    if (withinRoot.startsWith('..') || isAbsolute(withinRoot)) { response.writeHead(403); response.end('Forbidden'); return; }
    let body = await readFile(filePath);
    if (assetPath === 'index.html' && !body.toString('utf8').includes('data-learn-native')) {
      const html = body.toString('utf8');
      const assets = [
        process.env.TUTOR_RICH_TEXT !== 'off' && !html.includes('/_tutor/format.mjs') ? '<link rel="stylesheet" href="/_tutor/format.css"><script type="module" src="/_tutor/format.mjs"></script>' : '',
        process.env.TUTOR_WORKSPACE !== 'off' && !html.includes('/_tutor/workspace.mjs') ? '<link rel="stylesheet" href="/_tutor/workspace.css"><script type="module" src="/_tutor/workspace.mjs"></script>' : ''
      ].join('');
      if (assets) body = /<\/head>/i.test(html) ? html.replace(/<\/head>/i, assets + '</head>') : assets + html;
    }
    const deliver=()=>{response.writeHead(200, { 'content-type': types[extname(filePath)] || 'application/octet-stream', 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' });response.end(body);};
    if(hosted&&assetPath==='index.html')return await withSession(request,response,port,deliver);
    deliver();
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
server.listen(port, hosted?'0.0.0.0':'127.0.0.1', () => console.log(`Learn local workspace: http://127.0.0.1:${port}/\nKeep this terminal open. Press Ctrl+C to stop.`));
