# Survival 主角替换阶段报告

2027-01-01 · 默认机甲入口已接入 Survival，60 轮动作轻测全部通过。未构建游戏、未截图、未部署。现有 `.mecha/` 页面仍是旧版。

[人物 GLB](assets/people/models/survival_character.low.glb) · [gzip 压缩件](assets/people/models/survival_character.low.glb.gz) · [转换数据](assets/people/models/survival_character.json) · [60 轮记录](outputs/survival/qa/rounds.jsonl) · [部署与回滚清单](outputs/survival/DEPLOY.md)

## 资产与权重

|项目|结果|
|---|---|
|输入|用户提供的二进制 FBX 7400，9,439,164 字节，11 个网格|
|三角面|按原多边形三角化后由 120,920 减到 15,341，减少 87.31%|
|顶点|78,497 个源控制点保留 9,485 个。按 UV 和部件拆分后为 11,609 个渲染顶点|
|骨架|126 个蒙皮关节，保留全部 110 个带权重的源关节，22 个关节对接现有动作轨道|
|权重|39,965 项非零影响，3,727 个渲染顶点超过四项，最高 18 项，以五组 JOINTS / WEIGHTS 容纳|
|输出|GLB 1,451,516 字节，gzip 378,952 字节。压缩件较源文件减少 95.99%|
|内嵌字段|`heroModel` 从 P1 的 432,264 字节变为 466,406 字节，增加 34,142 字节。整页体积尚未实测|

[源件备份](outputs/survival/source/survival_character.fbx)与用户文件哈希一致。[骨架适配](assets/people/tools/survival_rig.py)按各网格的 FBX Cluster 绑定矩阵统一轴向和单位，匹配 Bip01 的父子关系、掌面、足底和关节局部轴，重算逆绑定矩阵。保留有权重的手指、扭转和校正关节。未被现有动作驱动的辅助关节随各自父骨运动。

[减面程序](assets/people/tools/survival_lod.py)按部件设置预算，对重叠发片和眉睫片分区取样，在原始端点间折叠边，检查拓扑、UV 分界和重绑前后的三角形朝向。[导出程序](assets/people/tools/survival_convert.py)将身体、头部、背包分别绑定到同一骨架，保留 UV 和浮点权重，以 `KHR_mesh_quantization` 压缩法线。

**保权重的范围**是每个留存点的所有非零影响。被减掉的控制点及其权重留在原 FBX 中。源背包有少量点的权重和偏离 1，最大约 0.002684，导出前按点归一化。按 UV 和绑定位置反查原件，[逐点复核](outputs/survival/qa/reproduce.log)覆盖全部渲染顶点，影响数一致，最大单项误差 2.98×10⁻⁸，权重和最大偏差 4.38×10⁻⁸。重新转换的 GLB 与交付件逐字节相同。

Three.js r171 会自行归一化第一组权重。[蒙皮适配](assets/people/survivalSurface.js)恢复其占比，在主材质、法线、深度阴影、距离阴影和 CPU 顶点计算中使用其余各组。将瞄准姿势下的所有顶点与直接读取 GLB 权重的计算对照，[最大空间偏差](outputs/survival/qa/skin.log)为 4.90×10⁻⁷ 米以内。只读四项权重的外部查看器可能显示不同。

## 动作及玩法

- [主角入口](heroSkin.js)在 `--mecha` 配置读取新内嵌模型。历史配置保留原主角。内嵌主角损坏时，可从已有的人群载荷中读取 `Male_Adult_07` 作为备用。保留原动画库、人群模板、人物根节点和两手挂点。未新增资源请求。
- 源 FBX 无动画轨。GLB 保存重绑后的静态姿势及眨眼形变，走跑跳与互动由游戏实时驱动。复用 `rocketbox-anims.json.gz` 的待机、步行片段，按实际移动距离推进步频和双腿 IK。冲刺加入反向摆臂、屈肘与前倾。起跳根据竖直速度调节手臂和头部，落地短暂屈膝缓冲。
- [动作适配](assets/people/survivalMotion.js)跟随原车门侧别、接近、折腿、滑入和落座相位，补充转头、伸手和收指。车内坐姿下调 14 毫米，收起背包避让椅背。第一人称从右前臂、手套和手指生成 1,377 个三角面，沿用同一材质与染色。
- [机甲交互](air/index.js)在召回时抬手，登乘时用 0.69 秒视觉动作转身、伸手和收腿。只临时转移角色模型，保持输入、碰撞和飞行时钟。完成或中止后归还模型。降落后恢复步行并加落地缓冲。飞行中保留海隼原装甲驾驶员造型。
- 未改按键、车辆路径、跳跃物理、伤害、物品规则、存档、地图、联机协议或中继。12 个已有文件的变更见[接入差异](outputs/survival/integration.patch)，新增和修改文件见[摘要清单](outputs/survival/source.sha256)。

## 逐轮验证

使用 `bash assets/people/qa/survival-light.sh` 串行运行，[10 组检查](outputs/survival/qa/light.tsv)全部通过。Node 老生代 72 MiB、半空间 2 MiB。Python 数值库单线程，重转复核进程地址空间上限 256 MiB，本次峰值常驻内存 162,500 KiB。

|检查|结果|
|---|---|
|[语法](outputs/survival/qa/syntax.log)、[头部](outputs/survival/qa/header.log)、[加载](outputs/survival/qa/loader.log)|19 个 JS 文件、3 个蒙皮部件、实际 GLB 和内嵌入口、历史页面接口、不兼容与坏包回退通过|
|[60 轮动作](outputs/survival/qa/summary.json)|15、24、30、45、60 Hz 各测 12 项，共 8,348 个姿势。逐轮追加记录。覆盖待机换装、步行转弯、冲刺制动、横移后退、原地跳、跑跳、左右门进出、瞄准换弹、钓鱼持物、登机和中止|
|[步态](outputs/survival/qa/motion.log)|站立最低鞋底离地偏差最大 0.48 毫米。53 对支撑期踝点最大漂移约 0.074 毫米。走跑手脚前后摆动相关值均低于 −0.84。跳跃时相对角色根节点最低鞋底峰值至少 20.1 厘米|
|[车辆](outputs/survival/qa/cars.log)|11 种车检查双手握位与坐姿。封闭车型静坐最小车顶余量约 60 毫米。另测 4 种车左右门进出共 648 帧，头部进入门框范围时最小上方余量约 58 毫米，鞋底最低约 −0.49 毫米|
|[楼梯](outputs/survival/qa/stairs.log)|20 级楼梯、12 个朝向及停步，共 3,432 帧，低于 −2 毫米阈值的帧数为零|
|[机甲流程](outputs/survival/qa/flight.log)、[原步态](outputs/survival/qa/gait.log)|实际角色接入飞行控制器测试夹具，召回、暂停、中止、起飞、平台步行、距离限制、再次登乘、返回街区及重置通过。原步态 8 项通过|

## 交付限制与部署

FBX 引用外部纹理，未内嵌图像，同名 Blend 中也未找到可用贴图。保留原 UV，以顶点色和绑定空间着色补足夹克、鞋、背包、肤发与五官。源件 93 个形变几何中，游戏版将左右闭眼合并为眨眼，其他表情保留在原件。头发及眉睫采用简化片和替代上色。

轻测使用 CPU 数据和场景夹具，贴图加载用桩，着色器只检查代码注入。尚未进行 GPU 实绘、目视检查、设备帧率、整页大小及线上验收。后续发布按[部署清单](outputs/survival/DEPLOY.md)联验脚本与人物字段，重点复核替代上色、发片、近景手指与座舱穿插。
