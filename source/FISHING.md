# 丰城建设路夜市 · 海钓版

主工程是 `work/game` 的 Git `main`。海钓实现提交 `abf6df9`，从港口版 `29eb251` 接续。请保留所有旧版 HTML，接手时以主分支最新提交和本说明为准。`PORT.md` 记载港口导出、地形和门架，`HANDOFF.md` 保留生态版规则。

## 试玩方法

用 Chrome 打开 `outputs/丰城建设路夜市-海钓版.html`，无需服务器和网络。

- 在室外步行时按 **Y** 直达中央栈桥抛竿，或在 **M** 菜单选「栈桥海钓」。已经走到某个钓位时，Y 会使用当地栈桥。
- 自己开车可以按 **P** 再按住 **W** 进港。按 **F** 下车，**M** 选择西、中央或东栈桥导航。在任一栈桥的末段按 **E** 抛竿。坐着、乘车、滑板中、店内、被击倒或手上拿着食物时，要先回到站立空手状态。
- 等浮漂彻底下沉并显示「快提竿」，在 1.65 秒内按 **E**、**空格** 或 **鼠标左键**。轻啄时提竿会落空。中鱼后按住收线，张力接近红区就松手，回落后再按。张力达到 100% 会断线，20 秒未收完会脱钩。
- 结果页 **E** 再抛、**B** 出售鱼篓中全部鱼获、**Q** 收竿。触屏可用提竿、收线、卖鱼和收竿按钮。在海钓中按 **M** 会收竿，再按 **M** 打开菜单。菜单里也能卖鱼、查看图鉴。**P** 之后按 **W** 返回夜市。
- 鱼篓和钱包仅在本次游戏中保留。图鉴只将每个品种的最大重量写入浏览器本地存储 `jl.angler.records.v1`。禁用存储、换浏览器或换 HTML 路径可能导致记录不保留。

## 鱼种与场景

| 鱼种 | 价格范围 | 更易遇到的条件 |
|---|---:|---|
| 小黄鱼 | 6–14 元 | 西栈桥、黄昏 |
| 黑鲷 | 12–24 元 | 西栈桥、微雨 |
| 带鱼 | 10–22 元 | 中央栈桥、夜间 |
| 海鲈鱼 | 18–32 元 | 中央或东栈桥 |
| 石斑鱼 | 32–48 元 | 东栈桥、微雨 |
| 真鲷 | 40–58 元 | 东栈桥、黄昏 |

以上为游戏内的相对权重与价格。收竿后可用 **N** 换天气。新增的三位钓客和两位散步者用于场景氛围，没有独立任务或对话。海上船只沿航线移动，只供观赏。码头有两辆可以驾驶的港务车，按 **F** 上下车，保留了原车队和双向门架。

## 素材和接入

- [Quaternius 的 LowPoly Animated Fish](https://quaternius.itch.io/lowpoly-animated-fish) 采用 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)。原包位于 `work/resources/fish/quaternius-fish.zip`，SHA-256 为 `1FC56D63AE16497ADD1C187D8BAFB430F4D0A1E6D89E04396D23F4B58519AC1C`。
- 在 `work/game` 执行 `node bake_fish.mjs` 可从原始 FBX 重新生成三个 GLB。日常构建直接使用包内 GLB。采样原游泳动作的 10 个姿势，合并多材质为每条鱼一个主体网格，使用 9 组相对形变。Three.js FBXLoader 导入 Fish2 时会把超过四个的顶点权重限制到四个。三套鱼体通过比例与配色表现六个游戏品种，没有逐种还原真实解剖形态。三份 GLB 校验各为零错误、零警告，报告在 `work/fish-validation.json`。
- [Kenney Car Kit](https://kenney.nl/assets/car-kit) 的本地 CC0 模型 `truck-flat.glb` 和 `van.glb` 通过 `python -X utf8 bake_kenney.py` 烘入 `kenney_assets.js`。新增车辆用 `v.portModel`，现有 `v.kind` 仍为 3 辆、`v.special` 仍为 2 辆。两个车位在港区局部坐标 (-30.4, -3.58)、(46.5, -3.58)。
- 海上渔船复用 [SphereX](https://rkspherex.itch.io/low-poly-mini-maps-for-godot-4) 港口东侧船体的 56 个三角形。街区使用原本地人物、MakeHuman 头像、运动系统与 76 段系统语音，保持非血腥。CC0 许可仅覆盖相应素材，实景、店招和语音延用原项目使用范围。
- `fishing.js` 统一处理按键、钓位、交易和记录，`anglingRules.js` 管理咬钩和张力，`anglingHud.js` 绘制海钓界面，`anglingRig.js` 与 `hero.js` 驱动手臂、钓竿、浮漂、鱼线和水花，`fishModels.js` 播放动画并展示鱼获。`quaySigns.js`、`pierFolk.js`、`distantShore.js` 及 `harborBoats.js` 只在港区显示。
- 反重力在独立工作树交付规则、界面、栈桥人物、码头标识、远岸和自动化规则测试。钓具任务超时，Codex 补齐钓具并完成模型转换、动作、输入、交易、载具与整体验证。

## 构建和交接

源码 ZIP 内带仓库外的运行资源、模型、原始包和验证日志。仅复制 Git 工作树会缺少这些资产。Node 24、Python 3.12、Playwright 和本机 Chrome 已验证。在解压目录的 `work/game` 中执行以下命令。

```powershell
npm ci --no-audit --no-fund
node build.cjs
node build.cjs --check
node fishing_rules_test.mjs
python -X utf8 play.py sandbox.py --check
python -X utf8 play.py plus.py --check
python -X utf8 play.py street.py --check
python -X utf8 play.py verify.py --check
python -X utf8 play.py audit.py --check
python -X utf8 play.py smoke.py
python -X utf8 play.py port.py --check
python -X utf8 play.py port_release.py
python -X utf8 play.py fishing_test.py --check
python -X utf8 play.py fishing_release.py
python -X utf8 fishing_touch.py
```

调试版 `work/fishing-check.html` 暴露 `window.sim`，仅用于内部验证。正式版 37,708,758 字节，比港口版增加 280,008 字节。SHA-256 为 `3B9A220FD066B9A2179F981550267756942F964029FFCFB071EB10501997626F`。下一版本同时更新 `build.cjs` 与 `play.py`，保持六组夜市回归、港口与海钓测试。

## 本轮验收

- 原六组回归均通过。61 家店进出，五位骑手借还，鼠标锁定和菜单恢复，76 条语音解码均正常。四个窗口尺寸下夜市 HUD 未检测到重叠，离线检查未记录外部 HTTP 请求或页面错误。
- 港口检查版和正式版两组均通过。同一辆车往返、步行过门、码头和仓库后路、栈桥边界以及港区菜单导航正常。
- 规则测试 8 / 8 通过。覆盖提前提竿、错失咬钩、断线、超时、三栈桥、三种天气、六鱼种与不同帧间隔。
- 海钓检查版使用键盘、鼠标操作两次成功收鱼，售出后验证金额，实测港务皮卡和客货车驾驶、下车与复位。正式版通过快速海钓、鱼获入篓、连续按 B 只结算一次、查看图鉴及开车返回夜市的验证。
- 本机 Chrome 模拟 390 × 844 触控，按下、长按、松手、卖鱼和收竿均正常。重新加载 HTML 后石斑鱼纪录保留。未实测实体手机或其他浏览器。源码包的 checks 目录内附十二份验证日志。
- 生态版与港口版的 SHA-256 和接手前一致。
