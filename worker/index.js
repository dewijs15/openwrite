/**
 * OpenWrite — Worker voor de Freebuff Sites-hosting.
 *
 * - Serveert de statische productiebuild uit `dist/` via de ASSETS-binding.
 * - Geeft het PWA-manifest en de Hunspell-woordenlijsten een bruikbaar contenttype.
 * - Serveert de downloadbare native apps onder /downloads/ als download (Content-Disposition) met het juiste contenttype.
 * - Laat navigatieverzoeken zonder bestandsextensie terugvallen op index.html.
 * - Geeft voor ontbrekende bestanden met extensie een echte 404 terug, zodat een
 *   ontbrekend script nooit stilletjes als HTML wordt geserveerd.
 */
const MANIFEST_TYPE = 'application/manifest+json; charset=utf-8';
const TEXT_TYPE = 'text/plain; charset=utf-8';
const DOWNLOAD_TYPES = {
  '.exe': 'application/vnd.microsoft.portable-executable',
  '.msi': 'application/x-msi',
  '.apk': 'application/vnd.android.package-archive',
};

function lastSegment(pathname) {
  return pathname.split('/').pop() || '';
}

function hasFileExtension(pathname) {
  return lastSegment(pathname).includes('.');
}

function baseHeaders(source) {
  const headers = new Headers(source);
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  return headers;
}

function isHtml(response) {
  return (response.headers.get('content-type') || '').toLowerCase().includes('text/html');
}

export default {
  async fetch(request, env) {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405, headers: { Allow: 'GET, HEAD' } });
    }

    const url = new URL(request.url);
    const segment = lastSegment(url.pathname);
    const isManifest = url.pathname === '/manifest.webmanifest';
    const isDictionary = url.pathname.startsWith('/dictionaries/');
    const isDownload = url.pathname.startsWith('/downloads/');
    const isHtmlFile = /\.html?$/i.test(segment);
    const acceptsHtml = (request.headers.get('accept') || '').includes('text/html');
    const wantsPage = request.mode === 'navigate' || (!hasFileExtension(url.pathname) && acceptsHtml);

    const asset = await env.ASSETS.fetch(request);
    const body = request.method === 'HEAD' ? null : asset.body;

    // Navigatie zonder extensie: de assets-laag valt zelf terug op index.html.
    if (!hasFileExtension(url.pathname)) {
      return new Response(body, { status: asset.status, statusText: asset.statusText, headers: baseHeaders(asset.headers) });
    }

    // Een verzoek om een bestand (met extensie) dat als HTML terugkomt, bestaat niet.
    if (isHtml(asset) && !isHtmlFile) {
      return new Response(request.method === 'HEAD' ? null : 'Not Found', {
        status: 404,
        headers: { 'Content-Type': TEXT_TYPE, 'X-Content-Type-Options': 'nosniff' },
      });
    }

    // Navigatie naar een .html-pagina die niet bestaat: toon de app in plaats van een 404.
    if (wantsPage && asset.status === 404) {
      const fallback = await env.ASSETS.fetch(new Request(new URL('/', url).toString(), { method: 'GET', headers: request.headers }));
      return new Response(request.method === 'HEAD' ? null : fallback.body, {
        status: fallback.status,
        headers: baseHeaders(fallback.headers),
      });
    }

    const headers = baseHeaders(asset.headers);
    if (isManifest) {
      headers.set('Content-Type', MANIFEST_TYPE);
      headers.set('Cache-Control', 'public, max-age=3600');
    } else if (isDictionary) {
      headers.set('Content-Type', TEXT_TYPE);
      headers.set('Cache-Control', 'public, max-age=86400');
    } else if (isDownload) {
      const ext = segment.includes('.') ? segment.slice(segment.lastIndexOf('.')).toLowerCase() : '';
      const safeName = segment.replace(/["\\\r\n]/g, '');
      headers.set('Content-Type', DOWNLOAD_TYPES[ext] || 'application/octet-stream');
      headers.set('Content-Disposition', `attachment; filename="${safeName}"`);
      headers.set('Cache-Control', 'public, max-age=3600');
    }

    return new Response(body, { status: asset.status, statusText: asset.statusText, headers });
  },
};
