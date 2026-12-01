# 油猴脚本版

在元宝网页里直接上传文件/图片，不需要部署服务端。

## 安装

1. 浏览器装 Tampermonkey / Violentmonkey / Via 的脚本功能
2. 新建脚本，粘贴 `yuanbao-upload.user.js` 全部内容
3. 打开 https://yuanbao.tencent.com/ ，右下角会出现 📁 悬浮按钮

## 用法

| 操作 | 说明 |
|---|---|
| 点 📁 | 展开/收起面板 |
| 拖 📁 | 移动按钮位置（自动记住） |
| 拖 面板标题栏 | 移动面板位置 |
| 点 ✕ | 收起面板 |

## Cookie 处理

脚本自动读取 `document.cookie`，能拿到：

- `_qimei_uuid42`（设备标识）
- `hy_user`（用户 ID）

**`hy_token` 是 HttpOnly，JS 读不到**，所以：

- 首次使用时面板提示「缺少 hy_token，请手动粘贴」
- 从开发者工具 Application → Cookies，或抓包请求头里复制
- 填一次存进 `GM_setValue`，下次自动带上
- 过期了重新粘贴即可

## 请求头

`genUploadInfo` 实测**不需要 uskey**，只要 cookie + 基础头：

```
content-type, origin, referer, accept, x-requested-with,
x-device-id, x-hy93, x-instance-id, x-platform, x-source, x-webversion,
cookie
```

PUT 到 COS 只需要 `Authorization`。

## 权限说明

用 `GM_xmlhttpRequest` 跨域，需要这些 `@connect`：

- `yuanbao.tencent.com` — 申请上传信息
- `userassets-up.yuanbao.tencent.com` — 上传目标
- `hunyuan-prod-1258344703.cos.ap-guangzhou.myqcloud.com` — 下载

## 已知限制

| 限制 | 原因 |
|---|---|
| hy_token 要手动填 | HttpOnly cookie，JS 无法读取 |
| 链接 30 分钟后失效 | COS 签名 `getAuthorization` 有时效 |
| 返回的是 resourceUrl | 需登录态才能访问，不是公开直链 |

## 与其它版本的区别

| 版本 | 建号 | 需要服务端 |
|---|---|---|
| 油猴脚本 | 用网页现有登录态 | 否 |
| Node 版 | 自动建号 | 是 |
| Web 版 | 自动建号 | 是 |
| HTML 版 | 用现有 cookie | 否（但 CORS 受限） |

油猴脚本比 HTML 版强在：**GM_xmlhttpRequest 绕过 CORS**，所以能直接在元宝页面用。
