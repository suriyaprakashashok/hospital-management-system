import {
  createUserWithEmailAndPassword,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  where,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { auth, db, withSecondaryAuth } from "./firebase-config.js";
import {
  ADMIN_BOOTSTRAP_EMAIL,
  DEPARTMENTS,
  EMAIL_RE,
  HOSPITAL,
  HOSPITAL_NAME,
  PHONE_RE,
  avatar,
  dt,
  esc,
  flash,
  flashAll,
  icon,
  money,
  pageBand,
  readAndCompressPhoto,
  telhref,
} from "./ui.js";

async function loadPublicDoctors() {
  const q = query(collection(db, "doctors_public"), where("available", "==", true));
  const snap = await getDocs(q);
  return snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.specialization || "").localeCompare(b.specialization || "") || (a.full_name || "").localeCompare(b.full_name || ""));
}

export async function renderWelcome(ctx) {
  let doctors = [];
  try {
    const all = await loadPublicDoctors();
    doctors = all.slice(0, 4);
  } catch (_) {
    doctors = [];
  }

  const role = ctx.userProfile?.role;
  const heroBtns =
    role === "patient"
      ? `<a class="btn btn-sun" href="/patient/appointments" data-link>Book an appointment</a>
         <a class="btn btn-light" href="/home" data-link>Go to my home</a>`
      : role === "admin"
        ? `<a class="btn btn-sun" href="/admin/dashboard" data-link>Open admin dashboard</a>`
        : `<a class="btn btn-sun" href="/signup" data-link>Create patient account</a>
           <a class="btn btn-light" href="/login" data-link>Patient login</a>`;

  const deptCards = DEPARTMENTS.map(
    ([name, ic, text]) => `<article class="svc"><span class="ico">${icon(ic, 26)}</span><h3>${esc(name)}</h3><p>${esc(text)}</p></article>`
  ).join("");

  const doctorSection = doctors.length
    ? `<section class="section" aria-labelledby="doc-title">
  <div class="container">
    <div class="section-head"><h2 id="doc-title">Meet some of our doctors</h2><p>Available for appointments now.</p></div>
    <div class="grid-4">
      ${doctors
        .map(
          (d, idx) => `<article class="doc-card">
        ${avatar(d.full_name, null, "lg", idx)}
        <h3>${esc(d.full_name)}</h3><p class="spec">${esc(d.specialization)}</p>
        <a class="btn btn-ghost btn-sm" href="/patient/appointments?doctor_id=${encodeURIComponent(d.id)}" data-link>Book with ${esc(d.full_name)}</a>
      </article>`
        )
        .join("")}
    </div>
    <p class="mt"><a class="btn btn-ghost" href="/our-doctors" data-link>View all doctors</a></p>
  </div>
</section>`
    : "";

  return {
    title: "Home",
    wide: true,
    html: `
<section class="hero-band on-dark" aria-labelledby="hero-title">
  <div class="container hero-grid">
    <div class="hero-copy">
      <h1 id="hero-title">Caring for you and your family, every hour of the day.</h1>
      <p class="lead">${esc(HOSPITAL_NAME)} brings experienced doctors, a 24-hour emergency desk and a simple patient portal together, so booking a visit and keeping your receipts takes minutes.</p>
      <div class="btn-row">
        ${heroBtns}
        <a class="btn btn-light" href="${telhref(HOSPITAL.phone)}">${icon("phone", 18)} Call ${esc(HOSPITAL.phone)}</a>
      </div>
      <ul class="hero-points">
        <li>${icon("emergency", 20)} 24-hour emergency desk</li>
        <li>${icon("calendar", 20)} Online appointments</li>
        <li>${icon("receipt", 20)} Digital &amp; printed receipts</li>
      </ul>
    </div>
    <img class="hero-img" src="/img/hero.svg" alt="A hospital building with a smiling doctor standing in front of it" width="640" height="540">
  </div>
</section>

<section class="quick" aria-label="Quick links">
  <div class="container quick-grid">
    <a class="quick-card emerg" href="${telhref(HOSPITAL.phone)}">
      <span class="ico">${icon("emergency", 26)}</span>
      <span><strong>Emergency &amp; enquiries</strong><span class="sub">Call ${esc(HOSPITAL.phone)} any time.</span></span>
    </a>
    <a class="quick-card" href="/patient/appointments" data-link>
      <span class="ico">${icon("calendar", 26)}</span>
      <span><strong>Book an appointment</strong><span class="sub">Choose your doctor, date and time.</span></span>
    </a>
    <a class="quick-card" href="/our-doctors" data-link>
      <span class="ico">${icon("stethoscope", 26)}</span>
      <span><strong>Find a doctor</strong><span class="sub">Browse our specialists.</span></span>
    </a>
  </div>
</section>

<section class="section" aria-labelledby="svc-title">
  <div class="container">
    <div class="section-head">
      <h2 id="svc-title">Departments for every stage of life</h2>
      <p>From a routine check-up to round-the-clock emergency care, our teams work together so you don't have to repeat yourself.</p>
    </div>
    <div class="grid-4">${deptCards}</div>
    <p class="mt"><a class="btn btn-ghost" href="/services" data-link>See all services</a></p>
  </div>
</section>

<section class="section alt" aria-labelledby="why-title">
  <div class="container split">
    <img src="/img/about.svg" alt="A heart with a pulse line beside an appointment confirmation and a secure records badge" width="560" height="440" loading="lazy">
    <div>
      <h2 id="why-title">Why families choose ${esc(HOSPITAL_NAME)}</h2>
      <p class="muted">Good medicine should feel straightforward. We keep the process clear from the first phone call to the final receipt.</p>
      <ul class="checklist">
        <li>${icon("check", 20)}<span><strong>Experienced, qualified doctors</strong><br><span class="muted">Specialists across the major departments.</span></span></li>
        <li>${icon("check", 20)}<span><strong>One simple patient portal</strong><br><span class="muted">Book visits, see admissions and download receipts.</span></span></li>
        <li>${icon("check", 20)}<span><strong>Clear cash billing</strong><br><span class="muted">Every payment shows the change returned on a numbered receipt.</span></span></li>
        <li>${icon("check", 20)}<span><strong>Designed for everyone</strong><br><span class="muted">Large text, high contrast and full keyboard support.</span></span></li>
      </ul>
    </div>
  </div>
</section>

${doctorSection}

<section class="section alt" aria-labelledby="how-title">
  <div class="container">
    <div class="section-head"><h2 id="how-title">Your visit in three steps</h2></div>
    <ol class="steps">
      <li><h3>Create your account</h3><p>Register once with your details and, if you like, a photo for your patient profile.</p></li>
      <li><h3>Book your appointment</h3><p>Pick a doctor, a date and a time slot. The front desk confirms it for you.</p></li>
      <li><h3>Visit, pay and keep your receipt</h3><p>Pay in cash at the desk. Your receipt appears in your portal straight away.</p></li>
    </ol>
  </div>
</section>

<section class="section" aria-labelledby="cta-title">
  <div class="container">
    <div class="cta-band on-dark">
      <div><h2 id="cta-title">Need to speak to someone now?</h2><p>Call ${esc(HOSPITAL.phone)}${HOSPITAL.mobile ? ` or ${esc(HOSPITAL.mobile)}` : ""}, or send us a message.</p></div>
      <div class="btn-row"><a class="btn btn-sun" href="${telhref(HOSPITAL.phone)}">${icon("phone", 18)} Call now</a><a class="btn btn-light" href="/contact" data-link>Send a message</a></div>
    </div>
  </div>
</section>`,
  };
}

export function renderAbout() {
  const mapsQuery = encodeURIComponent(`${HOSPITAL_NAME} ${HOSPITAL.address}`);
  return {
    title: "About us",
    wide: true,
    html: `
${pageBand(`About ${HOSPITAL_NAME}`, "A hospital built around clear communication, skilled doctors and respect for every patient.")}
<section class="section" aria-labelledby="mission">
  <div class="container split">
    <div>
      <h2 id="mission">Our mission</h2>
      <p>We exist to give every patient timely, honest and compassionate care. That means short waits where we can manage them, plain-language explanations, and a billing process you can follow line by line.</p>
      <p>Our doctors, nurses and front-desk team work as one unit, and our patient portal keeps your appointments, admissions and receipts in a single place.</p>
      <div class="btn-row"><a class="btn" href="/services" data-link>Our services</a><a class="btn btn-ghost" href="/contact" data-link>Contact us</a></div>
    </div>
    <img src="/img/about.svg" alt="A heart with a pulse line beside an appointment confirmation and a secure records badge" width="560" height="440">
  </div>
</section>
<section class="section alt" aria-labelledby="values">
  <div class="container">
    <div class="section-head"><h2 id="values">What we stand for</h2></div>
    <div class="grid-4">
      <article class="svc"><span class="ico">${icon("heart", 26)}</span><h3>Compassion</h3><p>We treat people, not just conditions, and we listen before we advise.</p></article>
      <article class="svc"><span class="ico">${icon("shield", 26)}</span><h3>Safety &amp; privacy</h3><p>Your records are private. Only you and authorised staff can see them.</p></article>
      <article class="svc"><span class="ico">${icon("file", 26)}</span><h3>Transparency</h3><p>Costs are explained up front and every payment is recorded on a receipt.</p></article>
      <article class="svc"><span class="ico">${icon("user", 26)}</span><h3>Access for all</h3><p>Adjustable text, high contrast and keyboard-friendly pages are built in.</p></article>
    </div>
  </div>
</section>
<section class="section" aria-labelledby="visit">
  <div class="container">
    <div class="cta-band on-dark">
      <div><h2 id="visit">Visit us</h2><p>${esc(HOSPITAL.address)} · ${esc(HOSPITAL.hours)}</p></div>
      <a class="btn btn-sun" href="https://www.google.com/maps/search/?api=1&amp;query=${mapsQuery}" target="_blank" rel="noopener">${icon("pin", 18)} Get directions</a>
    </div>
  </div>
</section>`,
  };
}

export function renderServices() {
  const deptCards = DEPARTMENTS.map(
    ([name, ic, text]) => `<article class="svc"><span class="ico">${icon(ic, 26)}</span><h3>${esc(name)}</h3><p>${esc(text)}</p></article>`
  ).join("");
  return {
    title: "Services",
    wide: true,
    html: `
${pageBand("Departments & services", "Specialist care under one roof, with an emergency desk that never closes.")}
<section class="section" aria-label="All departments">
  <div class="container"><div class="grid-4">${deptCards}</div></div>
</section>
<section class="section alt" aria-labelledby="inc">
  <div class="container split">
    <div>
      <h2 id="inc">Patient services</h2>
      <ul class="checklist">
        <li>${icon("check", 20)}<span><strong>Online appointments</strong><br><span class="muted">Request a slot with the doctor you choose.</span></span></li>
        <li>${icon("check", 20)}<span><strong>Admission &amp; ward care</strong><br><span class="muted">Our front desk handles admission and discharge.</span></span></li>
        <li>${icon("check", 20)}<span><strong>Cash payment with receipt</strong><br><span class="muted">Itemised, numbered receipts you can print or save.</span></span></li>
        <li>${icon("check", 20)}<span><strong>Records in your portal</strong><br><span class="muted">See your admissions and receipts any time.</span></span></li>
      </ul>
      <div class="btn-row mt"><a class="btn" href="/patient/appointments" data-link>Book an appointment</a><a class="btn btn-ghost" href="/our-doctors" data-link>Meet our doctors</a></div>
    </div>
    <img src="/img/hero.svg" alt="A hospital building with a smiling doctor standing in front of it" style="background:linear-gradient(135deg,#0b1f3a,#143a9e);padding:1rem" width="640" height="540" loading="lazy">
  </div>
</section>`,
  };
}

export async function renderPublicDoctors() {
  let doctors = [];
  try {
    doctors = await loadPublicDoctors();
  } catch (_) {
    doctors = [];
  }
  const body = doctors.length
    ? `<div class="grid-4">${doctors
        .map(
          (d, idx) => `<article class="doc-card">
        ${avatar(d.full_name, null, "lg", idx)}
        <h2 style="font-size:1.1rem;margin:.7rem 0 0">${esc(d.full_name)}</h2><p class="spec">${esc(d.specialization)}</p>
        <a class="btn btn-sm" href="/patient/appointments?doctor_id=${encodeURIComponent(d.id)}" data-link>Book appointment<span class="sr-only"> with ${esc(d.full_name)}</span></a>
      </article>`
        )
        .join("")}</div>`
    : `<p class="empty card">Our doctors' list will appear here soon. Please <a href="/contact" data-link>contact us</a> to book.</p>`;

  return {
    title: "Our doctors",
    wide: true,
    html: `${pageBand("Our doctors", "Experienced specialists who are available for appointments.")}<section class="section" aria-label="Doctors"><div class="container">${body}</div></section>`,
  };
}

export function renderContact(ctx) {
  const mapsQuery = encodeURIComponent(`${HOSPITAL_NAME} ${HOSPITAL.address}`);
  return {
    title: "Contact us",
    wide: true,
    html: `
${pageBand("Contact us", "Call, email or send a message. We usually reply within one working day.")}
<section class="section" aria-label="Contact details and form">
  <div class="container contact-grid">
    <div class="card" aria-labelledby="det">
      <h2 id="det">Get in touch</h2>
      <ul class="contact-list">
        <li><span class="ico">${icon("phone", 22)}</span><span><strong>Telephone</strong><a href="${telhref(HOSPITAL.phone)}">${esc(HOSPITAL.phone)}</a></span></li>
        ${HOSPITAL.mobile ? `<li><span class="ico">${icon("phone", 22)}</span><span><strong>Mobile</strong><a href="${telhref(HOSPITAL.mobile)}">${esc(HOSPITAL.mobile)}</a></span></li>` : ""}
        <li><span class="ico">${icon("mail", 22)}</span><span><strong>Email</strong><a href="mailto:${esc(HOSPITAL.email)}">${esc(HOSPITAL.email)}</a></span></li>
        <li><span class="ico">${icon("pin", 22)}</span><span><strong>Address</strong>${esc(HOSPITAL.address)}<br><a href="https://www.google.com/maps/search/?api=1&amp;query=${mapsQuery}" target="_blank" rel="noopener">Get directions</a></span></li>
        <li><span class="ico">${icon("clock", 22)}</span><span><strong>Hours</strong>${esc(HOSPITAL.hours)}</span></li>
      </ul>
    </div>
    <div class="card" aria-labelledby="msg">
      <h2 id="msg">Send us a message</h2>
      <form id="contact-form">
        <div class="hp" aria-hidden="true"><label for="website">Leave this field empty</label><input id="website" name="website" tabindex="-1" autocomplete="off"></div>
        <div class="form-grid">
          <div class="field"><label for="name">Your name</label><input id="name" name="name" required maxlength="100" autocomplete="name"></div>
          <div class="field"><label for="email">Email</label><input id="email" name="email" type="email" required maxlength="120" autocomplete="email"></div>
          <div class="field"><label for="phone">Phone (optional)</label><input id="phone" name="phone" type="tel" maxlength="15" autocomplete="tel"></div>
          <div class="field"><label for="subject">Subject</label><input id="subject" name="subject" required maxlength="150"></div>
          <div class="field full"><label for="message">Message</label><textarea id="message" name="message" required minlength="10" maxlength="2000"></textarea></div>
        </div>
        <button class="btn" type="submit">Send message</button>
      </form>
      <p class="muted mt">For emergencies please call ${esc(HOSPITAL.phone)} instead of writing to us.</p>
    </div>
  </div>
</section>`,
    onMount() {
      const form = document.getElementById("contact-form");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        if (String(fd.get("website") || "").trim()) {
          flash("Thank you. Your message has been sent.", "success");
          ctx.reload();
          return;
        }
        const data = {
          name: String(fd.get("name") || "").trim(),
          email: String(fd.get("email") || "").trim().toLowerCase(),
          phone: String(fd.get("phone") || "").trim(),
          subject: String(fd.get("subject") || "").trim(),
          message: String(fd.get("message") || "").trim(),
        };
        const errors = [];
        if (data.name.length < 2 || data.name.length > 100) errors.push("Enter your name.");
        if (!EMAIL_RE.test(data.email) || data.email.length > 120) errors.push("Enter a valid email address so we can reply.");
        if (data.phone && !PHONE_RE.test(data.phone)) errors.push("Enter a valid phone number or leave it blank.");
        if (data.subject.length < 3 || data.subject.length > 150) errors.push("Enter a subject (3–150 characters).");
        if (data.message.length < 10 || data.message.length > 2000) errors.push("Write a message of 10–2000 characters.");
        if (errors.length) {
          flashAll(errors);
          ctx.renderFlashes();
          return;
        }
        try {
          await addDoc(collection(db, "contact_messages"), {
            name: data.name,
            email: data.email,
            phone: data.phone || null,
            subject: data.subject,
            message: data.message,
            isRead: false,
            createdAt: serverTimestamp(),
          });
          flash("Thank you. Your message has been sent and we will reply soon.", "success");
          ctx.reload();
        } catch (err) {
          flash(err.message || "Could not send message. Please try again.", "error");
          ctx.renderFlashes();
        }
      });
    },
  };
}

export function renderLogin(ctx, isAdmin = false) {
  if (ctx.userProfile?.role === (isAdmin ? "admin" : "patient")) {
    ctx.navigate(isAdmin ? "/admin/dashboard" : "/home", { replace: true });
    return null;
  }
  return {
    title: isAdmin ? "Staff login" : "Patient login",
    html: `
<section class="auth-split" aria-labelledby="login-title">
  <div class="auth-aside on-dark">
    <h2>${isAdmin ? "Staff portal" : "Welcome back"}</h2>
    <p>${isAdmin ? "Manage patients, admissions, doctors, appointments and cash payments." : "Sign in to book appointments, see your admissions and download receipts."}</p>
    <img src="/img/hero.svg" alt="" width="640" height="540">
  </div>
  <div class="auth-main">
    <h1 id="login-title">${isAdmin ? "Staff sign in" : "Patient sign in"}</h1>
    <form id="login-form">
      <div class="field">
        <label for="identifier">${isAdmin ? "Username or email" : "Email address"}</label>
        <input id="identifier" name="identifier" required autofocus type="${isAdmin ? "text" : "email"}" autocomplete="${isAdmin ? "username" : "email"}">
      </div>
      <div class="field">
        <label for="password">Password</label>
        <input id="password" name="password" type="password" required autocomplete="current-password">
      </div>
      <div class="field check"><input type="checkbox" id="show-pw" data-show-password="#password"><label for="show-pw">Show password</label></div>
      <button class="btn" type="submit" id="login-submit">Sign in</button>
    </form>
    <p class="mt muted">
      ${isAdmin ? 'Not staff? <a href="/login" data-link>Patient login</a>' : 'New here? <a href="/signup" data-link>Create an account</a> · <a href="/admin/login" data-link>Staff login</a>'}
    </p>
  </div>
</section>`,
    onMount() {
      const form = document.getElementById("login-form");
      const btn = document.getElementById("login-submit");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const rawIdent = String(document.getElementById("identifier").value || "").trim();
        const password = String(document.getElementById("password").value || "");
        const email = isAdmin && rawIdent.toLowerCase() === "admin" ? ADMIN_BOOTSTRAP_EMAIL : rawIdent.toLowerCase();
        if (!EMAIL_RE.test(email)) {
          flash("Incorrect credentials. Check your details and try again.", "error");
          ctx.renderFlashes();
          return;
        }
        btn.disabled = true;
        try {
          const cred = await signInWithEmailAndPassword(auth, email, password);
          let profile = await ctx.fetchProfile(cred.user.uid);
          if (!profile && isAdmin && email === ADMIN_BOOTSTRAP_EMAIL) {
            profile = {
              uid: cred.user.uid,
              role: "admin",
              patientCode: "ADMIN-1",
              full_name: "System Administrator",
              email: ADMIN_BOOTSTRAP_EMAIL,
              phone: HOSPITAL.phone,
              dob: "1990-01-01",
              gender: "Other",
              address: HOSPITAL.address,
              photo: null,
              createdAt: serverTimestamp(),
            };
            await setDoc(doc(db, "users", cred.user.uid), profile);
          }
          const expected = isAdmin ? "admin" : "patient";
          if (!profile || profile.role !== expected) {
            await signOut(auth);
            flash("Incorrect credentials. Check your details and try again.", "error");
            ctx.renderFlashes();
            btn.disabled = false;
            return;
          }
          await ctx.refreshUser();
          flash(`Welcome, ${profile.full_name}.`, "success");
          ctx.navigate(isAdmin ? "/admin/dashboard" : "/home", { replace: true });
        } catch (_) {
          flash("Incorrect credentials. Check your details and try again.", "error");
          ctx.renderFlashes();
          btn.disabled = false;
        }
      });
    },
  };
}

export function renderSignup(ctx, adminMode = false) {
  return {
    title: adminMode ? "Register patient" : "Create account",
    html: `
<section class="auth-split" style="max-width:1100px" aria-labelledby="su-title">
  <div class="auth-aside on-dark">
    <h2>${adminMode ? "Register a walk-in patient" : `Join ${esc(HOSPITAL_NAME)}`}</h2>
    <p>${adminMode ? "Give the patient the temporary password so they can sign in later." : "One account for appointments, admissions and receipts. Adding a photo is optional."}</p>
    <img src="/img/about.svg" alt="" width="560" height="440">
  </div>
  <div class="auth-main">
    <h1 id="su-title">${adminMode ? "Register a patient" : "Create your patient account"}</h1>
    <p class="muted">All fields are required except the photo.</p>
    <form id="signup-form">
      <div class="form-grid">
        <div class="field full"><label for="full_name">Full name</label>
          <input id="full_name" name="full_name" required maxlength="100" autocomplete="name"></div>
        <div class="field"><label for="email">Email address</label>
          <input id="email" name="email" type="email" required maxlength="120" autocomplete="email"></div>
        <div class="field"><label for="phone">Phone</label>
          <input id="phone" name="phone" type="tel" required maxlength="15" autocomplete="tel"></div>
        <div class="field"><label for="dob">Date of birth</label>
          <input id="dob" name="dob" type="date" required autocomplete="bday"></div>
        <div class="field"><label for="gender">Gender</label>
          <select id="gender" name="gender" required>
            <option value="">Select…</option>
            <option>Male</option><option>Female</option><option>Other</option>
          </select></div>
        <div class="field full"><label for="address">Address</label>
          <textarea id="address" name="address" required maxlength="255" autocomplete="street-address"></textarea></div>
        <div class="field full"><label for="photo">Profile photo (optional)</label>
          <input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="photo-hint">
          <div class="hint" id="photo-hint">JPG, PNG or WebP, up to 2 MB.</div></div>
        <div class="field"><label for="password">${adminMode ? "Temporary password" : "Password"}</label>
          <input id="password" name="password" type="password" required minlength="8" autocomplete="new-password" aria-describedby="pw-hint">
          <div class="hint" id="pw-hint">At least 8 characters with a letter and a number.</div></div>
        <div class="field"><label for="confirm_password">Confirm password</label>
          <input id="confirm_password" name="confirm_password" type="password" required minlength="8" autocomplete="new-password"></div>
        <div class="field check full"><input type="checkbox" id="show-pw" data-show-password="#password, #confirm_password"><label for="show-pw">Show passwords</label></div>
      </div>
      <div class="btn-row">
        <button class="btn" type="submit" id="su-submit">${adminMode ? "Register patient" : "Create account"}</button>
        ${adminMode ? '<a class="btn btn-ghost" href="/admin/patients" data-link>Cancel</a>' : ""}
      </div>
    </form>
    ${!adminMode ? '<p class="mt muted">Already registered? <a href="/login" data-link>Sign in</a></p>' : ""}
  </div>
</section>`,
    onMount() {
      const form = document.getElementById("signup-form");
      const btn = document.getElementById("su-submit");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const data = {
          full_name: String(fd.get("full_name") || "").trim(),
          email: String(fd.get("email") || "").trim().toLowerCase(),
          phone: String(fd.get("phone") || "").trim(),
          dob: String(fd.get("dob") || "").trim(),
          gender: String(fd.get("gender") || "").trim(),
          address: String(fd.get("address") || "").trim(),
        };
        const password = String(fd.get("password") || "");
        const confirm = String(fd.get("confirm_password") || "");
        const errors = [];
        if (data.full_name.length < 2 || data.full_name.length > 100) errors.push("Enter the patient's full name (2–100 characters).");
        if (!EMAIL_RE.test(data.email) || data.email.length > 120) errors.push("Enter a valid email address.");
        if (!PHONE_RE.test(data.phone)) errors.push("Enter a valid phone number (7–15 digits).");
        const todayStr = new Date().toISOString().slice(0, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(data.dob) || data.dob > todayStr || Number(data.dob.slice(0, 4)) < 1900) {
          errors.push("Enter a valid date of birth.");
        }
        if (!["Male", "Female", "Other"].includes(data.gender)) errors.push("Select a gender.");
        if (data.address.length < 5 || data.address.length > 255) errors.push("Enter an address (5–255 characters).");
        if (password.length < 8 || !/[A-Za-z]/.test(password) || !/\d/.test(password)) {
          errors.push("Password must be at least 8 characters and include a letter and a number.");
        }
        if (password !== confirm) errors.push("Passwords do not match.");

        let photoData = null;
        try {
          const file = document.getElementById("photo")?.files?.[0];
          if (file) photoData = await readAndCompressPhoto(file);
        } catch (err) {
          errors.push(err.message);
        }
        if (errors.length) {
          flashAll(errors);
          ctx.renderFlashes();
          return;
        }

        btn.disabled = true;
        try {
          const createPatientRecord = async (targetAuth, targetDb) => {
            const cred = await createUserWithEmailAndPassword(targetAuth, data.email, password);
            await updateProfile(cred.user, { displayName: data.full_name });
            const code = "P-" + cred.user.uid.slice(0, 6).toUpperCase();
            await setDoc(doc(targetDb, "users", cred.user.uid), {
              uid: cred.user.uid,
              role: "patient",
              patientCode: code,
              full_name: data.full_name,
              email: data.email,
              phone: data.phone,
              dob: data.dob,
              gender: data.gender,
              address: data.address,
              photo: photoData,
              createdAt: serverTimestamp(),
            });
          };

          if (adminMode) {
            await withSecondaryAuth(createPatientRecord);
            flash(`Patient ${data.full_name} registered.`, "success");
            ctx.navigate("/admin/patients");
          } else {
            await createPatientRecord(auth, db);
            await signOut(auth);
            await ctx.refreshUser();
            flash("Account created. You can now sign in.", "success");
            ctx.navigate("/login");
          }
        } catch (err) {
          const msg =
            err.code === "auth/email-already-in-use"
              ? "An account with this email already exists."
              : err.message || "Could not create account.";
          flash(msg, "error");
          ctx.renderFlashes();
          btn.disabled = false;
        }
      });
    },
  };
}

export async function renderReceipt(ctx, paymentId, backHref) {
  const snap = await getDoc(doc(db, "payments", paymentId));
  if (!snap.exists()) {
    return renderError(404, "Receipt not found.");
  }
  const p = snap.data();
  if (ctx.userProfile.role !== "admin" && p.patientId !== ctx.user.uid) {
    return renderError(404, "Receipt not found.");
  }
  return {
    title: `Receipt ${p.receiptNo}`,
    html: `
<div class="page-head no-print">
  <h1>Receipt</h1>
  <div class="btn-row">
    <button class="btn" type="button" id="print-btn">Print receipt</button>
    <a class="btn btn-ghost" href="${esc(backHref)}" data-link>Back</a>
  </div>
</div>
<article class="receipt" aria-label="Cash payment receipt ${esc(p.receiptNo)}">
  <h1>${esc(HOSPITAL_NAME)}</h1>
  <p class="sub">${esc(HOSPITAL.address)}</p>
  <p class="sub">Tel: ${esc(HOSPITAL.phone)} · ${esc(HOSPITAL.email)}</p>
  <p class="sub"><strong>Official cash receipt</strong></p>
  <hr>
  <div class="row"><span>Receipt no.</span><strong>${esc(p.receiptNo)}</strong></div>
  <div class="row"><span>Date</span><span>${esc(dt(p.paidAt))}</span></div>
  <div class="row"><span>Patient</span><span>${esc(p.patientName)}</span></div>
  <div class="row"><span>Patient ID</span><span>${esc(p.patientCode || p.patientId)}</span></div>
  ${p.admissionId ? `<div class="row"><span>Admission</span><span>#${esc(p.admissionId.slice(0, 6).toUpperCase())} · ${esc(p.ward || "")}</span></div>` : ""}
  <hr>
  <div class="row"><span>Treatment</span><span>${esc(p.description)}</span></div>
  <hr>
  <div class="row total"><span>Amount due</span><span>${esc(money(p.amountDue))}</span></div>
  <div class="row"><span>Cash received</span><span>${esc(money(p.cashReceived))}</span></div>
  <div class="row total"><span>Change returned</span><span>${esc(money(p.changeReturned))}</span></div>
  <div class="row"><span>Payment method</span><span>${esc(p.paymentMethod || "Cash")}</span></div>
  <hr>
  <div class="row"><span>Received by</span><span>${esc(p.cashierName || "—")}</span></div>
  <p class="thanks">Thank you. Please keep this receipt.</p>
</article>`,
    onMount() {
      document.getElementById("print-btn")?.addEventListener("click", () => window.print());
    },
  };
}

export function renderError(code = 404, message = "The request could not be completed.") {
  return {
    title: `Error ${code}`,
    html: `
<section class="card auth-card" aria-labelledby="err-title">
  <h1 id="err-title">${code === 404 ? "Page not found" : "Something went wrong"} (${code})</h1>
  <p>${esc(message)}</p>
  <a class="btn" href="/" data-link>Go to home page</a>
</section>`,
  };
}
