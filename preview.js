// Local visual preview of the captured public page. No original-site API requests.
(() => {
  const one = s => document.querySelector(s);
  const all = s => [...document.querySelectorAll(s)];
  const copy = JSON.parse(one('#preview-banner-copy').textContent);
  const wrapper = one('.swiper-wrapper');
  const slides = all('[data-swiper-slide-index]').sort((a,b) => +a.dataset.swiperSlideIndex - +b.dataset.swiperSlideIndex);
  slides.forEach(slide => wrapper.append(slide));
  slides.forEach((slide,i) => {
    const link = slide.querySelector('.l-banner__slide-link');
    if (link) link.setAttribute('aria-label', copy[i][0]);
  });
  let active = 0;
  let preparedSlide = -1;
  function prepareSlideImages() {
    slides.forEach((slide,i) => slide.querySelectorAll('img').forEach(img => {
      img.fetchPriority = i === active ? 'high' : 'low';
      if (i === active) img.loading = 'eager';
    }));
    if (preparedSlide === active) return;
    preparedSlide = active;
    const index = active;
    const image = slides[index].querySelector('img');
    const preloadNeighbors = () => {
      if (active !== index) return;
      [(index + 1) % slides.length, (index + slides.length - 1) % slides.length].forEach(i => {
        slides[i].querySelectorAll('img').forEach(img => { img.loading = 'eager'; });
      });
    };
    // Let the visible photo finish first, then prepare the adjacent photos.
    if (image?.complete && image.naturalWidth) preloadNeighbors();
    else image?.addEventListener('load', preloadNeighbors, {once:true});
  }
  function render() {
    const focused = document.activeElement;
    const focusedSlide = slides.find(slide => slide.contains(focused));
    prepareSlideImages();
    const width = one('.banner-swiper').clientWidth;
    const gap = innerWidth < 768 ? 20 : 40;
    slides.forEach((slide,i) => {
      slide.style.width = width + 'px';
      slide.style.marginRight = gap + 'px';
      const selected = i === active;
      // Offscreen photos must not expose invisible links to the keyboard.
      slide.inert = !selected;
      slide.setAttribute('aria-hidden', String(!selected));
      slide.querySelectorAll('.l-banner__slide-link').forEach(link => { link.tabIndex = selected ? 0 : -1; });
      slide.classList.toggle('swiper-slide-active',selected);
      slide.classList.toggle('swiper-slide-next',i===(active+1)%slides.length);
      slide.classList.toggle('swiper-slide-prev',i===(active+slides.length-1)%slides.length);
    });
    // The live loop keeps the selected slide last in its rendered row.
    for(let offset=1;offset<=slides.length;offset++) wrapper.append(slides[(active+offset)%slides.length]);
    wrapper.style.transitionDuration='0ms';
    wrapper.style.transform=`translate3d(${-(slides.length-1)*(width+gap)}px,0,0)`;
    one('.l-banner__title').classList.remove('is-leaving','is-entering');
    one('.l-banner__desc').classList.remove('is-leaving','is-entering');
    one('.l-banner__title').textContent=copy[active][0];
    one('.l-banner__desc').innerHTML=copy[active][1];
    // Moving slides in the DOM can clear focus, including during a resize.
    if (focusedSlide) {
      const target = focusedSlide === slides[active] ? focused : slides[active].querySelector('.l-banner__slide-link');
      target?.focus({preventScroll:true});
    }
  }
  one('.banner-prev').addEventListener('click',()=>{active=(active+slides.length-1)%slides.length;render()});
  one('.banner-next').addEventListener('click',()=>{active=(active+1)%slides.length;render()});
  window.addEventListener('resize',render);
  render();
  // Keep the original reveal styles and use their existing visibility class.
  const reveal = new IntersectionObserver(entries=>entries.forEach(entry=>{
    if(entry.isIntersecting) entry.target.classList.add('visible');
  }),{threshold:0.05});
  all('.gsap-slide-up,.gsap-reveal,.gsap-slide-up-group').forEach(el=>reveal.observe(el));
  all('.l-service__item').forEach(el=>el.addEventListener('mouseenter',()=>{
    all('.l-service__item').forEach(n=>n.classList.toggle('l-service__item--active',n===el));
  }));
  const navLinks = new Map(all('footer a[href]').map(a=>[a.textContent.trim(),a.href]));
  all('header a:not([href]),.mobile-menu a:not([href])').forEach(a=>{
    if(navLinks.has(a.textContent.trim())) a.href=navLinks.get(a.textContent.trim());
  });
  // Connected inquiry forms are handled by contact-form.js.
  all('form:not([data-contact-form])').forEach(form=>form.addEventListener('submit',event=>event.preventDefault()));
  all('button').filter(b=>b.textContent.trim()==='TOP').forEach(b=>b.addEventListener('click',()=>window.scrollTo({top:0,behavior:'smooth'})));
})();
