// Exercise the real vault functions with an asynchronous in-memory transaction double.
import assert from 'node:assert/strict'
import {add,change,readSave,refresh,restore} from '../lib/local-vault.ts'
let persisted, failWrite=false
globalThis.indexedDB={open(){
 const open={}
 queueMicrotask(()=>{
 open.result={close(){},transaction(){
 let pending,aborted=false
 const tx={abort(){aborted=true;tx.onabort()},objectStore(){return {
 get(){const req={}
 queueMicrotask(()=>{req.result=structuredClone(persisted);req.onsuccess()
 if(!aborted){if(pending)persisted=pending;tx.oncomplete()}})
 return req},
 put(value){if(failWrite)throw Error('quota');pending=structuredClone(value)}
 }}}
 return tx}}
 open.onsuccess()
 })
 return open
}}
const card={itemType:'card',name:'Private label',productId:12345,printing:'Foil',unitCost:10,quantity:2,taxable:true,taxRate:10}
assert.equal((await readSave()).items.length,0)
await add(card)
let calls=0
globalThis.fetch=async(url,opts)=>{
 calls++
 assert.equal(url,'/api/prices')
 assert.equal(opts.cache,'no-store')
 assert.equal(opts.credentials,'omit')
 assert.deepEqual(JSON.parse(opts.body),{items:[{productId:12345,printing:'Foil',itemType:'card'}]})
 await change({id:1,action:'quantity',delta:1})
 return Response.json({quotes:[{price:22}]})
}
const result=await refresh(true)
assert.equal(calls,1)
assert.equal(result.updated,1)
assert.equal(result.items[0].quantity,3)
assert.equal(result.history[0].marketRoi,100)
assert.equal(result.history[0].adjustedRoi,0)
assert.deepEqual(Object.values(result.items[0].prices),[22])
await refresh(false)
assert.equal(calls,1)
globalThis.fetch=async()=>{throw Error('offline')}
assert.equal((await refresh(true)).failed,1)
assert.equal((await readSave()).items[0].marketPrice,22)
failWrite=true
await assert.rejects(change({id:1,action:'delete'}))
failWrite=false
assert.equal((await readSave()).items.length,1)
await change({id:1,action:'display',displayLocation:'binder'})
await change({id:1,action:'sell',soldAt:'2026-01-01',soldPrice:66,saleNote:'sold'})
await add(card)
assert.equal((await readSave()).items.length,2)
const backup=JSON.stringify(await readSave())
await assert.rejects(restore(backup))
persisted=undefined
assert.throws(()=>restore('{"format":"wrong"}'))
assert.equal(JSON.stringify(await restore(backup)),backup)
await change({id:2,action:'delete'})
assert.equal((await readSave()).items.length,1)
console.log('Autosave, private requests, ROI, in-flight edits, offline, abort, resale, backup and delete passed')
