import {Context} from '@deepseek-ai/cordis'
import {SkillRegistry} from '@deepseek-ai/dsh-skill'

export async function testRegistry(){
  const ctx=new Context()
  try{
    await ctx.plugin(SkillRegistry)
    const skills=ctx.get('skills')
    const add=(name,userInvocable=true,modelInvocable=true)=>skills.register({
      name,description:'合成验收 '+name,content:'合成核对规则 '+name,
      invocation:{userInvocable,modelInvocable},source:'runtime'
    })
    add('office-test-sample',true,false)
    add('office-test-auto')
    add('office-test-blocked')
    add('office-test-private',false)
    const remove=add('office-test-revoke')
    const rule={
      shared:['office-test-sample','office-test-auto','office-test-private','office-test-revoke'],
      automaticShared:['office-test-sample','office-test-auto','office-test-private']
    }
    const config={skills:{docs:rule,sheets:rule,slides:rule}}
    return {skills,remove,config,close:()=>ctx.fiber.dispose()}
  }catch(error){
    await ctx.fiber.dispose()
    throw error
  }
}
