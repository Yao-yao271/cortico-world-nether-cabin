# PROJECT_STATE

## 基本信息

- **项目名称**：地狱门 · 木头小屋 (`cortico-world-nether-cabin`)
- **当前版本**：`0.1.0`
- **远程仓库**：`Yao-yao271/cortico-world-nether-cabin`（GitHub Public · `AGPL-3.0-or-later`）
- **运行要求**：Node.js `>=22.18`，扩展本体零外部运行时依赖（`dependencies: {}`），Coopanion World API v6

## 核心约束

- **独立存档**：扩展数据写入所在扩展数据目录下的 `nether-cabin.json` 与 `nether-cabin-art/`，不读写双宠舞台旧存档，不保存来访角色昵称与外观快照。
- **跨界解耦**：不源码依赖 `cortico-world-duo-stage`；跨扩展联动仅通过 `cortico.twilightPortal` 声明与本机 loopback HTTP 契约（`duo-stage/panels/stage/cabinVisitors`、`directEntry`）通信。
- **测试边界**：核心单元测试必须保持零外部依赖直接可跑；跨界联调通过 `DUO_STAGE_DIR` 按需启用，未提供时干净跳过。

## 关键路径与验证命令

- 扩展包清单：[cortico-world-nether-cabin/package.json](cortico-world-nether-cabin/package.json)
- 扩展入口：[cortico-world-nether-cabin/dist/world.js](cortico-world-nether-cabin/dist/world.js)
- 核心单测：`node scripts/test.mjs`（默认运行 43 项独立用例）
- 全量测试：`node scripts/test.mjs --all`
- 跨界联调：`$env:DUO_STAGE_DIR='<path>'; node scripts/test.mjs --linked`
- UI 冒烟：`$env:DUO_UI_LIB='<playwright-path>'; node scripts/test.mjs --ui`
- 临时试玩：`node scripts/try-cabin.mjs --open`
- 本地打包：`node scripts/release.mjs`（Windows 自带 `tar.exe`），生成 `out/0.1.0/` 下的扩展 ZIP 和 `SHA256SUMS.txt`，详见[发布说明](RELEASE.md)。

## 已定决策

- 从 `猫和肥鱼` 中独立拆出建仓并开源，以 `0.1.0` 作为独立版本起点。
- `checks/` 实测截图与临时压缩包保持 `.gitignore` 忽略，不入库。
- ZIP 根目录直接放置扩展的 `package.json`。只收录白名单文件，发布前解压逐字节比对并加载 `dist/world.js`。扩展文件有增减时同步核对 `package.json` 的 `files` 和 `scripts/release.mjs`。

## 待办池

- [x] 补齐标准扩展压缩包发布脚本（`0.1.0`）与发布说明。
- [ ] 根据实际玩法反馈持续推进下一阶段功能迭代。
