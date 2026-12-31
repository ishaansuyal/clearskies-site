/* ── hardware-showcase.js ── "Inside ClearSkies": one scene, one continuous teardown. ──
   Everything is a function of a single progress value, 0 (assembled) to 1 (taken apart):
     large screens   progress follows the scroll position, forwards and backwards
     small screens   it plays once when the section is in view, with a Replay button
     reduced motion  it is simply 1: the finished exploded view, standing still
   Three.js and the models load only when the section comes near the screen. If anything
   fails, the still image and the written description stay in place.
   Nothing here reads live data. Units: 1 scene unit = 100 mm, everything to one scale. */
(() => {
  const root = document.getElementById('technology');
  if (!root || !('IntersectionObserver' in window) || !window.WebGLRenderingContext) return;

  const $ = s => root.querySelector(s);
  const track = $('.hw-track');
  const pin = $('.hw-pin');
  const viewport = $('.hw-viewport');
  const tagLayer = $('.hw-tags');
  const replayBtn = $('.hw-replay');
  const hint = $('.hw-hint');
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const siteMotionPaused = () => document.documentElement.classList.contains('motion-paused');
  const DEG = Math.PI / 180;
  const clamp = (n, a, b) => Math.min(Math.max(n, a), b);
  const mix = (a, b, k) => a + (b - a) * k;

  /* ══════════════ Choreography ══════════════
     during(a, b) eases from 0 to 1 while progress runs from a to b. Intervals overlap on
     purpose. Offsets are measured from the assembled position. */
  const LAYOUT = {
    wide: {
      stackX: 0, shellX: -1.22, shellY: -0.055,
      esp0: [0.98, 0.095, 0.16], esp1: [1.74, 1, 0.2],
      open: { w: 2.7, h: 1.62, x: 0, y: 0.57, pitch: 22 },
      apart: { w: 4.3, h: 2.74, x: 0.2, y: 1.13, pitch: 18 },
    },
    tall: {
      stackX: 0.14, shellX: -0.63, shellY: 0.78,
      esp0: [-0.76, 0.095, 0.26], esp1: [-0.63, 0.42, 0.3],
      open: { w: 2.0, h: 1.7, x: -0.12, y: 0.57, pitch: 22 },
      apart: { w: 2.28, h: 2.62, x: 0.05, y: 1.02, pitch: 16 },
    },
  };
  function pose(p, L, out) {
    const during = (a, b) => { const t = clamp((p - a) / (b - a), 0, 1); return t * t * t * (t * (t * 6 - 15) + 10); };
    const x = L.stackX * during(0.3, 0.52);
    // 1. the cap comes off first and stays ahead of the shell as both rise
    out.cap = [x, 1.14 * during(0.09, 0.33) - 0.12 * during(0.52, 0.74), 0];
    // 2. the shell slides straight up past the chamber, then across, then down beside it
    const aside = during(0.31, 0.53);
    out.shell = [L.shellX * aside, 0.985 * during(0.12, 0.35) + (L.shellY - 0.985) * during(0.44, 0.62), 0];
    // 3. chamber, probes and board separate along the same axis
    out.cylinder = [x, 0.84 * during(0.43, 0.74), 0];
    out.probes = [x, 0.42 * during(0.43, 0.72), 0];
    out.board = [x, 0.22 * during(0.45, 0.7), 0];
    out.base = [x, 0, 0];
    // 4. the gateway, which was never part of the detector, is picked up beside it
    const lift = during(0.6, 0.86);
    out.esp = L.esp0.map((n, i) => mix(n, L.esp1[i], lift));
    out.espTilt = 58 * DEG * lift;
    out.shade = 1 - during(0.13, 0.24);
    out.sway = 1 - during(0.08, 0.3);
    const cam = during(0.06, 0.36);
    for (const k in L.open) out.view[k] = mix(L.open[k], L.apart[k], cam);
    out.notes = [during(0.58, 0.74), during(0.62, 0.78), during(0.78, 0.92)];
    out.waves = during(0.84, 0.94);
    return out;
  }
  const NOTES = [ // part, side its label sits on
    { id: 'chamber', side: 'right' },
    { id: 'electronics', side: 'right' },
    { id: 'esp', side: 'below' },
  ];

  /* ══════════════ Progress ══════════════ */
  let how = '';      // 'scroll' | 'timed' | 'still'
  let clock = 0;     // seconds into the timed version
  let started = false;
  let stage = null;
  const HOLD = 0.9, LENGTH = 8;

  function choose() {
    const roomy = window.innerWidth > 760 && window.innerHeight >= 600;
    const next = reduce.matches ? 'still' : roomy ? 'scroll' : siteMotionPaused() ? 'still' : 'timed';
    if (next !== how) {
      how = next;
      root.classList.toggle('is-scrolly', how === 'scroll');
      hint.textContent = how === 'scroll' ? 'Scroll to open. Drag to turn.' : 'Drag to turn.';
    }
    syncReplay();
    if (stage) stage.wake();
  }
  const syncReplay = () => { replayBtn.hidden = !(how === 'timed' && clock >= HOLD + LENGTH); };
  function wanted() {
    if (how === 'still') return 1;
    if (how === 'timed') return clamp((clock - HOLD) / LENGTH, 0, 1);
    const r = track.getBoundingClientRect(), stuck = parseFloat(getComputedStyle(pin).top) || 0;
    return clamp((stuck - r.top) / ((r.height - pin.offsetHeight) * 0.94 || 1), 0, 1);
  }
  replayBtn.addEventListener('click', () => { clock = 0; syncReplay(); viewport.focus({ preventScroll: true }); if (stage) stage.wake(); });
  reduce.addEventListener('change', choose);
  window.addEventListener('resize', choose);
  new MutationObserver(choose).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  root.classList.add('is-enhanced');
  choose();

  function fail(err) {
    root.classList.remove('is-enhanced', 'is-ready', 'is-scrolly');
    how = 'failed'; window.removeEventListener('resize', choose);
    if (err) console.warn('Hardware showcase unavailable, showing the still version.', err.message || err);
  }

  const loader = new IntersectionObserver(entries => {
    if (!entries.some(e => e.isIntersecting)) return;
    loader.disconnect();
    const url = p => new URL(p, document.baseURI).href;
    import(url(root.dataset.three))
      .then(T => {
        const gltf = new T.GLTFLoader();
        return Promise.all(['radoneye', 'internals', 'esp32'].map(k => gltf.loadAsync(url(root.dataset[k]))))
          .then(files => { stage = createStage(T, ...files.map(f => f.scene)); });
      })
      .catch(fail);
  }, { rootMargin: '900px 0px' });
  loader.observe(root);

  /* ══════════════ Scene ══════════════ */
  function createStage(T, detector, internals, board32) {
    const small = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.shadowMap.enabled = !small;
    renderer.shadowMap.type = T.PCFShadowMap;
    let ratio = Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2);
    const canvas = renderer.domElement;
    canvas.setAttribute('aria-hidden', 'true');
    viewport.prepend(canvas);

    const scene = new T.Scene();
    const camera = new T.PerspectiveCamera(13, 1, 2, 80); // long lens: keeps the cylinder upright

    /* Light: neutral key, peach accent, teal fill, and a small painted room for reflections */
    const key = new T.DirectionalLight(0xfffaf4, 2.3);
    key.position.set(-2.6, 5.2, 4);
    if (!small) {
      key.castShadow = true;
      key.shadow.mapSize.set(1536, 1536);
      Object.assign(key.shadow.camera, { left: -2.6, right: 2.6, top: 2.4, bottom: -2, near: 1, far: 13 });
      key.shadow.bias = -0.0004;
      key.shadow.normalBias = 0.007;
      key.shadow.radius = 4;
    }
    const accent = new T.DirectionalLight(0xf0c9a0, 1.5);
    accent.position.set(3.6, 1.8, -1.6);
    scene.add(key, accent, new T.HemisphereLight(0xd8e8e5, 0x5a6664, 1));
    scene.environment = paintEnvironment(0x4a6663, 1);
    const steelStudio = paintEnvironment(0xa3a8a6, 1.25); // brushed steel needs neutral surroundings to look silver
    scene.environmentIntensity = 0.62;

    function paintEnvironment(wall, gain) {
      const room = new T.Scene();
      const lamp = (color, power, x, y, z, w, h) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(color).multiplyScalar(power * gain), side: T.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
      };
      room.add(new T.Mesh(new T.SphereGeometry(10, 24, 12), new T.MeshBasicMaterial({ color: wall, side: T.BackSide })));
      lamp(0xffffff, 5, -4, 6, 4, 6, 4);
      lamp(0xffffff, 2.2, 2, 2.4, 8, 6, 5);
      lamp(0xffffff, 3.5, -6.5, 1, 4, 1.6, 7);
      lamp(0xf0c9a0, 4, 7, 2, -1, 2, 6);
      lamp(0x9fd0c8, 2, -7, 0, -2, 3, 5);
      const pmrem = new T.PMREMGenerator(renderer);
      const tex = pmrem.fromScene(room, 0.04).texture;
      pmrem.dispose();
      room.traverse(o => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
      return tex;
    }

    /* ── HardwareAssembly ── named, independently movable groups, created once */
    const assembly = new T.Group(); assembly.name = 'HardwareAssembly'; scene.add(assembly);
    const nodes = {};
    [detector, internals].forEach(file => file.traverse(o => { if (o.children.length && o.name) nodes[o.name] = o; }));
    function movable(name, children) {
      const holder = new T.Group(); holder.name = name;
      const scaled = new T.Group(); scaled.scale.setScalar(10); // metres to scene units
      children.forEach(c => scaled.add(c));
      holder.add(scaled); assembly.add(holder);
      return holder;
    }
    const parts = {
      base: movable('BaseAssembly', [nodes.BaseAssembly]),
      board: movable('SignalProcessingPCB', [nodes.SignalProcessingPCB]),
      probes: movable('IonizationChamber.Probes', [nodes.EndCap, nodes.GuardRing, nodes.MainElectrode, nodes.AuxiliaryProbe]),
      cylinder: movable('IonizationChamber.MetallicCylinder', [nodes.MetallicCylinder]),
      shell: movable('OuterShell', [nodes.OuterShell, nodes.ShellShade]),
      cap: movable('TopCap', [nodes.TopCap, nodes.OLEDDisplay, nodes.LEDIndicator]),
    };
    board32.rotation.y = Math.PI;
    const espTilt = new T.Group(); espTilt.add(board32); board32.scale.setScalar(10);
    parts.esp = new T.Group(); parts.esp.name = 'ESP32Gateway'; parts.esp.add(espTilt); assembly.add(parts.esp);

    let shade = null;
    nodes.ShellShade.traverse(o => { if (o.isMesh) shade = o; });
    shade.material = shade.material.clone(); shade.material.transparent = true;
    assembly.traverse(o => {
      if (!o.isMesh) return;
      o.castShadow = !small && o !== shade; o.receiveShadow = !small;
      if (['cap', 'side', 'mesh', 'rod'].includes(o.material.name)) { o.material.envMap = steelStudio; o.material.envMapIntensity = 1.05; }
      if (o.material.alphaTest) { // perforated steel: smooth hole edges, crisp when seen at an angle
        o.material.alphaToCoverage = true;
        o.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
      }
    });

    /* Soft painted contact shadows: under the stack, the shell and the gateway */
    const blob = document.createElement('canvas'); blob.width = blob.height = 128;
    { const c = blob.getContext('2d'), g = c.createRadialGradient(64, 64, 4, 64, 64, 64);
      g.addColorStop(0, 'rgba(8,16,18,.62)'); g.addColorStop(0.45, 'rgba(8,16,18,.3)'); g.addColorStop(1, 'rgba(8,16,18,0)');
      c.fillStyle = g; c.fillRect(0, 0, 128, 128); }
    const blobTex = new T.CanvasTexture(blob), ground = new T.PlaneGeometry(1, 1);
    const shadows = [['base', 1.2, 1], ['shell', 1.15, 0.95], ['esp', 0.8, 0.7]].map(([id, size, strength]) => {
      const m = new T.Mesh(ground, new T.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.scale.setScalar(size); scene.add(m);
      return { id, m, strength };
    });

    /* WirelessTransmissionEffect: three quiet arcs off the ESP32's antenna */
    const waves = new T.Group(); waves.name = 'WirelessTransmissionEffect'; scene.add(waves);
    [0.07, 0.115, 0.16].forEach(r => {
      const w = new T.Mesh(new T.TorusGeometry(r, 0.0055, 6, 24, 1.5), new T.MeshBasicMaterial({ color: 0xa9d8cf, transparent: true, opacity: 0 }));
      w.rotation.z = -0.75; waves.add(w);
    });
    waves.rotation.z = 0.6;

    /* ComponentAnnotations: text drawn by the page, wording taken from the description list */
    const notes = NOTES.map(n => {
      const dt = $(`[data-hw-part="${n.id}"]`);
      const el = document.createElement('div');
      el.className = `hw-note hw-note-${n.side}`;
      const title = document.createElement('strong'); title.textContent = dt.dataset.short || dt.textContent;
      const text = document.createElement('span'); text.textContent = dt.nextElementSibling.dataset.short || dt.nextElementSibling.textContent;
      el.append(title, text);
      tagLayer.appendChild(el);
      return { ...n, el, w: 0 };
    });

    /* ── State ── */
    const now = { view: {} };
    const orbit = { yaw: 0, pitch: 0, zoom: 1, spin: 0 };
    let shown = wanted(), swayClock = 0, waveClock = 0;
    let width = 0, height = 0, L = LAYOUT.wide;
    let visible = false, frame = 0, last = 0, slow = 0, dirty = true;
    const v = new T.Vector3();
    const calm = () => reduce.matches || siteMotionPaused();

    function step(dt) {
      let busy = false;
      if (how === 'timed' && started && clock < HOLD + LENGTH) {
        clock = Math.min(clock + dt, HOLD + LENGTH); busy = true;
        if (clock === HOLD + LENGTH) syncReplay();
      }
      const goal = wanted();
      if (how === 'scroll') { // glide towards the scroll position instead of snapping to each wheel tick
        shown += (goal - shown) * (1 - Math.exp(-dt * 8));
        if (Math.abs(goal - shown) < 0.0004) shown = goal; else busy = true;
      } else shown = goal;

      pose(shown, L, now);
      for (const id in parts) parts[id].position.fromArray(now[id]);

      if (Math.abs(orbit.spin) > 0.01 && !pointers.size) { orbit.yaw += orbit.spin * dt; orbit.spin *= Math.exp(-dt * 5); busy = true; }
      if (now.sway > 0 && !calm()) { swayClock += dt; busy = true; }
      const yaw = orbit.yaw + 0.42 * Math.sin(swayClock * Math.PI * 2 / 40) * now.sway;
      for (const id in parts) parts[id].rotation.y = yaw + (id === 'esp' ? 0.3 : 0);
      espTilt.rotation.x = now.espTilt;
      shade.visible = now.shade > 0.01; shade.material.opacity = now.shade;

      for (const s of shadows) {
        const [x, y, z] = now[s.id], up = Math.max(0, y - (s.id === 'esp' ? 0.095 : 0));
        s.m.position.set(x, 0.001 + (s.id === 'esp' ? 0.001 : 0), z);
        s.m.material.opacity = s.strength * Math.exp(-up * (s.id === 'esp' ? 0.9 : 3.2));
        s.m.visible = !(s.id === 'shell' && Math.abs(x) < 0.05);
      }

      waves.visible = now.waves > 0.01;
      if (waves.visible) {
        const sending = !calm() && waveClock < 13; // four soft pulses, then it rests
        if (sending) { waveClock += dt; busy = true; }
        waves.position.set(now.esp[0] + 0.25, now.esp[1] + 0.13, now.esp[2] + 0.02);
        waves.children.forEach((w, i) => {
          const t = clamp((waveClock % 3.25) / 1.5 - i * 0.18, 0, 1);
          w.material.opacity = now.waves * (0.38 + (sending ? 0.5 * Math.sin(Math.PI * t) : 0));
        });
      } else waveClock = 0;

      const V = now.view, half = Math.tan(camera.fov * DEG / 2);
      const pitch = clamp(V.pitch * DEG + orbit.pitch, 3 * DEG, 65 * DEG);
      const dist = (Math.max(V.h / 2 / half, V.w / 2 / (half * camera.aspect)) + 0.4) / orbit.zoom;
      camera.position.set(V.x, V.y + Math.sin(pitch) * dist, Math.cos(pitch) * dist);
      camera.lookAt(V.x, V.y, 0);
      camera.updateMatrixWorld();
      placeNotes();
      return busy;
    }

    function placeNotes() {
      notes.forEach((n, i) => {
        const o = now.notes[i];
        n.el.style.opacity = o.toFixed(3);
        n.el.style.visibility = o > 0.01 ? 'visible' : 'hidden';
        if (o <= 0.01) return;
        if (n.id === 'chamber') v.set(now.cylinder[0] + 0.31, now.cylinder[1] + 0.62, 0);
        else if (n.id === 'electronics') v.set(now.board[0] + 0.315, now.board[1] + 0.15, 0);
        else v.set(now.esp[0], now.esp[1] - 0.2, now.esp[2]);
        v.project(camera);
        const x = (v.x + 1) / 2 * width, y = (1 - v.y) / 2 * height, drift = (1 - o) * 8;
        const left = n.side === 'right' ? x + 4 : clamp(x - n.w / 2, 0, width - n.w);
        const top = n.side === 'right' ? y - 10 + drift : y + 2 + drift;
        n.el.style.transform = `translate(${left.toFixed(1)}px, ${top.toFixed(1)}px)`;
      });
    }

    function tick(time) {
      frame = 0;
      if (!visible || document.hidden) return;
      const raw = (time - last) / 1000;
      const dt = last ? Math.min(raw, 0.05) : 0.016;
      last = time;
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
      L = camera.aspect < 1.1 ? LAYOUT.tall : LAYOUT.wide;
      const compact = L === LAYOUT.wide && (width < 1000 || height < 470); // titles only
      root.classList.toggle('is-tall', L === LAYOUT.tall);
      root.classList.toggle('is-compact', compact);
      notes.forEach(n => { n.w = n.el.offsetWidth; });
      if (L === LAYOUT.wide) { // stand the gateway just far enough away for the labels between
        const perPixel = L.apart.h * 1.03 / height;
        const x = clamp(0.35 + (Math.max(notes[0].w, notes[1].w) + notes[2].w / 2 + 14) * perPixel, 1.55, 3);
        const right = x + Math.max(0.42, notes[2].w / 2 * perPixel);
        L = { ...L, esp1: [x, L.esp1[1], L.esp1[2]], apart: { ...L.apart, w: right + 1.68 + 0.1, x: (right - 1.68) / 2 } };
      }
      wake();
    }

    /* ── Exploring ── sideways drag turns the hardware; vertical swipes and the wheel still scroll */
    const pointers = new Map();
    let moved = 0, pinch = 0;
    canvas.addEventListener('pointerdown', e => {
      if (e.button) return;
      pointers.set(e.pointerId, [e.clientX, e.clientY]);
      canvas.setPointerCapture(e.pointerId);
      moved = 0; pinch = 0; orbit.spin = 0;
      if (e.pointerType === 'mouse') canvas.classList.add('is-dragging');
    });
    canvas.addEventListener('pointermove', e => {
      const p = pointers.get(e.pointerId);
      if (!p) return;
      const dx = e.clientX - p[0], dy = e.clientY - p[1];
      p[0] = e.clientX; p[1] = e.clientY;
      moved += Math.abs(dx) + Math.abs(dy);
      if (pointers.size === 2) {
        const [a, b] = [...pointers.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]);
        if (pinch) orbit.zoom = clamp(orbit.zoom * d / pinch, 0.85, 1.7);
        pinch = d; wake(); return;
      }
      if (moved < 4) return;
      orbit.yaw += dx * 0.009; orbit.spin = clamp(dx * 0.36, -2.5, 2.5);
      orbit.pitch = clamp(orbit.pitch + dy * 0.004, -0.3, 0.75);
      wake();
    });
    const release = e => { pointers.delete(e.pointerId); canvas.classList.remove('is-dragging'); if (reduce.matches) orbit.spin = 0; wake(); };
    canvas.addEventListener('pointerup', release);
    canvas.addEventListener('pointercancel', release);
    canvas.addEventListener('wheel', e => { // only a trackpad pinch or Ctrl + wheel zooms
      if (!e.ctrlKey) return;
      e.preventDefault();
      orbit.zoom = clamp(orbit.zoom * Math.exp(-e.deltaY * 0.006), 0.85, 1.7);
      wake();
    }, { passive: false });
    viewport.addEventListener('keydown', e => { // left and right turn, plus and minus zoom; up and down are left to the page
      const k = { ArrowLeft: [-0.2, 1], ArrowRight: [0.2, 1], '+': [0, 1.1], '=': [0, 1.1], '-': [0, 1 / 1.1] }[e.key];
      if (!k || e.ctrlKey || e.metaKey || e.altKey) return;
      e.preventDefault();
      orbit.yaw += k[0]; orbit.zoom = clamp(orbit.zoom * k[1], 0.85, 1.7);
      wake();
    });

    canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); visible = false; watch.disconnect(); fail(new Error('graphics context lost')); });
    const watch = new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }, { rootMargin: '60px 0px' });
    const begin = new IntersectionObserver(([e]) => { if (e.intersectionRatio >= 0.55) { started = true; begin.disconnect(); wake(); } }, { threshold: [0.55] });
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('scroll', () => { if (visible && how === 'scroll') wake(); }, { passive: true });
    new ResizeObserver(() => { if (viewport.clientWidth !== width || viewport.clientHeight !== height) resize(); }).observe(viewport);
    if (document.fonts) document.fonts.ready.then(() => { notes.forEach(n => { n.w = n.el.offsetWidth; }); wake(); });

    resize();
    step(0); // settle the opening pose, compile in the background, and draw before showing anything
    renderer.compileAsync(scene, camera).then(() => {
      renderer.render(scene, camera);
      root.classList.add('is-ready');
      watch.observe(viewport);
      begin.observe(viewport);
    }).catch(fail);
    return { wake };
  }
})();
