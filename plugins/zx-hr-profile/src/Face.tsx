import { useState } from 'react'
import { Illustration } from './Illustration'
import { staffKey } from './staff-styles'
declare const __HR_STYLES__: Record<number, number>
const styles = typeof __HR_STYLES__ === 'undefined' ? {} : __HR_STYLES__
declare const __HR_DEMO_FACES__: Record<string, string>
const faces = typeof __HR_DEMO_FACES__ === 'undefined' ? {} : __HR_DEMO_FACES__
const localPhoto = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/

export function Face({ code, name, photo }: { code: unknown; name: string; photo?: string }) {
  const [bad, fail] = useState('')
  const demo = typeof code === 'string' && Object.prototype.hasOwnProperty.call(faces, code) ? faces[code] : undefined
  const src = photo && localPhoto.test(photo) ? photo : demo
  const index = typeof code === 'string' ? styles[staffKey(code)] : undefined
  return (
    <span className="bd-face">
      {src && src !== bad ? (
        <img alt="" src={src} onError={() => fail(src)} />
      ) : (src === undefined && index !== undefined) ? (
        <Illustration index={index} />
      ) : (
        name.slice(0, 1)
      )}
    </span>
  )
}
