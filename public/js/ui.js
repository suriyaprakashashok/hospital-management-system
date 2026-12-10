/* Shared UI constants, icons, avatars, formatters, flashes, and shell layout */

export const HOSPITAL_NAME = "CarePoint Hospital";
export const CURRENCY = "₹";
export const ADMIN_BOOTSTRAP_EMAIL = "admin@carepointhospital.example";

export const HOSPITAL = {
  name: HOSPITAL_NAME,
  phone: "0431-4532718",
  mobile: "+91 9876543210",
  email: "info@carepointhospital.example",
  address: "Tiruchirappalli, Tamil Nadu, India",
  hours: "Outpatient: Mon–Sat, 9:00 AM – 5:00 PM · Emergency: 24 hours",
};

export const DEPARTMENTS = [
  ["General Medicine", "stethoscope", "Everyday illnesses, health check-ups and long-term condition care."],
  ["Cardiology", "heart", "Heart screening, ECG and follow-up for blood pressure and heart disease."],
  ["Paediatrics", "child", "Gentle care for newborns, children and teenagers, including vaccinations."],
  ["Orthopaedics", "bone", "Bone, joint and sports injuries, from fractures to rehabilitation."],
  ["Neurology", "brain", "Diagnosis and treatment for headaches, seizures and nerve conditions."],
  ["Emergency & Trauma", "emergency", "A round-the-clock emergency desk with rapid triage."],
  ["Laboratory", "lab", "Blood tests and diagnostics with quick, accurate reporting."],
  ["Pharmacy", "pill", "An in-house pharmacy so prescriptions can be filled before you leave."],
];

export const SLOTS = [];
for (let h = 9; h < 17; h++) {
  for (const m of [0, 30]) {
    SLOTS.push(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`);
  }
}

export const EMAIL_RE = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
export const PHONE_RE = /^[0-9+\-\s]{7,15}$/;
export const MAX_PHOTO_BYTES = 2 * 1024 * 1024;

export function esc(val) {
  return String(val ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

export function telhref(val) {
  return "tel:" + String(val || "").replace(/[^\d+]/g, "");
}

export function slot12(val) {
  const m = /^(\d{2}):(\d{2})$/.exec(String(val || ""));
  if (!m) return val || "—";
  let h = parseInt(m[1], 10);
  const ampm = h >= 12 ? "PM" : "AM";
  h = h % 12 || 12;
  return `${h}:${m[2]} ${ampm}`;
}

export function money(val) {
  const num = Number(val || 0);
  return `${CURRENCY}${num.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function toDateObj(val) {
  if (!val) return null;
  if (typeof val.toDate === "function") return val.toDate();
  if (val instanceof Date) return val;
  if (typeof val === "string") {
    if (/^\d{4}-\d{2}-\d{2}$/.test(val)) {
      const [y, mo, d] = val.split("-").map(Number);
      return new Date(y, mo - 1, d);
    }
    const parsed = new Date(val);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function dt(val, includeTime = true) {
  if (!val) return "—";
  const isDateOnly = typeof val === "string" && /^\d{4}-\d{2}-\d{2}$/.test(val);
  const d = toDateObj(val);
  if (!d) return String(val);
  const datePart = d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
  if (isDateOnly || !includeTime) return datePart;
  const timePart = d.toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit", hour12: true });
  return `${datePart}, ${timePart}`;
}

export function todayIso() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function addDaysIso(days) {
  const d = new Date();
  d.setDate(d.getDate() + days);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function isSameDay(ts) {
  const d = toDateObj(ts);
  if (!d) return false;
  const now = new Date();
  return d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
}

/* ---- Flashes ---- */
let flashQueue = [];

export function flash(message, category = "success") {
  flashQueue.push({ message, category });
}

export function flashAll(errors) {
  for (const msg of errors) flash(msg, "error");
}

export function consumeFlashes() {
  const items = flashQueue;
  flashQueue = [];
  return items;
}

export function renderFlashesHtml(items) {
  if (!items || !items.length) return "";
  return items
    .map(
      (f) =>
        `<div class="alert alert-${esc(f.category)}"${f.category === "error" ? ' role="alert"' : ""}>${esc(f.message)}</div>`
    )
    .join("");
}

/* ---- SVG Icons (exact match to _ui.html) ---- */
export function icon(name, size = 24) {
  const paths = {
    heart: '<path d="M12 21s-7-4.4-9.5-9A5.5 5.5 0 0 1 12 6.5 5.5 5.5 0 0 1 21.5 12C19 16.6 12 21 12 21z"/>',
    child: '<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5c1 1.5 2.2 2.2 3.5 2.2s2.5-.7 3.5-2.2"/><circle cx="9" cy="10" r=".8" fill="currentColor"/><circle cx="15" cy="10" r=".8" fill="currentColor"/>',
    bone: '<path d="M8.5 15.5l7-7"/><circle cx="6.5" cy="17.5" r="2.4"/><circle cx="17.5" cy="6.5" r="2.4"/><circle cx="5.5" cy="14" r="1.6"/><circle cx="18.5" cy="10" r="1.6"/>',
    brain: '<path d="M9 4a3 3 0 0 0-3 3 3 3 0 0 0-2 3 3 3 0 0 0 1.5 2.6A3 3 0 0 0 7 17a3 3 0 0 0 5 1.5V5.5A2.5 2.5 0 0 0 9 4z"/><path d="M15 4a3 3 0 0 1 3 3 3 3 0 0 1 2 3 3 3 0 0 1-1.5 2.6A3 3 0 0 1 17 17a3 3 0 0 1-5 1.5"/>',
    emergency: '<circle cx="12" cy="12" r="9"/><path d="M12 7.5v9M7.5 12h9"/>',
    stethoscope: '<path d="M6 3v6a4 4 0 0 0 8 0V3"/><path d="M10 13v2a4 4 0 0 0 8 0v-1"/><circle cx="18" cy="12" r="2"/>',
    lab: '<path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4a2 2 0 0 0 1.8-3l-5-9V3"/><path d="M7.5 15h9"/>',
    pill: '<rect x="3" y="8.5" width="18" height="7" rx="3.5" transform="rotate(-35 12 12)"/><path d="M9.4 7.8l5.2 8.4"/>',
    phone: '<path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/>',
    mail: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 7l9 6 9-6"/>',
    pin: '<path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/>',
    clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
    calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M3 10h18M8 3v4M16 3v4"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>',
    file: '<path d="M7 3h7l5 5v13H7z"/><path d="M14 3v5h5M10 13h6M10 17h6"/>',
    receipt: '<path d="M6 3h12v18l-3-2-3 2-3-2-3 2z"/><path d="M9 8h6M9 12h6"/>',
    camera: '<path d="M4 8h3l2-3h6l2 3h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    shield: '<path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    "mail-open": '<path d="M3 9l9-6 9 6v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M3 9l9 6 9-6"/>',
  };
  return `<svg class="icon" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${paths[name] || ""}</svg>`;
}

export function avatar(name, photo = null, size = "md", idx = 0) {
  if (photo) {
    return `<img class="avatar avatar-${esc(size)}" src="${esc(photo)}" alt="${size === "sm" ? "" : esc("Photo of " + name)}" loading="lazy">`;
  }
  const parts = String(name || "").replace(/^Dr\.\s+/i, "").trim().split(/\s+/).filter(Boolean);
  const initials = (parts[0]?.[0] || "") + (parts.length > 1 ? parts[parts.length - 1][0] : "");
  const aria = size !== "sm" ? ` role="img" aria-label="${esc(name)}"` : ' aria-hidden="true"';
  return `<span class="avatar avatar-${esc(size)} av-${Math.abs(idx) % 5}"${aria}>${esc(initials.toUpperCase())}</span>`;
}

export function pageBand(title, lead = "") {
  return `<section class="page-band on-dark" aria-labelledby="page-title">
  <div class="container"><h1 id="page-title">${esc(title)}</h1>${lead ? `<p>${esc(lead)}</p>` : ""}</div>
</section>`;
}

/**
 * Validate and compress an uploaded image file (JPG, PNG, WebP <= 2 MB)
 * into a compact Data URL suitable for Firestore storage.
 */
export async function readAndCompressPhoto(file) {
  if (!file || !file.size) return null;
  if (file.size > MAX_PHOTO_BYTES) {
    throw new Error("The photo is too large. The maximum size is 2 MB.");
  }
  const buf = new Uint8Array(await file.slice(0, 12).arrayBuffer());
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isWebp = buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50;
  if (!isJpg && !isPng && !isWebp) {
    throw new Error("The photo must be a JPG, PNG or WebP image.");
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read the selected photo."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("The photo must be a valid JPG, PNG or WebP image."));
      img.onload = () => {
        const maxDim = 256;
        let w = img.naturalWidth || 256;
        let h = img.naturalHeight || 256;
        if (w > maxDim || h > maxDim) {
          const scale = maxDim / Math.max(w, h);
          w = Math.round(w * scale);
          h = Math.round(h * scale);
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL("image/jpeg", 0.82));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });

  if (dataUrl.length > 150000) {
    throw new Error("Compressed photo is still too large. Try a smaller image.");
  }
  return dataUrl;
}

/* ---- Shell Layout (matches templates/base.html) ---- */
export function renderShell({ title, content, path, userProfile, wide = false, flashes = [] }) {
  document.title = `${title} | ${HOSPITAL_NAME}`;
  const role = userProfile?.role || null;
  const currentPath = path;

  const tlink = (href, label) =>
    `<a href="${href}" data-link${currentPath === href ? ' aria-current="page"' : ""}>${esc(label)}</a>`;

  let navHtml = "";
  if (role === "admin") {
    navHtml = `
      ${tlink("/admin/dashboard", "Dashboard")}
      ${tlink("/welcome", "Public website")}
      <span class="user-chip">Admin: ${esc(userProfile.full_name)}</span>
      <button class="btn btn-ghost btn-sm" type="button" id="logout-btn">Sign out</button>
    `;
  } else if (role === "patient") {
    navHtml = `
      ${tlink("/home", "Home")}
      ${tlink("/patient/appointments", "Appointments")}
      ${tlink("/patient/dashboard", "My records")}
      ${tlink("/patient/profile", "My profile")}
      ${tlink("/contact", "Contact")}
      <span class="user-chip">${esc(userProfile.full_name)}</span>
      <button class="btn btn-ghost btn-sm" type="button" id="logout-btn">Sign out</button>
    `;
  } else {
    navHtml = `
      ${tlink("/about", "About")}
      ${tlink("/services", "Services")}
      ${tlink("/our-doctors", "Doctors")}
      ${tlink("/contact", "Contact")}
      <a class="btn btn-ghost btn-sm" href="/login" data-link>Patient login</a>
      <a class="btn btn-ghost btn-sm" href="/admin/login" data-link>Staff login</a>
      <a class="btn btn-sm" href="/signup" data-link>Register</a>
    `;
  }

  const isSidebar = role === "admin" && currentPath.startsWith("/admin/") && currentPath !== "/admin/login";
  const sidebarNav = (href, label) =>
    `<a href="${href}" data-link${currentPath === href || (href === "/admin/doctors" && currentPath.startsWith("/admin/doctors")) || (href === "/admin/patients" && currentPath.startsWith("/admin/patients")) ? ' aria-current="page"' : ""}>${esc(label)}</a>`;

  const shellClass = wide ? "wide-shell" : `shell${isSidebar ? " with-sidebar" : ""}`;
  const noBackPaths = new Set(["/login", "/admin/login", "/home", "/admin/dashboard", "/"]);

  return `
  <a class="skip-link" href="#main-content">Skip to main content</a>

  <div class="topstrip on-dark">
    <div class="container strip-inner">
      <span class="strip-items">
        <a href="${telhref(HOSPITAL.phone)}">${icon("phone", 16)}<span class="sr-only">Telephone: </span>${esc(HOSPITAL.phone)}</a>
        ${HOSPITAL.mobile ? `<a href="${telhref(HOSPITAL.mobile)}">${icon("phone", 16)}<span class="sr-only">Mobile: </span>${esc(HOSPITAL.mobile)}</a>` : ""}
        <a href="mailto:${esc(HOSPITAL.email)}">${icon("mail", 16)}<span class="sr-only">Email: </span>${esc(HOSPITAL.email)}</a>
      </span>
      <span>${icon("clock", 16)} ${esc(HOSPITAL.hours)}</span>
    </div>
  </div>

  <header class="topbar" role="banner">
    <div class="container bar-inner">
      <a class="brand" href="/" data-link>
        <span class="brand-mark" aria-hidden="true">✚</span><span>${esc(HOSPITAL_NAME)}</span>
      </a>
      <button type="button" id="nav-toggle" class="nav-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button>
      <nav id="site-nav" class="topnav" aria-label="Primary">${navHtml}</nav>
    </div>
  </header>

  <div class="${shellClass}">
    ${isSidebar ? `<nav class="sidebar" aria-label="Admin sections">
      ${sidebarNav("/admin/dashboard", "Overview")}
      ${sidebarNav("/admin/patients", "Patients")}
      ${sidebarNav("/admin/appointments", "Appointments")}
      ${sidebarNav("/admin/admissions", "Admissions")}
      ${sidebarNav("/admin/doctors", "Doctors")}
      ${sidebarNav("/admin/payments/new", "Take payment")}
      ${sidebarNav("/admin/payments", "Payment history")}
      ${sidebarNav("/admin/messages", "Messages")}
    </nav>` : ""}

    <main id="main-content" tabindex="-1">
      <div class="flashes" id="flashes" aria-live="polite">${renderFlashesHtml(flashes)}</div>
      ${!noBackPaths.has(currentPath) ? `<div class="back-row"><a class="btn btn-ghost btn-sm back-btn" href="/" data-link data-back>← Back</a></div>` : ""}
      ${content}
    </main>
  </div>

  <footer class="site-footer on-dark" role="contentinfo">
    <div class="container">
      <div class="foot-grid">
        <div>
          <a class="brand" href="/" data-link><span class="brand-mark" aria-hidden="true">✚</span><span>${esc(HOSPITAL_NAME)}</span></a>
          <p>Compassionate care, experienced doctors and a patient portal that keeps your appointments and receipts in one place.</p>
        </div>
        <div>
          <h2>Explore</h2>
          <ul>
            <li><a href="/about" data-link>About us</a></li>
            <li><a href="/services" data-link>Departments &amp; services</a></li>
            <li><a href="/our-doctors" data-link>Our doctors</a></li>
            <li><a href="/contact" data-link>Contact us</a></li>
            <li><a href="/admin/login" data-link>Staff login</a></li>
          </ul>
        </div>
        <div>
          <h2>Contact us</h2>
          <ul>
            <li>${icon("phone", 18)}<span>Telephone: <a href="${telhref(HOSPITAL.phone)}">${esc(HOSPITAL.phone)}</a></span></li>
            ${HOSPITAL.mobile ? `<li>${icon("phone", 18)}<span>Mobile: <a href="${telhref(HOSPITAL.mobile)}">${esc(HOSPITAL.mobile)}</a></span></li>` : ""}
            <li>${icon("mail", 18)}<span>Email: <a href="mailto:${esc(HOSPITAL.email)}">${esc(HOSPITAL.email)}</a></span></li>
            <li>${icon("pin", 18)}<span>${esc(HOSPITAL.address)}</span></li>
            <li>${icon("clock", 18)}<span>${esc(HOSPITAL.hours)}</span></li>
          </ul>
        </div>
      </div>
      <div class="foot-bottom"><span>© ${esc(HOSPITAL_NAME)}. All rights reserved.</span><span>In an emergency, call your local emergency number.</span></div>
    </div>
  </footer>
  <button type="button" id="back-to-top" aria-label="Back to top" hidden>↑</button>
  `;
}
