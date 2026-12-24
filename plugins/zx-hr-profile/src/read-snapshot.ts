function pause(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve, reject) => {
    signal.throwIfAborted()
    const abort = () => {
      clearTimeout(timer)
      reject(signal.reason)
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', abort)
      resolve()
    }, ms)
    signal.addEventListener('abort', abort, { once: true })
  })
}

// Old roster requests may still be draining after their page has unmounted.
// This helper is limited to idempotent reads, never model generation.
export async function readSnapshot(signal: AbortSignal, send: () => Promise<Response>, wait = pause) {
  signal.throwIfAborted()
  let response = await send()
  for (const ms of [350, 900, 1750, 3000]) {
    if (response.status !== 429) break
    await response.body?.cancel()
    await wait(ms, signal)
    signal.throwIfAborted()
    response = await send()
  }
  return response
}
