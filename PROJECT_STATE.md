# PROJECT_STATE

## 基本信息

- **项目名称**：地狱门 · 木头小屋 (`cortico-world-nether-cabin`)
- **当前版本** `0.3.0`（星灯游戏厅、独立本地游戏、平原与矿洞、伙伴协作）
- **远程仓库**：`Yao-yao271/cortico-world-nether-cabin`（GitHub Public · `AGPL-3.0-or-later`）
- **运行要求**：Node.js `>=22.18`，扩展本体零外部运行时依赖（`dependencies: {}`），Coopanion World API v6

## 星灯游戏厅

- `web/cabin-hall.js` 处理进厅、选机台与返回。`web/cabin-arcade.js` 管理对局，`web/cabin-arcade-games.js` 提供七款游戏。两只可以自己玩，玩家可随时接手。未完成的对局不计分。
- `web/cabin-outings.js` 和 `web/cabin-agenda.js` 根据来访和当前条件安排活动。聊天工具、环境提示词及舞台原窗跟进与公开扩展包使用同一份实现。
- 独立游戏入口为 `node scripts/play-local.mjs`。加 `--check` 可单独检查启动环境，加 `--fullscreen` 可全屏运行。其本地存档和 Coopanion 扩展存档分别管理。
- 发行资源、校验步骤和回退说明见 [RELEASE.md](RELEASE.md)。历次市场更新见[扩展更新记录](cortico-world-nether-cabin/CHANGELOG.md)。

## 核心约束

- **客厅** 由 `web/cabin-parlor.js` 统一预约两席并调度本地活动，`web/cabin-board.js` 负责裁判与选点。只把自主相约开关、分席战绩与上一局摘要存入 `prefs.parlor`。中途离屋不计分。只有主人手动点选影音家具且双宠入座时，才可请求显式注入的[口袋手机适配器](docs/pocket-bridge.md)。默认无适配器。

- **日常聊天** 由 `ENV_PROMPT.md` 与 `dist/cabin-chat.js` 提供经过筛选的游戏状态。双端通过 `dist/cabin-chat-peer.js` 互相核验。房间的 `dist/cabin-commands.js` 只给当前页面发放一次任务，材料交付和合成仍由网页里的动作完成。原窗待跟进只保留本次来访两分钟内的一项任务。

- 独立桌面通过 `dist/desktop-pair.js` 核对双方当前木屋实例与本次邀请，各端只用 `dist/native-window.js` 操作自己的原窗。关门、崩溃、切单宠与借用失效都触发归还。两端状态只保存在内存，浏览器预览与舞台来访不申请借用。

- **独立存档**：扩展数据写入所在扩展数据目录下的 `nether-cabin.json` 与 `nether-cabin-art/`，不读写双宠舞台旧存档，不保存来访角色昵称与外观快照。
- **跨界联动** 运行时仅使用清单和本机 World 面板。支持舞台 `0.6.x` 的 `cabinLink`、`visitCabin`、`cabinVisitors` 与 `returnCabin`。已启用的旧版舞台沿用暮色传送门单向入口。
- **测试边界** 核心测试零依赖。跨界联调通过 `DUO_STAGE_DIR` 按需启用，未提供时跳过。桌面窗口测试使用模拟宿主。

## 关键路径与验证命令

- 扩展包清单：[cortico-world-nether-cabin/package.json](cortico-world-nether-cabin/package.json)
- 扩展入口：[cortico-world-nether-cabin/dist/world.js](cortico-world-nether-cabin/dist/world.js)
- `web/cabin-app.js` 负责路径位移、朝向和停步，`web/cabin-figure.js` 向原生形象和舞台形象转发行走指令并抵消形象内部的水平位移。设置原生形象、舞台和 Edge 测试环境后，`tests/portal-cabin.test.mjs` 会在两次进屋之间更换形象，检查两条腿的交替运动以及落座、抓取时的停步。
- 全屏桌面由 `dist/fullscreen-room.js` 维护本轮单一窗口，`dist/cabin-fullscreen.js` 只控制本次启动的 Edge 应用。独立页面使用 `web/cabin-clock.js` 在失焦时静音并继续低频更新。舞台原窗跟进和普通网页保留原有行为。全屏、原窗和浏览器同一时间只有一个房间可以操作本轮存档。
- `node scripts/try-cabin.mjs --fullscreen --council-demo --open` 试玩后台自主建家。设置 `DUO_STAGE_DIR` 为原窗跟进舞台包，并设置 `DUO_UI_LIB` 后，`node scripts/test.mjs --all` 会同时检查隐藏帧、模拟协商、旧页隔离、回程及原窗联动。
- 独立桌面宿主支持交互和焦点控制时在原窗进出。木屋面板和独立试玩默认用 `dist/cabin-window.js` 打开临时 Edge 应用窗口，支持浏览器回退。联动舞台自己的入口仍由舞台控制。
- `web/cabin-homestead.js` 根据空地和材料安排探路、拾取、工具合成、采集与搭建。`cabin-homestead-plan.js` 负责选址、配额和整体撤回，视图与像素画由 `cabin-homestead-view.js`、`cabin-homestead-art.js` 提供。`prefs.homestead` 保存材料、工具、进度、待执行计划与上次落成的三项选择。
- `dist/cabin-council.js` 校验本机两端的身份与来访，在双方启用时通过 `dist/cabin-turn.js` 各自的 WorldHost 发起短回合。专用工具 `nether_cabin_reply` 只消费当前未过期的邀请。`web/cabin-council-view.js` 展示行前手记。控制台端口与舞台服务端口分别使用。
- 隔离演示 `node scripts/try-cabin.mjs --council-demo --window --open` 由两套模拟回执驱动，真实双实例需要另行启用。每端都将产生主会话记录，是否选取长期记忆取决于该端角色。
- `web/cabin-actions.js` 负责挥镐、搬运和接力。`web/cabin-throw.js` 解算抛物线与碰撞，`web/cabin-action-view.js` 绘制工具和手持物。练习道具不入档，手动搬运只在成功落地时调用一次 `field.move`。
- 屋内双宠互动由 `web/cabin-moments.js` 调度，`web/cabin-moment-view.js` 和 `web/cabin-moment-art.js` 负责演出与道具。存档中的 `prefs.momentMarks` 只记已完成的场景编号，`prefs.roomScale` 保存角色与积木比例。
- 核心单测：`node scripts/test.mjs`（独立核心用例和模拟宿主）
- 全量测试：`node scripts/test.mjs --all`
- 跨界联调：`$env:DUO_STAGE_DIR='<path>'; node scripts/test.mjs --linked`
- UI 冒烟：`$env:DUO_UI_LIB='<playwright-path>'; node scripts/test.mjs --ui`
- 独立试玩 `node scripts/try-cabin.mjs --desktop --open`
- 双门试玩 `node scripts/try-cabin.mjs --paired --open`
- 本地打包 `node scripts/release.mjs`（Windows 自带 `tar.exe`），生成 `out/0.3.0/` 下的扩展 ZIP 和 `SHA256SUMS.txt`，详见[发布说明](RELEASE.md)。

## 已定决策

- 从 `猫和肥鱼` 中独立拆出建仓并开源，以 `0.1.0` 作为独立版本起点。
- `checks/` 实测截图与临时压缩包保持 `.gitignore` 忽略，不入库。
- ZIP 根目录直接放置扩展的 `package.json`。只收录白名单文件，发布前解压逐字节比对并加载 `dist/world.js`。扩展文件有增减时同步核对 `package.json` 的 `files`、`scripts/release.mjs` 和 `tests/release.test.mjs`。

## 待办池

- [x] 合入苏老师（hmywq）在 [PR #1](https://github.com/Yao-yao271/cortico-world-nether-cabin/pull/1) 提供的打包校验、发布说明和联调修复，适配 0.2.0。
- [ ] 在授权的真实桌宠窗口验证透明宿主、原宠恢复和双实例切换。
- [ ] 根据实际玩法反馈持续推进下一阶段功能迭代。
