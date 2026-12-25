// Both icons keep the same head position and silhouette at directory scale.
export function Illustration({ index }: { index: 0 | 1 }) {
  const female = index === 1
  const hair = female ? '#342838' : '#192c45'
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" width="100%" height="100%">
      <path fill={female ? '#bce4dc' : '#c6defb'} d="M0 0h100v100H0z" />
      <circle fill="white" opacity=".22" cx="28" cy="15" r="50" />
      {female && <path fill={hair} d="M23 38C21 1 78 0 77 39Q77 57 85 67Q55 85 16 68Q22 61 23 38" />}
      <path fill={female ? '#216665' : '#254574'} d="M4 103Q7 82 30 78L42 74H58L70 78Q93 82 96 103Z" />
      <path fill="#ffc8a1" d="M41 62H59V80L50 88L41 80Z" />
      <path fill="#e89e7e" d="M41 65H59V74Q50 79 41 74Z" />
      <path fill="#fff" d="M40 75L50 84L60 75L66 80L56 100H44L34 80Z" />
      {!female && <path fill="#457dc2" d="M45 85L50 82L55 85L52 90L56 100H44L48 90Z" />}
      <path fill="#fff" opacity=".19" d="M38 75L24 83L32 86L28 91L42 100H45ZM62 75L76 83L68 86L72 91L58 100H55Z" />
      <g fill="#ffcfaa">
        <ellipse cx="27" cy="48" rx="6" ry="8" />
        <ellipse cx="73" cy="48" rx="6" ry="8" />
        <path d="M27 33Q29 13 50 16Q71 13 73 33V50Q71 71 50 74Q29 71 27 50Z" />
      </g>
      <path fill={hair} d={female
        ? 'M23 48Q13 12 51 9Q81 9 77 48L71 44Q64 38 58 23Q48 38 29 39L27 48Z'
        : 'M24 46Q16 20 33 16Q53 1 69 15L75 12L74 21Q81 27 75 46L69 37L66 27Q51 35 32 32L29 43Z'} />
      <g strokeLinecap="round" fill="none">
        <path stroke="#fff" opacity=".16" strokeWidth="3" d="M30 25Q36 17 46 16" />
        <path stroke={hair} strokeWidth={female ? 2 : 2.7} d="M34 40Q39 37 44 40M56 40Q61 37 66 40" />
        <path stroke="#292638" strokeWidth="4.6" d="M39 46v2M61 46v2" />
        <path stroke="#ce8061" strokeWidth="1.6" d="M50 50L48 54L51 55" />
        <path stroke="#913e3f" strokeWidth="2.5" d="M44 60Q50 66 56 60" />
      </g>
      {female && <g fill="#fff3db"><circle cx="26" cy="56" r="2.2" /><circle cx="74" cy="56" r="2.2" /></g>}
    </svg>
  )
}
