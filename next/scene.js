// The 3D machines: a round drum, a tall diamond and our first diamond, with 58 numbered balls. Positions come from the physics in engine.js.
import * as T from './three.module.min.js?v=11';
const R = .02, N = 58;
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

  // materials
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
  const back = glassMat(), front = glassMat(), tubeMat = glassMat(); back.side = T.BackSide; front.side = T.FrontSide; tubeMat.side = T.DoubleSide; tubeMat.uniforms.base.value = .1;
  const edgeMat = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, toneMapped: false }), metal = new T.MeshPhysicalMaterial({ metalness: 1, roughness: .28, clearcoat: .3, clearcoatRoughness: .4 });
  const grilleMat = new T.MeshStandardMaterial({ color: 0x55565c, metalness: .7, roughness: .5 }), o = new T.Object3D();
  const lathe = pts => new T.Mesh(new T.LatheGeometry(pts.map(p => new T.Vector2(...p)).reverse(), 96), metal);
  const add = (g, m, order) => { m.renderOrder = order; g.add(m); return m; };
  const pipe = (g, r, y0, y1, order = 4) => { const m = add(g, new T.Mesh(new T.CylinderGeometry(r, r, y1 - y0, 48, 1, true), tubeMat), order); m.position.y = (y0 + y1) / 2; };
  const hoop = (g, r, y, t, mat = metal, order = 4) => { const m = add(g, new T.Mesh(new T.TorusGeometry(r, t, 12, 128), mat), order); m.rotation.x = Math.PI / 2; m.position.y = y; return m; };

  // each machine: its glass, base, outlet, how big to draw it, and the path a drawn ball takes
  function facets(g, prof, n = 8) { // flat-sided glass from [height, radius] steps
    const rings = prof.map(([y, r]) => Array.from({ length: n }, (_, i) => new T.Vector3(r * Math.cos(i * 2 * Math.PI / n), y, r * Math.sin(i * 2 * Math.PI / n)))), tri = [], edges = [];
    for (let k = 0; k < rings.length - 1; k++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = rings[k][i], b = rings[k][j], c = rings[k + 1][j], d = rings[k + 1][i]; tri.push(a, d, c, a, c, b); edges.push([a, d]); }
    for (const q of rings) for (let i = 0; i < n; i++) edges.push([q[i], q[(i + 1) % n]]);
    const geo = new T.BufferGeometry().setFromPoints(tri); geo.computeVertexNormals(); add(g, new T.Mesh(geo, back), 1); add(g, new T.Mesh(geo, front), 5);
    const em = new T.InstancedMesh(new T.CylinderGeometry(.0013, .0013, 1, 8), edgeMat, edges.length);
    edges.forEach(([a, b], i) => { o.position.copy(a).add(b).multiplyScalar(.5); o.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), b.clone().sub(a).normalize()); o.scale.set(1, a.distanceTo(b), 1); o.updateMatrix(); em.setMatrixAt(i, o.matrix); }); add(g, em, 6);
  }
  const plinth = (g, y, r) => { const m = lathe([[0, y - .004], [r + .004, y - .004], [r + .007, y - .007], [r + .007, y - .018], [r + .01, y - .023], [r + .048, y - .066], [r + .056, y - .073], [r + .058, y - .077], [r + .058, y - .089], [r + .055, y - .092], [0, y - .092]]); m.receiveShadow = true; g.add(m); const v = new T.Mesh(new T.CircleGeometry(r, 64), grilleMat); v.rotation.x = -Math.PI / 2; v.position.y = y - .001; v.receiveShadow = true; g.add(v); };
  const plate = (g, y, r, w) => { // a low, wide base: vent of radius r, w across the foot
    const P = [[0, y - .003], [r + .003, y - .003], [r + .006, y - .006]]; for (let i = 0; i <= 14; i++) { const u = i / 14; P.push([r + .008 + (w - r - .012) * u, y - .008 - .013 * u * u]); } P.push([w, y - .025], [w + .001, y - .03], [w + .001, y - .047], [w - .003, y - .051], [0, y - .051]);
    const m = lathe(P); m.receiveShadow = true; g.add(m); const v = new T.Mesh(new T.CircleGeometry(r, 64), grilleMat); v.rotation.x = -Math.PI / 2; v.position.y = y - .001; v.receiveShadow = true; g.add(v); };
  const collar = (g, y, r) => g.add(lathe([[.031, y - .002], [r + .003, y - .002], [r + .006, y + .001], [r + .006, y + .01], [r + .003, y + .013], [.036, y + .013], [.033, y + .016], [.033, y + .026], [.030, y + .028], [.029, y + .026], [.029, y - .002]]));
  const KINDS = {
    classic: { size: 1, mid: 0, foot: -.333, from: .225, to: .34, make(g) { facets(g, [[-.24, .07], [-.03, .25], [.03, .25], [.24, .07]]); plinth(g, -.24, .07); collar(g, .24, .07); pipe(g, .0275, .262, .362, 7); } },
    tall: { size: .755, mid: .186, foot: -.282, from: .11, to: .616, make(g) { facets(g, [[-.23, .064], [-.008, .262], [.008, .262], [.56, .062]], 6); plate(g, -.23, .064, .19); collar(g, .56, .06); pipe(g, .0275, .582, .652, 7);
      add(g, new T.Mesh(new T.LatheGeometry([[.0515, .1], [.045, .112], [.036, .136], [.0295, .17], [.029, .56]].map(p => new T.Vector2(...p)), 64), tubeMat), 4); hoop(g, .0515, .1, .0024); } }, // the tube flares at its mouth
    drum: { size: .875, mid: .024, foot: -.358, from: .11, to: .371, make(g) {
      const ball = new T.SphereGeometry(.3165, 96, 64); add(g, new T.Mesh(ball, back), 1); add(g, new T.Mesh(ball, front), 5);
      // a slim seam where the two halves meet
      plate(g, -.306, .072, .2); collar(g, .308, .068); pipe(g, .0275, .335, .407, 7); pipe(g, .029, .1, .31); hoop(g, .029, .1, .0022); const seam = hoop(g, .3175, 0, .0026, metal, 6); seam.castShadow = false;
    } }
  };
  const body = {}; let now = null, kind = '';
  function shape(k) { if (k == kind) return; kind = k; now = KINDS[k]; if (!body[k]) { body[k] = new T.Group(); now.make(body[k]); rig.add(body[k]); } for (const q in body) body[q].visible = q == k; rig.scale.setScalar(now.size); floor.position.y = now.foot; floor.scale.setScalar(k == 'classic' ? 1 : 1.5); }

  // soft contact shadow
  const sc = document.createElement('canvas'); sc.width = sc.height = 256; const sx = sc.getContext('2d'), g = sx.createRadialGradient(128, 128, 20, 128, 128, 128); g.addColorStop(0, 'rgba(0,0,0,.62)'); g.addColorStop(.55, 'rgba(0,0,0,.3)'); g.addColorStop(1, 'rgba(0,0,0,0)'); sx.fillStyle = g; sx.fillRect(0, 0, 256, 256);
  const floor = new T.Mesh(new T.PlaneGeometry(.44, .44), new T.MeshBasicMaterial({ map: new T.CanvasTexture(sc), transparent: true, depthWrite: false })); floor.rotation.x = -Math.PI / 2; rig.add(floor);

  shape('drum');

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
    count(k) { n = k; fly = []; }, shape,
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
      for (const f of fly) { if (f.a < .7) f.a = Math.min(.7, f.a + dt / .75); else if (f.hold > 0) f.hold -= dt * rate; else f.a += dt / .75; const e = 1 - (1 - Math.min(1, f.a)) ** 2, b = balls[f.i]; b.visible = true; b.quaternion.slerp(turn, Math.min(1, dt * 9)); b.position.set(0, now.from + (now.to - now.from) * e, 0); b.scale.setScalar(f.a > .7 ? Math.max(.001, (1 - f.a) / .3) : 1); }
      fly = fly.filter(f => f.a < 1);
      if (!drag) { yaw += vy; vy *= .94; yaw += spin * dt * .1; }
      const d = Math.max(1.86, 1.42 / cam.aspect); rig.rotation.y = yaw; rig.position.y = -now.mid * now.size; cam.position.set(0, -.004 + Math.sin(pitch) * d, Math.cos(pitch) * d); cam.lookAt(0, -.004, 0);
      gl.render(scene, cam);
    }
  };
}
