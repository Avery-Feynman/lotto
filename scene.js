// The 3D machine: glass chamber, metal base and 58 numbered balls. Positions come from the physics in app.js.
import * as T from './three.module.min.js?v=12';
const R = .02, H = .24, N = 58;
export const SETS = [['White', '#ffffff'], ['Yellow', '#ffe07a'], ['Pink', '#ffb3c7'], ['Blue', '#a9ccff'], ['Orange', '#ffc08a'], ['Green', '#b5e6b0']];

export function makeScene(canvas) {
  const small = matchMedia('(pointer:coarse)').matches; let sharp = small ? 1.75 : 2; // phones and tablets draw slightly fewer pixels
  const gl = new T.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
  gl.toneMapping = T.NeutralToneMapping; gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(24, 1, .1, 10), rig = new T.Group(); scene.add(rig);

  // studio lighting: soft boxes baked into one reflection map
  const studio = new T.Scene(); studio.background = new T.Color(.42, .43, .46);
  const box = (x, y, z, w, h, k) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(k, k, k), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); studio.add(m); };
  box(0, 5, 0, 7, 7, 5); box(-5, 1.5, 2, 2, 6, 5); box(5, 1, 1, 1.2, 6, 3.5); box(0, 1, -5, 6, 3, 1.6); box(0, -4, 0, 8, 8, .35);
  const pm = new T.PMREMGenerator(gl); scene.environment = pm.fromScene(studio, .03).texture; pm.dispose();
  const key = new T.DirectionalLight(0xffffff, 1.7); key.position.set(-.5, 1.3, .8); key.castShadow = true; key.shadow.mapSize.set(small ? 512 : 1024, small ? 512 : 1024); key.shadow.radius = 5; key.shadow.normalBias = .003;
  Object.assign(key.shadow.camera, { left: -.35, right: .35, top: .35, bottom: -.4, near: .5, far: 2.6 }); scene.add(key);

  // glass
  const ring = (r, y) => Array.from({ length: 8 }, (_, i) => new T.Vector3(r * Math.cos(i * Math.PI / 4), y, r * Math.sin(i * Math.PI / 4)));
  const rings = [ring(.07, -H), ring(.25, -.03), ring(.25, .03), ring(.07, H)], tri = [], edges = [];
  for (let k = 0; k < 3; k++) for (let i = 0; i < 8; i++) { const j = (i + 1) % 8, a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i]; tri.push(a, d, c, a, c, b); edges.push([a, d]); }
  for (const r of rings) for (let i = 0; i < 8; i++) edges.push([r[i], r[(i + 1) % 8]]);
  const glassMat = () => new T.ShaderMaterial({
    transparent: true, depthWrite: false, uniforms: { tint: { value: new T.Color() }, base: { value: .05 }, shine: { value: 1 } },
    vertexShader: 'varying vec3 n,p;void main(){n=normalize(mat3(modelMatrix)*normal);vec4 w=modelMatrix*vec4(position,1.);p=w.xyz;gl_Position=projectionMatrix*viewMatrix*w;}',
    fragmentShader: `uniform vec3 tint;uniform float base,shine;varying vec3 n,p;
      float soft(vec3 r,vec3 l,float a,float b){return smoothstep(a,b,dot(r,normalize(l)));}
      void main(){vec3 v=normalize(cameraPosition-p),m=normalize(n);if(dot(m,v)<0.)m=-m;float f=pow(1.-dot(m,v),3.);vec3 r=reflect(-v,m);
      float s=.55*soft(r,vec3(-.8,.45,.5),.80,.98)+.4*soft(r,vec3(.9,.3,.35),.90,.99)+.35*soft(r,vec3(0.,1.,.15),.72,.97);
      s*=.75+.25*sin(p.y*9.+p.x*5.);s*=shine;float a=clamp(base+.42*f+s*.62,0.,.85);
      gl_FragColor=vec4(mix(tint,vec3(1.),clamp(s*1.6+f*.25,0.,1.)),a);
      #include <colorspace_fragment>
      }` });
  const gg = new T.BufferGeometry().setFromPoints(tri); gg.computeVertexNormals();
  const back = glassMat(), front = glassMat(); back.side = T.BackSide; front.side = T.FrontSide;
  const mb = new T.Mesh(gg, back), mf = new T.Mesh(gg, front); mb.renderOrder = 1; mf.renderOrder = 5; rig.add(mb, mf);
  const edgeMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false });
  const em = new T.InstancedMesh(new T.CylinderGeometry(.0013, .0013, 1, 8), edgeMat, edges.length), o = new T.Object3D();
  edges.forEach(([a, b], i) => { o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); o.scale.set(1, a.distanceTo(b), 1); o.updateMatrix(); em.setMatrixAt(i, o.matrix); });
  em.renderOrder = 6; rig.add(em);

  // metal: base, collars, outlet
  const metal = new T.MeshPhysicalMaterial({ metalness: 1, roughness: .28, clearcoat: .3, clearcoatRoughness: .4 });
  const lathe = pts => new T.Mesh(new T.LatheGeometry(pts.reverse().map(p => new T.Vector2(...p)), 96), metal);
  const base = lathe([[0, -.244], [.074, -.244], [.077, -.247], [.077, -.258], [.08, -.263], [.118, -.306], [.126, -.313], [.128, -.317], [.128, -.329], [.125, -.332], [0, -.332]]);
  const cap = lathe([[.031, .238], [.073, .238], [.076, .241], [.076, .25], [.073, .253], [.036, .253], [.033, .256], [.033, .266], [.030, .268], [.029, .266], [.029, .238]]);
  base.receiveShadow = true; base.castShadow = false; rig.add(base, cap);
  const grille = new T.Mesh(new T.CircleGeometry(.07, 64), new T.MeshStandardMaterial({ color: 0x55565c, metalness: .7, roughness: .5 })); grille.rotation.x = -Math.PI / 2; grille.position.y = -H - .001; grille.receiveShadow = true; rig.add(grille);
  const tubeMat = glassMat(), tube = new T.Mesh(new T.CylinderGeometry(.0275, .0275, .1, 48, 1, true), tubeMat); tubeMat.side = T.DoubleSide; tubeMat.uniforms.base.value = .1; tube.position.y = .312; tube.renderOrder = 7; rig.add(tube);

  // soft contact shadow
  const sc = document.createElement('canvas'); sc.width = sc.height = 256; const sx = sc.getContext('2d'), g = sx.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(.55, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = g; sx.fillRect(0, 0, 256, 256);
  const floor = new T.Mesh(new T.PlaneGeometry(.44, .44), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; floor.position.y = -.333; rig.add(floor);

  // balls
  const geo = new T.SphereGeometry(R, small ? 24 : 32, small ? 18 : 24), balls = [], ghosts = [], aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
  function face(n) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 512, 256); x.fillStyle = x.strokeStyle = '#1d1d1f'; x.font = '700 104px -apple-system,BlinkMacSystemFont,InterV,system-ui,sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle';
    for (const u of [256, 0, 512]) { x.fillText(n, u, 134); if (n === 6 || n === 9) x.fillRect(u - 26, 180, 52, 8); }
    const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = aniso; return t;
  }
  const ghostMat = new T.MeshPhysicalMaterial({ color: 0xffb800, transparent: true, opacity: .34, roughness: .3, depthWrite: false });
  for (let i = 0; i < N; i++) {
    const b = new T.Mesh(geo, new T.MeshPhysicalMaterial({ map: face(i + 1), roughness: .32, clearcoat: .55, clearcoatRoughness: .25 })); b.castShadow = b.receiveShadow = true; b.renderOrder = 2; rig.add(b); balls.push(b);
    const q = new T.Mesh(geo, ghostMat); q.renderOrder = 3; q.visible = false; rig.add(q); ghosts.push(q);
  }

  let yaw = .39, pitch = .1, vy = 0, drag = null, fly = [], n = N; // n: balls in this game
  canvas.addEventListener('pointerdown', e => { drag = [e.clientX, e.clientY]; canvas.setPointerCapture(e.pointerId); });
  canvas.addEventListener('pointermove', e => { if (!drag) return; vy = (e.clientX - drag[0]) * .007; yaw += vy; pitch = Math.max(-.12, Math.min(.5, pitch + (e.clientY - drag[1]) * .003)); drag = [e.clientX, e.clientY]; });
  for (const k of ['pointerup', 'pointercancel']) canvas.addEventListener(k, () => drag = null);
  const fit = () => { const w = canvas.clientWidth || 1, h = canvas.clientHeight || 1; gl.setPixelRatio(Math.min(sharp, devicePixelRatio || 1)); gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const ro = new ResizeObserver(fit); ro.observe(canvas); fit();
  // balls spin as the physics says, but drift back to show their number, so the draw stays readable
  const ax = new T.Vector3(), dq = new T.Quaternion(), facing = new T.Quaternion(), turn = new T.Quaternion(), Y = new T.Vector3(0, 1, 0);
  const tilt = balls.map((_, i) => new T.Quaternion().setFromEuler(new T.Euler(((i * 1.7) % 1.1) - .55, ((i * 2.3) % .8) - .4, ((i * 1.1) % .5) - .25)));
  return {
    theme(dark) { for (const m of [back, front, tubeMat]) { m.uniforms.tint.value.set(dark ? '#aab4c4' : '#7f8a9c'); m.uniforms.shine.value = dark ? .5 : 1; } back.uniforms.base.value = dark ? .05 : .06; front.uniforms.base.value = dark ? .015 : .02; metal.color.set(dark ? '#6d6e75' : '#eceef2'); edgeMat.color.set(dark ? '#dfe6f2' : '#8d97a8'); edgeMat.opacity = dark ? .38 : .5; scene.environmentIntensity = dark ? .55 : .74; key.intensity = dark ? 1.5 : 1.35; floor.material.opacity = dark ? .9 : .5; },
    lighter() { if (sharp > 1.25) sharp = 1.25; else if (sharp > 1) sharp = 1; else gl.shadowMap.enabled = key.castShadow = false; fit(); },
    count(k) { n = k; fly = []; },
    set(hex) { for (const b of balls) b.material.color.set(hex); },
    launch(i, hold = 0) { fly.push({ i, a: 0, hold }); }, // hold: seconds the ball waits at the top of the tube
    reset() { fly = []; balls.forEach((b, i) => { b.visible = i < n; b.scale.setScalar(1); }); },
    draw(A, B, dt, spin, moving, rate = 1) {
      turn.setFromAxisAngle(Y, -yaw - Math.PI / 2);
      for (let i = 0; i < N; i++) {
        const b = balls[i]; if (i >= n) { b.visible = ghosts[i].visible = false; continue; }
        if (A.live[i]) { b.visible = true; b.position.set(A.x[i], A.y[i], A.z[i]); if (moving) {
          // the real spin from the physics. The recording has none, so its balls roll with their motion. Slow balls turn back to show their number
          if (A.wx) ax.set(A.wx[i], A.wy[i], A.wz[i]); else ax.set(A.vz[i], 0, -A.vx[i]).divideScalar(R * 6); const w = ax.length();
          if (w > .5) b.quaternion.premultiply(dq.setFromAxisAngle(ax.divideScalar(w), Math.min(.9, w * dt * rate)));
          b.quaternion.slerp(facing.multiplyQuaternions(turn, tilt[i]), Math.min(1, dt * (w < 4 ? 2.5 : .9))); } }
        else if (!fly.some(f => f.i === i)) b.visible = false;
        const q = ghosts[i]; q.visible = !!(B && B.live[i]); if (q.visible) q.position.set(B.x[i], B.y[i], B.z[i]);
      }
      for (const f of fly) { if (f.a < .7) f.a = Math.min(.7, f.a + dt / .75); else if (f.hold > 0) f.hold -= dt * rate; else f.a += dt / .75; const e = 1 - (1 - Math.min(1, f.a)) ** 2, b = balls[f.i]; b.visible = true; b.quaternion.slerp(turn, Math.min(1, dt * 9)); b.position.set(0, .225 + .115 * e, 0); b.scale.setScalar(f.a > .7 ? Math.max(.001, (1 - f.a) / .3) : 1); }
      fly = fly.filter(f => f.a < 1);
      if (!drag) { yaw += vy; vy *= .94; yaw += spin * dt * .1; }
      const d = Math.max(1.86, 1.42 / cam.aspect); rig.rotation.y = yaw; cam.position.set(0, -.004 + Math.sin(pitch) * d, Math.cos(pitch) * d); cam.lookAt(0, -.004, 0);
      gl.render(scene, cam);
    }
  };
}
