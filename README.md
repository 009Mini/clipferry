# ClipFerry｜剪贴渡

**不同网，也能接着粘。**

Windows / Mac / iPhone / iPad 跨网共享剪贴板。电脑用 SyncClipboard，手机和平板用元书双向收发，不用快捷指令。服务端跑在 Cloudflare Workers，Bark 提醒可选。

![四端共用一个云端剪贴板](docs/images/architecture.svg)

## 为什么值得用

- **跨网络**：四端通过 HTTPS 连接，不要求在同一 Wi-Fi。
- **手机端够直接**：iPhone/iPad 切到元书，按「云粘贴」取文字；「云复制」发送完整系统剪贴板，并回读核验。
- **四端双向**：Windows、Mac 自动同步；iPhone、iPad 主动收发。Bark 只负责提醒。
- **不换输入法**：小狼毫、鼠须管和元书都能保留，同步逻辑不绑定 Rime 配置。
- **数据自持**：Worker、D1、R2 都在自己的 Cloudflare 账号；R2 桶保持私有。
- **图片有去处**：电脑上传图片或文件后，点 Bark 通知直达需要登录的网页，不再只传文字。

> [!WARNING]
> 这是单信任空间，不是端到端加密产品。知道同步账号的人可访问该实例；不要同步密码、验证码或客户资料。

## 三步开始

1. **部署**：创建 D1 与私有 R2，设置 `USERNAME` / `PASSWORD`，部署 Worker。→ [快速部署](docs/tutorial.md#1-部署-cloudflare)
2. **接入电脑**：官方 SyncClipboard 客户端；Windows 用 `/win`，Mac 用 `/mac`。→ [电脑设置](docs/tutorial.md#2-windows-与-mac)
3. **接入手机**：元书设置 3 个变量，导入 2 个脚本。→ [iPhone / iPad](docs/tutorial.md#3-iphone--ipad)

## 支持范围

| 端 | 传文字 | 传图片/文件 |
| --- | --- | --- |
| Windows / Mac | 自动上传、下载 | 可上传；网页查看或下载 |
| iPhone / iPad | 元书云复制 / 云粘贴 | 点 Bark 通知进网页查看 |

没有快捷指令；iOS 普通「粘贴」不会自动读取云端。完整说明见[图文教程](docs/tutorial.md)。

## 开发与验证

需要 Node.js `22.19+`：

```bash
npm ci
cp .dev.vars.example .dev.vars
npx wrangler d1 execute DB --local --file=./schema.sql
npx wrangler dev --local --test-scheduled --ip 127.0.0.1 --port 8787
```

保持本地 Worker 运行，在另一个终端执行 `npm run check` 和 `npm test`。公开仓库只运行无云权限的 Quality 检查。

<details>
<summary>高级配置</summary>

运行时设置写入私有的 `wrangler.local.toml`；账号、密码和 Bark 地址应使用 Cloudflare Secrets。

| 配置 | 默认 | 作用 |
| --- | --- | --- |
| `UI_ENABLED` | `true` | 是否提供 `/ui/`；关闭后 Bark 的图片/文件通知不带网页链接。 |
| `ENFORCE_STRONG_CREDENTIALS` | `false` | 阻止默认或过短凭据；正式部署建议开启。 |
| `MAX_SAVED_HISTORY_COUNT` | `1000` | 活跃历史的自动裁剪目标；`0` 不限制条数。 |
| `HISTORY_RETENTION_MINUTES` | `0` | 历史保留时间（分钟）；`0` 不按时间过期。 |
| `MAX_REQUEST_BODY_BYTES` | `50331648` | 单次请求体上限，默认 48 MiB。 |
| `AUTH_RATE_LIMIT_WINDOW_MS` | `900000` | 认证失败统计窗口。 |
| `AUTH_RATE_LIMIT_MAX_FAILURES` | `10` | 窗口内失败阈值。 |
| `AUTH_RATE_LIMIT_BLOCK_MS` | `900000` | 触发限速后的封禁时间。 |
| `AUTH_RATE_LIMIT_BURST_WARN` | `50` | 全局认证失败告警阈值。 |
| `D1_DATABASE_ID` | 未设置 | 私有 CI 可固定已有 D1 库。 |
| `D1_BOOTSTRAP` | `true` | 私有 CI 是否自动新建 D1。 |

</details>

## 许可证

这是基于 [SyncClipboardCfServer](https://github.com/leeefun/SyncClipboardCfServer) 的独立下游整理版，不是官方服务。桌面端来自 [Jeric-X/SyncClipboard](https://github.com/Jeric-X/SyncClipboard)，项目保留 MIT 许可与上游版权声明，见 [LICENSE](LICENSE)。
