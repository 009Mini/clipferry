import type { Bindings } from './env';
import type { DesktopClipboardTitle } from './pathCase';
import { profileTypeToString } from './serialization';
import { ProfileType } from './types';
import { isUiEnabled } from './uiEnabled';

const MAX_BARK_TEXT = 1800;

export async function notifyBark(
  env: Bindings,
  type: ProfileType,
  text: string,
  title?: DesktopClipboardTitle,
  hash?: string,
  publicBaseUrl?: string,
): Promise<void> {
  const endpoints = (env.BARK_URLS ?? '').split(/[\n,]+/).map((value) => value.trim()).filter(Boolean);
  if (endpoints.length === 0) return;

  const isText = type === ProfileType.Text;
  const includeText = env.BARK_INCLUDE_TEXT?.trim().toLowerCase() === 'true';
  const url = !isText && hash && publicBaseUrl && isUiEnabled(env)
    ? `${publicBaseUrl.replace(/\/+$/, '')}/ui/#${profileTypeToString(type)}-${encodeURIComponent(hash)}`
    : undefined;
  const source = title === 'win' ? 'Windows' : title === 'Mac' ? 'Mac' : '电脑';
  const kind = type === ProfileType.Image ? '图片' : '文件';
  const preview = text.length > MAX_BARK_TEXT ? `${text.slice(0, MAX_BARK_TEXT)}\n…完整内容请用元书云粘贴` : text;
  const body = isText
    ? (includeText && preview ? preview : '有新剪贴板文字，请用元书云粘贴。')
    : `${source} 复制了${kind}${url ? '，点此打开网页查看。' : '。'}`;

  const payload = JSON.stringify({
    title: title === 'win' ? 'Win' : (title ?? 'Windows/Mac 剪贴板'),
    body,
    group: '剪贴板',
    icon: env.BARK_ICON_URL?.trim() || undefined,
    level: 'active',
    url,
  });

  await Promise.all(endpoints.map(async (endpoint) => {
    try {
      const response = await fetch(endpoint, {
        method: 'POST',
        redirect: 'error',
        headers: { 'content-type': 'application/json' },
        body: payload,
      });
      if (!response.ok) console.warn(`[bark] HTTP ${response.status}`);
    } catch {
      console.warn('[bark] delivery request failed');
    }
  }));
}
