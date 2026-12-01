# 元宝文件床 / 图床

基于腾讯元宝匿名账号 + COS 预签名上传接口的文件/图片托管服务。
每次上传随机取一个匿名账号，账号失效自动新建。

## 部署

```bash
# 依赖：Node.js 18+，系统需有 curl 和 bash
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
|---|---|---|
| `port` | 监听端口 | 8787 |
| `host` | 监听地址 | 0.0.0.0 |
| `baseUrl` | 对外访问地址（拼文件链接用） | http://127.0.0.1:8787 |
| `minPool` | 号池最少保持数量 | 3 |
| `maxPool` | 号池上限 | 100 |
| `maxSizeMB` | 单文件大小上限 | 50 |
| `maintainIntervalMs` | 定时维护间隔 | 1800000（30 分钟） |

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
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
├── server.mjs          主服务（入口）
├── signup_once.mjs     单次建号脚本
├── fetch-sdk.sh        下载 QIMEI SDK
├── config.json         本地配置（gitignore）
├── config.example.json 配置模板
├── lib/
│   ├── http.mjs        HTTP 客户端
│   ├── yuanbao.mjs     建号 / 上传 / 取回
│   ├── pool.mjs        号池管理
│   └── qimei2.mjs      QIMEI 沙箱
├── js/                 SDK 存放处（gitignore，用 fetch-sdk.sh 填充）
└── data/               运行时数据（gitignore）
    ├── pool.json       账号池
    └── files.json      文件索引
```

## 数据文件

- `data/pool.json` — 账号池（含 qimei / i3 / userId / token / expireAt）
- `data/files.json` — 文件索引（含 cosURL / resourceUrl / getAuthorization）

## 注意

- 账号有效期实测 30 天，但 `getAuthorization` 只有约 30 分钟；过期后走 cookie 回源路径
- 回源路径依赖账号的 token 仍有效，账号过期后老文件将无法取回
- 建议定期备份 `data/`
- `data/`、`config.json`、`js/` 已加入 `.gitignore`，含真实凭证不要提交
