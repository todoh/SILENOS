const { execFile } = require('node:child_process');
const { readFile } = require('node:fs/promises');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');

const host = '127.0.0.1';
const port = 8765;
const address = `http://${host}:${port}/`;
const origin = new URL(address).origin;
const assets = new Map([
  ['/', ['index.html', 'text/html']],
  ['/memoria.css', ['memoria.css', 'text/css']],
  ['/memoria.js', ['memoria.js', 'text/javascript']],
  ['/memoria-panel.js', ['memoria-panel.js', 'text/javascript']],
  ['/alma-live.js', ['alma-live.js', 'text/javascript']],
  ['/avanzado.css', ['avanzado.css', 'text/css']],
  ['/avanzado.js', ['avanzado.js', 'text/javascript']],
  ['/humano.css', ['humano.css', 'text/css']],
  ['/humano.js', ['humano.js', 'text/javascript']],
  ['/voces.css', ['voces.css', 'text/css']],
  ['/voces.mjs', ['voces.mjs', 'text/javascript']],
  ['/voces-engine.mjs', ['voces-engine.mjs', 'text/javascript']],
  ['/voces-worker.mjs', ['voces-worker.mjs', 'text/javascript']],
  ['/voces-fbank.mjs', ['voces-fbank.mjs', 'text/javascript']],
  ['/voces-capture.js', ['voces-capture.js', 'text/javascript']]
]);
const settings = path.join(process.env.LOCALAPPDATA || os.homedir(), 'SilenosCompa', 'search.env');

try {
  process.loadEnvFile(settings);
} catch (error) {
  if (error.code !== 'ENOENT') console.warn('No se pudo cargar la configuración local de búsqueda.');
}

function sendJSON(response, status, data) {
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff'
  }).end(JSON.stringify(data));
}

const worldFeeds = [
  ['RTVE Mundo', 'https://www.rtve.es/rss/temas_mundo.xml'],
  ['BBC News Mundo', 'https://feeds.bbci.co.uk/mundo/rss.xml'],
  ['BBC News World', 'https://feeds.bbci.co.uk/news/world/rss.xml']
];

function rssField(item, name) {
  const raw = item.match(new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i'))?.[1] ?? '';
  const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
  return raw.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(amp|lt|gt|quot|apos|#\d+|#x[\da-f]+);/gi, (whole, entity) => {
      if (!entity.startsWith('#')) return entities[entity.toLowerCase()];
      const code = entity[1].toLowerCase() === 'x' ? parseInt(entity.slice(2), 16) : Number(entity.slice(1));
      return code <= 0x10FFFF ? String.fromCodePoint(code) : whole;
    }).trim();
}

async function worldHeadlines(response) {
  const feeds = await Promise.allSettled(worldFeeds.map(async ([medio, url]) => {
    const feed = await fetch(url, { signal: AbortSignal.timeout(6500) });
    if (!feed.ok) throw new Error('Canal no disponible');
    const xml = await feed.text();
    return [...xml.matchAll(/<item(?:\s[^>]*)?>([\s\S]*?)<\/item>/gi)].slice(0, 30).flatMap(([, item]) => {
      const titulo = rssField(item, 'title').replace(/<[^>]*>/g, '').slice(0, 250);
      const enlace = rssField(item, 'link');
      const timestamp = Date.parse(rssField(item, 'pubDate') || rssField(item, 'dc:date'));
      if (!titulo || !/^https?:\/\//i.test(enlace) || !Number.isFinite(timestamp)) return [];
      return [{ medio, titulo, enlace, publicadoUTC: new Date(timestamp).toISOString() }];
    });
  }));
  const seen = new Set();
  const titulares = feeds.flatMap(feed => feed.status === 'fulfilled' ? feed.value : [])
    .sort((a, b) => b.publicadoUTC.localeCompare(a.publicadoUTC))
    .filter(article => {
      if (seen.has(article.enlace)) return false;
      seen.add(article.enlace);
      return true;
    }).slice(0, 15);
  if (!titulares.length) return sendJSON(response, 502, { error: 'Los canales internacionales no devolvieron titulares con fecha.' });
  return sendJSON(response, 200, { consultadoUTC: new Date().toISOString(), titulares });
}

async function searchWeb(request, response) {
  if (request.headers.origin !== origin || !/^application\/json(?:\s*;|$)/i.test(request.headers['content-type'] ?? '')) {
    request.resume();
    return sendJSON(response, 403, { error: 'Abre Silenos desde el servidor local para buscar.' });
  }
  const key = process.env.BRAVE_SEARCH_API_KEY?.trim();

  let length = 0;
  const chunks = [];
  for await (const chunk of request) {
    length += chunk.length;
    if (length > 4096) {
      sendJSON(response, 413, { error: 'La consulta es demasiado larga.' });
      return;
    }
    chunks.push(chunk);
  }
  let query;
  try {
    const body = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    query = typeof body?.query === 'string' ? body.query.trim() : '';
  } catch {
    return sendJSON(response, 400, { error: 'La consulta no se pudo leer.' });
  }
  if (query.length < 2 || query.length > 180) {
    return sendJSON(response, 400, { error: 'La búsqueda debe tener entre 2 y 180 caracteres.' });
  }

  const provider = key ? 'Brave Search' : 'Mwmbl';
  const endpoint = new URL(key ? 'https://api.search.brave.com/res/v1/web/search'
    : 'https://api.mwmbl.org/api/v2/search/');
  endpoint.searchParams.set('q', query);
  const headers = { Accept: 'application/json' };
  if (key) {
    endpoint.searchParams.set('count', '5');
    endpoint.searchParams.set('text_decorations', 'false');
    headers['X-Subscription-Token'] = key;
  }
  try {
    const upstream = await fetch(endpoint, {
      headers,
      redirect: 'error',
      signal: AbortSignal.timeout(8000)
    });
    if (!upstream.ok) {
      const error = upstream.status === 429 ? `${provider} alcanzó el límite de consultas.`
        : key && [401, 403].includes(upstream.status) ? 'Brave Search rechazó la clave del servidor.'
        : `${provider} no pudo completar la consulta.`;
      return sendJSON(response, upstream.status === 429 ? 429 : 502, { error });
    }
    const data = await upstream.json();
    const results = key ? data.web?.results : data.results;
    const resultados = (Array.isArray(results) ? results : []).slice(0, 5).flatMap(result => {
      if (typeof result.url !== 'string' || !/^https?:\/\//i.test(result.url)) return [];
      return [{
        titulo: String(result.title ?? '').slice(0, 250),
        enlace: result.url,
        extracto: String((key ? result.description : result.content) ?? '').slice(0, 550)
      }];
    });
    return sendJSON(response, 200, { fuente: provider, consultadoUTC: new Date().toISOString(), resultados });
  } catch {
    return sendJSON(response, 502, { error: `No se pudo consultar ${provider}.` });
  }
}

const server = http.createServer(async (request, response) => {
  if (request.headers.host !== `${host}:${port}`) {
    response.writeHead(404).end();
    return;
  }

  try {
    if (request.method === 'POST' && request.url === '/api/search') {
      await searchWeb(request, response);
      return;
    }
    if (request.method === 'GET' && request.url === '/api/world-news') {
      await worldHeadlines(response);
      return;
    }
    const asset = assets.get(request.url);
    if (request.method !== 'GET' || !asset) {
      response.writeHead(404).end();
      return;
    }
    const [filename, type] = asset;
    const body = await readFile(path.join(__dirname, filename));
    response.writeHead(200, {
      'Content-Type': type + '; charset=utf-8',
      'Cache-Control': 'no-store'
    }).end(body);
  } catch {
    if (!response.headersSent && !response.destroyed) {
      sendJSON(response, 500, { error: 'El servidor local no pudo completar la solicitud.' });
    }
  }
});

server.on('error', error => {
  console.error(`No se pudo iniciar Silenos Compa en ${address} (${error.code}).`);
  process.exitCode = 1;
});

server.listen(port, host, () => {
  console.log(`Silenos Compa: ${address}`);
  console.log(`Búsqueda web: ${process.env.BRAVE_SEARCH_API_KEY?.trim() ? 'Brave Search' : 'Mwmbl (sin clave)'}.`);
  console.log('Deja esta ventana abierta mientras usas la aplicacion.');
  if (process.argv.includes('--no-open')) return;
  execFile('rundll32.exe', ['url.dll,FileProtocolHandler', address], error => {
    if (error) console.error(`Abre ${address} en el navegador.`);
  });
});
