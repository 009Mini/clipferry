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
    return fail("云复制：请在变量 syncServer 填写 HTTPS 根地址，不带 /win、/mac 或 /ui。");
  }
  if (!user || !password) {
    return fail("云复制：请先在「脚本 → 变量」里设置 syncUser 和 syncPass。");
  }

  const selected = typeof $selectedText === "string" ? $selectedText : "";
  const clipboard = typeof $pasteboardContent === "string" ? $pasteboardContent : "";
  const text = selected || clipboard;
  if (!text) return fail("云复制：请选择文字，或复制文字并允许此脚本访问剪贴板。");

  try {
    const response = await $http({
      url: server + "/SyncClipboard.json",
      method: "PUT",
      header: {
        Authorization: "Basic " + encodeBase64(user + ":" + password),
        "Content-Type": "application/json",
        "X-Bark-Skip": "1",
      },
      body: { type: "Text", hash: "", text, hasData: false },
      timeout: 15,
    });
    const status = response?.response?.statusCode;
    if (status === 401) return fail("云复制失败：同步账号或密码不正确（401）。");
    if (status !== 200) return fail("云复制失败：服务器没有确认上传（" + (status ?? "无状态码") + "）。");
    return silent ? true : ["已上传，可以到其他设备粘贴。"];
  } catch {
    return fail("云复制失败：请检查网络、元书键盘的完全访问权限和服务器连接。");
  }
}
