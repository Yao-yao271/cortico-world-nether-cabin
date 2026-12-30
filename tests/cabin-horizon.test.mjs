import assert from 'node:assert/strict';
import {test} from 'node:test';
import {cameraTarget,MINE_X} from '../cortico-world-nether-cabin/web/cabin-horizon.js';

test('the first harvest, three farm beds and the mine each have a stationary view',()=>{
  for(const width of [500,768,1366,1920,2560]) {
    for(const x of [0,.075,.235,.402,.72,.822,.845])assert.equal(cameraTarget(x*width,width),0);
    for(const x of [1.27,1.5,1.73])assert.equal(cameraTarget(x*width,width),width);
    for(const x of [2.36,MINE_X,3])assert.equal(cameraTarget(x*width,width),width*2);
    for(const x of [1,2])assert.equal(cameraTarget(x*width,width),(x-.5)*width);
  }
});

test('crossing either seam is continuous in both directions and keeps the walker in frame',()=>{
  const width=1024;
  let last=0;
  for(let x=0;x<=width*3;x++){
    const camera=cameraTarget(x,width);
    assert.ok(camera>=last && camera-last<4.1);
    assert.ok(camera<=2*width);
    assert.ok(x-camera>=0 && x-camera<=width);
    if(camera!==0 && camera!==width && camera!==width*2) {
      assert.ok(x-camera>=.14*width && x-camera<=.86*width);
    }
    last=camera;
  }
  for(const seam of [width,2*width])for(let dx=0;dx<width*.22;dx++){
    const there=cameraTarget(seam+dx,width),back=cameraTarget(seam-dx,width);
    assert.ok(Math.abs(there+back-(2*seam-width))<1e-8);
  }
});

test('out-of-range positions and a minimized viewport cannot expose a void',()=>{
  assert.equal(cameraTarget(-40,900),0);
  assert.equal(cameraTarget(3400,900),1800);
  for(const value of [NaN,Infinity,-Infinity,undefined,null]) {
    assert.equal(cameraTarget(value,960),0);
    assert.equal(cameraTarget(960,value),0);
  }
  assert.equal(cameraTarget(540,0),0);
  assert.equal(cameraTarget(500,-1),0);
});
