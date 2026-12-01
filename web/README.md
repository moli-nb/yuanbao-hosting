# Web 版（带界面）

## 特点

- Material Design 3 风格界面
- 拖拽上传、粘贴图片上传
- 缩略图预览、一键复制链接
- 本地记录最近 20 次上传

## 部署

```bash
cd ..
./fetch-sdk.sh      # 首次需下载 SDK
cd web
node server.mjs
```

访问 `http://127.0.0.1:8788`

## 环境变量

| 变量 | 默认 | 说明 |
|---|---|---|
| `PORT` | 8788 | 监听端口 |
| `HOST` | 0.0.0.0 | 监听地址 |
| `BASE_URL` | 空（自动） | 对外域名 |
| `MIN_POOL` | 3 | 号池下限 |
| `MAX_SIZE_MB` | 50 | 单文件上限 |

## 反向代理

```nginx
server {
    listen 443 ssl;
    server_name files.example.com;

    location / {
        proxy_pass http://127.0.0.1:8788;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        client_max_body_size 50M;
        proxy_read_timeout 120s;
    }
}
```

`client_max_body_size` 要和 `MAX_SIZE_MB` 一致。

## 目录

```
web/
├── server.mjs          服务端
├── public/index.html   前端页面（单文件）
└── data/               运行时数据
```
