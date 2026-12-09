# ClipFerry｜四端跨网剪贴板快速上手

**一句话：电脑复制，手机用元书取；手机复制，电脑直接粘。跨网络，不用快捷指令。**

![四端数据流：电脑自动同步，手机主动收发，图片走网页](images/architecture.svg)

## 1. 部署 Cloudflare

已有 Worker 和账号、只想加设备，跳到第 2 节。全新部署需要 Cloudflare 账号、Workers / D1 / R2 和 Node.js `22.19+`。

先在 Cloudflare 启用 R2（桶保持私有），然后执行：

```bash
npm ci
npx wrangler login
npx wrangler d1 create syncclipboard
npx wrangler r2 bucket create syncclipboard
```

复制私有配置，把新 D1 的 ID 填进 `database_id`：

```bash
cp wrangler.toml wrangler.local.toml
```

在 `wrangler.local.toml` 的 `[vars]` 中建议加入 `ENFORCE_STRONG_CREDENTIALS = "true"`。**不要提交这个文件**。随后建表、部署，并在终端提示时输入独立的高强度账号和密码：

```bash
npx wrangler d1 execute DB --remote --file=./schema.sql --config wrangler.local.toml
npx wrangler deploy --config wrangler.local.toml
npx wrangler secret put USERNAME --config wrangler.local.toml
npx wrangler secret put PASSWORD --config wrangler.local.toml
```

| 不要弄混 | 正确做法 |
| --- | --- |
| D1 ID | 只写在被 Git 忽略的 `wrangler.local.toml`。 |
| 同步账号/密码 | 存 Worker Secrets；客户端只填这两个值，不需要 Cloudflare Token。 |
| R2 | 保持私有，不开放 Public Access 或 `r2.dev` 读取。 |
| 地址 | 先试 `https://<worker>.<子域>.workers.dev`；目标网络能访问就不必买域名。 |

打开 Worker 根地址应进入 `/ui/` 登录页，用同步账号登录。浏览器登录的是剪贴板实例，不是 Cloudflare 账号。

> [!IMPORTANT]
> 已有实例升级：先备份 D1 **和** R2，在隔离实例试跑。执行 `node tools/migrate-d1.mjs --remote --config wrangler.local.toml` 后再部署，别把新测试库绑到现有 Worker。

## 2. Windows 与 Mac

安装[官方 SyncClipboard 客户端](https://github.com/Jeric-X/SyncClipboard/releases)，服务器类型选 **SyncClipboard**，不是 WebDAV。

| 设备 | 安装包 | 服务器地址 |
| --- | --- | --- |
| Windows | 对应系统架构的 Windows 包 | `https://你的地址/win` |
| Intel Mac | `SyncClipboard_macos_x64.dmg` | `https://你的地址/mac` |
| Apple 芯片 Mac | `SyncClipboard_macos_arm64.dmg` | `https://你的地址/mac` |

两端填同一组账号密码。`/win`、`/mac` 只决定 Bark 标题，不会建两个账号或两份数据。开启「剪贴板同步」，再按需启用「上传文字」「上传图片」「上传单个文件」。

先复制一条无隐私测试文字，例如 `四端同步测试 01`。电脑在线时会实时收到；电脑关机后，Cloudflare 和已上传内容仍工作，手机仍可云粘贴。

<details>
<summary>可选：让本机 Agent 全权限代做 Windows 或 Mac</summary>

> 在这台 Windows 或 Mac 上以完整权限替我完成 ClipFerry 客户端部署：先识别系统和 CPU 架构，从官方 SyncClipboard Releases 下载并安装对应版本；服务器类型选 SyncClipboard，Windows 填现有 Worker 的 `/win` 地址，Mac 填 `/mac` 地址，账号密码使用我提供的那一组（未提供就停下来问我）；开启「剪贴板同步」和「上传文字」，先不要开启图片、文件上传；安装后用无隐私文字验证上传、下载和本机剪贴板更新。不要重新部署 Cloudflare、修改 Worker 凭据或关闭系统安全策略，不要打印、记录或提交密码；遇到系统安装或安全确认弹窗时暂停并让我确认。完成后报告安装版本、验证结果和仍需我处理的事项。

</details>

## 3. iPhone / iPad

元书需要 Pro，并在 iOS/iPadOS 设置中给元书键盘开启「允许完全访问」。每台设备执行一次：

1. 元书主应用 →「脚本」→ 右上角 `…` →「变量」，新增三项；变量名不要带 `$`。
2. 新建「云复制」与「云粘贴」，粘贴仓库 [云复制.js](../yuanshu/云复制.js) 和 [云粘贴.js](../yuanshu/云粘贴.js)。
3. 给**云复制**开启「允许访问剪贴板」；它固定发送完整系统剪贴板，不会用局部选区替代。

| 变量 | 填什么 |
| --- | --- |
| `syncServer` | Worker 的 HTTPS 根地址，不带 `/win`、`/mac` 或 `/ui` |
| `syncUser` | Worker 的 `USERNAME` |
| `syncPass` | Worker 的 `PASSWORD` |

![元书变量与云复制、云粘贴操作示意](images/yuanshu-setup.svg)

云复制在上传成功后会立即读回一次，只有文字和换行逐字一致才显示「已上传并核验」。先在宿主应用完整复制，再运行脚本。

**电脑 → 手机/平板：** 在输入框切到元书 → 脚本面板 →「云粘贴」→ 点返回的文字上屏。  
**手机/平板 → 电脑：** 在宿主应用完整复制 →「云复制」→ 看到「已上传并核验」→ 再到电脑粘贴。

普通 iOS「粘贴」不会自动拉取云端，这是系统限制；云粘贴负责直接取回文字。先让普通面板跑通，再考虑一键操作。

<details>
<summary>可选：不打开面板的一键按钮</summary>

「静默执行」是元书的按键动作，不是脚本设置。先复制脚本为「云复制一键」「云粘贴一键」，只在副本中把 `const silent = false;` 改为 `true`。

按[工具栏设置](https://ihsiao.com/apps/hamster/v3/docs/guides/settings/toolbar-menu/)新增工具栏项，或按[脚本动作](https://ihsiao.com/apps/hamster/v3/docs/guides/skins/v2/actions/#脚本)绑定 `{ runScriptSilently: '云粘贴一键' }`。名称必须与脚本完全一致。

若普通面板运行静默脚本报 `output() 必须返回字符串或字符串数组`，恢复 `silent = false`，或从正确的静默动作启动。云粘贴静默依赖 `$insertText`，需较新的元书版本。

</details>

## 4. Bark 通知与图片

1. 在要收提醒的 iPhone/iPad 安装 [Bark](https://bark.day.app/) 并允许通知。
2. 执行 `npx wrangler secret put BARK_URLS --config wrangler.local.toml`，填 Bark 推送地址；多台设备用英文逗号分隔。
3. 复制测试文字。通知分组为「剪贴板」，Windows 标题是 `Win`，Mac 是 `Mac`。

**默认只提醒，不带正文**，手机用云粘贴取回。确需锁屏预览文字，才把 `BARK_INCLUDE_TEXT` 设为 `true`；内容会发给 Bark 及其推送服务。可用 `BARK_ICON_URL` 设置公开图标，不配则不使用自定义图标。

图片/文件通知会打开 `/ui/#Image-…` 等详情页，未登录时先登录。网页支持时点「复制图片」，否则下载保存。

没有 Bark 也能直接打开 `/ui/` 上传、搜索或下载。元书上传默认不触发 Bark，避免向自己重复提醒。

## 5. 隐私、容量与暂停

| 数据 | 位置 | 要点 |
| --- | --- | --- |
| 最近一条、短文本、历史 | Cloudflare D1 | 后来的上传会替换「最近一条」；云粘贴读当前文字。 |
| 图片、文件、长文本附件 | Cloudflare R2 | 桶保持私有；网页取回需登录。 |
| Bark 通知 | Bark 服务 | 默认不带正文；图片链接含站点地址和记录标识。 |

云复制只上传系统剪贴板中的文字；选区仅用于本机提示，不会作为上传内容。

默认保留时间为 `0`（不按时间清理），自动把活跃历史裁剪向 `1000` 条；收藏等受保护记录可能豁免。清理约每 20 分钟一轮，回收站通常保留 30 天。网页「设置 / 维护」可改成例如 7 天（`10080` 分钟）。

容量以 Cloudflare 当前免费额度为准：[Workers](https://developers.cloudflare.com/workers/platform/limits/) 10 万请求/天，[D1](https://developers.cloudflare.com/d1/platform/limits/) 单库 500 MB，[R2](https://developers.cloudflare.com/r2/pricing/) 每月 10 GB-month。配额和实际计费以控制台为准。

**临时不想同步：** 先关闭电脑「上传」或「剪贴板同步」；不确定时直接退出 SyncClipboard，再复制。已上传或已推送的内容不会自动撤回。

**换用户名：** 暂停电脑同步 → `npx wrangler secret put USERNAME --config wrangler.local.toml` → 更新电脑账号和元书 `syncUser` → 网页重新登录。密码泄漏时再轮换 `PASSWORD` 和 `syncPass`。Bark key 与同步账号无关。

## 6. 快速排障

| 现象 | 检查 |
| --- | --- |
| `401` / `500` | 地址、账号密码、两个必需 Secret；有无多余空格或误填 `/ui`。 |
| `429` | 停掉仍用旧密码重试的设备，默认等约 15 分钟。 |
| `413` / `1027` / `503` | 单次文件过大 / Workers 日请求超限 / D1 配额；分别查对应控制台用量。 |
| 云复制提示“系统剪贴板没有可读文字” | 先在宿主应用完整复制，并检查元书键盘「允许完全访问」和脚本「允许访问剪贴板」。 |
| 云复制提示“回读不一致” | 可能另一台设备同时上传；停止并发，重新完整复制后再运行一次。 |
| 云粘贴说“最新内容不是文字” | 最近一条是图片或文件；去 Bark 链接或 `/ui/` 历史找旧文字。 |
| 收不到 Bark，但文字已同步 | 检查通知权限、专注模式、`BARK_URLS` 和电脑是否上传成功。 |
| 本地正常、外网失败 | 在设备浏览器分别打开 Worker 地址；先排除域名、网络或公开路由问题。 |

真实地址、凭据、Bark key 和完整日志不要发到公开 Issue。
