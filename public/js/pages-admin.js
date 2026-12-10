import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  updateDoc,
  where,
  writeBatch,
} from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { db } from "./firebase-config.js";
import { renderProfile } from "./pages-patient.js";
import { renderError } from "./pages-public.js";
import {
  CURRENCY,
  EMAIL_RE,
  PHONE_RE,
  avatar,
  dt,
  esc,
  flash,
  flashAll,
  isSameDay,
  money,
  slot12,
} from "./ui.js";

const APPT_STATUSES = ["Pending", "Confirmed", "Completed", "Cancelled"];
const APPT_TRANSITIONS = {
  Pending: ["Confirmed", "Cancelled"],
  Confirmed: ["Completed", "Cancelled"],
};

export async function ensureSampleDoctors() {
  const existing = await getDocs(query(collection(db, "doctors"), limit(1)));
  if (!existing.empty) return;
  const samples = [
    { full_name: "Dr. Meera Krishnan", specialization: "General Medicine", phone: "9840011111", email: "meera@example.com", available: true },
    { full_name: "Dr. Arjun Rao", specialization: "Cardiology", phone: "9840022222", email: "arjun@example.com", available: true },
    { full_name: "Dr. Sana Iqbal", specialization: "Pediatrics", phone: "9840033333", email: "sana@example.com", available: true },
  ];
  const batch = writeBatch(db);
  for (const s of samples) {
    const ref = doc(collection(db, "doctors"));
    const pubRef = doc(db, "doctors_public", ref.id);
    batch.set(ref, { ...s, createdAt: serverTimestamp() });
    batch.set(pubRef, { full_name: s.full_name, specialization: s.specialization, available: s.available, createdAt: serverTimestamp() });
  }
  await batch.commit();
}

export async function renderAdminDashboard() {
  await ensureSampleDoctors().catch(() => {});

  const [patSnap, docSnap, pendingApSnap, unreadMsgSnap, admSnap, paySnap] = await Promise.all([
    getDocs(query(collection(db, "users"), where("role", "==", "patient"))),
    getDocs(collection(db, "doctors")),
    getDocs(query(collection(db, "appointments"), where("status", "==", "Pending"))),
    getDocs(query(collection(db, "contact_messages"), where("isRead", "==", false))),
    getDocs(query(collection(db, "admissions"), orderBy("admittedOn", "desc"))),
    getDocs(query(collection(db, "payments"), orderBy("paidAt", "desc"))),
  ]);

  const admissionsAll = admSnap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const paymentsAll = paySnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const admittedCount = admissionsAll.filter((a) => a.status === "Admitted").length;
  const todayTotal = paymentsAll.filter((p) => isSameDay(p.paidAt)).reduce((s, p) => s + Number(p.amountDue || 0), 0);
  const overallTotal = paymentsAll.reduce((s, p) => s + Number(p.amountDue || 0), 0);

  const recentAdm = admissionsAll.slice(0, 5);
  const recentPay = paymentsAll.slice(0, 5);

  return {
    title: "Admin dashboard",
    html: `
<div class="page-head">
  <h1>Overview</h1>
  <div class="btn-row">
    <a class="btn" href="/admin/payments/new" data-link>Take cash payment</a>
    <a class="btn btn-ghost" href="/admin/admissions" data-link>Admit patient</a>
  </div>
</div>

<section class="stats" aria-label="Key figures">
  <div class="stat"><span class="num">${patSnap.size}</span><span class="label">Registered patients</span></div>
  <div class="stat"><span class="num">${admittedCount}</span><span class="label">Currently admitted</span></div>
  <div class="stat"><span class="num">${docSnap.size}</span><span class="label">Doctors</span></div>
  <a class="stat" href="/admin/appointments?status=Pending" data-link><span class="num">${pendingApSnap.size}</span><span class="label">Appointments to confirm</span></a>
  <a class="stat" href="/admin/messages" data-link><span class="num">${unreadMsgSnap.size}</span><span class="label">Unread messages</span></a>
  <div class="stat"><span class="num">${esc(money(todayTotal))}</span><span class="label">Collected today</span></div>
  <div class="stat"><span class="num">${esc(money(overallTotal))}</span><span class="label">Collected overall</span></div>
</section>

<div class="grid-2">
  <section class="card" aria-labelledby="ra">
    <h2 id="ra">Recent admissions</h2>
    ${
      recentAdm.length
        ? `<div class="table-wrap"><table>
      <caption class="sr-only">Five most recent admissions</caption>
      <thead><tr><th scope="col">Patient</th><th scope="col">Doctor</th><th scope="col">Ward</th><th scope="col">Status</th></tr></thead>
      <tbody>${recentAdm
        .map(
          (a) => `<tr><td>${esc(a.patientName)}</td><td>${esc(a.doctorName)}</td><td>${esc(a.ward)}</td>
        <td><span class="badge ${a.status === "Admitted" ? "badge-warn" : "badge-ok"}">${esc(a.status)}</span></td></tr>`
        )
        .join("")}</tbody></table></div>`
        : `<p class="empty">No admissions yet. <a href="/admin/admissions" data-link>Admit a patient</a>.</p>`
    }
  </section>

  <section class="card" aria-labelledby="rp">
    <h2 id="rp">Recent payments</h2>
    ${
      recentPay.length
        ? `<div class="table-wrap"><table>
      <caption class="sr-only">Five most recent cash payments</caption>
      <thead><tr><th scope="col">Receipt</th><th scope="col">Patient</th><th scope="col">Amount</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
      <tbody>${recentPay
        .map(
          (p) => `<tr><td>${esc(p.receiptNo)}</td><td>${esc(p.patientName)}</td><td>${esc(money(p.amountDue))}</td>
        <td><a href="/admin/receipt/${encodeURIComponent(p.id)}" data-link>View<span class="sr-only"> receipt ${esc(p.receiptNo)}</span></a></td></tr>`
        )
        .join("")}</tbody></table></div>`
        : `<p class="empty">No payments recorded yet.</p>`
    }
  </section>
</div>`,
  };
}

export async function renderAdminPatients(ctx) {
  const qText = (ctx.searchParams.get("q") || "").trim();
  const snap = await getDocs(query(collection(db, "users"), where("role", "==", "patient"), orderBy("createdAt", "desc"), limit(300)));
  let patients = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  if (qText) {
    const needle = qText.toLowerCase();
    patients = patients.filter(
      (p) =>
        (p.full_name || "").toLowerCase().includes(needle) ||
        (p.email || "").toLowerCase().includes(needle) ||
        (p.phone || "").toLowerCase().includes(needle)
    );
  }

  return {
    title: "Patients",
    html: `
<div class="page-head">
  <h1>Patients</h1>
  <a class="btn" href="/admin/patients/new" data-link>Register patient</a>
</div>
<form class="search" id="patient-search-form" role="search" aria-label="Search patients">
  <label class="sr-only" for="q">Search by name, email or phone</label>
  <input id="q" name="q" type="search" value="${esc(qText)}" placeholder="Search by name, email or phone">
  <button class="btn" type="submit">Search</button>
  ${qText ? '<a class="btn btn-ghost" href="/admin/patients" data-link>Clear</a>' : ""}
</form>
${
  patients.length
    ? `<div class="table-wrap"><table>
  <caption class="sr-only">Registered patients</caption>
  <thead><tr><th scope="col">ID</th><th scope="col">Name</th><th scope="col">Email</th><th scope="col">Phone</th>
    <th scope="col">Born</th><th scope="col">Gender</th><th scope="col">Registered</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
  <tbody>${patients
    .map(
      (p, idx) => `<tr><td>${esc(p.patientCode || p.id.slice(0, 6).toUpperCase())}</td>
    <th scope="row"><span class="cell-person">${avatar(p.full_name, p.photo, "sm", idx)}${esc(p.full_name)}</span></th>
    <td>${esc(p.email)}</td><td>${esc(p.phone)}</td>
    <td>${esc(dt(p.dob, false))}</td><td>${esc(p.gender)}</td><td>${esc(dt(p.createdAt))}</td>
    <td class="actions">
      <a class="btn btn-ghost btn-sm" href="/admin/patients/${encodeURIComponent(p.id)}/edit" data-link>Edit<span class="sr-only"> ${esc(p.full_name)}</span></a>
      <a class="btn btn-ghost btn-sm" href="/admin/admissions?patient_id=${encodeURIComponent(p.id)}" data-link>Admit<span class="sr-only"> ${esc(p.full_name)}</span></a>
      <a class="btn btn-ghost btn-sm" href="/admin/payments/new?patient_id=${encodeURIComponent(p.id)}" data-link>Take payment<span class="sr-only"> from ${esc(p.full_name)}</span></a>
    </td></tr>`
    )
    .join("")}</tbody></table></div>`
    : `<p class="empty card">No patients match. Patients can sign up themselves, or you can register one.</p>`
}`,
    onMount() {
      document.getElementById("patient-search-form")?.addEventListener("submit", (e) => {
        e.preventDefault();
        const val = String(document.getElementById("q").value || "").trim();
        ctx.navigate(val ? `/admin/patients?q=${encodeURIComponent(val)}` : "/admin/patients");
      });
    },
  };
}

export async function renderAdminPatientEdit(ctx, patientId) {
  const snap = await getDoc(doc(db, "users", patientId));
  if (!snap.exists() || snap.data().role !== "patient") {
    return renderError(404, "Patient not found.");
  }
  return renderProfile(ctx, { uid: snap.id, ...snap.data() }, true);
}

export async function renderAdminAdmissions(ctx) {
  const selectedPatient = ctx.searchParams.get("patient_id") || "";
  const [patSnap, docSnap, admSnap] = await Promise.all([
    getDocs(query(collection(db, "users"), where("role", "==", "patient"))),
    getDocs(query(collection(db, "doctors"), where("available", "==", true))),
    getDocs(query(collection(db, "admissions"), orderBy("status", "asc"), orderBy("admittedOn", "desc"), limit(200))),
  ]);

  const patients = patSnap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));
  const doctors = docSnap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));
  const admissions = admSnap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    title: "Admissions",
    html: `
<div class="page-head"><h1>Patient admissions</h1></div>

<section class="card" aria-labelledby="adm-form">
  <h2 id="adm-form">Admit a patient</h2>
  <form id="admit-form">
    <div class="form-grid">
      <div class="field"><label for="patient_id">Patient</label>
        <select id="patient_id" name="patient_id" required>
          <option value="">Select a patient…</option>
          ${patients.map((p) => `<option value="${esc(p.id)}"${selectedPatient === p.id ? " selected" : ""}>${esc(p.full_name)} (${esc(p.phone)})</option>`).join("")}
        </select></div>
      <div class="field"><label for="doctor_id">Attending doctor</label>
        <select id="doctor_id" name="doctor_id" required>
          <option value="">Select a doctor…</option>
          ${doctors.map((d) => `<option value="${esc(d.id)}">${esc(d.full_name)} – ${esc(d.specialization)}</option>`).join("")}
        </select></div>
      <div class="field"><label for="ward">Ward / room</label>
        <input id="ward" name="ward" required maxlength="50"></div>
      <div class="field"><label for="reason">Reason for admission</label>
        <input id="reason" name="reason" required maxlength="255"></div>
    </div>
    <button class="btn" type="submit" id="admit-submit">Admit patient</button>
  </form>
</section>

<section aria-labelledby="adm-list">
  <h2 id="adm-list">All admissions</h2>
  ${
    admissions.length
      ? `<div class="table-wrap"><table>
    <caption class="sr-only">Admissions, current patients first</caption>
    <thead><tr><th scope="col">Patient</th><th scope="col">Doctor</th><th scope="col">Ward</th><th scope="col">Reason</th>
      <th scope="col">Admitted</th><th scope="col">Discharged</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
    <tbody>${admissions
      .map(
        (a) => `<tr><th scope="row">${esc(a.patientName)}</th><td>${esc(a.doctorName)}</td><td>${esc(a.ward)}</td><td>${esc(a.reason)}</td>
        <td>${esc(dt(a.admittedOn))}</td><td>${esc(dt(a.dischargedOn))}</td>
        <td><span class="badge ${a.status === "Admitted" ? "badge-warn" : "badge-ok"}">${esc(a.status)}</span></td>
        <td class="actions">${
          a.status === "Admitted"
            ? `<form class="discharge-form" data-id="${esc(a.id)}" data-confirm="Discharge ${esc(a.patientName)}?">
            <button class="btn btn-ghost btn-sm" type="submit">Discharge<span class="sr-only"> ${esc(a.patientName)}</span></button>
          </form>`
            : ""
        }</td></tr>`
      )
      .join("")}</tbody></table></div>`
      : `<p class="empty card">Nobody has been admitted yet. Use the form above to admit the first patient.</p>`
  }
</section>`,
    onMount() {
      const form = document.getElementById("admit-form");
      const btn = document.getElementById("admit-submit");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const patientId = String(fd.get("patient_id") || "");
        const doctorId = String(fd.get("doctor_id") || "");
        const ward = String(fd.get("ward") || "").trim();
        const reason = String(fd.get("reason") || "").trim();
        const patientObj = patients.find((p) => p.id === patientId);
        const doctorObj = doctors.find((d) => d.id === doctorId);

        const errors = [];
        if (!patientObj) errors.push("Select a registered patient.");
        if (!doctorObj) errors.push("Select an available doctor.");
        if (ward.length < 1 || ward.length > 50) errors.push("Enter a ward or room (up to 50 characters).");
        if (reason.length < 3 || reason.length > 255) errors.push("Enter the reason for admission (3–255 characters).");
        if (!errors.length && admissions.some((a) => a.patientId === patientId && a.status === "Admitted")) {
          errors.push("This patient is already admitted. Discharge them first.");
        }
        if (errors.length) {
          flashAll(errors);
          ctx.renderFlashes();
          return;
        }
        btn.disabled = true;
        try {
          await addDoc(collection(db, "admissions"), {
            patientId,
            patientName: patientObj.full_name,
            doctorId,
            doctorName: doctorObj.full_name,
            specialization: doctorObj.specialization,
            ward,
            reason,
            status: "Admitted",
            admittedOn: serverTimestamp(),
            dischargedOn: null,
            admittedBy: ctx.user.uid,
          });
          flash("Patient admitted.", "success");
          ctx.reload();
        } catch (err) {
          flash(err.message || "Could not admit patient.", "error");
          ctx.renderFlashes();
          btn.disabled = false;
        }
      });

      document.querySelectorAll(".discharge-form").forEach((df) => {
        df.addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await updateDoc(doc(db, "admissions", df.dataset.id), {
              status: "Discharged",
              dischargedOn: serverTimestamp(),
            });
            flash("Patient discharged.", "success");
            ctx.reload();
          } catch (err) {
            flash(err.message || "Could not discharge patient.", "error");
            ctx.renderFlashes();
          }
        });
      });
    },
  };
}

export async function renderAdminDoctors(ctx, editDoctorId = null) {
  const snap = await getDocs(collection(db, "doctors"));
  const doctors = snap.docs
    .map((d) => ({ id: d.id, ...d.data() }))
    .sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));

  let editing = null;
  if (editDoctorId) {
    editing = doctors.find((d) => d.id === editDoctorId) || null;
    if (!editing) return renderError(404, "Doctor not found.");
  }

  return {
    title: "Doctors",
    html: `
<div class="page-head"><h1>Doctors</h1></div>

<section class="card" aria-labelledby="doc-form">
  <h2 id="doc-form">${editing ? `Edit ${esc(editing.full_name)}` : "Add a doctor"}</h2>
  <form id="doctor-form">
    <div class="form-grid">
      <div class="field"><label for="full_name">Full name</label>
        <input id="full_name" name="full_name" required maxlength="100" value="${esc(editing?.full_name || "")}"></div>
      <div class="field"><label for="specialization">Specialization</label>
        <input id="specialization" name="specialization" required maxlength="100" value="${esc(editing?.specialization || "")}"></div>
      <div class="field"><label for="phone">Phone</label>
        <input id="phone" name="phone" type="tel" required maxlength="15" value="${esc(editing?.phone || "")}"></div>
      <div class="field"><label for="email">Email (optional)</label>
        <input id="email" name="email" type="email" maxlength="120" value="${esc(editing?.email || "")}"></div>
      <div class="field check full"><input type="checkbox" id="available" name="available" value="1"${!editing || editing.available ? " checked" : ""}>
        <label for="available">Available for new admissions</label></div>
    </div>
    <div class="btn-row">
      <button class="btn" type="submit" id="doc-submit">${editing ? "Save changes" : "Add doctor"}</button>
      ${editing ? '<a class="btn btn-ghost" href="/admin/doctors" data-link>Cancel</a>' : ""}
    </div>
  </form>
</section>

<section aria-labelledby="doc-list">
  <h2 id="doc-list">All doctors</h2>
  ${
    doctors.length
      ? `<div class="table-wrap"><table>
    <caption class="sr-only">Doctors on staff</caption>
    <thead><tr><th scope="col">Name</th><th scope="col">Specialization</th><th scope="col">Phone</th><th scope="col">Email</th>
      <th scope="col">Availability</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
    <tbody>${doctors
      .map(
        (d) => `<tr><th scope="row">${esc(d.full_name)}</th><td>${esc(d.specialization)}</td><td>${esc(d.phone)}</td><td>${esc(d.email || "—")}</td>
        <td><span class="badge ${d.available ? "badge-ok" : "badge-off"}">${d.available ? "Available" : "Unavailable"}</span></td>
        <td class="actions">
          <a class="btn btn-ghost btn-sm" href="/admin/doctors/${encodeURIComponent(d.id)}/edit#doc-form" data-link>Edit<span class="sr-only"> ${esc(d.full_name)}</span></a>
          <form class="delete-doc-form" data-id="${esc(d.id)}" data-confirm="Remove ${esc(d.full_name)}? This cannot be undone.">
            <button class="btn btn-danger btn-sm" type="submit">Delete<span class="sr-only"> ${esc(d.full_name)}</span></button>
          </form></td></tr>`
      )
      .join("")}</tbody></table></div>`
      : `<p class="empty card">No doctors yet. Add the first one above.</p>`
  }
</section>`,
    onMount() {
      const form = document.getElementById("doctor-form");
      const btn = document.getElementById("doc-submit");
      form?.addEventListener("submit", async (e) => {
        e.preventDefault();
        const fd = new FormData(form);
        const data = {
          full_name: String(fd.get("full_name") || "").trim(),
          specialization: String(fd.get("specialization") || "").trim(),
          phone: String(fd.get("phone") || "").trim(),
          email: String(fd.get("email") || "").trim().toLowerCase(),
          available: Boolean(document.getElementById("available")?.checked),
        };
        const errors = [];
        if (data.full_name.length < 2 || data.full_name.length > 100) errors.push("Enter the doctor's name (2–100 characters).");
        if (data.specialization.length < 2 || data.specialization.length > 100) errors.push("Enter a specialization.");
        if (!PHONE_RE.test(data.phone)) errors.push("Enter a valid phone number.");
        if (data.email && !EMAIL_RE.test(data.email)) errors.push("Enter a valid email address or leave it blank.");
        if (errors.length) {
          flashAll(errors);
          ctx.renderFlashes();
          return;
        }
        btn.disabled = true;
        try {
          const batch = writeBatch(db);
          if (editing) {
            batch.update(doc(db, "doctors", editing.id), {
              full_name: data.full_name,
              specialization: data.specialization,
              phone: data.phone,
              email: data.email || null,
              available: data.available,
            });
            batch.set(doc(db, "doctors_public", editing.id), {
              full_name: data.full_name,
              specialization: data.specialization,
              available: data.available,
              createdAt: editing.createdAt || serverTimestamp(),
            });
            await batch.commit();
            flash("Doctor updated.", "success");
            ctx.navigate("/admin/doctors");
          } else {
            const docRef = doc(collection(db, "doctors"));
            batch.set(docRef, {
              full_name: data.full_name,
              specialization: data.specialization,
              phone: data.phone,
              email: data.email || null,
              available: data.available,
              createdAt: serverTimestamp(),
            });
            batch.set(doc(db, "doctors_public", docRef.id), {
              full_name: data.full_name,
              specialization: data.specialization,
              available: data.available,
              createdAt: serverTimestamp(),
            });
            await batch.commit();
            flash("Doctor added.", "success");
            ctx.reload();
          }
        } catch (err) {
          flash(err.message || "Could not save doctor.", "error");
          ctx.renderFlashes();
          btn.disabled = false;
        }
      });

      document.querySelectorAll(".delete-doc-form").forEach((df) => {
        df.addEventListener("submit", async (e) => {
          e.preventDefault();
          const id = df.dataset.id;
          try {
            const admCheck = await getDocs(query(collection(db, "admissions"), where("doctorId", "==", id), limit(1)));
            if (!admCheck.empty) {
              flash("This doctor has admission records. Mark them as unavailable instead.", "error");
              ctx.renderFlashes();
              return;
            }
            const batch = writeBatch(db);
            batch.delete(doc(db, "doctors", id));
            batch.delete(doc(db, "doctors_public", id));
            await batch.commit();
            flash("Doctor removed.", "success");
            ctx.reload();
          } catch (err) {
            flash(err.message || "Could not remove doctor.", "error");
            ctx.renderFlashes();
          }
        });
      });
    },
  };
}

export async function renderAdminAppointments(ctx) {
  const status = ctx.searchParams.get("status") || "";
  const validStatus = APPT_STATUSES.includes(status) ? status : "";
  const q = validStatus
    ? query(collection(db, "appointments"), where("status", "==", validStatus), orderBy("apptDate", "desc"), orderBy("slot", "desc"), limit(300))
    : query(collection(db, "appointments"), orderBy("apptDate", "desc"), orderBy("slot", "desc"), limit(300));
  const snap = await getDocs(q);
  const appointments = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  const badgeMap = { Pending: "badge-warn", Confirmed: "badge-ok", Completed: "badge-info", Cancelled: "badge-bad" };
  const btnLabel = { Confirmed: "Confirm", Completed: "Complete", Cancelled: "Cancel" };

  return {
    title: "Appointments",
    html: `
<div class="page-head"><h1>Appointments</h1></div>
<nav class="tabs" aria-label="Filter by status">
  <a href="/admin/appointments" data-link${!validStatus ? ' aria-current="page"' : ""}>All</a>
  ${APPT_STATUSES.map((s) => `<a href="/admin/appointments?status=${encodeURIComponent(s)}" data-link${validStatus === s ? ' aria-current="page"' : ""}>${esc(s)}</a>`).join("")}
</nav>
${
  appointments.length
    ? `<div class="table-wrap"><table>
  <caption class="sr-only">Appointments${validStatus ? ` with status ${esc(validStatus)}` : ""}</caption>
  <thead><tr><th scope="col">Date</th><th scope="col">Time</th><th scope="col">Patient</th><th scope="col">Doctor</th><th scope="col">Reason</th><th scope="col">Status</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
  <tbody>${appointments
    .map((a) => {
      const nexts = APPT_TRANSITIONS[a.status] || [];
      return `<tr><td>${esc(dt(a.apptDate, false))}</td><td>${esc(slot12(a.slot))}</td>
      <td>${esc(a.patientName)}<br><span class="muted">${esc(a.patientPhone)}</span></td><td>${esc(a.doctorName)}</td><td>${esc(a.reason)}</td>
      <td><span class="badge ${badgeMap[a.status] || "badge-off"}">${esc(a.status)}</span></td>
      <td class="actions">${nexts
        .map(
          (nxt) => `<form class="appt-status-form" data-id="${esc(a.id)}" data-status="${esc(nxt)}" data-slot-key="${esc(a.slotKey || "")}"${nxt === "Cancelled" ? ' data-confirm="Cancel this appointment?"' : ""}>
          <button class="btn ${nxt === "Cancelled" ? "btn-ghost" : ""} btn-sm" type="submit">${btnLabel[nxt]}<span class="sr-only"> appointment for ${esc(a.patientName)}</span></button>
        </form>`
        )
        .join("")}</td></tr>`;
    })
    .join("")}</tbody></table></div>`
    : `<p class="empty card">No appointments${validStatus ? " with this status" : ""} yet.</p>`
}`,
    onMount() {
      document.querySelectorAll(".appt-status-form").forEach((sf) => {
        sf.addEventListener("submit", async (e) => {
          e.preventDefault();
          const apptId = sf.dataset.id;
          const nextStatus = sf.dataset.status;
          const slotKey = sf.dataset.slotKey;
          try {
            const batch = writeBatch(db);
            batch.update(doc(db, "appointments", apptId), { status: nextStatus });
            if (slotKey && (nextStatus === "Cancelled" || nextStatus === "Completed")) {
              batch.delete(doc(db, "appointment_slots", slotKey));
            }
            await batch.commit();
            flash(`Appointment marked ${nextStatus.toLowerCase()}.`, "success");
            ctx.reload();
          } catch (err) {
            flash(err.message || "Could not update appointment.", "error");
            ctx.renderFlashes();
          }
        });
      });
    },
  };
}

export async function renderAdminPayments() {
  const snap = await getDocs(query(collection(db, "payments"), orderBy("paidAt", "desc"), limit(300)));
  const payments = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
  const total = payments.reduce((sum, p) => sum + Number(p.amountDue || 0), 0);

  return {
    title: "Payment history",
    html: `
<div class="page-head">
  <h1>Payment history</h1>
  <a class="btn" href="/admin/payments/new" data-link>Take cash payment</a>
</div>
<p><strong>Total shown:</strong> ${esc(money(total))} across ${payments.length} payment${payments.length === 1 ? "" : "s"}.</p>
${
  payments.length
    ? `<div class="table-wrap"><table>
  <caption class="sr-only">Cash payments, newest first</caption>
  <thead><tr><th scope="col">Receipt</th><th scope="col">Date</th><th scope="col">Patient</th><th scope="col">Treatment</th>
    <th scope="col">Cost</th><th scope="col">Cash</th><th scope="col">Change</th><th scope="col"><span class="sr-only">Actions</span></th></tr></thead>
  <tbody>${payments
    .map(
      (p) => `<tr><th scope="row">${esc(p.receiptNo)}</th><td>${esc(dt(p.paidAt))}</td><td>${esc(p.patientName)}</td><td>${esc(p.description)}</td>
      <td>${esc(money(p.amountDue))}</td><td>${esc(money(p.cashReceived))}</td><td>${esc(money(p.changeReturned))}</td>
      <td><a href="/admin/receipt/${encodeURIComponent(p.id)}" data-link>Receipt<span class="sr-only"> ${esc(p.receiptNo)}</span></a></td></tr>`
    )
    .join("")}</tbody></table></div>`
    : `<p class="empty card">No payments yet. <a href="/admin/payments/new" data-link>Record the first one</a>.</p>`
}`,
  };
}

export async function renderAdminPaymentNew(ctx) {
  const prePatientId = ctx.searchParams.get("patient_id") || "";
  const patSnap = await getDocs(query(collection(db, "users"), where("role", "==", "patient")));
  const patients = patSnap.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => (a.full_name || "").localeCompare(b.full_name || ""));

  return {
    title: "Cash payment",
    html: `
<div class="page-head"><h1>Take cash payment</h1></div>
<section class="card" aria-labelledby="pay-h">
  <h2 id="pay-h">Treatment payment</h2>
  <form id="payment-form">
    <div class="form-grid">
      <div class="field"><label for="patient_id">Patient</label>
        <select id="patient_id" name="patient_id" required>
          <option value="">Select a patient…</option>
          ${patients.map((p) => `<option value="${esc(p.id)}"${prePatientId === p.id ? " selected" : ""}>${esc(p.full_name)} (${esc(p.phone)})</option>`).join("")}
        </select></div>
      <div class="field"><label for="admission_id">Linked admission (optional)</label>
        <select id="admission_id" name="admission_id">
          <option value="">No admission (outpatient / walk-in)</option></select></div>
      <div class="field full"><label for="description">Treatment / service</label>
        <input id="description" name="description" required maxlength="255" placeholder="e.g. Consultation and blood tests"></div>
      <div class="field"><label for="amount_due">Treatment cost (${esc(CURRENCY)})</label>
        <input id="amount_due" name="amount_due" type="number" step="0.01" min="0.01" max="9999999.99" inputmode="decimal" required></div>
      <div class="field"><label for="cash_received">Cash received (${esc(CURRENCY)})</label>
        <input id="cash_received" name="cash_received" type="number" step="0.01" min="0.01" max="9999999.99" inputmode="decimal" required></div>
    </div>
    <div id="change-output" class="change-box" role="status" aria-live="polite">Enter the treatment cost and cash received to see the change.</div>
    <button id="pay-submit" class="btn" type="submit" disabled>Record payment and print receipt</button>
  </form>
</section>`,
    onMount() {
      const form = document.getElementById("payment-form");
      const patientSel = document.getElementById("patient_id");
      const admSel = document.getElementById("admission_id");
      const amountInp = document.getElementById("amount_due");
      const cashInp = document.getElementById("cash_received");
      const out = document.getElementById("change-output");
      const submitBtn = document.getElementById("pay-submit");
      let loadedAdmissions = [];

      const cents = (v) => {
        const n = parseFloat(v);
        return Number.isFinite(n) ? Math.round(n * 100) : NaN;
      };
      const fmt = (c) => CURRENCY + (c / 100).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

      function updateChange() {
        const due = cents(amountInp.value);
        const got = cents(cashInp.value);
        out.className = "change-box";
        submitBtn.disabled = true;
        if (Number.isNaN(due) || Number.isNaN(got) || due <= 0 || due > 999999999 || got > 999999999) {
          out.textContent = "Enter the treatment cost and cash received to see the change.";
        } else if (got < due) {
          out.textContent = `Not enough cash. Short by ${fmt(due - got)}.`;
          out.classList.add("bad");
        } else {
          out.textContent = `Change to return: ${fmt(got - due)}`;
          out.classList.add("ok");
          submitBtn.disabled = false;
        }
      }

      async function loadAdmissions() {
        admSel.innerHTML = "";
        admSel.add(new Option("No admission (outpatient / walk-in)", ""));
        loadedAdmissions = [];
        if (!patientSel.value) return;
        try {
          const snap = await getDocs(
            query(collection(db, "admissions"), where("patientId", "==", patientSel.value), orderBy("admittedOn", "desc"))
          );
          loadedAdmissions = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
          for (const r of loadedAdmissions) {
            const label = `#${r.id.slice(0, 6).toUpperCase()} · ${String(r.reason || "").slice(0, 40)} (${r.status}, ${dt(r.admittedOn, false)})`;
            admSel.add(new Option(label, r.id));
          }
        } catch (_) {}
      }

      patientSel.addEventListener("change", loadAdmissions);
      amountInp.addEventListener("input", updateChange);
      cashInp.addEventListener("input", updateChange);
      loadAdmissions();
      updateChange();

      form.addEventListener("submit", async (e) => {
        e.preventDefault();
        const patientObj = patients.find((p) => p.id === patientSel.value);
        const admObj = loadedAdmissions.find((a) => a.id === admSel.value) || null;
        const description = String(document.getElementById("description").value || "").trim();
        const dueCents = cents(amountInp.value);
        const cashCents = cents(cashInp.value);

        const errors = [];
        if (!patientObj) errors.push("Select a patient.");
        if (description.length < 3 || description.length > 255) errors.push("Describe the treatment (3–255 characters).");
        if (Number.isNaN(dueCents) || dueCents < 1 || dueCents > 999999999) {
          errors.push("Enter a valid treatment cost between 0.01 and 9,999,999.99.");
        }
        if (Number.isNaN(cashCents) || cashCents < 1 || cashCents > 999999999) {
          errors.push("Enter a valid cash amount received.");
        }
        if (!errors.length && cashCents < dueCents) {
          errors.push(`Cash received (${money(cashCents / 100)}) is less than the amount due (${money(dueCents / 100)}).`);
        }
        if (errors.length) {
          flashAll(errors);
          ctx.renderFlashes();
          return;
        }

        const changeCents = cashCents - dueCents;
        const now = new Date();
        const ymd = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, "0")}${String(now.getDate()).padStart(2, "0")}`;
        const randHex = Array.from(crypto.getRandomValues(new Uint8Array(3)))
          .map((b) => b.toString(16).padStart(2, "0"))
          .join("")
          .toUpperCase();
        const receiptNo = `RCP-${ymd}-${randHex}`;

        submitBtn.disabled = true;
        try {
          const ref = await addDoc(collection(db, "payments"), {
            receiptNo,
            patientId: patientObj.id,
            patientName: patientObj.full_name,
            patientPhone: patientObj.phone,
            patientCode: patientObj.patientCode || patientObj.id.slice(0, 6).toUpperCase(),
            admissionId: admObj ? admObj.id : null,
            ward: admObj ? admObj.ward : null,
            description,
            amountDue: Number((dueCents / 100).toFixed(2)),
            cashReceived: Number((cashCents / 100).toFixed(2)),
            changeReturned: Number((changeCents / 100).toFixed(2)),
            paymentMethod: "Cash",
            paidAt: serverTimestamp(),
            receivedBy: ctx.user.uid,
            cashierName: ctx.userProfile.full_name,
          });
          flash(`Payment recorded. Give the patient ${money(changeCents / 100)} in change.`, "success");
          ctx.navigate(`/admin/receipt/${encodeURIComponent(ref.id)}`);
        } catch (err) {
          flash(err.message || "Could not record payment.", "error");
          ctx.renderFlashes();
          submitBtn.disabled = false;
        }
      });
    },
  };
}

export async function renderAdminMessages(ctx) {
  const snap = await getDocs(query(collection(db, "contact_messages"), orderBy("isRead", "asc"), orderBy("createdAt", "desc"), limit(200)));
  const messages = snap.docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    title: "Messages",
    html: `
<div class="page-head"><h1>Contact messages</h1></div>
${
  messages.length
    ? messages
        .map(
          (m) => `<article class="card" aria-labelledby="m${esc(m.id)}">
    <h2 id="m${esc(m.id)}" style="margin-bottom:.2rem">${esc(m.subject)} ${!m.isRead ? '<span class="badge badge-warn">New</span>' : ""}</h2>
    <p class="muted">From <strong>${esc(m.name)}</strong> · <a href="mailto:${esc(m.email)}">${esc(m.email)}</a>${m.phone ? ` · ${esc(m.phone)}` : ""} · ${esc(dt(m.createdAt))}</p>
    <p style="white-space:pre-wrap">${esc(m.message)}</p>
    <div class="btn-row">
      <a class="btn btn-sm" href="mailto:${esc(m.email)}?subject=${encodeURIComponent("Re: " + m.subject)}">Reply by email</a>
      ${!m.isRead ? `<form class="msg-read-form" data-id="${esc(m.id)}"><button class="btn btn-ghost btn-sm" type="submit">Mark as read</button></form>` : ""}
      <form class="msg-del-form" data-id="${esc(m.id)}" data-confirm="Delete this message?"><button class="btn btn-danger btn-sm" type="submit">Delete</button></form>
    </div>
  </article>`
        )
        .join("")
    : `<p class="empty card">No messages yet. Messages sent from the Contact page appear here.</p>`
}`,
    onMount() {
      document.querySelectorAll(".msg-read-form").forEach((rf) => {
        rf.addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await updateDoc(doc(db, "contact_messages", rf.dataset.id), { isRead: true });
            ctx.reload();
          } catch (err) {
            flash(err.message || "Could not update message.", "error");
            ctx.renderFlashes();
          }
        });
      });
      document.querySelectorAll(".msg-del-form").forEach((df) => {
        df.addEventListener("submit", async (e) => {
          e.preventDefault();
          try {
            await deleteDoc(doc(db, "contact_messages", df.dataset.id));
            flash("Message deleted.", "success");
            ctx.reload();
          } catch (err) {
            flash(err.message || "Could not delete message.", "error");
            ctx.renderFlashes();
          }
        });
      });
    },
  };
}
