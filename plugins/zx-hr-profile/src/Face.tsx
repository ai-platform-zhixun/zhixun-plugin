import { useState } from 'react'
import { Illustration } from './Illustration'
import { staffKey } from './staff-styles'
declare const __HR_STYLES__: Record<number, 0 | 1>
const styles = typeof __HR_STYLES__ === 'undefined' ? {} : __HR_STYLES__
declare const __HR_DEMO_FACES__: Record<string, string>
const faces = typeof __HR_DEMO_FACES__ === 'undefined' ? {} : __HR_DEMO_FACES__
const localPhoto = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/

export function Face({ code, name, photo, fallback }: { code: unknown; name: string; photo?: string; fallback?: 0 | 1 }) {
  const [bad, fail] = useState('')
  const demo = typeof code === 'string' && Object.prototype.hasOwnProperty.call(faces, code) ? faces[code] : undefined
  const src = photo && localPhoto.test(photo) ? photo : demo
  const index = (typeof code === 'string' ? styles[staffKey(code)] : undefined) ?? fallback
  return (
    <span className="bd-face">
      {src && src !== bad ? (
        <img alt="" src={src} onError={() => fail(src)} />
      ) : index !== undefined ? (
        <Illustration index={index} />
      ) : (
        name.slice(0, 1)
      )}
    </span>
  )
}
