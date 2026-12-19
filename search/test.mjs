import {test} from 'node:test'
import assert from 'node:assert/strict'
import {katalog} from './katalog.mjs'
const item = {nazwa:'wózki widłowe',tagi_en:['forklifts'],pewnosc:'wysoka',stan:'brak_ogloszenia',cytat:'Zakup wózków widłowych.'}
function project(id,properties={}) {
  return {firma:'Company '+id,numer_umowy:'DEMO-'+id,sprawdzona:true,zakupy:[{...item,...properties}]}
}
const build=(...projects)=>katalog(projects,'2026-01-10')
test('English and Polish lead to the same purchase',()=>{
 const v=build(project(1)).widok({})
 assert.equal(v.szukaj('forklifts').zakupy[0].id,v.szukaj('wózki widłowe').zakupy[0].id)
 assert.deepEqual(v.szukaj('servers').zakupy,[])
})
test('Expired tender is not actionable',()=>{
 const v=build(project(2,{stan:'ucieka',ogloszenie:{termin_ofert:'2026-01-09'}})).widok({})
 assert.equal(v.szukaj('forklifts').zakupy[0].stan,'przepadl')
 assert.deepEqual(v.wybierz('forklifts','all'),[])
})
test('Separate purchases in one project retain distinct stages',()=>{
 const p=project(3)
 p.zakupy.push({...item,demoId:'DEMO-3-PV',nazwa:'fotowoltaika',cytat:'Instalacja paneli',tagi_en:['solar panels'],stan:'przepadl'})
 const v=build(p).widok({})
 assert.equal(v.szukaj('solar panels').zakupy[0].stan,'przepadl')
 assert.equal(v.szukaj('forklifts').zakupy[0].stan,'brak_ogloszenia')
})
test('A saved decision survives rebuilding the catalogue',()=>{
 const decisions={[build(project(4)).poId.keys().next().value]:{decyzja:'biore'}}
 const v=build(project(4)).widok(decisions)
 assert.equal(v.moje().zakupy[0].firma,'Company 4')
 assert.deepEqual(v.wybierz('forklifts','all'),[])
})
test('Shortlist excludes self-built products and hiring',()=>{
 const v=build(project(1,{sama_tworzy:true}),project(2,{stanowisko:true}),project(3)).widok({})
 assert.deepEqual(v.wybierz('forklifts','all').map(x=>x.numer_umowy),['DEMO-3'])
})
test('Shortlist takes one lead per buyer from the three visible rows',()=>{
 const v=build(project(1),{...project(2),firma:'Company 1'},project(3),project(4),project(5)).widok({})
 assert.deepEqual(v.wybierz('forklifts','all').map(x=>x.numer_umowy),['DEMO-1','DEMO-3'])
})
test('Three different buyers appear before the overflow rows',()=>{
 const v=build(project(1),project(2),project(3),project(4)).widok({})
 assert.deepEqual(v.wybierz('forklifts','all').map(x=>x.numer_umowy),['DEMO-1','DEMO-2','DEMO-3'])
})
