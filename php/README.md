# PHP 版

## 部署（宝塔）

1. 把 `php/` 目录内容上传到网站根目录
2. PHP 7.4+，需启用 `curl` 扩展
3. 目录权限：`data/` 可写（755）
4. 访问 `https://你的域名/health` 验证

## 重要：先准备账号池

PHP 无法运行 QIMEI SDK（JSVMP 虚拟机保护），**不能自动建号**。

用 Node 版先建号：

```bash
cd ..
./fetch-sdk.sh
node signup_once.mjs 0
node signup_once.mjs 1
cp data/pool.json php/data/
```

号池 30 天有效，建议一次建 5~10 个。

## 配置

改 `index.php` 顶部：

```php
$CFG = ['minPool' => 3, 'maxSizeMB' => 50, 'baseUrl' => ''];
```

`baseUrl` 留空会自动取当前域名。

## 接口

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/upload` | 上传（字段名必须是 `file`） |
| GET | `/f/<id>` | 取回文件 |
| GET | `/info/<id>` | 文件信息 |
| GET | `/accounts` | 号池状态 |
| GET | `/health` | 健康检查 |

## Nginx 伪静态

```nginx
location / {
    try_files $uri $uri/ /index.php?$query_string;
}
```

## 限制

- 不支持自动建号，号池需手动维护
- 号池用尽时报错 `号池为空或全过期`
