import { useState } from 'react'
export function Face({ name, photo }: { name: string; photo?: string }) {
  const [bad, fail] = useState('')
  return (
    <span className="bd-face">
      {photo && photo !== bad && /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/]+=*$/.test(photo) ? (
        <img alt={name} src={photo} onError={() => fail(photo)} />
      ) : (
        name.slice(0, 1)
      )}
    </span>
  )
}
