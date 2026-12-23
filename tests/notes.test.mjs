// Golden-note tests: node tests/notes.test.mjs
import { readFileSync } from 'node:fs';
import { parseCSV, compute as evaluate, threadList, threadTypes, pitchSwitch } from '../src/logic.js';
// This legacy golden suite describes the pre-toggle hardware.
const compute = (state, data) => evaluate({ lock: 'plain', ...state }, data);
const rd = f => parseCSV(readFileSync(new URL('../data/' + f, import.meta.url), 'utf8'));
const data = { inserts: rd('hardware_nas1130.csv'), nuts: [...rd('hardware_m45938_1.csv'), ...rd('hardware_pem_sp.csv')], studs: [...rd('hardware_m63540_1.csv'), ...rd('hardware_pem_fh4.csv')], materials: rd('materials.csv'), stack: rd('hardware_stud_stack.csv'), studPerf: rd('pem_fh_performance.csv'), clinchDrills: rd('clinch_drills.csv'), threads: rd('threads.csv') };
let fail = 0;
// Golden notes were written against 6061-T6; the app default is 5052-H32 since v1.7.3, so pin 6061 unless a test sets material.
const BASE = { material: '6061-T6' };
function check(name, state, expected, extra) {
  const o = compute({ ...BASE, ...state }, data);
  const ok = o.noteText === expected.join('\n') && (!extra || extra(o));
  if (!ok) { fail++; console.log('FAIL', name, '\n' + o.noteText, '\n--- warnings:', o.warnings.map(w => w.text)); } else console.log('ok  ', name);
}
check('PRD insert example (10-32, 6061-T6, .700 blind, plug)', { thk: '0.700', hole: 'blind' },
  ['4X DRILL #7 (\u00d8.201) <HOLE-DEPTH>.568 MIN', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI <HOLE-DEPTH>.320 MIN FULL THREAD', 'INSTALL 10-32 X .285 THREADED INSERT', 'PN: NAS1130-3-15', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant);
check('insert A304 uses steel drill, legacy PN', { material: 'A304 (annealed)', pnmode: 'legacy', qty: '1', side: 'far', thk: '0.700', hole: 'blind' },
  ['DRILL 13/64 (\u00d8.203) <HOLE-DEPTH>.568 MIN', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI <HOLE-DEPTH>.320 MIN FULL THREAD', 'INSTALL 10-32 X .285 THREADED INSERT', 'PN: NAS1130-3-15', 'CAGE: 80205', 'FAR SIDE']);
check('insert 8-32 thru .500 -> 3D (H .520 > .5 so 2.5D)', { thread: '8-32', hole: 'thru', thk: '0.500' },
  ['4X DRILL #17 (\u00d8.173) THRU', '<HOLE-SINK>\u00d8.200-.230 X 120\u00b0', 'TAP 8-32 STI THRU', 'INSTALL 8-32 X .410 THREADED INSERT', 'PN: NAS1130-08-25', 'CAGE: 80205', 'NEAR SIDE']);
check('nut 10-32 6061 .090 -> CRES 16C', { type: 'nut', thk: '0.090' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 10-32 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-16C', 'CAGE: 80205', 'NEAR SIDE'], o => o.commercial.pn === 'CLSS-032-2' && !o.nonCompliant);
check('nut 10-32 .125 -> 17C, far side', { type: 'nut', thk: '0.125', side: 'far', qty: '2' },
  ['2X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 10-32 SHANK 3 SELF-CLINCHING NUT', 'PN: M45938/1-17C', 'CAGE: 80205', 'FAR SIDE']);
check('nut A304 -> PEM SP commercial-only, caution + insert action', { type: 'nut', material: 'A304 (annealed)', thk: '0.125' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 10-32 SHANK 2 SELF-CLINCHING NUT', 'PN: SP-032-2', 'CAGE: 46384', 'NEAR SIDE'], o => o.commercialOnly && o.commercial.isNotePN && o.nonCompliant && o.warnings.some(w => w.text.includes('90 HRB or less') && w.actions.some(a => a.patch.type === 'insert')));
check('nut A304 4-40 .040 -> SP-440-1 (longest shank that fits)', { type: 'nut', material: 'A304 (annealed)', thread: '4-40', thk: '0.040', qty: '1' },
  ['DRILL #19 (\u00d8.166) THRU', 'INSTALL 4-40 SHANK 1 SELF-CLINCHING NUT', 'PN: SP-440-1', 'CAGE: 46384', 'NEAR SIDE']);
check('nut A304 1/4-20 .062 far -> SP-0420-1', { type: 'nut', material: 'A304 (annealed)', thread: '1/4-20', thk: '0.062', side: 'far' },
  ['4X DRILL 11/32 (\u00d8.344) THRU', 'INSTALL 1/4-20 SHANK 1 SELF-CLINCHING NUT', 'PN: SP-0420-1', 'CAGE: 46384', 'FAR SIDE']);
check('stud A304 10-32 .060 -> FH4-032-8 (auto clears 2T + NAS1149 + MS21044), compliant at limit', { type: 'stud', material: 'A304 (annealed)', thk: '0.060' },
  ['4X DRILL #12 (\u00d8.189) THRU', 'INSTALL 10-32 X .500 SELF-CLINCHING STUD', 'PN: FH4-032-8', 'CAGE: 46384', 'NEAR SIDE FLUSH'], o => o.commercialOnly && !o.nonCompliant && o.info.some(t => t.includes('at the limit')));
check('stud A304 .250 above FH4 sheet range -> warn, auto L clears .850', { type: 'stud', material: 'A304 (annealed)' },
  ['4X DRILL #12 (\u00d8.189) THRU', 'INSTALL 10-32 X .875 SELF-CLINCHING STUD', 'PN: FH4-032-14', 'CAGE: 46384', 'NEAR SIDE FLUSH'], o => o.nonCompliant && o.warnings.some(w => w.text.includes('.040-.095')));
check('stud A304 1/4-20 .090 far, L .625 -> FH4-0420-10', { type: 'stud', material: 'A304 (annealed)', thread: '1/4-20', thk: '0.090', side: 'far', len: '.625' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 1/4-20 X .625 SELF-CLINCHING STUD', 'PN: FH4-0420-10', 'CAGE: 46384', 'FAR SIDE FLUSH'], o => !o.nonCompliant);
check('legacy PN mode keeps PEM CAGE for commercial-only rows', { type: 'stud', material: 'A304 (annealed)', thk: '0.060', pnmode: 'legacy' },
  ['4X DRILL #12 (\u00d8.189) THRU', 'INSTALL 10-32 X .500 SELF-CLINCHING STUD', 'PN: FH4-032-8', 'CAGE: 46384', 'NEAR SIDE FLUSH']);
check('6061 nut auto still picks mil CRES, not PEM', { type: 'nut', thk: '0.090' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 10-32 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-16C', 'CAGE: 80205', 'NEAR SIDE'], o => !o.commercialOnly);
check('nut aluminum requested in 6061 -> ignored, CRES used', { type: 'nut', hwmat: 'aluminum', thk: '0.090' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 10-32 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-16C', 'CAGE: 80205', 'NEAR SIDE'], o => o.hwmatChosen === 'cres' && !o.hwmatAvail.includes('aluminum') && !o.hwmatAvail.includes('carbon'));
check('stud PRD example 10-32 .625 CRES near flush', { type: 'stud', thk: '0.090', len: '.625' },
  ['4X DRILL #12 (\u00d8.189) THRU', 'INSTALL 10-32 X .625 SELF-CLINCHING STUD', 'PN: M63540/1-38C', 'CAGE: 80205', 'NEAR SIDE FLUSH'], o => o.commercial.pn === 'FHS-032-10');
check('stud 1/4-20 thin sheet warning', { type: 'stud', thread: '1/4-20', thk: '0.050', side: 'far' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 1/4-20 X .625 SELF-CLINCHING STUD', 'PN: M63540/1-45C', 'CAGE: 80205', 'FAR SIDE FLUSH'], o => o.nonCompliant);
check('insert thin sheet: no length fits', { thk: '0.100', hole: 'blind' },
  ['4X DRILL #7 (\u00d8.201) <HOLE-DEPTH>.472 MIN', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI <HOLE-DEPTH>.220 MIN FULL THREAD', 'INSTALL 10-32 X .190 THREADED INSERT', 'PN: NAS1130-3-10', 'CAGE: 80205', 'NEAR SIDE'], o => o.nonCompliant);
check('countersink angle always included (ASME Y14.5 4.5.12), legacy csk params ignored', { csk: 'sw', cskAngle: 'false', qty: '1', thk: '0.700', hole: 'blind' },
  ['DRILL #7 (\u00d8.201) <HOLE-DEPTH>.568 MIN', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI <HOLE-DEPTH>.320 MIN FULL THREAD', 'INSTALL 10-32 X .285 THREADED INSERT', 'PN: NAS1130-3-15', 'CAGE: 80205', 'NEAR SIDE']);
check('insert .625 blind: drill point rule drops to 1D', { thk: '0.625', hole: 'blind' },
  ['4X DRILL #7 (\u00d8.201) <HOLE-DEPTH>.472 MIN', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI <HOLE-DEPTH>.220 MIN FULL THREAD', 'INSTALL 10-32 X .190 THREADED INSERT', 'PN: NAS1130-3-10', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant);
check('insert .625 forced 1.5D warns with bottoming/thru actions', { thk: '0.625', len: '1.5', hole: 'blind' },
  ['4X DRILL #7 (\u00d8.201) <HOLE-DEPTH>.568 MIN', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI <HOLE-DEPTH>.320 MIN FULL THREAD', 'INSTALL 10-32 X .285 THREADED INSERT', 'PN: NAS1130-3-15', 'CAGE: 80205', 'NEAR SIDE'], o => o.nonCompliant && o.warnings[0].actions.length === 3);
check('app default (10-32 insert, 6061-T6, .250 thru)', {},
  ['4X DRILL #7 (\u00d8.201) THRU', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI THRU', 'INSTALL 10-32 X .190 THREADED INSERT', 'PN: NAS1130-3-10', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant && o.state.thk === '0.250' && o.state.hole === 'thru');
check('A1008 insert uses steel drill column', { material: 'A1008 CS Type B' },
  ['4X DRILL 13/64 (\u00d8.203) THRU', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI THRU', 'INSTALL 10-32 X .190 THREADED INSERT', 'PN: NAS1130-3-10', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant);
check('A1008 nut auto -> CRES at limit (carbon not allowed)', { type: 'nut', material: 'A1008 CS Type B', thk: '0.090' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 10-32 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-16C', 'CAGE: 80205', 'NEAR SIDE'], o => o.hwmatChosen === 'cres' && !o.nonCompliant && o.info.some(t => t.includes('at the limit')));
check('A1008 nut carbon requested -> ignored, CRES used', { type: 'nut', material: 'A1008 CS Type B', thk: '0.090', hwmat: 'carbon' },
  ['4X DRILL 1/4 (\u00d8.250) THRU', 'INSTALL 10-32 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-16C', 'CAGE: 80205', 'NEAR SIDE'], o => o.hwmatChosen === 'cres');
check('A1008 stud auto -> CRES at limit', { type: 'stud', material: 'A1008 CS Type B', thk: '0.090', len: '.625' },
  ['4X DRILL #12 (\u00d8.189) THRU', 'INSTALL 10-32 X .625 SELF-CLINCHING STUD', 'PN: M63540/1-38C', 'CAGE: 80205', 'NEAR SIDE FLUSH'], o => o.hwmatChosen === 'cres' && !o.nonCompliant);
check('5052 stud and nut never offer carbon or aluminum', { type: 'stud', material: '5052-H32', thk: '0.090', len: '.625' },
  ['4X DRILL #12 (\u00d8.189) THRU', 'INSTALL 10-32 X .625 SELF-CLINCHING STUD', 'PN: M63540/1-38C', 'CAGE: 80205', 'NEAR SIDE FLUSH'], o => o.hwmatAvail.join() === 'cres,pem');
// Standard stock thickness snapping (materials.csv std_thk_in)
function checkSnap(name, state, label, thk, std) {
  const o = compute({ ...BASE, ...state }, data);
  const a = o.warnings.flatMap(w => w.actions).find(x => x.patch.thk);
  const ok = a && a.label === label && a.patch.thk === thk && (!std || std(o.thkStd));
  if (!ok) { fail++; console.log('FAIL', name, a, o.thkStd); } else console.log('ok  ', name);
}
checkSnap('insert 6061 .100 thru -> 1/4 plate', { thk: '0.100' }, 'Set thickness to .250 (1/4 plate T651)', '0.250', t => t.match && t.match.value === '0.100');
checkSnap('insert 6061 .100 blind -> 5/8 plate', { thk: '0.100', hole: 'blind' }, 'Set thickness to .625 (5/8 plate T651)', '0.625');
checkSnap('insert A1008 .100 -> non-standard (exceeds cold rolled stock)', { thk: '0.100', material: 'A1008 CS Type B' }, 'Set thickness to .220 (non-standard)', '0.220');
checkSnap('nut 6061 .030 -> .063 sheet', { type: 'nut', thk: '0.030' }, 'Set thickness to .063 (std sheet)', '0.063', t => t.below.value === '0.025' && t.above.value === '0.032');
checkSnap('nut A1008 .020 -> 16 GA', { type: 'nut', thk: '0.020', material: 'A1008 CS Type B' }, 'Set thickness to .060 (16 GA)', '0.060');
checkSnap('stud A1008 1/4-20 .050 -> 14 GA', { type: 'stud', thread: '1/4-20', thk: '0.050', material: 'A1008 CS Type B' }, 'Set thickness to .075 (14 GA)', '0.075');
checkSnap('FH4 A304 .125 above max -> largest std in range 13 GA', { type: 'stud', material: 'A304 (annealed)', thk: '0.125' }, 'Set thickness to .090 (13 GA)', '0.090');
checkSnap('FH4 A304 .030 below min -> 19 GA', { type: 'stud', material: 'A304 (annealed)', thk: '0.030' }, 'Set thickness to .042 (19 GA)', '0.042', t => t.match.label === '22 GA');
{
  const o = compute({ type: 'nut', material: 'A1008 CS Type B', thk: '0.060' }, data);
  const ok = o.thkStd.match && o.thkStd.match.label === '16 GA';
  if (!ok) { fail++; console.log('FAIL .060 matches 16 GA nominal'); } else console.log('ok   .060 entry matches 16 GA (.0598) within tolerance');
  const d = compute({ material: 'A1008 CS Type B' }, data);
  const ok2 = !d.thkStd.match && d.thkStd.below.value === '0.135' && !d.thkStd.above;
  if (!ok2) { fail++; console.log('FAIL A1008 .250 flagged non-standard'); } else console.log('ok   A1008 .250 flagged non-standard, nearest 10 GA');
}

// v1.4: max 3 decimal places and symbol tags
import { round3, dec, cap3, holeSize, fmtThk } from '../src/logic.js';
{
  const cases = [[round3('0.2055'), '0.206'], [round3('0.2010'), '0.201'], [round3('0.1345'), '0.135'], [round3('0.0598'), '0.060'], [round3('0.250'), '0.250'], [dec('0.1875'), '.188'], [round3(0.99951), '1.000'],
    [cap3('0.0188-0.0375 in'), '.019-.038 in'], [cap3('M45938/1-16C 1.5D 6.7mm'), 'M45938/1-16C 1.5D 6.7mm'], [fmtThk(0.0598), '.060'], [fmtThk(0.25), '.250'],
    [holeSize('.1875', '+.003/-.000').text, '\u00d8.188'], [holeSize('.250', '+.003/-.000').text, '\u00d8.250']];
  for (const [got, want] of cases) { if (got !== want) { fail++; console.log('FAIL 3-place format', got, '!=', want); } }
  console.log('ok   3-place formatting helpers');
  // No value anywhere in any in-scope note, info, warning or details has more than 3 decimal places.
  let worst = null;
  for (const type of ['insert', 'nut', 'stud']) for (const material of ['5052-H32', '6061-T6', 'A304 (annealed)', 'A1008 CS Type B'])
    for (const thread of ['4-40', '8-32', '10-32', '1/4-20']) for (const thk of ['0.020', '0.0598', '0.090', '0.1345', '0.250', '0.700']) for (const hole of ['thru', 'blind']) {
      const o = compute({ type, material, thread, thk, hole }, data);
      const txt = [o.noteText, ...o.info, ...o.warnings.map(w => w.text + ' ' + w.actions.map(a => a.label).join(' ')), ...(o.details || []).flat()].join('\n');
      const m = txt.match(/\d*\.\d{4,}/);
      if (m) worst = worst || `${type} ${material} ${thread} ${thk} ${hole}: ${m[0]}`;
      if (type === 'insert' && !o.noteText.includes('X 120\u00b0')) worst = worst || `${type} ${thread}: missing csk angle`;
    }
  if (worst) { fail++; console.log('FAIL max 3 places / csk angle:', worst); } else console.log('ok   every note, info, warning and detail is at most 3 places; every insert note has the csk angle');
}

// v1.5 stud auto length: shortest L >= 2T + NAS1149 washer max + lock nut max
{ const o = compute({ ...BASE, type: 'stud', thk: '0.090' }, data); const ok = o.row.length_L === '.625' && Math.abs(o.studStack.reqL - .530) < 1e-9;
  if (!ok) { fail++; console.log('FAIL stud auto length 10-32 .090 -> L .625 (req .530)', o.row.length_L); } else console.log('ok   stud auto length 10-32 .090 -> L .625 (req .530)'); }
// v1.7.3: the 2T + washer + nut length is a suggestion only. Shorter studs that clear the sheet are compliant;
// a stud that does not protrude past the sheet still warns.
{ const o = compute({ ...BASE, type: 'stud', thk: '0.090', len: '.375' }, data); const ok = !o.nonCompliant && o.row.length_L === '.375' && o.info.some(t => t.includes('below it'));
  if (!ok) { fail++; console.log('FAIL manual stud shorter than suggestion is accepted', o.warnings.map(w => w.text)); } else console.log('ok   manual stud shorter than suggestion is accepted (info only)'); }
{ const o = compute({ type: 'stud', material: 'A1008 CS Type B', thread: '8-32', thk: '0.500', len: '.500' }, data); const ok = o.nonCompliant && o.warnings.some(w => w.text.includes('does not clear') && w.actions.some(a => a.patch.len));
  if (!ok) { fail++; console.log('FAIL stud that does not clear the sheet warns', o.warnings.map(w => w.text)); } else console.log('ok   stud that does not clear the sheet warns'); }
{ const o = compute({}, data); const ok = o.state.material === '5052-H32' && !o.nonCompliant;
  if (!ok) { fail++; console.log('FAIL app default material 5052-H32', o.state.material); } else console.log('ok   app default material is 5052-H32'); }
{ const perf = st => compute(st, data).details.find(d => d[0].startsWith('Push-out / torque-out / pull-thru'));
  const a = perf({ type: 'stud', material: '6061-T6', thread: '10-32', thk: '0.090' }), b = perf({ type: 'stud', material: 'A1008 CS Type B', thread: '1/4-20', thk: '0.090' }), c = perf({ type: 'stud', material: 'A304 (annealed)', thread: '10-32', thk: '0.060' });
  const ok = a && a[0].includes('FHS') && a[0].includes('Aluminum') && a[1] === '270 lb / 30 in-lb / 1220 lb' && b && b[0].includes('Steel') && b[1] === '575 lb / 100 in-lb / 2550 lb' && c && c[1] === '800 lb / 95 in-lb / 2250 lb';
  if (!ok) { fail++; console.log('FAIL stud PEM performance row', a, b, c); } else console.log('ok   stud spec values show PEM push-out / torque-out / pull-thru'); }
// v1.8.0: 6-32 added; thread list comes from threads.csv
{ const ok = threadList(data).join(',') === '4-40,6-32,8-32,10-32,1/4-20,5/16-24,3/8-24,1/2-20';
  if (!ok) { fail++; console.log('FAIL thread list from threads.csv', threadList(data)); } else console.log('ok   thread list from threads.csv includes 6-32'); }
check('insert 6-32 6061 .250 thru', { thread: '6-32', thk: '0.250' },
  ['4X DRILL #26 (\u00d8.147) THRU', '<HOLE-SINK>\u00d8.180-.210 X 120\u00b0', 'TAP 6-32 STI THRU', 'INSTALL 6-32 X .207 THREADED INSERT', 'PN: NAS1130-06-15', 'CAGE: 80205', 'NEAR SIDE']);
check('nut 6-32 5052 .063 -> M45938/1-9C', { type: 'nut', thread: '6-32', material: '5052-H32', thk: '0.063' },
  ['4X DRILL 3/16 (\u00d8.188) THRU', 'INSTALL 6-32 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-9C', 'CAGE: 80205', 'NEAR SIDE']);
check('nut 6-32 A304 .063 -> SP-632-2', { type: 'nut', thread: '6-32', material: 'A304 (annealed)', thk: '0.063' },
  ['4X DRILL 3/16 (\u00d8.188) THRU', 'INSTALL 6-32 SHANK 2 SELF-CLINCHING NUT', 'PN: SP-632-2', 'CAGE: 46384', 'NEAR SIDE']);
check('stud 6-32 5052 .090 -> #28 drill, M63540/1-14C, MS21044C06 stack', { type: 'stud', thread: '6-32', material: '5052-H32', thk: '0.090' },
  ['4X DRILL #28 (\u00d8.141) THRU', 'INSTALL 6-32 X .500 SELF-CLINCHING STUD', 'PN: M63540/1-14C', 'CAGE: 80205', 'NEAR SIDE FLUSH'], o => o.info.some(t => t.includes('MS21044C06')));
check('stud 6-32 A304 .063 -> FH4-632-6', { type: 'stud', thread: '6-32', material: 'A304 (annealed)', thk: '0.063' },
  ['4X DRILL #28 (\u00d8.141) THRU', 'INSTALL 6-32 X .375 SELF-CLINCHING STUD', 'PN: FH4-632-6', 'CAGE: 46384', 'NEAR SIDE FLUSH']);
// v1.9.0: 3/8-24 and 1/2-20 helical inserts (NASM33537 Table IV p9/p10, Heli-Coil Table V, KATO cross reference)
const D = '\u00d8', S = '<HOLE-SINK>', H = '<HOLE-DEPTH>', DEG = '\u00b0';
check('insert 3/8-24 6061 .500 thru -> 1D NAS1130-6F-10', { thread: '3/8-24', thk: '0.500' },
  [`4X DRILL 25/64 (${D}.391) THRU`, `${S}${D}.420-.450 X 120${DEG}`, 'TAP 3/8-24 STI THRU', 'INSTALL 3/8-24 X .375 THREADED INSERT', 'PN: NAS1130-6F-10', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant && o.commercial.pn === '2TNF-6C-0375' && o.commercial.brand === 'KATO' && !o.commercial.alt);
// v1.10.0: auto length prefers tangless, so 1.500 blind takes 2D NAS1130-6F-20 instead of tanged 3D MS124818.
check('insert 3/8-24 1.500 blind plug auto -> 2D NAS1130-6F-20 (tangless preferred over tanged 3D)', { thread: '3/8-24', thk: '1.500', hole: 'blind', qty: '2' },
  [`2X DRILL 25/64 (${D}.391) ${H}1.000 MIN`, `${S}${D}.420-.450 X 120${DEG}`, `TAP 3/8-24 STI ${H}.790 MIN FULL THREAD`, 'INSTALL 3/8-24 X .750 THREADED INSERT', 'PN: NAS1130-6F-20', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant && o.autoLen === '2.0' && o.commercial.pn === '2TNF-6C-0750');
check('insert 3/8-24 1.500 blind, 3D picked -> tanged MS124818 with notice + 2D action', { thread: '3/8-24', thk: '1.500', hole: 'blind', qty: '2', len: '3.0' },
  [`2X DRILL 25/64 (${D}.391) ${H}1.375 MIN`, `${S}${D}.420-.450 X 120${DEG}`, `TAP 3/8-24 STI ${H}1.170 MIN FULL THREAD`, 'INSTALL 3/8-24 X 1.125 THREADED INSERT', 'BREAK TANG', 'PN: MS124818 UNCOATED', 'CAGE: 80205', 'NEAR SIDE'],
  o => !o.nonCompliant && o.insertType === 'tanged' && o.commercial.pn === '1191-6CN1125' && o.commercial.brand === 'Heli-Coil' && o.info.some(t => t.startsWith('No NAS1130 tangless PN exists for 3/8-24 3D')) && o.infoActions?.[0]?.patch.len === '2.0' && o.choices.find(c => c.value === '3.0').label.endsWith(' - tanged'));
check('insert 3/8-24 2.5D bottoming depth 1.104, plug 1.187', { thread: '3/8-24', thk: '2.000', hole: 'blind', tap: 'bottoming', len: '2.5' },
  [`4X DRILL 25/64 (${D}.391) ${H}1.104 MIN`, `${S}${D}.420-.450 X 120${DEG}`, `TAP 3/8-24 STI ${H}.980 MIN FULL THREAD`, 'INSTALL 3/8-24 X .938 THREADED INSERT', 'BREAK TANG', 'PN: MS124778 UNCOATED', 'CAGE: 80205', 'NEAR SIDE'], o => o.row.min_drill_depth_plug_tap_FP === '1.187');
check('insert 1/2-20 A304 1.000 thru legacy far -> 1.5D tanged MS124700 (no NAS1130; legacy mode ignored)', { thread: '1/2-20', material: 'A304 (annealed)', thk: '1.000', pnmode: 'legacy', side: 'far', qty: '1' },
  [`DRILL 33/64 (${D}.516) THRU`, `${S}${D}.560-.590 X 120${DEG}`, 'TAP 1/2-20 STI THRU', 'INSTALL 1/2-20 X .750 THREADED INSERT', 'BREAK TANG', 'PN: MS124700 UNCOATED', 'CAGE: 80205', 'FAR SIDE'], o => !o.nonCompliant);
check('insert 1/2-20 5052 .500 thru -> no length fits (1D needs .550)', { thread: '1/2-20', material: '5052-H32', thk: '0.500' },
  [`4X DRILL 33/64 (${D}.516) THRU`, `${S}${D}.560-.590 X 120${DEG}`, 'TAP 1/2-20 STI THRU', 'INSTALL 1/2-20 X .500 THREADED INSERT', 'BREAK TANG', 'PN: MS124660 UNCOATED', 'CAGE: 80205', 'NEAR SIDE'], o => o.nonCompliant && o.warnings[0].text.includes('.550'));
check('insert 1/2-20 2.000 thru -> 3D MS124820', { thread: '1/2-20', thk: '2.000' },
  [`4X DRILL 33/64 (${D}.516) THRU`, `${S}${D}.560-.590 X 120${DEG}`, 'TAP 1/2-20 STI THRU', 'INSTALL 1/2-20 X 1.500 THREADED INSERT', 'BREAK TANG', 'PN: MS124820 UNCOATED', 'CAGE: 80205', 'NEAR SIDE'], o => o.commercial.pn === '1191-8CN1500');
for (const thread of ['3/8-24', '1/2-20']) {
  const o = compute({ ...BASE, type: 'stud', thread, thk: '0.090' }, data);
  const w = o.warnings[0];
  const ok = o.noteText === '' && o.nonCompliant && w.noData && w.text.includes('No ' + thread + ' self-clinching stud exists') && w.text.includes('5/16-18') && w.actions.some(a => a.patch.type === 'insert') && w.actions.some(a => a.patch.type === 'nut') && w.actions.some(a => a.patch.thread === '1/4-20');
  if (!ok) { fail++; console.log('FAIL no-stud thread', thread, o.warnings); } else console.log(`ok   stud ${thread}: none exists, warns, offers insert, nut or 1/4-20`);
}
{ const t = threadTypes('3/8-24', data), v = threadTypes('1/2-20', data), u = threadTypes('1/4-20', data);
  const ok = t.insert && t.nut && !t.stud && v.insert && v.nut && !v.stud && u.insert && u.nut && u.stud;
  if (!ok) { fail++; console.log('FAIL threadTypes', t, v, u); } else console.log('ok   threadTypes: 3/8-24 and 1/2-20 insert + nut, no stud; 1/4-20 all types'); }
// v1.9.0: 3/8-24 and 1/2-20 clinch nuts (MIL-N-45938/1B Table I dashes 23-26; PEM CL CLS-0624/-0820; PEM SP-0624 for stainless)
check('nut 3/8-24 5052 .125 -> M45938/1-23C', { type: 'nut', thread: '3/8-24', material: '5052-H32', thk: '0.125' },
  [`4X DRILL 1/2 (${D}.500) THRU`, 'INSTALL 3/8-24 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-23C', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant && !o.commercialOnly && o.commercial.pn === 'CLS-0624-2');
check('nut 3/8-24 .250 -> M45938/1-24C', { type: 'nut', thread: '3/8-24', thk: '0.250' },
  [`4X DRILL 1/2 (${D}.500) THRU`, 'INSTALL 3/8-24 SHANK 3 SELF-CLINCHING NUT', 'PN: M45938/1-24C', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant && o.commercial.pn === 'CLS-0624-3');
check('nut 1/2-20 .125 -> M45938/1-25C, 21/32 drill', { type: 'nut', thread: '1/2-20', thk: '0.125' },
  [`4X DRILL 21/32 (${D}.656) THRU`, 'INSTALL 1/2-20 SHANK 1 SELF-CLINCHING NUT', 'PN: M45938/1-25C', 'CAGE: 80205', 'NEAR SIDE'], o => !o.nonCompliant && o.commercial.pn === 'CLS-0820-1');
check('nut 1/2-20 .250 far -> M45938/1-26C', { type: 'nut', thread: '1/2-20', thk: '0.250', side: 'far' },
  [`4X DRILL 21/32 (${D}.656) THRU`, 'INSTALL 1/2-20 SHANK 2 SELF-CLINCHING NUT', 'PN: M45938/1-26C', 'CAGE: 80205', 'FAR SIDE'], o => !o.nonCompliant && o.commercial.pn === 'CLS-0820-2');
check('nut 3/8-24 A304 .125 -> SP-0624-2 commercial-only', { type: 'nut', thread: '3/8-24', material: 'A304 (annealed)', thk: '0.125' },
  [`4X DRILL 1/2 (${D}.500) THRU`, 'INSTALL 3/8-24 SHANK 2 SELF-CLINCHING NUT', 'PN: SP-0624-2', 'CAGE: 46384', 'NEAR SIDE'], o => o.commercialOnly && o.commercial.isNotePN);
check('nut 3/8-24 A304 .090 -> SP-0624-1', { type: 'nut', thread: '3/8-24', material: 'A304 (annealed)', thk: '0.090', qty: '1' },
  [`DRILL 1/2 (${D}.500) THRU`, 'INSTALL 3/8-24 SHANK 1 SELF-CLINCHING NUT', 'PN: SP-0624-1', 'CAGE: 46384', 'NEAR SIDE'], o => o.commercialOnly);
{ const o = compute({ ...BASE, type: 'nut', thread: '1/2-20', material: 'A304 (annealed)', thk: '0.125' }, data);
  const ok = o.nonCompliant && o.warnings.some(w => w.actions.some(a => a.patch.type === 'insert'));
  if (!ok) { fail++; console.log('FAIL nut 1/2-20 A304', o.noteText, o.warnings); } else console.log('ok   nut 1/2-20 A304: no SP in 1/2-20, warns and offers insert'); }
{ const o = compute({ ...BASE, type: 'nut', thread: '3/8-24', thk: '0.090' }, data);
  const ok = o.nonCompliant && o.warnings.some(w => w.text.includes('.125'));
  if (!ok) { fail++; console.log('FAIL nut 3/8-24 .090 below min', o.noteText, o.warnings); } else console.log('ok   nut 3/8-24 6061 .090: below .125 mil minimum, warns'); }

// v1.9.0: 5/16-18 removed from the app for every hardware type; verified rows kept as spec record (in_app_scope N)
{ const t = threadTypes('5/16-18', data), rows = [...data.inserts, ...data.nuts, ...data.studs].filter(r => r.thread === '5/16-18');
  const ok = !threadList(data).includes('5/16-18') && !t.insert && !t.nut && !t.stud && rows.length === 17 && rows.every(r => r.in_app_scope === 'N');
  if (!ok) { fail++; console.log('FAIL 5/16-18 removed', t, rows.length); } else console.log('ok   5/16-18 removed from thread list; 5 insert + 12 stud rows kept as spec record'); }
// v1.9.0: 5/16-24 nuts and inserts (MIL-N-45938/1B dashes 21/22, NASM33537 Table IV .3125-24) and the 5/16 pitch switch
const gold = (name, st, exp, extra = () => true) => {
  const o = compute({ ...BASE, ...st }, data);
  if (o.noteText !== exp || !extra(o)) { fail++; console.log('FAIL ' + name, o.noteText, o.warnings); } else console.log('ok   ' + name);
};
gold('nut 5/16-24 .100 -> M45938/1-21C, drill Z', { type: 'nut', thread: '5/16-24', thk: '0.100' },
  '4X DRILL Z (\u00d8.413) THRU\nINSTALL 5/16-24 SHANK 2 SELF-CLINCHING NUT\nPN: M45938/1-21C\nCAGE: 80205\nNEAR SIDE', o => !o.warnings.length && o.commercial.pn === 'CLS-0524-2');
gold('nut 5/16-24 .125 -> M45938/1-22C', { type: 'nut', thread: '5/16-24', thk: '0.125' },
  '4X DRILL Z (\u00d8.413) THRU\nINSTALL 5/16-24 SHANK 3 SELF-CLINCHING NUT\nPN: M45938/1-22C\nCAGE: 80205\nNEAR SIDE', o => o.commercial.pn === 'CLS-0524-3');
gold('nut 5/16-24 A304 .060 -> commercial SP-0524-1', { type: 'nut', thread: '5/16-24', thk: '0.060', material: 'A304 (annealed)' },
  '4X DRILL Z (\u00d8.413) THRU\nINSTALL 5/16-24 SHANK 1 SELF-CLINCHING NUT\nPN: SP-0524-1\nCAGE: 46384\nNEAR SIDE', o => o.commercialOnly);
gold('insert 5/16-24 .500 thru -> 1D NAS1130-5F-10', { type: 'insert', thread: '5/16-24', thk: '0.500' },
  '4X DRILL 21/64 (\u00d8.328) THRU\n<HOLE-SINK>\u00d8.360-.390 X 120\u00b0\nTAP 5/16-24 STI THRU\nINSTALL 5/16-24 X .312 THREADED INSERT\nPN: NAS1130-5F-10\nCAGE: 80205\nNEAR SIDE', o => o.commercial.pn === '2TNF-5C-0312');
gold('insert 5/16-24 1.500 blind auto -> 2.5D NAS1130-5F-25 (tangless preferred)', { type: 'insert', thread: '5/16-24', thk: '1.500', hole: 'blind' },
  '4X DRILL 21/64 (\u00d8.328) <HOLE-DEPTH>1.186 MIN\n<HOLE-SINK>\u00d8.360-.390 X 120\u00b0\nTAP 5/16-24 STI <HOLE-DEPTH>.820 MIN FULL THREAD\nINSTALL 5/16-24 X .781 THREADED INSERT\nPN: NAS1130-5F-25\nCAGE: 80205\nNEAR SIDE');
gold('insert 5/16-24 1.500 blind 3D picked -> tanged MS124817 with notice', { type: 'insert', thread: '5/16-24', thk: '1.500', hole: 'blind', len: '3.0' },
  '4X DRILL 21/64 (\u00d8.328) <HOLE-DEPTH>1.342 MIN\n<HOLE-SINK>\u00d8.360-.390 X 120\u00b0\nTAP 5/16-24 STI <HOLE-DEPTH>.980 MIN FULL THREAD\nINSTALL 5/16-24 X .938 THREADED INSERT\nBREAK TANG\nPN: MS124817 UNCOATED\nCAGE: 80205\nNEAR SIDE', o => o.info.some(t => t.includes('5/16-24 3D')) && o.infoActions?.[0]?.patch.len === '2.5');
{ const t = threadTypes('5/16-24', data), o = compute({ ...BASE, type: 'stud', thread: '5/16-24', thk: '0.125' }, data), w = o.warnings[0];
  const ok = t.insert && t.nut && !t.stud && o.noteText === '' && w.noData && w.text.includes('M63540/1 covers 5/16-18 only') && w.actions.some(a => a.patch.thread === '1/4-20') && !w.actions.some(a => a.patch.thread === '5/16-18');
  if (!ok) { fail++; console.log('FAIL stud 5/16-24', t, o.warnings); } else console.log('ok   stud 5/16-24: none exists, warns, offers 1/4-20'); }
{ const cases = [
    [{ type: 'stud', thread: '5/16-18' }, true], [{ type: 'stud', thread: '5/16-18' }, false], [{ type: 'nut', thread: '5/16-18' }, true],
    [{ type: 'insert', thread: '5/16-18' }, false]];
  const none = [{ type: 'stud', thread: '5/16-24' }, { type: 'nut', thread: '5/16-24' }, { type: 'insert', thread: '5/16-24' }, { type: 'stud', thread: '1/4-20' }];
  const bad = [...cases.filter(([st, tc]) => { const r = pitchSwitch(st, tc); return !(r && r.patch.thread === '5/16-24' && r.text.startsWith('Thread pitch changed from 5/16-18 to 5/16-24. 5/16-18 is not offered')); }),
    ...none.filter(st => pitchSwitch(st, true) !== null)];
  if (bad.length) { fail++; console.log('FAIL pitchSwitch', bad); } else console.log('ok   5/16-18 links move to 5/16-24 with notice; no other switching'); }

// ---------------------------------------------------------------- v1.10.0 NAS1130 tangless switch
check('10-32 2D thru -> NAS1130-3-20, no UNCOATED / BREAK TANG, KATO + Heli-Coil alt', { thk: '1.000', len: '2.0', qty: '1' },
  ['DRILL #7 (\u00d8.201) THRU', '<HOLE-SINK>\u00d8.230-.260 X 120\u00b0', 'TAP 10-32 STI THRU', 'INSTALL 10-32 X .380 THREADED INSERT', 'PN: NAS1130-3-20', 'CAGE: 80205', 'NEAR SIDE'],
  o => o.insertType === 'tangless' && o.commercial.pn === '2TNF-3C-0380' && o.commercial.brand === 'KATO' && o.commercial.alt === 'T1191-3C380' && !o.info.some(t => t.includes('NAS1130 tangless PN')) && o.details.some(([k, v]) => k === 'Replaces (tanged)' && v === 'MS124735'));
check('1/2-20 1D -> tanged MS124660 + gap notice with KATO commercial note', { thread: '1/2-20', thk: '1.000', len: '1.0', qty: '1' },
  ['DRILL 33/64 (\u00d8.516) THRU', '<HOLE-SINK>\u00d8.560-.590 X 120\u00b0', 'TAP 1/2-20 STI THRU', 'INSTALL 1/2-20 X .500 THREADED INSERT', 'BREAK TANG', 'PN: MS124660 UNCOATED', 'CAGE: 80205', 'NEAR SIDE'],
  o => o.insertType === 'tanged' && o.info.some(t => t.includes('No NAS1130 tangless PN exists for 1/2-20 1D') && t.includes('2TNF-8C')) && !o.infoActions);
{ // Every in-scope row: tangless notes never contain UNCOATED or BREAK TANG; tanged ones always do; legacy mode never
  // changes an insert note; commercial PNs never appear in the note; hole prep and geometry match v1.9.0 (snapshot).
  const snap = JSON.parse(readFileSync(new URL('./insert_prep_v1.9.0.json', import.meta.url), 'utf8'));
  const bad = [];
  for (const r of data.inserts.filter(r => r.in_app_scope === 'Y')) for (const hole of ['thru', 'blind']) for (const tap of ['plug', 'bottoming']) {
    const st = { thread: r.thread, len: r.length_dia_mult, thk: '3.000', hole, tap };
    const o = compute({ ...BASE, ...st }, data), ol = compute({ ...BASE, ...st, pnmode: 'legacy' }, data);
    const tl = r.insert_type === 'tangless';
    if (tl !== /^NAS1130-(04|06|08|3|4|5F|6F|3C|4F|5C)-(10|15|20|25|30)$/.test(r.note_pn)) bad.push(['pn format', r.note_pn]);
    if (tl && r.note_pn.slice(-2) !== String(Math.round(Number(r.length_dia_mult) * 10))) bad.push(['length code', r.note_pn]);
    if (tl && (o.noteText.includes('UNCOATED') || o.noteText.includes('BREAK TANG'))) bad.push(['tangless suffix', r.note_pn]);
    if (!tl && !(o.noteText.includes(`PN: ${r.note_pn} UNCOATED`) && o.noteText.includes('BREAK TANG'))) bad.push(['tanged lines', r.note_pn]);
    if (ol.noteText !== o.noteText || o.noteText.includes('MS21208')) bad.push(['legacy', r.note_pn]);
    if ((o.commercial.pn && o.noteText.includes(o.commercial.pn)) || /UNCOATED/.test(o.commercial.pn + (o.commercial.alt || ''))) bad.push(['commercial', r.note_pn]);
    const key = `${r.thread}|${r.length_dia_mult}|${hole}|${tap}`;
    if (JSON.stringify({ prep: o.prep, geom: o.geom }) !== JSON.stringify(snap[key])) bad.push(['prep changed', key]);
  }
  const tanged = data.inserts.filter(r => r.in_app_scope === 'Y' && r.insert_type === 'tanged').map(r => `${r.thread} ${r.length_dia_mult}`).sort();
  const gaps = ['1/2-20 1.0', '1/2-20 1.5', '1/2-20 2.0', '1/2-20 2.5', '1/2-20 3.0', '3/8-24 2.5', '3/8-24 3.0', '5/16-24 3.0'].sort();
  if (data.inserts.length !== 55 || JSON.stringify(tanged) !== JSON.stringify(gaps)) bad.push(['gap rows', tanged]);
  if (bad.length) { fail++; console.log('FAIL NAS1130 row sweep', bad.slice(0, 10)); } else console.log('ok   NAS1130 row sweep: suffixes, tanged gaps, legacy ignored, hole prep unchanged vs v1.9.0');
}

if (fail) { console.log(fail + ' failed'); process.exitCode = 1; } else console.log('all passed');
