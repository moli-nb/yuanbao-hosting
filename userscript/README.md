# 油猴脚本版

在元宝网页里直接上传文件/图片，不需要部署服务端。

## 安装

1. 浏览器装 Tampermonkey / Violentmonkey / Via 的脚本功能
2. 新建脚本，粘贴 `yuanbao-upload.user.js` 全部内容
3. 打开 https://yuanbao.tencent.com/ ，右下角出现「上传」按钮

## 用法

| 操作 | 说明 |
|---|---|
| 点「上传」 | 展开面板 |
| 再点一次 | 收起面板 |
| 点面板外区域 | 自动收起 |
| 拖「上传」按钮 | 移动位置（自动记住） |
| 拖 面板标题栏 | 移动面板位置 |

面板会跟随按钮：优先出现在按钮上方，空间不够就放下方，并自动夹紧在屏幕内。

## Cookie 处理

**不需要手动填任何东西。**

脚本用同源 `fetch`（`credentials: 'include'`），浏览器会自动带上所有 cookie，
包括 HttpOnly 的 `hy_token`。

脚本只用 `document.cookie` 读 `_qimei_uuid42` 作为 `x-device-id` / `x-hy93`。

## 请求头

`genUploadInfo` 实测**不需要 uskey**，只要 cookie + 基础头：

```
content-type, origin, referer, accept, x-requested-with,
x-device-id, x-hy93, x-instance-id, x-platform, x-source, x-webversion
```

PUT 到 COS 只需要 `Authorization`。

## 权限

只需要 `GM_setValue` / `GM_getValue`（记住位置），不需要 `GM_xmlhttpRequest`。

## 已知限制

| 限制 | 原因 |
|---|---|
| 链接 30 分钟后失效 | COS 签名 `getAuthorization` 有时效 |
| 返回的是 resourceUrl | 需登录态才能访问，不是公开直链 |
| 必须已登录元宝 | 登录态来自浏览器 cookie |

## 与其它版本的区别

| 版本 | 建号 | 需要服务端 |
|---|---|---|
| 油猴脚本 | 用网页现有登录态 | 否 |
| Node 版 | 自动建号 | 是 |
| Web 版 | 自动建号 | 是 |
| HTML 版 | 用现有 cookie | 否（但 CORS 受限） |
