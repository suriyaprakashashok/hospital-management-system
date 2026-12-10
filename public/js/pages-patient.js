import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { db } from "./firebase-config.js";
import {
  HOSPITAL,
  PHONE_RE,
  SLOTS,
  addDaysIso,
  avatar,
  dt,
  esc,
  flash,
  flashAll,
  icon,
  money,
  readAndCompressPhoto,
  slot12,
  toDateObj,
  todayIso,
} from "./ui.js";

export async function renderPatientHome(ctx) {
  const uid = ctx.user.uid;
  const p = ctx.userProfile;
  const today = todayIso();

  const [apSnap, admSnap, paySnap] = await Promise.all([
    getDocs(query(collection(db, "appointments"), where("patientId", "==", uid), orderBy("apptDate", "desc"), orderBy("slot", "desc"))),
    getDocs(query(collection(db, "admissions"), where("patientId", "==", uid), orderBy("admittedOn", "desc"))),
    getDocs(query(collection(db, "payments"), where("patientId", "==", uid), orderBy("paidAt", "desc"))),
  ]);

  const upcoming = apSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .filter((a) => (a.status === "Pending" || a.status === "Confirmed") && a.apptDate >= today)
    .sort((a, b) => a.apptDate.localeCompare(b.apptDate) || a.slot.localeCompare(b.slot))
    .slice(0, 3);

  const admissions = admSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const current = admissions.find((a) => a.status === "Admitted") || null;
  const lastPaymentDoc = paySnap.docs[0];
  const lastPayment = lastPaymentDoc ? { id: lastPaymentDoc.id, ...lastPaymentDoc.data() } : null;

  const todayFormatted = new Date().toLocaleDateString("en-GB", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  });

  const upcomingHtml = upcoming.length
    ? `${upcoming
        .map((a) => {
          const d = toDateObj(a.apptDate);
          const dayNum = d ? String(d.getDate()).padStart(2, "0") : "";
          const mon = d ? d.toLocaleDateString("en-GB", { month: "short" }) : "";
          return `<div class="appt">
        <div class="when"><b>${esc(dayNum)}</b>${esc(mon)}</div>
        <div><strong>${esc(a.doctorName)}</strong><br><span class="muted">${esc(a.specialization)} · ${esc(slot12(a.slot))}</span></div>
        <span class="badge ${a.status === "Confirmed" ? "badge-ok" : "badge-warn"}" style="margin-left:auto">${esc(a.status)}</span>
      </div>`;
        })
        .join("")}
      <p class="mt"><a href="/patient/appointments" data-link>Manage appointments</a></p>`
    : `<p class="empty">No upcoming visits. <a href="/patient/appointments" data-link>Book one now</a>.</p>`;

  return {
    title: "My home",
    html: `
<section class="welcome on-dark" aria-labelledby="wl">
  ${avatar(p.full_name, p.photo, "xl")}
  <div class="grow">
    <h1 id="wl">Welcome back, ${esc(p.full_name.split(" ")[0])}</h1>
    <p>${esc(todayFormatted)}</p>
    <div class="chips">
      <span class="chip">${icon("user", 16)} Patient ID ${esc(p.patientCode || uid.slice(0, 6).toUpperCase())}</span>
      <span class="chip">${icon("calendar", 16)} ${upcoming.length} upcoming visit${upcoming.length === 1 ? "" : "s"}</span>
      ${current ? `<span class="chip">${icon("emergency", 16)} Currently admitted</span>` : ""}
    </div>
  </div>
  <a class="btn btn-sun" href="/patient/appointments" data-link>Book appointment</a>
</section>

<h2 class="sr-only">Quick actions</h2>
<div class="tiles">
  <a class="tile" href="/patient/appointments" data-link><span class="ico">${icon("calendar", 24)}</span><strong>Appointments</strong><span class="sub">Book or cancel a visit</span></a>
  <a class="tile" href="/patient/dashboard" data-link><span class="ico">${icon("file", 24)}</span><strong>My records</strong><span class="sub">Admissions &amp; receipts</span></a>
  <a class="tile" href="/patient/profile" data-link><span class="ico">${icon("camera", 24)}</span><strong>My profile</strong><span class="sub">Details and photo</span></a>
  <a class="tile" href="/our-doctors" data-link><span class="ico">${icon("stethoscope", 24)}</span><strong>Our doctors</strong><span class="sub">Find a specialist</span></a>
  <a class="tile" href="/contact" data-link><span class="ico">${icon("phone", 24)}</span><strong>Contact us</strong><span class="sub">${esc(HOSPITAL.phone)}</span></a>
</div>

<div class="grid-2">
  <section class="card" aria-labelledby="up">
    <h2 id="up">Upcoming appointments</h2>
    ${upcomingHtml}
  </section>
  <section class="card" aria-labelledby="st">
    <h2 id="st">Your care at a glance</h2>
    ${
      current
        ? `<dl class="facts"><dt>Status</dt><dd><span class="badge badge-warn">Admitted</span></dd><dt>Doctor</dt><dd>${esc(current.doctorName)}</dd><dt>Ward</dt><dd>${esc(current.ward)}</dd><dt>Since</dt><dd>${esc(dt(current.admittedOn))}</dd></dl>`
        : `<p class="muted">You are not currently admitted.</p>`
    }
    ${
      lastPayment
        ? `<hr style="border:0;border-top:1px solid var(--border);margin:1rem 0">
      <p style="margin:0">Latest receipt <strong>${esc(lastPayment.receiptNo)}</strong> for ${esc(money(lastPayment.amountDue))} on ${esc(dt(lastPayment.paidAt))}.
        <a href="/patient/receipt/${encodeURIComponent(lastPayment.id)}" data-link>View receipt</a></p>`
        : ""
    }
  </section>
</div>`,
  };
}

export async function renderPatientAppointments(ctx) {
  const uid = ctx.user.uid;
  const p = ctx.userProfile;
  const preDoctorId = ctx.searchParams.get("doctor_id") || "";
  const minDate = todayIso();
  const maxDate = addDaysIso(90);

  const [apSnap, docSnap] = await Promise.all([
    getDocs(query(collection(db, "appointments"), where("patientId", "==", uid), orderBy("apptDate", "desc"), orderBy("slot", "desc"))),
    getDocs(query(collection(db, "doctors_public"), where("available", "==", true))),
  ]);

  const appointments = apSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const doctors = docSnap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));

  const badgeMap = { Pending: "badge-warn", Confirmed: "badge-ok", Completed: "badge-info", Cancelled: "badge-bad" };

  return {
    title: "Appointments",
    html: `
<div class="page-head"><h1>Appointments</h1></div>

<section class="card" aria-labelledby="bk">
  <h2 id="bk">Book an appointment</h2>
  <form id="book-appt-form">
    <div class="form-grid">
      <div class="field"><label for="doctor_id">Doctor</label>
        <select id="doctor_id" name="doctor_id" required>
          <option value="">Select a doctor…</option>
          ${doctors.map((d) => `<option value="${esc(d.id)}"${preDoctorId === d.id ? " selected" : ""}>${esc(d.full_name)} – ${esc(d.specialization)}</option>`).join("")}
        </select></div>
      <div class="field"><label for="appt_date">Date</label>
        <input id="appt_date" name="appt_date" type="date" required min="${minDate}" max="${maxDate}"></div>
      <div class="field"><label for="slot">Time</label>
        <select id="slot" name="slot" required>
          <option value="">Select a time…</option>
          ${SLOTS.map((s) => `<option value="${s}">${esc(slot12(s))}</option>`).join("")}
        </select></div>
      <div class="field"><label for="reason">Reason for visit</label>
        <input id="reason" name="reason" required maxlength="255"></div>
    </div>
    <button class="btn" type="submit" id="appt-submit">Request appointment</button>
  </form>
</section>

<section aria-labelledby="my-ap">
  <h2 id="my-ap">My appointments</h2>
  ${
    appointments.length
      ? `<div class="table-wrap"><table>
    <caption class="sr-only">Your appointments, newest first</caption>
    <thead><tr><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Doctor</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
    <tbody>${appointments
      .map(
        (a) => `<tr>
      <td>${esc(dt(a.apptDate, false))}</td>
      <td>${esc(slot12(a.slot))}</td>
      <td>${esc(a.doctorName)}<br><span class="muted">${esc(a.specialization)}</span></td>
      <td>${esc(a.reason)}</td>
      <td><span class="badge ${badgeMap[a.status] || "badge-off"}">${esc(a.status)}</span></td>
      <td class="actions">${
        a.status === "Pending" || a.status === "Confirmed"
          ? `<form class="cancel-appt-form" data-id="${esc(a.id)}" data-slot-key="${esc(a.slotKey || "")}" data-confirm="Cancel this appointment?">
              <button class="btn btn-ghost btn-sm" type="submit">Cancel<span class="sr-only"> appointment on ${esc(dt(a.apptDate, false))}</span></button>
            </form>`
          : ""
      }</td>
    </tr>`
      )
      .join("")}</tbody></table></div>`
      : `<p class="empty card">You haven't booked anything yet. Use the form above to request your first appointment.</p>`
  }
</section>`,
    onMount() {
      const form = document.getElementById("book-appt-form");
      const btn = document.getElementById("appt-submit");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const doctorId = String(fd.get("doctor_id") || "");
        const apptDate = String(fd.get("appt_date") || "");
        const slot = String(fd.get("slot") || "");
        const reason = String(fd.get("reason") || "").trim();
        const docObj = doctors.find((d) => d.id === doctorId);

        const errors = [];
        if (!docObj) errors.push("Select an available doctor.");
        if (!/^\d{4}-\d{2}-\d{2}$/.test(apptDate) || !SLOTS.includes(slot)) {
          errors.push("Choose a valid date and time slot.");
        } else {
          const when = new Date(`${apptDate}T${slot}:00`);
          if (Number.isNaN(when.getTime()) || when <= new Date() || apptDate > maxDate) {
            errors.push("Choose a time in the future, within the next 90 days.");
          }
        }
        if (reason.length < 3 || reason.length > 255) {
          errors.push("Tell us the reason for your visit (3–255 characters).");
        }
        if (errors.length) {
          flashAll(errors);
          ctx.renderFlashes();
          return;
        }

        btn.disabled = true;
        const slotKey = `${doctorId}_${apptDate}_${slot}`;
        const slotRef = doc(db, "appointment_slots", slotKey);
        const apptRef = doc(collection(db, "appointments"));

        try {
          await runTransaction(db, async (tx) => {
            const slotSnap = await tx.get(slotRef);
            if (slotSnap.exists()) {
              throw new Error("SLOT_TAKEN");
            }
            tx.set(slotRef, {
              doctorId,
              apptDate,
              slot,
              bookedBy: uid,
              appointmentId: apptRef.id,
              createdAt: serverTimestamp(),
            });
            tx.set(apptRef, {
              patientId: uid,
              patientName: p.full_name,
              patientPhone: p.phone,
              doctorId,
              doctorName: docObj.full_name,
              specialization: docObj.specialization,
              apptDate,
              slot,
              slotKey,
              reason,
              status: "Pending",
              createdAt: serverTimestamp(),
            });
          });
          flash("Appointment requested. The front desk will confirm it shortly.", "success");
          ctx.reload();
        } catch (err) {
          flash(
            err.message === "SLOT_TAKEN"
              ? "That slot is already booked. Please choose another time."
              : err.message || "Could not request appointment.",
            "error"
          );
          ctx.renderFlashes();
          btn.disabled = false;
        }
      });

      document.querySelectorAll(".cancel-appt-form").forEach((cform) => {
        cform.addEventListener("submit", async (e) => {
          e.preventDefault();
          const apptId = cform.dataset.id;
          const slotKey = cform.dataset.slotKey;
          try {
            const batch = writeBatch(db);
            batch.update(doc(db, "appointments", apptId), { status: "Cancelled" });
            if (slotKey) {
              batch.delete(doc(db, "appointment_slots", slotKey));
            }
            await batch.commit();
            flash("Appointment cancelled.", "success");
            ctx.reload();
          } catch (err) {
            flash(err.message || "Could not cancel appointment.", "error");
            ctx.renderFlashes();
          }
        });
      });
    },
  };
}

export async function renderPatientDashboard(ctx) {
  const uid = ctx.user.uid;
  const p = ctx.userProfile;

  const [admSnap, paySnap] = await Promise.all([
    getDocs(query(collection(db, "admissions"), where("patientId", "==", uid), orderBy("admittedOn", "desc"))),
    getDocs(query(collection(db, "payments"), where("patientId", "==", uid), orderBy("paidAt", "desc"))),
  ]);

  const admissions = admSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const payments = paySnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const totalPaid = payments.reduce((sum, item) => sum + Number(item.amountDue || 0), 0);
  const current = admissions.find((a) => a.status === "Admitted") || null;

  return {
    title: "My dashboard",
    html: `
<div class="page-head"><h1>Hello, ${esc(p.full_name.split(" ")[0])}</h1></div>

<section class="stats" aria-label="Summary">
  <div class="stat"><span class="num">${current ? "Admitted" : "Not admitted"}</span><span class="label">Current status</span></div>
  <div class="stat"><span class="num">${admissions.length}</span><span class="label">Admissions on record</span></div>
  <div class="stat"><span class="num">${esc(money(totalPaid))}</span><span class="label">Total paid in cash</span></div>
</section>

<div class="grid-2">
  <section class="card" aria-labelledby="prof">
    <h2 id="prof">My details</h2>
    <p><span class="cell-person">${avatar(p.full_name, p.photo, "lg")}<a href="/patient/profile" data-link>Edit profile &amp; photo</a></span></p>
    <dl class="facts">
      <dt>Patient ID</dt><dd>${esc(p.patientCode || uid.slice(0, 6).toUpperCase())}</dd>
      <dt>Email</dt><dd>${esc(p.email)}</dd>
      <dt>Phone</dt><dd>${esc(p.phone)}</dd>
      <dt>Date of birth</dt><dd>${esc(dt(p.dob, false))}</dd>
      <dt>Gender</dt><dd>${esc(p.gender)}</dd>
      <dt>Address</dt><dd>${esc(p.address)}</dd>
    </dl>
  </section>
  <section class="card" aria-labelledby="cur">
    <h2 id="cur">Current admission</h2>
    ${
      current
        ? `<dl class="facts">
      <dt>Doctor</dt><dd>${esc(current.doctorName)} (${esc(current.specialization)})</dd>
      <dt>Ward</dt><dd>${esc(current.ward)}</dd>
      <dt>Reason</dt><dd>${esc(current.reason)}</dd>
      <dt>Since</dt><dd>${esc(dt(current.admittedOn))}</dd>
    </dl>`
        : `<p class="empty">You are not currently admitted.</p>`
    }
  </section>
</div>

<section class="card" aria-labelledby="hist">
  <h2 id="hist">Admission history</h2>
  ${
    admissions.length
      ? `<div class="table-wrap"><table>
    <caption class="sr-only">Your admissions, newest first</caption>
    <thead><tr><th scope="col">Admitted</th><th scope="col">Discharged</th><th scope="col">Doctor</th><th scope="col">Ward</th><th scope="col">Reason</th><th scope="col">Status</th></tr></thead>
    <tbody>${admissions
      .map(
        (a) => `<tr><td>${esc(dt(a.admittedOn))}</td><td>${esc(dt(a.dischargedOn))}</td><td>${esc(a.doctorName)}</td><td>${esc(a.ward)}</td><td>${esc(a.reason)}</td>
      <td><span class="badge ${a.status === "Admitted" ? "badge-warn" : "badge-ok"}">${esc(a.status)}</span></td></tr>`
      )
      .join("")}</tbody></table></div>`
      : `<p class="empty">No admissions yet.</p>`
  }
</section>

<section class="card" aria-labelledby="pays">
  <h2 id="pays">My receipts</h2>
  ${
    payments.length
      ? `<div class="table-wrap"><table>
    <caption class="sr-only">Your cash payments, newest first</caption>
    <thead><tr><th scope="col">Receipt</th><th scope="col">Date</th><th scope="col">Treatment</th><th scope="col">Amount</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
    <tbody>${payments
      .map(
        (pay) => `<tr><th scope="row">${esc(pay.receiptNo)}</th><td>${esc(dt(pay.paidAt))}</td><td>${esc(pay.description)}</td><td>${esc(money(pay.amountDue))}</td>
      <td><a href="/patient/receipt/${encodeURIComponent(pay.id)}" data-link>View receipt<span class="sr-only"> ${esc(pay.receiptNo)}</span></a></td></tr>`
      )
      .join("")}</tbody></table></div>`
      : `<p class="empty">No payments yet. Receipts appear here after you pay at the front desk.</p>`
  }
</section>`,
  };
}

export async function renderProfile(ctx, targetPatient, adminMode = false) {
  const patient = targetPatient;
  return {
    title: adminMode ? "Edit patient" : "My profile",
    html: `
<div class="page-head">
  <h1>${adminMode ? `Edit patient ${esc(patient.patientCode || patient.uid.slice(0, 6).toUpperCase())}` : "My profile"}</h1>
  ${adminMode ? '<a class="btn btn-ghost" href="/admin/patients" data-link>Back to patients</a>' : ""}
</div>

<section class="card" aria-labelledby="ph">
  <h2 id="ph">Photo</h2>
  <div class="photo-box">
    ${avatar(patient.full_name, patient.photo, "lg")}
    <div class="grow">
      <form id="photo-form">
        <label for="photo">${patient.photo ? "Change photo" : "Upload a photo"}</label>
        <input id="photo" name="photo" type="file" accept="image/jpeg,image/png,image/webp" required aria-describedby="photo-hint">
        <div class="hint muted" id="photo-hint">JPG, PNG or WebP, up to 2 MB. A clear, front-facing photo works best.</div>
        <div class="btn-row mt"><button class="btn btn-sm" type="submit">Save photo</button></div>
      </form>
      ${
        patient.photo
          ? `<form id="remove-photo-form" class="mt" data-confirm="Remove this photo?">
        <button class="btn btn-ghost btn-sm" type="submit">Remove photo</button>
      </form>`
          : ""
      }
    </div>
  </div>
</section>

<section class="card" aria-labelledby="dt">
  <h2 id="dt">Details</h2>
  <form id="details-form">
    <div class="form-grid">
      <div class="field full"><label for="full_name">Full name</label><input id="full_name" name="full_name" required maxlength="100" value="${esc(patient.full_name)}"></div>
      <div class="field"><label for="email">Email (cannot be changed)</label><input id="email" value="${esc(patient.email)}" readonly></div>
      <div class="field"><label for="phone">Phone</label><input id="phone" name="phone" type="tel" required maxlength="15" value="${esc(patient.phone)}"></div>
      ${
        adminMode
          ? `<div class="field"><label for="dob">Date of birth</label><input id="dob" name="dob" type="date" required value="${esc(patient.dob)}"></div>
      <div class="field"><label for="gender">Gender</label><select id="gender" name="gender" required>${["Male", "Female", "Other"].map((g) => `<option${patient.gender === g ? " selected" : ""}>${g}</option>`).join("")}</select></div>`
          : `<div class="field"><label for="dob">Date of birth</label><input id="dob" value="${esc(dt(patient.dob, false))}" readonly></div>
      <div class="field"><label for="gender">Gender</label><input id="gender" value="${esc(patient.gender)}" readonly></div>`
      }
      <div class="field full"><label for="address">Address</label><textarea id="address" name="address" required maxlength="255">${esc(patient.address)}</textarea></div>
    </div>
    <button class="btn" type="submit">Save details</button>
  </form>
</section>`,
    onMount() {
      const targetRef = doc(db, "users", patient.uid);

      document.getElementById("photo-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const file = document.getElementById("photo")?.files?.[0];
        if (!file) return;
        try {
          const photoData = await readAndCompressPhoto(file);
          await updateDoc(targetRef, { photo: photoData });
          if (!adminMode) await ctx.refreshUser();
          flash("Details saved.", "success");
          ctx.reload();
        } catch (err) {
          flash(err.message || "Could not save photo.", "error");
          ctx.renderFlashes();
        }
      });

      document.getElementById("remove-photo-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        try {
          await updateDoc(targetRef, { photo: null });
          if (!adminMode) await ctx.refreshUser();
          flash("Photo removed.", "success");
          ctx.reload();
        } catch (err) {
          flash(err.message || "Could not remove photo.", "error");
          ctx.renderFlashes();
        }
      });

      document.getElementById("details-form")?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(e.target);
        const fullName = String(fd.get("full_name") || "").trim();
        const phone = String(fd.get("phone") || "").trim();
        const address = String(fd.get("address") || "").trim();
        const dob = String(fd.get("dob") || "").trim();
        const gender = String(fd.get("gender") || "").trim();

        const errors = [];
        if (fullName.length < 2 || fullName.length > 100) errors.push("Enter the full name (2–100 characters).");
        if (!PHONE_RE.test(phone)) errors.push("Enter a valid phone number (7–15 digits).");
        if (address.length < 5 || address.length > 255) errors.push("Enter an address (5–255 characters).");
        if (adminMode) {
          const todayStr = todayIso();
          if (!/^\d{4}-\d{2}-\d{2}$/.test(dob) || dob > todayStr || Number(dob.slice(0, 4)) < 1900) {
            errors.push("Enter a valid date of birth.");
          }
          if (!["Male", "Female", "Other"].includes(gender)) errors.push("Select a gender.");
        }
        if (errors.length) {
          flashAll(errors);
          ctx.renderFlashes();
          return;
        }
        try {
          const updates = adminMode
            ? { full_name: fullName, phone, address, dob, gender }
            : { full_name: fullName, phone, address };
          await updateDoc(targetRef, updates);
          if (!adminMode) await ctx.refreshUser();
          flash("Details saved.", "success");
          ctx.reload();
        } catch (err) {
          flash(err.message || "Could not save details.", "error");
          ctx.renderFlashes();
        }
      });
    },
  };
}
