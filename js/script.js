/* Tá na Chapa — interações da página (vanilla JS, sem dependências) */
(function () {
  'use strict';

  var $ = function (sel, ctx) { return (ctx || document).querySelector(sel); };
  var $$ = function (sel, ctx) { return Array.prototype.slice.call((ctx || document).querySelectorAll(sel)); };
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  /* ---------------------------------------------------------------
     Header: estado ao rolar, botão voltar ao topo e link ativo
  ---------------------------------------------------------------- */
  var header = $('[data-header]');
  var toTop = $('[data-to-top]');
  var navLinks = $$('[data-nav-link]');
  var spySections = $$('main section[id]');

  function updateScrollUI() {
    var y = window.scrollY || window.pageYOffset;
    if (header) header.classList.toggle('is-scrolled', y > 8);
    if (toTop) toTop.classList.toggle('is-visible', y > 640);

    var currentId = '';
    for (var i = 0; i < spySections.length; i++) {
      var rect = spySections[i].getBoundingClientRect();
      if (rect.top <= 130) currentId = spySections[i].id;
    }
    navLinks.forEach(function (link) {
      if (currentId && link.getAttribute('href') === '#' + currentId) {
        link.setAttribute('aria-current', 'true');
      } else {
        link.removeAttribute('aria-current');
      }
    });
  }

  var scrollTicking = false;
  window.addEventListener('scroll', function () {
    if (scrollTicking) return;
    scrollTicking = true;
    window.requestAnimationFrame(function () {
      updateScrollUI();
      scrollTicking = false;
    });
  }, { passive: true });
  updateScrollUI();

  if (toTop) {
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
      var brand = $('.site-header .brand');
      if (brand) brand.focus({ preventScroll: true });
    });
  }

  /* ---------------------------------------------------------------
     Menu mobile: diálogo com armadilha de foco, Esc e trava de rolagem
  ---------------------------------------------------------------- */
  var navToggle = $('[data-nav-toggle]');
  var mobileMenu = $('[data-mobile-menu]');

  if (navToggle && mobileMenu) {
    var menuPanel = $('.mobile-menu__panel', mobileMenu);
    var inertTargets = [header, $('main'), $('.footer'), toTop].filter(Boolean);
    var menuOpen = false;

    var setInert = function (state) {
      inertTargets.forEach(function (el) {
        if ('inert' in el) el.inert = state;
        else if (state) el.setAttribute('aria-hidden', 'true');
        else el.removeAttribute('aria-hidden');
      });
    };

    var openMenu = function () {
      if (menuOpen) return;
      menuOpen = true;
      mobileMenu.hidden = false;
      navToggle.setAttribute('aria-expanded', 'true');
      navToggle.setAttribute('aria-label', 'Fechar menu de navegação');
      document.body.style.overflow = 'hidden';
      setInert(true);
      window.requestAnimationFrame(function () {
        var first = $('.icon-btn', menuPanel) || $('a, button', menuPanel);
        if (first) first.focus();
      });
    };

    var closeMenu = function (restoreFocus) {
      if (!menuOpen) return;
      menuOpen = false;
      mobileMenu.hidden = true;
      navToggle.setAttribute('aria-expanded', 'false');
      navToggle.setAttribute('aria-label', 'Abrir menu de navegação');
      document.body.style.overflow = '';
      setInert(false);
      if (restoreFocus !== false) navToggle.focus();
    };

    navToggle.addEventListener('click', function () {
      if (menuOpen) closeMenu(); else openMenu();
    });

    $$('[data-nav-close]', mobileMenu).forEach(function (el) {
      el.addEventListener('click', function () { closeMenu(); });
    });

    mobileMenu.addEventListener('click', function (e) {
      var link = e.target.closest ? e.target.closest('a') : null;
      if (link) closeMenu(false);
    });

    document.addEventListener('keydown', function (e) {
      if (!menuOpen) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu();
        return;
      }
      if (e.key !== 'Tab') return;
      var focusables = $$('a[href], button:not([disabled])', menuPanel).filter(function (el) {
        return el.offsetParent !== null;
      });
      if (!focusables.length) return;
      var first = focusables[0];
      var last = focusables[focusables.length - 1];
      if (e.shiftKey && (document.activeElement === first || !menuPanel.contains(document.activeElement))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    });

    window.addEventListener('resize', function () {
      if (menuOpen && window.innerWidth > 1060) closeMenu(false);
    });
  }

  /* ---------------------------------------------------------------
     Hero stage: carrossel de destaques com pausa acessível
  ---------------------------------------------------------------- */
  var slider = $('[data-slider]');

  if (slider) {
    var slides = $$('[data-slide]', slider);
    var slideTabs = $$('[data-slide-to]', slider);
    var disc = $('.stage__disc', slider);
    var sliderIndex = $('[data-slider-index]', slider);
    var sliderName = $('[data-slider-name]', slider);
    var sliderMeta = $('[data-slider-meta]', slider);
    var sliderPrice = $('[data-slider-price]', slider);
    var playBtn = $('[data-slide-play]', slider);
    var iconPause = $('[data-icon-pause]', slider);
    var iconPlay = $('[data-icon-play]', slider);

    var slideData = [
      { name: 'Duplo Bacon Cheddar', meta: 'Dois burgers na chapa · cheddar, bacon e cebola roxa', price: 'R$ 30' },
      { name: 'Cheddar Doritos', meta: 'Cheddar cremoso e Doritos crocantes · pão macio', price: 'R$ 19' },
      { name: 'Calabresa Bacon Cheddar', meta: 'Calabresa, bacon e cheddar cremoso · pão macio', price: 'R$ 24' }
    ];

    var slideIndex = 0;
    var slideTimer = null;
    var SLIDE_INTERVAL = 6000;
    var userPaused = reduceMotion.matches;
    var sliderHover = false;
    var sliderFocus = false;
    var sliderInView = true;

    var shouldAutoplay = function () {
      return !userPaused && !sliderHover && !sliderFocus && sliderInView && !document.hidden;
    };

    var syncPlayButton = function () {
      if (!playBtn) return;
      var isPlaying = !userPaused;
      playBtn.setAttribute('aria-pressed', isPlaying ? 'true' : 'false');
      playBtn.setAttribute('aria-label', isPlaying ? 'Pausar apresentação automática' : 'Retomar apresentação automática');
      /* SVGElement não reflete a propriedade .hidden — alternar o atributo */
      if (iconPause) iconPause.toggleAttribute('hidden', !isPlaying);
      if (iconPlay) iconPlay.toggleAttribute('hidden', isPlaying);
    };

    var stopTimer = function () {
      if (slideTimer) {
        window.clearInterval(slideTimer);
        slideTimer = null;
      }
    };

    var syncTimer = function () {
      stopTimer();
      if (shouldAutoplay()) {
        slideTimer = window.setInterval(function () {
          goToSlide(slideIndex + 1);
        }, SLIDE_INTERVAL);
      }
      syncPlayButton();
    };

    var goToSlide = function (next, fromUser) {
      slideIndex = (next + slides.length) % slides.length;
      slides.forEach(function (slide, i) {
        var active = i === slideIndex;
        slide.classList.toggle('is-active', active);
        slide.setAttribute('aria-hidden', active ? 'false' : 'true');
      });
      slideTabs.forEach(function (tab, i) {
        var active = i === slideIndex;
        tab.classList.toggle('is-active', active);
        if (active) tab.setAttribute('aria-current', 'true');
        else tab.removeAttribute('aria-current');
      });
      var data = slideData[slideIndex];
      if (sliderIndex) sliderIndex.textContent = ('0' + (slideIndex + 1)).slice(-2);
      if (sliderName) sliderName.textContent = data.name;
      if (sliderMeta) sliderMeta.textContent = data.meta;
      if (sliderPrice) sliderPrice.textContent = data.price;
      if (fromUser) syncTimer();
    };

    slideTabs.forEach(function (tab) {
      tab.addEventListener('click', function () {
        goToSlide(parseInt(tab.getAttribute('data-slide-to'), 10), true);
      });
    });

    var prevBtn = $('[data-slide-prev]', slider);
    var nextBtn = $('[data-slide-next]', slider);
    if (prevBtn) prevBtn.addEventListener('click', function () { goToSlide(slideIndex - 1, true); });
    if (nextBtn) nextBtn.addEventListener('click', function () { goToSlide(slideIndex + 1, true); });

    if (playBtn) {
      playBtn.addEventListener('click', function () {
        userPaused = !userPaused;
        syncTimer();
      });
    }

    slider.addEventListener('pointerenter', function (e) {
      if (e.pointerType === 'mouse') { sliderHover = true; syncTimer(); }
    });
    slider.addEventListener('pointerleave', function (e) {
      if (e.pointerType === 'mouse') { sliderHover = false; syncTimer(); }
    });
    slider.addEventListener('focusin', function (e) {
      /* O botão de play/pause controla o estado manualmente; os demais
         controles pausam o avanço ao receberem foco visível (teclado). */
      if (e.target === playBtn) {
        sliderFocus = false;
      } else if (e.target.matches && e.target.matches(':focus-visible')) {
        sliderFocus = true;
      }
      syncTimer();
    });
    slider.addEventListener('focusout', function (e) {
      if (!slider.contains(e.relatedTarget)) { sliderFocus = false; syncTimer(); }
    });
    slider.addEventListener('keydown', function (e) {
      if (e.key === 'ArrowLeft') { e.preventDefault(); goToSlide(slideIndex - 1, true); }
      else if (e.key === 'ArrowRight') { e.preventDefault(); goToSlide(slideIndex + 1, true); }
    });

    /* Gesto de arrastar na foto (toque) */
    var dragStartX = null;
    if (disc) {
      disc.addEventListener('pointerdown', function (e) {
        if (e.pointerType === 'mouse') return;
        dragStartX = e.clientX;
      });
      disc.addEventListener('pointerup', function (e) {
        if (dragStartX === null) return;
        var dx = e.clientX - dragStartX;
        dragStartX = null;
        if (Math.abs(dx) > 40) goToSlide(slideIndex + (dx < 0 ? 1 : -1), true);
      });
      disc.addEventListener('pointercancel', function () { dragStartX = null; });
    }

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) stopTimer(); else syncTimer();
    });

    if ('IntersectionObserver' in window) {
      var sliderObserver = new IntersectionObserver(function (entries) {
        entries.forEach(function (entry) {
          sliderInView = entry.isIntersecting;
          if (sliderInView) syncTimer(); else stopTimer();
        });
      }, { threshold: 0.15 });
      sliderObserver.observe(slider);
    }

    if (reduceMotion.addEventListener) {
      reduceMotion.addEventListener('change', function (e) {
        if (e.matches) userPaused = true;
        syncTimer();
      });
    }

    goToSlide(0);
    syncTimer();
  }

  /* ---------------------------------------------------------------
     Anatomia do lanche: pontos na foto + abas de ingredientes
  ---------------------------------------------------------------- */
  var explorer = $('[data-explorer]');

  if (explorer) {
    var ingredients = [
      {
        name: 'Pão macio',
        kicker: '01 · Base',
        desc: 'O pão macio é a base do Duplo Bacon Cheddar e recebe maionese e alface fresca antes de segurar duas carnes, cheddar, bacon e cebola roxa.',
        facts: ['Pão macio', 'Com maionese e alface']
      },
      {
        name: 'Hambúrguer na chapa',
        kicker: '02 · Carne',
        desc: 'São dois hambúrgueres preparados na chapa, com superfície dourada e interior suculento — a estrutura que sustenta as camadas de cheddar e bacon.',
        facts: ['2 hambúrgueres na chapa', 'Superfície dourada']
      },
      {
        name: 'Cheddar cremoso',
        kicker: '03 · Cremoso',
        desc: 'O cheddar cremoso derrete sobre a carne ainda quente e aparece também na finalização, dando liga e suculência a cada mordida.',
        facts: ['Cheddar cremoso', 'Finalizado com mais cheddar']
      },
      {
        name: 'Bacon crocante',
        kicker: '04 · Crocante',
        desc: 'O bacon crocante entra em camadas e volta na finalização do lanche, contrastando com a cremosidade do cheddar e o frescor dos vegetais.',
        facts: ['Bacon crocante', 'Em camadas e na finalização']
      },
      {
        name: 'Alface e cebola roxa',
        kicker: '05 · Frescor',
        desc: 'Alface fresca e cebola roxa cortam a intensidade do queijo e do bacon, trazendo frescor e crocância ao pão macio.',
        facts: ['Alface fresca', 'Cebola roxa']
      }
    ];

    var hotspots = $$('[data-hotspot]', explorer);
    var exTabs = $$('[data-explorer-tab]', explorer);
    var exPanel = $('#ing-panel', explorer);
    var exKicker = $('[data-explorer-kicker]', explorer);
    var exName = $('[data-explorer-name]', explorer);
    var exDesc = $('[data-explorer-desc]', explorer);
    var exFacts = $('[data-explorer-facts]', explorer);
    var exLive = $('[data-explorer-live]', explorer);

    var selectIngredient = function (index, announce) {
      index = (index + ingredients.length) % ingredients.length;
      var item = ingredients[index];

      hotspots.forEach(function (dot, i) {
        var active = i === index;
        dot.classList.toggle('is-active', active);
        dot.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      exTabs.forEach(function (tab, i) {
        var active = i === index;
        tab.setAttribute('aria-selected', active ? 'true' : 'false');
        tab.setAttribute('tabindex', active ? '0' : '-1');
      });

      var activeTab = exTabs[index];
      if (activeTab && exPanel) exPanel.setAttribute('aria-labelledby', activeTab.id);
      if (exKicker) exKicker.textContent = item.kicker;
      if (exName) exName.textContent = item.name;
      if (exDesc) exDesc.textContent = item.desc;

      if (exFacts) {
        exFacts.textContent = '';
        item.facts.forEach(function (fact) {
          var li = document.createElement('li');
          var svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
          svg.setAttribute('class', 'icon');
          svg.setAttribute('aria-hidden', 'true');
          var use = document.createElementNS('http://www.w3.org/2000/svg', 'use');
          use.setAttribute('href', '#i-check');
          svg.appendChild(use);
          li.appendChild(svg);
          li.appendChild(document.createTextNode(fact));
          exFacts.appendChild(li);
        });
      }

      if (announce && exLive) {
        exLive.textContent = 'Ingrediente ' + (index + 1) + ' de ' + ingredients.length + ': ' + item.name + '. ' + item.desc;
      }
    };

    hotspots.forEach(function (dot) {
      dot.addEventListener('click', function () {
        selectIngredient(parseInt(dot.getAttribute('data-hotspot'), 10), true);
      });
    });

    exTabs.forEach(function (tab, i) {
      tab.addEventListener('click', function () { selectIngredient(i, true); });
      tab.addEventListener('keydown', function (e) {
        var target = null;
        if (e.key === 'ArrowDown' || e.key === 'ArrowRight') target = i + 1;
        else if (e.key === 'ArrowUp' || e.key === 'ArrowLeft') target = i - 1;
        else if (e.key === 'Home') target = 0;
        else if (e.key === 'End') target = exTabs.length - 1;
        if (target === null) return;
        e.preventDefault();
        target = (target + exTabs.length) % exTabs.length;
        selectIngredient(target, false);
        exTabs[target].focus();
      });
    });

    selectIngredient(0, false);
  }

  /* ---------------------------------------------------------------
     Cardápio: filtros por categoria + trilho horizontal com setas
  ---------------------------------------------------------------- */
  var rail = $('[data-rail]');

  if (rail) {
    var viewport = $('[data-rail-viewport]', rail);
    var track = $('.rail__track', rail);
    var dishes = $$('.dish', rail);
    var filters = $$('[data-filter]');
    var railPrev = $('[data-rail-prev]', rail);
    var railNext = $('[data-rail-next]', rail);
    var railProgress = $('[data-rail-progress]', rail);
    var railStatus = $('[data-rail-status]', rail);
    var railTicking = false;

    var visibleDishes = function () {
      return dishes.filter(function (dish) { return !dish.hidden; });
    };

    var updateRail = function () {
      var max = viewport.scrollWidth - viewport.clientWidth;
      if (max <= 2) {
        railProgress.style.width = '100%';
        railProgress.style.transform = 'translateX(0)';
        railPrev.disabled = true;
        railNext.disabled = true;
        return;
      }
      var ratio = Math.min(1, Math.max(viewport.clientWidth / viewport.scrollWidth, 0.14));
      var t = Math.min(1, Math.max(0, viewport.scrollLeft / max));
      railProgress.style.width = (ratio * 100).toFixed(2) + '%';
      railProgress.style.transform = 'translateX(' + (t * ((1 - ratio) / ratio) * 100).toFixed(2) + '%)';
      railPrev.disabled = viewport.scrollLeft <= 6;
      railNext.disabled = viewport.scrollLeft >= max - 2;
    };

    var requestRailUpdate = function () {
      if (railTicking) return;
      railTicking = true;
      window.requestAnimationFrame(function () {
        updateRail();
        railTicking = false;
      });
    };

    filters.forEach(function (btn) {
      btn.addEventListener('click', function () {
        var filter = btn.getAttribute('data-filter');
        filters.forEach(function (f) {
          var active = f === btn;
          f.classList.toggle('is-active', active);
          f.setAttribute('aria-pressed', active ? 'true' : 'false');
        });
        dishes.forEach(function (dish) {
          dish.hidden = filter !== 'todos' && dish.getAttribute('data-category') !== filter;
        });
        try {
          viewport.scrollTo({ left: 0, top: 0, behavior: 'instant' });
        } catch (err) {
          viewport.scrollLeft = 0;
        }
        var count = visibleDishes().length;
        var label = filter === 'todos' ? '' : ' · ' + btn.childNodes[0].textContent.trim();
        if (railStatus) {
          railStatus.textContent = 'Mostrando ' + count + (count === 1 ? ' item' : ' itens') + label;
        }
        window.requestAnimationFrame(updateRail);
      });
    });

    var scrollRail = function (dir) {
      var list = visibleDishes();
      if (!list.length) return;
      var gap = parseFloat(window.getComputedStyle(track).columnGap) || 16;
      var step = list[0].getBoundingClientRect().width + gap;
      viewport.scrollBy({ left: dir * step, behavior: reduceMotion.matches ? 'auto' : 'smooth' });
    };

    if (railPrev) railPrev.addEventListener('click', function () { scrollRail(-1); });
    if (railNext) railNext.addEventListener('click', function () { scrollRail(1); });

    viewport.addEventListener('scroll', requestRailUpdate, { passive: true });
    window.addEventListener('resize', requestRailUpdate);
    window.addEventListener('load', updateRail);
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(updateRail);
    }
    updateRail();
  }

  /* ---------------------------------------------------------------
     Revelação suave ao entrar na viewport (com fallback sem JS)
  ---------------------------------------------------------------- */
  var revealEls = $$('[data-reveal]');

  if ('IntersectionObserver' in window && !reduceMotion.matches) {
    var revealObserver = new IntersectionObserver(function (entries, obs) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          obs.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -6% 0px', threshold: 0 });
    revealEls.forEach(function (el) { revealObserver.observe(el); });
  } else {
    revealEls.forEach(function (el) { el.classList.add('is-visible'); });
  }

  if (reduceMotion.addEventListener) {
    reduceMotion.addEventListener('change', function (e) {
      if (e.matches) revealEls.forEach(function (el) { el.classList.add('is-visible'); });
    });
  }
})();
