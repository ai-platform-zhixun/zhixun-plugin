/**
 * Frames the page sends before its bridge socket has opened. A page whose
 * bundle comes from the browser cache boots faster than the socket connects;
 * a frame sent while it was still connecting used to be dropped, its invoke
 * was never answered and the editor stayed blank. Frames wait here and go out
 * in order once the socket opens; a socket that closes first drops them (their
 * invokes fail with the close, as before).
 */

export interface OutboxSocket {
  readonly readyState: number
  send(data: string | Uint8Array): void
}

// WebSocket.CONNECTING / OPEN, spelled out so the module also loads where the
// WebSocket global is absent (tests)
const CONNECTING = 0
const OPEN = 1

export class Outbox {
  private waiting: (string | Uint8Array)[] = []

  send(socket: OutboxSocket | null, frame: string | Uint8Array): void {
    if (!socket) return
    if (socket.readyState === OPEN) socket.send(frame)
    else if (socket.readyState === CONNECTING) this.waiting = [...this.waiting, frame]
  }

  /** the socket just opened: send what waited for it */
  flush(socket: OutboxSocket): void {
    const waiting = this.waiting
    this.waiting = []
    for (const frame of waiting) socket.send(frame)
  }

  drop(): void {
    this.waiting = []
  }
}
