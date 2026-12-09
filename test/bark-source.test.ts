import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Bindings } from '../src/env';
import { textProfileHash } from '../src/hash';
import worker from '../src/index';
import { putSyncProfile } from '../src/profileWrite';

const USER = 'local-test-user';
const PASS = 'local-test-password';
const AUTH = 'Basic ' + Buffer.from(`${USER}:${PASS}`).toString('base64');
const BARK_URL = 'https://bark.invalid/test';
const ICON = 'https://worker.invalid/ui/icon.png';

vi.mock('../src/profileWrite', async (importOriginal) => ({
  ...await importOriginal<typeof import('../src/profileWrite')>(),
  putSyncProfile: vi.fn(),
}));

function setup(overrides: Partial<Bindings> = {}) {
  vi.mocked(putSyncProfile).mockReset().mockImplementation(async (_db, _storage, dto) => ({
    type: dto.type,
    text: dto.text,
    hash: dto.hash,
  }) as Awaited<ReturnType<typeof putSyncProfile>>);
  const deliver = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response(null, { status: 204 }));
  const hubFetch = vi.fn(async (_request: Request | string) => new Response(null, { status: 204 }));
  const env = {
    DB: {},
    R2: {},
    HUB: { idFromName: () => 'hub', get: () => ({ fetch: hubFetch }) },
    VERSION: '3.3.5',
    USERNAME: USER,
    PASSWORD: PASS,
    BARK_URLS: BARK_URL,
    BARK_ICON_URL: ICON,
    ...overrides,
  } as unknown as Bindings;

  async function request(path: string, init?: RequestInit, authenticated = true) {
    const headers = new Headers(init?.headers);
    if (authenticated) headers.set('authorization', AUTH);
    const pending: Promise<unknown>[] = [];
    const context = {
      waitUntil: (promise: Promise<unknown>) => { pending.push(promise); },
      passThroughOnException: () => {},
    } as ExecutionContext;
    const response = await worker.fetch(new Request(`https://worker.invalid${path}`, { ...init, headers }), env, context);
    await Promise.all(pending);
    return response;
  }

  async function upload(path: string, text: string, skip = false) {
    return request(path, {
      method: 'PUT',
      headers: { 'content-type': 'application/json', ...(skip ? { 'x-bark-skip': '1' } : {}) },
      body: JSON.stringify({ type: 'Text', hash: await textProfileHash(text), text, hasData: false }),
    });
  }

  return { request, upload, deliver, hubFetch };
}

afterEach(() => vi.restoreAllMocks());

describe('Bark desktop source', () => {
  it('maps the Windows upload entry to Win while preserving Mac and defaults', async () => {
    const { upload, request, deliver } = setup({ BARK_INCLUDE_TEXT: 'true' });
    for (const [route, title] of [
      ['/win/SyncClipboard.json', 'Win'],
      ['/mac/SYNCCLIPBOARD.JSON', 'Mac'],
      ['/SyncClipboard.json', 'Windows/Mac 剪贴板'],
    ] as const) {
      const text = `test from ${title}`;
      expect((await upload(route, text)).status).toBe(200);
      expect(deliver).toHaveBeenCalledWith(BARK_URL, expect.objectContaining({ method: 'POST' }));
      const push = deliver.mock.lastCall?.[1];
      expect(JSON.parse(String(push?.body))).toMatchObject({ title, body: text, group: '剪贴板', icon: ICON });
    }
    expect((await request('/mac/api/version')).status).toBe(200);
    expect(deliver).toHaveBeenCalledTimes(3);
  });

  it('requires existing credentials and does not push for a cloud-copy opt-out', async () => {
    const { request, upload, deliver } = setup();
    expect((await request('/win/SyncClipboard.json', { method: 'PUT', body: '{}' }, false)).status).toBe(401);
    expect(putSyncProfile).not.toHaveBeenCalled();
    expect((await upload('/SyncClipboard.json', '元书测试', true)).status).toBe(200);
    expect(putSyncProfile).toHaveBeenCalledTimes(1);
    expect(deliver).not.toHaveBeenCalled();
  });

  it('keeps clipboard text and unconfigured icons out of the default push', async () => {
    const { upload, deliver } = setup({ BARK_ICON_URL: undefined });
    const text = 'fake-private-test-marker';
    expect((await upload('/win/SyncClipboard.json', text)).status).toBe(200);
    const payload = JSON.parse(String(deliver.mock.lastCall?.[1]?.body));
    expect(payload).toMatchObject({ title: 'Win', body: '有新剪贴板文字，请用元书云粘贴。' });
    expect(JSON.stringify(payload)).not.toContain(text);
    expect(payload).not.toHaveProperty('icon');
  });

  it('does not log a Bark endpoint when delivery fails', async () => {
    const { upload, deliver } = setup();
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    deliver.mockResolvedValueOnce(new Response(null, { status: 403 }));
    expect((await upload('/mac/SyncClipboard.json', 'synthetic')).status).toBe(200);
    expect(warn.mock.calls.filter(([message]) => String(message).startsWith('[bark]'))).toEqual([['[bark] HTTP 403']]);
  });

  it('links image and file notifications to their web detail pages', async () => {
    const { request, deliver } = setup();
    for (const [type, hash, kind] of [
      ['Image', 'IMAGEHASH', '图片'],
      ['File', 'FILEHASH', '文件'],
    ] as const) {
      const response = await request('/win/SyncClipboard.json', {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ type, hash, text: type, hasData: false }),
      });
      expect(response.status).toBe(200);
      const push = deliver.mock.lastCall?.[1];
      const payload = JSON.parse(String(push?.body));
      expect(payload).toMatchObject({
        title: 'Win',
        group: '剪贴板',
        url: `https://worker.invalid/ui/#${type}-${hash}`,
      });
      expect(payload.body).toContain(kind);
    }
  });

  it('preserves desktop API and realtime connections without aliasing the browser UI', async () => {
    const { request, hubFetch } = setup();
    const listing = await request('/win/', { method: 'PROPFIND' });
    expect(listing.status).toBe(207);
    expect(await listing.text()).toContain('<D:href>/win/</D:href>');
    expect(await (await request('/mac/API/VERSION')).text()).toBe('3.3.5');
    expect((await request('/win/SyncClipboardHub/negotiate?negotiateVersion=1', { method: 'POST' })).status).toBe(200);
    expect((await request('/mac/SyncClipboardHub?id=test')).status).toBe(204);
    expect(hubFetch.mock.lastCall?.[0]).toMatchObject({ url: 'https://worker.invalid/SyncClipboardHub?id=test' });
    expect((await request('/mac/ui/api/session')).status).toBe(404);
  });
});
