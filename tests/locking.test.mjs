import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {compute, lockingRows, parseCSV, DEFAULT_STATE, encodeState, decodeState} from '../src/logic.js';
import {drawSection} from '../src/drawing.js';
const read = name => parseCSV(readFileSync(new URL('../data/' + name + '.csv', import.meta.url), 'utf8'));
const inserts = read('hardware_nas1130');
const data = {inserts, lockInserts: lockingRows(inserts, read('hardware_nas1130_locking')),
  lockNuts: read('hardware_pem_lks'), materials: read('materials'), threads: read('threads'),
  studs: read('hardware_m63540_1'), nuts: read('hardware_m45938_1'), clinchDrills: read('clinch_drills'),
  stack: read('hardware_stud_stack'), studPerf: read('pem_fh_performance')};
const run = state => compute(state, data);
assert.equal(run({}).row.note_pn, 'NAS1130-3L10');
assert.equal(run({}).nonCompliant, false);
assert.equal(run(decodeState('#qty=5')).row.note_pn, 'NAS1130-3-10');
for (const lock of ['plain','locking']) {
  const s = {...DEFAULT_STATE, type:'nut', lock};
  assert.deepEqual({...DEFAULT_STATE,...decodeState(encodeState(s))}, s);
}
assert.equal(data.lockInserts.length, 32);
for (const [thread, code, count] of [['4-40','04',5],['6-32','06',5],['8-32','08',5],
  ['10-32','3',5],['1/4-20','4',5],['5/16-24','5F',4],['3/8-24','6F',3]]) {
  assert.equal(run({thread}).choices.length, count);
  for (const len of ['1.0','1.5','2.0','2.5','3.0'].slice(0,count)) {
    for (const hole of ['thru','blind']) {
      const s = {thread,len,hole,thk:'2.0'};
      const o = run(s);
      assert.equal(o.row.note_pn, 'NAS1130-' + code + 'L' + Number(len)*10);
      assert.equal(o.prepText, run({...s,lock:'plain'}).prepText);
      assert.match(o.noteText,/ LOCKING THREADED INSERT\n/);
      assert.doesNotMatch(o.noteText,/BREAK TANG|UNCOATED/);
      assert.match(o.commercial.pn,/^2TL/);
      assert.equal(o.commercial.alt,null);
    }
  }
}
assert.equal(data.lockNuts.length,8);
for (const [thread,code,hole] of [['4-40','440','.187'],['6-32','632','.219'],['8-32','832','.266'],['10-32','032','.312']]) {
  const nut = {type:'nut',thread,pnmode:'legacy'};
  assert.ok(run({...nut,thk:'.039'}).nonCompliant);
  for (const [thk,n] of [['.040',1],['.055',1],['.056',2],['.250',2]]) {
    const o = run({...nut,thk});
    assert.equal(o.nonCompliant,false);
    assert.equal(o.row.note_pn,'LKS-'+code+'-'+n+'MD');
    assert.match(o.noteText,/ LOCKING SELF-CLINCHING NUT\n/);
    assert.equal(o.prep[0],'4X Ø'+hole+' +.003/-.000 THRU');
    assert.ok(o.noteText.includes('CAGE: 46384'));
    assert.equal(o.geom.hole, Number(hole));
    assert.doesNotMatch(drawSection(o.geom,{title:'test'}).svg,/NaN|undefined/);
    assert.doesNotMatch(JSON.stringify(o.details),/undefined|304 SS/);
  }
  assert.ok(run({...nut,material:'A304 (annealed)'}).nonCompliant);
  assert.ok(run({...nut,material:'A1008 CS Type B'}).nonCompliant);
}
for (const s of [{thread:'1/2-20'}, {thread:'5/16-24',len:'3.0'}, {thread:'3/8-24',len:'2.5'},
  ...['1/4-20','5/16-24','3/8-24','1/2-20'].map(thread=>({type:'nut',thread}))]) {
  const o = run(s);
  assert.equal(o.noteText,'');
  assert.equal(o.geom,null);
  assert.ok(o.nonCompliant);
}
assert.equal(run({type:'stud'}).noteText,run({type:'stud',lock:'plain'}).noteText);
console.log('Passed: 32 NAS1130 locking inserts, 8 LKS nuts, fit boundaries, exclusions, links and stud parity.');
