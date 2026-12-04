# games/

每个子目录是一款游戏，`npm run build` 会自动识别含 `main.js` 的目录。

| 文件 | 说明 |
| --- | --- |
| `main.js` | 场景（标题 / 游戏）、渲染、输入、广告与分享调用、OpenGame 测试钩子 `hook` |
| `world.js` / `board.js` / `sim.js` | 不依赖画布的纯逻辑，可在 Node 中单独测试 |
| `tuning.json` | 手感与难度参数和预设，OpenGame 调参面板读取 |
| `meta.json` | 标题、玩法说明、变现说明，游戏大厅读取 |
| `assets/` | 处理后的图片 |
| `cover.png` | OpenGame `capture_cover` 截取的封面 |

OpenGame Studio 中对应的游戏 ID：

| 游戏 | OpenGame ID |
| --- | --- |
| meow-merge | `57b31c3b-e192-4931-a9d6-d2ebac0cd0da` |
| panda-tiles | `7c46d3a9-3005-4a90-9ffa-55077ec3e518` |
| fox-survivor | `a4ed1e2e-f73f-4f95-a018-93b064e6c56b` |
| parking-jam | `b62d882b-7822-4cb1-aee9-3e5b968b8b31` |
| penguin-jump | `e8977243-f96c-4a4f-89d2-3299e36f2065` |
