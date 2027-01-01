# 丰城建设路夜市 · 港口版交接说明

2026-12-25　主工程 `work/game`，Git `main`，港口接入 `bdc6578`，界面和正式版检查 `7171070`。接手从本分支最新提交继续。生态版代码 `4170964` 和交接基线 `3b690f9` 均可回溯。旧版说明保存在 `HANDOFF.md` 后半部分。

## 试玩

用 Chrome 打开 `outputs/丰城建设路夜市-港口版.html`。单文件 37,428,750 字节，比生态版增加 1,046,000 字节。无需本地服务器，文件内含港区几何体、地形与语音。

- **P** 在室外调来原有跑车，已驾车时保留当前车辆。按住 **W** 穿过门架。港区再按 **P** 可对准出口，再按 **W** 返回。坐着、进店、被击倒或使用滑板时先回到室外站立状态。
- 自行驾驶可沿街开到夜市花拱门外的丰城港路牌。过门用短暂淡入切换独立区域，原车同行。步行靠近门架按 **E** 往返。
- 沿码头直行，尽头减速左转进仓库环路。**F** 上下车，**M** 选中央栈桥、仓库环路、灯塔防波堤或西侧出口导航，**N** 切换天气。小地图青色虚线指向返程门架。车辆拥堵时使用菜单复位。
- 当前为港区探索版，仓库、船只和灯塔是场景模型。木栈桥适合步行，汽车不可开进海里。夜市的摊贩、任务及巡逻留在街区。港区导航是方向提示，不会逐个绕开货箱。

## 接入与授权

使用 [SphereX 发布页](https://rkspherex.itch.io/low-poly-mini-maps-for-godot-4) 的 Low-Poly Mini Maps for Godot 4 v1.0.0 港口场景。授权原文在下载包的 `LICENSE.txt`，CC0 1.0。此许可仅涉及该资源包。夜市实景几何、招牌及本机系统中文语音另按原项目范围使用。

- 下载原包 `work/spherex-maps.zip`，SHA-256 为 `21D71A128CC043B103881D9C81C02DAC5BA940826326AEF9F78F5D254A927629`。
- Godot 4.7.2 导出在 `work/resources/port/`。GLB 共 4,464,648 字节，42 个静态网格节点和 141 个植被实例节点，共 34,044 个三角面。SHA-256 为 `B13DF174CB139BC00552E532B601026E29C8AA27A92D6E2BAD3792D6814F95A0`。单独交付副本为 `outputs/SphereX-丰城港.glb`。
- Khronos glTF Validator 2.0.0-dev.3.10 验证结果为 0 错误、0 警告、184 条信息（Godot 根节点扩展与未使用的切线），见 `work/port-validate.json`。独立 GLB 保留原有布局。海面、夜景灯光、门架、道路和碰撞由游戏另外加载或生成。
- `export_harbor.gd` 从 `maps/harbor/harbor.tscn` 取出几何、植被和碰撞数据。无界面导出时从场景文本还原 MultiMesh 实例变换，避免所有植被叠在原点。`collision.json` 有 6,272 个地形三角面、87 个盒体和 128 个圆柱体。
- 反重力在独立分支完成导出脚本、海面着色器和小地图初稿。门架分工超时，Codex 实现门架、场景接入与玩法，修正导出、灯光、道路和碰撞并进行离线验证。

## 维护要点

1. 后续版本在 `build.cjs` 和 `play.py` 同时更换目标名，保留以前所有 HTML。生态版 SHA-256 为 `D08AC4656A3A05D14CEB7BD960597F1360C169CE0B185BDDAE662A55E1C2FE53`。
2. 保留生态版红线。复用本地 CC0/MIT 资产和已有 76 条系统中文语音，零外部 HTTP 请求，保持非血腥。不要新增或挪用 `v.kind`，三辆原有 Kenney 车辆使用该字段。特殊车辆继续使用 `v.special`。不修改原六组回归来规避失败。
3. `portGround.js` 用世界坐标 z < -350 区分港区，局部 z 等于世界 z 加 500。夜市门在 (0, 62)，港口门在局部 (-41, -7)。`crossing.js` 保留驾驶车辆对象，选无碰撞的出口位置。`world.js` 负责地形采样、相机避障、载具俯仰和水岸边界。
4. `harbor.js` 使用内联 gzip GLB、GLTFLoader 和合并几何体，按顶点色渲染并投射路面标线。仅在游戏中移动部分货箱和桶，`cargoShift` 同步改变视觉和碰撞。换源地图后重新核对 Detail 网格范围、碰撞顺序与地形采样对角线。`sea.js` 为动态水面，`gates.js` 为门架，`harborRadar.js` 和 `hud.js` 绘制地图及导航。
5. `work/game` 是代码仓库。仅克隆 Git 会缺少仓库外的游戏资产。源码包另含构建所需资源及原始 SphereX 压缩包，无需再次下载或安装 Godot 即可打包。

## 构建和测试

在解压目录的 `work/game` 下执行。验证环境为 Node 24、Python 3.12、Playwright 和本地 Chrome。检查版 `work/port-check.html` 暴露 `window.sim`，只用于调试。

```powershell
npm ci --no-audit --no-fund
node build.cjs
node build.cjs --check
python -X utf8 play.py sandbox.py --check
python -X utf8 play.py plus.py --check
python -X utf8 play.py street.py --check
python -X utf8 play.py verify.py --check
python -X utf8 play.py audit.py --check
python -X utf8 play.py smoke.py
python -X utf8 play.py port.py --check
python -X utf8 play.py port_release.py
```

重新导出仅在修改 Godot 源场景时需要。以下命令使用本机 Godot 可执行文件位置，在新目录生成待核对的模型。

```powershell
Expand-Archive -LiteralPath ../spherex-maps.zip -DestinationPath ../reexport-source
$dest=(New-Item -ItemType Directory -Force ../port-reexport).FullName
$gd=(Resolve-Path ./export_harbor.gd).Path
& ../godot-harbor/Godot_v4.7.2-stable_win64_console.exe --headless --path '../reexport-source/low-poly-mini-maps-godot4-1.0.0' --script $gd -- $dest
```

## 最终离线核验

在本机 Chrome 离线环境实测，原 6 组保持原脚本，另加港口检查版与正式版各一组。源码包的 `checks/` 保留 8 份日志。正式版 SHA-256 为 `F608EAC0250B57D3F4F465C2F153873E1002827929A410B590ED8C3EBAC75DE4`。

| 验证项 | 结果 |
|---|---|
| sandbox | 通过。市民、巡逻、救护、雨天、空间声及四种视口检查 |
| plus | 通过。武器、载具、物品及故事 |
| street | 通过。主角、5 名骑手借还、滑板及鼠标锁定 |
| verify | 通过。61 / 61 店门往返，交易、击倒恢复与载具 |
| audit | 通过。边界、隔墙遮挡、四种视口，页面错误和外部 HTTP 请求均为 0 |
| smoke | 通过。正式版 76 条语音可解码且有信号，交谈、导航与背包正常 |
| port | 通过。同一辆跑车往返、下车、步行往返和海岸边界。按 0.1 米间隔抽查码头与仓库后路中心线，未发现碰撞阻塞 |
| port_release | 通过。正式版无调试入口，使用 P 键进港，切换天气、选择中央栈桥导航并用菜单发起返程。返程提示与其他界面在四种窗口尺寸下无重叠 |

另以汽车碰撞半径对仓库环路两端的四段圆弧及侧路抽查 504 个位置，碰撞拦截为 0。手机尺寸使用浏览器模拟。尚未实测移动设备或其他浏览器，也没有对所有车型、极端停车位置和每条支路逐一验收。
