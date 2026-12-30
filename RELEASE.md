# 地狱门 · 木头小屋 0.3.0

「星灯游戏厅」支持 Coopanion World API v6，要求 Node.js `>=22.18`。扩展零外部运行时依赖，无需单独安装双宠舞台。想直接玩独立本地游戏，可从源码目录运行 `node scripts/play-local.mjs`。以下步骤只用于扩展包。

## 这一版可以玩什么

- **星灯游戏厅**　按 **J** 进厅逛机台，用方向键换台，回车投币。也可以按 **G** 选雪团对战、月湾钓鱼、双人烘焙坊、彩砖抢地盘、云顶排球、双灯过桥或莓果接接乐。选「抽一张」会避开上次玩完的游戏。两只伙伴可以自己开局和结算，玩家可用按键或触屏接手。游戏里按 **Esc** 只结束本局。保留现有形象、舞台原窗跟进，以及之前的棋桌战绩。

- 用有腿部动作的形象进屋，点近处的坐垫或用陪伴菜单叫两只过来，观察起步、交替落脚和停步。舞台原窗跟进与全屏共用同一套动作。

- 双宠打开「自主玩耍」后，每次来访先商量一件事。下棋、看电视、种菜、探矿、烤派都能独立发生。两只会自己解决缺料和路程，偶遇塌方会搭梯救援，全屏切回工作后仍能继续。

- 滚轮切换物品，R 使用，双宠空闲时 Q 抛给伙伴。生命与饱食发生变化时在头顶显示。
- 走过三片相连的地表区域，播种浇水，探索三层矿洞，盖好房后入住。带回铜矿和水晶，给新家点亮星灯。

- 点平原小屋的门或按 **F** 和伙伴一起进出。按 **I** 查看随身背包、生命与饱食。个人背包可以互赠物品、烤派或交付木石到工作台。
- 按 **G** 到客厅，邀请伙伴下五子棋、四子棋，换台看像素节目或听唱片。双宠开启自主玩耍与自主相约后，也会自己找空地摆桌。下棋使用本地规则。
- 日常聊天可以约棋、问战绩、采集、制作工具和建家。启用 `host` 和 `guest` 会在双宠自主来访和手动邀请建家时调用各自的聊天模型，每次最多三轮，可能计费。只想用聊天派工，选择 `chat-host` 和 `chat-guest`。口袋手机仅预留接口。
- 用 21 种方块搭前景和背景墙，切换无限建造或配额模式，在工作台试试 7 种合成。
- 从「搭房子」选一套内置蓝图，看小伙伴一起施工。内置 4 套，可另存 8 套自己的设计。
- 从「选演出」点播 8 幕小剧场，也可以把两只小伙伴拖到同一张床上，看看它们合盖一条被子。
- 在「换贴图」里更换壁纸、地狱门和 10 种方块的外观。支持暮色传送门来访和召回。

## 下载、校验与安装

从 [v0.3.0 正式发布页](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/tag/v0.3.0) 选取文件。升级前请退出木屋，备份原有存档和贴图。两端共享木屋时，请安装相同版本。

| 想做什么 | 下载内容 |
| --- | --- |
| 在 Coopanion 手动安装 | [扩展 ZIP](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cortico-world-nether-cabin-0.3.0.zip) 和 [SHA256SUMS.txt](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/SHA256SUMS.txt) |
| 玩独立版或开发 | [完整源码](https://github.com/Yao-yao271/cortico-world-nether-cabin/archive/refs/tags/v0.3.0.zip)，解压后参照[独立本地游戏](README.md#独立本地游戏) |
| 核对 npm 包 | [TGZ](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cortico-world-nether-cabin-0.3.0.tgz) 与 [npm 0.3.0](https://www.npmjs.com/package/cortico-world-nether-cabin/v/0.3.0) |
| 看《说好只玩一局》 | [1080p](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cabin-0.3.0-pv-1080p.mp4) 或 [540p](https://github.com/Yao-yao271/cortico-world-nether-cabin/releases/download/v0.3.0/cabin-0.3.0-pv-540p.mp4) |

正式发布页的 SHA-256 清单覆盖扩展 ZIP、TGZ、海报、封面和两版 PV。GitHub 自动生成的源码压缩包另列。本地打包脚本生成的清单只记录本次构建的扩展 ZIP。

在下载目录打开 PowerShell，运行下面的命令。校验通过后会解压到一个新目录。若目录已存在，先为这次安装另选空目录，保留旧版。

```powershell
$zip = 'cortico-world-nether-cabin-0.3.0.zip'
$dir = '.\cortico-world-nether-cabin-0.3.0'
$sha = (Get-FileHash -LiteralPath $zip -Algorithm SHA256 -ErrorAction Stop).Hash
$lines = Get-Content -LiteralPath .\SHA256SUMS.txt -ErrorAction Stop
$matching = @($lines | Where-Object { $_ -match ('^[0-9a-f]{64}  ' + [regex]::Escape($zip) + '$') })
if ($matching.Count -ne 1 -or $matching[0] -ne "$sha  $zip") {
    throw '校验失败，请重新下载同一版本的 ZIP 和 SHA256SUMS.txt'
}
if (Test-Path -LiteralPath $dir) { throw '目标目录已存在，请改用空目录' }
Expand-Archive -LiteralPath $zip -DestinationPath $dir -ErrorAction Stop
```

1. 在 Coopanion 打开「World 扩展 → 扩展市场 → 手动安装」，选择解压后直接含 `package.json` 的目录。使用期间保留该目录。
2. 在主位启用「地狱门 · 木头小屋」，点「打开木头小屋」。默认端口为 `18426`，如已占用，请用面板显示的实际地址。
3. 进屋按 `J` 打开星灯游戏厅，选「双灯过桥」。完成对局后先回木屋，再按 `Esc` 穿门。看到已保存提示后重新进屋，检查上局记录。完整操作见[扩展使用说明](cortico-world-nether-cabin/README.md)。

## 存档与跨界

首次打开使用默认布局。木屋只在自身扩展数据目录保存 `nether-cabin.json` 和 `nether-cabin-art/`，不会迁移或改写双宠舞台旧存档。更换版本前，先退出木屋并备份这两项。回退时停用新版，按上面的方式选回原目录，按需恢复对应备份。

从双宠舞台穿门时，在主位安装并启用木屋后刷新舞台的扩展列表。来访昵称和外观仅在本次到访期间使用。若原生形象不可用，木屋会用内置形象继续运行。

使用支持原窗跟进的「猫和肥鱼」0.6.x 时，点地狱门送达，再点一次在舞台原窗跟进。一键收容保留在暮色传送门上。两边都要聊天派工时，请在两端启用同版木屋，并按[扩展使用说明](cortico-world-nether-cabin/README.md)配置主位和伙伴。

## 维护者打包

在 Windows 仓库根目录运行以下命令。打包使用系统自带的 `tar.exe`，不需要安装 npm 包。

```powershell
node scripts/test.mjs
node scripts/test.mjs --all
node scripts/release.mjs
```

跨界联调需要另行准备舞台，见[联调步骤](README.md#跨界联动测试可选)。打包本身不需要舞台。

脚本从清单读取版本，与更新记录首项核对。检查 Node 要求、World API、入口和依赖后，还会验证 8 个聊天工具、客厅玩法、活动与建家邀请和环境提示词。按 108 个文件的白名单生成 ZIP，解压后逐项比对路径与内容，并从解压目录加载入口。只有验证通过才会更新 `out/0.3.0/` 下的 ZIP 和校验清单。`--preview` 只接受预览版本号，稳定版打包时去掉该参数。脚本在本地运行，不上传或打标签。

感谢[苏老师（hmywq）](https://github.com/hmywq)在 [PR #1](https://github.com/Yao-yao271/cortico-world-nether-cabin/pull/1) 提供的原始打包校验脚本、中文发布说明和舞台联调修复。本页沿用其安装、校验与回退流程。
