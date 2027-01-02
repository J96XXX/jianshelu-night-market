(async()=>{
  const boot=window.fengBoot
  const jobs=[["heroModel",["assets/heroModel.txt"]],["heroAnimations",["assets/heroAnimations.txt"]],["crowdModels",["assets/crowdModels.txt"]],["fishModels",["assets/fishModels.txt"]],["portData",["assets/portData.txt"]],["portTerrain",["assets/portTerrain.txt"]],["streetScans",["assets/streetScans.txt"]],["asset",["assets/asset-1.txt","assets/asset-2.txt"]],["voices",["assets/voices.txt"]]];
  let done=0, next=0
  const active=new Set()
  async function read(path){
    if(boot.stopped)throw Error('stopped')
    const control=new AbortController()
    active.add(control)
    const timer=setTimeout(()=>control.abort(),90000)
    try{
      const response=await fetch(path,{signal:control.signal})
      if(!response.ok)throw Object.assign(Error(path+' HTTP '+response.status),{status:response.status})
      const text=await response.text()
      if(!text||/^\s*</.test(text))throw Object.assign(Error(path),{badData:true})
      return text
    }finally{
      clearTimeout(timer)
      active.delete(control)
    }
  }
  async function pump(){
    while(!boot.stopped&&next<jobs.length){
      const [id,paths]=jobs[next++], tag=document.getElementById(id)
      // Keep a single response in flight on iOS. Do not join both 14 MB parts here.
      if(boot.low){
        for(const path of paths)tag.appendChild(document.createTextNode(await read(path)))
      }else tag.textContent=(await Promise.all(paths.map(read))).join('')
      boot.progress('下载街区','正在载入丰城街区… '+Math.round(++done/jobs.length*100)+'%')
    }
  }
  try{
    boot.progress('下载街区')
    await Promise.all(Array.from({length:boot.low?1:jobs.length},pump))
    if(boot.stopped)return
    boot.progress('游戏脚本','正在启动游戏…')
    const script=document.createElement('script')
    script.src='game.js?ios=1'
    script.onerror=()=>boot.fail('script',script.src)
    document.body.appendChild(script)
  }catch(error){
    for(const control of active)control.abort()
    boot.fail(error.status===429?'limit':error.badData?'data':error.name==='AbortError'?'timeout':'network',error)
  }
})()
