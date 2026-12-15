import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// 读取项目根目录的 .env（没有就跳过）
try {
  process.loadEnvFile(path.join(root, '.env'));
} catch {}

const env = process.env;
const num = (v, d) => (v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : d);
const requestedPort = env.PORT?.trim();
const port = requestedPort ? Number(requestedPort) : 3000;
if (!Number.isInteger(port) || port < 0 || port > 65535) {
  throw new Error('PORT 需要填 0 至 65535 的整数');
}

export const config = {
  root,
  publicDir: path.join(root, 'public'),
  dataDir: path.resolve(root, env.DATA_DIR || 'data'),
  port,
  autoPort: !requestedPort && env.NODE_ENV !== 'production',
  host: env.HOST || '127.0.0.1',
  siteName: env.SITE_NAME || '我的网站',
  // 对外访问地址，如 https://example.com。留空时按请求的 Host 推断。
  siteUrl: (env.SITE_URL || '').replace(/\/+$/, ''),
  // 部署在反向代理后面时设为 1，才会读取 X-Forwarded-* 头
  trustProxy: env.TRUST_PROXY === '1' || env.TRUST_PROXY === 'true',
  tzOffsetHours: num(env.TZ_OFFSET_HOURS, 8),

  // 示例用的限制。所有“最多多少”都放在这里，前后端共用一份
  noteMax: 200,
};
