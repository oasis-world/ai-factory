import { hueFor } from '../lib/anonymousIdentity'
import '../styles/comic-novel-fillins.css'

interface Props {
  uid: string
  nickname: string
  size?: number
}

/** Deterministic anonymous avatar: a hue-tinted disc with the nickname's first character. */
export function UserAvatar({ uid, nickname, size = 22 }: Props) {
  const hue = hueFor(uid)
  return (
    <span
      className="user-avatar"
      style={{
        width: size, height: size,
        fontSize: Math.max(10, Math.round(size * 0.52)),
        background: `linear-gradient(135deg, hsl(${hue} 72% 84%), hsl(${(hue + 48) % 360} 68% 66%))`,
      }}
      aria-hidden="true"
    >
      {nickname.charAt(0)}
    </span>
  )
}
