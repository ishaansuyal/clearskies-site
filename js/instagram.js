/* ── instagram.js ── Post carousels, built from assets/data/instagram-posts.json. ──
   No Instagram API, login or embeds: each card is our own thumbnail linking to the post.

   To add a post: put its thumbnail in assets/images/instagram/ and add an entry to the JSON file.
     placements   "team" shows it under Behind the Mission, newest first, with its date
                  "get-involved" or "get-involved-optional" shows it under Connect with ClearSkies
     getInvolved  optional: { "label": words under the card, "order": position }. Without an order it
                  follows the ordered cards, newest first. Without a label its title is used. */
(() => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4.2"/><circle cx="17.3" cy="6.7" r="0.6"/></svg>';
  const newest = (a, b) => b.date.localeCompare(a.date);
  const day = d => new Intl.DateTimeFormat('en-US', { timeZone: 'UTC', dateStyle: 'long' }).format(new Date(`${d}T00:00:00Z`));
  const VIEWS = {
    'team': { from: ['team'], sort: newest, label: p => day(p.date) },
    'get-involved': { from: ['get-involved', 'get-involved-optional'], sort: (a, b) => (a.getInvolved?.order ?? Infinity) - (b.getInvolved?.order ?? Infinity) || newest(a, b), label: p => p.getInvolved?.label || p.title },
  };

  document.querySelectorAll('.ig[data-posts]').forEach(section => {
    const view = VIEWS[section.dataset.placement], track = section.querySelector('.ig-track');
    fetch(section.dataset.posts)
      .then(r => { if (!r.ok) throw new Error(`status ${r.status}`); return r.json(); })
      .then(posts => {
        const shown = posts.filter(p => p.placements.some(x => view.from.includes(x)));
        // Infinity - Infinity is NaN, which `||` passes over, so unordered posts fall back to newest first
        track.replaceChildren(...shown.sort(view.sort).map((p, i) => card(p, view.label(p), i)));
        carousel(section, track);
        enter(section);
      })
      .catch(err => {
        console.warn('Instagram posts unavailable.', err.message);
        if (section.querySelector('.ig-follow')) track.remove(); else section.hidden = true;
      });
  });

  function card(p, label, i) {
    const li = document.createElement('li'), a = document.createElement('a'), pic = document.createElement('span'), img = new Image(512, 640);
    li.style.setProperty('--i', Math.min(i, 3));
    a.className = 'ig-card'; a.href = p.postUrl; a.target = '_blank'; a.rel = 'noopener';
    pic.className = 'ig-pic';
    img.loading = 'lazy'; img.decoding = 'async'; img.alt = p.altText; img.src = p.image;
    const cap = document.createElement('span'), name = document.createElement('span'), note = document.createElement('span');
    cap.className = 'ig-cap'; name.textContent = label;
    note.className = 'sr-only'; note.textContent = ' (opens Instagram in a new tab)';
    name.append(note); cap.append(name); cap.insertAdjacentHTML('beforeend', ICON);
    pic.append(img); a.append(pic, cap); li.append(a);
    return li;
  }

  function carousel(section, track) {
    const arrows = section.querySelector('.ig-arrows'), [prev, next] = arrows.children;
    const step = () => (track.children[1] ? track.children[1].offsetLeft - track.children[0].offsetLeft : track.clientWidth);
    const update = () => {
      const room = track.scrollWidth - track.clientWidth;
      arrows.hidden = room < 4; // nothing to scroll to
      prev.disabled = track.scrollLeft < 4;
      next.disabled = track.scrollLeft > room - 4;
    };
    const go = way => track.scrollBy({ left: way * step(), behavior: reduce.matches ? 'auto' : 'smooth' });
    prev.addEventListener('click', () => go(-1));
    next.addEventListener('click', () => go(1));
    let waiting = false;
    track.addEventListener('scroll', () => { if (!waiting) { waiting = true; requestAnimationFrame(() => { waiting = false; update(); }); } }, { passive: true });
    new ResizeObserver(update).observe(track);
    update();
  }

  function enter(section) {
    if (reduce.matches || !('IntersectionObserver' in window)) return;
    section.classList.add('ig-wait');
    const seen = new IntersectionObserver(es => { if (es.some(e => e.isIntersecting)) start(); }, { threshold: 0.15 });
    function start() {
      seen.disconnect();
      if (!section.classList.replace('ig-wait', 'ig-in')) return;
      setTimeout(() => section.classList.remove('ig-in'), 1000);
    }
    seen.observe(section);
    section.addEventListener('focusin', start, { once: true });
  }
})();
