import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { describe, expect, it, vi } from 'vitest';

const ORIGIN = 'https://clip.example.net';
const USER = 'example-user';
const PASS = 'example-password';
const response = (statusCode: number, data = '') => ({ response: { statusCode }, data });
const LINKS = Array.from({ length: 6 }, (_, index) => `https://example.test/icons/${index + 1}.json`);
const CLIPBOARD = LINKS.join('\n\n');
const textProfile = (text: string) => JSON.stringify({ type: 'Text', text, hasData: false });

function load(name: '云复制' | '云粘贴', extras: Record<string, unknown> = {}, silent = false) {
  const $http = vi.fn();
  const context = { $http, $log: vi.fn(), $syncServer: `${ORIGIN}/`, $syncUser: USER, $syncPass: PASS, ...extras };
  const source = readFileSync(new URL(`../yuanshu/${name}.js`, import.meta.url), 'utf8');
  const code = silent ? source.replace('const silent = false;', 'const silent = true;') : source;
  const output = runInNewContext(`${code}\noutput`, context) as () => Promise<string[] | boolean>;
  return { output, $http };
}

describe('元书云复制与云粘贴', () => {
  it('uploads the full clipboard instead of a selected excerpt, suppresses Bark, and verifies readback', async () => {
    const selected = `${LINKS[0]}\n\n${LINKS[5]}`;
    const { output, $http } = load('云复制', { $selectedText: selected, $pasteboardContent: CLIPBOARD });
    $http.mockResolvedValueOnce(response(200)).mockResolvedValueOnce(response(200, textProfile(CLIPBOARD)));

    const result = await output();
    expect(result).toEqual([
      expect.stringMatching(/^系统剪贴板：6 个链接开头，6 个非空行，\d+ 字符$/),
      expect.stringContaining('已忽略选区：2 个链接开头，2 个非空行'),
      '已上传并核验：云端文字与换行完全一致。',
    ]);
    expect($http).toHaveBeenNthCalledWith(1, expect.objectContaining({
      url: `${ORIGIN}/SyncClipboard.json`, method: 'PUT',
      header: expect.objectContaining({
        Authorization: 'Basic ' + Buffer.from(`${USER}:${PASS}`).toString('base64'),
        'X-Bark-Skip': '1',
      }),
      body: expect.objectContaining({ text: CLIPBOARD, hasData: false }),
    }));
    expect($http).toHaveBeenNthCalledWith(2, expect.objectContaining({
      url: `${ORIGIN}/win/SyncClipboard.json`,
      method: 'GET',
      header: expect.objectContaining({ 'Cache-Control': 'no-cache' }),
    }));
  });

  it('does not upload when the system clipboard is empty, even if selected text exists', async () => {
    const { output, $http } = load('云复制', { $selectedText: '不应上传的选区', $pasteboardContent: '' });
    expect(await output()).toEqual([expect.stringContaining('系统剪贴板没有可读文字')]);
    expect($http).not.toHaveBeenCalled();
  });

  it('does not claim verification when the upload is rejected', async () => {
    const { output, $http } = load('云复制', { $pasteboardContent: '演示文字' });
    $http.mockResolvedValueOnce(response(401));
    const result = await output() as string[];
    expect(result.at(-1)).toContain('401');
    expect(result.join('\n')).not.toContain('已上传并核验');
    expect($http).toHaveBeenCalledTimes(1);
  });

  it('detects text and line-ending changes during readback', async () => {
    const changed = load('云复制', { $pasteboardContent: '第一行\n第二行' });
    changed.$http.mockResolvedValueOnce(response(200)).mockResolvedValueOnce(response(200, textProfile('第一行')));
    expect((await changed.output() as string[]).at(-1)).toContain('回读不一致');

    const newlineChanged = load('云复制', { $pasteboardContent: '第一行\n第二行' });
    newlineChanged.$http
      .mockResolvedValueOnce(response(200))
      .mockResolvedValueOnce(response(200, textProfile('第一行\r\n第二行')));
    expect((await newlineChanged.output() as string[]).at(-1)).toContain('回读不一致');
  });

  it('returns true for a silent action only after readback matches', async () => {
    const { output, $http } = load('云复制', { $pasteboardContent: '演示文字' }, true);
    $http.mockResolvedValueOnce(response(200)).mockResolvedValueOnce(response(200, textProfile('演示文字')));
    expect(await output()).toBe(true);
    expect($http).toHaveBeenCalledTimes(2);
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
