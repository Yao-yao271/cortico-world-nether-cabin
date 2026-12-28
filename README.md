# 地狱门 · 木头小屋 (`cortico-world-nether-cabin`)

独立 Coopanion World API v6 像素风沙盒世界扩展（当前版本 `0.1.0`），零外部运行时依赖、零额外模型 Token。

[扩展包说明](cortico-world-nether-cabin/README.md) · [项目状态](PROJECT_STATE.md) · [许可证](LICENSE)

## 目录结构

- `cortico-world-nether-cabin/`：Coopanion World 扩展本体（`dist/` 服务端与状态存储、`web/` 像素沙盒前端与控制面板、`assets/`、`describe.json`、`package.json`）
- `tests/`：独立单元测试、跨界传送门联调测试与 Playwright UI 检查脚本
- `scripts/`：测试运行脚本与本地沙盒试玩脚本

## 运行测试

需要 Windows / Node.js `>=22.18`。在仓库根目录执行：

```powershell
# 运行独立核心单元测试（43 项，零外部依赖）
node scripts/test.mjs

# 运行全部测试（含可选跨界联调；未配置 DUO_STAGE_DIR 时自动跳过联调）
node scripts/test.mjs --all
```

### 跨界联动测试（可选）

如果本地已检出 `cortico-world-duo-stage` 仓库，可通过环境变量指定其路径以运行跨界传送门联调：

```powershell
$env:DUO_STAGE_DIR = 'D:\path\to\cortico-world-duo-stage'
node scripts/test.mjs --linked
```

### Playwright UI 冒烟检查（可选）

```powershell
$env:DUO_UI_LIB = 'C:\path\to\node_modules\playwright'
node scripts/test.mjs --ui
```

### 本地临时试玩

```powershell
node scripts/try-cabin.mjs --open
```

默认以独立模式在本地临时目录启动试玩，不写入日用桌宠存档；若同时设置了 `DUO_STAGE_DIR`（且存在原生桌宠素材目录），则一并挂载「猫和肥鱼」双宠舞台以试玩跨界穿门。

## 许可证

AGPL-3.0-or-later
