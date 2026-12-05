# 部署：Cloudflare Workers + Pages

站点是纯静态产物（`../dist`），Worker 负责托管静态资源并额外提供 `/api/*`。

```
wrangler.toml        Workers 配置：静态资源 + /api
worker/index.js      边缘 Worker
static/_headers      Pages 的缓存/安全头（构建时拷进 dist）
scripts/build.sh     一键构建
```

## 1. Cloudflare Pages 构建参数

在 Pages 项目的「构建配置」里填：

| 项 | 值 |
|---|---|
| 框架预设 | 无 |
| 构建命令 | 下面那一行 |
| 构建输出目录 | `dist` |
| 根目录 | 留空 |

```
curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh -s -- -y --profile minimal --default-toolchain 1.85 && . "$HOME/.cargo/env" && rustup target add wasm32-unknown-unknown && curl -sSL https://github.com/thedodd/trunk/releases/latest/download/trunk-x86_64-unknown-linux-gnu.tar.gz | tar -xzf- && ./trunk build --release --public-url "/"
```

Linux 构建机上传 `--public-url "/"` 是对的（Windows 上才需要 `""`，见根目录 README）。

首次构建要编译 400+ crate，10–20 分钟；Pages 免费版单次上限 20 分钟，有超时风险，之后有缓存会快很多。
实在超时就把 `dist/` 提交进仓库，构建命令留空、输出目录填 `dist`。

## 2. 本地构建

```bash
npm install
npm run build          # 内部调用 trunk build --release --public-url ""
```

需要 Rust + `wasm32-unknown-unknown` + trunk：

```bash
rustup target add wasm32-unknown-unknown
cargo install --locked trunk
```

Windows 上如果没有 MSVC 链接器，见根目录 `README.md` 的「Windows 上构建的两个坑」。

产物：`../dist/`（`index.html` / `obamify.js` / `obamify_bg.wasm` ≈ 9.4MB / `worker.js`）

## 3. 本地预览

```bash
npx wrangler dev          # http://localhost:8787
```

## 4A. 部署到 Workers（推荐，站点 + API 一次搞定）

```bash
npx wrangler login
npm run deploy
```

`wrangler.toml` 中 `[assets]` 指向 `../dist`，`run_worker_first = ["/api/*"]`：
`/api/*` 走 Worker，其余请求直接命中边缘静态资源。

绑自定义域名：Dashboard → Workers & Pages → `a2b` → Settings → Domains & Routes。

## 4B. 部署到 Pages（纯静态）

```bash
npm run deploy:pages
```

Pages 会读取 `dist/_headers`。Pages 方式没有 `/api/*`。

## 5. 可选：开启分享 API（KV）

```bash
npx wrangler kv namespace create SHARES
```

把返回的 `id` 填进 `wrangler.toml` 的 `[[kv_namespaces]]` 并取消注释，重新 `npm run deploy`。

| 方法 | 路径 | 说明 |
|---|---|---|
| GET | `/api/health` | 健康检查，`storage` 表示 KV 是否就绪 |
| POST | `/api/share` | 提交 JSON（≤2MB），返回 `{ id, url }`，保留 90 天 |
| GET | `/api/share/:id` | 取回 |
| GET | `/api/shares` | 最近 50 条 id |

未配置 KV 时这些接口返回 503，站点本身不受影响。

## 6. 缓存策略

| 资源 | Cache-Control |
|---|---|
| `obamify_bg.wasm` / `obamify.js` / `worker.js` | `max-age=600, stale-while-revalidate=604800` |
| `index.html` | `max-age=0, must-revalidate` |
| `assets/*` | `max-age=604800` |

文件名不带内容 hash（`filehash = false`，原因见根目录 README），所以不设 `immutable`；
更新后 10 分钟内生效，期间用 stale-while-revalidate 保证不阻塞。

## 7. 说明

- 首次加载要下 ~9.4MB wasm，Cloudflare 边缘会 brotli 压缩（实际传输约 2.5–3MB）。
- 运行需要 WebGL2。
- 预设存在浏览器 localStorage，与后端无关。
