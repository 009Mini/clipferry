async function output() {
  const silent = false;
  const server = typeof $syncServer === "string" ? $syncServer.trim().replace(/\/+$/, "") : "";
  const user = typeof $syncUser === "string" ? $syncUser : "";
  const password = typeof $syncPass === "string" ? $syncPass : "";

  function fail(message) {
    $log(message);
    return silent ? false : [message];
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

  if (!/^https:\/\/[a-z0-9](?:[a-z0-9.-]*[a-z0-9])?(?::\d+)?$/i.test(server)) {
    return fail("云粘贴：请在变量 syncServer 填写 HTTPS 根地址，不带 /win、/mac 或 /ui。");
  }
  if (!user || !password) {
    return fail("云粘贴：请先在「脚本 → 变量」里设置 syncUser 和 syncPass。");
  }
  if (silent && typeof $insertText !== "function") {
    return fail("云粘贴：当前版本不支持直接插入文字，请更新元书或使用普通面板模式。");
  }

  try {
    const authorization = "Basic " + encodeBase64(user + ":" + password);
    const response = await $http({
      url: server + "/SyncClipboard.json",
      method: "GET",
      header: { Authorization: authorization, Accept: "application/json" },
      timeout: 15,
    });
    const status = response?.response?.statusCode;
    if (status === 401) return fail("云粘贴失败：同步账号或密码不正确（401）。");
    if (status !== 200) return fail("云粘贴失败：读取服务器失败（" + (status ?? "无状态码") + "）。");

    const profile = JSON.parse(response.data);
    if (profile?.type !== "Text") return fail("云粘贴：最新内容不是文字，请到网页查看。");

    let text = profile.text;
    if (profile.hasData) {
      if (typeof profile.hash !== "string" || !/^[\da-f]{64}$/i.test(profile.hash)) {
        return fail("云粘贴：长文本缺少有效的传输信息。");
      }
      const dataResponse = await $http({
        url: server + "/api/history/Text-" + profile.hash + "/data",
        method: "GET",
        header: { Authorization: authorization },
        timeout: 15,
      });
      if (dataResponse?.response?.statusCode !== 200) return fail("云粘贴：完整文字下载失败。");
      text = dataResponse.data;
    }
    if (typeof text !== "string" || text.length === 0) return fail("云粘贴：云端目前没有文字。");

    if (!silent) return [text];
    await $insertText(text);
    return true;
  } catch {
    return fail("云粘贴失败：请检查网络、元书键盘的完全访问权限和服务器连接。");
  }
}
