# 纯 HTML 版（实验）

## 这是什么

单个 HTML 文件，**浏览器直接请求元宝接口**，不经任何服务端。

## 用法

只需要粘贴一段 cookie，页面自动识别所需字段：

1. 在 `yuanbao.tencent.com` 页面按 F12 打开开发者工具
2. 从 Application → Cookies，或任意一次请求的请求头里复制：
   ```
   _qimei_uuid42=1ac...; hy_user=a_did_...; hy_token=8tE8...; hy_source=web
   ```
3. 粘贴进输入框，页面会自动检测缺了哪个字段
4. 选文件 → 点上传

支持 `a=1; b=2` 和换行分隔两种格式，多余的 cookie 会自动忽略。

## 只需三个 cookie

| cookie | 说明 |
|---|---|
| `_qimei_uuid42` | 设备标识，同时用作 `x-device-id` / `x-hy93` |
| `hy_user` | 用户 ID |
| `hy_token` | 登录凭证（**HttpOnly**，需从抓包或开发者工具复制） |

`hy_source=web` 取回文件时才需要，上传可以不带。

## 不需要 uskey

`genUploadInfo` 实测**不校验** `x-uskey` / `x-bus-params-md5` / `x-timestamp`，
只要 cookie + 基础头就能拿到 cosURL。所以这个版本不需要手动填签名。

## 为什么仍是实验性质

| 限制 | 原因 |
|---|---|
| hy_token 拿不到 | HttpOnly，`document.cookie` 读不到，必须手工复制 |
| CORS 受限 | 跨域请求元宝接口会被拦截，建议在元宝页面控制台运行 |
| 直链需签名 | COS 直链要 `getAuthorization`，30 分钟后失效 |

## 结论

用来验证「浏览器直连」可行性，**不建议生产使用**。
需要稳定服务请用 Node 版或 Web 版。
