# A 车道 · 全图渲染管线阶段报告

**交付状态为独占目录源码，待主干接线和实机验收。** 只写 `air/pipeline/`，未更改共享文件、其他车道、发布产物或中继。[部署清单](outputs/laneA/DEPLOY.md)和[交接](HANDOFF.md)也在本目录内。

现有 `air/index.js` 仍用 `createPipeline({city,root})`，下次集成源码时可直接取得飞行天空、方向光和海面细节映射。当前共享入口仍是原三档菜单和 WebGL2 胶片。**全图四档、增强胶片和 WebGPU 需要下面的 city.js、main.js 接线**。没有构建、发布或查询线上站点。

## 渲染路径

- [入口](index.js)按 city 持有一个全图管线。继续使用主循环的相机、时钟、天气、分辨率、抗锯齿和帧预算。未添加 RAF、输入监听或外部资源。飞行保留 `backend/env/update/draw/dispose` 和原 uniform 引用。
- [天空](sky.js)沿用 `climate.daylight` 的太阳、月亮、光源交接和 `city.applySky` 的雾色。日落暖边、夜空星点、雨雾亮度仅影响天穹和光照。无云海，未给飞行地形、海面加距离雾。地面沿用原天气和分区雾。
- [胶片](film.js)在原线性 HDR 或低动态范围目标上调节曝光、远景雾色、辉光与色调映射。近 12 米、室内和飞行关闭新增雾混合。高亮按峰值混入保色曲线，保留原胶片的字形限光、景深开关和唯一一次 sRGB 编码。
- [设备管理](backend.js)异步取得适配器、设备和两个独立 WebGPU 画布，依次创建海面、装甲和显示管线。要求可用的城市场景深度与胶片接口。初始化期继续画 WebGL2，`ready` 只表示初始化结果，首次成功提交显示帧后才报告 `webgpu`。无支持、软件适配器、管线失败、缺材质、传输异常、未捕获设备错误或设备丢失时撤掉显示层，回到 `webgl2`。可查 `fallbackReason`。本实例不循环重试。
- **WebGPU 与 WebGL2 混合渲染**。[WGSL](materials.js)使用实际海网格、四组波、岸线纹理、航迹、装甲分件矩阵、涂层与自发光。[表面传递](surfaces.js)把原生表面颜色经独立画布送入 WebGL2，继续使用原深度、城市遮挡、尾焰和透明排序。颜色采用非线性 8 位传输和覆盖标记，边缘缺样走原 GLSL。临时材质在 `finally` 归还。地面 GLSL、停在地面的机甲、人物与胶片保留 WebGL2。全图[显示层](present.js)复制当帧胶片，执行 WGSL 局部对比、边缘处理和抖动，位于原画布与 HUD 之间，穿透指针。设备失效不会补跑模拟或重复提交城市绘制。
- 仍依赖 WebGL2。额外画布传递、飞行重复光栅化、8 位颜色量化、移动端带宽与真实驱动兼容性是主要风险。未证明性能提高或两路像素等价。若 B/C 更换网格、对象名称、属性、海浪常数或材质公式，合并时同步复核 WGSL 与覆盖材质。

## 画质

|显示名|传给 setQuality 的档位|地面与海面|额外后期|
|---|---|---|---|
|流畅 smooth|2|原 0.68 倍、无 MSAA、96 格海面|降低辉光，无额外雾和相邻像素采样|
|均衡 balanced|0|沿用自动帧预算与 surfaceDetail，紧凑设备海面用 96 格|轻雾、四邻域细节|
|精细 fine|1|原 1.12 倍、4 倍 MSAA、208 格海面|增强远景层次和细节|
|电影 cinema|1|复用精细档目标和采样数|额外四点宽辉光、较强高亮保色、WebGPU 八邻域处理|

[默认选择](quality.js)对移动 UA、触屏 iPad、客户端移动标记与 city.compact 使用流畅，其余使用均衡。精细和电影共享城市目标，切换两档时不重建目标。WebGL2 回退仍应用四档胶片，显示层的邻域处理仅在 WebGPU 生效。

## 集成方接线

以下位置按本次只读快照标注，优先按函数和语句定位。实现均从 `./air/pipeline/index.js` 导入。无需改动 `air/index.js`、`index.html` 或网络协议。

### city.js

1. 导入 `import {createFilmGrade} from './air/pipeline/index.js'`。在 `film(renderer,camera)` 内创建一次 `const grade=createFilmGrade()`。
2. 仅在 film 的全屏 quad 材质中，把 uniforms 末尾的 `...uniforms` 扩为 `...uniforms,...grade.uniforms`。在片元模板字符串内做下表三处接入，保留其余胶片代码。表中插值按 JS 模板字面量原样写入。

|位置|动作|
|---|---|
|约 488 行，`uniform sampler2D frame,zMap;` 之前|插入 `${grade.header}`|
|约 549 行，`col=col*ao+bloom/...` 之前，市场招牌辉光累加之后|插入 `${grade.compose}`|
|约 565 行，`col=(col*(2.51*col+.03))/(col*(2.56*col+.59)+.14);`|替换为 `col=laneTone(col);`|

3. 约 579 行，film 的返回值开头改为 `return {target,grade,show(dof,grain){`。约 907 行，`buildCity` 返回对象加入 `film:post`。保留 `post.show`、`airborne` 的 try/finally、`resize`、`budget.sample` 及所有现有的目标所有权。

### main.js

1. 导入 `import {createMapPipeline} from './air/pipeline/index.js'`。在 `const city=await buildCity(stage)` 后加入 `const graphics=createMapPipeline(city)`。不要等待设备初始化。传给 `airRoute` 的 city 保持同一个对象。
2. 删除约 164 行的局部变量 `quality=0,`。用下段替换约 282–286 行原三档按钮逻辑，初始化时即显示设备对应档位。

```js
const qualityButton=id('quality')
function showQuality(profile){
  qualityButton.textContent='画质 · '+profile.label
}
showQuality(graphics.profile)
qualityButton.onclick=()=>showQuality(graphics.cycle())
```

3. 约 1361 与 1393 行两处 `city.render(...)` 改为 `graphics.render(...)`，保持所有实参和外层条件不变，包含暂停时对话重绘、钓鱼与瞄准时禁景深、室内和切区标记。飞行入口已自动查找同一管线，不能再额外调用一次显示。整局销毁时调用 `graphics.dispose()`，普通暂停、落地和再登机保留实例。

## 限堆串行验证

按文件逐个运行，以下计数去重。**49 项轻测通过**。WebGPU 部分使用记录调用的设备替身，没有运行真实着色器。

|文件|结果|范围|
|---|---:|---|
|[pipeline_test.mjs](pipeline_test.mjs)|4/4|默认档、参数透传、昼夜和天气、异常归还|
|[backend_test.mjs](backend_test.mjs)|5/5|设备门禁、迟到初始化、丢失、复制失败、真实 Three 几何与替身指令|
|[stage2_test.mjs](../qa/stage2_test.mjs)|10/10|飞行范围、海面网格、引导、落地与中止|
|[stage3_test.mjs](../qa/stage3_test.mjs)|5/5|就地降落、步行、再登机、输入与开火|
|[exhaust_test.mjs](../qa/exhaust_test.mjs)|1/1|尾焰边缘数值保护|
|[climate_test.mjs](../../climate_test.mjs)|16/16|时钟、天气过渡、灯光 uniform、摊位、鱼种|
|[fishing_rules_test.mjs](../../fishing_rules_test.mjs)|8/8|钓点、天气、咬钩时序与收线规则|

从 `work/game` 复核上述子集。

```bash
set -e
export NODE_OPTIONS=--max-old-space-size=384 TMPDIR="$HOME/tmp"
for t in air/pipeline/pipeline_test.mjs air/pipeline/backend_test.mjs \
  air/qa/stage2_test.mjs air/qa/stage3_test.mjs air/qa/exhaust_test.mjs \
  climate_test.mjs fishing_rules_test.mjs
do
  node --max-semi-space-size=2 "$t"
done
```

**未验证** 共享入口接线后的运行、着色器编译链接与实绘、跨画布颜色方向和透明边缘、截图与像素对照、实际设备丢失、真机帧率和切区峰值、夜市与钓鱼场景、双客户端联机。未启动浏览器、执行全量测试、构建、打包、回拼、发布或线上探测。
