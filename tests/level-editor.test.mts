import assert from 'node:assert/strict';
import { exportLevel } from '../public/js/level-editor/format.js';
import { buildLevel } from '../shared/prefabs.js';
import { Game } from '../server/Game.js';
import { propRow } from '../server/net/Protocol.js';
import { inBox, toWorld } from '../shared/math.js';
import { canPush, massOf, turnProp } from '../shared/carry.js';
import { normalizeLayers } from '../public/js/level-editor/layers.js';
import { defaultRepeat } from '../public/js/level-editor/repeat.js';
import { hitPrefab, prefabBounds } from '../public/js/level-editor/hit.js';
const building={id:'b',name:'Casa',x:10,z:20,w:10,d:8,height:3,elevation:0,thickness:.3,rot:1,interior:true,floor:'#888888',walls:[{id:'w',a:{x:0,z:-4},c:{x:0,z:4}}],openings:[{wall:'edge0',at:5,width:1,kind:'door'}],objects:[{kind:'crate',x:2,z:1,options:{}}]};
const original={id:'teste',start:{x:0,z:0},exit:{x:0,z:30},place:[]};
const json=JSON.stringify(exportLevel(original,{basePlace:[['tree',1,2]],buildings:[building]}));
const parsed=JSON.parse(json,(k,v)=>k==='hp'&&v==='Infinity'?Infinity:v);
const world=buildLevel(parsed,1);
assert.equal(parsed.editor.buildings[0].walls.length,1);
assert.ok(world.obs.some(o=>o.t==='door'));
assert.ok(world.obs.some(o=>o.t==='wall'&&o.hp===Infinity));
assert.ok(world.obs.some(o=>o.t==='crate'&&o.x===9&&o.z===22));
assert.equal(world.rooms.length,1);
const rotatedObject = exportLevel(original,{basePlace:[['desk',3,4,{rot:1}]],buildings:[{...building,objects:[{kind:'desk',x:2,z:1,options:{rot:2}}]}]});
assert.equal(rotatedObject.place[0][3].rot,1);
assert.equal(rotatedObject.place.find(p=>p[0]==='desk' && p[1]===9)[3].rot,3);
const volume=exportLevel(original,{basePlace:[],buildings:[{...building,interior:false}]});
assert.equal(volume.place[0][0],'building');
assert.ok(buildLevel(volume,1).obs.some(o=>o.t==='bldg'));
console.log('Editor: exportação, colisão, porta, interior e rotação corretos');

assert.ok(hitPrefab('fence',{w:4,d:.4,rot:1},0,1.8,.1));
assert.ok(!hitPrefab('fence',{w:4,d:.4,rot:1},1.8,0,.1));
assert.ok(hitPrefab('spot',{w:8,d:4},3,1,.1));
assert.ok(hitPrefab('store',{},-1,3.5,.1));
assert.ok(!hitPrefab('store',{},100,100,.1));
const turned = buildLevel({...original,place:[['desk',0,0,{angle:37}],['crate_small',5,0,{angle:37}],['fence',10,0,{angle:37}]]},1);
const turnedDesk=turned.obs.find(o=>o.t==='furniture');
assert.ok(Math.abs(turnedDesk.yaw+37*Math.PI/180)<1e-9);
assert.ok(inBox(turnedDesk,...toWorld(turnedDesk,turnedDesk.hw-.01,0)));
assert.ok(!inBox(turnedDesk,...toWorld(turnedDesk,turnedDesk.hw+.2,0)));
assert.equal(propRow(turnedDesk)[24],37);
const turnedCrate=turned.obs.find(o=>o.t==='crate');
assert.ok(canPush(turnedCrate));
assert.ok(Math.abs(massOf(turnedCrate)-massOf(buildLevel({...original,place:[['crate_small',5,0]]},1).obs[0]))<1e-6);
const beforeTurn=turnedCrate.yaw;turnProp(turnedCrate,1);
assert.ok(Math.abs(turnedCrate.yaw-beforeTurn-Math.PI/2)<1e-9);
assert.ok(turned.obs.filter(o=>o.t==='fence').every(o=>Math.abs(o.yaw+37*Math.PI/180)<1e-9));
assert.throws(()=>buildLevel({...original,place:[['store',0,0,{angle:37}]]},1),/Rotação livre/);
assert.deepEqual(prefabBounds('fence',{w:4,d:2,rot:1}),{x0:-1,x1:1,z0:-2,z1:2});
const storeBounds=prefabBounds('store');
assert.ok(storeBounds.x0 < -7 && storeBounds.x1 > 7 && storeBounds.z0 < -7 && storeBounds.z1 > 7);

const previewGame = new Game({emit(){}}, seed => buildLevel(parsed, seed), 'topdown');
assert.equal(previewGame.world.level.start.x, 0);
assert.ok(previewGame.world.obs.some(o => o.t === 'crate' && o.x === 9 && o.z === 22));
previewGame.reset();
assert.ok(previewGame.world.obs.some(o => o.t === 'crate' && o.x === 9 && o.z === 22));

const layered = normalizeLayers({basePlace:[['tree',1,2],['barrel',3,4]],buildings:[structuredClone(building)]});
assert.deepEqual(layered.baseLayers, ['default','default']);
assert.equal(layered.buildings[0].objects[0].layer, 'default');
layered.layers.push({id:'second',name:'Props',visible:false,locked:true});
layered.activeLayer='second'; layered.baseLayers[1]='second'; layered.markerLayers.exit='second'; layered.buildings[0].objects[0].layer='second';
const savedLayers=exportLevel(original,layered);
assert.equal(savedLayers.editor.baseLayers[1], 'second');
assert.equal(savedLayers.editor.markerLayers.exit, 'second');
assert.equal(savedLayers.editor.buildings[0].objects[0].layer, 'second');
assert.equal(buildLevel(savedLayers,1).obs.length,buildLevel(exportLevel(original,{basePlace:layered.basePlace,buildings:layered.buildings}),1).obs.length);
const restored=normalizeLayers({basePlace:savedLayers.place.slice(0,savedLayers.editor.baseCount),buildings:savedLayers.editor.buildings},savedLayers.editor);
assert.equal(restored.activeLayer,'second'); assert.equal(restored.layers[1].visible,false); assert.equal(restored.layers[1].locked,true);

const pointPreview = {...parsed, start:{x:12.25,z:-7.5}};
const pointGame = new Game({emit(){}}, seed => buildLevel(pointPreview,seed), 'topdown');
const previewPlayer = pointGame.join({id:'preview',emit(){}},'Teste');
assert.equal(previewPlayer.char.x,12.25);
assert.equal(previewPlayer.char.z,-7.5);
assert.deepEqual(original.start,{x:0,z:0});


// A grade edit?vel ? expandida para o jogo e restaurada sem duplicar c?pias.
const repetition={offsetX:2,offsetY:3,offsetZ:4,countX:2,countY:2,countZ:2};
const repeating=normalizeLayers({basePlace:[['crate',1,2,{y:1}]],buildings:[]});
repeating.baseRepeats[0]=repetition;
const repeatSaved=exportLevel(original,repeating);
assert.equal(repeatSaved.place.length,8);
assert.deepEqual(repeatSaved.place.find(p=>p[1]===3&&p[2]===6),['crate',3,6,{y:1}]);
assert.ok(repeatSaved.place.some(p=>p[1]===3&&p[2]===6&&p[3].y===4));
const repeatRestored=normalizeLayers({basePlace:repeatSaved.place.slice(0,repeatSaved.editor.baseCount),buildings:repeatSaved.editor.buildings},repeatSaved.editor);
assert.deepEqual(repeatRestored.baseRepeats[0],repetition);
assert.equal(exportLevel(original,repeatRestored).place.length,8);
const insideRepeated={...structuredClone(building),objects:[{kind:'crate',x:2,z:1,options:{},repeat:{...repetition,countX:2,countY:1,countZ:1}}]};
const insideSaved=exportLevel(original,{basePlace:[],buildings:[insideRepeated]});
assert.ok(insideSaved.place.some(p=>p[0]==='crate'&&p[1]===9&&p[2]===24));
assert.deepEqual(insideSaved.editor.buildings[0].objects[0].repeat,insideRepeated.objects[0].repeat);

repeating.baseRepeats[0]={...repetition,positions:{'1,0,0':{x:1,z:-1}},overrides:{'1,0,0':{w:3}},excluded:{'1,1,1':true}};
const editedRepeat=exportLevel(original,repeating);
assert.equal(editedRepeat.place.length,7);
assert.ok(editedRepeat.place.some(p=>p[1]===4&&p[2]===1&&p[3].w===3));
const editedRestore=normalizeLayers({basePlace:editedRepeat.place.slice(0,editedRepeat.editor.baseCount),buildings:[]},editedRepeat.editor);
assert.deepEqual(exportLevel(original,editedRestore).place,editedRepeat.place);

insideRepeated.objects[0].repeat.overrides={'1,0,0':{w:4,y:2,rot:1}};
const insideEdited=exportLevel(original,{basePlace:[],buildings:[insideRepeated]});
const changedInside=insideEdited.place.find(p=>p[0]==='crate'&&p[1]===9&&p[2]===24);
assert.equal(changedInside[3].w,4);
assert.equal(changedInside[3].y,2);
assert.equal(changedInside[3].rot,2);

// A grade come?a com espa?amento suficiente para o tamanho e a rota??o do objeto.
assert.deepEqual(defaultRepeat('shelf'), {offsetX:6,offsetY:1.9,offsetZ:.8,countX:1,countY:1,countZ:1});
assert.deepEqual(defaultRepeat('fence',{w:4,d:2,h:3,rot:1}), {offsetX:2,offsetY:3,offsetZ:4,countX:1,countY:1,countZ:1});
const rotatedRepeat=defaultRepeat('crate',{w:4,d:2,angle:45});
assert.ok(Math.abs(rotatedRepeat.offsetX-6*Math.SQRT1_2)<1e-9 && Math.abs(rotatedRepeat.offsetZ-6*Math.SQRT1_2)<1e-9);
