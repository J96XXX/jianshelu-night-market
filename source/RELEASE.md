当前街头版请先阅读 [HANDOFF.md](HANDOFF.md) 和 [PERSON.md](PERSON.md)。以下为上一版历史记录，构建目标和测试文件名已更新。

# 丰城建设路夜市 · 动作光影版

## 试玩

双击 outputs 里的《丰城建设路夜市-动作光影版.html》，用支持 WebGL 2 的 Chrome 或 Edge 打开。游戏不依赖网络。初次载入需等待街区解包和图形初始化。

- 靠近开场人物按 J 跳舞，附近两名街坊空闲时会跟着跳。再按 J 或移动停止。
- 室外按 C 看人物近景，移动鼠标环看，再按 C 返回。H 隐藏界面，V 切换视角。
- WASD 走动，Shift 跑，空格跳跃。第一次点击锁定鼠标，Esc 释放，右键瞄准，左键攻击。
- E 就近交谈、购买或进店，Q 找人说话，T 挑衅，B 使用物品，X 出店。F 上下车，G 鸣笛，M 打开菜单。

## 技术记录

从本地提交 7adfd67 接续，保留原有街区和玩法。反重力分别承担反射优化、动作提取、环境光、角色细节和路人服饰。反射任务未能自行运行终端检查，角色任务超时留下了部分修改。Codex 复核并补齐后，将动作转换为两套骨架能使用的局部旋转，处理视角、动作切换和着装，完成构建和实测。

- motion.js 使用 12 段重新适配的动作。走路、慢跑、冲刺、站立交谈、出拳受击、摊贩递物和舞蹈均保留物理移动控制。骑车、持枪、倒地、起身和进食仍由原有姿态逻辑驱动。主角是现有程序化网格的改进版。不同姿势下手部与衣物可能轻微穿插。
- city.js 在自动画质下复用稳定镜头的反射结果，转向、切换场景或调整尺寸会刷新。精细模式每帧刷新，流畅模式沿用原来的降级处理。镜面中的细小或远处物体会被简化。
- hero.js、actors.js 和 style.js 处理人物造型。路人共享同款服装对应的几何体，各自使用独立的姿态。
- atmosphere.js 接入浮点环境图，提供皮衣和金属的环境反光。光源使用 256×128 预处理数据，不替换建设路街景。

## 资源及授权

- 动作来自 [Quaternius Universal Animation Library Standard](https://quaternius.com/packs/universalanimationlibrary.html)，CC0 1.0。采用 [J-Ponzo 的标准版 glTF 镜像](https://github.com/J-Ponzo/gltf-universal-animation-library/tree/e24c23cf2a1323488a3faa226ea7ea21f644b73e)，保留资源说明和 LICENSE。原始 46 段，选取 12 段、470 帧，经 bake_motion.py 和 retarget.py 生成 cycles.js。
- HDR 来自 [Poly Haven · Modern Evening Street](https://polyhaven.com/a/modern_evening_street)，lone_monk，[CC0](https://polyhaven.com/license)。原图按线性能量缩小并重调夜景曝光，bake_light.py 生成 evening.js。
- Three.js r171 许可证嵌入 HTML。上述 CC0 仅适用于相应引入素材。原街区、店招、系统语音和其他既有资产沿用原项目，未统一改为 CC0。

## 本地构建与检查

打开源码包中的 work/game，在 PowerShell 运行以下命令。常规构建使用已有的 cycles.js 和 evening.js，无需重新转换。

```powershell
npm install --no-audit --no-fund
node build.cjs
```

可选的素材转换需要 Python、numpy、scipy 和 opencv-python。输入在 work/resources。按顺序运行 python bake_motion.py、python retarget.py、python bake_light.py，再运行 node build.cjs。原始全街区 GLB 不在包内，普通构建直接使用 work/city2.gz。

测试需安装 Python Playwright 和 Chrome。检查版只写入 work/motion-check.html。正式 HTML 不暴露 sim 调试入口。

```powershell
node build.cjs --check
python -X utf8 play.py smoke.py
python -X utf8 play.py preview.py --check
python -X utf8 play.py audit.py --check
python -X utf8 play.py verify.py --check
python -X utf8 play.py bench.py --check
```

已验证 76 条语音可解码且有信号、对话与挑衅、61 个门口进出、购物疗愈、手持物、双方击倒起身、隔墙阻挡、车辆与新动作。检查版多视口测试未检测到网络请求或脚本错误。最终版另做启动、语音与基础操作检查。

同一台 AMD RX 580 2048SP、Chrome 无头模式、1366×768、自动画质，固定小吃街 (0.04, 22)，三段各约 2.3 秒。旧检查版为 50、52、52 FPS，新检查版为 72、78、81 FPS。应用统计的是主相机帧间隔。该结果仅用于固定场景比较，无法代表全程骑行、移动端或精细画质。
