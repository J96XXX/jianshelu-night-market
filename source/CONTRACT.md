# 丰城建设路 · 海空接口 v4（海隼 07 第四阶段）

- 保留 v3 的资源所有权、原地图碰撞、时钟与中继边界。A/B/C 已集成，保持各自入口、画质分档与钓鱼相位。主循环仍为唯一输入和帧驱动。
- createFlight 可选传入 probe（surface、trace、wooded）启用局部地形跟随，floor 仍供领航与旧宿主使用。手动贴地飞行要在受限爬升率下先查前方再移动。新增 water 驾驶阶段和 0..1 的 float 展开量。海面用 seaHeight 和飞行时钟，涉水、巡航可开火，均只在本地。
- I 打开选择，确认后召回，F 在步行近机时登机，驾驶时俯瞄。取消召回须恢复原停机记录。水上停机允许从岸边登机，海面着水后保留驾驶权，Space 离水。
- 只做限堆串行轻测，交付源码与监工部署说明。

---

# 丰城建设路 · 海空接口 v3（海隼 07 第三阶段）

沿用 v2 坐标、单时钟、渲染与分区所有权。原 R / Q 双向领航保留。新增就地降落、停机再登机与机载脉冲炮，均由本地漫游控制。禁止修改房间协议与中继。

- 巡航 floor 仍只表示安全净空。就地降落独立查询真实网格与原地图脚下高度，使用世界坐标，按当前水平位置锁定。下降中复核支撑、净空、步行出口和分区。失效或手动接管则复飞。
- airRoute 接受主循环的角色与输入，管理停机位置和借用对象。普通地面交还原玩法，屋面与山地用独立步行碰撞层，不能隔层触发地面互动。中止恢复本航次出发状态。重置清除停机记录。
- 机载武器只在巡航接受输入，射线以最近遮挡为准。视效与合成音效共用游戏时钟、声音开关和暂停流程。不得给房间发送战斗事件、复制地面模拟或引入外部资源。
- 本轮仅源码与限堆串行轻测。未构建的发布文件不填写推测哈希。

---

# 丰城建设路 · 海空接口 v2（机甲大海第二阶段）

本版由集成方维护。保留下方 v1 的坐标、单时钟、绘制顺序和地面所有权。调整仅在飞行时生效。

- 飞行范围覆盖街区、山脉、港口、海峡、大桥、整座西礁岛与外码头。起降只取原栈桥和 arrival，手动经过不触发进场。R 切换落点，Q 领航或复飞。目标由集成层按帧复查，目标切换不改变出发记录。
- air/terrain/ 提供 createTerrain(root,env,height,compact)，返回 update、dispose 和 floor(x,z)。高度由相同地形网格与原地图障碍净空预计算。createFlight({start,goal,floor}) 接收该查询，保留原 stepFlight 和 follow 签名。air/index.js 负责现有地图外景、远近分区替换和输入。新增 air/props/ 入口 createExteriors(root,city,env)，返回 update(f,islandRoot) 和 dispose()。
- 管线为飞行单独计算 detail，复用地面画质与帧预算。飞行海面和地形无距离雾。地面材质用 airborne 区分两个视图，退出时恢复。港湾与钓点的物理波形保持原样。只在起飞时借用岛根，远景按对应分区可见性让位。
- 按本阶段要求，云机内存紧张时跳过截图，在阶段报告明确未验证项。构建与回拼在本地完成，部署归监工。

---

# 丰城建设路 · 海空接口 v1（冻结）

基线为 work/game 第 12 阶段复核版。三条车道以本文件和各自的 index.js 为边界。单位统一为米、秒和弧度。Y 向上，水平航向 0 指向世界 +Z，右转为负角，机体局部 +Z 是机首。海拔 0 为静水面。主循环持有时钟和唯一的 requestAnimationFrame。禁止车道另开主循环、全局输入或请求外部资源。

|车道和独占可写目录|接口|所有权|
|---|---|---|
|A · air/pipeline/|createPipeline({city,root}) → {backend,env,update(f,sky),draw(seconds),dispose()}|天空、地平线、方向光参数、海雾、画质映射与绘制。root 为集成层创建的飞行 Scene。只借用 city.renderer 和胶片后处理。|
|B · air/ocean/|createOcean(root,env) → {update(f),dispose()}，seaHeight(x,z,time) → 米|连续海域、波峰法线、反光、礁群、近水扰动。只读 env。不得改变港内钓鱼的 harborWaves.js 高度相位或浮漂判定。|
|C · air/flight/|createFlight({start,goal}) → 飞行状态 f，stepFlight(f,input,dt,ready)，createRig(root,env) → {update(f),dispose()}，follow(camera,f,aspect)|动力学、变形、风格化代码驾驶员、镜头。使用程序网格与材质，不接图生 3D。现有步行角色骨骼和商店资产留在原流程。|

## 数据与生命周期

- start 与 goal 为 {x,y,z}，目标取原地图 spawn('arrival')，源地图名称为西礁岛。返航可交换两端。f 暴露 x/y/z、yaw、bank、pitch、speed（米每秒）、boost、fold（0 至 1）、time、phase、goal、distance、view。阶段为 lift → cruise → approach → landed。每次起飞新建状态，渲染对象跨航次复用。
- input 为 {throttle,turn,lift,boost,guide}。前三项夹到 [-1,1]，后两项为布尔。主循环限制单帧 dt，物理子步 ≤ 1/90。失焦清键。ready 仅在目标分区就绪且地面无占用时为真。落地前一帧复查，地面主循环接管后才恢复交互。
- env 是 Three uniforms 字典，time（秒）、night、rain、detail（0/1）、sun（单位向量）、haze（线性 RGB）、pilot（世界坐标）、power。A 更新，B/C 只读，禁止替换引用。先 step，再 A.update、B.update、C.update、follow、A.draw。资源只由创建者释放，借用的岛根节点须在退出、复位和异常时归还。
- 本期 A.backend 为 webgl2。自动、精细、流畅复用 city 的分辨率、抗锯齿与帧预算。低档减少海面细节。WebGPU 后端扩展必须同时具备可用 adapter/device、海面和装甲的 WGSL/TSL 等价实现、地面材质与后处理兼容。缺一项或设备丢失时回 WebGL2。不可仅凭 navigator.gpu 宣称原生支持，不在已有 WebGL 画布上强切上下文。
- B 的海域与港内水面共用世界坐标，不同时叠画。岛和港的地面高度、碰撞、钓点以现有 world 和 island 为准。不得用远景岛替代落点。

## 合并和门禁

1. 车道只提交独占目录及目录内测试，跨车道禁止深层 import。主干共享文件（含 main.js、index.html、city.js、harbor.js、island*.js、world.js、sea.js、网络、构建、资源、历史产物、本文）对三车道只读。只有集成方写 air/index.js、air/qa/、共享入口、发布脚本与报告。中继固定为 wss://minigames-relay.prong-jackrabbit.workers.dev。
2. 集成方先合 A，再 B，再 C，最后接入输入、流式加载、HUD 与构建。未接入时保持地面版可运行。冲突退回责任目录，禁止整文件覆盖或把检查包放到发布目录。签名或坐标变动先更新契约版本、迁移调用者和契约测试。
3. 验收包括固定相机像素回读、完整往返与中断、两种输入、实际绘制帧率和切区峰值、全套旧单测和整包场景、双客户端本地联机。渲染与模拟数据分列。正式单页和同源拆分目录来自同一次构建。拆分每文件严格小于 25 MiB，逐项回拼校验。保留历史版本。
