/* ── Mobile nav ── */
const toggle = document.querySelector('.nav-toggle');
const navLinks = document.querySelector('.nav-links');
if (toggle && navLinks) {
  const setMenu = open => {
    toggle.classList.toggle('open', open);
    navLinks.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
  };
  navLinks.id = navLinks.id || 'nav-links';
  toggle.setAttribute('aria-controls', navLinks.id);
  setMenu(false);

  toggle.addEventListener('click', () => setMenu(!navLinks.classList.contains('open')));
  navLinks.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', () => setMenu(false));
  });
  document.addEventListener('keydown', e => {
    if (e.key !== 'Escape' || !navLinks.classList.contains('open')) return;
    setMenu(false);
    toggle.focus();
  });
}

/* ── Motion preference ── */
const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

/* ── Sensor readout animation ── */
const readingEl = document.getElementById('reading-value');
const markerEl  = document.getElementById('scale-marker');

const TARGET_READING = 2.4;
const MAX_SCALE      = 8.0;
const ANIM_DURATION  = 1500;

/* The markup already holds the final value and marker position, so skipping the
   animation (reduced motion, no JS, a late script) simply leaves the finished panel.
   Number and marker share one eased timeline. */
function animateReading() {
  if (!readingEl || reducedMotion.matches) return;

  // Script arrived after the panel had already faded in? Don't rewind what's on screen.
  const panel = readingEl.closest('.sensor-unit');
  const entrance = panel && panel.getAnimations ? panel.getAnimations()[0] : null;
  if (!entrance || entrance.currentTime > 400) return;

  const finalOffset = markerEl
    ? (TARGET_READING / MAX_SCALE) * markerEl.parentElement.clientWidth
    : 0;

  function render(eased) {
    readingEl.textContent = (eased * TARGET_READING).toFixed(1);
    if (markerEl) markerEl.style.transform = `translateX(calc(-50% - ${(1 - eased) * finalOffset}px))`;
  }

  const start = performance.now();
  function tick(now) {
    const progress = Math.min(Math.max((now - start) / ANIM_DURATION, 0), 1);
    if (progress < 1 && !reducedMotion.matches) {
      render(1 - Math.pow(1 - progress, 3));
      requestAnimationFrame(tick);
    } else {
      readingEl.textContent = TARGET_READING.toFixed(1);
      if (markerEl) markerEl.style.transform = '';
    }
  }

  render(0);
  requestAnimationFrame(tick);
}

/* ── Sensor bar chart ── */
const readings = [1.8, 1.9, 2.0, 2.1, 1.9, 2.2, 2.3, 2.4,
                  2.3, 2.5, 2.4, 2.6, 2.3, 4.2, 4.8, 4.1,
                  3.2, 2.6, 2.4, 2.4];

function buildBars() {
  const chartEl = document.getElementById('mini-chart');
  if (!chartEl) return;
  const max = 6.0;
  readings.forEach((val, i) => {
    const bar = document.createElement('div');
    bar.className = 'mini-bar';
    bar.style.height = ((val / max) * 100) + '%';
    bar.style.setProperty('--i', i); // stagger position, used by animations.css
    if (val >= 4.0)                     bar.classList.add('b-spike');
    else if (i === readings.length - 1) bar.classList.add('b-current');
    chartEl.appendChild(bar);
  });
}

/* ── Sensor timestamp ── */
function updateSensorTime() {
  const el = document.getElementById('sensor-time');
  if (!el) return;
  const now = new Date();
  const h = String(now.getHours()).padStart(2, '0');
  const m = String(now.getMinutes()).padStart(2, '0');
  const s = String(now.getSeconds()).padStart(2, '0');
  el.textContent = `${h}:${m}:${s}`;
}

/* ── Contact form (EmailJS) ── */
const form       = document.getElementById('contact-form');
const successMsg = document.getElementById('form-success');
const submitBtn  = form ? form.querySelector('button[type="submit"]') : null;

if (form && typeof emailjs !== 'undefined') {
  emailjs.init('ZtpWB9G3Fv1F83b18');

  const successHTML = successMsg ? successMsg.innerHTML : '';

  form.addEventListener('submit', async e => {
    e.preventDefault();
    if (successMsg) successMsg.classList.remove('show', 'is-error');
    submitBtn.style.minWidth = submitBtn.offsetWidth + 'px'; // hold size while the label changes
    submitBtn.textContent = 'Sending...';
    submitBtn.disabled = true;

    const params = {
      from_name:  form.querySelector('#name').value,
      from_email: form.querySelector('#email').value,
      subject:    form.querySelector('#subject').value,
      message:    form.querySelector('#message').value,
    };

    try {
      await emailjs.send('service_cjuo8d6', 'template_hstt2br', params);
      form.reset();
      if (successMsg) {
        successMsg.innerHTML = successHTML;
        successMsg.classList.add('show');
      }
    } catch {
      if (successMsg) {
        successMsg.textContent = 'Could not send message. Please try again or reach out on Instagram.';
        successMsg.classList.add('is-error', 'show');
      }
    } finally {
      submitBtn.textContent = 'Send Message';
      submitBtn.disabled = false;
    }
  });
}

/* ── Photo collage ── */
/* Add new photos here: drop the file in images/, then add a line below.
   w and h are the image's pixel size; they reserve space while it loads. */
const PHOTOS = [
  { src: 'images/who13-interview.png', w: 960, h: 540, alt: 'Ishaan Suyal being interviewed in the WHO 13 studio', caption: 'WHO 13 studio interview · Des Moines, IA' },
  { src: 'images/win.png', w: 960, h: 540, alt: 'Ishaan Suyal accepting 2nd Place in Engineering at SSTFI', caption: '2nd Place Engineering · SSTFI, Ames, IA' },
  { src: 'images/green-iowa-americorps.jpeg', w: 1600, h: 1200, alt: 'Ishaan Suyal presenting ClearSkies to Green Iowa AmeriCorps', caption: 'Presenting to Green Iowa AmeriCorps · Des Moines, IA' },
];

function buildCarousel() {
  const track  = document.getElementById('carousel-track');
  const dotsEl = document.getElementById('carousel-dots');
  const prevBtn = document.getElementById('carousel-prev');
  const nextBtn = document.getElementById('carousel-next');
  if (!track || !PHOTOS.length) return;

  let index = 0;

  PHOTOS.forEach(photo => {
    const slide = document.createElement('div');
    slide.className = 'carousel-slide';

    const img = document.createElement('img');
    if (photo.w && photo.h) { img.width = photo.w; img.height = photo.h; }
    img.alt = photo.alt;
    img.src = photo.src;
    if (!img.complete) {
      const loaded = () => img.classList.remove('is-loading');
      img.classList.add('is-loading');
      img.addEventListener('load', loaded, { once: true });
      img.addEventListener('error', loaded, { once: true });
    }
    slide.appendChild(img);

    if (photo.caption) {
      const caption = document.createElement('div');
      caption.className = 'carousel-caption';
      caption.textContent = photo.caption;
      slide.appendChild(caption);
    }

    track.appendChild(slide);
  });

  const dots = PHOTOS.map((_, i) => {
    const dot = document.createElement('button');
    dot.className = 'carousel-dot';
    dot.setAttribute('aria-label', `Go to photo ${i + 1}`);
    dot.addEventListener('click', () => goTo(i));
    dotsEl.appendChild(dot);
    return dot;
  });

  function goTo(i) {
    index = (i + PHOTOS.length) % PHOTOS.length;
    track.style.transform = `translateX(-${index * 100}%)`;
    dots.forEach((d, di) => {
      d.classList.toggle('active', di === index);
      d.setAttribute('aria-current', String(di === index));
    });
    [...track.children].forEach((s, si) => s.setAttribute('aria-hidden', String(si !== index)));
  }

  if (prevBtn) prevBtn.addEventListener('click', () => goTo(index - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => goTo(index + 1));

  if (PHOTOS.length <= 1) {
    if (prevBtn) prevBtn.style.display = 'none';
    if (nextBtn) nextBtn.style.display = 'none';
  }

  goTo(0);
}

/* ── Scroll pipeline ──
   One passive listener, one frame, shared by the atmosphere and the scroll cue.
   Page height is read when layout changes, not on every scroll. */
const scrollTasks = [];

function initScrollPipeline() {
  if (!scrollTasks.length) return;
  const page = document.documentElement;
  let scrollable = 0;
  let ticking = false;

  function run() {
    ticking = false;
    const y = window.scrollY;
    scrollTasks.forEach(task => task(y, scrollable, window.innerHeight));
  }
  function request() {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(run);
  }
  function measure() {
    scrollable = page.scrollHeight - window.innerHeight;
    request();
  }

  window.addEventListener('scroll', request, { passive: true });
  window.addEventListener('resize', measure);
  window.addEventListener('load', measure);
  if ('ResizeObserver' in window) new ResizeObserver(measure).observe(document.body);
  reducedMotion.addEventListener('change', request);

  scrollable = page.scrollHeight - window.innerHeight;
  run();
}

const clamp01 = n => Math.min(Math.max(n, 0), 1);

/* ── Atmosphere: sky → ground scene ──
   Scroll drives opacity and a small parallax here. The slow ambient drift is CSS, on
   each cloud's ::before (see animations.css), so the two never share a transform. */
function initScene() {
  const scene  = document.querySelector('.scene');
  const sky    = document.querySelector('.scene-sky');
  const ground = document.querySelector('.scene-ground');
  const clouds = [...document.querySelectorAll('.cloud')];
  if (!scene || !sky || !ground) return;

  scrollTasks.push((y, scrollable, viewport) => {
    if (reducedMotion.matches) { // stable, static atmosphere
      [sky, ground, ...clouds].forEach(el => { el.style.opacity = ''; el.style.transform = ''; });
      scene.style.removeProperty('--sky-light');
      return;
    }
    const progress = scrollable > 0 ? clamp01(y / scrollable) : 0;
    const descent  = clamp01(y / (viewport * 0.4)); // leaving the first screen
    const cloudOpacity = clamp01(1 - progress / 0.35);
    const reach = window.innerWidth <= 720 ? 0.5 : 1;

    // The sky dims as the first screen leaves, so text passing under the nav stays readable.
    sky.style.opacity    = 1 - 0.95 * descent;
    ground.style.opacity = clamp01(progress / 0.7);
    scene.style.setProperty('--sky-light', (1 - 0.75 * descent).toFixed(3));
    scene.classList.toggle('scene-clear', cloudOpacity === 0);

    clouds.forEach((cloud, i) => {
      cloud.style.opacity = cloudOpacity;
      cloud.style.transform = `translate3d(${progress * -30 * reach}px, ${progress * -(30 + i * 12) * reach}px, 0)`;
    });
  });
}

/* ── Scroll cue ── */
function initScrollCue() {
  const cue = document.getElementById('scroll-cue');
  if (!cue) return;
  scrollTasks.push((y, scrollable) => {
    cue.classList.toggle('hidden', scrollable <= 120 || y > 80);
  });
}

/* ── Init ── */
document.addEventListener('DOMContentLoaded', () => {
  buildBars();
  buildCarousel();
  animateReading();
  updateSensorTime();
  setInterval(updateSensorTime, 1000);
  initScene();
  initScrollCue();
  initScrollPipeline();
});
