# 主角蒙皮样板交接

仅替换玩家。摊主、行人、巡逻员和港区角色保持原外观与合批策略。旧主角保留作特殊动作和第一人称手部来源。新资产只用 Quaternius Animated Men 的 `Smooth_Male_Casual.glb`，来源和 CC0 1.0 声明见 [LICENSES.md](../resources/cc0-characters/LICENSES.md) 与同目录的 License.txt。未嵌入备选模型。

## 构建与复测

在 `work/game` 依次运行以下命令。最后的测试会读取前两步的实际构建产物。

```bash
node build.cjs --check
node build.cjs
for file in *_test.mjs; do node "$file" || exit 1; done
```

- 检查版为 `../realism-check.html`，仅此版有 `window.sim`。正式版为 `../outputs/丰城建设路夜市-主角蒙皮样板.html`。两版均可从本地文件打开。正式版 SHA-256 为 `b2f50ce8578e9beef1253deaef91ffb31d755b33d958a725ede14386961fc594`。
- GLB 为 2,014,356 B，gzip 9 级为 596,618 B，Base64 为 795,492 B。正式版从 38,413,280 B 增至 39,227,575 B，增加 814,295 B（2.12%）。检查版为 39,227,752 B。
- 从新打开的页面检查，建议 1366×768，保持夜景、鼠标静止。出生点背面即默认第三人称。按 C 看正面近景，等一秒让视场角稳定，按 H 隐藏 HUD。再按 C 返回。按 V 依次看第一人称、远景和默认视角。W 行走，Shift + W 跑步，A 或 D 转向，空格跳跃。
- 检查版可在控制台从新开局重设正面全身机位，使用下面这段代码。视线朝向与角色朝向分开设置，保留原碰撞和相机避障。若先进入其他模式，请先从菜单复位。

```js
sim.move(-.43, 50, 0)
Object.assign(sim.state, {view:0, portrait:false, yaw:Math.PI, pitch:.14})
document.getElementById('hud').hidden = true
```

近景可将最后的相机状态改为 `{view:0, portrait:true, yaw:0, pitch:.097}`。用 `sim.hero.skin.activeRoot.name` 区分新外观和特殊姿势。动作权重可用 `Object.entries(sim.hero.skin.actions).map(([k,a]) => [k,a.getEffectiveWeight()])` 检查。出拳为只作用于上身的额外权重。正式版没有这一调试入口。

## 外观和动作边界

`heroSkin.js` 使用 GLTFLoader 和 AnimationMixer。原文件有 45 个节点、42 个蒙皮关节、一个网格的六个材质分组和 11 个动画。保留 1.8 米原比例，局部转 180° 对准游戏的 −Z。沿用原主角圆眼镜、针织和斜纹材质，蓝灰衫、深色裤、深棕头发，染色与旧夹克和第一人称护臂同步。光照根据当前可见骨架分配投影预算。

| 场景 | 样板行为 |
|---|---|
| 站立、人物近景 | Man_Idle |
| 步行、跑步、转向 | Man_Walk 与 Man_Run 从右脚跟着地对齐，步相按碰撞结算后的路程推进。每两步分别为 1.733、3.6 米。转向复用 faceTravel，转相机不制造步数 |
| 跳跃 | Man_Jump 按垂直速度和高度取样，去除自带向上位移，保留游戏重力和鞋子加成 |
| 空手就座 | Man_Sitting 取坐稳部分，臀部对准约 34 厘米高的凳面。坐着吃喝时使用原持物姿态 |
| 徒手出拳 | Man_Punch 仅混入上身，腿部继续跟随移动 |
| 钓鱼 | 恢复原主角与 fishPose，保留抛投、收线和竿柄右手挂点 |
| 电动车、汽车 | 电动车恢复原骑姿和头盔。汽车保留原车内隐藏角色规则 |
| 滑板 | 恢复原滑板姿势、蹬地、跳板与持枪逻辑 |
| 枪械、手持商品与进食 | 恢复原骨架和挂点。第一人称隐藏整个人物，沿用原手臂 |
| 跳舞、受击、倒地 | 恢复原舞蹈与受击动作，结束后回到蒙皮样板 |

同一新骨架上的动作按权重交叉淡入淡出。切换到旧骨架会整身换装，可见造型差异。尚未重绑特殊动作。没有新做眨眼、口型、指部抓握或斜坡逐脚贴地。步幅与抬脚校准针对这一版 GLB 的 24 Hz 关键帧，更换资产时需重新采样，不能直接把这组数值用于其他模型。自动测试量取平地直线运动中鞋底最低顶点的连续世界坐标。实景转弯、坡面、镜架贴合、动作衔接和设备帧率请以真机为准。

下文记录旧版主角和现有 NPC 的素材与生成方式。

# 街头版人物素材

主角脸、双手、眉毛、短发、眼球和闭眼形变使用 MakeHuman 官方 CC0 数据。黑色机车夹克、白色圆领衫、靴子、金属圆眼镜和前额分缝发束在本项目中生成。参考图为 work/hero-apose.png，仅供造型比对，未被当作人脸贴图。

- [MakeHuman 数据目录](https://github.com/makehumancommunity/makehuman/tree/a8bc2d54ff0ac92e78ff71431b1023eda42bf482/makehuman/data) 提供 3dobjs/base.obj、eyes/low-poly、eyes/materials/brown_eye.png、targets/macrodetails/asian-male-young.target、targets/expression/units/asian 的左右闭眼及眉眼、鼻、嘴、下颌、颧骨等局部形变。源码包保留了对应文件的声明。
- [官方 CC0 系统素材包](https://static.makehumancommunity.org/assets/assetpacks/makehuman_system_assets.html) 提供 short01、eyebrow011 和 young_asian_male 材质及其引用的贴图 young_lightskinned_male_diffuse3.png。[原始压缩包](https://files.makehumancommunity.org/asset_packs/makehuman_system_assets/makehuman_system_assets_cc0.zip)
- 相关贡献者包括 Manuel Bastioni、Data Collection AB、Joel Palmius 和 Jonas Hauquier。素材按 [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) 发布。许可只适用于这些素材。

## 修改流程

从 work/game 运行 python -X utf8 bake_person.py。脚本从 ../human 读取 hm08，应用人脸参数，按 mhclo 权重贴合头发、眼睛和眉毛，提取头颈与双手，重排局部 UV，编码 WebP 及量化顶点数据，生成 person.js。普通构建无需 Python。请勿手改 person.js。

human.js 加载这六块网格，颈部按胸、颈、头三段骨骼混合，左右手挂到手腕。fringe.js 在短发前补发束。hero.js 负责眨眼、头盔、镜架、衣物、持物和动作切换。游戏中按 C 检查侧脸，H 隐藏界面。人脸没有口型动画，握持使用原有手腕动作，手指没有独立抓握骨骼。

## 全局画质版的人物和步态

从游戏目录运行 `node gait_test.mjs` 和 `node person_test.mjs` 可检查头身比例、蒙皮、步态和材质。身高测量使用站立姿势下从地面到头发最高点的距离，头长从下巴量到发顶，排除帽子和眼镜。

- `gait.js` 让主角、行人、巡逻员和栈桥散步者按位移推进步相，右脚跟着地为周期起点。支撑期记住世界坐标，摆动期求解髋膝踝角度。速度控制肩髋反向旋转、摆臂、重心起伏与腾空，原地转身交替换脚。持物、骑乘、坐姿、舞蹈和钓鱼由原有专用姿势或动作片段叠加或接管。
- `footwear.js` 为主角和路人按左右脚生成鞋面和外底。`peopleLod.js` 将同款 NPC 的衣服、手、鞋和远景头部装进共享缓冲区，每人独立骨架。街上行人进入 11 米内时使用精细头发、面部和服饰细节，离开 13 米后切回远景，避免在边界反复切换。随身道具和头盔仍可独立显示。
