<?php
// 元宝文件床 —— PHP 版（需 curl 扩展）
// 账号池由 Node 版生成：node signup_once.mjs 0 && cp data/pool.json php/data/

const HOST = 'https://yuanbao.tencent.com';

$CFG = ['minPool' => 3, 'maxSizeMB' => 50, 'baseUrl' => ''];
$DIR = __DIR__ . '/data';
if (!is_dir($DIR)) mkdir($DIR, 0755, true);

function jload($name, $def = []) {
    global $DIR;
    $f = "$DIR/$name";
    return file_exists($f) ? (json_decode(file_get_contents($f), true) ?: $def) : $def;
}
function jsave($name, $d) {
    global $DIR;
    file_put_contents("$DIR/$name", json_encode($d, JSON_UNESCAPED_UNICODE | JSON_PRETTY_PRINT), LOCK_EX);
}

function devices() {
    static $d = null;
    if ($d === null) {
        $f = __DIR__ . '/../devices.json';
        $list = file_exists($f) ? json_decode(file_get_contents($f), true) : [];
        $d = $list ?: [['ua' => 'Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 Chrome/131.0.6778.135 Mobile Safari/537.36']];
    }
    return $d;
}

function pickAcc() {
    $pool = jload('pool.json');
    $now = time();
    $ok = array_values(array_filter($pool, fn($a) => ($a['expireAt'] ?? 0) > $now + 300));
    if (!$ok) throw new RuntimeException('号池为空或全过期，请先用 Node 版建号');
    $a = $ok[array_rand($ok)];
    foreach ($pool as &$x) if ($x['name'] === $a['name']) $x['used'] = ($x['used'] ?? 0) + 1;
    jsave('pool.json', $pool);
    return $a;
}

function findAcc($name) {
    foreach (jload('pool.json') as $a) if ($a['name'] === $name) return $a;
    return null;
}

function req($url, $method = 'GET', $headers = [], $body = null, $follow = 0) {
    $ch = curl_init($url);
    $h = [];
    foreach ($headers as $k => $v) $h[] = "$k: $v";
    curl_setopt_array($ch, [
        CURLOPT_CUSTOMREQUEST => $method, CURLOPT_HTTPHEADER => $h,
        CURLOPT_RETURNTRANSFER => true, CURLOPT_HEADER => true,
        CURLOPT_TIMEOUT => 60, CURLOPT_FOLLOWLOCATION => $follow > 0, CURLOPT_MAXREDIRS => $follow,
    ]);
    if ($body !== null) curl_setopt($ch, CURLOPT_POSTFIELDS, is_string($body) ? $body : json_encode($body));
    $r = curl_exec($ch);
    $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
    $hsz = (int)curl_getinfo($ch, CURLINFO_HEADER_SIZE);
    curl_close($ch);
    if ($r === false) throw new RuntimeException('curl 失败');
    return ['code' => $code, 'body' => substr($r, $hsz)];
}

function accHeaders($acc) {
    $ua = $acc['ua'] ?? devices()[0]['ua'];
    $ck = "_qimei_uuid42={$acc['qimei']}; hy_user={$acc['userId']}; hy_token={$acc['token']}; hy_source=web";
    return [
        'user-agent' => $ua, 'origin' => HOST, 'referer' => HOST . '/',
        'accept' => 'application/json, text/plain, */*', 'x-requested-with' => 'XMLHttpRequest',
        'x-device-id' => $acc['qimei'], 'x-hy93' => $acc['qimei'],
        'x-instance-id' => '5', 'x-platform' => 'Android', 'x-source' => 'web',
        'x-webversion' => '2.95.1', 'cookie' => $ck,
    ];
}

function uploadFile($acc, $name, $mime, $data) {
    $h = accHeaders($acc) + ['content-type' => 'application/json'];
    $r = req(HOST . '/api/resource/genUploadInfo', 'POST', $h,
        ['fileName' => $name, 'docFrom' => 'localDoc', 'docOpenId' => '', 'needAuth' => true]);
    if ($r['code'] !== 200) throw new RuntimeException("genUploadInfo {$r['code']}");
    $info = json_decode($r['body'], true);
    if (empty($info['cosURL'])) throw new RuntimeException('无 cosURL');
    $p = req($info['cosURL'], 'PUT', ['Authorization' => $info['putAuthorization'], 'content-type' => $mime], $data);
    if ($p['code'] !== 200) throw new RuntimeException("PUT {$p['code']}");
    return $info;
}

function fetchFile($acc, $meta) {
    if (!empty($meta['getAuthorization'])) {
        $r = req($meta['cosURL'], 'GET', ['Authorization' => $meta['getAuthorization']]);
        if ($r['code'] === 200) return $r;
    }
    if ($acc) {
        $ck = "_qimei_uuid42={$acc['qimei']}; hy_user={$acc['userId']}; hy_token={$acc['token']}; hy_source=web";
        $r = req($meta['resourceUrl'], 'GET', ['cookie' => $ck, 'accept' => '*/*'], null, 3);
        if ($r['code'] === 200) return $r;
    }
    throw new RuntimeException('文件不可用');
}

function out($code, $obj) {
    http_response_code($code);
    header('Content-Type: application/json; charset=utf-8');
    echo json_encode($obj, JSON_UNESCAPED_UNICODE);
    exit;
}

$path = parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/';
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';

try {
    if ($path === '/health') {
        $now = time();
        $pool = jload('pool.json');
        out(200, ['ok' => true, 'pool' => count(array_filter($pool, fn($a) => ($a['expireAt'] ?? 0) > $now + 300))]);
    }

    if ($path === '/accounts') {
        $now = time();
        $pool = jload('pool.json');
        out(200, ['total' => count($pool), 'valid' => count(array_filter($pool, fn($a) => ($a['expireAt'] ?? 0) > $now + 300)),
            'accounts' => array_map(fn($a) => ['name' => $a['name'], 'userId' => $a['userId'], 'daysLeft' => (int)round(($a['expireAt'] - $now) / 86400)], $pool)]);
    }

    if ($path === '/upload' && $method === 'POST') {
        if (empty($_FILES['file'])) out(400, ['ok' => false, 'error' => '缺少 file 字段']);
        $f = $_FILES['file'];
        if ($f['error'] !== UPLOAD_ERR_OK) out(400, ['ok' => false, 'error' => '上传错误']);
        if ($f['size'] > $CFG['maxSizeMB'] * 1048576) out(413, ['ok' => false, 'error' => '超过限制']);

        $acc = pickAcc();
        $info = uploadFile($acc, basename($f['name']), $f['type'] ?: 'application/octet-stream', file_get_contents($f['tmp_name']));

        $db = jload('files.json', ['files' => []]);
        $id = bin2hex(random_bytes(8));
        $db['files'][$id] = [
            'id' => $id, 'fileName' => basename($f['name']), 'contentType' => $f['type'],
            'size' => $f['size'], 'cosURL' => $info['cosURL'], 'resourceUrl' => $info['resourceUrl'],
            'resourceID' => $info['resourceID'], 'getAuthorization' => $info['getAuthorization'],
            'account' => $acc['name'], 'createdAt' => time(),
        ];
        jsave('files.json', $db);

        $base = $CFG['baseUrl'] ?: ((!empty($_SERVER['HTTPS']) ? 'https' : 'http') . '://' . $_SERVER['HTTP_HOST']);
        out(200, ['ok' => true, 'id' => $id, 'url' => "$base/f/$id", 'size' => $f['size']]);
    }

    if (preg_match('#^/f/([a-f0-9]+)$#', $path, $m)) {
        $meta = jload('files.json', ['files' => []])['files'][$m[1]] ?? null;
        if (!$meta) out(404, ['ok' => false, 'error' => 'not found']);
        $r = fetchFile(findAcc($meta['account']), $meta);
        header('Content-Type: ' . ($meta['contentType'] ?: 'application/octet-stream'));
        header('Content-Length: ' . strlen($r['body']));
        header('Cache-Control: public, max-age=3600');
        echo $r['body'];
        exit;
    }

    if (preg_match('#^/info/([a-f0-9]+)$#', $path, $m)) {
        $meta = jload('files.json', ['files' => []])['files'][$m[1]] ?? null;
        if (!$meta) out(404, ['ok' => false, 'error' => 'not found']);
        out(200, $meta);
    }

    out(404, ['ok' => false, 'error' => 'POST /upload | GET /f/<id>']);
} catch (Throwable $e) {
    out(500, ['ok' => false, 'error' => $e->getMessage()]);
}
