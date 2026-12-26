import test from 'node:test'
import assert from 'node:assert/strict'
import { apply } from '../dist/index.js'

test('tag endpoint rejects unknown actions, query injection and forged validation', async () => {
  let route, close
  apply({effect: f => {close = f()}, get: () => ({fetch: {register(r){route = r; return async () => {}}}})})
  try {
    for (const input of [
      {action:'query'}, {action:'list',sql:'select 1'}, {action:'list',path:'x'},
      {action:'save',id:'',stamp:0,config:{sql:'select 1'}},
      {action:'publish',results:[]}, {action:'run'}, {action:'pick',kind:'staff',query:'a'.repeat(100)},
    ]) {
      const reply = await route.fetch(new Request('http://localhost'+route.path, {method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({op:'tag',...input})}))
      assert.equal(reply.status,400)
    }
  } finally { await close() }
})
