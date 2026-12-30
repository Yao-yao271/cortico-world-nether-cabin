import test from 'node:test';
import assert from 'node:assert/strict';
import { CabinBlockField } from '../cortico-world-nether-cabin/web/cabin-blocks.js';
import { homesteadArt, woodlandArt } from '../cortico-world-nether-cabin/web/cabin-homestead-art.js';
import { createHomesteadView } from '../cortico-world-nether-cabin/web/cabin-homestead-view.js';

const places=['pine','creek','maple'];
const supplies=['tree','rock','stump','rubble','wood','stone'];

test('all three routes have distinct badges, scenery, resources and carried supplies',()=>{
  for (const draw of [homesteadArt,woodlandArt,...supplies.map(id=>place=>homesteadArt(id,place))]) {
    const art=places.map(place=>draw(place));
    assert.equal(new Set(art).size,3);
    for (const svg of art) {
      assert.match(svg,/^<svg [^>]*shape-rendering="crispEdges".*<\/svg>$/);
      assert.doesNotMatch(svg,/href=|<script|<image|NaN|undefined|Infinity/);
    }
  }
  for (const place of places) {
    assert.match(woodlandArt(place),/viewBox="0 0 480 240"/);
    assert.match(homesteadArt(place),/viewBox="0 0 24 24"/);
    assert.doesNotMatch(homesteadArt(place),/ id=/);
    for (const id of ['axe','pick','bench','house']) assert.equal(homesteadArt(id,place),homesteadArt(id));
  }
  assert.equal(woodlandArt(),woodlandArt('pine'));
  assert.equal(woodlandArt('unknown'),woodlandArt());
  assert.equal(homesteadArt('tree','__proto__'),homesteadArt('tree'));
  assert.equal(homesteadArt('constructor','creek'),'');
});

class Node {
  style={};
  dataset={};
  children=[];
  setAttribute() {}
  append(node) { node.parentNode=this;this.children.push(node); }
  remove() { this.parentNode.children=this.parentNode.children.filter(n=>n!==this); }
  find(name) {
    return this.children.flatMap(n=>n.className==='cabin-home-'+name ? [n] : n.find(name));
  }
}

test('the selected clearing respects wallpaper and leaves the room and field intact',t=>{
  const saved=globalThis.document;
  t.after(()=>{ if (saved) globalThis.document=saved; else delete globalThis.document; });
  globalThis.document={createElement:()=>new Node()};
  for (const custom of [false,true]) for (const choice of [...places,undefined,'invalid']) {
    const place=places.includes(choice)?choice:'pine';
    const root=new Node(), effects=new Node(), world=new Node(), wallpaper=new Node();
    world.classList={contains:name=>custom && name==='has-custom-art'};
    root.append(effects);
    root.append(world);
    world.append(wallpaper);
    const field=new CabinBlockField({width:640,height:440,cellSize:28});
    const view=createHomesteadView({
      place:choice,world,effects,field,center:7,spots:{wood:{col:2},stone:{col:12}},
      reduced:()=>true,hand:()=>({x:73,y:98}),point:()=>({x:60,y:120}),
    });
    view.scout();
    view.scout();
    assert.equal(root.find('scout').length,2);
    const back=root.find('woods');
    assert.equal(back.length,custom?0:1);
    if (!custom) {
      assert.equal(back[0].dataset.place,place);
      assert.equal(back[0].innerHTML,woodlandArt(place));
    }
    view.reveal();
    assert.equal(root.find('scout').length,0);
    const check=(name,expected)=>{
      const nodes=root.find(name);
      assert.deepEqual(nodes.map(n=>n.dataset.art),expected);
      for (const n of nodes) {
        assert.equal(n.dataset.place,place);
        assert.equal(n.innerHTML,homesteadArt(n.dataset.art,place));
      }
    };
    check('resource',['tree','rock']);
    view.spent('wood');
    view.spent('stone');
    check('resource',['stump','rubble']);
    view.collect('host','wood',1);
    view.collect('guest','stone',-1);
    check('load',['wood','stone']);
    view.build();
    view.clear();
    assert.deepEqual(world.children,[wallpaper]);
    assert.deepEqual(root.children,[effects,world]);
    assert.equal(effects.children.length,0);
    assert.equal(field.blocks.length,0);
  }
});
