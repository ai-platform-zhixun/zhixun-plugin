type Frame = { end: number; at: number }

function chatFrames(chars: string[], minimum: number): Frame[] {
  const first = 1000
  const finish = Math.min(4500, Math.max(minimum, 1450 + chars.length * 17))
  const chunk = chars.length < 16 ? 1 : Math.max(3, Math.ceil(chars.length / 60))
  const frames: Frame[] = []
  let start = 0
  let elapsed = 0
  for (let i = 0; i < chars.length; i++) {
    const end = i + 1
    const pause = /[。！？!?\n]/.test(chars[i]) ? 120 : /[，；：、]/.test(chars[i]) ? 60 : 0
    if (!pause && end - start < chunk && end < chars.length) continue
    frames.push({ end, at: elapsed })
    elapsed += (end - start) * 20 + pause
    start = end
  }
  // Keep pauses after punctuation, even when a long answer hits the time limit.
  const span = frames[frames.length - 1].at
  return frames.map(({ end, at }) => ({ end, at: span ? first + (finish - first) * at / span : finish }))
}

function canvasFrames(length: number, duration: number): Frame[] {
  const frames = Math.max(1, Math.min(18, length))
  const hold = Math.min(750, duration * 0.45)
  return Array.from({ length: frames }, (_, i) => ({
    end: Math.floor(length * (i + 1) / frames),
    at: frames === 1 ? duration : hold + i * (duration - hold) / (frames - 1),
  }))
}

export function playDemo(
  text: string,
  duration: number,
  show: (value: string) => void,
  done: () => void,
  mode: 'chat' | 'canvas' = 'chat',
) {
  const chars = Array.from(text)
  const frames = mode === 'chat' && chars.length ? chatFrames(chars, duration) : canvasFrames(chars.length, duration)
  const timers = frames.map(({ end, at }) => setTimeout(() => {
    if (end === chars.length) done()
    else show(chars.slice(0, end).join(''))
  }, Math.round(at)))
  return () => timers.forEach(id => clearTimeout(id))
}
