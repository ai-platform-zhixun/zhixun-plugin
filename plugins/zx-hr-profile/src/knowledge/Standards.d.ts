import type {GroupV2} from '../PortraitSession'
import type {Department} from '../directory-tree'
export function Standards(props:{
  profile:GroupV2['profile']
  departments:Department[]
  catalog:string[][]
  pick:(name:string)=>void
  session:Map<string,unknown>
}):React.JSX.Element
