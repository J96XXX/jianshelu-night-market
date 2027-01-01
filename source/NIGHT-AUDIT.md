# 建设路整晚复核 · 本轮 8 至 10

本轮阶段按任务内容编号。工作区已有 .stage8 至 .stage11 的代码与候选包，包含较新的车辆和跨海内容，继续在该源码上增量开发。旧成品保持原名原路径。正式候选与检查包分放在 .final-night/阶段号/game.html 和 game-check.html。检查包暴露 window.sim，仅用于本地测试。命令从 work/game 运行。

## 8 · 路人和室内

|复查发现|处理及证据|
|---|---|
|车停进两人中间，双方仍对着障碍闲聊。转身前已开始挥手|dailyLife.js 将每对熟人的视线并入观众的轮询，每轮最多一条，遮挡、失去同伴或贴身都结束双方预约。先转向再接话。保留桌位、点餐、惊吓与下雨优先级。|
|迎面相遇的行人左右摆动|ecology.js 及 makeRoom 在中线 28 厘米内保留上次让行方向，边缘渐入，走开即释放。实际步幅和墙体仍交给原求解器。|
|隔墙迟到的声音、换岗后旧柜台叫卖|普通招呼和叫卖在解码、字幕回退及播放期低频复查视线和岗位。交互另查柜台绑定。保留 304 段录音、声部、播放时钟及口型。|
|奶茶色衣物触发餐饮话术，打烊宣称并不存在的清仓|voiceCues.js 按真实商品类别和名称共同过滤。鞋店匹配 shoe，全天店不打烊。白天交谈跳过晚上好，连续问候避开原句。岛店的问候和商品提示也取实际柜台。|
|冰箱旁凭空举杯，手中饮品不减少|homeMesh.js 在原冰箱合批内建出水嘴和滤盘。homeActivities.js、bodyMotion.js、homeProps.js 共用接水进度，杯子移出后再上抬，水位随喝水下降，放回后可再接。furniture_check.mjs 量测左手、杯口、水柱、重复接水中途离开和四种机位。|

新增 evening_review_test.mjs。阶段 8 已通过 8 份单测 103 项及 4 个构建场景，见 .final-night/8/regression.log。抽查命令如下，构建输出 41,975,301 B。

```sh
node build.cjs --final-night=8 --check && node build.cjs --final-night=8
FINAL_NIGHT=8 python3 stage10_verify.py evening_review_test.mjs dailyLife_test.mjs npc_review_test.mjs voice_cast_test.mjs home_interaction_test.mjs dialogue_test.mjs shop_alignment_test.mjs ecology_test.mjs furniture shops dialogue audio-review
```

## 9 · 夜景和转弯

- 原有 3D 摊车、货架、地面扫描材质、玻璃、远岸、蒸汽和双灯光源继续使用。city.js 在反射向量上采样环境，窗后帘布有视差，灯光根据表面粗糙度、磨损、朝向和灯距在近处产生高光。按高度区分路面水汽与屋顶雾化，distantShore.js 给三层远岸增加不同速度的低雾和顶部对比。streetHeat.js 由实际摊灯方向决定蒸汽逆光和边缘密度。保留流畅档、不加新光源、全屏通道或常驻绘制批次。
- 首次沿回程采样，单帧首次进入主镜头的几何缓冲上限为 2,750,044 B，位于距弯道起点约 10.2 m 处。这是可见性统计，不能推断该帧发生了对应规模的 GPU 传输。保留启动时的港区预热。在港口直道或市场入弯前，按离入口的距离分帧准备街区较重的静态网格和招牌。已上传的跳过，加载忙、主线程余量少、上一帧超过 43 ms 或已经进弯时不做。使用原有 2×2 离屏目标，最多一网格一帧，准备失败交给常规渲染。检查包可读 sim.performanceStats.entrance。
- 5 份单测 67 项及 bend-preview 通过，见 .final-night/9/regression.log。逐帧测试覆盖普通渲染已上传、忙帧、转弯、失败与原场景状态恢复。候选包 41,979,195 B。另跑 night_capture.py 8 和 9 比较相同机位，最终复核数据见下方。
