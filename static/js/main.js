/* Accessibility tools, auto-scroll, back-to-top, small UI helpers */
(function () {
  'use strict';
  var root = document.documentElement;
  var $ = function (id) { return document.getElementById(id); };
  var store = {
    get: function (k) { try { return localStorage.getItem(k); } catch (e) { return null; } },
    set: function (k, v) { try { localStorage.setItem(k, v); } catch (e) {} }
  };
  var live = $('a11y-status');
  function say(msg) {
    if (!live) return;
    live.textContent = '';
    setTimeout(function () { live.textContent = msg; }, 60);
  }
  function on(id, evt, fn) { var el = $(id); if (el) el.addEventListener(evt, fn); }
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---- Font resizer ---- */
  var MIN = 80, MAX = 160, STEP = 10;
  var size = parseInt(store.get('hms_font'), 10) || 100;
  function setSize(n) {
    size = Math.min(MAX, Math.max(MIN, n));
    root.style.fontSize = size + '%';
    store.set('hms_font', String(size));
    say('Text size ' + size + ' percent');
  }
  on('font-inc', 'click', function () { setSize(size + STEP); });
  on('font-dec', 'click', function () { setSize(size - STEP); });
  on('font-reset', 'click', function () { setSize(100); });

  /* ---- High contrast ---- */
  var cBtn = $('contrast-toggle');
  function syncContrast() {
    if (cBtn) cBtn.setAttribute('aria-pressed', root.classList.contains('hc') ? 'true' : 'false');
  }
  if (cBtn) {
    cBtn.addEventListener('click', function () {
      root.classList.toggle('hc');
      store.set('hms_contrast', root.classList.contains('hc') ? '1' : '0');
      syncContrast();
      say(root.classList.contains('hc') ? 'High contrast on' : 'High contrast off');
    });
    syncContrast();
  }

  /* ---- Auto-scroll ---- */
  var aBtn = $('autoscroll-toggle'), speedSel = $('autoscroll-speed');
  var running = false, rafId = 0, last = 0, acc = 0;
  function frame(ts) {
    if (!running) return;
    var dt = last ? ts - last : 0;
    last = ts;
    acc += (parseInt(speedSel.value, 10) || 60) * dt / 1000;
    var step = Math.floor(acc);
    if (step > 0) { window.scrollBy({ top: step, left: 0, behavior: 'instant' }); acc -= step; }
    if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
      stopAuto('Reached the end of the page. Auto-scroll stopped.');
      return;
    }
    rafId = requestAnimationFrame(frame);
  }
  function startAuto() {
    running = true; last = 0; acc = 0;
    aBtn.setAttribute('aria-pressed', 'true');
    say('Auto-scroll started. Press Escape or scroll to stop.');
    rafId = requestAnimationFrame(frame);
  }
  function stopAuto(msg) {
    if (!running) return;
    running = false; cancelAnimationFrame(rafId);
    aBtn.setAttribute('aria-pressed', 'false');
    say(msg || 'Auto-scroll stopped.');
  }
  if (aBtn && speedSel) {
    aBtn.addEventListener('click', function () { running ? stopAuto() : startAuto(); });
    ['wheel', 'touchstart', 'mousedown'].forEach(function (t) {
      window.addEventListener(t, function (e) {
        if (running && !(e.target.closest && e.target.closest('.a11y-bar'))) stopAuto();
      }, { passive: true });
    });
    window.addEventListener('keydown', function (e) {
      if (!running) return;
      var inBar = e.target.closest && e.target.closest('.a11y-bar');
      if (e.key === 'Escape' || !inBar) stopAuto();
    });
  }

  /* ---- Back to top ---- */
  var topBtn = $('back-to-top');
  if (topBtn) {
    var toggleTop = function () { topBtn.hidden = window.scrollY < 300; };
    window.addEventListener('scroll', toggleTop, { passive: true });
    toggleTop();
    topBtn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      var brand = document.querySelector('.brand');
      if (brand) brand.focus({ preventScroll: true });
    });
  }

  /* ---- In-page anchors: smooth scroll and move keyboard focus ---- */
  document.addEventListener('click', function (e) {
    var a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute('href').length < 2) return;
    var target = document.getElementById(a.getAttribute('href').slice(1));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: reduceMotion ? 'auto' : 'smooth', block: 'start' });
    if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
    target.focus({ preventScroll: true });
  });

  /* ---- Confirm destructive actions ---- */
  document.addEventListener('submit', function (e) {
    var msg = e.target.getAttribute && e.target.getAttribute('data-confirm');
    if (msg && !window.confirm(msg)) e.preventDefault();
  });

  /* ---- Show / hide password ---- */
  document.querySelectorAll('[data-show-password]').forEach(function (box) {
    box.addEventListener('change', function () {
      document.querySelectorAll(box.getAttribute('data-show-password')).forEach(function (input) {
        input.type = box.checked ? 'text' : 'password';
      });
    });
  });
})();

/* ---- Mobile menu toggle ---- */
(function () {
  var btn = document.getElementById('nav-toggle'), nav = document.getElementById('site-nav');
  if (!btn || !nav) return;
  btn.addEventListener('click', function () {
    var open = nav.classList.toggle('open');
    btn.setAttribute('aria-expanded', open ? 'true' : 'false');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape' && nav.classList.contains('open')) {
      nav.classList.remove('open'); btn.setAttribute('aria-expanded', 'false'); btn.focus();
    }
  });
})();

/* ---- Back button: go to the previous page, or the fallback link ---- */
document.addEventListener('click', function (e) {
  var b = e.target.closest && e.target.closest('[data-back]');
  if (!b) return;
  if (window.history.length > 1 && document.referrer && document.referrer.indexOf(location.host) !== -1) {
    e.preventDefault();
    window.history.back();
  }
});
