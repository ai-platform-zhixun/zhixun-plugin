// Show the local result progressively within the existing demo delay.
export function playDemo(text: string, duration: number, show: (value: string) => void, done: () => void) {
  const chars = Array.from(text)
  const frames = Math.max(1, Math.min(18, chars.length))
  let frame = 0
  const timer = window.setInterval(() => {
    if (++frame >= frames) {
      window.clearInterval(timer)
      done()
    } else {
      show(chars.slice(0, Math.floor(chars.length * frame / frames)).join(''))
    }
  }, duration / frames)
  return () => window.clearInterval(timer)
}
