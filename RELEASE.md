# 地狱门 · 木头小屋 0.1.0

这是木屋独立发布的第一个版本。支持 Coopanion World API v6，要求 Node.js `>=22.18`。扩展零外部运行时依赖，无需单独安装双宠舞台。

## 这一版可以玩什么

- 用 21 种方块搭前景和背景墙，切换无限建造或配额模式，在工作台试试 7 种合成。
- 从「搭房子」选一套内置蓝图，看小伙伴一起施工。内置 4 套，可另存 8 套自己的设计。
- 从「选演出」点播 8 幕小剧场，也可以把两只小伙伴拖到同一张床上，看看它们合盖一条被子。
- 在「换贴图」里更换壁纸、地狱门和 10 种方块的外观。支持暮色传送门来访和召回。

## 下载、校验与安装

把以下两个文件放在同一目录。GitHub 自动生成的源码包包含开发文件，手动安装请使用这里列出的扩展包。

- `cortico-world-nether-cabin-0.1.0.zip` 内含扩展本体、使用说明和 AGPL-3.0-or-later 许可证。
- `SHA256SUMS.txt` 记录同次构建的 ZIP 校验值。

在下载目录打开 PowerShell，运行下面的命令。校验通过后会解压到一个新目录。若目录已存在，先为这次安装另选空目录，保留旧版。

```powershell
$zip = 'cortico-world-nether-cabin-0.1.0.zip'
$dir = '.\cortico-world-nether-cabin-0.1.0'
$sha = (Get-FileHash -LiteralPath $zip -Algorithm SHA256 -ErrorAction Stop).Hash
if ((Get-Content -LiteralPath .\SHA256SUMS.txt -Raw -ErrorAction Stop).Trim() -ne "$sha  $zip") {
    throw '校验失败，请重新下载同一版本的 ZIP 和 SHA256SUMS.txt'
}
if (Test-Path -LiteralPath $dir) { throw '目标目录已存在，请改用空目录' }
Expand-Archive -LiteralPath $zip -DestinationPath $dir -ErrorAction Stop
```

1. 在 Coopanion 打开「World 扩展 → 扩展市场 → 手动安装」，选择解压后直接含 `package.json` 的目录。使用期间保留该目录。
2. 在主位启用「地狱门 · 木头小屋」，点「打开木头小屋」。默认端口为 `18426`，如已占用，请用面板显示的实际地址。
3. 按 `B` 放一块木头，按 `Esc` 穿门，看到已保存提示后重新进屋，检查方块仍在。完整操作见[扩展使用说明](cortico-world-nether-cabin/README.md)。

## 存档与跨界

首次打开使用默认布局。木屋只在自身扩展数据目录保存 `nether-cabin.json` 和 `nether-cabin-art/`，不会迁移或改写双宠舞台旧存档。更换版本前，先退出木屋并备份这两项。回退时停用新版，按上面的方式选回原目录，按需恢复对应备份。

从双宠舞台穿门时，在主位安装并启用木屋后刷新舞台的扩展列表。来访昵称和外观仅在本次到访期间使用。若原生形象不可用，木屋会用内置形象继续运行。

本版与「猫和肥鱼」0.6.0（`d3eb4ce`）完成了 5 项隔离联调，覆盖穿门、返回、召回和副位离线。舞台的升级说明写的是木屋 `>=0.2.0`。本次验证范围是上述提交的本机接口，原生形象显示和安装流程还需要在测试宿主中验证。

## 维护者打包

在 Windows 仓库根目录运行以下命令。打包使用系统自带的 `tar.exe`，不需要安装 npm 包。

```powershell
node scripts/test.mjs
node scripts/test.mjs --all
node scripts/release.mjs
```

跨界联调需要另行准备舞台，见[联调步骤](README.md#跨界联动测试可选)。打包本身不需要舞台。

脚本先核对版本、Node 要求、World API、入口、描述文件和依赖，再按 26 个文件的白名单生成 ZIP。解压后逐项比对路径与内容，并从解压目录加载入口。只有验证通过才会更新 `out/0.1.0/` 下的 ZIP 和校验清单。发布时将这两份文件配对使用。脚本不上传、不打标签。
