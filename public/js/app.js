import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { bindGlobalA11y, bindPageA11y } from "./a11y.js";
import { auth, db } from "./firebase-config.js";
import {
  renderAdminAdmissions,
  renderAdminAppointments,
  renderAdminDashboard,
  renderAdminDoctors,
  renderAdminMessages,
  renderAdminPatientEdit,
  renderAdminPatients,
  renderAdminPaymentNew,
  renderAdminPayments,
} from "./pages-admin.js";
import {
  renderPatientAppointments,
  renderPatientDashboard,
  renderPatientHome,
  renderProfile,
} from "./pages-patient.js";
import {
  renderAbout,
  renderContact,
  renderError,
  renderLogin,
  renderPublicDoctors,
  renderReceipt,
  renderServices,
  renderSignup,
  renderWelcome,
} from "./pages-public.js";
import { consumeFlashes, flash, renderFlashesHtml, renderShell } from "./ui.js";

const appEl = document.getElementById("app");
let currentUser = null;
let currentProfile = null;
let authReady = false;
let renderSeq = 0;

async function fetchProfile(uid) {
  if (!uid) return null;
  const snap = await getDoc(doc(db, "users", uid));
  return snap.exists() ? { uid: snap.id, ...snap.data() } : null;
}

async function refreshUser() {
  currentUser = auth.currentUser;
  currentProfile = currentUser ? await fetchProfile(currentUser.uid) : null;
}

function navigate(url, { replace = false } = {}) {
  if (replace) {
    window.history.replaceState({}, "", url);
  } else {
    window.history.pushState({}, "", url);
  }
  window.scrollTo(0, 0);
  renderCurrentRoute();
}

function renderFlashesInline() {
  const el = document.getElementById("flashes");
  if (el) {
    el.innerHTML = renderFlashesHtml(consumeFlashes());
  }
}

async function resolveRoute(path, ctx) {
  // Root redirect (matches app.py index())
  if (path === "/") {
    if (ctx.userProfile?.role === "admin") {
      navigate("/admin/dashboard", { replace: true });
      return null;
    }
    if (ctx.userProfile?.role === "patient") {
      navigate("/home", { replace: true });
      return null;
    }
    navigate("/login", { replace: true });
    return null;
  }

  // Public routes
  if (path === "/welcome") return renderWelcome(ctx);
  if (path === "/about") return renderAbout(ctx);
  if (path === "/services") return renderServices(ctx);
  if (path === "/our-doctors") return renderPublicDoctors(ctx);
  if (path === "/contact") return renderContact(ctx);
  if (path === "/login") return renderLogin(ctx, false);
  if (path === "/admin/login") return renderLogin(ctx, true);
  if (path === "/signup") return renderSignup(ctx, false);

  // Patient guard
  const requirePatient = () => {
    if (ctx.userProfile?.role !== "patient") {
      flash("Please sign in to continue.", "error");
      navigate("/login", { replace: true });
      return false;
    }
    return true;
  };

  // Admin guard
  const requireAdmin = () => {
    if (ctx.userProfile?.role !== "admin") {
      flash("Please sign in to continue.", "error");
      navigate("/admin/login", { replace: true });
      return false;
    }
    return true;
  };

  // Patient routes
  if (path === "/home") return requirePatient() ? renderPatientHome(ctx) : null;
  if (path === "/patient/appointments") return requirePatient() ? renderPatientAppointments(ctx) : null;
  if (path === "/patient/dashboard") return requirePatient() ? renderPatientDashboard(ctx) : null;
  if (path === "/patient/profile") return requirePatient() ? renderProfile(ctx, ctx.userProfile, false) : null;

  let m = /^\/patient\/receipt\/([^/]+)$/.exec(path);
  if (m) return requirePatient() ? renderReceipt(ctx, decodeURIComponent(m[1]), "/patient/dashboard") : null;

  // Admin routes
  if (path === "/admin/dashboard") return requireAdmin() ? renderAdminDashboard(ctx) : null;
  if (path === "/admin/patients") return requireAdmin() ? renderAdminPatients(ctx) : null;
  if (path === "/admin/patients/new") return requireAdmin() ? renderSignup(ctx, true) : null;

  m = /^\/admin\/patients\/([^/]+)\/edit$/.exec(path);
  if (m) return requireAdmin() ? renderAdminPatientEdit(ctx, decodeURIComponent(m[1])) : null;

  if (path === "/admin/admissions") return requireAdmin() ? renderAdminAdmissions(ctx) : null;
  if (path === "/admin/doctors") return requireAdmin() ? renderAdminDoctors(ctx, null) : null;

  m = /^\/admin\/doctors\/([^/]+)\/edit$/.exec(path);
  if (m) return requireAdmin() ? renderAdminDoctors(ctx, decodeURIComponent(m[1])) : null;

  if (path === "/admin/payments") return requireAdmin() ? renderAdminPayments(ctx) : null;
  if (path === "/admin/payments/new") return requireAdmin() ? renderAdminPaymentNew(ctx) : null;

  m = /^\/admin\/receipt\/([^/]+)$/.exec(path);
  if (m) return requireAdmin() ? renderReceipt(ctx, decodeURIComponent(m[1]), "/admin/payments") : null;

  if (path === "/admin/messages") return requireAdmin() ? renderAdminMessages(ctx) : null;

  return renderError(404, "Page not found.");
}

async function renderCurrentRoute() {
  if (!authReady) return;
  const seq = ++renderSeq;
  const rawPath = window.location.pathname.replace(/\/+$/, "") || "/";
  const searchParams = new URLSearchParams(window.location.search);

  const ctx = {
    user: currentUser,
    userProfile: currentProfile,
    path: rawPath,
    searchParams,
    navigate,
    reload: () => renderCurrentRoute(),
    fetchProfile,
    refreshUser,
    renderFlashes: renderFlashesInline,
  };

  let page;
  try {
    page = await resolveRoute(rawPath, ctx);
  } catch (err) {
    console.error(err);
    page = renderError(500, err?.message || "Something went wrong on our side.");
  }
  if (!page || seq !== renderSeq) return;

  const flashes = consumeFlashes();
  appEl.innerHTML = renderShell({
    title: page.title || "CarePoint Hospital",
    content: page.html || "",
    path: rawPath,
    userProfile: currentProfile,
    wide: Boolean(page.wide),
    flashes,
  });

  bindPageA11y();
  document.getElementById("logout-btn")?.addEventListener("click", async () => {
    await signOut(auth);
    await refreshUser();
    flash("You have been signed out.", "success");
    navigate("/login", { replace: true });
  });

  if (typeof page.onMount === "function") {
    page.onMount();
  }
}

bindGlobalA11y();

/* Intercept internal [data-link] clicks for smooth SPA routing */
document.addEventListener("click", (e) => {
  const link = e.target.closest && e.target.closest("a[data-link]");
  if (!link) return;
  if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey || link.target === "_blank") return;
  const href = link.getAttribute("href");
  if (!href || href.startsWith("http") || href.startsWith("mailto:") || href.startsWith("tel:")) return;
  e.preventDefault();
  navigate(href);
});

window.addEventListener("popstate", () => renderCurrentRoute());

onAuthStateChanged(auth, async (user) => {
  currentUser = user;
  try {
    currentProfile = user ? await fetchProfile(user.uid) : null;
  } catch (_) {
    currentProfile = null;
  }
  authReady = true;
  renderCurrentRoute();
});
