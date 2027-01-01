// node catalogReport.mjs regenerates the human-readable acceptance ledger.
import {writeFileSync} from 'node:fs'
import {cityMeta} from './cityMeta.mjs'
import {fileURLToPath} from 'node:url'
import {stores} from './island.js'
import {catalogFor,shoes,staminaFor,buffFor,coats} from './goods.js'

export const meta=cityMeta()
export const doors=meta.doors.map(([side,z,depth,name,centre,width])=>({side,z,depth,name,centre,width}))
export const stalls=meta.stalls.map(([x,z,name],id)=>({x,z,name,id}))
export const sites=[...doors,...stalls,...stores]
const effects={清凉急救包:'生命+45、免疫5秒',手绘夜市明信片:'气球导航',丰城纪念袋:'送礼消气',剑邑随身笔记本:'打开手账'}
function use(g){
 if(g.hp)return g.hp+'/'+staminaFor(g)
 if(shoes[g.name])return '跑速+'+Math.round(100*(shoes[g.name]-1))+'%'
 if(coats[g.name])return '护体'
 if(g.kind==='material')return '保养'
 return effects[g.name]||'收藏'
}
function table(group,hook){
 const rows=group.map((s,i)=>{
   const {type,goods,offer}=catalogFor(s)
   const key=s.building??i+1
   const location=s.building?'楼号 '+key:(s.side??s.x)<0?'西 '+s.z.toFixed(2):'东 '+s.z.toFixed(2)
   const list=goods.map((g,n)=>{
     const label=g.name+' ¥'+g.cost
     return (n?label:'**'+label+'**')+'（'+use(g)+'）'
   })
   const effect=goods[0].hp?' · '+buffFor(goods[0]).label:''
   return '| '+key+' | '+s.name.trim().replace(/\s+/g,' ')+' | '+location+' | '+type+effect+' | '+list.join('、')+' | '+offer+' |'
 })
 const hint=hook==='shoptest'?'用 `?shoptest=编号` 打开对应柜台，或用 `?catalogtest=1` 进入第 1 号店做本阶段截图验收。坐标为街道侧别及门口或摊位的 Z 值。':hook?`用 ?${hook}=编号 打开对应柜台。坐标为街道侧别及门口或摊位的 Z 值。`:''
 return (hint?hint+'\n\n':'')+
 '| 编号 | 地图招牌 | 位置 | 经营品类及加成 | 商品、售价与效果 | 店员推荐 |\n|---:|---|---|---|---|---|\n'+rows.join('\n')
}
export function report(){
 return `# 建设路夜市 · 第六阶段商品对照表

数据来自发布包所用的 city2.gz 门址、招牌、摊位与西礁岛建筑表。用 \`node catalogReport.mjs\` 重建，\`node catalog_test.mjs\` 核对。首件加粗为本店招牌，金额单位为元。食物括号内两数依次为生命、行动体力的基础恢复量。

## 核对口径

- 街区 69 处外立面中有 61 家可进店。逐一按街侧、中心坐标、宽度和文字对照招牌，按门址与店名取货。其余 8 处没有门店入口，不设虚构交易点。61 店各 5 件，共 305 件。相对上一版按本店货名比较，保留 14 件，新增 291 件，每店至少新增 2 件。
- 75 摊各 5 件，共 375 件，58 名摊主按原有站位绑定。招牌写明价格的摊位按标价、份数出售。每摊最低价合计 ¥317，首购每满五个不同摊位返 ¥30。门店与西礁岛不计寻味返利。
- 门店、摊位及岛上柜台合计 912 个不同货名。无品类明示的品牌按下表设定经营方向，例如千书为书刊、eye 为眼镜、银城为银饰、粒子屋为创意饰品，天翼百货经营五金。西礁岛的 58 个柜台独立编号，每处 4 件。
- 茶百道保留老陈任务的茉莉奶茶 ¥9。食品入背包，桌边食用恢复量及加成时长乘 1.5，生命与体力各封顶 100。清爽加速 60 秒、撸串提神 45 秒、热食回元 40 秒。
- 上衣减伤 15%，鞋按标注提高跑速。衣鞋默认送卧室衣柜，可改为放入背包。沿用写实角色的染色和纹样，眼镜、饰物、书刊等为收藏品。五金为一次保养用料，可在二楼存取，使用补满当前弹匣。唱片仅供收藏。
- 推荐语由首件名称、单价和店员提示拼成。只有现货、份量与报价吻合时才播放对应商品录音，其余用文字推荐，保留原有问候、天气和求饶对白。

## 建设路可进门店

${table(doors,'shoptest')}

## 夜市摊位

${table(stalls,'stalltest')}

## 西礁岛临街柜台

${table(stores)}
`
}
if(process.argv[1]===fileURLToPath(import.meta.url))writeFileSync(new URL('./SHOP-CATALOG.md',import.meta.url),report())
