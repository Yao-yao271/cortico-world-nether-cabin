# 地狱门 · 木头小屋 (`cortico-world-nether-cabin`)

Coopanion World API v6 扩展。版本 `0.2.0`「木屋之夜」加入客厅。进屋按 **G** 就能看两只桌宠下棋、换电视台或听唱片。保持「自主玩耍」时，双宠会自己相约。日常聊天可查询战绩、邀请对局、派工采集、制作工具和建家。选择 `chat-host` 和 `chat-guest` 并互填控制台端口可共享一间屋。继续支持独立双宠接管与归还、全屏后台自主玩耍和「猫和肥鱼 · 双宠舞台」原窗跟进。可选双宠模型商量会进入各自的主会话并可能计费。

![地狱门 · 木头小屋 0.2.0 客厅](cortico-world-nether-cabin/assets/parlor.png)

[安装与发布说明](RELEASE.md) · [扩展包说明](cortico-world-nether-cabin/README.md) · [口袋手机预留接口](docs/pocket-bridge.md) · [项目状态](PROJECT_STATE.md) · [许可证](LICENSE)

## 安装与打包

将 `cortico-world-nether-cabin-0.2.0.zip` 解压到单独的固定目录。在 Coopanion 的「World 扩展 → 扩展市场 → 手动安装」中选择直接含有 `package.json` 的目录，在主位启用木屋即可。无需安装双宠舞台或运行 `npm install`。

从源码打包时，在 Windows 仓库根目录用 Node.js 22.18 或更高版本执行以下命令。

```powershell
node scripts/release.mjs
```

脚本使用系统自带的 `tar.exe`，按白名单打包，解压逐文件比对并加载入口。通过后在 `out/0.2.0/` 生成 ZIP 与 `SHA256SUMS.txt`。校验、安装和回退步骤见[发布说明](RELEASE.md)。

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

默认使用 Windows 上的 Edge 应用窗口。缺少 Edge 或启动失败时尝试默认浏览器。命令行试玩不会开启日用桌宠的透明宿主。两只伙伴在「自主玩耍」和互动模式下空闲时会寻找空地建家。按 **H** 开始、暂停或继续，按 **Ctrl+Z** 撤回整栋新屋。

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
node scripts/test.mjs --all
node scripts/test.mjs --ui
```

`--all` 会按可用环境跳过缺少舞台、浏览器或原生形象的用例。`--ui` 分八组覆盖建造存档、独立桌面与模拟透明窗口、陪伴面板、双宠手记与缩放、积木接力与搬运、自主建家与中途恢复、双端商量与手选出发、客厅棋局和影音。截图输出到忽略的 `checks/`。

### 跨界联动测试（可选）

`DUO_STAGE_DIR` 可以指向单独检出的舞台仓库，也可以直接指向含 `dist/stage-server.js` 的扩展目录。首次使用源码仓库时，如扩展子目录含 `package-lock.json` 且尚未安装依赖，可执行以下命令。

```powershell
$env:DUO_STAGE_DIR = '<双宠舞台仓库目录>'
npm.cmd ci --prefix "$env:DUO_STAGE_DIR\cortico-world-duo-stage" --ignore-scripts --no-audit --no-fund
node scripts/test.mjs --linked
```

只有显式联调 `--linked` 或带 `--paired`、`--figures` 的试玩会在没有指定目录时查找同级舞台。默认测试与 `--all` 仅在指定目录后加载舞台。指定的路径无效时不会改用同级仓库。原窗跟进用例需要带 `web/cabin-view.js` 的舞台。

## 贡献

感谢[苏老师（hmywq）](https://github.com/hmywq)在 [PR #1](https://github.com/Yao-yao271/cortico-world-nether-cabin/pull/1) 中提供标准 ZIP 打包、SHA256 校验与中文发布说明，并修复中文路径和联调隔离问题。0.2.0 在这套流程上增加了客厅资源、聊天工具和环境提示词检查。其他贡献者见[扩展包说明](cortico-world-nether-cabin/README.md)。

## 许可证

AGPL-3.0-or-later
