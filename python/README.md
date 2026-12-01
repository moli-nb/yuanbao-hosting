# Python 版

## 部署

```bash
pip install requests
python3 server.py
```

## 配置

改 `server.py` 顶部 `CFG`：

```python
CFG = {'port': 8787, 'host': '0.0.0.0', 'baseUrl': '', 'minPool': 3, 'maxSizeMB': 50}
```

## 重要：账号池

Python 版**不能自动建号**（需执行 QIMEI SDK 的 JSVMP）。

用 Node 版建号后复制：

```bash
cd ..
./fetch-sdk.sh
node signup_once.mjs 0
node signup_once.mjs 1
cp data/pool.json python/data/
```

## 接口

`/upload`、`/f/<id>`、`/info/<id>`、`/accounts`、`/health`

## 性能

`http.server` 是单线程的，并发高时建议套 gunicorn（需把 `main()` 改成 WSGI 入口）。
