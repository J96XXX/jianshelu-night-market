# 建设路夜市真人联机小游戏复审

## 交付范围

正式文件在项目根目录 outputs 下，文件名为「丰城建设路夜市-真人联机小游戏版.html」。复审前的 HTML 和中继压缩包另存为带「复审前」后缀的文件。部署说明见 MATCH-DEPLOY.md。新版终局回执要求同时更新中继与页面。未在公网部署。

## 逐项证据

| 项目 | 实现与修正 | 可重复的验收 |
| --- | --- | --- |
| 三处入口 | main.js 在原更新循环绑定 nightGames，matchUI.js 的 venues 和 entry 处理 U、菜单、地图提示。进入时暂停主世界，退出恢复。 | game_smoke.mjs --check --matches 验证 (0,-177)、(168,102)、(125,51) 三处落点无阻挡，显示对应项目，三个单人局可结算和退出。 |
| 击鼓传炸弹 | minigames.js 的 bomb 按持弹座位收方向输入，跳过淘汰者。房主出局后仍处理其他人的比赛。 | match_test.mjs 中两名真人双向传递，房主先淘汰，核对两端快照和各自名次。 |
| 贪婪独木桥 | bridge 先计算同拍推力，再应用位移。separate 使用真实桥面横向比例做身体分离，追尾不会让静止玩家被动冲线。同一枚币只记一次。 | 两人互推落水、抢币过桥、四人靠拢和同拍冲线并列。 |
| 躲避滚落汽车 | runnerX 分开四名同道选手的跑位，受撞与渲染使用相同横向坐标。车身接触范围与避让提示共用 CAR_REACH。matchScene.js 的 carSupport 按车身顶点计算翻滚支撑高度。 | 双人同车流的速度、车道、受撞和到达次序，四人同时换道与独立操作。360 个角度静态检查，车身最低点在坡面上方约 1 至 5 毫米。 |
| 联机 | match.js 房主固定 20 ms 步长，客机只发控制。protocol.js 分方向校验，relay/worker.js 核对身份、序号，按房间转发和限流。非比赛街区仍是单人。 | matchLoop.mjs 用内存 WebSocket 调用生产 Lobby 处理器。成品脚本和第二客户端交换房主、客机角色，实测创建、加入、聊天、表情、落水结算、换道、解散和回退。 |
| 重连、结算与奖励 | 客机临时掉线由电脑代管，归还时清理旧输入。房主掉线先等恢复，主动离开或超时解散。房主等待 settled 回执后才能清走终局。中继向恢复原席位的客户端补发本房最近一次终局，按局号防重复。award 调用既有背包及存档接口，正奖金另赠保养零件，满包折现。 | 覆盖 30 秒保留期、房主短断、重复重连、发送队列堵塞、丢回执、错过终局、背包满、存档恢复、零奖励。 |
| 操作和显示 | matchUI.js 管理键鼠、多指、聊天输入、局内规则、提示、音效和结算。旋转导致窗口宽高为零时跳过绘制，恢复时重置绘制时间。 | 模拟窗口 0×0、390×844、844×390、960×640，检查视口、相机矩阵和本人标签位置。保留 tvtest、hometest，并提供 matchtest=1 及 matchtest=bomb、bridge、cars 配合 site=1 或 play=1。 |
| 既有功能 | 沿用 stage8 的资源和全员写实构建。对白验收以 voiceLibrary.js 中的角色录音及原版带翻译台词为准，推进模拟音频时钟，校验送入解码器的录音字节、说话人、字幕和无外部请求。 | shops、audio-review 验证 61 店、75 摊、58 摊主。surrender、surrender-audio、surrender-cast 验证求饶。vehicles、contacts、vehicle 测接触伤害与车辆通行。horizon、tv、tv-media、angling、island-fishing、home、guidance 等检查主世界交互。 |

## 成本和限制

- HTML 为 41,831,461 字节，约 39.894 MiB。复审前为 41,829,487 字节，增量 1,974 字节。上一阶段工作构建为 41,773,014 字节，累计增量 58,447 字节。中继包为 10,787 字节。原有 tv/ 三个 MP4 共 2,635,127 字节，audio/ 顶层四个 MP3 共 1,603,764 字节。本次未修改这两个目录。完整 audio/ 含旧版 voices 子目录为 3,357,621 字节。
- matchScene.js 复用主 WebGL 上下文，仅激活一个场地，分批画墙体、发光面和灯笼。最多 6 名共享模型的演员、6 辆滚车、8 枚金币。远处角色降频更新，紧凑设备绘制间隔至少 32 ms。按初始场景可见对象及几何数据统计，围圈为 38 个对象和 42,096 个三角形，独木桥 30 个和 29,360 个，坡道 22 个和 35,004 个。均含 3 组合批。这是模拟渲染器计数，不能代表 GPU 耗时或真实帧率。
- 每房最多 4 个真人，中继共 32 个已登记或保留席位。常规帧发送间隔至少 84 ms，终局优先发送。144 场固定样本的最大序列化状态为 560 字节。双端竞速测试入站 410 条、合计 124,150 字节，不计 WebSocket、TLS 和转发流量。
- 沙盒内没有公网或 Cloudflare 账户联调。浏览器启动受限，未验真机帧率、画面截图、实际播放、弱网时延及公网双机。模型顶点和模拟视口检查只覆盖列出的样本。刷新页面会释放本地令牌，不提供跨刷新重连。熟人局由房主判定，不提供服务端防作弊。

## 复跑记录

在 work/game 下用 node build.cjs --matches 和 node build.cjs --matches --check 构建。正式输出与工作构建已逐字节校验。指定 ULTIMATE12_FILE 为交付 HTML 后，逐个执行所有 *_test.mjs，42 个文件退出码均为 0，568 项 Node 测试通过，另有 8 条钓鱼规则通过。其中 match_test.mjs 为 20 项。另从交付路径运行 game_smoke.mjs --ultimate12，默认启动和 --matches 双角色冒烟均通过。部分旧回归固定使用其历史基准文件，发布包另由 release_test.mjs 对照当前源码和实际资源。

检查包指定 CONTROL_CHECK=../matches-check.html，使用 node game_smoke.mjs --check 运行以下场景。第一组执行期间对小游戏窗口尺寸增加了保护，第二组使用保护生效后的检查包复跑，正式文件的全量回归在最终复制后完成。

- 第一组 20 项通过。matches、dialogue、tv、detail、shops、vehicles、surrender、surrender-audio、surrender-cast、angling、island-fishing、audio-review、controls、home、hills、island、wildlife、leisure、furniture、guidance。
- 第二组 7 项通过。matches、tv --tv-media、horizon、dialogue、detail、surrender、vehicles。
- 正式 HTML 的 SHA-256 为 `5e442ade1dfba3f595c0af200017837ea1bb8e759e5b50df6985f6ea69dd8265`。
