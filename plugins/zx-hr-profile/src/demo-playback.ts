// Hold the initial status long enough to read, then reveal the answer within the same budget.
export function playDemo(text: string, duration: number, show: (value: string) => void, done: () => void) {
  const chars = Array.from(text)
  const frames = Math.max(1, Math.min(18, chars.length))
  const hold = Math.min(750, duration * 0.45)
  const timers = Array.from({length:frames},(_,i)=>{
    const time = frames===1 ? duration : hold + i * (duration-hold)/(frames-1)
    return setTimeout(()=>{
      if(i+1===frames)done()
      else show(chars.slice(0,Math.floor(chars.length*(i+1)/frames)).join(''))
    },Math.round(time))
  })
  return ()=>timers.forEach(id=>clearTimeout(id))
}
