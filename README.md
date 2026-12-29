# 地狱门 · 木头小屋 (`cortico-world-nether-cabin`)

独立 Coopanion World API v6 像素风沙盒世界扩展（当前版本 `0.1.0`），零外部运行时依赖、零额外模型 Token。

[安装与发布说明](RELEASE.md) · [扩展包说明](cortico-world-nether-cabin/README.md) · [项目状态](PROJECT_STATE.md) · [许可证](LICENSE)

## 安装 0.1.0

将 `cortico-world-nether-cabin-0.1.0.zip` 解压到单独的固定目录。在 Coopanion 的「World 扩展 → 扩展市场 → 手动安装」中选择直接含有 `package.json` 的目录，在主位启用木屋即可。无需安装双宠舞台或运行 `npm install`。

## 目录结构

- `cortico-world-nether-cabin/`：Coopanion World 扩展本体（`dist/` 服务端与状态存储、`web/` 像素沙盒前端与控制面板、`assets/`、`describe.json`、`package.json`）
- `tests/`：独立单元测试、跨界传送门联调测试与 Playwright UI 检查脚本
- `scripts/`：测试、临时试玩与发布打包脚本

## 打包

在仓库根目录用 Windows 自带的 `tar.exe` 和 Node.js `>=22.18` 执行以下命令。

```powershell
node scripts/release.mjs
```

脚本核对清单、零运行时依赖和 World API v6，按白名单打包，解压逐文件比对并加载入口。通过后在 `out/0.1.0/` 生成 ZIP 与 `SHA256SUMS.txt`。使用方法见[发布说明](RELEASE.md)。

## 运行测试

需要 Windows / Node.js `>=22.18`。在仓库根目录执行：

```powershell
# 运行独立核心单元测试（43 项，零外部依赖）
node scripts/test.mjs

# 运行全部测试（含可选跨界联调；未配置 DUO_STAGE_DIR 时自动跳过联调）
node scripts/test.mjs --all
```

### 跨界联动测试（可选）

以下示例将 `DUO_STAGE_DIR` 指向单独检出的双宠舞台仓库。首次使用时只给舞台子目录安装锁定依赖。已有可用依赖时可跳过第二行。

```powershell
$env:DUO_STAGE_DIR = 'D:\path\to\cortico-world-duo-stage'
npm.cmd ci --prefix "$env:DUO_STAGE_DIR\cortico-world-duo-stage" --ignore-scripts --no-audit --no-fund
node scripts/test.mjs --linked
```

`DUO_STAGE_DIR` 也可直接指向含 `dist/stage-server.js` 的扩展目录。`--linked` 未指定时会尝试同级仓库。`--all` 仅在指定目录后加载舞台。两项 Edge 联调还需 `DUO_UI_LIB`，并分别需要 `CABIN_NATIVE_CONSOLE_PORT` 和 `COOPANION_DESKTOP_PET_WEB`。

### Playwright UI 冒烟检查（可选）

```powershell
$env:DUO_UI_LIB = 'C:\path\to\node_modules\playwright'
node scripts/test.mjs --ui
```

### 本地临时试玩

```powershell
node scripts/try-cabin.mjs --open
```

试玩使用本地临时目录，不写入日用桌宠存档。若 `DUO_STAGE_DIR` 或同级仓库中有可用的「猫和肥鱼」双宠舞台，且能找到原生猫和鲸的素材，则一并挂载舞台。其余情况使用木屋内置形象。

## 许可证

AGPL-3.0-or-later
