import {handle} from './api.mjs'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
async function picks(owners){
 const db=new DatabaseSync(':memory:')
 db.exec('CREATE TABLE orders(id INTEGER PRIMARY KEY,owner TEXT,data TEXT)')
 for(const id of owners)db.prepare('INSERT INTO orders(owner,data) VALUES(?,?)').run('account:'+id,JSON.stringify({items:[{id:1},{id:2}],time:Date.now(),note:'private'}))
 const adapter={prepare:sql=>({bind:()=>({all:()=>({results:db.prepare(sql).all()})})})}
 const res=await handle(new Request('https://example.invalid/api/picks'),adapter)
 db.close()
 assert.equal(res.status,200)
 return res.json()
}
assert.deepEqual(await picks(['a','a','b']),{})
assert.deepEqual(await picks(['a','b','c']),{best:[1,2],recent:[1,2],1:[2],2:[1]})
console.log('PASS aggregate product IDs, distinct buyer threshold and pairings')
