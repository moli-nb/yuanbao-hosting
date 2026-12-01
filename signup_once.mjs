// 单次建号（独立进程调用，避免 vm context 累积导致 OOM）
// 用法：node signup_once.mjs [profileIndex]
import { signupAnon } from './lib/yuanbao.mjs';

const idx = process.argv[2] != null ? Number(process.argv[2]) : undefined;

signupAnon(idx)
  .then(a => {
    console.log(JSON.stringify({
      ok: true,
      name: a.name,
      userId: a.userId,
      profile: a.profile,
      tokenLen: a.token.length,
      expireAt: a.expireAt,
    }));
  })
  .catch(e => {
    console.log(JSON.stringify({ ok: false, err: e.message }));
    process.exitCode = 1;
  });
