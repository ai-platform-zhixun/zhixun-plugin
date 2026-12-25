import { combinations } from './staff-styles'

// Fixed vector parts are drawn directly, with no external references or element IDs.
const fringe = [
  'M24 43Q21 14 42 12Q68 6 76 28L75 44L68 31Q47 35 32 29Z',
  'M24 45Q18 16 40 13Q64 0 71 21Q80 24 75 45L66 26Q50 35 33 34Z',
  'M24 44Q19 23 32 16L29 11L43 12L50 7L57 11Q79 11 76 45L68 29L60 33L60 27L34 29Z',
  'M24 44C13 34 22 23 26 23Q41 1 60 11Q82 10 75 43L69 40L68 32Q50 25 35 32L28 43Z',
  'M24 44Q20 9 50 10Q79 10 76 44L69 39Q70 21 52 25Q32 20 30 40Z',
  'M24 46L22 26Q30 5 56 12Q72 6 76 26L76 43L68 32Q51 37 33 26L28 44Z',
  'M23 43Q17 18 33 14Q51 3 71 18L75 14L78 29L76 45L69 36L67 26L35 28L30 43Z',
  'M24 44Q16 18 33 16Q57 -1 72 19Q80 25 75 43L66 33L62 22Q51 38 30 34Z',
  'M23 46Q14 8 51 10Q82 8 77 45L69 37Q65 27 56 23Q46 36 31 37Z',
  'M23 46Q14 12 50 9Q82 7 77 47L69 39Q68 32 64 25Q42 32 32 28L30 42Z',
  'M23 47Q13 12 48 9Q79 8 77 46L69 39L68 34L56 34L52 26L51 34H31L30 41Z',
  'M22 46Q17 8 50 9Q81 7 77 46Q61 36 59 22C53 33 43 25 22 46Z',
  'M22 48Q14 12 51 9Q79 10 78 47L68 39Q52 30 49 20Q44 34 22 48Z',
  'M23 46Q16 6 52 10Q79 11 77 43L71 42L63 30L58 35L59 26Q40 39 30 36Z',
  'M23 46C11 23 34 4 49 11Q79 4 77 46L69 41Q68 32 49 23Q35 22 23 46Z',
  'M23 46Q12 8 48 9Q81 7 77 45L71 40L69 32Q39 32 39 22Q36 31 23 46Z',
]
const back = [
  'M25 29Q20 55 13 75Q44 87 83 75Q78 54 75 29Z',
  'M28 28Q10 50 28 62H72Q90 51 72 28Z',
  'M23 32L19 68Q50 77 81 68L77 32Z',
  'M25 31Q15 39 18 50Q9 59 21 65Q19 76 44 79H66Q93 73 80 56Q86 42 74 31Z',
  'M22 35Q19 50 23 58Q49 78 82 55L77 34Z',
  'M25 24Q16 50 25 64Q44 72 76 63Q87 49 74 24Z',
  'M25 25Q15 40 24 51Q24 65 20 71Q39 76 50 71Q68 80 80 71Q75 56 77 34Z',
  'M22 33Q27 57 17 59Q31 72 51 65Q72 73 83 58Q73 49 77 34Z',
]
export function Illustration({ index }: { index: number }) {
  const bg = ['#c5ddfb','#b9e4dc','#f6d9b5','#dcd3fa','#f3cccf','#c7dfed','#dae4b5','#cbd2ef'][index % 8]
  const coat = ['#253d63','#34677b','#715067','#425797','#903f4e','#227064','#574881','#98603b'][(index >> 3) % 8]
  const cut = (index >> 6) % 8
  const shape = (index >> 9) % 4
  const detail = (index >> 11) % 4
  const long = !!(Math.floor(index / combinations) & 1)
  const hair = index >= 2 * combinations ? ['#555361','#635b58','#555969','#43495b'][cut % 4] :
    ['#232b40','#3c2a31','#302a3e','#382820'][cut % 4]
  const skin = ['#ffcfaa','#f5ba94','#ffdbc0','#edaf85'][shape]
  const ink = '#282335'
  return (
    <svg aria-hidden="true" viewBox="0 0 100 100" width="100%" height="100%">
      <path fill={bg} d="M0 0H100V100H0Z"/>
      <path fill="#fff" opacity=".21" d="M0 82V0H83Z"/>
      {long && <path fill={hair} d={back[cut]}/>}
      {long && cut === 1 && <ellipse cx="50" cy="14" rx="15" ry="12" fill={hair}/>}
      <path fill={coat} d="M6 105Q8 82 29 79L41 75H59L71 79Q92 82 94 105Z"/>
      <path fill={skin} d="M41 62H59V80L50 89L41 80Z"/>
      <path fill="#a44836" opacity=".21" d="M41 66H59V74Q51 80 41 76Z"/>
      <path fill="#fff" d="M39 75L50 85L61 75L65 80L57 100H43L35 80Z"/>
      {detail === 0 && !long && <path fill="#546689" d="M45 85H55L52 90L55 100H45L48 90Z"/>}
      <path fill="#fff" opacity=".18" d="M37 76L25 84L33 86L28 90L41 100L43 100ZM63 76L75 84L67 86L72 90L59 100L57 100Z"/>
      <g fill={skin}>
        <ellipse cx="27" cy="49" rx="6" ry="8"/><ellipse cx="73" cy="49" rx="6" ry="8"/>
        <path d={['M27 33Q28 15 50 16Q72 15 73 33V50Q71 71 50 73Q29 71 27 50Z',
          'M27 31Q50 7 73 31L71 56Q70 70 50 74Q30 70 29 56Z',
          'M27 32Q50 6 73 32L71 51Q67 69 50 75Q33 69 29 51Z',
          'M26 33Q50 4 74 33L72 55Q70 73 50 72Q30 73 28 55Z'][shape]}/>
      </g>
      <path fill={hair} d={fringe[cut + (long ? 8 : 0)]}/>
      <path fill="none" stroke="#fff" opacity=".15" strokeWidth="3" strokeLinecap="round" d="M30 24Q35 16 46 16"/>
      <g fill={ink}>
        <ellipse cx="39" cy="46" rx="2.3" ry="3"/><ellipse cx="61" cy="46" rx="2.3" ry="3"/>
      </g>
      <g strokeLinecap="round" fill="none">
        <path stroke={hair} strokeWidth={long ? 2 : 2.7} d="M34 39Q39 36 44 39M56 39Q61 36 66 39"/>
        <path stroke="#bc6753" strokeWidth="1.6" d="M50 49L48 54L51 55"/>
        <path stroke="#913e3f" strokeWidth="2.3" d={detail===1 ? 'M44 60Q50 67 56 60' : 'M45 61Q50 64 55 61'}/>
        {detail >= 2 && <g stroke={ink} strokeWidth="1.9">
          <rect x="30" y="40" width="17" height="13" rx={detail===2 ? 6 : 3}/>
          <rect x="53" y="40" width="17" height="13" rx={detail===2 ? 6 : 3}/>
          <path d="M47 45Q50 43 53 45M27 43H30M70 43H73"/>
        </g>}
      </g>
      {long && <g fill="#fff3db"><circle cx="26" cy="56" r="2"/><circle cx="74" cy="56" r="2"/></g>}
    </svg>
  )
}
