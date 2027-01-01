# 人物模型与动作素材车道

2027-01-01 · 已接入游戏源码，60 轮动作轻测通过。未构建游戏、未截图、未部署。现有 `.mecha/` 页面仍为旧版。

[人物 GLB](assets/people/models/army_girl.low.glb) · [gzip 压缩版](assets/people/models/army_girl.low.glb.gz) · [转换数据](assets/people/models/army_girl.json) · [部署与回滚清单](outputs/assets/DEPLOY.md) · [源码摘要](outputs/assets/source.sha256)

## 模型和权重

|项目|实测结果|
|---|---|
|输入|用户提供的 Army Girl 二进制 FBX 7400，690,928 字节|
|三角面|8,948 → 6,300，减少 29.59%|
|控制点|4,705 → 3,381，按 UV 和材质拆分后为 4,291 个渲染顶点|
|蒙皮|77 个关节，单点最多 7 项影响，164 个超过四项影响的控制点全部保留|
|输出|GLB 384,560 字节，gzip 134,032 字节，压缩版相对 FBX 减少 80.60%|
|权重精度|对保留点逐关节比较归一化源权重，最大单项误差 2.98×10⁻⁸，权重和最大偏差 4.47×10⁻⁸|

原件已留在 [隔离备份](outputs/assets/source/army_girl.fbx)，与下载件 SHA-256 一致。[转换器](assets/people/tools/convert.py)直接读取 FBX Cluster，保护 UV 接缝、材质边界、眼睫、鞋底及高影响数顶点。减面折叠至保留的原始端点，删除的点可从源件恢复。位置按 0.1 毫米取整，法线用 KHR_mesh_quantization 压缩，UV、双组 JOINTS 和 WEIGHTS 保留。用现有成年女性参考骨架校正 A 姿势、单位与轴向，重算逆绑定矩阵，保留手指、扭转、眼眉和唇颌关节。

Three.js r171 会单独归一化第一组权重。[人物材质](assets/people/look.js)在位置、法线、阴影及 CPU 顶点计算中恢复第二组的贡献。将包含下颌动作的 4,291 个顶点与直接读取 GLB 两组权重的结果对照，最大空间偏差 3.25×10⁻⁷ 米。外部查看器对多组权重的支持可能不同。

## 游戏中的角色

- 默认 `--mecha` 入口在人群字段内加载新模型，原九个模板均保留。街道和栈桥按成年女性声部选角。五种外观共享蒙皮和索引，区分发型轮廓、脸颊、腰身、肤发色和服装。儿童、年轻声部、剧情角色和职业制服继续使用原先模板。
- 西侧沙滩两处浴巾优先借用成年女性角色，切换到有包边、肩带的两件式比基尼。保留原有 6 或 9 人租用上限。晴天躺卧、雨天起身避雨，释放角色时恢复日常装。满员时仍尊重正在进行的交互。
- 下载目录仅有 FBX，所引用的 TGA 贴图未随附。GLB 含基础顶点色和原 UV，游戏用绑定姿势下的坐标绘制服装、发色和五官。外观变体和海滩换装由游戏生成。原模型的服装和鞋形轮廓仍在，尚未目视核对。
- 源文件没有可用动画曲线。游戏复用 `rocketbox-anims.json.gz` 的待机与步行片段，由 [动作适配](assets/people/guest.js)处理步幅、脚掌着地、跑步摆臂和下颌说话。腾空屈膝跟随垂直速度，进出车辆跟随原有门侧、迈步、折腿和落座相位。走跑由人群移动驱动，跳跃和上下车由调用方传入运动状态，本次未新增 NPC 自主跳跃或用车决策。GLB 内没有另烘动画轨。
- 主角 Survival 尚未到件。[接口](assets/people/survival.js)支持已重定向的 GLB，校验未通过则回退现有主角。用现有男性主角作接口样本，已检查双手挂点、第一人称手臂、动作及回退。实际 Survival 的权重、外观和体积待到件验证，当前主角保持不变。

## 体积与接入范围

[人群载荷轻测](outputs/assets/qa/model.log)将旧人群 gzip 数据改用每两枚安全可打印字符承载 13 比特的编码，沿用原九组页面资源任务。含新模型的 `crowdModels` 从本地 P1 的 3,129,613 字节降至 3,053,890 字节，减少 75,723 字节。还原旧格式后与 P1 的原九项逐字节相同。仅测了该数据字段，新增逻辑会占用脚本空间，整页大小待集成构建确认。

新增文件集中在 [assets/people/](assets/people/)，工作记录在 [outputs/assets/](outputs/assets/)。现有文件改动见 [接入差异](outputs/assets/integration.patch)。`build.cjs`、`packedModel.js`、`crowdSkin.js`、`crowd.js`、`gait.js`、`heroSkin.js` 负责入口和运行时接入。四个旧版验收入口接入同一解码比较函数，继续核对原件，另核对新增 GLB。未改地图、碰撞、声库、房间协议或中继。

## 限堆串行轻测

[7 组检查均通过](outputs/assets/qa/light.tsv)，Node 老生代 72 MiB、半空间 2 MiB，Python 数值库单线程。运行命令为 `bash assets/people/qa/light.sh`。

|检查|记录|
|---|---|
|[语法](outputs/assets/qa/syntax.log)与[重转](outputs/assets/qa/conversion.log)|22 个 JS 文件语法通过，源 FBX 重新转换后与 GLB 字节一致|
|[模型](outputs/assets/qa/model.log)|9 个旧模板无损解码，181 个跨四权重的渲染顶点，嘴部驱动、材质隔离和坏包回退通过|
|[动作](outputs/assets/qa/motion.log)|5 种外观 × 15、30、60 Hz × 走跑转身、跳落、左门进出、右门进出，共 60 轮、7,635 个骨架姿势。站立鞋底偏差最大 0.98 毫米，74 对支撑期采样的踝点漂移最大 0.10 毫米，手脚反向摆动相关值均低于 −0.93|
|[沙滩](outputs/assets/qa/shore.log)|六人池实测两位成年女性在浴巾点位躺下，降雨后起身，离区归还，服装已重置|
|[主角接口](outputs/assets/qa/survival.log)与[原步态](outputs/assets/qa/gait.log)|默认、兼容、不兼容、版本错误四条路径通过，原步态 8 项通过|

以上为 CPU 和数据检查，贴图解码使用桩，材质仅检查着色器注入。未运行全套测试、浏览器、GPU 实绘、实机帧率或线上验证。体积、实际布料覆盖、头发卡片、足底与座椅穿插列入[发布前检查](outputs/assets/DEPLOY.md)。
