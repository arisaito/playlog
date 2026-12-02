// 見た目の確認用サーバー。保存するたびに作り直し、ブラウザを自動で更新する。
//   npm run dev            見本データで表示
//   npm run dev -- --live  実際のIssueで表示
//   npm run dev -- --no-open  ブラウザを自動で開かない
import { spawn, spawnSync } from 'node:child_process';
import { watch } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT) || 3000;
const WATCH = ['build.mjs', 'style.scss', 'public'];
const findFile = (path) => {
  if (path === '/style.css') return ['dist/style.css', 'text/css; charset=utf-8'];
  if (/^\/[\w-]+\.png$/.test(path)) return [`dist${path}`, 'image/png'];
  if (/^\/((page|posts)\/[\d-]+\/)?$/.test(path)) return [`dist${path}index.html`, 'text/html; charset=utf-8'];
};
// 開発中だけ差し込む(公開されるHTMLには入らない)
const RELOAD = `<script>new EventSource('/__reload').onmessage = () => location.reload();</script>`;

const args = process.argv.includes('--live') ? [] : ['--sample'];
const build = () => spawnSync(process.execPath, ['build.mjs', ...args], { stdio: 'inherit' }).status === 0;

const clients = new Set();
const server = createServer(async (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/__reload') {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-store' });
    res.write(': connected\n\n');
    clients.add(res);
    req.on('close', () => clients.delete(res));
    return;
  }
  const file = findFile(path);
  if (!file) return res.writeHead(404).end();
  try {
    let body = await readFile(file[0]);
    if (path.endsWith('/')) body = body.toString().replace('</body>', () => `${RELOAD}</body>`);
    res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-store' }).end(body);
  } catch (e) {
    if (e.code === 'ENOENT' && path !== '/') return res.writeHead(404).end();
    res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' }).end('ビルドに失敗しています。ターミナルを確認してください。');
  }
});

build();

let timer;
watch('.', (_event, name) => {
  if (!WATCH.includes(name)) return;
  clearTimeout(timer);
  timer = setTimeout(() => {
    if (build()) for (const c of clients) c.write('data: reload\n\n');
    else console.error('ビルドに失敗しました。直して保存するとやり直します。');
  }, 100);
});

server.on('error', (e) => {
  if (e.code !== 'EADDRINUSE') throw e;
  console.error(`ポート${PORT}は使用中です。PORT=3001 npm run dev のように変えてください。`);
  process.exit(1);
});
// 既定のブラウザで開く(開けなくても開発は続けられる)
const openBrowser = (url) => {
  const [cmd, ...args] =
    process.platform === 'darwin' ? ['open', url]
    : process.platform === 'win32' ? ['cmd', '/c', 'start', '', url]
    : ['xdg-open', url];
  spawn(cmd, args, { stdio: 'ignore', detached: true }).on('error', () => {}).unref();
};

server.listen(PORT, 'localhost', () => {
  const url = `http://localhost:${PORT}`;
  console.log(`${url} で表示中(Ctrl+Cで終了)`);
  if (!process.argv.includes('--no-open')) openBrowser(url);
});
