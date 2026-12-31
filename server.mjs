// No build step, API endpoints or access to local planner data.
import { createServer } from 'node:http';
import { readFileSync, readdirSync } from 'node:fs';
import { join, extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('./planner/public/', import.meta.url));
const types = { '.html':'text/html', '.css':'text/css', '.js':'text/javascript', '.woff2':'font/woff2' };
const files = new Map();
for (const file of readdirSync(root, { recursive: true, withFileTypes: true })) {
  const mime = types[extname(file.name)];
  if (!file.isFile() || !mime) continue;
  const path = join(file.parentPath, file.name);
  files.set('/' + path.slice(root.length).replaceAll('\\', '/'), { mime, body: readFileSync(path) });
}
const server = createServer((request, response) => {
  const file = files.get(request.url === '/' ? '/index.html' : request.url);
  if (!file || !['GET','HEAD'].includes(request.method)) {
    response.writeHead(404);
    return response.end();
  }
  response.writeHead(200, {
    'Content-Type': file.mime,
    'Content-Security-Policy': "default-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'none'; frame-ancestors 'none'; base-uri 'none'",
    'X-Content-Type-Options': 'nosniff'
  });
  response.end(file.body);
});
server.listen(Number(process.env.PORT ?? 4173), '127.0.0.1', () => {
  console.log('Dayfold is running at http://127.0.0.1:' + server.address().port);
});
