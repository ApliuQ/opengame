# OpenGame 游戏合集

用 [OpenGame](https://github.com/nexu-io/opengame) 工作流制作的 11 款原创游戏：5 款竖屏小游戏（Web / 微信 / 抖音 / 试玩广告），6 款 GPU 3D 游戏（Web / Windows 桌面版，面向 Steam）。所有截图都来自在 NVIDIA Tesla T4（D3D11 硬件加速）上的实测运行。

## 游戏列表

| # | 游戏 | 类型 | 平台 | 一句话简介 |
| --- | --- | --- | --- | --- |
| 1 | [棍破山河 · 火焰山篇](#棍破山河--火焰山篇) `staff-legend` | 3D 第三人称类魂动作 | Web、Windows | 四段棍法、完美闪避、定身术，闯过狼营与古寺，决战两阶段 Boss 赤焰虎王 |
| 2 | [筋斗云 · 云海飞驰](#筋斗云--云海飞驰) `cloud-racer` | 3D 飞行竞速 | Web、Windows | 驾筋斗云与五位神仙竞速三圈，穿金环、吃尾流、躲陨石雷云 |
| 3 | [大闹天宫 · 万兵围战](#大闹天宫--万兵围战) `heaven-havoc` | 3D 割草生存 | Web、Windows | 同屏数百天兵，神通自动施放、升级三选一，第 5 分钟迎战二郎神 |
| 4 | [星环堡垒 · 无尽防线](#星环堡垒--无尽防线) `star-bastion` | 3D 塔防肉鸽 | Web、Windows | 科幻月面守核心，六种防御塔、每波三选一抽卡、航道不断生长，25 波击溃三大 Boss |
| 5 | [霓虹雀神 · 肉鸽牌局](#霓虹雀神--肉鸽牌局) `neon-mahjong` | 3D 麻将肉鸽构筑 | Web、Windows | 雨夜霓虹麻雀馆，用顺子刻子七对胡牌按“筹码 × 倍率”爆分，24 种符咒构筑流派，闯 8 局 24 盲注 |
| 6 | [雾港渔夫 · 深海秘闻](#雾港渔夫--深海秘闻) `fog-harbor` | 3D 开放海域钓鱼冒险 | Web、Windows | 驾船出海钓 19 种鱼、拼货舱、靠岸升级；入夜起雾，深渊之物伺机撞船，打捞 5 件遗物揭开沉船之谜 |
| 7 | 喵厨合成 `meow-merge` | 物理合成 | Web、微信、抖音、试玩广告 | 投放点心，同级碰撞合成，11 级从汤圆到满汉全席 |
| 8 | 熊猫茶馆 `panda-tiles` | 三消堆叠 | Web、微信、抖音、试玩广告 | 多层茶点牌入 7 格茶盘，三张相同即消除，每日挑战 |
| 9 | 狐火法师 `fox-survivor` | 割草肉鸽 | Web、微信、抖音、试玩广告 | 摇杆走位、自动施法、升级三选一，2 分 30 秒后 Boss 战 |
| 10 | 挪车大师 `parking-jam` | 停车解谜 | Web、微信、抖音、试玩广告 | 车只能沿车头方向开走，40 关均由求解器验证有解 |
| 11 | 企鹅冲冲冲 `penguin-jump` | 无尽跳跃 | Web、微信、抖音、试玩广告 | 按住左/右半屏控制方向，踩冰块一路向上 |

## 快速开始

```bash
npm ci
npm run build      # 小游戏：输出 dist/ 下的 web、wechat、douyin、playable 与游戏大厅 index.html
npm run build:3d   # 3D 游戏：输出 dist/3d/<游戏id>/
npm test           # 小游戏逻辑测试 + mock wx/tt 运行小游戏包，报告写入 dist/port-report.json
npm run test:3d    # 3D 游戏确定性模拟测试（AI 机器人自动通关）
npm run serve      # http://localhost:8080 打开游戏大厅
npm run desktop:pack:all   # 打包 6 款 3D 游戏的 Windows 桌面版到 desktop/out/
```

仓库里已提交构建好的 `dist/`：

- **浏览器试玩**：`npm run serve` 后打开 http://localhost:8080 ；3D 游戏在 `/3d/<游戏id>/`，建议用独立显卡的 Chrome / Edge。
- **Windows 桌面版**：`npm run desktop:pack:all` 生成 `desktop/out/<游戏名>-win32-x64/<游戏名>.exe`，默认全屏，`--windowed` 窗口模式。
- **微信小游戏**：微信开发者工具 → 导入 `dist/wechat/<游戏id>`（默认测试号 `touristappid`）。
- **抖音小游戏**：抖音开发者工具 → 导入 `dist/douyin/<游戏id>`（默认 `testappid`）。
- **试玩广告**：`dist/playable/<游戏id>.html`，单文件、资源全部内联。

## 3D 游戏（GPU · Windows / Steam）

六款都用 Three.js WebGL2 渲染，键鼠操作（前五款支持手柄），带画质档位（低 / 中 / 高）、音量与灵敏度设置、本地存档和自动降画质保帧。Windows 桌面版用 Electron 打包，可作为 Steam Depot 内容上传（尚未真实上架，见各游戏文档）。

### 棍破山河 · 火焰山篇

第三人称类魂动作。从山门古道出发，穿过狼牙营、断魂桥、残阳古寺和白狼岭，在火焰山下与两阶段 Boss **赤焰虎王**决战。

- **战斗**：四段轻棍连招、蓄力重击、耐力管理、完美闪避（子弹时间）、锁定（Tab）、定身术冻结敌人、葫芦回血。
- **成长**：击败敌人得灵蕴，在土地庙休息存档、升级生命 / 攻击 / 耐力；死亡掉落灵蕴，可回到原地拾回。
- **操作**：WASD 移动、鼠标视角、左键 / J 轻击、右键 / K 蓄力重击、空格翻滚闪避、Shift 疾跑、Q 定身、R 葫芦、Tab 锁定、E 交互、Esc 暂停；支持手柄。
- **实测**：T4 上约 60 FPS；确定性测试中 AI 能通关；真实键鼠 UI 测试 17/17；测试代理手动打败了虎王。

| 锁定白狼统领 | 山道与营火 | 虎王伏诛 |
| --- | --- | --- |
| ![](docs/screenshots/staff-legend-1.jpg) | ![](docs/screenshots/staff-legend-2.jpg) | ![](docs/screenshots/staff-legend-3.jpg) |

详细说明：[docs/棍破山河-3D动作游戏.md](docs/棍破山河-3D动作游戏.md)

### 筋斗云 · 云海飞驰

在云海仙岛间与五位神仙竞速三圈。

- **玩法**：穿金环加速、摘蟠桃补仙气、仙气冲刺、跟在对手身后吃尾流；躲避发红光的陨石，飞进雷云会减速。
- **操作**：A / D 转向、W / S 升降、空格 / Shift / 左键用仙气加速、K / 右键刹车、Esc 暂停；支持手柄。
- **实测**：高画质中位数约 56 FPS；真实键盘 UI 测试 14/14；测试代理手动跑完整圈，排名、尾流、刹车、设置保存正常。

| 金色赛道与蟠桃 | 冲刺穿越云海 | 标题画面 |
| --- | --- | --- |
| ![](docs/screenshots/cloud-racer-1.jpg) | ![](docs/screenshots/cloud-racer-2.jpg) | ![](docs/screenshots/cloud-racer-3.jpg) |

详细说明：[docs/筋斗云-云海竞速.md](docs/筋斗云-云海竞速.md)

### 大闹天宫 · 万兵围战

俯视角割草生存。孙悟空独闯南天门，同屏数百天兵、神箭手、哮天犬和巨灵神（GPU 实例化渲染）。

- **玩法**：只需走位和冲刺，金箍棒、身外身法、火眼金睛、三昧真火、定身法等神通自动施放；吸灵珠升级三选一，最多同时携带 4 种神通。
- **Boss**：撑过 5 分钟，两阶段 Boss 二郎显圣真君降临。横扫、冲锋、光束出手前都有红色预警（头顶“!”、地面红圈、红色光带）。
- **操作**：WASD 移动、空格 / Shift 筋斗云冲刺（无敌）、1 / 2 / 3 选升级、Esc 暂停；支持手柄，三档难度。
- **实测**：近 300 个敌人时约 50–55 FPS；确定性测试 35/35（AI 在普通和困难难度击败二郎神）；真实键盘 UI 测试 17/17。

| 万兵围攻 | 二郎神降临 | 横扫预警 |
| --- | --- | --- |
| ![](docs/screenshots/heaven-havoc-1.jpg) | ![](docs/screenshots/heaven-havoc-2.jpg) | ![](docs/screenshots/heaven-havoc-3.jpg) |

详细说明：[docs/大闹天宫-万兵围战.md](docs/大闹天宫-万兵围战.md)

### 星环堡垒 · 无尽防线

科幻 3D 网格塔防 + 肉鸽抽卡（Star Bastion: Endless Line）。在异星月面守住能源核心，抵御虚空裂隙涌出的 25 波敌军。

- **玩法**：建造阶段在 19×19 网格上布置脉冲炮、低温塔、等离子迫击、轨道炮、特斯拉线圈、防空导弹，可升级、出售、切换索敌模式；开波后敌人沿发光航道冲向核心。每清一波三选一抽卡（解锁新塔 / 强化 / 经济 / 核心护盾 / 轨道打击）。
- **变化**：航道每波延长并转向，第 7、15 波开启新裂隙；敌人有飞行、重甲、分裂、护盾等特性，第 10 / 20 / 25 波分别迎战泰坦攻城兽、母巢舰、虚空利维坦。Q 键可呼叫轨道打击。
- **操作**：鼠标点格建塔 / 选中，1–6 选塔，U 升级，X 出售，T 索敌，Q 轨道打击，空格开波，F 倍速，WASD / 右键拖动 / 滚轮调视角，Esc 暂停；三档难度。
- **实测**：确定性测试 19 项通过（AI 普通难度守满 25 波）；浏览器真实键鼠 UI 测试 24/24（含第 10 波泰坦出现、失败结算与重开），11 座塔交战时 60 FPS，无控制台报错。

| 建造阶段 | 战术抽卡 | 第 10 波泰坦 |
| --- | --- | --- |
| ![](docs/screenshots/star-bastion-1.jpg) | ![](docs/screenshots/star-bastion-2.jpg) | ![](docs/screenshots/star-bastion-3.jpg) |

详细说明：[docs/星环堡垒-无尽防线.md](docs/星环堡垒-无尽防线.md)

### 霓虹雀神 · 肉鸽牌局

3D 麻将牌型肉鸽构筑（Neon Mahjong: Rogue Hands）。雨夜霓虹麻雀馆里，用 14 张手牌凑牌型爆分，赢下 8 局共 24 个盲注。

- **玩法**：每个盲注 4 次出牌、3 次换牌。点选手牌组成顺子、刻子、对子、搭将、七对子乃至胡牌，按（牌型筹码 + 牌点）× 倍率计分，逐张结算并飘字。累计达到目标分过关。
- **构筑**：过关后逛霓虹夜市：24 种符咒改写计分（招财猫、三元令、一色到底……按槽位顺序结算），秘谱升级牌型，金漆 / 翡翠 / 火漆附魔手牌，焚牌精简牌山。每局第三盲注是庄家，带断万、禁顺、紧手、高墙等 8 种规则。
- **操作**：鼠标点选手牌，Enter 出牌，D 换牌，S 排序，夜市 1–4 购买、R 刷新，Esc 暂停；三档难度，动画速度 1–3×。
- **实测**：确定性测试 23 项通过（AI 30 个种子普通难度 8 胜，难度梯度 10 / 8 / 4 胜）；浏览器真实键鼠 UI 测试 26/26（选牌、换牌、出牌计分、夜市购买刷新、庄家规则、失败结算与重开），58 FPS，无控制台报错。

| 出牌计分 | 霓虹夜市 | 庄家 · 禁顺 |
| --- | --- | --- |
| ![](docs/screenshots/neon-mahjong-1.jpg) | ![](docs/screenshots/neon-mahjong-2.jpg) | ![](docs/screenshots/neon-mahjong-3.jpg) |

详细说明：[docs/霓虹雀神-肉鸽牌局.md](docs/霓虹雀神-肉鸽牌局.md)

### 雾港渔夫 · 深海秘闻

3D 开放海域钓鱼冒险（Fog Harbor: Deep Waters）。驾驶小渔船驶出雾港，在浅湾、珊瑚礁、红树沼泽、寒鸦深渊四片海域钓鱼。白天平静，夜里起雾下雨，深处的东西会盯上你。

- **玩法**：驶近水花减速下钩，指针扫过亮区时按空格收线，鱼越难需要命中越多次。19 种鱼形状各异，要拼进有限的货舱；靠岸卖鱼、修船，升级引擎、船体、钓竿、货舱、船灯和打捞吊臂。
- **夜晚与恐慌**：一天 4 分钟，入夜后远离码头和灯塔的灯光恐慌就会上升，深渊海域更快。恐慌过高时深渊之物会从雾中浮出，3 秒内不回到灯光下就会撞船；船沉了货物全失、被拖回雾港。
- **目标**：用打捞吊臂打捞 5 件沉船遗物交给守灯人，每件都揭开一段“晨星号”失踪的故事。夜间可能钓到售价翻倍的异化品种。
- **操作**：W/S 油门、A/D 转向、F 下钩、空格收线、E 靠岸、Tab 货舱、鼠标拖动环视、Esc 暂停（可开自动驾驶）；三档难度。
- **实测**：确定性测试 27 项通过（AI 普通难度 6/6、深渊难度 4/4 通关）；浏览器真实键鼠 UI 测试 21/21（航行、钓鱼圆环、货舱、码头买卖升级、夜间深渊之物撞船、暂停、自动驾驶通关结算），60 FPS，无控制台报错；Windows 桌面版在 T4 上硬件加速运行。

| 出海航行 | 钓鱼圆环 | 码头市场 |
| --- | --- | --- |
| ![](docs/screenshots/fog-harbor-1.jpg) | ![](docs/screenshots/fog-harbor-2.jpg) | ![](docs/screenshots/fog-harbor-3.jpg) |

| 深夜 · 深渊之物 | 通关结算 |
| --- | --- |
| ![](docs/screenshots/fog-harbor-4.jpg) | ![](docs/screenshots/fog-harbor-5.jpg) |

详细说明：[docs/雾港渔夫-深海秘闻.md](docs/雾港渔夫-深海秘闻.md)

## 竖屏小游戏（微信 / 抖音 / TikTok 试玩广告）

同一份 Canvas 代码一次构建，同时输出 Web/H5、微信小游戏、抖音小游戏、单文件试玩广告四种产物，并预留激励视频、插屏、分享、抖音录屏等变现接口。全部为 720 逻辑宽度竖屏、单手操作，支持触屏 / 鼠标 / 键盘，首次触摸后才发声，切后台自动暂停，本地存档。

| 喵厨合成 | 熊猫茶馆 | 狐火法师 | 挪车大师 | 企鹅冲冲冲 |
| --- | --- | --- | --- | --- |
| ![](docs/screenshots/meow-merge.jpg) | ![](docs/screenshots/panda-tiles.jpg) | ![](docs/screenshots/fox-survivor.jpg) | ![](docs/screenshots/parking-jam.jpg) | ![](docs/screenshots/penguin-jump.jpg) |

| 游戏 | 核心玩法 | 变现点 |
| --- | --- | --- |
| 喵厨合成 | 投放点心，同级碰撞合成更高级菜品，11 级从汤圆到满汉全席 | 复活、道具补充、插屏、分享 |
| 熊猫茶馆 | 点击未被遮挡的牌入 7 格茶盘，三张相同即消除；每日挑战 | 复活、移出 / 撤回 / 洗牌道具 |
| 狐火法师 | 虚拟摇杆走位，自动施法，升级三选一构筑，2 分 30 秒后 Boss 战 | 复活、刷新技能、宝箱双倍 |
| 挪车大师 | 车只能沿车头方向开走，想清楚先挪哪辆；关卡由求解器保证有解 | 耐心值复活、吊车道具 |
| 企鹅冲冲冲 | 按住左 / 右半屏控制方向，踩移动冰、易碎冰、弹簧冰向上 | 火箭复活、火箭开局 |

实测：`npm test` 121 项全部通过（含在模拟的 wx / tt 环境里运行真实小游戏包）；每个小游戏包 < 0.4 MB，试玩广告 < 0.5 MB。

## 目录结构

```
engine/            共用运行时
  platform.js      Web / wx / tt 适配：画布、触控、安全区、存储、震动、分享、激励视频、插屏、抖音录屏、试玩广告 CTA
  audio.js         WebAudio 程序化音乐与音效：首次手势解锁、压缩器防爆音、切后台静音
  draw.js          绘图工具、按钮、粒子、飘字、缓动
  app.js           场景生命周期、存档、模拟广告、加载页、OpenGame 测试钩子 window.__omGame
games3d/<id>/      3D 游戏：src/sim（确定性逻辑）、src/render、main.js、meta.json
desktop/           Electron 桌面版外壳与打包脚本
games/<id>/        每款小游戏：main.js（场景与渲染）、纯逻辑模块、tuning.json、meta.json、assets/、cover.png
scripts/
  build.mjs        esbuild 打包四种产物 + 游戏大厅
  test.mjs         自动化测试
  serve.mjs        本地静态服务器
  process-assets.py  AI 生成图片的裁边、缩放、压缩
docs/              每款 3D 游戏的说明、发布与变现指南、screenshots/ 实测截图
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
