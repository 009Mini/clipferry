import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://clip.example.net';
const USER = 'example-user';
const PASS = 'example-password';
const response = (statusCode: number, data = '') => ({ response: { statusCode }, data });

function load(name: '云复制' | '云粘贴', extras: Record<string, unknown> = {}, silent = false) {
  const $http = vi.fn();
  const context = { $http, $log: vi.fn(), $syncServer: `${ORIGIN}/`, $syncUser: USER, $syncPass: PASS, ...extras };
  const source = readFileSync(new URL(`../yuanshu/${name}.js`, import.meta.url), 'utf8');
  const code = silent ? source.replace('const silent = false;', 'const silent = true;') : source;
  const output = runInNewContext(`${code}\noutput`, context) as () => Promise<string[] | boolean>;
  return { output, $http };
}

describe('元书云复制与云粘贴', () => {
  it('prefers selected text, suppresses Bark, and returns a string array to the panel', async () => {
    const { output, $http } = load('云复制', { $selectedText: '演示文字', $pasteboardContent: '不上传此项' });
    $http.mockResolvedValueOnce(response(200));
    expect(await output()).toEqual(['已上传，可以到其他设备粘贴。']);
    expect($http).toHaveBeenCalledWith(expect.objectContaining({
      url: `${ORIGIN}/SyncClipboard.json`, method: 'PUT',
      header: expect.objectContaining({
        Authorization: 'Basic ' + Buffer.from(`${USER}:${PASS}`).toString('base64'),
        'X-Bark-Skip': '1',
      }),
      body: expect.objectContaining({ text: '演示文字' }),
    }));
  });

  it('returns a string array for bad credentials and rejects a non-origin without sending a request', async () => {
    const { output, $http } = load('云粘贴');
    $http.mockResolvedValueOnce(response(401));
    expect(await output()).toEqual([expect.stringContaining('401')]);
    const wrongAddress = load('云粘贴', { $syncServer: `${ORIGIN}/mac` });
    expect(await wrongAddress.output()).toEqual([expect.stringContaining('syncServer')]);
    expect(wrongAddress.$http).not.toHaveBeenCalled();
  });

  it('retrieves full external text before returning a result in normal mode', async () => {
    const { output, $http } = load('云粘贴');
    const hash = 'a'.repeat(64);
    $http.mockResolvedValueOnce(response(200, JSON.stringify({ type: 'Text', hash, text: '摘要', hasData: true })));
    $http.mockResolvedValueOnce(response(200, '演示完整长文本\n第二行'));
    expect(await output()).toEqual(['演示完整长文本\n第二行']);
    expect($http.mock.calls[1]?.[0]).toMatchObject({ url: `${ORIGIN}/api/history/Text-${hash}/data` });
  });

  it('inserts text directly only when configured for the silent action', async () => {
    const $insertText = vi.fn();
    const { output, $http } = load('云粘贴', { $insertText }, true);
    $http.mockResolvedValueOnce(response(200, JSON.stringify({ type: 'Text', text: '演示文字', hasData: false })));
    expect(await output()).toBe(true);
    expect($insertText).toHaveBeenCalledWith('演示文字');
  });
});
