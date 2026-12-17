// Contorno da seleção: desenha a silhueta dos objetos marcados numa textura e pinta só a borda por cima da cena. Aparece
// mesmo atrás de paredes, e segue a forma do modelo em vez de uma caixa.
import * as THREE from 'three';

// colors: { camada do three: cor }. Cada camada tem o próprio canal da máscara (até três)
export function createOutline(renderer, colors) {
  const layers = Object.keys(colors).map(Number), target = new THREE.WebGLRenderTarget(4, 4, { samples: 4 });
  const masks = layers.map((_, i) => new THREE.MeshBasicMaterial({ color: new THREE.Color(+(i === 0), +(i === 1), +(i === 2)), side: THREE.DoubleSide, toneMapped: false, fog: false, blending: THREE.AdditiveBlending, depthTest: false, depthWrite: false }));
  const material = new THREE.ShaderMaterial({
    transparent: true, depthTest: false, depthWrite: false, toneMapped: false, uniforms: { t: { value: target.texture }, px: { value: new THREE.Vector2() }, a: { value: new THREE.Color(colors[layers[0]]) }, b: { value: new THREE.Color(colors[layers[1]] ?? 0) } },
    vertexShader: 'varying vec2 u; void main(){ u=uv; gl_Position=vec4(position.xy,0.,1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D t; uniform vec2 px; uniform vec3 a,b;
      void main(){ vec2 m=min(texture2D(t,u).rg,1.), e=vec2(0.); for(int i=0;i<12;i++){ float r=float(i)*.5235988; e=max(e,min(texture2D(t,u+vec2(cos(r),sin(r))*px*2.2).rg,1.)); }
        vec2 k=clamp(e-m,0.,1.); float A=max(k.r,k.g*.55)+m.r*.07*(1.-k.r); if(A<.01) discard; gl_FragColor=vec4(k.r>=k.g*.55?a:b,A);
        #include <colorspace_fragment>
      }`
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material), screen = new THREE.Scene(), flat = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), clear = new THREE.Color(); quad.frustumCulled = false; screen.add(quad);
  return {
    resize(w, h) { target.setSize(Math.max(1, w | 0), Math.max(1, h | 0)); material.uniforms.px.value.set(1 / w, 1 / h); },
    // espera autoClear desligado e o fundo da cena removido; devolve o alvo e a cor de limpeza como estavam
    render(scene, camera) {
      const alpha = renderer.getClearAlpha(); renderer.getClearColor(clear); renderer.setRenderTarget(target); renderer.setClearColor(0, 0); renderer.clear();
      layers.forEach((l, i) => { camera.layers.set(l); scene.overrideMaterial = masks[i]; renderer.render(scene, camera); }); scene.overrideMaterial = null;
      renderer.setRenderTarget(null); renderer.setClearColor(clear, alpha); renderer.render(screen, flat);
    }
  };
}
