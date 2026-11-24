(() => {
  const root = document.documentElement;
  const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const nativeScrollAnims = CSS.supports('(animation-timeline: view()) and (animation-range: entry)');
  const isMobile = () => matchMedia('(max-width: 760px)').matches;

  // --- Entrada del hero ---
  setTimeout(() => document.body.classList.add('is-loaded'), 30);


  // --- Palabras de "Nosotros" (cada una con su índice) ---
  document.querySelectorAll('[data-words]').forEach(el => {
    const words = el.textContent.trim().split(/\s+/);
    el.style.setProperty('--n', words.length);
    el.innerHTML = words.map((w, i) => `<span class="w" style="--i:${i}">${w}</span>`).join(' ');
  });

  // --- Altura de la sección horizontal = ancho del track ---
  const results = document.querySelector('.results');
  const track = document.querySelector('.results-track');
  function sizeResults() {
    if (isMobile() || reduceMotion) { results.style.height = ''; return; }
    results.style.height = `${track.scrollWidth - innerWidth + innerHeight}px`;
  }
  sizeResults();
  addEventListener('resize', sizeResults);
  addEventListener('load', sizeResults);

  // --- Fallback del motor de scroll (Firefox y navegadores sin scroll-driven animations) ---
  if (!nativeScrollAnims && !reduceMotion) {
    const els = [...document.querySelectorAll('[data-sp]')];
    const clamp = v => Math.min(1, Math.max(0, v));
    let ticking = false;
    function update() {
      ticking = false;
      const vh = innerHeight;
      for (const el of els) {
        let p;
        if (el.dataset.sp === 'page') {
          p = scrollY / (root.scrollHeight - vh);
        } else {
          const r = el.getBoundingClientRect();
          switch (el.dataset.sp) {
            case 'contain': p = -r.top / (r.height - vh); break;
            case 'exit': p = -r.top / r.height; break;
            case 'entry': p = (vh - r.top) / r.height; break;
            default: p = (vh - r.top) / (vh + r.height); // cover
          }
          const [a, b] = (el.dataset.range || '0 1').split(' ').map(Number);
          p = (p - a) / (b - a);
        }
        el.style.setProperty('--p', clamp(p).toFixed(4));
      }
    }
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(update); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    update();
  }

  // --- Proceso: 16:9 → 9:16 como animación, apenas se empieza a scrollear la sección ---
  const story = document.querySelector('.story');
  function updateStory() {
    story.classList.toggle('is-short', story.getBoundingClientRect().top < -40);
  }
  addEventListener('scroll', updateStory, { passive: true });
  updateStory();

  // --- Reveals al entrar en pantalla ---
  const revealObserver = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) { e.target.classList.add('is-in'); revealObserver.unobserve(e.target); }
  }, { rootMargin: '0px 0px -12% 0px' });
  document.querySelectorAll('.reveal').forEach((el, i) => {
    if (!el.style.getPropertyValue('--d') && el.closest('.voice-list')) el.style.setProperty('--d', i % 8);
    revealObserver.observe(el);
  });

  // --- Contador "12M+" ---
  const counter = document.querySelector('.count');
  new IntersectionObserver((entries, obs) => {
    if (!entries[0].isIntersecting) return;
    obs.disconnect();
    const to = +counter.dataset.to, start = performance.now(), dur = reduceMotion ? 0 : 1600;
    const tick = now => {
      const t = dur ? Math.min(1, (now - start) / dur) : 1;
      counter.textContent = Math.round(to * (1 - Math.pow(1 - t, 4)));
      if (t < 1) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, { threshold: .6 }).observe(counter);

  // --- Videos: sólo se reproducen cuando están en pantalla ---
  const videoObserver = new IntersectionObserver(entries => {
    for (const e of entries) {
      const v = e.target;
      if (e.isIntersecting) v.play().catch(() => {}); else v.pause();
    }
  }, { threshold: .35 });
  document.querySelectorAll('.clip video, .frame video').forEach(v => { v.removeAttribute('autoplay'); videoObserver.observe(v); });

  // --- Sonido ---
  // Hero y Proceso: suena el video que más se ve y el sonido pasa al siguiente al scrollear.
  // Resultados: sólo suena el video que se toca, mientras siga a la vista.
  // Tocar un video que suena lo silencia. Al irse de la pestaña se calla todo.
  // Si el navegador bloquea el sonido sin interacción, arranca con el primer clic o tecla.
  const heroVideo = document.getElementById('hero-video');
  const soundBtn = document.getElementById('sound-btn');
  const autoBoxes = [...document.querySelectorAll('.phone, .frame')];
  const clipBoxes = [...document.querySelectorAll('.clip-media')];
  let soundOn = true, audible = null, waitingGesture = false;

  const speakerIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path class="sound-waves" d="M16 8.5a5 5 0 0 1 0 7M18.5 6a8.5 8.5 0 0 1 0 12" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><path class="sound-x" d="M16 9l5 6M21 9l-5 6" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/></svg>';
  clipBoxes.forEach(box => box.insertAdjacentHTML('beforeend', `<button class="clip-sound" type="button" aria-pressed="false" aria-label="Escuchar este video">${speakerIcon}</button>`));

  function visibleShare(box) {
    const r = box.getBoundingClientRect();
    const w = Math.max(0, Math.min(r.right, innerWidth) - Math.max(r.left, 0));
    const h = Math.max(0, Math.min(r.bottom, innerHeight) - Math.max(r.top, 0));
    return w * h / (r.width * r.height || 1);
  }
  function syncSoundUI() {
    const heroOn = !heroVideo.muted;
    soundBtn.setAttribute('aria-pressed', String(heroOn));
    soundBtn.querySelector('.sound-label').textContent = heroOn ? 'Silenciar' : 'Activar sonido';
    for (const box of clipBoxes) {
      const on = box.querySelector('video') === audible && !audible.muted;
      box.classList.toggle('is-audible', on);
      box.querySelector('.clip-sound').setAttribute('aria-pressed', String(on));
    }
  }
  function setAudible(video) {
    if (audible) audible.muted = true;
    audible = video;
    if (video) {
      video.muted = false;
      video.play().catch(() => {
        video.muted = true; video.play().catch(() => {});
        audible = null; waitingGesture = true; syncSoundUI();
      });
    }
    syncSoundUI();
  }
  function updateSound() {
    if (waitingGesture || document.hidden) return;
    // Un video de Resultados elegido con un toque suena mientras siga a la vista
    if (audible && audible.closest('.clip-media') && visibleShare(audible.parentElement) >= .5) return;
    let next = null, best = .6;
    if (soundOn) for (const box of autoBoxes) {
      const share = visibleShare(box);
      if (share >= best) { next = box.querySelector('video'); best = share; }
    }
    if (next !== audible) setAudible(next);
  }
  let soundTicking = false;
  addEventListener('scroll', () => {
    if (!soundTicking) { soundTicking = true; requestAnimationFrame(() => { soundTicking = false; updateSound(); }); }
  }, { passive: true });
  addEventListener('resize', updateSound);
  addEventListener('load', updateSound);
  updateSound();

  function onGesture(e) {
    if (!waitingGesture || e.target.closest('.phone, .frame, .clip-media')) return; // el toque sobre un video lo resuelve toggleSound
    waitingGesture = false; audible = null; updateSound();
  }
  addEventListener('click', onGesture, true);
  addEventListener('keydown', onGesture, true);

  function toggleSound(video) {
    waitingGesture = false;
    soundOn = video.muted;
    setAudible(soundOn ? video : null);
  }
  [...autoBoxes, ...clipBoxes].forEach(box => box.addEventListener('click', e => {
    if (!e.target.closest('a, .sound-btn')) toggleSound(box.querySelector('video'));
  }));
  soundBtn.addEventListener('click', () => toggleSound(heroVideo));

  // Al cambiar de pestaña se calla; al volver, sigue sonando el mismo video
  document.addEventListener('visibilitychange', () => {
    if (!audible) return;
    audible.muted = document.hidden;
    if (!document.hidden) audible.play().catch(() => {});
    syncSoundUI();
  });

  // --- Nav: se esconde al bajar, vuelve al subir; link activo ---
  const nav = document.getElementById('nav');
  let lastY = scrollY;
  addEventListener('scroll', () => {
    const y = scrollY;
    nav.classList.toggle('is-hidden', y > lastY && y > 400);
    lastY = y;
  }, { passive: true });
  const links = [...document.querySelectorAll('.nav-links a')];
  const sectionObserver = new IntersectionObserver(entries => {
    for (const e of entries) if (e.isIntersecting) {
      links.forEach(a => a.classList.toggle('is-active', a.getAttribute('href') === `#${e.target.id}`));
    }
  }, { rootMargin: '-45% 0px -50% 0px' });
  document.querySelectorAll('main section[id]').forEach(s => sectionObserver.observe(s));

  // --- Botones magnéticos ---
  if (!reduceMotion && matchMedia('(hover: hover)').matches) {
    document.querySelectorAll('.magnetic').forEach(btn => {
      btn.addEventListener('pointermove', e => {
        const r = btn.getBoundingClientRect();
        btn.style.translate = `${(e.clientX - r.left - r.width / 2) * .25}px ${(e.clientY - r.top - r.height / 2) * .35}px`;
      });
      btn.addEventListener('pointerleave', () => { btn.style.translate = ''; });
    });
  }

  // --- Voces: imagen que sigue al cursor ---
  const cursorImg = document.querySelector('.cursor-img');
  const cursorImgEl = cursorImg.querySelector('img');
  let tx = 0, ty = 0, cx = 0, cy = 0, rafId = null;
  function follow() {
    cx += (tx - cx) * .14; cy += (ty - cy) * .14;
    const tilt = Math.max(-12, Math.min(12, (tx - cx) * .08));
    cursorImg.style.transform = `translate(${cx - 110}px, ${cy - 140}px) rotate(${tilt}deg)`;
    rafId = Math.abs(tx - cx) + Math.abs(ty - cy) > .2 ? requestAnimationFrame(follow) : null;
  }
  const voiceList = document.querySelector('.voice-list');
  voiceList.addEventListener('pointermove', e => {
    tx = e.clientX + 150; ty = e.clientY; // tarjeta a la derecha del cursor, sin tapar el nombre
    if (!cursorImg.classList.contains('is-on')) { cx = tx; cy = ty; }
    if (!rafId) rafId = requestAnimationFrame(follow);
  });
  document.querySelectorAll('.voice').forEach(v => {
    v.addEventListener('pointerenter', () => {
      cursorImgEl.src = v.dataset.img;
      cursorImg.classList.toggle('is-logo', 'logo' in v.dataset);
      cursorImg.classList.add('is-on');
    });
  });
  voiceList.addEventListener('pointerleave', () => cursorImg.classList.remove('is-on'));

  // --- Voces: diálogo con bio y link a la red principal de cada uno ---
  const dialog = document.getElementById('voice-dialog');
  const vdMedia = dialog.querySelector('.vd-media');
  const vdImg = dialog.querySelector('.vd-img');
  const vdLink = dialog.querySelector('.vd-link');
  const networkOf = url => url.includes('instagram.com') ? 'Instagram' : url.includes('linkedin.com') ? 'LinkedIn' : url.includes('x.com') ? 'X' : 'redes';
  document.querySelectorAll('.voice').forEach(v => {
    v.addEventListener('click', () => {
      const { name, img, title, desc, link } = v.dataset;
      const isLogo = 'logo' in v.dataset;
      vdMedia.classList.toggle('is-logo', isLogo);
      vdImg.src = img;
      vdImg.alt = isLogo ? `Logo de ${name}` : `Foto de ${name}`;
      dialog.querySelector('.vd-name').textContent = name;
      dialog.querySelector('.vd-title').textContent = title;
      dialog.querySelector('.vd-desc').textContent = desc;
      vdLink.href = link;
      vdLink.textContent = `Ver en ${networkOf(link)} ↗`;
      cursorImg.classList.remove('is-on');
      dialog.showModal();
    });
  });
  dialog.querySelector('.vd-close').addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', e => { if (e.target === dialog) dialog.close(); });

  // --- Medición: qué hace la gente antes de irse (eventos de Google Analytics) ---
  // "contacto" es el que importa: marcarlo como evento clave en GA4.
  const medir = (name, params) => { if (typeof gtag === 'function') gtag('event', name, params); };
  document.addEventListener('click', e => {
    const a = e.target.closest('a, .voice');
    if (!a) return;
    const lugar = a.closest('#contacto') ? 'contacto' : a.closest('footer') ? 'pie' : a.closest('#voice-dialog') ? 'speaker' : 'pagina';
    const href = a.getAttribute('href') || '';
    if (a.classList.contains('voice')) medir('ver_speaker', { speaker: a.dataset.name });
    else if (a.classList.contains('clip-link')) medir('ver_clip', { link_url: href });
    else if (a.classList.contains('vd-link')) medir('ver_red_speaker', { speaker: dialog.querySelector('.vd-name').textContent, link_url: href });
    else if (href.startsWith('mailto:')) medir('contacto', { metodo: 'email', lugar });
    else if (href.includes('linkedin.com/company/zapletech')) medir('contacto', { metodo: 'linkedin', lugar });
    else if (href.includes('instagram.com/zapletech')) medir('contacto', { metodo: 'instagram', lugar });
  });
})();
