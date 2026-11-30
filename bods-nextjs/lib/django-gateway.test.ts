/** @jest-environment node */

import { NextRequest } from 'next/server';
import {
  djangoPath,
  forwardToDjango,
  getDjangoNamespace,
  resolveUpstreamHost,
} from './django-gateway';

describe('getDjangoNamespace', () => {
  it('maps each public namespace to its upstream prefix and static host, if any', () => {
    expect(getDjangoNamespace('auth')).toEqual({
      upstreamPrefix: '/api/auth/',
      upstreamHost: null,
    });
    expect(getDjangoNamespace('data')).toEqual({
      upstreamPrefix: '/api/',
      upstreamHost: 'data.localhost:8000',
    });
    expect(getDjangoNamespace('v1')).toEqual({
      upstreamPrefix: '/api/v1/',
      upstreamHost: 'data.localhost:8000',
    });
    expect(getDjangoNamespace('v2')).toEqual({
      upstreamPrefix: '/api/v2/',
      upstreamHost: 'data.localhost:8000',
    });
    expect(getDjangoNamespace('publish')).toEqual({
      upstreamPrefix: '/api/',
      upstreamHost: 'publish.localhost:8000',
    });
    expect(getDjangoNamespace('unknown')).toBeNull();
  });
});

describe('resolveUpstreamHost', () => {
  it('resolves the auth upstream from the request subdomain', () => {
    const request = new NextRequest('http://publish.localhost:3000/api/auth/login/', {
      headers: { host: 'publish.localhost:3000' },
    });

    expect(resolveUpstreamHost(getDjangoNamespace('auth')!, request)).toBe('publish.localhost:8000');
  });

  it('resolves the auth upstream to the data host for data requests', () => {
    const request = new NextRequest('http://data.localhost:3000/api/auth/user/', {
      headers: { host: 'data.localhost:3000' },
    });

    expect(resolveUpstreamHost(getDjangoNamespace('auth')!, request)).toBe('data.localhost:8000');
  });

  it('falls back to the www upstream when the request host has no subdomain', () => {
    const request = new NextRequest('http://localhost:3000/api/auth/login/', {
      headers: { host: 'localhost:3000' },
    });

    expect(resolveUpstreamHost(getDjangoNamespace('auth')!, request)).toBe('localhost:8000');
  });

  it('keeps the static upstream for data API namespaces', () => {
    const request = new NextRequest('http://localhost:3000/api/data/v1/dataset/', {
      headers: { host: 'localhost:3000' },
    });

    expect(resolveUpstreamHost(getDjangoNamespace('data')!, request)).toBe('data.localhost:8000');
    expect(resolveUpstreamHost(getDjangoNamespace('v1')!, request)).toBe('data.localhost:8000');
    expect(resolveUpstreamHost(getDjangoNamespace('v2')!, request)).toBe('data.localhost:8000');
    expect(resolveUpstreamHost(getDjangoNamespace('publish')!, request)).toBe('publish.localhost:8000');
  });
});

describe('djangoPath', () => {
  it('preserves a trailing slash and encodes decoded path segments', () => {
    expect(
      djangoPath('/api/', ['v1', 'dataset name'], '/api/data/v1/dataset%20name/'),
    ).toBe('/api/v1/dataset%20name/');
  });
});

describe('forwardToDjango', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('forwards a data request to internal Django with its host, query, and session', async () => {
    const upstreamResponse = { status: 200 } as Response;
    global.fetch = jest.fn().mockResolvedValue(upstreamResponse);
    const request = {
      method: 'GET',
      nextUrl: new URL('http://localhost:3000/api/data/v1/dataset/?limit=1'),
      headers: new Headers({ cookie: 'sessionid=session-value' }),
      arrayBuffer: jest.fn(),
    } as unknown as NextRequest;

    const response = await forwardToDjango(
      request,
      '/api/v1/dataset/',
      'data.bods.local:8000',
    );

    expect(response).toBe(upstreamResponse);
    expect(global.fetch).toHaveBeenCalledWith(
      new URL('http://localhost:8000/api/v1/dataset/?limit=1'),
      expect.objectContaining({
        method: 'GET',
        redirect: 'manual',
      }),
    );
    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit;
    expect(init.body).toBeUndefined();
    const headers = new Headers(init.headers);
    expect(headers.get('host')).toBe('data.bods.local:8000');
    expect(headers.get('cookie')).toBe('sessionid=session-value');
  });

  it('streams a mutation body with its content length and CSRF header', async () => {
    const body = new ReadableStream<Uint8Array>();
    global.fetch = jest.fn().mockResolvedValue({ status: 204 } as Response);
    const arrayBuffer = jest.fn();
    const request = {
      method: 'PATCH',
      nextUrl: new URL('http://localhost:3000/api/publish/fares/1/'),
      headers: new Headers({
        'content-length': '18',
        'content-type': 'application/json',
        expect: '100-continue',
        'x-csrftoken': 'csrf-value',
      }),
      body,
      arrayBuffer,
    } as unknown as NextRequest;

    await forwardToDjango(request, '/api/fares/1/', 'publish.localhost:8000');

    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit & { duplex?: string };
    const headers = new Headers(init.headers);
    expect(init.body).toBe(body);
    expect(init.duplex).toBe('half');
    expect(arrayBuffer).not.toHaveBeenCalled();
    expect(headers.get('host')).toBe('publish.localhost:8000');
    expect(headers.get('x-csrftoken')).toBe('csrf-value');
    expect(headers.get('content-length')).toBe('18');
    expect(headers.has('expect')).toBe(false);
  });

  it('strips hop-by-hop headers and buffers chunked mutations without content length', async () => {
    const body = new ReadableStream<Uint8Array>();
    const buffered = new TextEncoder().encode('{"ok":true}').buffer;
    global.fetch = jest.fn().mockResolvedValue({ status: 200 } as Response);
    const arrayBuffer = jest.fn().mockResolvedValue(buffered);
    const request = {
      method: 'POST',
      nextUrl: new URL('http://localhost:3000/api/publish/fares/1/'),
      headers: new Headers({
        connection: 'keep-alive',
        'content-type': 'application/json',
        'keep-alive': 'timeout=5',
        'transfer-encoding': 'chunked',
        'x-csrftoken': 'csrf-value',
      }),
      body,
      arrayBuffer,
    } as unknown as NextRequest;

    await forwardToDjango(request, '/api/fares/1/', 'publish.localhost:8000');

    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit & { duplex?: string };
    const headers = new Headers(init.headers);
    expect(arrayBuffer).toHaveBeenCalledTimes(1);
    expect(init.body).toBe(buffered);
    expect(init.duplex).toBeUndefined();
    expect(headers.has('transfer-encoding')).toBe(false);
    expect(headers.has('connection')).toBe(false);
    expect(headers.has('keep-alive')).toBe(false);
    expect(headers.get('x-csrftoken')).toBe('csrf-value');
  });

  it('drops content length when a mutation has no body', async () => {
    global.fetch = jest.fn().mockResolvedValue({ status: 204 } as Response);
    const request = {
      method: 'POST',
      nextUrl: new URL('http://localhost:3000/api/publish/fares/1/publish/'),
      headers: new Headers({ 'content-length': '0' }),
      body: null,
    } as unknown as NextRequest;

    await forwardToDjango(request, '/api/fares/1/publish/', 'publish.localhost:8000');

    const init = (global.fetch as jest.Mock).mock.calls[0][1] as RequestInit & { duplex?: string };
    expect(init.body).toBeUndefined();
    expect(init.duplex).toBeUndefined();
    expect(new Headers(init.headers).has('content-length')).toBe(false);
  });
});
