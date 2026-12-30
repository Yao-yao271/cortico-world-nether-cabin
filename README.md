# 地狱门 · 木头小屋　0.3.0

**星灯游戏厅**　｜　Windows · Coopanion World API v6 · 独立本地游戏

[![两只伙伴在街机前挑游戏，地狱门与木头小屋 0.3.0 星灯游戏厅](cortico-world-nether-cabin/assets/cabin-030.webp)](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/tag/v0.3.0)

大肥鱼说好只玩一局。哈基米掏出了七枚游戏币。

**[安装扩展 ZIP](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cortico-world-nether-cabin-0.3.0.zip)**　·　[独立游戏源码](https://github.com/Yao-yao271/cortico-world-nether-cabin/archive/refs/tags/v0.3.0.zip)　·　[安装与校验](RELEASE.md)　·　[更新记录](cortico-world-nether-cabin/CHANGELOG.md)

**宣传片《说好只玩一局》**　[1080p 原片](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cabin-0.3.0-pv-1080p.mp4)　·　[540p 群聊版](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cabin-0.3.0-pv-540p.mp4)　·　[高清海报](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cabin-0.3.0-poster.png)　·　[封面](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cabin-0.3.0-pv-cover.png)

两版均为 2 分钟，带中文字幕。游戏画面来自隔离演示，哈基米与大肥鱼的对白为剧情创作。

## 第一次来玩

- **使用 Coopanion**　到扩展市场搜「地狱门」，或按[手动安装说明](RELEASE.md)加载解压后的扩展 ZIP。打开木屋，按 **J** 进游戏厅。
- **直接在电脑上玩**　下载并解压完整源码。准备好 Node.js 22.18 或更新版本和 Microsoft Edge，双击根目录的 **开始游戏.cmd** 或 **全屏游戏.cmd**。独立游戏使用单独的本地存档。
- **从舞台穿门**　安装兼容的「猫和肥鱼 · 双宠舞台」后，再点一次地狱门就能在原窗跟进。一键收容保留在暮色传送门上。

## 一起逛星灯游戏厅

想让两只自己商量玩哪一款，可以在主位木屋面板点「下次约游戏厅」。需要开启双宠模型商量、自主玩耍与客厅自主相约。下次双人来访时，她们自己选机台并开玩。普通来访仍可自由探索。游戏厅预约只保存在内存中，单宠来访不消耗预约。

按 **J** 或打开 **G 客厅 → 星灯游戏厅**，跟两位伙伴去逛一排街机。按 **← / →** 或横滑换台，按 **Enter** 投币开玩。两只会跳进屏幕，镜头一路跟进去。选「换一台」就能原路退回机台前。游戏币只作动画，无需攒币。她们自己约好游戏或收到聊天邀请时会自动走完这段流程，结算后回木屋。

按 **G** 进客厅，七款游戏任挑，也可以点「抽一张」避开上次玩完的游戏。两位伙伴会看风向打雪仗、划船钓金鱼、合作烤蛋糕、换层抢彩砖，也能打排球、过桥点灯、接莓果。你可以随时加入一边，也可以两人共用键盘。主位用 **A / D / W**，伙伴用 **← / → / ↑**，分别控制左移、右移和各游戏的动作。松开稍等就自动交还。空格暂停，Esc 收起游戏。玩法和聊天示例见[木屋使用说明](cortico-world-nether-cabin/README.md#双人游戏)。

穿上有腿部动作的 Coo 形象包，点坐垫看看她们怎么走过去。这一版保留了连续行走的步态，按画面里的身高调节快慢，快到时会减速收脚。

读档和推门进屋时，两只伙伴会检查能否走到同一张桌子前。门边有箱子时会选一处能一起坐下、也能走回门口的地方，不用拆掉原来的布置。

伙伴提议去探矿，另一只想下棋。她们可以改主意，直接进屋摆棋盘。下次来访，即使上次已经盖好房，也会重新商量。

**开启双宠「自主玩耍」**，出发前可以看到两只的提议和决定。下一件事由当下天气、体力、背包和近期活动影响。决定烤派时才凑齐缺少的食材，挖开深层矿脉时才可能失足。伙伴会自己找路、分工和搭梯。按 **I** 看近期主意和互助记录。全屏切回工作后可以继续玩。

## 独立本地游戏

除了双击启动脚本，也可以在仓库根目录运行以下命令。

```powershell
node scripts/play-local.mjs
node scripts/play-local.mjs --fullscreen
```

本地游戏自带小猫与小鲸鱼。只在本机回环地址运行，使用临时 Edge 应用窗口，不需要 Coopanion、聊天账号或模型。独立存档在 `%LOCALAPPDATA%\NetherCabin\Windbell\windbell.json`，贴图在旁边的 `art` 文件夹。同一存档只开一个窗口。按 Esc 保存退出，窗口关闭后本地服务也会退出。用 `--check` 可检查启动环境，正式存档不参与检查。

- 在平原按 **1 / 2** 选伙伴。点地面或按 **A / D** 移动，空格跳跃。点资源即可走过去采集，靠近时也可以按 **E**。
- 按 **I** 打开背包，分食物、烤派或把木石存进共用工作台。点击资源只放进当前背包，建家优先消耗库里的材料。
- 点门、拖伙伴到门边或按 **F** 一起进出。按 **G** 去客厅，**C** 打开陪伴面板，**H** 建家，**B** 自由搭建，**Q** 回到互动。**?** 查看平原玩法。

- **横向探索**　上方地名会让两只一起跑过去。按 **T** 去田野，**M** 下矿，**Home** 走回平原。长按方向键或 **A / D** 跑动，途中可以按空格起跳。地下先按 **F** 返回矿口。
- **拿取与抛接**　转动滚轮或按 **[ ]** 切格，**R** 使用，双宠空闲时 **Q** 抛给伙伴。抛到空中还没接住就打断，物品留在原背包。建造模式下 **Q** 仍是收起。生命和饱食有变化时才在头顶显示，随时可在背包查看。
- **种植**　点土垄播种，再点一次浇水。雨天会自动浇。胡萝卜、小麦、红莓分别长 18、24、30 个游戏秒。点成熟作物收获，种子不足去摊位领取。退出会保存进度，关闭游戏期间不生长。
- **矿洞**　点矿脉挥镐，徒手也能挖。挖完本层三处矿脉才能往下走。可随时乘升降机离开，未挖完的矿脉保留裂纹。全清后回到地面才刷新。
- **入住**　按 **H** 建家，或用积木搭出有地面门、完整两侧墙、屋顶和内饰的房屋。点门牌入住。最多六个独立住址，拆掉外墙仍会保留房间。让同一只带着一份铜矿和一颗水晶，回新家点亮星灯。

首次打开旧版平原存档时，会在同一目录保留一次原始副本 `windbell.before-ridge.json`。已有副本会保留。切换旧版本前，先保存退出并保留需要的进度。

## Coopanion 联动

进屋按 **G** 就能看两只桌宠下棋、换电视台或听唱片。保持「自主玩耍」时，双宠会自己相约。日常聊天可查询战绩、邀请对局、派工采集、制作工具和建家。选择 `chat-host` 和 `chat-guest` 并互填控制台端口可共享一间屋。继续支持独立双宠接管与归还、全屏后台自主玩耍和「猫和肥鱼 · 双宠舞台」原窗跟进。可选双宠模型商量会进入各自的主会话并可能计费。

[安装与发布说明](RELEASE.md) · [扩展包说明](cortico-world-nether-cabin/README.md) · [口袋手机预留接口](docs/pocket-bridge.md) · [项目状态](PROJECT_STATE.md) · [许可证](LICENSE)

## 安装与打包

将 `cortico-world-nether-cabin-0.3.0.zip` 解压到单独的固定目录。在 Coopanion 的「World 扩展 → 扩展市场 → 手动安装」中选择直接含有 `package.json` 的目录，在主位启用木屋即可。无需安装双宠舞台或运行 `npm install`。

从源码打包时，在 Windows 仓库根目录用 Node.js 22.18 或更高版本执行以下命令。

```powershell
node scripts/release.mjs
```

脚本使用系统自带的 `tar.exe`，按白名单打包，解压逐文件比对并加载入口。通过后在 `out/0.3.0/` 生成扩展 ZIP 与 `SHA256SUMS.txt`。扩展 ZIP 仅供 Coopanion 使用。校验、安装和回退步骤见[发布说明](RELEASE.md)。

## 试玩

需要 Windows 和 Node.js 22.18 或更高版本。试玩在内存中保存进度，按 Ctrl+C 结束，日用桌面、配置和存档保持原样。

```powershell
# 全屏木屋，模拟商量。点「切回工作」后继续游戏，按 Alt+Tab 切回来
node scripts/try-cabin.mjs --fullscreen --council-demo --open

# 独立窗口直接进屋。将 --window 换成 --browser 可指定浏览器
node scripts/try-cabin.mjs --window --open

# 两套模拟会话走真实木屋回复工具和端口校验，无外部模型请求
node scripts/try-cabin.mjs --council-demo --window --open

# 独立桌面。试试点门、拖入宠物和一键收容
node scripts/try-cabin.mjs --desktop --window --open

# 双门联动。指定配套舞台的仓库或扩展包目录，包内需要 ws
$env:DUO_STAGE_DIR = '<双宠舞台目录>'
node scripts/try-cabin.mjs --paired --open

# 用另一组形象试玩走路、跑步和停步。日用桌宠的形象不变
$env:COOPANION_DESKTOP_PET_WEB = '<原生桌宠的 web 目录>'
node scripts/try-cabin.mjs --fullscreen --figures=coo,kitten --open
```

`--figures=主位,副位` 只影响这次试玩。舞台自带 `duo-mochi` 和 `duo-tide`，接入原生桌宠目录后还可以选 `coo`、`kitten`、`whale`。两种来源可以混用。

联动试玩在回环地址上运行两个实际的 World 服务，控制台使用模拟接口。默认采用舞台内置形象。设置 `COOPANION_DESKTOP_PET_WEB` 后可载入本机原生形象。直接进屋时如果已设置 `DUO_STAGE_DIR`，也会尝试同一套联动。在命令最后加 `--check` 可只检查启动与交接，随后关闭服务。

默认使用 Windows 上的 Edge 应用窗口。缺少 Edge 或启动失败时尝试默认浏览器。命令行试玩不会开启日用桌宠的透明宿主。双宠自主玩耍时会从可行的活动中选一件。建家是其中一种。按 **H** 开始、暂停或继续，按 **Ctrl+Z** 撤回整栋新屋。

## 仓库与验证

扩展在 `cortico-world-nether-cabin/`，服务代码在 `dist/`，像素场景、陪伴和面板在 `web/`。开发脚本和测试在包外。

```powershell
# 零依赖核心回归，含模拟宿主
node scripts/test.mjs

# 只运行跨界联动测试
$env:DUO_STAGE_DIR = '<双宠舞台目录>'
node scripts/test.mjs --linked

# 加入 Edge 检查。可选原生形象目录和只读桌宠控制台端口
$env:DUO_UI_LIB = '<Playwright 模块目录>'
$env:COOPANION_DESKTOP_PET_WEB = '<原生桌宠 web 目录>'
$env:CABIN_NATIVE_CONSOLE_PORT = '<测试实例控制台端口>'
$env:CABIN_HOST_DIR = '<含 src/core/prefix.ts 的只读 Cortico 目录>'
node scripts/test.mjs --all
node scripts/test.mjs --ui
```

`--all` 会按可用环境跳过缺少舞台、浏览器、原生形象或宿主模板的用例。`--ui` 分十四组覆盖进门商量、依赖补齐、户外探索、后台活动、互助救援、建造存档、独立桌面与模拟透明窗口、陪伴面板、双宠手记与缩放、积木接力与搬运、自主建家与中途恢复、双端商量与手选出发、客厅棋局和影音、双人游戏与中途接手。截图输出到忽略的 `checks/`。

### 跨界联动测试（可选）

`DUO_STAGE_DIR` 可以指向单独检出的舞台仓库，也可以直接指向含 `dist/stage-server.js` 的扩展目录。首次使用源码仓库时，如扩展子目录含 `package-lock.json` 且尚未安装依赖，可执行以下命令。

```powershell
$env:DUO_STAGE_DIR = '<双宠舞台仓库目录>'
npm.cmd ci --prefix "$env:DUO_STAGE_DIR\cortico-world-duo-stage" --ignore-scripts --no-audit --no-fund
node scripts/test.mjs --linked
```

只有显式联调 `--linked` 或带 `--paired`、`--figures` 的试玩会在没有指定目录时查找同级舞台。默认测试与 `--all` 仅在指定目录后加载舞台。指定的路径无效时不会改用同级仓库。原窗跟进用例需要带 `web/cabin-view.js` 的舞台。

## 贡献

感谢[苏老师（hmywq）](https://github.com/hmywq)在 [PR #1](https://github.com/Yao-yao271/cortico-world-nether-cabin/pull/1) 中提供标准 ZIP 打包、SHA256 校验与中文发布说明，并修复中文路径和联调隔离问题。0.2.0 在这套流程上增加了客厅资源、聊天工具和环境提示词检查。感谢[白老师（mengli0）](https://github.com/mengli0)的贡献。

## 许可证

AGPL-3.0-or-later
