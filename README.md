<div align="center">

# A → B

**把任意图片 A 变成任意图片 B**

不生成、不贴图、不做风格迁移 —— 只把你的像素重新排布

[在线体验](https://obamify.cc.cd) · [原版](https://github.com/Spu7Nix/obamify) · [本 Fork](https://github.com/Geekline-tech/obamify)

</div>

![界面](docs/screenshot.png)

## 这是什么

输入两张图：**A** 是素材，**B** 是目标。算法把 A 切成 `128 × 128` 个像素，重新排列它们的位置，
让重排后的画面在颜色上看起来像 B —— 但每一个像素都还是 A 的像素，一块新的都没加。

所以放大看是 A 的纹理，缩小看是 B 的轮廓。移动过程中像素会像流体一样散开、翻涌、再聚合。

## 怎么用

1. 打开页面，点顶部 `new A -> B`
2. 左边选 A，右边选 B（都可以 `change A image` / `change B image` 换成任意图片）
3. 点 `start!` 等它算完，再点 `play transformation` 看变换

两张都是人脸时，把眼睛对齐效果最好 —— 中间的叠加预览就是给你对位用的。

画笔按钮（✏）是另一个玩法：在空白画布上随手涂，涂过的笔迹会被重排成 B，而且同一笔会保持粘连。

## 参数

| 参数 | 作用 |
|---|---|
| resolution | 切成多少个格子。越高保留越多细节，也越慢 |
| proximity importance | 像素为了像 B 愿意挪多远。调大 → 变换更含蓄；调小 → 更彻底 |
| algorithm | `genetic`（默认，快）；`optimal` 是数学最优解，但高分辨率下极慢 |

## 原理

**1. 求一个置换**

```
cost = Σ  ‖color(aᵢ) − color(b_π(i))‖² · w_π(i)   ← 颜色要像 B
        + ( ‖pos(aᵢ) − pos(π(i))‖² · proximity )²  ← 但不能跑太远
```

前半项让重排后像 B，后半项惩罚位移。两项拉扯的结果就是「就地打乱」，
这也是它动起来丝滑的原因 —— 没有大跨度飞行，只有局部翻搅。

**2. 群体动力学**

每个像素是一个粒子，同时受四种力：弹簧拉向目标位、邻域排斥（保持个人空间）、
速度对齐（flocking，让邻近粒子同向流动）、边界推力。目标吸引力按 `(t · 0.13)³` 增长，
所以前期混沌、后期收敛。

**3. Voronoi 渲染**

把每个粒子的 id 画进一张图，用 JFA（Jump Flood）求出每个像素最近的粒子，再按粒子颜色上色。
上万个点因此能无缝铺满画面，且随粒子移动连续变形，不会出现空洞或网格。

## 和原版的区别

原版叫 [obamify](https://github.com/Spu7Nix/obamify)，目标是「把一切变成奥巴马」。
**算法一行没改**，这个 fork 只做了：

| | 原版 | 本 fork |
|---|---|---|
| 默认目标 | 奥巴马 + 人脸权重图 | 红心 + 统一权重 |
| 文案 | obamify new image / obamification settings | `new A -> B` / `A -> B settings` |
| 首页 | 源码 + 作者网站 + 周边弹窗 | 原版仓库 + 本 fork |
| 部署 | 原作者 CI | 见下方 |
| 画笔 | 仅桌面版 | 网页版也可用 |

## 本地运行

```bash
rustup target add wasm32-unknown-unknown
cargo install --locked trunk
trunk build --release --public-url "/"
cd dist && python -m http.server 8000
```

需要支持 WebGL2 的浏览器。

<details>
<summary>Windows 上构建的三个坑</summary>

1. `--public-url "/"` 会被解析成绝对路径，导致 `<base href="c:/...">` 白屏 → 用 `--public-url ""`。
2. 没有 MSVC 链接器时宿主构建脚本会链接失败 → 用 GNU 宿主工具链：

   ```bash
   rustup toolchain install 1.85-x86_64-pc-windows-gnu
   rustup target add wasm32-unknown-unknown --toolchain 1.85-x86_64-pc-windows-gnu
   mv rust-toolchain rust-toolchain.off
   PATH="/path/to/mingw64/bin:$PATH" RUSTUP_TOOLCHAIN=1.85-x86_64-pc-windows-gnu \
     trunk build --release --public-url ""
   mv rust-toolchain.off rust-toolchain
   ```
3. `Trunk.toml` 里 `filehash = false`。trunk 0.22 给 `.js` 和 `_bg.wasm` 算的 hash 不一致，
   而 `worker.js` 靠 `scriptName.replace(".js","_bg.wasm")` 推 wasm 名字，带 hash 会 404。

</details>

## 部署到 Cloudflare

`deploy/` 里是 Workers + Pages 的配置。Pages 的构建参数：

| 项 | 值 |
|---|---|
| 框架预设 | 无 |
| 构建命令 | 见 `deploy/README.md` |
| 构建输出目录 | `dist` |

也可以本地直传：

```bash
cd deploy && npm install && npm run deploy:pages
```

## 致谢

算法与原始实现：[@Spu7Nix](https://github.com/Spu7Nix) · [obamify](https://github.com/Spu7Nix/obamify)

沿用原版 [LICENSE](LICENSE)。
