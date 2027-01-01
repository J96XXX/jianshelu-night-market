# 当前交接 · 每晚源码备份（2027-01-01 23:58 CST 快照）

本目录 `source/` 是《丰城建设路》源码的每晚备份（源：云机 `workspace/pirten-game/work/game/`），不含任何 Key/密码/令牌，不含 `node_modules/`、`outputs/` 大构建产物、`.mecha/`、`logs/`。快照时载具/武器会话仍在改文件，本备份为该时点版本，最新进度以云机源码与当晚阶段报告为准。

## 当前版本（线上）
- 线上最新部署：Survival 主角版（GitHub 仓库 main `ee55a97`，2027-01-01 23:51 CST，Deploy Survival hero）；此前同晚 23:14 部署人物素材版（Army Girl NPC + 海滩比基尼换装）。
- 今日已落盘：P0 稳帧、P1 光影、圣托里尼集成、画质迭代多轮、机甲「海隼07」跨海/自由飞/自由降落与脉冲炮、人物素材与 Survival 主角替换。报告见本目录 `STAGE-REPORT-*.md`（最新 `STAGE-REPORT-SURVIVAL.md`、`STAGE-REPORT-ASSETS.md`）。
- 主链接（国内单链接）：https://jianshelu-night-market.pages.dev ；GitHub Pages 同步：https://j96xxx.github.io/jianshelu-night-market/ 。联机中继保留 `wss://minigames-relay.prong-jackrabbit.workers.dev`，勿改。
- 真机帧率/触控/听感/跨设备联机仍待用户实机验收，未验不称通过。

## 队列（QUEUE.md，用户定）
1. P0 稳帧
2. Fab 素材 GLB 减面：人物模型+动作第一优先，其次载具、武器，不遗漏
3. 圣托里尼集成
4. P1 光影
5. 画质天花板持续
- 追加：海边比基尼女郎 NPC（已落盘）、主角定版 Survival Character（已接入部署）、路人增加不同类型美女 NPC 避免同质化。每步汇报。

## 纪律（保权重第一，高于速度/并行/进度）
- Pirten 6.3 单会话只做一个可独立验证任务，15~100 次 API 调用，正常收尾写交接；不中断正在跑的会话（做错也不杀，先问用户）、不连环 resume、不凑轮次、不压缩上下文；429 硬停冷却。
- 合规并行前提：每条会话独立模块、范围不重叠、不重复派发、各自端到端验证完整收尾；双头调度防同题重复。
- 云机内存门禁：可用 ≥350MB 跑轻量单会话；6.3 只读改文件+分步落盘，禁构建打包/截图浏览器/全量单测，限堆轻量单测，部署由监工轻量执行；截图验收可跳过并注明。
- 源码只进用户逐项批准的 Pirten 隔离目录；新项目进 Pirten 前先拦一句确认。沙盒保持开启。

## 部署方式（监工执行）
1. 构建：`npm run build`（机甲入口 `node build.cjs --mecha`），拆分 `python3 air/qa/split.py`；正式单页 ≤42,000,000 字节，拆分单文件严格 <25MiB，检查包（暴露 window.sim）禁止发布。
2. Cloudflare Pages：在当期 `outputs/<release>/` 先 `bash publish.sh --check-only`，再 `bash publish.sh`（wrangler pages deploy，项目 `jianshelu-night-market`）；上传后只重试 `verify-production.sh` 核验，不重复上传。
3. GitHub Pages：同步更新本仓库根目录 `index.html`、`game.js` 等站点文件；`source/` 仅为源码备份，不参与站点发布。
4. 回滚：取上一期 release 的 `pages/` 与 sha256 清单，保留固定中继。

---

# 当前交接 · 画质迭代第2轮已部署（2027-01-01）
WebGPU 机甲材质动态日月光/面板细缝/刷纹/雨天清漆，报告 STAGE-REPORT-QUALITY2.md，发布 outputs/mecha-quality2-release/，单页 41,915,061B，只换 game.js，国内单链接 https://jianshelu-night-market.pages.dev 线上哈希一致。WebGL2 回退材质未升级，GPU 实绘/真机未验。持续画质迭代下一轮待开，保权重纪律不变。

# 历史交接 · 海隼 07 第四阶段 · 低空、涉水与召回

从 `work/game` 继续。先读[第四阶段报告](STAGE-REPORT-MECHA4.md)、[监工部署及回滚清单](outputs/mecha-stage4/DEPLOY.md)和[海空接口 v4](CONTRACT.md)。**源码已落盘，未构建、未拆分、未访问线上、未部署。** 按用户说明，当前线上基线为已集成 A/B/C 的 [C 版](outputs/laneC-release/DEPLOY.md)。历史章节的键位、产物和线上判断仅适用于当时。

- **操作**　室外步行 I 或菜单开机库，Enter 确认，Esc 关闭。进场 X 可取消，抵达后靠近按 F /「上机」。空格 / C 升降，W / S 推进制动，E 就地落地或涉水，涉水时空格起飞。R 换目标、Q 领航、V 视角、F 俯瞄、左键 / J 开火。落地探索可再召回。X 中止航程或结束高处探索。
- **代码**　主入口 `main.js`、`air/index.js`。局部跟随见 `air/terrain/skim.js`，涉水见 `air/flight/water.js`，机库落点和入场见 `air/recall.js`。沿用原地面碰撞、桥上车流、画质分档、钓鱼和房间边界。
- **验证**　[13 组限堆串行轻测](outputs/mecha-stage4/qa/light.tsv) 60/60 通过，另有[入口检查](outputs/mecha-stage4/qa/entry.log)。没有浏览器、截图、全量测试或真机回归。监工重点复核夜市窄街、主桥横穿、岸边和平台、手机多指、GPU 实绘、流送峰值、海钓与双端房间。
- **发布**　由监工在允许构建的环境执行 `npm run build` 后运行 `python3 air/qa/split.py`。脚本已指向 `outputs/mecha-stage4/`。现有 `.mecha/` 旧包不得当作第四阶段。正式单页最多 42,000,000 字节，拆分单文件严格小于 25 MiB。预计仅成对换根目录 `index.html`、`game.js`，须先对比清单。回滚取 [C 版 pages](outputs/laneC-release/pages/)，保留固定中继。完整命令和门禁见部署清单。

---

# 历史交接 · 海隼 07 第三阶段 · 自由降落与脉冲炮

从 `work/game` 继续。先读[第三阶段报告](STAGE-REPORT-MECHA3.md)、[部署及回滚清单](outputs/mecha-stage3/DEPLOY.md)和[海空接口 v3](CONTRACT.md)。**本地已收尾，尚未部署。** 线上基线按用户说明为第二阶段瘦身版，部署由监工执行。

- **发布**　[完整站点](outputs/mecha-stage3/pages/)有 121 个文件，[SHA-256 清单](outputs/mecha-stage3/pages.sha256)已核验。相对[瘦身版](outputs/mecha-slim/pages/)同批更新根目录 `index.html`（91,108 字节）和 `game.js`（2,239,100 字节），其余 119 项未变。保留 `wss://minigames-relay.prong-jackrabbit.workers.dev`。不要上传离线单页、检查包或报告。
- **操作**　I 或菜单起飞。低速巡航时 E /「降落」就地着陆，再按 E 或操纵可复飞。R / Q 保留两点领航。落地步行后靠近机甲按 I /「登机起飞」。屋顶、山地、平台探索可在暂停菜单返回上次地面。飞行中 X 中止。
- **开火**　巡航中鼠标或方向键瞄准，左键 / J 发射，右键 / F 俯瞄。触屏拖动瞄准，点「俯瞄」「开火」。本次修复了地面 HUD 误改飞行「上升」标签的问题。
- **验证**　[5 组机甲轻测](outputs/mecha-stage3/qa/light.tsv) 25/25 通过，[串行语法检查](outputs/mecha-stage3/qa/syntax.tsv) 30/30 通过。尾焰已加覆盖区域内插值和 UV 限幅。无浏览器、截图或真机验证，电脑端频闪是否消失、触屏多指、听感、帧率、夜市、海钓和双端联机仍待实机复核。
- **构建记录**　本次按用户收尾指令以 `NODE_OPTIONS=--max-old-space-size=384` 串行轻测，仅依次执行 `npm run build` 和 `python3 air/qa/split.py` 产包。拆分默认输出已改为 `outputs/mecha-stage3/`。`.mecha/game.html` 是本期正式单页，`.mecha/game-check.html` 仍为旧检查包，禁止发布。瘦身版回滚原件保留在 `outputs/mecha-slim/`。下方路径、限制和验收结论按各自历史阶段理解。

---

# 历史交接 · 海隼 07 全图自由飞 · 第二阶段瘦身版

首读[瘦身报告](SLIM-REPORT.md)与[监工部署清单](outputs/mecha-slim/DEPLOY.md)。本地交付，部署由监工执行。站点目录为 [pages/](outputs/mecha-slim/pages/)，第一阶段基线换 `index.html`、`game.js`，第二阶段基线只换 `game.js`。检查包仅留本地。

瘦身版当时的低内存收尾只读改文件，轻量单测按 `NODE_OPTIONS=--max-old-space-size=384` 串行执行，未重新构建、打包、启动浏览器、截图或执行全量单测。

---

# 历史交接 · 海隼 07 全图自由飞 · 第二阶段

首读[第二阶段报告](STAGE-REPORT-MECHA2.md)和[监工部署清单](outputs/mecha-stage2/DEPLOY.md)。当前源码使用 [CONTRACT.md v2](CONTRACT.md)。本期仅本地交付，部署由监工执行。

- I 或菜单起飞。可以掠过两处起降点。R 或点击顶部目标切换港口西栈桥和西礁岛，Q 或点击领航引导着陆，X 中止。
- 增量在 `outputs/mecha-stage2/patch/`，以第一阶段拆分版为底，只覆盖 index.html 和 game.js。合并校验用 `outputs/mecha-stage2/pages.sha256`。禁止将两文件补丁直接作为整站。历史 .mecha/game.html 和 game-check.html 仍是第一阶段。
- 13 组限堆单测 174 项通过，4 个 GLES 3 程序编译链接通过。按用户硬令跳过截图、浏览器、大构建和实绘性能测试。下一步由监工按清单发布、复核。

---

# 历史交接 · 海隼 07 跨海飞行 · 重构第一会话

从 work/game 继续。基线为第 12 阶段复核版。先读 [本期报告](STAGE-REPORT-MECHA.md) 与 [冻结契约 v1](CONTRACT.md)。以下历史章节保留，当前交付以此段为准。

- 游戏内按 I 或 M 菜单选择「机甲起飞」，港口至原地图西礁岛。W 推进、S 制动、A/D 转向、空格/C 升降、Shift 加力、Q 领航、V 视角、M 暂停、X 中止。岛上可返航。也可用网页参数 `?flight=1` 进入飞行。
- 正式版在 [丰城建设路夜市-海隼07跨海飞行版.html](outputs/mecha-stage1/丰城建设路夜市-海隼07跨海飞行版.html)。双站使用 [pages 目录](outputs/mecha-stage1/pages/) 的全部 121 个文件，最大 15,210,366 字节。监工负责部署，当前没有修改站点。保留 `wss://minigames-relay.prong-jackrabbit.workers.dev`。发布前在 pages 目录运行 `sha256sum -c ../pages.sha256`。清单和分片顺序见 [delivery.json](outputs/mecha-stage1/delivery.json)。
- 现有正式构建与检查构建分别在 `.mecha/game.html` 和 `.mecha/game-check.html`。检查包暴露 window.sim，禁止发布。仅在后续允许构建并具备内存时运行 `node build.cjs --mecha` 和 `node build.cjs --mecha --check`。现有包可以用 `python3 air/qa/split.py` 分段提取并逐字节校验。换包时为下一阶段另设输出目录，保留本期副本。
- 本次低内存收尾仅运行限堆 Node 单测。813 项通过，1 项单页体积断言失败，3 项未完成，见 [明细](outputs/mecha-stage1/qa/units.tsv)。旧单页上限超出 17,476 字节，拆分版每文件均小于 25 MiB。待解决单页体积并补验完整街区交互和 release_test.mjs 两项。轻量复验入口为 `python3 air/qa/light.py`。
- 早前桌面和触控模拟往返均已落地。按用户批准跳过截图，实绘 FPS、分区切换帧尖峰、跨设备联机及全量场景均未验。固定视角草稿在 air/qa/，仍需补全计时与视觉验收。内存限制解除前不要启动截图、浏览器、场景回放或重构建。

## 下一阶段三车道

1. A 在 air/pipeline/ 负责渲染与测量。当前后端为 WebGL2。验证 WebGPU 材质与设备回退、画质分档、昼夜氛围和实绘切区尖峰。
2. B 在 air/ocean/ 负责海洋。优先统一港湾与远海波形、昼夜反射方向、浅滩与桥墩泡沫，保护钓鱼相位。
3. C 转向建筑道具，建议独占 air/props/。制作机坪、落点信标、屋顶及港岛道具，验收远近细节、合批、碰撞净空与分区释放。

本期契约 C 仍为 air/flight/。下一阶段由集成方先登记 v2 的道具接口，再将现有机甲飞行目录改为共享只读，保持已有入口。三车道只写各自目录，共享入口、地面玩法、地图、构建和中继由集成方维护。依次合入 A、B、C，每步保留可玩版本。

---

# 本轮整晚 8 至 10 阶段交接

按当前 work/game 源码继续。阶段 8 和 9 已落盘，详见 [本轮审计及命令](NIGHT-AUDIT.md)。阶段 10 继续检查联机触控、全量回归及拆分版。旧版本说明与 FISHING.md 留作历史参考。当前按键以 CONTROLS-AUDIT.md、游戏内帮助与源码为准，勿将历史海钓命令当成当前发布入口。

---

# 丰城建设路夜市 · 海钓版

当前接手请先读 [海钓版交接说明](FISHING.md)，其版本、构建目标和验证命令优先。下方为原有港口与生态版说明。

---

# 丰城建设路夜市 · 港口版（历史）

从 `main` 接手请先阅读 [港口版交接说明](PORT.md)，其中记录了当前构建目标、地图资产位置、测试和恢复方法。以下保留生态版历史说明与继承的约束，版本号、构建目标和测试入口以港口版为准。

---

# 丰城建设路夜市 · 生态版交接说明（历史）

更新于 2026 年 12 月 25 日。**接手请以「生态版」（Git `main` 分支 HEAD `4170964`）为基线**。原街头版、扩展版及更早版本仅供回退与对照，**严禁覆盖**。

---

## 一、运行环境、版本演进与硬性约束

- **本机根目录**：`C:\Users\Administrator\Documents\Codex\2026-12-24\new-chat-3`
- **主工程目录**：`work/game`（Git `main` 分支，切勿使用 `work/` 下其他旧分工副本目录）
- **正式离线交付**：双击 `outputs/丰城建设路夜市-生态版.html`（Chrome / Edge 离线打开，已内嵌街区、模型、贴图、系统中文语音与环境声，零外部 HTTP 请求）
- **检查版输出**：`work/eco-check.html`（仅用于自动化测试，会暴露 `window.sim`，**禁止当作正式版交付**）
- **原街头版交接文档**：`outputs/建设路夜市-反重力续作说明.md`（保留原样未改动）

### 版本演进与体积对照

| 版本 | Git Commit | 正式版 HTML | 文件大小（字节） | 核心里程碑 |
|---|---|---|---|---|
| 互动版 / 动作光影版 | `8a5584e` 等 | `outputs/丰城建设路夜市-互动版.html` 等 | `34,993,557` / `35,243,985` | 街景、61 扇店门、75 摊位、基础战斗与光影 |
| 街头版 | `1338d87` | `outputs/丰城建设路夜市-街头版.html` | `36,345,767` | MakeHuman 主角、自由鼠标视角、借骑 5 名骑手、滑板 |
| 扩展版 | `a570b8f` | `outputs/丰城建设路夜市-扩展版.html` | `36,682,202` | Kenney 武器/汽车、滑板开火、4 位故事 NPC、桌边就座 1.5×、掉落金币、商品真实逻辑 |
| **生态版（当前）** | **`4170964`** | **`outputs/丰城建设路夜市-生态版.html`** | **`36,382,750`** | **Yuka 市民生态、1–3★ 治安巡逻 & 救护车、微雨霓虹涟漪 & 雨伞、3D 空间声场、NPC MakeHuman 头像、二进制 gzip 瘦身（比扩展版净减 `299,452` 字节 / ~`300 KB`）** |

### 必须遵守的硬性约束
1. **绝不覆盖旧版输出**：继续开发下一版本时，请另存新文件名（例如 `outputs/丰城建设路夜市-漂移版.html`），并同步更新 `work/game/build.cjs` 与 `work/game/play.py`。
2. **第一原则：有开源 CC0/MIT 资源绝不造轮子**：优先盘活 `work/resources/` 下已下载的 CC0 资产（见第七节）。
3. **100% 离线零 HTTP 请求**：运行时不得访问 CDN、云语音或外部图片；纹理/GLB 需内联或 Base64/gzip 打包进单文件 HTML。
4. **复用现有语音**：继续复用 `work/voices.json`（76 条本地系统中文语音），禁止新增云端 TTS。
5. **非血腥基调**：打击、震荡冲击炮、治安巡逻、救护车救援均保持非血腥、街机化表现。

---

## 二、当前完整玩法与按键验收清单

1. **基础移动、视角与交互**
   - `WASD` 移动、`Shift` 奔跑、`Space` 跳跃、`V` 切换视角、`Z` 回正视角、`H` 隐藏界面、`C` 人物近景（`H` 隐藏后环看正脸）、`J` 跳舞。
   - 点击画面锁定鼠标，`L` 切换锁定，`Esc` 释放；未锁定时将光标移到左右边缘可连续转向；`M` 菜单可调灵敏度（`0.35–2.40×`，存入 `localStorage`）。
   - `E` 互动 / 购物 / 进店 / 故事交谈 / 桌边就座 / 缴治安罚单，`X` 出店或起身，`Q` 交谈，`T` 挑衅，`B` 随身背包。
2. **滑板与 7 武器轮盘（滑板可战斗）**
   - `K` 取/收滑板（`W` 蹬地、`S` 刹车、`A/D` 转向、`Space` 起跳）。
   - 步行与**滑板状态**均支持 `Tab` 7 槽位径向武器轮盘 / `1–7` 快切 / 滚轮 / 右键瞄准 / 左键开火 / `R` 换弹：
     - `1 徒手`、`2 半自动手枪`、`3 冲锋枪`、`4 霰弹枪`
     - `5 战术步枪`（Kenney `blaster-d.glb`）
     - `6 脉冲卡宾`（Kenney `blaster-n.glb`，青色曳光）
     - `7 震荡冲击炮`（Kenney `blaster-q.glb`，非血腥扩散冲击波 AoE）
3. **载具库与特种车**
   - `F` 靠近骑手借骑（共 5 名流动骑手，M 菜单复位可归还全部车辆），或驾驶停放车辆；`G` 鸣笛。
   - 民用车（Kenney `car-kit`）：`街跑双门轿跑`（`sports`）、`夜市出租车`（`taxi`）、`配送厢车`（`delivery`）及原电动踏板车/电动汽车。
   - 可驾驶特种车（停放于空阔路段，用 `v.special` 字段标记）：`夜市治安巡逻车`（`-1.20, -72.0`）、`夜市急救救护车`（`1.20, -158.0`），驾驶时按 **`G` 开关红蓝/红白警笛爆闪**。
4. **4 位特殊故事 NPC 与 7 处折叠桌**
   - `老陈 · 退休修表匠`（`-2.45, 37.5`：带 1 杯茉莉奶茶，奖 `¥40`；配金丝圆框眼镜）
   - `阿杰 · 街头滑板手`（`2.35, 8.5`：完成 1 次滑板起跳，奖 `¥35` + 滑板提速 `15%`）
   - `林晚 · 夜市摄影师`（`-2.35, -66.0`：在 3 家不同摊位消费，奖 `¥50` + 限量夜市胶片）
   - `周叔 · 广场吉他老炮`（`2.45, -173.5`：击破 3 个金星气球或在周叔旁按 `J` 跳舞，奖 `¥60` + 满血）
   - 街边 7 张折叠桌与塑料凳（源于 `city2.gz` 实景坐标）：靠近按 `E` 入座，按 `B` 吃喝享 **`1.5×` 体力与 Buff 加成**并在桌面生成 3D 食物模型。按 `WASD / Space / E / X` 起身。
5. **掉落金币与全商品真实逻辑**
   - 击倒路人掉落 3 枚弹跳旋转 3D 金币（`15s` 单 NPC 冷却，`1.85m` 磁吸拾取，小地图黄点）。
   - 饮品/小吃赋予 `清爽`（提速）、`提神`（射速/换弹加快）、`回元`（持续回血）Buff；`清凉急救包`（`+45 HP` + `5s` 免疫）；`手绘夜市明信片`（导航最近未破金星气球）；`剑邑随身笔记本`（打开 4 位故事与统计手账）；`丰城纪念袋`（靠近路人按 `B` 赠送消气并推荐未打卡摊位）；外套 `15%` 减伤；鞋类提升跑速/跳跃/滑板速度。
6. **Yuka 市民自治生态（生态版新增）**
   - 43 名流动市民由 `Mugen87/yuka`（`EntityManager` + `Vehicle` + `StateMachine` + `ArriveBehavior`）驱动，自主切换：`Stroll` 闲逛、`Browse` 摊前点单拿 3D 小吃、`Dine` 在折叠桌对坐吃喝聊天（播放 `Sitting_Talking_Loop`）、`WatchMusic` 围观周叔弹吉他、`RainShelter` 雨天骑楼避雨。
   - 开局预置 2 桌共 4 名市民对坐聊天用餐（`tables[1]` 与 `tables[3]`），**`tables[0]`（`-3.251, 28.89`）始终留空**给玩家。
7. **1–3★ 治安巡逻 & 急救车救援（生态版新增）**
   - 阈值：`1★ >= 20`、`2★ >= 48`、`3★ >= 76`（徒手单挑 KO `+12` 不触发通缉；持械/撞车 KO `+26`；当街鸣枪 `+6`；震荡冲击炮 `+22`；击破金星气球 `+0`）。
   - `1★` 巡逻员吹哨劝导，靠近按 `E` 缴罚单（`¥15 × 星级`）平息热度；`2★–3★` 出动 AI 巡逻警车追踪（不改动 `world.vehicles`）；**钻进任意 61 家店铺室内以 `-24/s` 快速消星**。
   - 市民倒地后延迟 `1.4s` 呼叫 AI 急救车，距 `22m` 驶来展开薄荷绿光环唤醒倒地街坊。
8. **动态微雨霓虹 & 3D 空间声场（生态版新增）**
   - 按 **`N`** 键或在 `M` 菜单一键切换 `晴夜 / 微雨 / 黄昏`。
   - 微雨模式启用 GPU 实例化 `1,350` 条斜雨丝（自动裁剪出两侧骑楼与店铺室内）、扩张湿街 `Reflector` 水洼与双层同心圆雨滴涟漪；约 55% 路人撑起彩色 3D 雨伞，45% 跑入骑楼屋檐避雨。
   - WebAudio 3D 空间声场：`ctx.listener` 随相机同步，含 3 路最近热食摊铁板滋滋声 `PannerNode`、周叔广场木吉他琶音 3D 发声器、多普勒警笛声源及室内闷音衰减雨声层。

---

## 三、源码模块地图

| 文件 | 职责与要点 |
|---|---|
| `main.js` | 主循环、输入与指针锁定、相机过渡、滑板战斗、`N` 天气切换、模块串联与 `window.sim`（仅 `--check`） |
| `world.js` | 街区碰撞、车辆管理（`v.kind` 为 3 辆 Kenney 民用车，`v.special` 为警车/救护车）、7 张 `tables`、5 名骑手借骑与复位 |
| `city.js` | 解包 `city2.gz`、着色器、湿路面 `Reflector` + 水洼扩张与双层雨滴涟漪、`setWeather('night' \| 'rain' \| 'dusk')` |
| `weather.js` | GPU 实例化 `1,350` 条斜雨丝，按 `abs(x) > 6.15 && z > -168` 自动室内/骑楼裁剪 |
| `atmosphere.js` | Poly Haven HDR 环境光、灯笼/蒸汽、WebAudio 76 条系统语音、3 路烤串滋滋声、周叔木吉他、警笛多普勒、雨声闷音层 |
| `bake_person.py` / `person.js` / `human.js` / `fringe.js` | MakeHuman `hm08` 网格合并为单个 `gzip` 二进制流（`person.js` 由 `1.08 MB` 压至 `611 KB`）；含 `short01..04` 发型与 `mature`/`soft` 脸型 morph；为 155 个 NPC 挂载 `< 19m` LOD 真实头像（老陈固定清爽短发与金丝圆框眼镜） |
| `bake_kenney.py` / `kenney_assets.js` / `weapons_kit.js` / `fleet.js` | Kenney `blaster-kit`（3 武器）与 `car-kit`（5 车含 `police`/`ambulance`）；`COLORMAPS` 按包去重一次，运行时由 `unpackKenneyGLB()` 动态注入 GLB JSON；`pulseBeacons()` 驱动警灯爆闪 |
| `bake_motion.py` / `retarget.py` / `cycles.js` / `motion.js` | Quaternius UAL Standard（14 段动作，含 `Sitting_Idle_Loop` 与 `Sitting_Talking_Loop`，`-.55` 落座偏移），对坐聊天时上半身自动混合对话手势 |
| `ecology.js` | `Mugen87/yuka` 43 名市民状态机（`stroll`/`browse`/`dine`/`music`/`shelter`）、3D 雨伞与手持小吃、`vacateStool()` |
| `patrol.js` | 1–3★ 治安热度、2 名巡逻员、AI 调度警车与救护车（独立于 `world.vehicles`）、薄荷绿唤醒光环、进店快速消星 |
| `stories.js` / `loot.js` / `goods.js` / `social.js` | 4 位故事 NPC 与任务奖励、击倒掉落 3D 金币、商品 Buff 与真实使用逻辑、桌边 1.5× 进食与手账弹窗 |
| `hero.js` / `board.js` / `skatepose.js` / `skate.js` / `mouse.js` | 主角机车皮衣、滑板网格与 IK 姿态、滑板动力学、连续鼠标视角与边缘转向 |
| `action.js` / `actors.js` / `hud.js` / `index.html` / `crowd.js` | 7 武器射击/换弹/冲击波、角色装配与头像 LOD、HUD 与小地图标记（绿门/紫金故事/棕桌/金币/巡逻/救护/用餐市民）、`#heat` 星级栏 |
| `build.cjs` / `play.py` | esbuild 打包单文件（`丰城建设路夜市-生态版.html` / `eco-check.html`）及 Playwright 离线测试入口 |

---

## 四、关键防踩坑红线（改动前必读）

1. **`plus.py` 第 23 行断言**：`sim.world.vehicles.filter(v => v.kind).length === 3`。新增任何特种车或载具请用 `v.special`（不要占用 `v.kind`），否则 `plus.py` 会直接失败。
2. **`street.py` 第 13–14 行断言**：主角 `dressHuman()` 必须保留网格名 `hm08_face`、`hm08_hair`、`hm08_brows`、`hm08_eyes`、`hm08_l`、`hm08_r` 且 `.material.map.image.complete === true`。
3. **固定 NPC 与空桌保护**：`people[0]`（阿斌）、`people[1]`（小周）、`job:'cook'`、`job:'story'` 及未借出的 `courier` 必须保持 `p.fixed = true`（不交给 Yuka）；`tables[0]`（`-3.251, 28.89`）不要预置食客，保证 `plus.py` 坐桌测试稳定通过。
4. **治安热度与救护车延迟**：徒手单挑击倒保持 `+12`（低于 `1★` 阈值 `20`），救护车延迟 `1.4s` 且从 `22m` 外驶来，避免破坏 `verify.py` / `audit.py` 对 `500ms` 倒地与 `F` 上车的断言。
5. **冷却初值**：`lootAt` 在 `social.reset()` 和测试里需设为 `-99`（设 `0` 在开局 `15s` 内会导致冷却拦截掉落）。
6. **`motion.js` 函数顺序**：`const fade = ...` 必须声明在 `if (p.sit)` 之前，避免压缩后出现 TDZ `ReferenceError`。
7. **Python 烘焙依赖与 Git 提交**：`bake_person.py` 需要 `numpy`、`Pillow`；`bake_motion.py`/`retarget.py` 需要 `numpy`、`scipy`。本机 Git 未配置全局用户信息，提交请使用 `git -c user.name="Antigravity" -c user.email="local@localhost" commit -m "..."`。

---

## 五、构建与全套 6 组回归验证

在 PowerShell 中执行（依赖 Node.js、Python Playwright 与本地 Chrome）：

```powershell
Set-Location -LiteralPath 'C:\Users\Administrator\Documents\Codex\2026-12-24\new-chat-3\work\game'
npm install --no-audit --no-fund
node build.cjs
node build.cjs --check
python -X utf8 play.py sandbox.py --check
python -X utf8 play.py plus.py --check
python -X utf8 play.py street.py --check
python -X utf8 play.py verify.py --check
python -X utf8 play.py audit.py --check
python -X utf8 play.py smoke.py
```

### 当前基线实测结果（`4170964` 全部通过）
- `sandbox.py --check`：PASS（`48.8 FPS`，`155` 个 NPC MakeHuman 头像，`2★` 热度下 4 视口 HUD 重叠 `[]`，错误 `0`，网络请求 `0`，微雨 `23` 把伞 + `16` 人避雨）
- `plus.py --check`：PASS（`48.8 FPS`，7 武器轮盘、滑板开火、3 辆 Kenney 车、金币拾取 `24`、桌边 1.5× 加成、道具、4 位故事 NPC）
- `street.py --check`：PASS（MakeHuman 主角、5 骑手借骑复位、滑板物理、鼠标锁定）
- `verify.py --check`：PASS（`61/61` 店门往返、交易、击倒起身、载具）
- `audit.py --check`：PASS（隔墙遮挡、边界、4 视口重叠 `[]`、错误 `0`、网络请求 `0`）
- `smoke.py`（直接测生产版 `丰城建设路夜市-生态版.html`）：PASS（`76` 条系统语音解码正常，**实测 `59.0 FPS`**）

### 实机截图对照（位于 `work/`）
- `eco_npc_faces.jpg`、`eco_yuka_dining.jpg`、`eco_neon_rain.jpg`、`eco_police_chase.jpg`、`eco_drive_police.jpg`、`eco_ambulance.jpg`
- `plus_wheel7.jpg`、`plus_skate_gun.jpg`、`plus_sports_car.jpg`、`plus_taxi.jpg`、`plus_sit_eat.jpg`、`plus_story_npc.jpg`、`plus_notebook.jpg`、`plus_coins.jpg`

---

## 六、下一步推荐路线（方案包 B & C + 本地现成未用 CC0 资源）

1. **方案包 B：街机级载具漂移物理 + 动作库补完**
   - `world.js` 载具擦墙由 `v.speed = 0` 死停升级为 OBB 贴墙滑动解算 + 擦碰火花。
   - 视觉弹簧阻尼悬挂（起步抬头、急刹点头、过弯侧倾）、`Space` 手刹漂移胎痕与高亮刹车灯。
   - 盘活 `work/resources/AnimationLibrary_Godot_Standard.gltf` 中**已下载未烘焙的 32 段 CC0 动作**：优先接入 `Driving_Loop`（开车时主角坐车内握方向盘不再隐身）、`Roll`（战术翻滚闪避）、`Pistol_Reload`、`Jump_Start` / `Jump_Land`，并顺手精修侧面电动车握把与滑板蹬地脚底接触。
2. **方案包 C：《如龙》式三大夜市街头小游戏（盘活 61 扇店门）**
   - 夜市射击打靶摊：复用 `work/resources/kenney/blaster-kit/target-a.glb`、`target-b.glb`。
   - 滑板技巧连击 & 绕桩赛：复用 `work/resources/kenney/car-kit/cone.glb`、`kart-oobi.glb`，加入空中 `Kickflip` 与花坛边沿 `Grind`。
   - 夜市外卖闪送跑单：骑电动车或开配送厢车按 `Q` 接单，在 61 家真实店门与食客桌之间限时送达赚取报酬。
3. **待办打磨**：在实体手机与 Edge 浏览器做真机验证；进一步优化主角发丝轮廓与翻领细节；保持新包体轻量化。

---

## 七、开源与 CC0 素材许可范围

- **MIT**：`three` `0.171.0`、`esbuild` `0.28.2`、`yuka` `0.7.8`（Mugen87/yuka）。
- **CC0 1.0**：
  - MakeHuman `hm08` 基础人体、形变目标、皮肤/眼睛/眉毛与 `short01..04` 发型（说明见 `work/game/PERSON.md`）。
  - Quaternius Universal Animation Library Standard（原始文件位于 `work/resources/AnimationLibrary_Godot_Standard.gltf`）。
  - Poly Haven Modern Evening Street 1K HDR（`work/resources/modern_evening_street_1k.hdr`）。
  - Kenney Blaster Kit & Car Kit（`work/resources/kenney/`，含各自的 `License.txt`）。
- 以上 CC0/MIT 许可范围不延伸至整套实景街区 GLB、店招素材或本地系统中文语音。
