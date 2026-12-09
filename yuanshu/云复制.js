async function output() {
  const silent = false;
  const server = typeof $syncServer === "string" ? $syncServer.trim().replace(/\/+$/, "") : "";
  const user = typeof $syncUser === "string" ? $syncUser : "";
  const password = typeof $syncPass === "string" ? $syncPass : "";

  function fail(message, details = []) {
    $log(message);
    return silent ? false : [...details, message];
  }

  function encodeBase64(value) {
    const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
    const bytes = encodeURIComponent(value).replace(/%([\dA-F]{2})/g, (match, hex) =>
      String.fromCharCode(parseInt(hex, 16))
    );
    let encoded = "";
    for (let offset = 0; offset < bytes.length; offset += 3) {
      const first = bytes.charCodeAt(offset);
      const second = bytes.charCodeAt(offset + 1) || 0;
      const third = bytes.charCodeAt(offset + 2) || 0;
      const combined = (first << 16) | (second << 8) | third;
      encoded += alphabet[(combined >> 18) & 63] + alphabet[(combined >> 12) & 63];
      encoded += offset + 1 < bytes.length ? alphabet[(combined >> 6) & 63] : "=";
      encoded += offset + 2 < bytes.length ? alphabet[combined & 63] : "=";
    }
    return encoded;
  }

  function summarize(text) {
    const links = (text.match(/https?:\/\//gi) || []).length;
    const lines = text.split(/\r\n|[\r\n\u2028\u2029]/).filter((line) => line.trim()).length;
    return `${links} 个链接开头，${lines} 个非空行，${text.length} 字符`;
  }

  if (!/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d+)?$/i.test(server)) {
    return fail("云复制：请在变量 syncServer 填写 HTTPS 根地址，不带 /win、/mac 或 /ui。");
  }
  if (!user || !password) {
    return fail("云复制：请先在「脚本 → 变量」里设置 syncUser 和 syncPass。");
  }

  const selected = typeof $selectedText === "string" ? $selectedText : "";
  const clipboard = typeof $pasteboardContent === "string" ? $pasteboardContent : "";
  if (!clipboard) {
    return fail("云复制：系统剪贴板没有可读文字。请先在宿主应用完整复制，并允许此脚本访问剪贴板。");
  }

  const details = [`系统剪贴板：${summarize(clipboard)}`];
  if (selected) {
    details.push(`已忽略选区：${summarize(selected)}。云复制始终发送系统剪贴板。`);
  }

  let authorization;
  let uploadStatus;
  try {
    authorization = "Basic " + encodeBase64(user + ":" + password);
    const response = await $http({
      url: server + "/SyncClipboard.json",
      method: "PUT",
      header: {
        Authorization: authorization,
        "Content-Type": "application/json",
        "X-Bark-Skip": "1",
      },
      body: { type: "Text", hash: "", text: clipboard, hasData: false },
      timeout: 15,
    });
    uploadStatus = response?.response?.statusCode;
  } catch {
    return fail("云复制失败：请检查网络、元书键盘的完全访问权限和服务器连接。", details);
  }
  if (uploadStatus === 401) {
    return fail("云复制失败：同步账号或密码不正确（401）。", details);
  }
  if (uploadStatus !== 200) {
    return fail("云复制失败：服务器没有确认上传（" + (uploadStatus ?? "无状态码") + "）。", details);
  }

  let latest;
  try {
    const response = await $http({
      url: server + "/win/SyncClipboard.json",
      method: "GET",
      header: {
        Authorization: authorization,
        Accept: "application/json",
        "Cache-Control": "no-cache",
      },
      timeout: 15,
    });
    const status = response?.response?.statusCode;
    if (status !== 200) {
      return fail(`已上传，但回读核验失败（${status ?? "无状态码"}）。请稍后到电脑粘贴。`, details);
    }
    latest = JSON.parse(response.data);
  } catch {
    return fail("已上传，但未能回读核验。请稍后到电脑粘贴。", details);
  }

  if (latest?.type !== "Text" || latest.hasData !== false || typeof latest.text !== "string") {
    return fail("已上传，但云端最新已变为其他内容。稍后重新复制并只运行一次云复制。", details);
  }
  if (latest.text !== clipboard) {
    return fail(`已上传，但回读不一致：云端最新是 ${summarize(latest.text)}。可能有设备同时上传，请重试。`, details);
  }
  return silent ? true : [...details, "已上传并核验：云端文字与换行完全一致。"];
}
