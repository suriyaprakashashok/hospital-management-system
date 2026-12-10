/* Accessibility tools, back-to-top, mobile nav, and UI helpers */
let globalDelegatedBound = false;

export function bindGlobalA11y() {
  if (globalDelegatedBound) return;
  globalDelegatedBound = true;

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* In-page anchors: smooth scroll and move keyboard focus */
  document.addEventListener("click", (e) => {
    const a = e.target.closest && e.target.closest('a[href^="#"]');
    if (!a || a.getAttribute("href").length < 2) return;
    const target = document.getElementById(a.getAttribute("href").slice(1));
    if (!target) return;
    e.preventDefault();
    target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth", block: "start" });
    if (!target.hasAttribute("tabindex")) target.setAttribute("tabindex", "-1");
    target.focus({ preventScroll: true });
  });

  /* Confirm destructive actions */
  document.addEventListener("submit", (e) => {
    const msg = e.target.getAttribute && e.target.getAttribute("data-confirm");
    if (msg && !window.confirm(msg)) {
      e.preventDefault();
      e.stopImmediatePropagation();
    }
  }, true);

  /* Back button */
  document.addEventListener("click", (e) => {
    const b = e.target.closest && e.target.closest("[data-back]");
    if (!b) return;
    if (window.history.length > 1 && document.referrer && document.referrer.indexOf(location.host) !== -1) {
      e.preventDefault();
      window.history.back();
    }
  });

  /* Escape closes open mobile menu */
  document.addEventListener("keydown", (e) => {
    const btn = document.getElementById("nav-toggle");
    const nav = document.getElementById("site-nav");
    if (e.key === "Escape" && nav && nav.classList.contains("open")) {
      nav.classList.remove("open");
      if (btn) {
        btn.setAttribute("aria-expanded", "false");
        btn.focus();
      }
    }
  });

  /* Back to top visibility */
  window.addEventListener("scroll", () => {
    const topBtn = document.getElementById("back-to-top");
    if (topBtn) topBtn.hidden = window.scrollY < 300;
  }, { passive: true });
}

export function bindPageA11y() {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Mobile menu toggle */
  const btn = document.getElementById("nav-toggle");
  const nav = document.getElementById("site-nav");
  if (btn && nav) {
    btn.addEventListener("click", () => {
      const open = nav.classList.toggle("open");
      btn.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }

  /* Back to top click */
  const topBtn = document.getElementById("back-to-top");
  if (topBtn) {
    topBtn.hidden = window.scrollY < 300;
    topBtn.addEventListener("click", () => {
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
      const brand = document.querySelector(".brand");
      if (brand) brand.focus({ preventScroll: true });
    });
  }

  /* Show / hide password */
  document.querySelectorAll("[data-show-password]").forEach((box) => {
    box.addEventListener("change", () => {
      document.querySelectorAll(box.getAttribute("data-show-password")).forEach((input) => {
        input.type = box.checked ? "text" : "password";
      });
    });
  });
}
