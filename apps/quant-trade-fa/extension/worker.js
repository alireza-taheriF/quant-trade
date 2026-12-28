chrome.action.onClicked.addListener(async tab=>{
 const url=new URL(tab.url||'https://localhost')
 const path=url.pathname+' '+(url.searchParams.get('symbol')||'')+' '+(url.searchParams.get('pair')||'')
 const match=path.toUpperCase().match(/(?:^|[^A-Z0-9])([A-Z0-9]{2,14})[-_\/]?USDT(?:$|[^A-Z0-9])/)
 const symbol=match?.[1]||''
 const host=await chrome.windows.get(tab.windowId)
 const width=Math.min(host.width,480)
 await chrome.windows.create({
  type:'popup',url:'https://quant-trade-fa.vercel.app/#assistant/'+symbol,
  width,height:Math.min(host.height,890),top:host.top,left:host.left+host.width-width
 })
})
