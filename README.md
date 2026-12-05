# A → B

把任意图片 **A** 变成任意图片 **B**。

- 原版：[Spu7Nix/obamify](https://github.com/Spu7Nix/obamify)
- 本 fork：[Geekline-tech/obamify](https://github.com/Geekline-tech/obamify)

算法完全来自原版，**未做任何修改**。本 fork 只把「万物变奥巴马」改成通用的 A → B，
并补上 Cloudflare Workers / Pages 的部署方案。

![example](example.gif)

## 怎么用

页面顶部是控制条：播放/倒放变换、保存 GIF、切换预设，以及 `new A -> B` 新建一次变换。

在 `A -> B settings` 窗口里：

- **左边是 A**（源图），右边是 **B**（目标图），中间是叠加预览和箭头。
- 两张图都可以 `change A image` / `change B image` 换成任意图片。
- 各自都有 zoom / x-off. / y-off. 裁剪控制。两张都是人脸时，把眼睛对齐效果最好。
- `advanced settings` 里有：

| 设置 | 说明 |
|---|---|
| resolution | 切成多少个格子。越高保留越多高频细节，也越慢 |
| proximity importance | 算法为了让画面像 B 而愿意把像素挪多远。调大 = 变换越不明显 |
| algorithm | `optimal` 是数学最优解但极慢；`genetic` 是默认的交换下降 |

## 它到底做了什么

不是生成、不是贴图、不是风格迁移。它**只做一件事：把 A 的像素重新排布**。

1. A 和 B 都缩到 `S × S`（默认 128×128），一个像素 = 一个粒子。
2. 求一个置换 `π`，最小化

   ```
   cost = Σ  ‖color(a_i) − color(b_π(i))‖² · w_π(i)
              + ( ‖pos(a_i) − pos(π(i))‖² · proximity )²
   ```

   前半项让重排后的画面在颜色上像 B，后半项惩罚粒子跑太远——
   所以像素只会「就地打乱」，这正是动起来丝滑的原因。
   求解器：小尺寸用匈牙利算法（最优），默认用遗传 / 交换下降。
3. 每个粒子用弹簧 + 邻域排斥 + 速度对齐（flocking）飞向目标，
   `dst_force` 按 `(t · 0.13)³` 逐渐增大，前期混沌、后期收敛。
4. 渲染用 Voronoi：把每个粒子 id 画进一张图 → JFA（Jump Flood）求最近粒子 → 按粒子颜色上色。
   所以上万个点能无缝铺满画面，且随粒子移动连续变形。

## 相对原版改了什么

| 项 | 原版 | 本 fork |
|---|---|---|
| 默认目标 B | 奥巴马（带人脸权重图） | 红心，权重统一 |
| 界面文案 | `obamify new image` / `obamification settings` | `new A -> B` / `A -> B settings` / `change A image` / `change B image` |
| 页面标题 / OG / PWA 名 | obamify | A → B |
| 首页图标 | 源码 + 作者网站 | 原版仓库 + 本 fork |
| 周边促销弹窗 | 有 | 移除 |
| 部署 | GitHub Actions + Pages | 见下方 |

## 构建

```bash
rustup target add wasm32-unknown-unknown
cargo install --locked trunk
trunk build --release --public-url ""
```

产物在 `dist/`：`index.html`、`obamify.js`、`obamify_bg.wasm`（约 9.4MB）、`worker.js`。

### Windows 上构建的三个坑

1. **`--public-url "/"` 会被解析成绝对路径**，导致 `<base href="c:/.../">` 白屏。用 `--public-url ""`。
2. **没有 MSVC 链接器**时（只装了 LLVM / MinGW），宿主构建脚本会链接失败。
   改用 GNU 宿主工具链即可，wasm 产物完全一致：

   ```bash
   rustup toolchain install 1.85-x86_64-pc-windows-gnu
   rustup target add wasm32-unknown-unknown --toolchain 1.85-x86_64-pc-windows-gnu
   mv rust-toolchain rust-toolchain.off
   PATH="/path/to/mingw64/bin:$PATH" RUSTUP_TOOLCHAIN=1.85-x86_64-pc-windows-gnu \
     trunk build --release --public-url ""
   mv rust-toolchain.off rust-toolchain
   ```

3. **`filehash` 已设为 `false`**（见 `Trunk.toml`）。trunk 0.22 给 `.js` 和 `_bg.wasm` 算的 hash 不一致，
   而 `worker.js` 靠 `scriptName.replace(".js","_bg.wasm")` 推 wasm 名字，带 hash 会 404。

## 部署到 Cloudflare

纯静态产物，Worker 负责托管并额外提供 `/api/*`：

```bash
cd deploy && npm install && npm run deploy   # Workers + 静态资源
npm run deploy:pages                         # 或走 Pages
```

详见 `deploy/README.md`。

## 许可

沿用原版 [LICENSE](LICENSE)。算法与原始实现版权归 [Spu7Nix](https://github.com/Spu7Nix) 所有。
