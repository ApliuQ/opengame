# OpenGame 小游戏合集

用 [OpenGame](https://github.com/nexu-io/opengame) 的 Game Studio 工作流（MCP：创建 → 写文件 → 校验 → 自动试玩 → 封面 → 元数据 → 就绪）制作的 5 款原创竖屏小游戏。
同一份 Canvas 代码一次构建，同时输出 **Web/H5、微信小游戏、抖音小游戏、单文件试玩广告（TikTok / Pangle 等）** 四种产物，并预留了激励视频、插屏、分享、抖音录屏等变现接口。

| 游戏 | 类型 | 核心玩法 | 变现点 |
| --- | --- | --- | --- |
| 喵厨合成 `meow-merge` | 物理合成 | 投放点心，同级碰撞合成更高级菜品，11 级从汤圆到满汉全席 | 复活、道具补充、插屏、分享 |
| 熊猫茶馆 `panda-tiles` | 三消堆叠 | 多层茶点牌，点击未被遮挡的牌入 7 格茶盘，三张相同即消除；每日挑战 | 复活、移出/撤回/洗牌道具 |
| 狐火法师 `fox-survivor` | 割草肉鸽 | 虚拟摇杆走位，自动施法，升级三选一构筑，2 分 30 秒后 Boss 战 | 复活、刷新技能、宝箱双倍 |
| 挪车大师 `parking-jam` | 停车解谜 | 车只能沿车头方向开走，想清楚先挪哪辆；关卡由求解器保证有解 | 耐心值复活、吊车道具 |
| 企鹅冲冲冲 `penguin-jump` | 无尽跳跃 | 按住左/右半屏控制方向，踩移动冰、易碎冰、弹簧冰向上 | 火箭复活、火箭开局 |

全部游戏：竖屏 720 逻辑宽度、单手操作、触屏/鼠标/键盘三种输入、首次触摸后才启动声音（程序化合成音乐与音效，无音频文件）、切后台自动暂停、本地存档、调参面板（`tuning.json`）。

## 快速开始

```bash
npm ci
npm run build   # 输出 dist/：web、wechat、douyin、playable 与游戏大厅 index.html
npm test        # 逻辑测试 + mock wx/tt 运行小游戏包 + 包体/外链检查，报告写入 dist/port-report.json
npm run serve   # http://localhost:8080 打开游戏大厅
```

仓库里已提交一份构建好的 `dist/`，不装依赖也能直接用：

- **浏览器试玩**：`dist/index.html`（建议用 `npm run serve` 或任意静态服务器打开，手机竖屏体验最佳）。
- **微信小游戏**：微信开发者工具 → 导入项目 → 选择 `dist/wechat/<游戏id>`（默认测试号 `touristappid`）。
- **抖音小游戏**：抖音开发者工具 → 导入 `dist/douyin/<游戏id>`（默认 `testappid`）。
- **试玩广告**：`dist/playable/<游戏id>.html`，单文件、资源全部内联，可直接上传广告平台。

## 3D 动作游戏：棍破山河 · 火焰山篇

第三人称 3D 类魂动作游戏（Three.js WebGL2）：四段棍法连招、蓄力重击、完美闪避、定身术、葫芦、土地庙升级、两阶段 Boss 赤焰虎王。键鼠 / 手柄操作，网页版位于 `dist/3d/staff-legend/`，Windows 桌面版（Electron，Steam 上架包）用 `npm run desktop:pack` 生成。在 NVIDIA T4 上可流畅运行（单独运行约 60 FPS），AI 自动通关无报错。

玩法、操作、测试结果和 Steam 上架步骤见 [docs/棍破山河-3D动作游戏.md](docs/棍破山河-3D动作游戏.md)。

## 3D 竞速游戏：筋斗云 · 云海飞驰

驾筋斗云在云海仙岛间与五位神仙竞速三圈：穿金环加速、摘蟠桃补仙气、躲陨石和雷云、跟车吃尾流。网页版位于 `dist/3d/cloud-racer/`，玩法和测试见 [docs/筋斗云-云海竞速.md](docs/筋斗云-云海竞速.md)。

## 3D 割草动作：大闹天宫 · 万兵围战

孙悟空独闯凌霄宝殿，同屏数百天兵、神箭手、哮天犬和巨灵神（GPU 实例化渲染）。金箍棒等神通自动施放，吸灵珠升级三选一，撑过五分钟后迎战两阶段 Boss 二郎显圣真君。网页版位于 `dist/3d/heaven-havoc/`，玩法和测试见 [docs/大闹天宫-万兵围战.md](docs/大闹天宫-万兵围战.md)。

## 目录结构

```
engine/            共用运行时
  platform.js      Web / wx / tt 适配：画布、触控、安全区、存储、震动、分享、激励视频、插屏、抖音录屏、试玩广告 CTA
  audio.js         WebAudio 程序化音乐与音效：首次手势解锁、压缩器防爆音、切后台静音
  draw.js          绘图工具、按钮、粒子、飘字、缓动
  app.js           场景生命周期、存档、模拟广告、加载页、OpenGame 测试钩子 window.__omGame
games/<id>/        每款游戏：main.js（场景与渲染）、纯逻辑模块、tuning.json、meta.json、assets/、cover.png
scripts/
  build.mjs        esbuild 打包四种产物 + 游戏大厅
  test.mjs         自动化测试
  serve.mjs        本地静态服务器
  process-assets.py  AI 生成图片的裁边、缩放、压缩
docs/              发布与变现指南
```

## OpenGame 工作流

每款游戏都在本机 OpenGame Studio（MCP）里走完了完整流程：`openmotion_game_create` → `write_files` → `validate`（通过）→ `playtest`（脚本化试玩、无控制台错误、自检全部通过、声音审计：首次手势前未发声）→ `capture_cover` → `update_meta` → `set_status ready`。
游戏在 Web 环境暴露 `window.__omGame`（`getState / getStats / sendAction / runSelfTests / tuning`），可以继续用 OpenGame 的 playtest、tune、trailer 等工具迭代。

美术：角色、菜品、车辆、背景等图片由图像模型生成后经 `scripts/process-assets.py` 处理；UI、特效、冰块、鱼干等为代码绘制。

## 发布与变现

见 [docs/发布与变现指南.md](docs/发布与变现指南.md)：微信 / 抖音 / TikTok 的账号、AppID、广告位、版号与审核要点，以及每款游戏的广告位接入点。
**说明**：仓库只完成了技术侧准备（可导入开发者工具的包、广告与分享接口、试玩广告单文件），没有真实上架，也没有接入真实广告位 ID；上架与收益需要你用自己的主体账号完成。

## 致谢

- [OpenGame / OpenMotion](https://github.com/nexu-io/opengame)：游戏制作、校验、自动试玩、封面与调参工作流。
- [esbuild](https://esbuild.github.io/)：打包。
