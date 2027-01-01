/* ── radon-science.js ── "How radon enters your home": one scene, one continuous reveal. ──
   Works like hardware-showcase.js and shares its page styles, Three.js file and detector model:
     large screens   progress (0 to 1) follows the scroll position, forwards and backwards
     small screens   it plays once when in view, with a Replay button
     reduced motion  the finished cutaway, standing still, with every label showing
   Particle positions are a pure function of (particle, time, progress). Nothing accumulates in
   memory, so scrolling back always undoes exactly what scrolling forward did.
   Illustrative only: no sensor data, no airflow model, no concentrations. Units: metres. */
(() => {
  const root = document.getElementById('radon-science');
  if (!root || !('IntersectionObserver' in window) || !window.WebGLRenderingContext) return;

  const $ = s => root.querySelector(s);
  const track = $('.hw-track');
  const pin = $('.hw-pin');
  const viewport = $('.hw-viewport');
  const tagLayer = $('.hw-tags');
  const replayBtn = $('.hw-replay');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const siteMotionPaused = () => document.documentElement.classList.contains('motion-paused');
  const DEG = Math.PI / 180;

  /* ══════════════ Geometry shared with assets/models/source/house.py ══════════════ */
  const D = {
    wall: 3.6, inside: 3.35, slabTop: -2.45, slabBottom: -2.65, floor0: 0.05, floor1: 0.35, ceiling: 3.32,
    soilX: 6, soilZ: 6.2, soilBottom: -4.35, back: -5.15, cut: 1.2,
    stair: { x: 1.75, z: -4.55 }, table: { x: -2.45, z: 0.25, top: -1.73 },
    gaps: [ // where gas can pass: [centre x, half the clear width]
      { x: -1.25, half: 0.03 },          // crack in the slab
      { x: 3.295, half: 0.03 },          // joint between slab and wall
      { x: 1.55 - 0.165, half: 0.035 },  // around the utility pipe
    ],
  };

  /* ══════════════ Pure maths ══════════════ */
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);
  const mix = (a, b, k) => a + (b - a) * k;
  const smooth = t => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
  const soft = t => { t = clamp(t, 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };

  function pose(p, out) {
    const during = (a, b) => soft((p - a) / (b - a));
    out.soil = during(0.12, 0.33);                      // the ground block extends downwards
    out.cut = mix(D.soilZ + 0.3, D.cut, during(0.3, 0.5)); // the cutting plane travels back through the model
    out.camera = during(0.05, 0.27);
    out.paths = during(0.56, 0.68) * (1 - 0.65 * during(0.8, 0.92));
    out.notes = {
      soil: during(0.44, 0.52) * (1 - during(0.7, 0.78)),
      openings: during(0.57, 0.65) * (1 - during(0.84, 0.91)),
      indoor: during(0.74, 0.82),
      detector: during(0.88, 0.95),
    };
    return out;
  }

  /* Seeded once, so every visit and every scroll shows the same behaviour */
  function seedParticles(count) {
    let s = 20261231;
    const rnd = () => { s = (s + 0x6D2B79F5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    const inBasement = () => { // anywhere but in the table
      for (;;) { const q = [mix(-3, 3, rnd()), mix(-2.15, -0.3, rnd()), mix(-3.6, 0.75, rnd())]; if (q[0] > -1.5 || q[1] > -1.35 || q[2] < -0.6) return q; }
    };
    const inLiving = () => [mix(-3, 3, rnd()), mix(0.75, 2.9, rnd()), mix(-4.6, 0.75, rnd())];
    return Array.from({ length: count }, (_, i) => {
      const r = i % 20; // fixed mix, so a phone's shorter list has the same balance
      const kind = r < 8 ? 'soil' : r < 16 ? 'entry' : 'indoor';
      const q = { kind, u: rnd(), v: rnd(), size: mix(0.75, 1.3, rnd()), glow: mix(0.6, 0.95, rnd()), a: rnd() * 6.28, b: rnd() * 6.28, c: rnd() * 6.28, speed: mix(0.75, 1.25, rnd()) };
      if (kind === 'soil') {
        do { q.base = [mix(-5.4, 5.4, rnd()), mix(-3.95, -0.6, rnd()), 0]; }
        while (Math.abs(q.base[0]) < D.wall + 0.5 && q.base[1] > D.slabBottom - 0.5);
      } else if (kind === 'entry') {
        q.gap = D.gaps[[0, 1, 0, 2, 1, 0, 2, 1][r - 8]];
        q.slip = (rnd() * 2 - 1) * q.gap.half * 0.7;
        q.from = [clamp(q.gap.x + mix(-2.4, 2.4, rnd()), -5.3, 5.3), mix(-4.05, -3.35, rnd())];
        q.upstairs = r === 9 || r === 13;
        q.room = inBasement(); q.later = inLiving();
        q.phase = ((i - r) / 20 * 0.137 + (r - 8) / 8 + rnd() * 0.04) % 1;
      } else q.base = r < 18 ? inBasement() : inLiving();
      return q;
    });
  }

  const LOOP = 36; // seconds from soil to fading out indoors
  const bend = (a, b, c, t) => (1 - t) * (1 - t) * a + 2 * (1 - t) * t * b + t * t * c;
  function drift(q, t, amount, out) { // slow, irregular wandering, always within `amount`
    const w = q.speed;
    out[0] += amount * (0.62 * Math.sin(t * 0.21 * w + q.a) + 0.38 * Math.sin(t * 0.37 * w + q.b));
    out[1] += amount * (0.62 * Math.sin(t * 0.17 * w + q.b) + 0.38 * Math.sin(t * 0.41 * w + q.c));
    out[2] += amount * (0.62 * Math.sin(t * 0.19 * w + q.c) + 0.38 * Math.sin(t * 0.33 * w + q.a));
  }
  const face = q => D.cut + 0.07 + 0.2 * q.v; // soil particles ride just in front of the cut face

  /* Writes x, y, z, opacity into `out` for particle q at time t (s) and progress p */
  function place(q, t, p, out) {
    if (q.kind === 'soil') {
      out[0] = q.base[0]; out[1] = q.base[1]; out[2] = 0;
      drift(q, t, 0.34, out);
      out[2] = face(q);
      out[3] = smooth((p - 0.4 - 0.13 * q.u) / 0.07) * (0.82 + 0.18 * Math.sin(t * 0.3 + q.c));
      return out;
    }
    if (q.kind === 'indoor') { // builds up as progress runs on
      out[0] = q.base[0]; out[1] = q.base[1]; out[2] = q.base[2];
      drift(q, t, 0.24, out);
      out[3] = smooth((p - 0.7 - 0.18 * q.u) / 0.06);
      return out;
    }
    const f = (t / LOOP + q.phase) % 1;
    const reach = mix(0, 1.06, clamp((p - 0.46) / 0.42, 0, 1)); // how far along its journey anything may be yet
    const x = q.gap.x + q.slip, under = D.slabBottom - 0.12, over = D.slabTop + 0.1;
    if (f < 0.36) {                              // through the soil, drawn towards the opening
      const k = f / 0.36, e = k * k * (1.6 - 0.6 * k);
      out[0] = bend(q.from[0], mix(q.from[0], x, 0.55), x, e);
      out[1] = bend(q.from[1], mix(q.from[1], under, 0.15), under, e);
      out[2] = 0;
      drift(q, t, 0.2 * (1 - smooth((k - 0.45) / 0.5)), out);
      out[1] = Math.min(out[1], under);
      out[2] = face(q);
    } else if (f < 0.46) {                       // through the opening itself
      const k = (f - 0.36) / 0.1;
      out[0] = x; out[1] = mix(under, over, k); out[2] = mix(face(q), D.cut + 0.05, k);
    } else {                                     // indoors, dispersing
      const k = (f - 0.46) / 0.54;
      if (!q.upstairs) {
        const e = 1 - Math.pow(1 - k, 1.7);
        out[0] = bend(x, mix(x, q.room[0], 0.12), q.room[0], e);
        out[1] = bend(over, Math.max(q.room[1], -1.5), q.room[1], e);
        out[2] = bend(D.cut + 0.05, D.cut - 0.25, q.room[2], e);
      } else {                                   // some find the stairwell
        const s = D.stair, m = [[x, over, D.cut + 0.05], [mix(x, s.x, 0.6), -1, -1.2], [s.x, -0.55, s.z], [s.x, 0.8, s.z], q.later];
        const j = Math.min(Math.floor(k * 4), 3), e = smooth(k * 4 - j), A = m[j], B = m[j + 1];
        for (let n = 0; n < 3; n++) out[n] = mix(A[n], B[n], j === 0 || j === 3 ? e : k * 4 - j);
      }
      drift(q, t, 0.22 * (q.upstairs ? smooth((k - 0.86) / 0.14) : smooth(k / 0.5)), out);
    }
    out[3] = smooth(f / 0.07) * smooth((1 - f) / 0.12) * smooth((reach - f) / 0.05);
    return out;
  }

  /* ══════════════ Progress ══════════════ */
  let how = '';      // 'scroll' | 'timed' | 'still'
  let clock = 0;
  let started = false;
  let stage = null;
  const HOLD = 0.8, LENGTH = 12;

  function choose() {
    const roomy = window.innerWidth > 760 && window.innerHeight >= 600;
    const next = reduce.matches ? 'still' : roomy ? 'scroll' : siteMotionPaused() ? 'still' : 'timed';
    if (next !== how) { how = next; root.classList.toggle('is-scrolly', how === 'scroll'); }
    syncReplay();
    if (stage) stage.wake();
  }
  const syncReplay = () => { replayBtn.hidden = !(how === 'timed' && clock >= HOLD + LENGTH); };
  function wanted() {
    if (how === 'still') return 1;
    if (how === 'timed') return clamp((clock - HOLD) / LENGTH, 0, 1);
    const r = track.getBoundingClientRect(), stuck = parseFloat(getComputedStyle(pin).top) || 0;
    return clamp((stuck - r.top) / ((r.height - pin.offsetHeight) * 0.95 || 1), 0, 1);
  }
  replayBtn.addEventListener('click', () => { clock = 0; replayBtn.blur(); syncReplay(); if (stage) stage.wake(); });
  reduce.addEventListener('change', choose);
  window.addEventListener('resize', choose);
  new MutationObserver(choose).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  root.classList.add('is-enhanced');
  choose();

  function fail(err) {
    root.classList.remove('is-enhanced', 'is-ready', 'is-scrolly');
    how = 'failed'; window.removeEventListener('resize', choose);
    if (err) console.warn('Radon visualization unavailable, showing the still version.', err.message || err);
  }

  const loader = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    loader.disconnect();
    const url = p => new URL(p, document.baseURI).href;
    import(url(root.dataset.three))
      .then(T => {
        const gltf = new T.GLTFLoader();
        return Promise.all(['house', 'radoneye'].map(k => gltf.loadAsync(url(root.dataset[k]))))
          .then(files => { stage = createStage(T, ...files.map(f => f.scene)); });
      })
      .catch(fail);
  }, { rootMargin: '700px 0px' });
  loader.observe(root);

  /* ══════════════ Scene ══════════════ */
  function createStage(T, house, detector) {
    const small = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.localClippingEnabled = true;
    renderer.shadowMap.enabled = !small;
    renderer.shadowMap.type = T.PCFShadowMap;
    let ratio = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    viewport.prepend(canvas);

    const scene = new T.Scene(); scene.name = 'RadonScienceScene';
    const camera = new T.PerspectiveCamera(11, 1, 20, 260); // long lens, close to an architect's drawing

    /* Light: soft neutral key, teal fill, peach accent, like the hardware section */
    const key = new T.DirectionalLight(0xfffaf4, 2.1);
    key.position.set(13, 19, 15);
    if (!small) {
      key.castShadow = true;
      key.shadow.mapSize.set(1536, 1536);
      Object.assign(key.shadow.camera, { left: -12, right: 12, top: 11, bottom: -11, near: 4, far: 50 });
      key.shadow.bias = -0.0006; key.shadow.normalBias = 0.05; key.shadow.radius = 5;
    }
    const accent = new T.DirectionalLight(0xf0c9a0, 0.7);
    accent.position.set(-14, 7, 6);
    scene.add(key, accent, new T.HemisphereLight(0xdcebe8, 0x6d6a60, 1.35));

    /* ── House, foundation, soil ── one plane cuts them all; the section faces travel with it */
    const plane = new T.Plane(new T.Vector3(0, 0, -1), 0);
    const groups = {};
    house.traverse(o => { if (o.children.length && o.name) groups[o.name] = o; });
    const sections = ['Section', 'SectionFront'];
    const FOUNDATION = ['BasementWalls', 'ConcreteSlab', 'EntryPathways'];
    house.traverse(o => {
      if (!o.isMesh) return;
      const group = o.parent.name, section = sections.includes(group);
      o.material = o.material.clone();
      o.material.side = T.DoubleSide;
      if (!section) { o.material.clippingPlanes = [plane]; o.material.clipShadows = true; }
      o.castShadow = !small && !section && group !== 'SoilBlock'; o.receiveShadow = !small;
    });
    const model = new T.Group(); model.name = 'HouseGroup'; model.add(house); scene.add(model);
    const windows = []; house.traverse(o => { if (o.isMesh && o.material.name === 'window') windows.push(o); });

    /* ── The real detector model, at its real size: 12 cm tall ── */
    const unit = new T.Group(); unit.name = 'DetectorGroup';
    detector.traverse(o => { if (o.isMesh && ['inner', 'slotwall', 'lens', 'ink'].includes(o.material.name)) o.visible = false; }); // never seen at this size
    detector.traverse(o => { if (o.isMesh) o.castShadow = !small; });
    unit.add(detector); unit.position.set(D.table.x, D.table.top, D.table.z); scene.add(unit);
    const halo = new T.Mesh(new T.TorusGeometry(0.2, 0.012, 8, 48), new T.MeshBasicMaterial({ color: 0xf0c9a0, transparent: true, opacity: 0, depthTest: false }));
    halo.position.set(D.table.x, D.table.top + 0.06, D.table.z); scene.add(halo);

    /* Contact shadow on the page itself */
    const blob = document.createElement('canvas'); blob.width = blob.height = 128;
    { const c = blob.getContext('2d'), g = c.createRadialGradient(64, 64, 20, 64, 64, 64);
      g.addColorStop(0, 'rgba(8,16,18,.55)'); g.addColorStop(0.6, 'rgba(8,16,18,.22)'); g.addColorStop(1, 'rgba(8,16,18,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
    const shadow = new T.Mesh(new T.PlaneGeometry(1, 1), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blob), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; scene.add(shadow);

    /* ── Radon ── a fixed pool of point sprites: small soft core, faint halo, no bloom ── */
    const pool = seedParticles(small ? 70 : 150);
    const data = new Float32Array(pool.length * 4);
    const buffer = new T.BufferAttribute(data, 4);
    const cloud = new T.BufferGeometry();
    cloud.setAttribute('position', new T.BufferAttribute(new Float32Array(pool.length * 3), 3));
    cloud.setAttribute('spot', buffer);
    cloud.setAttribute('look', new T.BufferAttribute(new Float32Array(pool.flatMap(q => [q.size, q.glow])), 2));
    const dust = new T.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { scale: { value: 1 }, tint: { value: new T.Color(0xf3cda4) } },
      vertexShader: `attribute vec4 spot; attribute vec2 look; uniform float scale; varying float a;
        void main(){ a = spot.w * look.y; gl_Position = projectionMatrix * modelViewMatrix * vec4(spot.xyz, 1.0);
          gl_PointSize = a < 0.004 ? 0.0 : scale * look.x; }`,
      fragmentShader: `uniform vec3 tint; varying float a;
        void main(){ float d = length(gl_PointCoord - 0.5) * 2.0;
          float core = 1.0 - smoothstep(0.27, 0.40, d), halo = 0.17 * (1.0 - smoothstep(0.25, 1.0, d));
          float o = a * max(core, halo); if (o < 0.004) discard;
          gl_FragColor = vec4(tint, o);
          #include <colorspace_fragment>
        }`,
    });
    const radon = new T.Points(cloud, dust); radon.name = 'RadonParticles'; radon.frustumCulled = false; radon.renderOrder = 3;
    scene.add(radon);

    /* Two faint guides that show the way in: crack and wall joint */
    const guide = new T.MeshBasicMaterial({ color: 0xbfd6d3, transparent: true, opacity: 0, depthWrite: false });
    [[-2.7, D.gaps[0].x, -0.7, 0], [4.9, D.gaps[1].x, 2.5, 1]].forEach(([from, x, to]) => {
      const z = D.cut + 0.06;
      const curve = new T.CatmullRomCurve3([[from, -3.95, z], [mix(from, x, 0.7), -3.45, z], [x, -2.95, z], [x, -2.4, z], [mix(x, to, 0.35), -1.85, z - 0.1], [to, -1.35, z - 0.35]].map(q => new T.Vector3(...q)));
      scene.add(new T.Mesh(new T.TubeGeometry(curve, 48, 0.013, 6), guide));
    });

    /* ── Annotations ── text by the page, one thin leader each ── */
    const NS = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('class', 'rs-leaders'); tagLayer.appendChild(svg);
    const notes = [
      { id: 'soil', side: 'left', at: [-4.9, -2.2, D.cut] },
      { id: 'openings', side: 'right', at: [D.gaps[1].x, -2.55, D.cut] },
      { id: 'indoor', side: 'right', at: [3.0, -1.2, D.cut] },
      { id: 'detector', side: 'left', at: [D.table.x, D.table.top + 0.08, D.table.z] },
    ].map(n => {
      const dt = $(`[data-rs="${n.id}"]`);
      const el = document.createElement('div'); el.className = `rs-note rs-note-${n.side}`;
      const title = document.createElement('strong'); title.textContent = dt.textContent;
      const text = document.createElement('span'); text.textContent = dt.nextElementSibling.dataset.short;
      el.append(title, text); tagLayer.appendChild(el);
      const line = document.createElementNS(NS, 'polyline'), dot = document.createElementNS(NS, 'circle');
      dot.setAttribute('r', n.id === 'detector' ? 0 : 2.5); svg.append(line, dot);
      return { ...n, el, line, dot, w: 0, h: 0 };
    });

    /* ── State ── */
    const now = {}, spot = [0, 0, 0, 0], v = new T.Vector3();
    let shown = wanted(), time = 40;
    let width = 0, height = 0, tall = false;
    let visible = false, frame = 0, last = 0, slow = 0, dirty = true;
    const YAW = 30 * DEG;
    const VIEW = { // what must fit, in metres, and where the camera looks
      wide: { open: { w: 21, h: 13.2, y: 2.2, pitch: 17 }, cut: { w: 21, h: 13.9, y: 0.85, pitch: 18 } },
      tall: { open: { w: 17.2, h: 15, y: 2.2, pitch: 17 }, cut: { w: 16.8, h: 16.2, y: 0.95, pitch: 18 } },
    };
    const calm = () => reduce.matches || siteMotionPaused();

    function step(dt) {
      let busy = false;
      if (how === 'timed' && started && clock < HOLD + LENGTH) {
        clock = Math.min(clock + dt, HOLD + LENGTH); busy = true;
        if (clock === HOLD + LENGTH) syncReplay();
      }
      const goal = wanted();
      if (how === 'scroll') {
        shown += (goal - shown) * (1 - Math.exp(-dt * 8));
        if (Math.abs(goal - shown) < 0.0004) shown = goal; else busy = true;
      } else shown = goal;
      const p = shown;
      pose(p, now);

      /* reveal the ground, then cut */
      const deep = mix(0.075, 1, now.soil);
      groups.SoilBlock.scale.y = deep; sections.forEach(n => { groups[n].position.z = now.cut - 0.004; });
      plane.constant = now.cut;
      FOUNDATION.forEach(n => { groups[n].visible = now.soil > 0.8; });
      groups.SectionFront.visible = now.cut < D.soilZ && now.cut >= 5.4;
      groups.Section.visible = now.cut < 5.4;
      groups.EntryPathways.visible = now.soil > 0.8;
      shadow.position.set(0, D.soilBottom * deep - 0.02, (now.cut > D.soilZ ? 0 : (now.cut - D.soilZ) / 2));
      shadow.scale.set(17, Math.min(now.cut, D.soilZ) + D.soilZ + 4.5, 1);
      unit.visible = now.cut < 5; halo.visible = now.notes.detector > 0.01 || how === 'still';
      halo.material.opacity = 0.85 * (how === 'still' ? 1 : now.notes.detector);

      /* particles */
      const active = p > 0.4;
      if (active && !calm()) { time += dt; busy = true; }
      radon.visible = active;
      if (active) {
        for (let i = 0; i < pool.length; i++) { place(pool[i], time, p, spot); data.set(spot, i * 4); }
        buffer.needsUpdate = true;
      }
      guide.opacity = 0.42 * now.paths;

      /* camera: same angle throughout, a small reframing as the ground appears */
      const V = VIEW[tall ? 'tall' : 'wide'], k = now.camera, half = Math.tan(camera.fov * DEG / 2);
      const midZ = (Math.min(now.cut, D.soilZ) - D.soilZ) / 2 * 0.7; // stay centred on what is left as the front half goes
      const front = k * smooth((now.cut - D.cut) / 5); // the uncut block reaches lower in frame
      const h = mix(V.open.h, V.cut.h, k) + 1.9 * front, w = mix(V.open.w, V.cut.w, k), y = mix(V.open.y, V.cut.y, k) - 0.35 * front, pitch = mix(V.open.pitch, V.cut.pitch, k) * DEG;
      const dist = Math.max(h / 2 / half, w / 2 / (half * camera.aspect));
      camera.position.set(Math.sin(YAW) * Math.cos(pitch) * dist, y + Math.sin(pitch) * dist, midZ + Math.cos(YAW) * Math.cos(pitch) * dist);
      camera.lookAt(0, y, midZ);

      camera.updateMatrixWorld();
      halo.quaternion.copy(camera.quaternion);
      dust.uniforms.scale.value = Math.max(height / (2 * half * dist) * 0.25, small ? 8 : 9.5) * ratio;
      placeNotes();
      return busy;
    }

    const project = (x, y, z) => { v.set(x, y, z).project(camera); return [(v.x + 1) / 2 * width, (1 - v.y) / 2 * height]; };
    function placeNotes() {
      const all = how === 'still';
      const leftEdge = project(-D.soilX, -1, D.cut)[0], rightEdge = project(D.soilX, -1, -D.soilZ)[0];
      notes.forEach(n => {
        const o = all ? 1 : now.notes[n.id];
        const vis = o > 0.01 ? 'visible' : 'hidden';
        n.el.style.opacity = o.toFixed(3); n.el.style.visibility = vis;
        n.line.style.opacity = n.dot.style.opacity = o.toFixed(3); n.line.style.visibility = n.dot.style.visibility = vis;
        if (o <= 0.01) return;
        const [ax, ay] = project(...n.at);
        let x, y, ex, ey;
        if (tall) { // phones: titles above and below the model
          const top = n.id === 'indoor' || n.id === 'detector';
          x = n.side === 'left' ? 4 : width - n.w - 4;
          y = top ? 6 : height - n.h - 8;
          ex = clamp(ax, x + 6, x + n.w - 6); ey = top ? y + n.h + 3 : y - 3;
          n.line.setAttribute('points', `${ex},${ey} ${ax.toFixed(1)},${ay.toFixed(1)}`);
        } else {
          const gap = 22;
          x = n.side === 'left' ? Math.max(leftEdge - gap - n.w, 0) : Math.min(rightEdge + gap, width - n.w);
          const want = { soil: ay - 10, openings: ay - 6, indoor: ay - n.h - 26, detector: ay - n.h - 34 }[n.id];
          y = clamp(want, 0, height - n.h - 6);
          ex = n.side === 'left' ? x + n.w + 8 : x - 8; ey = y + 10;
          const kx = n.side === 'left' ? ex + 14 : ex - 14;
          n.line.setAttribute('points', `${ex.toFixed(1)},${ey.toFixed(1)} ${kx.toFixed(1)},${ey.toFixed(1)} ${ax.toFixed(1)},${ay.toFixed(1)}`);
        }
        n.dot.setAttribute('cx', ax.toFixed(1)); n.dot.setAttribute('cy', ay.toFixed(1));
        n.el.style.transform = `translate(${x.toFixed(1)}px, ${(y + (1 - o) * 6).toFixed(1)}px)`;
      });
    }

    function tick(stamp) {
      frame = 0;
      if (!visible || document.hidden) return;
      const raw = (stamp - last) / 1000;
      const dt = last ? Math.min(raw, 0.05) : 0.016;
      last = stamp;
      const busy = step(dt);
      renderer.render(scene, camera);
      if (raw > 0.045 && raw < 0.5) slow++; else slow = Math.max(slow - 1, 0);
      if (slow > 24 && ratio > 0.75) { // struggling device: trade sharpness for smoothness
        slow = 0; ratio = Math.max(ratio * 0.7, 0.75); key.castShadow = false; resize();
      }
      if (busy || dirty) { dirty = false; frame = requestAnimationFrame(tick); } else last = 0;
    }
    function wake() {
      dirty = true;
      if (!frame && visible && !document.hidden) { last = 0; frame = requestAnimationFrame(tick); }
    }
    function resize() {
      width = viewport.clientWidth; height = viewport.clientHeight;
      if (!width || !height) return;
      renderer.setPixelRatio(ratio);
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.updateProjectionMatrix();
      tall = camera.aspect < 1.25 && width < 900;
      root.classList.toggle('is-tall', tall);
      root.classList.toggle('is-compact', !tall && (width < 1000 || height < 420));
      notes.forEach(n => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; });
      wake();
    }

    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); visible = false; watch.disconnect(); fail(new Error('graphics context lost')); });
    const watch = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }, { rootMargin: '60px 0px' });
    const begin = new IntersectionObserver(([e]) => { if (e.intersectionRatio >= 0.55) { started = true; begin.disconnect(); wake(); } }, { threshold: [0.55] });
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('scroll', () => { if (visible && how === 'scroll') wake(); }, { passive: true });
    new ResizeObserver(() => { if (viewport.clientWidth !== width || viewport.clientHeight !== height) resize(); }).observe(viewport);
    if (document.fonts) document.fonts.ready.then(() => { notes.forEach(n => { n.w = n.el.offsetWidth; n.h = n.el.offsetHeight; }); wake(); });

    resize();
    step(0);
    renderer.compileAsync(scene, camera).then(() => {
      renderer.render(scene, camera);
      root.classList.add('is-ready');
      watch.observe(viewport);
      begin.observe(viewport);
    }).catch(fail);
    return { wake };
  }
})();
