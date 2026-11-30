import type { NextRequest } from 'next/server';
import { DJANGO_HOSTS, serverConfig } from '@/config/server';
import { bodsAreaFromHostname, hostnameFromHeaders } from '@/config/hosts';

const BODYLESS_METHODS = new Set(['GET', 'HEAD']);
// Hop-by-hop headers cannot be forwarded: Next/Node already handles them for the
// client connection, and undici rejects `expect` and `transfer-encoding` outright.
const REQUEST_HEADERS_TO_REMOVE = [
  'connection',
  'expect',
  'host',
  'keep-alive',
  'proxy-connection',
  'te',
  'trailer',
  'transfer-encoding',
  'upgrade',
  'x-forwarded-host',
];

const DJANGO_NAMESPACES = {
  www: {
    upstreamPrefix: '/api/',
    upstreamHost: new URL(DJANGO_HOSTS.www).host,
  },
  auth: {
    upstreamPrefix: '/api/auth/',
    // Session auth is mounted on every Django service host, so the upstream is
    // resolved per request from the browser-facing subdomain.
    upstreamHost: null,
  },
  data: {
    upstreamPrefix: '/api/',
    upstreamHost: new URL(DJANGO_HOSTS.data).host,
  },
  v1: {
    upstreamPrefix: '/api/v1/',
    upstreamHost: new URL(DJANGO_HOSTS.data).host,
  },
  v2: {
    upstreamPrefix: '/api/v2/',
    upstreamHost: new URL(DJANGO_HOSTS.data).host,
  },
  publish: {
    upstreamPrefix: '/api/',
    upstreamHost: new URL(DJANGO_HOSTS.publish).host,
  },
} as const;

type DjangoNamespaceConfig = (typeof DJANGO_NAMESPACES)[keyof typeof DJANGO_NAMESPACES];

export function getDjangoNamespace(namespace: string): DjangoNamespaceConfig | null {
  return DJANGO_NAMESPACES[namespace as keyof typeof DJANGO_NAMESPACES] ?? null;
}

// Session auth is served by every service host - forward to the respective Django host
// so the session cookie and Django's CSRF origin check stay aligned with the host the user is on.
export function resolveUpstreamHost(
  config: DjangoNamespaceConfig,
  request: NextRequest,
): string {
  if (config.upstreamHost) {
    return config.upstreamHost;
  }

  const hostname = hostnameFromHeaders(
    request.headers.get('host'),
    request.headers.get('x-forwarded-host'),
  );
  return new URL(DJANGO_HOSTS[bodsAreaFromHostname(hostname)]).host;
}

export function djangoPath(
  prefix: string,
  path: string[],
  requestPathname: string,
): string {
  const encodedPath = path.map((segment) => encodeURIComponent(segment)).join('/');
  const trailingSlash = requestPathname.endsWith('/') ? '/' : '';
  return `${prefix}${encodedPath}${trailingSlash}`;
}

export async function forwardToDjango(
  request: NextRequest,
  upstreamPath: string,
  upstreamHost: string,
): Promise<Response> {
  const upstreamUrl = new URL(upstreamPath, serverConfig.djangoInternalOrigin);
  upstreamUrl.search = request.nextUrl.search;

  const headers = new Headers(request.headers);
  REQUEST_HEADERS_TO_REMOVE.forEach((header) => headers.delete(header));
  headers.set('host', upstreamHost);
  headers.set('x-forwarded-host', upstreamHost);

  // Stream the body when content-length is known so large uploads aren't buffered in memory.
  // Django (WSGI) ignores chunked request bodies, so if content-length is absent we buffer
  // the request to let undici compute and send a content-length header instead.
  const hasBody = !BODYLESS_METHODS.has(request.method) && request.body !== null;
  if (!hasBody) {
    headers.delete('content-length');
  }

  const init: RequestInit & { duplex?: 'half' } = {
    method: request.method,
    headers,
    redirect: 'manual',
  };
  if (hasBody) {
    if (headers.has('content-length')) {
      init.body = request.body;
      init.duplex = 'half';
    } else {
      init.body = await request.arrayBuffer();
    }
  }

  return fetch(upstreamUrl, init);
}
