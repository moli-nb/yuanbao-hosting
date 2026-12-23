# 元宝文件床 / 图床

> **本项目已归档（Archived）**
>
> 本项目已于 2026-12-24 归档，不再进行主动维护。仓库内容保留供参考，但不会接受新的 Issue、PR 或功能更新。

基于腾讯元宝匿名账号 + COS 预签名上传接口的文件/图片托管服务。每次上传随机取一个匿名账号，账号失效自动新建。

## 归档说明

- **归档日期**：2026-12-24
- **归档原因**：不再维护
- **替代方案**：暂无

## 版本

本项目提供四种实现，功能相同，按需选用：

| 版本 | 目录 | 建号 | 界面 | 适用场景 |
|------|------|------|------|----------|
| **Node 版** | 根目录 | ✅ 自动 | 无 | 生产主力，功能最全 |
| **Web 版** | `web/` | ✅ 自动 | MD3 界面 | 需要可视化上传 |
| **油猴脚本** | `userscript/` | 用网页登录态 | 悬浮面板 | 免部署，直接在元宝页面用 |
| **纯 HTML 版** | `html/` | 用现有 cookie | 单页 | 实验验证 |

只有 Node / Web 版能自动建号（需要执行 QIMEI 的 JSVMP 虚拟机）。油猴脚本和 HTML 版复用网页已有的登录态，无需建号。

## 部署

依赖：Node.js 18+，系统需有 `curl` 和 `bash`

```bash
git clone https://github.com/moli-nb/yuanbao-hosting.git
cd yuanbao-hosting

./fetch-sdk.sh                      # 下载 QIMEI SDK（必需，不进仓库）
cp config.example.json config.json  # 按需修改
node server.mjs
```

### systemd 服务示例

```ini
[Unit]
Description=Yuanbao Hosting
After=network.target

[Service]
Type=simple
WorkingDirectory=/opt/yuanbao
ExecStart=/usr/bin/node --max-old-space-size=128 server.mjs
Restart=always
RestartSec=5
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

## 配置

| 字段 | 说明 | 默认 |
|------|------|------|
| `port` | 监听端口 | 8787 |
| `host` | 监听地址 | 127.0.0.1 |
| `baseUrl` | 对外访问地址（拼文件链接用） | http://127.0.0.1:8787 |
| `minPool` | 号池最少保持数量 | 3 |
| `maxPool` | 号池上限 | 100 |
| `maxSizeMB` | 单文件大小上限 | 50 |
| `maintainIntervalMs` | 定时维护间隔 | 1800000（30 分钟） |

`host` 默认 `127.0.0.1` 只监听本机。要对外提供服务，改成 `0.0.0.0` 或指定网卡地址，并配好防火墙。

## 接口

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/upload` | multipart 上传，字段名任意（取第一个带 filename 的） |
| GET | `/f/<id>` | 取回文件（回源代理） |
| GET | `/info/<id>` | 文件元信息 |
| POST | `/signup` | 手动建一个账号 |
| GET | `/accounts` | 号池状态 |
| GET | `/health` | 健康检查 |

上传返回：

```json
{"ok":true,"id":"974089e3a4aeb123","url":"http://host/f/974089e3a4aeb123","size":17}
```

## 实测的最小必需请求头

### 建号 `POST /api/anon/login`

```
user-agent, origin, referer, x-source, x-device-id, x-hy93,
x-uskey, x-bus-params-md5, x-timestamp, content-type
```

- `cookie` **可以完全不带**（空 cookie 也能建号，token 略短）
- `x-source` 必须存在且非空（`web`/`pc`/`mobile` 可用，`app` 拿不到 token）
- `device_type` 必须是 `6`
- 可省：`x-instance-id`、`x-platform`、`x-webversion`、`accept`、`x-requested-with`

### 上传 `POST /api/resource/genUploadInfo`

```
user-agent, origin, referer, accept, x-requested-with,
x-device-id, x-hy93, x-instance-id, x-platform, x-source, x-webversion,
cookie(hy_user + hy_token), content-type
```

缺任一项都会 401 `20000 未知错误`。

**注意：这个接口不校验 uskey**，只要 cookie + 基础头就能拿到 cosURL。

### PUT 到 COS

只需要 `Authorization: <putAuthorization>`，其他头都可省。

### 取回

两条路径：

1. **签名直取**：`GET <cosURL>` + `Authorization: <getAuthorization>`，签名约 30 分钟有效
2. **cookie 回源**：`GET <resourceUrl>` + `cookie: _qimei_uuid42 + hy_user + hy_token + hy_source=web`，跟随 303 跳转

路径 2 里 **`hy_source=web` 是必需的**，少了就 401。

## 目录结构

```
.
├── server.mjs          主服务（入口，12 行）
├── signup_once.mjs     单次建号脚本
├── fetch-sdk.sh        下载 QIMEI SDK
├── devices.json        86 条设备指纹（各语言共用）
├── config.example.json 配置模板
├── config.json         本地配置（gitignore）
├── lib/
│   ├── app.mjs         共享 HTTP 服务逻辑
│   ├── yuanbao.mjs     建号 / 上传 / 取回
│   ├── pool.mjs        号池管理
│   ├── qimei2.mjs      QIMEI 沙箱
│   ├── devices.mjs     读取 devices.json
│   └── http.mjs        HTTP 客户端 + multipart
├── web/                Web 版（MD3 界面）
├── userscript/         油猴脚本
├── html/               纯 HTML 实验版
├── scripts/            设备库生成器
├── js/                 SDK 存放处（gitignore）
└── data/               运行时数据（gitignore）
```

## 数据文件

- `data/pool.json` — 账号池（含 qimei / i3 / userId / token / expireAt）
- `data/files.json` — 文件索引（含 cosURL / resourceUrl / getAuthorization）

## 设备指纹

`devices.json` 有 86 条真实机型（小米/红米、华为/荣耀、OPPO/realme/一加、vivo/iQOO、三星、谷歌、魅族等 18 个品牌）。

想扩充就改 `scripts/gen-devices.mjs` 里的 `RAW` 表，然后：

```bash
node scripts/gen-devices.mjs
```

## 注意

- 账号有效期实测 30 天，但 `getAuthorization` 只有约 30 分钟；过期后走 cookie 回源路径
- 回源路径依赖账号的 token 仍有效，账号过期后老文件将无法取回
- 建议定期备份 `data/`
- `data/`、`config.json`、`js/` 已加入 `.gitignore`，含真实凭证不要提交