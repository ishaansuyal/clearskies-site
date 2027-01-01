/* ── sensor-spin.js ── The assembled RadonEye RD200, turning slowly. Decoration only, no controls. ──
   Same model, Three.js file and lighting as hardware-showcase.js. Draws only while on screen.
   Reduced motion, or the footer's "Pause background motion", holds it still at an angle. */
(() => {
  const box = document.querySelector('.fm-model');
  if (!box) return;
  const SECONDS = 38; // one full turn
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduce.matches || document.documentElement.classList.contains('motion-paused');
  const url = p => new URL(p, document.baseURI).href;

  function photo(err) {
    if (err) console.warn('3D sensor unavailable, showing a photo.', err.message || err);
    const img = new Image();
    img.src = box.dataset.fallback; img.alt = box.getAttribute('aria-label');
    box.replaceChildren(img);
  }
  if (!window.WebGLRenderingContext) { photo(); return; }

  import(url(box.dataset.three)).then(async T => {
    const { scene: unit } = await new T.GLTFLoader().loadAsync(url(box.dataset.model));
    const small = window.matchMedia('(max-width: 760px), (pointer: coarse)').matches;
    const renderer = new T.WebGLRenderer({ alpha: true, antialias: true, powerPreference: 'low-power' });
    renderer.toneMapping = T.NeutralToneMapping;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.75 : 2));
    renderer.domElement.setAttribute('aria-hidden', 'true');

    const scene = new T.Scene(), camera = new T.PerspectiveCamera(13, 1, 2, 80);
    const key = new T.DirectionalLight(0xfffaf4, 2.3), accent = new T.DirectionalLight(0xf0c9a0, 1.5);
    key.position.set(-2.6, 5.2, 4); accent.position.set(3.6, 1.8, -1.6);
    scene.add(key, accent, new T.HemisphereLight(0xd8e8e5, 0x5a6664, 1));
    const studio = (wall, gain) => { // a small painted room for reflections
      const room = new T.Scene();
      room.add(new T.Mesh(new T.SphereGeometry(10, 24, 12), new T.MeshBasicMaterial({ color: wall, side: T.BackSide })));
      [[0xffffff, 5, -4, 6, 4, 6, 4], [0xffffff, 2.2, 2, 2.4, 8, 6, 5], [0xffffff, 3.5, -6.5, 1, 4, 1.6, 7], [0xf0c9a0, 4, 7, 2, -1, 2, 6], [0x9fd0c8, 2, -7, 0, -2, 3, 5]].forEach(([c, p, x, y, z, w, h]) => {
        const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c).multiplyScalar(p * gain), side: T.DoubleSide }));
        m.position.set(x, y, z); m.lookAt(0, 0, 0); room.add(m);
      });
      const pm = new T.PMREMGenerator(renderer), tex = pm.fromScene(room, 0.04).texture;
      pm.dispose();
      return tex;
    };
    scene.environment = studio(0x4a6663, 1); scene.environmentIntensity = 0.62;
    const steel = studio(0xa3a8a6, 1.25);
    unit.traverse(o => {
      if (!o.isMesh) return;
      if (['cap', 'side', 'mesh', 'rod'].includes(o.material.name)) { o.material.envMap = steel; o.material.envMapIntensity = 1.05; }
      if (o.material.alphaTest) { o.material.alphaToCoverage = true; o.material.map.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy()); }
    });
    unit.scale.setScalar(10); // metres to scene units: 1.2 tall, standing on y = 0
    const turn = new T.Group(); turn.add(unit); scene.add(turn);

    const blob = document.createElement('canvas'); blob.width = blob.height = 128;
    const c = blob.getContext('2d'), g = c.createRadialGradient(64, 64, 10, 64, 64, 64);
    g.addColorStop(0, 'rgba(8,16,18,.6)'); g.addColorStop(0.55, 'rgba(8,16,18,.25)'); g.addColorStop(1, 'rgba(8,16,18,0)');
    c.fillStyle = g; c.fillRect(0, 0, 128, 128);
    const shadow = new T.Mesh(new T.PlaneGeometry(1.5, 1.5), new T.MeshBasicMaterial({ map: new T.CanvasTexture(blob), transparent: true, depthWrite: false }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.005; scene.add(shadow);

    let angle = -0.6, last = 0, frame = 0, visible = false;
    const draw = () => { turn.rotation.y = angle; renderer.render(scene, camera); };
    function tick(now) {
      frame = 0;
      if (!visible || document.hidden) return;
      if (last) angle += Math.min((now - last) / 1000, 0.1) * 2 * Math.PI / SECONDS;
      last = now; draw();
      frame = requestAnimationFrame(tick);
    }
    function wake() {
      last = 0;
      if (still()) { cancelAnimationFrame(frame); frame = 0; draw(); } else if (!frame && visible && !document.hidden) frame = requestAnimationFrame(tick);
    }
    function resize() {
      const w = box.clientWidth, h = box.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      const d = 1.75 / 2 / Math.tan(13 * Math.PI / 360) / Math.min(1, camera.aspect * 1.1), pitch = 0.33;
      camera.position.set(0, 0.58 + Math.sin(pitch) * d, Math.cos(pitch) * d);
      camera.lookAt(0, 0.58, 0); camera.updateProjectionMatrix(); draw();
    }
    renderer.domElement.addEventListener('webglcontextlost', e => { e.preventDefault(); visible = false; photo(new Error('graphics context lost')); });
    box.replaceChildren(renderer.domElement);
    resize();
    box.classList.add('is-ready');
    new ResizeObserver(resize).observe(box);
    new IntersectionObserver(([e]) => { visible = e.isIntersecting; wake(); }).observe(box);
    document.addEventListener('visibilitychange', wake);
    reduce.addEventListener('change', wake);
    new MutationObserver(wake).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
  }).catch(photo);
})();
