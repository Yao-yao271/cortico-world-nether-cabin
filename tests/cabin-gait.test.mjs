import {test} from 'node:test';
import assert from 'node:assert/strict';
import {groundTrip} from '../cortico-world-nether-cabin/web/cabin-figure.js';

test('walking and running plant the feet at both ends and stay inside the path',()=>{
  for(const size of [.43,.6875,1,1.24])for(const run of [false,true])for(const distance of [7,32,176,1304]){
    const trip=groundTrip(distance,run,size,3200,true);
    assert.ok(trip.duration>=120 && trip.duration<=3200);
    assert.ok(trip.rate>=.78 && trip.rate<=1.35);
    const steps=Array.from({length:101},(_,i)=>trip.position(i/100));
    assert.equal(steps[0],0);
    assert.equal(steps.at(-1),1);
    assert.ok(steps.every((p,i)=>!i||p>steps[i-1]));
    assert.ok(steps[1]<.005 && steps[99]>.995);
    for(let i=0;i<=50;i++)assert.ok(Math.abs(steps[i]+steps[100-i]-1)<1e-8);
  }
});

test('travel follows costume scale and changes to a run on a short recall deadline',()=>{
  const walk=groundTrip(120,false,.68,4000,true);
  assert.equal(walk.gait,'walk');
  assert.ok(walk.duration>groundTrip(120,false,1,4000,true).duration);
  assert.ok(walk.duration>groundTrip(120,true,.68,4000,true).duration);
  const recall=groundTrip(900,false,.68,1450,true);
  assert.equal(recall.gait,'run');
  assert.equal(recall.duration,1450);
  assert.equal(groundTrip(180,true,.68,1,true).duration,1);
});

test('a renderer without articulated feet retains its own pace and timing',()=>{
  for(const run of [false,true]){
    const trip=groundTrip(run?190:118,run,.65,3200,false);
    assert.equal(trip.duration,1000);
    assert.equal(trip.rate,1);
    assert.equal(trip.position(.03),.03);
  }
});
