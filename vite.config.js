import { defineConfig } from 'vite';
import { appendFile, mkdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

// Local development only. Production submissions are handled by Netlify Forms.
function localInterest() {
  const directory = fileURLToPath(new URL('./.local/', import.meta.url));
  const file = fileURLToPath(new URL('./.local/interest.jsonl', import.meta.url));
  const seen = new Set();
  let queue = Promise.resolve();
  return {
    name: 'local-interest-receiver',
    async configureServer(server) {
      try {
        for (const line of (await readFile(file, 'utf8')).split('\n').filter(Boolean)) {
          seen.add(JSON.parse(line).visitor_id);
        }
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
      server.middlewares.use('/__interest', (request, response) => {
        response.setHeader('Content-Type', 'application/json; charset=utf-8');
        response.setHeader('Cache-Control', 'no-store');
        if (request.method !== 'POST') {
          response.statusCode = 405;
          response.setHeader('Allow', 'POST');
          response.end('{"error":"method"}');
          return;
        }
        let body = '';
        let tooLarge = false;
        request.setEncoding('utf8');
        request.on('data', (chunk) => {
          if (tooLarge) return;
          body += chunk;
          if (body.length > 4096) { tooLarge = true; body = ''; }
        });
        request.on('end', () => {
          if (tooLarge) { response.statusCode = 413; response.end('{"error":"size"}'); return; }
          const fields = new URLSearchParams(body);
          const id = fields.get('visitor_id') || '';
          if (fields.get('form-name') !== 'interest' || !/^[a-f0-9-]{36}$/i.test(id) || !['header', 'hero', 'bottom'].includes(fields.get('placement')) || fields.get('website')) {
            response.statusCode = 400;
            response.end('{"error":"fields"}');
            return;
          }
          const record = Object.fromEntries(['visitor_id', 'placement', 'utm_source', 'utm_medium', 'utm_campaign'].map((key) => [key, (fields.get(key) || '').slice(0, 100)]));
          record.created_at = new Date().toISOString();
          // Serialize writes so simultaneous requests cannot create duplicate local records.
          queue = queue.catch(() => {}).then(async () => {
            if (seen.has(id)) return;
            await mkdir(directory, { recursive: true });
            await appendFile(file, `${JSON.stringify(record)}\n`);
            seen.add(id);
          });
          queue.then(() => { response.statusCode = 201; response.end('{"ok":true}'); })
            .catch(() => { response.statusCode = 500; response.end('{"error":"storage"}'); });
        });
      });
    },
  };
}

export default defineConfig({ plugins: [localInterest()], server: { port: 5173, strictPort: true }, preview: { port: 4173, strictPort: true } });
