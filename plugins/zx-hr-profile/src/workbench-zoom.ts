export const zoomSteps=Array.from({length:11},(_,i)=>75+5*i)
const key='zx-hr-profile.view.zoom'
export function readZoom(storage?:Pick<Storage,'getItem'>){
  try{
    const zoom=Number((storage??window.localStorage).getItem(key))
    return zoomSteps.includes(zoom)?zoom:100
  }catch{return 100}
}
export function rememberZoom(value:number,storage?:Pick<Storage,'setItem'>){
  if(!zoomSteps.includes(value))return
  try{(storage??window.localStorage).setItem(key,String(value))}
  catch{/* Storage may be unavailable in a restricted host. Keep the current session usable. */}
}
export function stepZoom(value:number,direction:-1|1){
  const index=zoomSteps.indexOf(value)
  return index<0?100:zoomSteps[index+direction]??value
}

// DOMRects are in viewport pixels. scrollTop and offsetHeight use layout pixels.
export function scrollPixels(element:Element,viewportPixels:number){
  const scale=element.currentCSSZoom||Number(element.closest?.<HTMLElement>('.zx-hr')?.style.getPropertyValue('--hr-zoom'))
  return viewportPixels/(scale>0?scale:1)
}
