// O viewport: mantém a cena igual ao documento, move a câmera e transforma gestos do ponteiro em comandos do store.
// Durante um arrasto só a pose dos objetos muda; o documento recebe uma única mudança quando o gesto termina.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { S } from '../../core/state.js';
import { cv, renderer, scene, camera as persp, PSCALE } from './renderer.js';
import { sun, SUN_DIR, spot, head2, mates, aura, pf, ef, xf, fl, exitLight } from '../../render/lights.js';
import { floor, tileM, asphaltM } from '../../render/materials.js';
import { setEnv, updateEnv } from '../../render/environment.js';
import { PREFABS } from '/shared/prefabs.js';
import { tiltAround, tiltHalf } from '/shared/tilt.js';
import * as D from '../document.js';
import { defaultOptions, drawMode, headingOf, isGround, sizeAxes, turnMode, uprightOf, withHeading } from '../prefabInfo.js';
import { prefabBounds } from '../hit.js';
import { magnet, snapTo } from '../snapping.js';
import { cutFloor, poolOf } from '../../world/water.js';
import { buildJoints, buildMarker, buildRows, disposeView, hash, textSprite } from './views.js';
import { createOutline } from './outline.js';

const DEG = Math.PI / 180, V = THREE.Vector3, DIM = 1, MARK = 2, HOVER = 3;   // camadas do three: contexto esmaecido, contorno da seleção e do hover
const AMBER = 0xffb224, GUIDE = 0xff4fa3, WALLS = ['wall', 'wall_concrete', 'window', 'door', 'parede'], ZONES = ['spot', 'encounter', 'room'];
const GAME_TILT = Math.atan(.82);   // inclinação da câmera na partida
const num = v => v.toFixed(2).replace(/\.?0+$/, '');

export function createViewport(store, host) {
  host.append(cv); cv.tabIndex = 0; cv.className = 'stage-canvas';
  const ortho = new THREE.OrthographicCamera(-10, 10, 10, -10, -400, 800); let camera = persp, dirty = true, disposed = false, raf = 0;
  let stale = true, lit = '';   // sombras: refeitas só quando a cena ou a luz mudam, não a cada giro da câmera
  const invalidate = () => { dirty = stale = true; };
  for (const l of [spot, head2, ...mates, aura, pf, ef, xf, fl, exitLight]) l.visible = false;   // luzes da partida (lanterna, tiro, explosão)
  const hemi = scene.children.find(o => o.isHemisphereLight); sun.layers.enableAll(); hemi.layers.enableAll(); sun.shadow.mapSize.set(2048, 2048);
  scene.remove(S.world); S.lampLights = []; for (let i = 0; i < 8; i++) { const l = new THREE.PointLight(0xffc27a, 0, 14, 1.3); l.layers.enableAll(); l.visible = false; scene.add(l); S.lampLights.push(l); }

  /* ---------- apoio visual: grade, limites, guias, prévia de desenho ---------- */
  const root = new THREE.Group(), helpers = new THREE.Group(); scene.add(root, helpers);
  const grid = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { step: { value: 1 }, c: { value: new V() }, far: { value: 60 } },
    vertexShader: 'varying vec3 w; void main(){ vec4 p=modelMatrix*vec4(position,1.); w=p.xyz; gl_Position=projectionMatrix*viewMatrix*p; }',
    fragmentShader: `varying vec3 w; uniform float step,far; uniform vec3 c;
      float ln(float s){ vec2 q=w.xz/s, d=fwidth(q), g=abs(fract(q-.5)-.5)/d; return (1.-min(min(g.x,g.y),1.))*(1.-smoothstep(.12,.5,max(d.x,d.y))); }
      void main(){ float k=1.-smoothstep(far*.45,far,distance(w.xz,c.xz)), a=max(ln(step)*.09,ln(step*10.)*.2);
        vec2 e=abs(w.xz)/fwidth(w.xz); vec3 col=vec3(1.); if(e.y<1.1){col=vec3(.95,.33,.36);a=.5;} if(e.x<1.1){col=vec3(.33,.56,1.);a=.5;} gl_FragColor=vec4(col,a*k); }`
  })); grid.position.y = .036; grid.renderOrder = 1; helpers.add(grid);
  const loop = (color, opts = {}) => { const l = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints([[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(([x, z]) => new V(x, 0, z))), new THREE.LineBasicMaterial({ color, transparent: true, ...opts })); l.renderOrder = 5; return l; };
  const limits = loop(0xffffff, { opacity: .45 }); limits.position.y = .05; helpers.add(limits);
  const guideMat = new THREE.LineBasicMaterial({ color: GUIDE, depthTest: false, transparent: true, toneMapped: false }), guides = [0, 1].map(() => { const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints([new V(), new V()]), guideMat); l.renderOrder = 30; l.visible = false; l.frustumCulled = false; helpers.add(l); return l; });
  function showGuides(list, y = 0) { guides.forEach((l, i) => { const g = list[i]; l.visible = !!g; if (!g) return; const p = l.geometry.attributes.position, a = g.from - .6, b = g.to + .6; if (g.axis === 'x') { p.setXYZ(0, g.at, y + .08, a); p.setXYZ(1, g.at, y + .08, b); } else { p.setXYZ(0, a, y + .08, g.at); p.setXYZ(1, b, y + .08, g.at); } p.needsUpdate = true; }); }
  const draft = new THREE.Group(), draftFill = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, .5, 0), new THREE.MeshBasicMaterial({ color: AMBER, transparent: true, opacity: .16, depthWrite: false, toneMapped: false })), draftEdge = new THREE.LineSegments(new THREE.EdgesGeometry(draftFill.geometry), new THREE.LineBasicMaterial({ color: AMBER, depthTest: false, transparent: true, toneMapped: false }));
  draft.add(draftFill, draftEdge); draft.visible = false; draftEdge.renderOrder = 30; helpers.add(draft);
  function showDraft(x, y, z, w, h, d, deg = 0, bad = false) { draft.visible = true; draft.position.set(x, y, z); draft.scale.set(Math.max(.02, w), Math.max(.02, h), Math.max(.02, d)); draft.rotation.y = -deg * DEG; draftFill.material.color.set(bad ? 0xff4d4d : AMBER); draftEdge.material.color.copy(draftFill.material.color); }
  const marquee = document.createElement('div'); marquee.className = 'stage-marquee'; marquee.hidden = true; host.append(marquee);

  /* ---------- cena = documento ---------- */
  const views = new Map(); let joints = null;   // id -> { group, e, key, built, box, ... }
  const contentKey = (e, rows) => JSON.stringify([e.type, e.kind, rows.map(([k, x, z, o]) => [k, +(x - e.x).toFixed(3), +(z - e.z).toFixed(3), o]), rows.some(r => r[0] === 'lamp' || r[0] === 'building') ? [e.x, e.z] : 0]);
  function makeView(id, e, rows, key) {
    const v = e.type === 'marker' ? buildMarker(e.kind) : buildRows(rows, hash(id)), origin = e.type === 'marker' ? { x: 0, y: 0, z: 0 } : { x: e.x, y: e.y, z: e.z };
    const group = new THREE.Group(), body = new THREE.Group(); v.group.position.set(-origin.x, -origin.y, -origin.z); body.add(v.group); group.add(body); group.userData.id = id; body.matrixAutoUpdate = false;
    if (e.type === 'building') { const s = textSprite(e.name, '#ffb224'); s.position.set(0, e.size.h + (e.src.interior ? .6 : 4.5), 0); body.add(s); }
    group.position.set(e.x, e.y, e.z); group.updateMatrixWorld(true);
    const box = new THREE.Box3(); v.group.traverse(m => { if ((m.isMesh || m.isInstancedMesh) && !m.userData.mark && !inside(m, v.roof)) box.expandByObject(m); }); if (box.isEmpty()) box.setFromCenterAndSize(group.position, new V(1, 1, 1));
    return { ...v, body, group, id, e, key, src: e.src, skey: e.key, origin, box: box.translate(new V(-e.x, -e.y, -e.z)), context: false };
  }
  const inside = (m, p) => { for (; m; m = m.parent) if (m === p) return true; return false; };
  function dropView(v) { root.remove(v.group); disposeView(v.group); views.delete(v.id); }
  // want: id -> { e, rows() , context }
  function sync(st) {
    if (!st.ready) return; const want = new Map(), b = D.buildingOf(st.doc, st.scope), visible = new Set(st.doc.layers.filter(l => l.visible).map(l => l.id));
    for (const e of D.entitiesOf(st.doc, null).values()) if (visible.has(e.layer) && e.id !== st.scope && (!b || st.view.context)) want.set(e.id, { e, scope: null, context: !!b });
    if (b) { for (const e of D.entitiesOf(st.doc, st.scope).values()) if (visible.has(e.layer) || e.layer === b.layer) want.set(e.id, { e, scope: st.scope, context: false }); want.set('shell:' + b.id, { e: { id: 'shell:' + b.id, type: 'shell', kind: 'casca', x: b.x, y: b.elevation || 0, z: b.z, size: {}, src: b, key: '' }, scope: st.scope, context: false }); }
    for (const v of [...views.values()]) if (!want.has(v.id)) dropView(v);
    for (const [id, q] of want) {
      let v = views.get(id); const e = q.e;
      if (!v || v.src !== e.src || v.skey !== e.key) {
        const rows = e.type === 'marker' ? [] : e.type === 'shell' ? D.shellRows(b) : D.rowsOf(st.doc, q.scope, e), key = contentKey(e, rows) + (e.type === 'building' ? e.name : '');
        if (!v || v.key !== key) { if (v) dropView(v); v = makeView(id, e, rows, key); views.set(id, v); root.add(v.group); v.context = false; }
        else { v.src = e.src; v.skey = e.key; v.group.position.set(e.x, e.y, e.z); }
      }
      v.e = e; if (v.context !== q.context) { v.context = q.context; v.marked = v.hovered = undefined; v.group.traverse(m => m.layers.set(q.context ? DIM : 0)); }
      v.body.matrix.identity(); v.group.position.set(e.x, e.y, e.z);
    }
    applyView(st); refreshJoints(); marks(st); invalidate();
  }
  function refreshJoints() {
    if (joints) { root.remove(joints); disposeView(joints); } const list = [];
    for (const v of views.values()) if (!v.context) for (const o of v.obs) if (WALLS.includes(o.t) || o.t === 'cwall') list.push({ o, dx: v.e.x - v.origin.x, dz: v.e.z - v.origin.z });
    joints = buildJoints(list); root.add(joints);
  }
  function applyView(st) {
    for (const v of views.values()) v.group.traverse(m => { if (m.userData.label) m.visible = st.view.labels && !v.context; });
    for (const v of views.values()) { if (v.roof) v.roof.visible = st.view.roofs && !st.scope; for (const g of v.glows) g.visible = st.view.lighting === 'game'; }
    grid.visible = st.view.grid; const L = st.doc.level, B = L.bounds || { x0: -20, x1: 20, z0: -82, z1: 82 };
    limits.scale.set(B.x1 - B.x0, 1, B.z1 - B.z0); limits.position.x = (B.x0 + B.x1) / 2; limits.position.z = (B.z0 + B.z1) / 2;
    floor.material = L.floor === 'asphalt' ? asphaltM : tileM; floor.scale.set((B.x1 - B.x0 + 20) / 60, (B.z1 - B.z0 + 20) / 184, 1); floor.position.x = limits.position.x; floor.position.z = limits.position.z;
    const pools = [...views.values()].flatMap(v => v.obs.filter(o => o.t === 'water').map(o => poolOf({ ...o, x: o.x + v.e.x - v.origin.x, z: o.z + v.e.z - v.origin.z }))), key = JSON.stringify([pools, B]); if (key !== holesKey) { holesKey = key; cutFloor(pools); }   // água abre o piso
    light(st);
  }
  let envKey = '', holesKey = '';
  function light(st) {
    const game = st.view.lighting === 'game', [h, w] = st.doc.level.env || [17.5, 'clear']; for (const l of S.lampLights) l.visible = game;
    if (!game) {
      envKey = ''; hemi.color.set(0xe9edf7); hemi.groundColor.set(0x77736c); hemi.intensity = 1.75; sun.color.set(0xfff6e8); sun.intensity = 2.5; sunDir.set(-.55, 1.25, .5).normalize(); scene.background.set(0x1b1c1f); scene.fog.near = 1e5; scene.fog.far = 2e5; renderer.toneMappingExposure = 1;
      const rain = scene.children.find(o => o.isLineSegments); if (rain) rain.visible = false; return;
    }
    S.lampSpots = [...views.values()].flatMap(v => v.spots.map(s => ({ ...s, x: s.x + v.e.x - v.origin.x, z: s.z + v.e.z - v.origin.z }))); S.lampGlows = [...views.values()].flatMap(v => v.glows); S.blinkers = [];
    const atmosphere = st.doc.level.atmosphere || null, key = JSON.stringify([h, w, atmosphere]); if (key !== envKey) { setEnv(h, w, true, atmosphere); envKey = key; } gameLight();
  }
  const sunDir = new V(0, 1, 0);
  function gameLight() { updateEnv(0, orbit.target.x, orbit.target.z); const far = camera.position.distanceTo(orbit.target); scene.fog.near += far - 26; scene.fog.far += far - 20; sunDir.copy(SUN_DIR); }   // a neblina da partida supõe a câmera a 26 m

  /* ---------- câmera ---------- */
  const orbit = new OrbitControls(persp, cv); Object.assign(orbit, { enableDamping: true, dampingFactor: .18, zoomToCursor: true, screenSpacePanning: false, maxPolarAngle: Math.PI / 2 - .02, minDistance: 1.5, maxDistance: 420, minZoom: .05, maxZoom: 40, rotateSpeed: .45 });
  orbit.mouseButtons = { LEFT: null, MIDDLE: THREE.MOUSE.PAN, RIGHT: null }; orbit.touches = { ONE: null, TWO: THREE.TOUCH.DOLLY_PAN }; orbit.addEventListener('change', () => { dirty = true; });
  const pace = () => store.get().view.speed || 1;   // sensibilidade escolhida em Exibir
  const tune = () => { orbit.rotateSpeed = .28 * pace(); orbit.zoomSpeed = .6 * pace(); }; tune();
  persp.position.set(14, 17, 22); let mode = null;
  function setCamera(m) {
    if (m === mode) return; const t = orbit.target, dist = mode === 'top' ? ortho.userData.span / ortho.zoom / (2 * Math.tan(persp.fov * DEG / 2)) : persp.position.distanceTo(t); mode = m; camera = m === 'top' ? ortho : persp;
    const yaw = m === 'game' ? 0 : orbit.getAzimuthalAngle(), tilt = m === 'top' ? 0 : m === 'game' ? GAME_TILT : .85; Object.assign(orbit, { object: camera, minPolarAngle: m === 'game' ? tilt : 0, maxPolarAngle: m === 'persp' ? Math.PI / 2 - .02 : tilt, enableRotate: m !== 'game' });
    if (m === 'top') { ortho.userData.span = 40; ortho.zoom = 40 / (2 * dist * Math.tan(persp.fov * DEG / 2)); } placeCamera(yaw, tilt, m === 'top' ? 200 : dist);
    orbit.mouseButtons.RIGHT = m === 'game' ? THREE.MOUSE.PAN : m === 'top' ? THREE.MOUSE.ROTATE : null; tc.camera = camera; resizeView(); orbit.update(); invalidate();
  }
  // câmera em volta do alvo: giro no chão e inclinação a partir da vertical (rad)
  function placeCamera(yaw, tilt, dist) { const k = Math.max(1e-4, tilt); camera.up.set(0, 1, 0); camera.position.copy(orbit.target).add(new V(Math.sin(k) * Math.sin(yaw), Math.cos(k), Math.sin(k) * Math.cos(yaw)).multiplyScalar(dist)); camera.lookAt(orbit.target); }
  // olhar em volta: a câmera fica parada e vira; o alvo da órbita vai para o chão à frente dela
  function look(dx, dy) {
    swing = null; const pos = camera.position.clone(), yaw = orbit.getAzimuthalAngle() - dx * .0013 * pace(), tilt = Math.max(.02, Math.min(Math.PI / 2 - .02, orbit.getPolarAngle() - dy * .0013 * pace()));
    const dist = Math.max(3, Math.min(120, pos.y / Math.cos(tilt))), back = new V(Math.sin(tilt) * Math.sin(yaw), Math.cos(tilt), Math.sin(tilt) * Math.cos(yaw)); orbit.target.copy(pos).addScaledVector(back, -dist); placeCamera(yaw, tilt, dist); dirty = true;
  }
  let swing = null;   // giro animado pelos botões, atalhos e pelo navegador de eixos
  function swingTo(yaw, tilt = null) {
    const go = () => { const from = orbit.getAzimuthalAngle(), d = ((yaw - from + Math.PI) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI) - Math.PI, t0 = orbit.getPolarAngle(); swing = { from, d, t0, dt: (mode === 'top' ? 0 : tilt ?? t0) - t0, dist: camera.position.distanceTo(orbit.target), k: 0 }; invalidate(); };
    if (mode === 'game' || mode === 'top' && tilt !== null) store.setView({ camera: 'persp' }); go();
  }
  function stepSwing(dt) { if (!swing) return; swing.k = Math.min(1, swing.k + dt / .28); const e = 1 - (1 - swing.k) ** 3; placeCamera(swing.from + swing.d * e, swing.t0 + swing.dt * e, swing.dist); if (swing.k >= 1) swing = null; dirty = true; }
  function resizeView() {
    const w = host.clientWidth, h = host.clientHeight; if (!w || !h) return; renderer.setSize(w, h, false); outline.resize(w * renderer.getPixelRatio(), h * renderer.getPixelRatio()); persp.aspect = w / h; persp.updateProjectionMatrix();
    const s = ortho.userData.span ||= 40; ortho.top = s / 2; ortho.bottom = -s / 2; ortho.left = -s / 2 * w / h; ortho.right = s / 2 * w / h; ortho.updateProjectionMatrix(); PSCALE.value = h; invalidate();
  }
  function frameBox(box) {
    if (box.isEmpty()) return; const c = box.getCenter(new V()), r = Math.max(2.5, box.getSize(new V()).length() / 2), dir = persp.position.clone().sub(orbit.target).normalize(), delta = c.clone().sub(orbit.target);
    orbit.target.copy(c); if (camera === ortho) { ortho.position.add(delta.setY(0)); ortho.zoom = ortho.userData.span / (r * 2.3); ortho.updateProjectionMatrix(); } else persp.position.copy(c).addScaledVector(dir, r / Math.sin(persp.fov * DEG / 2) * .95); orbit.update(); invalidate();
  }
  // sem ids: o mapa todo (ou a edificação aberta)
  function focus(ids = [], building = store.get().scope) {
    const st = store.get(), box = new THREE.Box3(), E = D.entitiesOf(st.doc, st.scope), add = (x, y, z, w, h, d) => box.union(new THREE.Box3(new V(x - w / 2, y, z - d / 2), new V(x + w / 2, y + h, z + d / 2)));
    for (const id of ids) { const v = views.get(id), e = E.get(id); if (v) box.union(v.box.clone().translate(v.group.position)); else if (e) add(e.x, e.y, e.z, e.size.w || 1, e.size.h || 1, e.size.d || 1); }
    if (!ids.length) { const b = D.buildingOf(st.doc, building), B = st.doc.level.bounds; if (b) { const m = b.rot & 1; add(b.x, b.elevation || 0, b.z, m ? b.d : b.w, 2, m ? b.w : b.d); } else if (![...E.values()].some(e => e.type !== 'marker')) { const a = E.get('start') || { x: 0, z: 0 }; add(a.x, 0, a.z, 14, 1, 12); } else if (B) add((B.x0 + B.x1) / 2, 0, (B.z0 + B.z1) / 2, Math.min(90, B.x1 - B.x0), 1, Math.min(70, B.z1 - B.z0)); }
    frameBox(box);
  }
  const perPixel = at => camera === ortho ? ortho.userData.span / ortho.zoom / host.clientHeight : 2 * camera.position.distanceTo(at) * Math.tan(persp.fov * DEG / 2) / host.clientHeight;

  /* ---------- raio e escolha ---------- */
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2(), plane = new THREE.Plane(new V(0, 1, 0)); ray.params.Line.threshold = .1; let pointer = { x: 0, y: 0, over: false };
  function aim(ev) { const r = cv.getBoundingClientRect(); pointer = { x: ev.clientX - r.left, y: ev.clientY - r.top, over: true }; ndc.set(pointer.x / r.width * 2 - 1, 1 - pointer.y / r.height * 2); camera.updateMatrixWorld(); ray.setFromCamera(ndc, camera); }
  function onPlane(y = 0) { plane.constant = -y; const p = ray.ray.intersectPlane(plane, new V()); return p && p.distanceTo(orbit.target) < 1500 ? p : null; }
  const ownerOf = m => { for (; m; m = m.parent) if (m.userData.id) return m.userData.id; return null; };
  // Sob o ponteiro: primeiro a malha exata; objeto pequeno ou fino (cerca, viga, infectado) aceita alguns pixels de folga.
  function pick() {
    const st = store.get(), list = [...views.values()].filter(v => !v.context && v.e.type !== 'shell' && D.editable(st.doc, v.e)); let ground = null, exact = null;
    for (const h of ray.intersectObjects(list.map(v => v.group), true)) {
      let o = h.object, hidden = false; for (; o; o = o.parent) if (!o.visible) { hidden = true; break; } if (hidden) continue;
      const v = views.get(ownerOf(h.object)), e = v.e; if (!isGround(e.kind)) { exact = { e, point: h.point, t: h.distance, small: reach(v).small }; break; }
      const area = (e.size.w || 1) * (e.size.d || 1); if (!ground || area < ground.area) ground = { e, point: h.point, area };   // pisos e lugares sobrepostos: vale o menor
    }
    if (exact?.small) return exact; let best = null;
    for (const v of list) {
      const q = reach(v); if (!q.small && (exact || !q.thin)) continue; const e = v.e, g = v.group.position, pad = perPixel(g) * 6, o = ray.ray.origin, d = ray.ray.direction, lo = D.turn(o.x - g.x, o.z - g.z, -q.deg), ld = D.turn(d.x, d.z, -q.deg);
      local.origin.set(lo.x, o.y - g.y, lo.z); local.direction.set(ld.x, d.y, ld.z); cage.copy(q.box).expandByScalar(pad); if (!local.intersectBox(cage, touch)) continue;
      const t = touch.distanceTo(local.origin); if (exact && t > exact.t + .3 || best && t >= best.t) continue; best = { e, t, point: ray.ray.at(t, new V()) };
    }
    return best || exact || ground;
  }
  const local = new THREE.Ray(), cage = new THREE.Box3(), touch = new V();
  // caixa do objeto nos eixos dele, e se é pequeno ou fino o bastante para merecer folga
  function reach(v) {
    const e = v.e, b = v.box, p = PREFABS[e.kind]; if (e.repeat || isGround(e.kind) || ['building', 'wall', 'opening'].includes(e.type) || p?.parts || p?.t === 'bldg' || b.isEmpty()) return { small: false, thin: false };
    const own = p && !p.ent && sizeAxes(e.kind).length === 3, box = own ? new THREE.Box3(new V(-e.size.w / 2, b.min.y, -e.size.d / 2), new V(e.size.w / 2, b.max.y, e.size.d / 2)) : b, n = box.getSize(new V()), k = [n.x, n.y, n.z].sort((x, y) => x - y);
    return { box, deg: own ? e.heading : 0, small: k[2] <= 2.6, thin: k[0] <= .6 };
  }
  // altura do que está embaixo do ponto (para apoiar um objeto em cima de outro)
  const down = new THREE.Raycaster();
  function surfaceAt(x, z, skip) {
    const list = [...views.values()].filter(v => !v.context && !skip.has(v.id) && !['tree', 'lamp', 'pole', 'bush', 'traffic_light', 'road_sign'].includes(v.e.kind) && !ZONES.includes(v.e.kind) && !['marker'].includes(v.e.type)).map(v => v.group);
    down.set(new V(x, 60, z), new V(0, -1, 0)); for (const h of down.intersectObjects(list, true)) { let o = h.object, ok = !h.object.isSprite; for (; o; o = o.parent) if (!o.visible) ok = false; if (ok && h.face && h.face.normal.clone().transformDirection(h.object.matrixWorld).y > .7) return Math.round(h.point.y * 100) / 100; } return 0;
  }

  /* ---------- encaixe ---------- */
  function boxOf(e) {
    const p = PREFABS[e.kind]; let b; const v = views.get(e.id);
    if (['building', 'wall', 'opening'].includes(e.type)) { const t = e.heading * DEG, c = Math.abs(Math.cos(t)), s = Math.abs(Math.sin(t)), w = (e.size.w * c + e.size.d * s) / 2, d = (e.size.w * s + e.size.d * c) / 2; b = { x0: -w, x1: w, z0: -d, z1: d }; }
    else if (p && !e.repeat && (sizeAxes(e.kind).length > 1 || p.parts || p.w)) { const q = turnMode(e.kind) === 'free' ? { rot: 0, angle: e.heading } : { rot: Math.round(e.heading / 90), angle: 0 }; b = prefabBounds(e.kind, { ...e.options, w: e.size.w || undefined, d: e.size.d || undefined, ...(p.parts ? { w: undefined, d: undefined } : {}), ...q }); }
    else if (v) b = { x0: v.box.min.x, x1: v.box.max.x, z0: v.box.min.z, z1: v.box.max.z }; else b = { x0: -.5, x1: .5, z0: -.5, z1: .5 };
    return { x0: e.x + b.x0, x1: e.x + b.x1, z0: e.z + b.z0, z1: e.z + b.z1, wall: WALLS.includes(e.kind) };
  }
  const shift = (b, dx, dz) => ({ ...b, x0: b.x0 + dx, x1: b.x1 + dx, z0: b.z0 + dz, z1: b.z1 + dz });
  function neighbours(skip, ground) {
    const st = store.get(), L = [...views.values()].filter(v => !v.context && !skip.has(v.id) && !['spot', 'encounter'].includes(v.e.kind) && !['marker', 'shell'].includes(v.e.type) && (ground || !isGround(v.e.kind))).map(v => boxOf(v.e)), b = D.buildingOf(st.doc, st.scope);
    if (b) for (const w of D.wallsOf(b).filter(w => w.id.startsWith('edge'))) { const p = D.toWorld(b, w.a.x, w.a.z), q = D.toWorld(b, w.c.x, w.c.z), t = (b.thickness || .3) / 2, hz = Math.abs(p.z - q.z) < .01; L.push({ x0: Math.min(p.x, q.x) - (hz ? 0 : t), x1: Math.max(p.x, q.x) + (hz ? 0 : t), z0: Math.min(p.z, q.z) - (hz ? t : 0), z1: Math.max(p.z, q.z) + (hz ? t : 0), wall: true }); }
    return L;
  }
  const reachAt = at => Math.max(.12, Math.min(1.2, perPixel(at) * 14));
  // deslocamento com ímã e grade. O ímã decide por eixo; onde ele não pega, vale a grade. free (Ctrl): nada encaixa
  function snapMove(origin, box, others, dx, dz, { axes = 'xz', free = false } = {}) {
    const { snap } = store.get(); let gl = []; if (free) { showGuides([]); return { x: dx, z: dz }; } let x = dx, z = dz;
    if (snap.grid) { if (axes.includes('x')) x = snapTo(origin.x + dx, snap.step) - origin.x; if (axes.includes('z')) z = snapTo(origin.z + dz, snap.step) - origin.z; }
    if (snap.magnet && box) {
      let m = magnet(shift(box, dx, dz), others, reachAt({ x: origin.x + dx, y: origin.y || 0, z: origin.z + dz }), { axes }); if (m.x) x = dx + m.dx; if (m.z) z = dz + m.dz;
      if (m.x || m.z) gl = magnet(shift(box, x, z), others, 1e-4, { axes }).guides.filter(g => m[g.axis]);
    }
    showGuides(gl, origin.y || 0); return { x, z };
  }

  /* ---------- pose temporária ---------- */
  const M = new THREE.Matrix4(), R1 = new THREE.Matrix4(), R2 = new THREE.Matrix4();
  function poseMove(ids, d) { for (const id of ids) { const v = views.get(id); if (v) v.group.position.set(v.e.x + d.x, v.e.y + (d.y || 0), v.e.z + d.z); } if (joints) joints.visible = false; invalidate(); }
  function poseTurn(ids, deg, pivot) { for (const id of ids) { const v = views.get(id); if (!v) continue; const q = pivot ? D.turn(v.e.x - pivot.x, v.e.z - pivot.z, deg) : { x: 0, z: 0 }; v.group.position.set(pivot ? pivot.x + q.x : v.e.x, v.e.y, pivot ? pivot.z + q.z : v.e.z); v.body.matrix.makeRotationY(v.e.turn === 'none' ? 0 : -deg * DEG); v.body.matrixWorldNeedsUpdate = true; } if (joints) joints.visible = false; invalidate(); }
  // prévia da inclinação, com a mesma conta do jogo: gira no centro e continua apoiado
  function poseTilt(ids, n, deg) {
    for (const id of ids) {
      const v = views.get(id), e = v?.e; if (!e?.tilt) continue; const up = uprightOf(e.kind, e.options), half = up?.half || v.half || [0, 0, 0], a = tiltHalf(e.tilt, half)[1], b = tiltHalf(tiltAround(-e.heading, e.tilt, n, deg).tilt, half)[1], c = up ? new V(0, up.y0 + a, 0) : v.box.getCenter(new V());
      v.body.matrix.makeTranslation(c.x, c.y + b - a, c.z).multiply(R1.makeRotationAxis(new V(n.x, 0, n.z), deg * DEG)).multiply(R2.makeTranslation(-c.x, -c.y, -c.z)); v.body.matrixWorldNeedsUpdate = true;
    }
    if (joints) joints.visible = false; invalidate();
  }
  function poseSize(v, k, s) { const a = v.e.heading * DEG; v.body.matrix.copy(R1.makeRotationY(-a)).multiply(M.makeScale(k.w || 1, k.h || 1, k.d || 1)).multiply(R2.makeRotationY(a)); v.body.matrixWorldNeedsUpdate = true; v.group.position.set(v.e.x + s.x, v.e.y, v.e.z + s.z); if (joints) joints.visible = false; invalidate(); }
  function restPose() { for (const v of views.values()) { v.group.position.set(v.e.x, v.e.y, v.e.z); v.body.matrix.identity(); v.body.matrixWorldNeedsUpdate = true; } if (joints) joints.visible = true; showGuides([]); draft.visible = false; invalidate(); }
  const live = text => store.setLive(text ? { text, x: pointer.x, y: pointer.y } : null);

  /* ---------- gizmo de mover e girar ---------- */
  const pivot = new THREE.Object3D(); scene.add(pivot); const tc = new TransformControls(persp, cv); tc.setSize(1.15); scene.add(tc); tc.addEventListener('change', invalidate); let turning = null;
  // o gizmo do three traz cada seta nos dois sentidos, três planos e um centro: fica uma seta por eixo e o plano do chão
  for (const set of [tc._gizmo.gizmo.translate, tc._gizmo.picker.translate]) for (const m of [...set.children]) { m.geometry.computeBoundingBox(); const c = m.geometry.boundingBox.getCenter(new V()); if (['XY', 'YZ', 'XYZ'].includes(m.name) || Math.min(c.x, c.y, c.z) < -.1) set.remove(m); }
  // no giro, só os três anéis: os dois que acompanham a câmera girariam em eixos sem nome
  for (const set of [tc._gizmo.gizmo.rotate, tc._gizmo.picker.rotate]) for (const m of [...set.children]) if (m.name.includes('E')) set.remove(m);
  // giro: vale o ângulo do ponteiro em volta do objeto; com a câmera rente ao chão, vale o arrasto na horizontal
  function turnAngle(ev) {
    const { n, o } = turning; if (n) {   // inclinar: ângulo no plano do anel; visto de perfil, vale o arrasto ao longo dele
      const N = new V(n.x, 0, n.z), dir = ray.ray.direction;
      if (Math.abs(dir.dot(N)) < .2) { const t = N.clone().cross(dir.clone().negate()).normalize(), a = api.screen(o.x, o.y, o.z), b = api.screen(o.x + t.x * .1, o.y + t.y * .1, o.z + t.z * .1), l = Math.hypot(b.x - a.x, b.y - a.y) || 1; return { x: (ev.clientX * (b.x - a.x) + ev.clientY * (b.y - a.y)) / l }; }
      const p = ray.ray.intersectPlane(new THREE.Plane().setFromNormalAndCoplanarPoint(N, o), new V()); if (!p) return null; p.sub(o);
      return p.length() < perPixel(o) * 12 ? null : { a: Math.atan2(p.dot(new V(-n.z, 0, n.x)), p.y) / DEG };
    }
    const p = onPlane(o.y); if (!p || Math.abs(ray.ray.direction.y) < .2) return { x: ev.clientX }; const x = p.x - turning.c.x, z = p.z - turning.c.z; return Math.hypot(x, z) < perPixel(p) * 12 ? null : { a: Math.atan2(z, x) / DEG }; }
  function turnMove(ev) { const t = turning, n = turnAngle(ev); if (!n) return; if (t.at && 'a' in n && 'a' in t.at) t.raw += ((n.a - t.at.a) % 360 + 540) % 360 - 180; else if (t.at && 'x' in n && 'x' in t.at) t.raw += (n.x - t.at.x) * .4; t.at = n; }
  const selectedEntities = () => store.selected().filter(e => D.editable(store.get().doc, e));
  const centerOf = L => L.length === 1 ? { x: L[0].x, y: L[0].y, z: L[0].z } : { x: L.reduce((n, e) => n + e.x, 0) / L.length, y: Math.min(...L.map(e => e.y)), z: L.reduce((n, e) => n + e.z, 0) / L.length };
  function refreshGizmo() {
    const st = store.get(), L = st.tool.type === 'select' ? selectedEntities() : []; updateHandles(L);
    const rotate = st.gizmo === 'rotate', able = L.length && (st.gizmo === 'move' && !L.some(e => e.type === 'opening' && L.length === 1) || rotate && L.some(e => e.turn !== 'none')); if (!able || gesture?.kind === 'move') { tc.detach(); return; }
    // um só: os anéis ficam no centro e seguem a frente dele
    const c = centerOf(L), tilts = rotate && L.some(e => e.tilt), one = tilts && L.length === 1 ? L[0] : null; pivot.position.set(c.x, c.y + (one ? views.get(one.id)?.box.getCenter(new V()).y || 0 : 0), c.z); pivot.rotation.set(0, one ? -one.heading * DEG : 0, 0); tc.setMode(rotate ? 'rotate' : 'translate'); tc.setSpace(one ? 'local' : 'world'); tc.showX = tc.showZ = !rotate || tilts; tc.showY = rotate ? L.some(e => e.turn !== 'none') : L.every(e => !['wall', 'opening'].includes(e.type)); if (tc.object !== pivot) tc.attach(pivot);
  }
  tc.addEventListener('mouseDown', () => { const L = selectedEntities(), c = centerOf(L), ids = L.map(e => e.id), skip = new Set(ids), side = tc.mode === 'rotate' && tc.axis !== 'Y' ? tc.axis : null, yaw = L.length === 1 ? L[0].heading : 0; turning = { side, yaw, n: side && D.turn(side === 'X' ? 1 : 0, side === 'Z' ? 1 : 0, yaw), o: pivot.position.clone(), L, ids, c, rotate: tc.mode === 'rotate', box: unionBox(L), others: neighbours(skip, L.every(e => isGround(e.kind))), d: null, deg: 0, raw: 0, at: null }; });
  const unionBox = L => L.map(boxOf).reduce((a, b) => ({ x0: Math.min(a.x0, b.x0), x1: Math.max(a.x1, b.x1), z0: Math.min(a.z0, b.z0), z1: Math.max(a.z1, b.z1), wall: a.wall && b.wall }));
  tc.addEventListener('objectChange', () => {
    const t = turning; if (!t) return; const { snap } = store.get(), free = keys.ctrl;
    if (t.n) {
      const e = t.L.length === 1 ? t.L[0] : null, base = !e ? 0 : t.side === 'X' ? e.tilt[0] : e.tilt[0] ? 0 : e.tilt[1]; t.deg = snap.grid && !free ? snapTo(base + t.raw, snap.angle) - base : t.raw;
      pivot.rotation.set(0, -t.yaw * DEG, 0); poseTilt(t.ids, t.n, t.deg); live(`${t.side}   ${num(((base + t.deg + 180) % 360 + 360) % 360 - 180)}°`);
    } else if (t.rotate) {
      let deg = t.raw; const square = t.L.some(e => e.turn === 'quarter'), step = square ? 90 : snap.grid && !free ? snap.angle : 0, base = t.L.length === 1 ? t.L[0].heading : 0;
      if (step) deg = snapTo(base + deg, step) - base; t.deg = deg; pivot.rotation.set(0, -(t.yaw + deg) * DEG, 0); poseTurn(t.ids, deg, t.L.length > 1 ? t.c : null); live(`${num(((base + deg) % 360 + 360) % 360)}°`);
    } else {
      const dx = pivot.position.x - t.c.x, dz = pivot.position.z - t.c.z, axes = (tc.axis || '').replace('Y', '').toLowerCase(), moved = snapMove(t.c, t.box, t.others, dx, dz, { axes, free }); let y = pivot.position.y - t.c.y; if (snap.grid && !free) y = snapTo(t.c.y + y, Math.min(.25, snap.step)) - t.c.y;
      t.d = { x: axes.includes('x') ? moved.x : 0, y, z: axes.includes('z') ? moved.z : 0 }; pivot.position.set(t.c.x + t.d.x, t.c.y + y, t.c.z + t.d.z); poseMove(t.ids, t.d); live(`X ${num(t.c.x + t.d.x)}   Y ${num(t.c.y + y)}   Z ${num(t.c.z + t.d.z)}`);
    }
  });
  tc.addEventListener('mouseUp', () => { const t = turning; turning = null; live(null); restPose(); if (!t || press) { refreshGizmo(); return; } if (t.n) { if (t.deg) store.tilt(t.n, t.deg, t.ids); } else if (t.rotate) { if (t.deg) store.rotate(t.deg, t.ids, t.L.length > 1 ? t.c : null); } else if (t.d) store.move(t.d, t.ids); refreshGizmo(); });

  /* ---------- alças de tamanho: puxam um lado, o oposto fica parado (inclinado, só pelo inspetor) ---------- */
  const handleGeo = new THREE.BoxGeometry(1, 1, 1), SIDES = [['w', 1, 0xff5a62], ['w', -1, 0xff5a62], ['d', 1, 0x4c8dff], ['d', -1, 0x4c8dff], ['h', 1, 0x7bd44b]];
  const handles = SIDES.map(([k, s, color]) => { const m = new THREE.Mesh(handleGeo, new THREE.MeshBasicMaterial({ color, depthTest: false, transparent: true, toneMapped: false })); m.renderOrder = 40; m.visible = false; m.userData.side = { k, s }; scene.add(m); return m; });
  const axesOf = e => e.tilt?.some(Boolean) ? [] : e.type === 'building' ? ['w', 'h', 'd'] : e.type === 'opening' ? ['w'] : ['item', 'object'].includes(e.type) ? sizeAxes(e.kind) : [];
  const handleAt = (e, k, s, size = e.size, o = { x: 0, z: 0 }) => { const flatY = isGround(e.kind) ? .1 : Math.min(1.2, (size.h || 1) / 2); if (k === 'h') return new V(e.x + o.x, e.y + size.h + .15, e.z + o.z); const q = k === 'w' ? D.turn(s * size.w / 2, 0, e.heading) : D.turn(0, s * size.d / 2, e.heading); return new V(e.x + o.x + q.x, e.y + flatY, e.z + o.z + q.z); };
  // a alça fica um pouco para fora da face (distância fixa na tela), para não cobrir objetos pequenos
  function putHandle(m, e, size = e.size, o) { const { k, s } = m.userData.side, at = handleAt(e, k, s, size, o), q = k === 'h' ? { x: 0, z: 0 } : k === 'w' ? D.turn(s, 0, e.heading) : D.turn(0, s, e.heading); m.userData.at = at; m.userData.out = new V(q.x, k === 'h' ? 1 : 0, q.z); m.position.copy(at); }
  function updateHandles(L) { const st = store.get(), e = st.gizmo === 'scale' && st.tool.type === 'select' && L.length === 1 ? L[0] : null, A = e ? axesOf(e) : []; for (const m of handles) { const { k, s } = m.userData.side; m.visible = A.includes(k) && e.size[k] > 0; if (m.visible) { putHandle(m, e); m.rotation.y = -e.heading * DEG; m.userData.e = e; } } invalidate(); }
  function dragHandle(g) {
    const { e, k, s, start } = g, u = k === 'h' ? new V(0, 1, 0) : (q => new V(q.x, 0, q.z))(k === 'w' ? D.turn(s, 0, e.heading) : D.turn(0, s, e.heading)), w = ray.ray.origin.clone().sub(start), a = u.dot(ray.ray.direction), den = 1 - a * a; if (den < 1e-4) return;
    let t = (u.dot(w) - a * ray.ray.direction.dot(w)) / den; if (g.t0 === undefined) g.t0 = t; t -= g.t0; const { snap } = store.get(), free = keys.ctrl, straight = k !== 'h' && Math.abs(Math.abs(u.x) + Math.abs(u.z) - 1) < 1e-3, ax = Math.abs(u.x) > .5 ? 'x' : 'z', sign = Math.sign(u[ax]); let guideList = [];
    if (!free) {
      const raw = t; if (snap.grid) { if (straight) { const c = e[ax] + sign * e.size[k] / 2; t = (snapTo(c + sign * raw, snap.step) - c) * sign; } else t = snapTo(e.size[k] + raw, snap.step) - e.size[k]; }
      if (snap.magnet && straight && e.type !== 'opening') { const b = { ...g.box }; b[ax + (sign > 0 ? '1' : '0')] += sign * raw; const m = magnet(b, g.others, reachAt(start), { axes: ax, edge: { [ax]: sign > 0 ? 'hi' : 'lo' } }); if (m[ax]) { t = raw + m['d' + ax] * sign; guideList = m.guides; } }
    }
    const size = Math.max(k === 'h' ? .1 : e.type === 'building' ? 1 : .1, e.size[k] + t); t = size - e.size[k]; g.size = { [k]: size }; g.shift = k === 'h' ? { x: 0, z: 0 } : { x: u.x * t / 2, z: u.z * t / 2 }; showGuides(guideList, e.y);
    poseSize(views.get(e.id), { [k]: size / e.size[k] }, g.shift); const full = { ...e.size, ...g.size }; for (const m of handles) if (m.visible) putHandle(m, e, full, g.shift);
    live(`${{ w: 'Largura', h: 'Altura', d: 'Profundidade' }[k]} ${num(size)} m`);
  }

  /* ---------- colocar objetos ---------- */
  let ghost = null, spin = 0, last = null;   // last: { p, ok } do ponto onde o próximo clique cria
  const ghostOptions = kind => { const o = defaultOptions(kind); return spin && turnMode(kind) !== 'none' ? withHeading(kind, o, headingOf(kind, o) + spin) : o; };
  function setGhost(kind) {
    const key = kind ? kind + spin : null; if (ghost?.key === key) return; if (ghost) { scene.remove(ghost.group); disposeView(ghost.group); ghost = null; } if (!kind || !store.get().ready) return;
    const o = ghostOptions(kind), v = buildRows([[kind, 0, 0, o]], hash(kind)), group = new THREE.Group(); group.add(v.group); if (v.roof) v.roof.visible = false; for (const g of v.glows) g.visible = false; group.traverse(m => { if (!m.isSprite) m.layers.enable(HOVER); }); group.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(v.group); ghost = { key, kind, group, o, box: { min: box.min, max: box.max } }; group.visible = false; scene.add(group); invalidate();
  }
  const ghostBox = () => { const k = ghost.kind, p = PREFABS[k], q = turnMode(k) === 'ang' || !p.w && !p.parts && !ghost.o.w ? null : prefabBounds(k, ghost.o); return { x0: q?.x0 ?? ghost.box.min.x, x1: q?.x1 ?? ghost.box.max.x, z0: q?.z0 ?? ghost.box.min.z, z1: q?.z1 ?? ghost.box.max.z, wall: WALLS.includes(k) }; };
  function hoverPlace(kind) {
    setGhost(kind); if (!ghost) return; const st = store.get(), free = keys.ctrl; let p = onPlane(0), y = 0;
    if (st.snap.surface && !free && !isGround(kind)) { const hit = pick(); if (hit && hit.point.y > .05) p = new V(hit.point.x, 0, hit.point.z); if (p) y = surfaceAt(p.x, p.z, new Set()); } if (!p) { ghost.group.visible = false; last = null; return; }
    const m = snapMove({ x: 0, y: 0, z: 0 }, ghostBox(), neighbours(new Set(), isGround(kind)), p.x, p.z, { free }), b = D.buildingOf(st.doc, st.scope), q = b && D.toLocal(b, m.x, m.z), ok = !b || Math.abs(q.x) <= b.w / 2 && Math.abs(q.z) <= b.d / 2;
    last = { x: m.x, y: y || (b?.elevation || 0), z: m.z, ok }; ghost.group.visible = ok; ghost.group.position.set(m.x, last.y, m.z); invalidate();
  }
  function hoverOpening(kind) {
    const st = store.get(), b = D.buildingOf(st.doc, st.scope), walls = []; for (const v of views.values()) if (!v.context && ['shell', 'wall', 'opening'].includes(v.e.type)) walls.push(v.group);
    // vale a parede sob o ponteiro; sem nenhuma, o ponto do piso perto de uma
    let p = null; for (const h of ray.intersectObjects(walls, true)) if (b && D.openingAt(st.doc, st.scope, kind, h.point, .5)) { p = h.point.clone(); break; }
    p ||= onPlane(b?.elevation || 0); const hit = p && b && D.openingAt(st.doc, st.scope, kind, p); last = p; if (!hit) { draft.visible = false; invalidate(); return; } showDraft(hit.x, b.elevation || 0, hit.z, hit.opening.width, b.height, (b.thickness || .3) + .12, hit.heading, !hit.ok); invalidate();
  }
  const snapPoint = p => { const { snap } = store.get(); return !keys.ctrl && snap.grid ? new V(snapTo(p.x, snap.step), p.y, snapTo(p.z, snap.step)) : p.clone(); };
  // desenhar arrastando: retângulo (área, edificação) ou linha (parede, cerca, barreira...)
  function dragDraw(g) {
    const y = g.y, p = onPlane(y); if (!p) return; let q = snapPoint(p); const a = g.start, t = g.tool;
    if (g.draw === 'area') {
      if (store.get().snap.magnet && !keys.ctrl) { const raw = { x0: Math.min(a.x, p.x), x1: Math.max(a.x, p.x), z0: Math.min(a.z, p.z), z1: Math.max(a.z, p.z) }, m = magnet(raw, g.others, reachAt(p), { edge: { x: p.x >= a.x ? 'hi' : 'lo', z: p.z >= a.z ? 'hi' : 'lo' } }); q = new V(m.x ? p.x + m.dx : q.x, y, m.z ? p.z + m.dz : q.z); showGuides(m.guides, y); }
      g.rect = { x: (a.x + q.x) / 2, z: (a.z + q.z) / 2, w: Math.abs(q.x - a.x), d: Math.abs(q.z - a.z) }; g.ok = g.rect.w >= (t.type === 'building' ? 1 : .2) && g.rect.d >= (t.type === 'building' ? 1 : .2); showDraft(g.rect.x, y, g.rect.z, g.rect.w, t.type === 'building' ? 3.2 : .08, g.rect.d, 0, !g.ok); live(`${num(g.rect.w)} × ${num(g.rect.d)} m`);
    } else if (t.type === 'wall') {
      const b = D.buildingOf(store.get().doc, store.get().scope), w = D.straighten(b, a, q), p1 = D.toWorld(b, w.a.x, w.a.z), p2 = D.toWorld(b, w.c.x, w.c.z), len = Math.hypot(p2.x - p1.x, p2.z - p1.z); g.end = q; g.ok = len >= .5; showDraft((p1.x + p2.x) / 2, y, (p1.z + p2.z) / 2, Math.abs(p2.x - p1.x) + .3, b.height, Math.abs(p2.z - p1.z) + .3, 0, !g.ok); live(`${num(len)} m`);
    } else {
      // livre em qualquer ângulo com Shift, quando o objeto aceita; senão, no eixo mais comprido
      const any = keys.shift && turnMode(t.kind) === 'free'; let dx = (any ? p.x : q.x) - a.x, dz = (any ? p.z : q.z) - a.z; if (!any) Math.abs(dx) >= Math.abs(dz) ? dz = 0 : dx = 0; const len = Math.hypot(dx, dz), deg = Math.atan2(dz, dx) / DEG, d = PREFABS[t.kind];
      g.line = { x: a.x + dx / 2, z: a.z + dz / 2, w: len, deg: any ? deg : dz ? 90 : 0 }; g.ok = len >= .5; showDraft(g.line.x, y, g.line.z, len, d.h - (d.y0 || 0), d.d, deg, !g.ok); live(`${num(len)} m`);
    }
    if (ghost) ghost.group.visible = false; invalidate();
  }
  function finishDraw(g) {
    const t = g.tool; if (!g.ok) { store.toast('Pequeno demais. Faça com pelo menos ' + (t.type === 'building' ? '1 × 1 m.' : t.type === 'wall' || g.draw === 'line' ? '0,5 m.' : '0,2 m.'), 'warn'); return; }
    if (t.type === 'building') store.addBuilding(g.rect); else if (t.type === 'wall') store.addWall(g.start, g.end);
    else if (g.draw === 'area') store.place(t.kind, { x: g.rect.x, y: g.y, z: g.rect.z }, { w: r2(g.rect.w), d: r2(g.rect.d) });
    else store.place(t.kind, { x: g.line.x, y: g.y, z: g.line.z }, { ...withHeading(t.kind, defaultOptions(t.kind), g.line.deg), w: r2(g.line.w) });
  }
  const r2 = v => Math.round(v * 100) / 100;

  /* ---------- gestos ---------- */
  const keys = { ctrl: false, shift: false, space: false, up: 0, fly: new Set() }; let gesture = null, right = null, orbiting = false, press = null, hoverQueued = false, lastEvent = null;
  const mods = ev => { keys.ctrl = ev.ctrlKey || ev.metaKey; keys.shift = ev.shiftKey; };
  const setLeft = () => { orbit.mouseButtons.LEFT = orbiting ? THREE.MOUSE.ROTATE : keys.space ? THREE.MOUSE.PAN : null; };
  // Alt + arrastar gira o mundo; decide antes que a câmera e o gizmo recebam o clique
  const onAlt = ev => { if (ev.target !== cv || ev.button !== 0 || !ev.altKey || turning || gesture && !gesture.sticky) return; if (mode === 'game') store.setView({ camera: 'persp' }); orbiting = true; swing = null; tc.enabled = false; setLeft(); store.hover(null); };
  function onDown(ev) {
    cv.focus({ preventScroll: true }); mods(ev); aim(ev); store.setMenu(null); if (ev.button === 2) { right = { x: ev.clientX, y: ev.clientY, px: ev.clientX, py: ev.clientY, moved: false }; if (mode === 'persp') cv.setPointerCapture(ev.pointerId); return; }
    if (turning) { press = { x: ev.clientX, y: ev.clientY }; if (turning.rotate) turnMove(ev); } if (gesture?.sticky && ev.button === 0 && !ev.altKey) { gesture.armed = true; return; } if (ev.button !== 0 || orbiting || keys.space || turning || gesture) return;
    const st = store.get(), t = st.tool; if (!st.ready) return; if (tc.object && tc.axis && t.type === 'select') return; cv.setPointerCapture(ev.pointerId); const base = { id: ev.pointerId, x: ev.clientX, y0: ev.clientY, on: false }, scopeY = D.buildingOf(st.doc, st.scope)?.elevation || 0;
    if (t.type === 'door' || t.type === 'window') { if (last) store.addOpening(t.type, last); return; }
    if (t.type === 'building' || t.type === 'wall' || t.type === 'place' && drawMode(t.kind)) {
      const p = onPlane(scopeY); if (!p) return; const kind = t.type === 'place' ? t.kind : t.type, others = neighbours(new Set(), true); let start = snapPoint(p);
      if (st.snap.magnet && !keys.ctrl && t.type !== 'wall') { const m = magnet({ x0: p.x, x1: p.x, z0: p.z, z1: p.z }, others, reachAt(p)); start = new V(m.x ? p.x + m.dx : start.x, p.y, m.z ? p.z + m.dz : start.z); }
      gesture = { ...base, kind: 'draw', tool: t, draw: t.type === 'building' ? 'area' : t.type === 'wall' ? 'line' : drawMode(kind), start, y: scopeY, others }; return;
    }
    if (t.type === 'place') { hoverPlace(t.kind); if (last) store.place(t.kind, last, ghost?.o); return; }
    const h = handles.filter(m => m.visible), hit0 = h.length && ray.intersectObjects(h, false)[0];
    if (hit0) { const { e, side } = hit0.object.userData; gesture = { ...base, kind: 'size', e, ...side, start: hit0.object.position.clone(), box: boxOf(e), others: neighbours(new Set([e.id]), isGround(e.kind) || e.type === 'building') }; tc.detach(); return; }
    const hit = pick(); gesture = { ...base, kind: 'marquee', hit };
    if (hit) { const was = st.selection.includes(hit.e.id); gesture.copy = keys.shift && was; if (was || !keys.shift && !isGround(hit.e.kind)) { gesture.kind = 'move'; if (!was && !keys.ctrl) store.select([hit.e.id]); gesture.point = hit.point; } }
  }
  function startMove(g) {
    if (!store.get().selection.includes(g.hit.e.id)) store.select([g.hit.e.id]); const L = selectedEntities(); if (!L.length) return false; g.ids = L.map(e => e.id); const skip = new Set(g.ids); g.main = L.find(e => e.id === g.hit.e.id) || L[0]; g.box = unionBox(L); g.others = neighbours(skip, L.every(e => isGround(e.kind))); g.skip = skip; g.d = { x: 0, y: 0, z: 0 };
    if (g.copy && L.some(e => ['item', 'object', 'building'].includes(e.type))) { g.copies = new THREE.Group(); for (const id of g.ids) { const v = views.get(id); if (v) { const c = v.group.clone(true); c.traverse(m => m.layers.disable(MARK)); g.copies.add(c); } } scene.add(g.copies); }
    tc.detach(); store.hover(null); return true;
  }
  function onMove(ev, replay) {
    if (replay !== true) mods(ev); lastEvent = ev;
    // com um objeto na mão, o botão direito também olha em volta
    if (gesture?.on && ev.buttons & 2 && mode === 'persp') { const c = gesture.look; if (c) look(ev.clientX - c.x, ev.clientY - c.y); gesture.look = { x: ev.clientX, y: ev.clientY }; } else if (gesture) gesture.look = null;
    if (press && Math.hypot(ev.clientX - press.x, ev.clientY - press.y) > 3) press = null; if (right && Math.hypot(ev.clientX - right.x, ev.clientY - right.y) > 4) right.moved = true;
    if (right && right.moved && mode === 'persp') { look(ev.clientX - right.px, ev.clientY - right.py); cv.style.cursor = 'none'; } if (right) { right.px = ev.clientX; right.py = ev.clientY; } if (turning?.rotate) { aim(ev); turnMove(ev); } if (turning || right || orbiting) return;
    if (!gesture) { if (!hoverQueued) { hoverQueued = true; requestAnimationFrame(() => { hoverQueued = false; if (!disposed && !gesture && !turning) idleMove(lastEvent); }); } return; }
    const g = gesture; aim(ev); if (!g.on) { if (Math.hypot(ev.clientX - g.x, ev.clientY - g.y0) < 4) return; g.on = true; if (g.kind === 'move' && !startMove(g)) g.kind = 'marquee'; }
    if (g.kind === 'size') dragHandle(g); else if (g.kind === 'draw') dragDraw(g);
    else if (g.kind === 'move') {
      const p = onPlane(g.point.y); if (!p) return; const { snap } = store.get(), only = g.ids.length === 1 && g.main.type === 'opening', m = snapMove(g.main, only ? null : g.box, g.others, p.x - g.point.x, p.z - g.point.z, { free: keys.ctrl }); let y = 0;
      if (snap.surface && !keys.ctrl && ['item', 'object'].includes(g.main.type) && !isGround(g.main.kind)) y = surfaceAt(g.main.x + m.x, g.main.z + m.z, g.skip) - g.main.y; g.d = { ...m, y }; poseMove(g.ids, g.d); live(`X ${num(g.main.x + m.x)}   Z ${num(g.main.z + m.z)}${y ? `   Y ${num(g.main.y + y)}` : ''}`);
    } else { const r = cv.getBoundingClientRect(), x0 = Math.min(ev.clientX, g.x) - r.left, y0 = Math.min(ev.clientY, g.y0) - r.top, w = Math.abs(ev.clientX - g.x), h = Math.abs(ev.clientY - g.y0); marquee.hidden = false; Object.assign(marquee.style, { left: x0 + 'px', top: y0 + 'px', width: w + 'px', height: h + 'px' }); g.rect = { x0, y0, x1: x0 + w, y1: y0 + h }; }
  }
  // sem botão apertado: destaque, prévia do que será colocado e coordenadas
  function idleMove(ev) {
    if (!pointer.over && ev.target !== cv) return; aim(ev); const st = store.get(), t = st.tool, p = onPlane(0); api.onCursor?.(p);
    if (t.type === 'place') hoverPlace(t.kind); else if (t.type === 'door' || t.type === 'window') hoverOpening(t.type);
    else if (t.type === 'select') { if (tc.axis && tc.object) { store.hover(null); cv.style.cursor = 'grab'; return; } const h = handles.filter(m => m.visible), on = h.length && ray.intersectObjects(h, false)[0]; cv.style.cursor = on ? 'pointer' : ''; store.hover(on ? null : pick()?.e.id || null); } else { cv.style.cursor = 'crosshair'; const b = D.buildingOf(st.doc, st.scope), q = onPlane(b?.elevation || 0); if (q) { const c = snapPoint(q), k = Math.max(.25, perPixel(c) * 9); showDraft(c.x, c.y, c.z, k, .05, k); invalidate(); } }
  }
  function endGesture() { const g = gesture; gesture = null; marquee.hidden = true; live(null); if (g?.copies) scene.remove(g.copies); restPose(); refreshGizmo(); return g; }
  function through(ev) { aim(ev); const hit = pick(); if (hit) store.select([hit.e.id], keys.shift || keys.ctrl ? 'toggle' : 'set'); }
  function onUp(ev) {
    if (orbiting && ev.button === 0) { orbiting = false; setLeft(); tc.enabled = true; return; }
    if (press && ev.button === 0) { press = null; mods(ev); through(ev); return; }
    const left = ev.button === 0 || ev.button === 2 && !right && gesture?.look !== undefined && !gesture?.sticky;   // com os dois botões, só o último solto avisa
    if (!left) { const r = right; right = null; keys.up = 0; if (r) cv.style.cursor = store.get().tool.type === 'select' ? '' : 'crosshair'; if (r && !r.moved) openMenu(ev); return; } if (!gesture || gesture.sticky && !gesture.armed) return; mods(ev); aim(ev);
    // edificação e parede: um clique marca o primeiro canto, outro clique fecha; arrastar também vale
    if (gesture.kind === 'draw' && gesture.tool.type !== 'place' && (!gesture.on || gesture.sticky && !gesture.ok)) { gesture.sticky = true; gesture.armed = false; return; }
    const g = endGesture();
    if (g.kind === 'draw') { if (g.on) finishDraw(g); else if (g.tool.type === 'place') { hoverPlace(g.tool.kind); if (last) store.place(g.tool.kind, last, ghost?.o); } return; }
    if (g.kind === 'size') { if (g.on && g.size) store.resize(g.e.id, g.size, g.shift); else if (!g.on) through(ev); refreshGizmo(); return; }
    if (g.kind === 'move' && g.on) { if (g.copies) store.duplicate(g.d, g.ids); else store.move(g.d, g.ids); return; }
    const add = keys.shift || keys.ctrl; if (!g.on) { store.select(g.hit ? [g.hit.e.id] : [], add ? 'toggle' : 'set'); return; } if (g.rect) store.select(within(g.rect), add ? 'add' : 'set');
  }
  // seleção em área: basta tocar; pisos e lugares só entram se couberem inteiros (senão viriam sempre junto)
  function within(r) {
    const st = store.get(), out = [], q = new V(), w = host.clientWidth, h = host.clientHeight;
    for (const v of views.values()) {
      if (v.context || v.e.type === 'shell' || !D.editable(st.doc, v.e)) continue; let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9, behind = false; const b = v.box;
      for (const x of [b.min.x, b.max.x]) for (const y of [b.min.y, b.max.y]) for (const z of [b.min.z, b.max.z]) { q.set(x, y, z).add(v.group.position).project(camera); if (q.z > 1) behind = true; const px = (q.x + 1) / 2 * w, py = (1 - q.y) / 2 * h; x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py); }
      if (!behind && (isGround(v.e.kind) || v.e.type === 'building' ? x0 >= r.x0 && x1 <= r.x1 && y0 >= r.y0 && y1 <= r.y1 : x0 <= r.x1 && x1 >= r.x0 && y0 <= r.y1 && y1 >= r.y0)) out.push(v.id);
    }
    return out;
  }
  function openMenu(ev) { aim(ev); const st = store.get(); if (st.tool.type !== 'select') { store.setTool('select'); return; } const hit = pick(), p = onPlane(0); if (hit && !st.selection.includes(hit.e.id)) store.select([hit.e.id]); else if (!hit) store.select([]); store.setMenu({ x: ev.clientX, y: ev.clientY, id: hit?.e.id || null, point: p && { x: p.x, z: p.z } }); }
  const onDouble = ev => { if (store.get().tool.type !== 'select') return; aim(ev); const h = pick(); if (!h) return; if (h.e.type === 'building') store.enter(h.e.id); else focus([h.e.id]); };
  function cancel() { if (gesture) { endGesture(); return true; } return false; }

  const typing = el => el?.closest?.('input,textarea,select,[contenteditable="true"],dialog'), FLY = { w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0] };
  function onKey(ev) {
    const down = ev.type === 'keydown'; mods(ev); if (typing(ev.target)) return; if (ev.code === 'Space') { if (down && ev.target.closest?.('button')) return; keys.space = down; setLeft(); cv.style.cursor = down ? 'grab' : ''; ev.preventDefault(); }
    const k = ev.key.toLowerCase(); if (ev.key === 'Alt') ev.preventDefault();   // senão o navegador abre o menu dele
    if (!down) { keys.fly.delete(k); if (k === 'q' || k === 'e') keys.up = 0; return; } if (keys.ctrl || ev.altKey || store.get().dialog) return;
    if (FLY[k]) keys.fly.add(k); else if (right && (k === 'q' || k === 'e')) { keys.up = k === 'e' ? 1 : -1; right.moved = true; } else return; swing = null; dirty = true; ev.stopImmediatePropagation(); ev.preventDefault();
  }
  // WASD anda pelo mapa na direção da vista, mais rápido quanto mais alto; Shift corre; com o botão direito, Q e E descem e sobem
  const speed = new V();
  function fly(dt) {
    const want = new V(); for (const k of keys.fly) { want.x += FLY[k][0]; want.z += FLY[k][1]; } if (!want.lengthSq() && !keys.up && speed.lengthSq() < 1e-3) { speed.set(0, 0, 0); return; }
    const yaw = orbit.getAzimuthalAngle(), v = (camera === ortho ? ortho.userData.span / ortho.zoom * .35 : Math.max(3, Math.min(22, camera.position.y * .33))) * (keys.shift ? 2.5 : 1) * pace(); want.normalize().applyAxisAngle(new V(0, 1, 0), yaw); want.y = mode === 'persp' ? keys.up * .7 : 0;
    speed.lerp(want.multiplyScalar(v), 1 - Math.exp(-dt * 12)); const m = speed.clone().multiplyScalar(dt); if (camera.position.y + m.y < .6) m.y = 0; orbit.target.add(m); camera.position.add(m); dirty = true;
  }
  // Arrastando perto da borda da vista, a câmera desliza para aquele lado; quanto mais para fora, mais rápido.
  const EDGE = 48, seen = new THREE.Matrix4();
  const holding = () => !!(gesture?.on && gesture.kind !== 'marquee' || turning && !turning.rotate && !press || api.dragging && ghost?.group.visible);
  function edgePan(dt) {
    if (!holding() || !lastEvent) return; const r = cv.getBoundingClientRect(), x = lastEvent.clientX - r.left, y = lastEvent.clientY - r.top, inside = x >= 0 && y >= 0 && x <= r.width && y <= r.height; if ((gesture?.sticky || api.dragging) && !inside) return;
    const push = (a, size) => a < EDGE ? -Math.min(1.5, (EDGE - a) / EDGE) : a > size - EDGE ? Math.min(1.5, (a - size + EDGE) / EDGE) : 0, dx = push(x, r.width), dz = push(y, r.height); if (!dx && !dz) return;
    const m = new V(dx, 0, dz).applyAxisAngle(new V(0, 1, 0), orbit.getAzimuthalAngle()).multiplyScalar(dt * perPixel(orbit.target) * r.height * .55 * pace()); orbit.target.add(m); camera.position.add(m); dirty = true;
  }
  // se a câmera andou (borda, WASD, roda), o que está na mão volta para baixo do ponteiro
  function keepUnderPointer() {
    camera.updateMatrixWorld(); if (seen.equals(camera.matrixWorld)) return; seen.copy(camera.matrixWorld); if (!lastEvent || press || orbiting || right) return;
    if (turning) { onMove(lastEvent, true); tc.pointerMove({ x: ndc.x, y: ndc.y, button: -1 }); } else if (gesture?.on && gesture.kind !== 'marquee') onMove(lastEvent, true); else if (api.dragging) { aim(lastEvent); hoverPlace(api.dragging); } else if (!gesture && pointer.over && store.get().tool.type !== 'select') idleMove(lastEvent);
  }
  const onLeave = () => { pointer.over = false; store.hover(null); api.onCursor?.(null); if (ghost) { ghost.group.visible = false; invalidate(); } };
  // soltar um objeto da biblioteca
  const MIME = 'application/x-level-prefab', onDragOver = ev => { if (!ev.dataTransfer.types.includes(MIME)) return; ev.preventDefault(); ev.dataTransfer.dropEffect = 'copy'; mods(ev); lastEvent = { clientX: ev.clientX, clientY: ev.clientY, buttons: 0 }; aim(ev); if (api.dragging) hoverPlace(api.dragging); };
  const onDrop = ev => { const kind = ev.dataTransfer.getData(MIME); if (!kind) return; ev.preventDefault(); aim(ev); hoverPlace(kind); const p = last, o = ghost?.o; if (p) store.place(kind, p, o); api.dragging = null; store.setTool('select'); tidy(); cv.focus(); }, onDragLeave = () => { if (store.get().tool.type !== 'place') tidy(); };
  function tidy() { setGhost(null); draft.visible = false; showGuides([]); last = null; invalidate(); }
  const menu = ev => ev.preventDefault(), lost = () => { keys.fly.clear(); keys.space = false; keys.up = 0; press = null; orbiting = false; tc.enabled = true; setLeft(); right = null; };
  // os do gizmo e da câmera foram registrados antes: eles veem o evento primeiro
  const on = [[host, 'pointerdown', onAlt, true], [cv, 'pointerdown', onDown], [cv, 'pointermove', onMove], [window, 'pointerup', onUp], [cv, 'pointercancel', cancel], [cv, 'pointerleave', onLeave], [cv, 'dblclick', onDouble], [cv, 'contextmenu', menu], [window, 'keydown', onKey, true], [window, 'keyup', onKey, true], [window, 'blur', lost], [cv, 'dragover', onDragOver], [cv, 'dragleave', onDragLeave], [cv, 'drop', onDrop]];
  for (const [t, n, f, c] of on) t.addEventListener(n, f, c);

  /* ---------- contorno e quadro ---------- */
  const outline = createOutline(renderer, { [MARK]: AMBER, [HOVER]: 0xffffff }), ghostMat = new THREE.MeshBasicMaterial({ color: 0x8b93a3, transparent: true, opacity: .13, depthWrite: false });
  function marks(st) { const sel = new Set(st.selection); for (const v of views.values()) { const a = sel.has(v.id), b = st.hover === v.id && !a; if (v.marked === a && v.hovered === b) continue; v.marked = a; v.hovered = b; v.group.traverse(m => { if (m.isSprite) return; a ? m.layers.enable(MARK) : m.layers.disable(MARK); b ? m.layers.enable(HOVER) : m.layers.disable(HOVER); }); } }
  let before = performance.now();
  function frame(now) {
    if (disposed) return; raf = requestAnimationFrame(frame); const dt = Math.min(.1, (now - before) / 1000); before = now; fly(dt); edgePan(dt); stepSwing(dt); orbit.update(); keepUnderPointer(); if (!dirty) return; dirty = false; const st = store.get(), t = orbit.target;
    const far = camera === ortho ? ortho.userData.span / ortho.zoom : camera.position.distanceTo(t), size = Math.min(400, Math.max(60, far * 3.2)); grid.position.x = t.x; grid.position.z = t.z; grid.scale.set(size, 1, size); let step = st.snap.step; while (step < far / 160) step *= 2; grid.material.uniforms.step.value = step; grid.material.uniforms.far.value = size / 2; grid.material.uniforms.c.value.copy(t);
    if (st.view.lighting === 'game') gameLight(); const half = Math.min(70, Math.max(18, far * .75)), c = sun.shadow.camera; if (c.right !== half) { Object.assign(c, { left: -half, right: half, top: half, bottom: -half, near: 1, far: 260 }); c.updateProjectionMatrix(); sun.shadow.normalBias = half / 900; } sun.position.copy(t).addScaledVector(sunDir, 120); sun.target.position.copy(t); sun.target.updateMatrixWorld();
    api.onCamera?.(camera.matrixWorldInverse);
    for (const m of handles) if (m.visible) { const k = perPixel(m.userData.at); m.scale.setScalar(k * 12); m.position.copy(m.userData.at).addScaledVector(m.userData.out, k * 18); }
    root.traverse(sizeLabel); if (ghost) ghost.group.traverse(sizeLabel);
    camera.layers.set(0); renderer.autoClear = true; const light = [half, ...sun.position, ...t].map(v => v.toFixed(2)).join(); renderer.shadowMap.autoUpdate = stale || light !== lit; stale = false; lit = light; renderer.render(scene, camera); renderer.autoClear = false; renderer.shadowMap.autoUpdate = false;
    const bg = scene.background; scene.background = null; if (st.scope) { scene.overrideMaterial = ghostMat; camera.layers.set(DIM); renderer.render(scene, camera); scene.overrideMaterial = null; }
    outline.render(scene, camera); scene.background = bg; camera.layers.set(0);
  }
  const sizeLabel = s => { if (s.userData.label) { const k = .028 * (camera === ortho ? 1 : Math.tan(persp.fov * DEG / 2) / Math.tan(20 * DEG)) * (camera === ortho ? ortho.userData.span / ortho.zoom : 1); s.scale.set(k * s.userData.ratio, k, 1); } };
  const observer = new ResizeObserver(resizeView); observer.observe(host);

  /* ---------- ligação com o store ---------- */
  const unsubscribe = store.subscribe((st, old) => {
    const full = st.doc !== old.doc || st.scope !== old.scope || st.ready !== old.ready || st.view.context !== old.view.context;
    if (full) sync(st); else if (st.view !== old.view || st.doc.level !== old.doc.level) { applyView(st); invalidate(); }
    if (st.view.speed !== old.view.speed) tune();
    if (st.view.camera !== old.view.camera) setCamera(st.view.camera);
    if (st.selection !== old.selection || st.hover !== old.hover || full) { marks(st); invalidate(); }
    if (st.tool !== old.tool) { cancel(); tidy(); if (st.tool.type !== old.tool.type || st.tool.kind !== old.tool.kind) spin = 0; cv.style.cursor = st.tool.type === 'select' ? '' : 'crosshair'; }
    if (full || st.selection !== old.selection || st.tool !== old.tool || st.gizmo !== old.gizmo) refreshGizmo();
    if (st.snap !== old.snap) invalidate();
  });
  const api = {
    focus, invalidate, cancel, dragging: null, onCursor: null, onCamera: null,
    cursor: () => { if (!pointer.over) return null; const p = onPlane(0); return p && { x: p.x, z: p.z }; }, center: () => ({ x: orbit.target.x, z: orbit.target.z }),
    // gira o que está para ser colocado; falso se não há nada na mão
    spinGhost(deg) { if (store.get().tool.type !== 'place') return false; spin = (spin + deg + 360) % 360; const p = lastEvent; setGhost(null); if (p) idleMove(p); return true; },
    // girar o mundo: em graus, para um lado certo, ou arrastando (pixels)
    turnView: deg => swingTo((swing ? swing.from + swing.d : orbit.getAzimuthalAngle()) + deg * DEG), lookFrom: (yaw, tilt) => swingTo(yaw * DEG, tilt * DEG),
    orbitBy(dx, dy) { if (mode === 'game') store.setView({ camera: 'persp' }); swing = null; placeCamera(orbit.getAzimuthalAngle() - dx * .006 * pace(), mode === 'top' ? 0 : Math.max(0, Math.min(Math.PI / 2 - .02, orbit.getPolarAngle() - dy * .006 * pace())), camera.position.distanceTo(orbit.target)); dirty = true; },
    stats: () => ({ views: views.size, calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    // posição de uma entidade na tela (testes automáticos)
    screen(x, y, z) { const p = new V(x, y, z).project(camera), r = cv.getBoundingClientRect(); return { x: r.left + (p.x + 1) / 2 * r.width, y: r.top + (1 - p.y) / 2 * r.height }; },
    dispose() { disposed = true; cancelAnimationFrame(raf); unsubscribe(); observer.disconnect(); for (const [t, n, f, c] of on) t.removeEventListener(n, f, c); for (const v of [...views.values()]) dropView(v); tidy(); tc.dispose(); orbit.dispose(); marquee.remove(); cv.remove(); if (store.viewport === api) store.viewport = null; }
  };
  store.viewport = api; mode = 'persp'; resizeView(); const first = store.get(); if (first.view.camera !== 'persp') setCamera(first.view.camera); sync(first); refreshGizmo(); focus([]); raf = requestAnimationFrame(frame);
  return api;
}
