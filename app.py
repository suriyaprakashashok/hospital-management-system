"""Hospital Management System - Flask backend."""
import os
import re
import secrets
from datetime import date, datetime, timedelta
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from functools import wraps

import pymysql
import pymysql.cursors
from dotenv import load_dotenv
from flask import (Flask, abort, flash, g, jsonify, redirect,
                   render_template, request, session, url_for)
from werkzeug.security import check_password_hash, generate_password_hash

load_dotenv()

SECRET_KEY = os.environ.get("SECRET_KEY")
if not SECRET_KEY:
    raise RuntimeError("SECRET_KEY must be configured in the environment or .env file")

HOSPITAL_NAME = os.environ.get("HOSPITAL_NAME", "CarePoint Hospital")
CURRENCY = os.environ.get("CURRENCY_SYMBOL", "₹")
MAX_AMOUNT = Decimal("9999999.99")
EMAIL_RE = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_RE = re.compile(r"^[0-9+\-\s]{7,15}$")

HOSPITAL = {
    "name": HOSPITAL_NAME,
    "phone": os.environ.get("HOSPITAL_PHONE", "0431-4532718"),
    "mobile": os.environ.get("HOSPITAL_MOBILE", "+91 9876543210"),
    "email": os.environ.get("HOSPITAL_EMAIL", "info@carepointhospital.example"),
    "address": os.environ.get("HOSPITAL_ADDRESS", "Tiruchirappalli, Tamil Nadu, India"),
    "hours": os.environ.get("HOSPITAL_HOURS", "Outpatient: Mon–Sat, 9:00 AM – 5:00 PM · Emergency: 24 hours"),
}
DEPARTMENTS = [
    ("General Medicine", "stethoscope", "Everyday illnesses, health check-ups and long-term condition care."),
    ("Cardiology", "heart", "Heart screening, ECG and follow-up for blood pressure and heart disease."),
    ("Paediatrics", "child", "Gentle care for newborns, children and teenagers, including vaccinations."),
    ("Orthopaedics", "bone", "Bone, joint and sports injuries, from fractures to rehabilitation."),
    ("Neurology", "brain", "Diagnosis and treatment for headaches, seizures and nerve conditions."),
    ("Emergency & Trauma", "emergency", "A round-the-clock emergency desk with rapid triage."),
    ("Laboratory", "lab", "Blood tests and diagnostics with quick, accurate reporting."),
    ("Pharmacy", "pill", "An in-house pharmacy so prescriptions can be filled before you leave."),
]
SLOTS = [f"{h:02d}:{m:02d}" for h in range(9, 17) for m in (0, 30)]
UPLOAD_URL_DIR = "uploads/patients"
MAX_PHOTO_BYTES = 2 * 1024 * 1024

app = Flask(__name__)
app.config.update(
    SECRET_KEY=SECRET_KEY,
    SESSION_COOKIE_HTTPONLY=True,
    SESSION_COOKIE_SAMESITE="Lax",
    SESSION_COOKIE_SECURE=os.environ.get("COOKIE_SECURE") == "1",
    PERMANENT_SESSION_LIFETIME=timedelta(hours=2),
    MAX_CONTENT_LENGTH=3 * 1024 * 1024,  # reject oversized uploads early
)
UPLOAD_DIR = os.path.join(app.static_folder, *UPLOAD_URL_DIR.split("/"))
os.makedirs(UPLOAD_DIR, exist_ok=True)


# ----------------------------------------------------------------- database
def get_db():
    if "db" not in g:
        g.db = pymysql.connect(
            host=os.environ.get("DB_HOST", "127.0.0.1"),
            port=int(os.environ.get("DB_PORT", "3306")),
            user=os.environ.get("DB_USER", "root"),
            password=os.environ.get("DB_PASSWORD", "Suriya@6"),
            database=os.environ.get("DB_NAME", "hospital_db"),
            charset="utf8mb4",
            cursorclass=pymysql.cursors.DictCursor,
            autocommit=True,
        )
    return g.db


@app.teardown_appcontext
def close_db(_exc):
    db = g.pop("db", None)
    if db is not None:
        db.close()


def query(sql, args=None, one=False):
    with get_db().cursor() as cur:
        cur.execute(sql, args or ())
        rows = cur.fetchall()
    if one:
        return rows[0] if rows else None
    return rows


def execute(sql, args=None):
    with get_db().cursor() as cur:
        cur.execute(sql, args or ())
        return cur.lastrowid


def ensure_admin():
    """Create the first admin (hashed password) if none exists."""
    if query("SELECT id FROM admins LIMIT 1", one=True):
        return
    username = os.environ.get("ADMIN_USERNAME", "admin")
    password = os.environ.get("ADMIN_PASSWORD", "Admin@123")
    execute("INSERT INTO admins (username, full_name, password_hash) VALUES (%s,%s,%s)",
            (username, "System Administrator", generate_password_hash(password)))
    app.logger.warning("Created default admin '%s'. Change this password.", username)


def bootstrap():
    try:
        with app.app_context():
            ensure_admin()
    except pymysql.MySQLError as exc:
        app.logger.error("Database not ready (run schema.sql and check .env): %s", exc)


# ------------------------------------------------------- security / helpers
def csrf_token():
    if "_csrf" not in session:
        session["_csrf"] = secrets.token_hex(16)
    return session["_csrf"]


app.jinja_env.globals["csrf_token"] = csrf_token


@app.before_request
def csrf_protect():
    if request.method == "POST":
        sent = request.form.get("_csrf") or request.headers.get("X-CSRF-Token") or ""
        if not secrets.compare_digest(sent.encode(), session.get("_csrf", "").encode()):
            abort(400, "Your session expired or the form was invalid. Please go back and try again.")


@app.after_request
def secure_headers(resp):
    resp.headers["X-Content-Type-Options"] = "nosniff"
    resp.headers["X-Frame-Options"] = "DENY"
    resp.headers["Referrer-Policy"] = "same-origin"
    if session.get("role"):
        resp.headers["Cache-Control"] = "no-store"  # no cached pages after logout
    return resp


@app.context_processor
def inject_globals():
    return {"hospital_name": HOSPITAL_NAME, "currency": CURRENCY, "hospital": HOSPITAL,
            "departments": DEPARTMENTS, "slots": SLOTS}


def site_img(name):
    """Use static/img/<name>.jpg|webp|png if you add a real photo, else the bundled SVG."""
    for ext in ("jpg", "jpeg", "webp", "png"):
        if os.path.exists(os.path.join(app.static_folder, "img", f"{name}.{ext}")):
            return url_for("static", filename=f"img/{name}.{ext}")
    return url_for("static", filename=f"img/{name}.svg")


def photo_url(filename):
    return url_for("static", filename=f"{UPLOAD_URL_DIR}/{filename}") if filename else None


app.jinja_env.globals.update(site_img=site_img, photo_url=photo_url)


@app.template_filter("telhref")
def telhref_filter(value):
    return "tel:" + re.sub(r"[^\d+]", "", value or "")


@app.template_filter("slot12")
def slot12_filter(value):
    try:
        return datetime.strptime(value, "%H:%M").strftime("%I:%M %p").lstrip("0")
    except (TypeError, ValueError):
        return value or "—"


@app.template_filter("money")
def money_filter(value):
    return f"{CURRENCY}{Decimal(value or 0):,.2f}"


@app.template_filter("dt")
def dt_filter(value):
    if not value:
        return "—"
    return value.strftime("%d %b %Y, %I:%M %p" if isinstance(value, datetime) else "%d %b %Y")


def login_required(role, endpoint):
    def decorator(fn):
        @wraps(fn)
        def wrapper(*args, **kwargs):
            if session.get("role") != role:
                flash("Please sign in to continue.", "error")
                return redirect(url_for(endpoint))
            return fn(*args, **kwargs)
        return wrapper
    return decorator


admin_required = login_required("admin", "admin_login")
patient_required = login_required("patient", "login")


def parse_money(raw):
    try:
        value = Decimal(str(raw).strip())
        if not value.is_finite():  # rejects NaN / Infinity from crafted requests
            return None
        value = value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
    except (InvalidOperation, ValueError):
        return None
    return value if Decimal("0.01") <= value <= MAX_AMOUNT else None


def validate_patient(form):
    data = {k: form.get(k, "").strip() for k in
            ("full_name", "email", "phone", "dob", "gender", "address")}
    data["email"] = data["email"].lower()
    password = form.get("password", "")
    errors = []
    if not 2 <= len(data["full_name"]) <= 100:
        errors.append("Enter the patient's full name (2–100 characters).")
    if not EMAIL_RE.match(data["email"]) or len(data["email"]) > 120:
        errors.append("Enter a valid email address.")
    if not PHONE_RE.match(data["phone"]):
        errors.append("Enter a valid phone number (7–15 digits).")
    try:
        born = date.fromisoformat(data["dob"])
        if born > date.today() or born.year < 1900:
            raise ValueError
    except ValueError:
        errors.append("Enter a valid date of birth.")
    if data["gender"] not in ("Male", "Female", "Other"):
        errors.append("Select a gender.")
    if not 5 <= len(data["address"]) <= 255:
        errors.append("Enter an address (5–255 characters).")
    if len(password) < 8 or not re.search(r"[A-Za-z]", password) or not re.search(r"\d", password):
        errors.append("Password must be at least 8 characters and include a letter and a number.")
    if password != form.get("confirm_password", ""):
        errors.append("Passwords do not match.")
    if not errors and query("SELECT id FROM patients WHERE email=%s", (data["email"],), one=True):
        errors.append("An account with this email already exists.")
    return data, password, errors


def flash_all(errors):
    for message in errors:
        flash(message, "error")


def safe_query(sql, args=None):
    """For public pages: show an empty list instead of an error if the DB is down."""
    try:
        return query(sql, args)
    except pymysql.MySQLError:
        return []


def read_photo(file):
    """Validate an uploaded image. Returns (bytes, ext), or None if nothing was uploaded."""
    if not file or not file.filename:
        return None
    data = file.read(MAX_PHOTO_BYTES + 1)
    if len(data) > MAX_PHOTO_BYTES:
        raise ValueError("The photo is too large. The maximum size is 2 MB.")
    if data[:3] == b"\xff\xd8\xff":
        ext = "jpg"
    elif data[:8] == b"\x89PNG\r\n\x1a\n":
        ext = "png"
    elif data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        ext = "webp"
    else:
        raise ValueError("The photo must be a JPG, PNG or WebP image.")
    return data, ext


PHOTO_NAME_RE = re.compile(r"patient_\d+_[0-9a-f]{12}\.(jpg|png|webp)")


def delete_photo(name):
    if name and PHOTO_NAME_RE.fullmatch(name):
        try:
            os.remove(os.path.join(UPLOAD_DIR, name))
        except OSError:
            pass


def store_photo(photo, patient_id, old=None):
    data, ext = photo
    name = f"patient_{patient_id}_{secrets.token_hex(6)}.{ext}"
    with open(os.path.join(UPLOAD_DIR, name), "wb") as fh:
        fh.write(data)
    execute("UPDATE patients SET photo=%s WHERE id=%s", (name, patient_id))
    delete_photo(old)
    return name


def validate_profile(form, full=False):
    data = {k: form.get(k, "").strip() for k in ("full_name", "phone", "address", "dob", "gender")}
    errors = []
    if not 2 <= len(data["full_name"]) <= 100:
        errors.append("Enter the full name (2–100 characters).")
    if not PHONE_RE.match(data["phone"]):
        errors.append("Enter a valid phone number (7–15 digits).")
    if not 5 <= len(data["address"]) <= 255:
        errors.append("Enter an address (5–255 characters).")
    if full:
        try:
            born = date.fromisoformat(data["dob"])
            if born > date.today() or born.year < 1900:
                raise ValueError
        except ValueError:
            errors.append("Enter a valid date of birth.")
        if data["gender"] not in ("Male", "Female", "Other"):
            errors.append("Select a gender.")
    return data, errors


def load_patient():
    return query("SELECT * FROM patients WHERE id=%s", (session.get("user_id"),), one=True)


def home_for(role):
    return url_for("admin_dashboard" if role == "admin" else "patient_home")


# ------------------------------------------------------------ public pages
@app.route("/")
def index():
    role = session.get("role")
    if role:
        return redirect(home_for(role))
    return redirect(url_for("login"))


@app.route("/welcome")
def welcome():
    doctors = safe_query("SELECT * FROM doctors WHERE available=1 ORDER BY id LIMIT 4")
    return render_template("index.html", doctors=doctors)


@app.route("/about")
def about():
    return render_template("about.html")


@app.route("/services")
def services():
    return render_template("services.html")


@app.route("/our-doctors")
def public_doctors():
    doctors = safe_query("SELECT * FROM doctors WHERE available=1 ORDER BY specialization, full_name")
    return render_template("public_doctors.html", doctors=doctors)


@app.route("/contact", methods=["GET", "POST"])
def contact():
    form = {}
    if request.method == "POST":
        if request.form.get("website"):  # honeypot field: real people leave it empty
            flash("Thank you. Your message has been sent.", "success")
            return redirect(url_for("contact"))
        form = {k: request.form.get(k, "").strip() for k in ("name", "email", "phone", "subject", "message")}
        errors = []
        if not 2 <= len(form["name"]) <= 100:
            errors.append("Enter your name.")
        if not EMAIL_RE.match(form["email"]) or len(form["email"]) > 120:
            errors.append("Enter a valid email address so we can reply.")
        if form["phone"] and not PHONE_RE.match(form["phone"]):
            errors.append("Enter a valid phone number or leave it blank.")
        if not 3 <= len(form["subject"]) <= 150:
            errors.append("Enter a subject (3–150 characters).")
        if not 10 <= len(form["message"]) <= 2000:
            errors.append("Write a message of 10–2000 characters.")
        if errors:
            flash_all(errors)
        else:
            execute("""INSERT INTO contact_messages (name,email,phone,subject,message)
                       VALUES (%s,%s,%s,%s,%s)""",
                    (form["name"], form["email"].lower(), form["phone"] or None,
                     form["subject"], form["message"]))
            flash("Thank you. Your message has been sent and we will reply soon.", "success")
            return redirect(url_for("contact"))
    return render_template("contact.html", form=form)


def create_patient_view(admin_mode):
    form = {}
    if request.method == "POST":
        data, password, errors = validate_patient(request.form)
        photo = None
        try:
            photo = read_photo(request.files.get("photo"))
        except ValueError as exc:
            errors.append(str(exc))
        if errors:
            flash_all(errors)
            form = data
        else:
            pid = execute("""INSERT INTO patients (full_name,email,phone,dob,gender,address,password_hash)
                             VALUES (%s,%s,%s,%s,%s,%s,%s)""",
                          (data["full_name"], data["email"], data["phone"], data["dob"],
                           data["gender"], data["address"], generate_password_hash(password)))
            if photo:
                store_photo(photo, pid)
            if admin_mode:
                flash(f"Patient {data['full_name']} registered.", "success")
                return redirect(url_for("admin_patients"))
            flash("Account created. You can now sign in.", "success")
            return redirect(url_for("login"))
    return render_template("signup.html", form=form, admin_mode=admin_mode)


@app.route("/signup", methods=["GET", "POST"])
def signup():
    return create_patient_view(admin_mode=False)


def login_view(role):
    if session.get("role") == role:
        return redirect(home_for(role))
    if request.method == "POST":
        ident = request.form.get("identifier", "").strip()
        password = request.form.get("password", "")
        if role == "admin":
            user = query("SELECT * FROM admins WHERE username=%s", (ident,), one=True)
        else:
            user = query("SELECT * FROM patients WHERE email=%s", (ident.lower(),), one=True)
        # Always run a hash check so response time doesn't reveal valid accounts
        stored = user["password_hash"] if user else generate_password_hash("placeholder")
        if check_password_hash(stored, password) and user:
            session.clear()
            session.permanent = True
            session.update(user_id=user["id"], role=role, name=user["full_name"])
            flash(f"Welcome, {user['full_name']}.", "success")
            return redirect(home_for(role))
        flash("Incorrect credentials. Check your details and try again.", "error")
    return render_template("login.html", role=role)


@app.route("/login", methods=["GET", "POST"])
def login():
    return login_view("patient")


@app.route("/admin/login", methods=["GET", "POST"])
def admin_login():
    return login_view("admin")


@app.route("/logout", methods=["POST"])
def logout():
    session.clear()
    flash("You have been signed out.", "success")
    return redirect(url_for("login"))


# ------------------------------------------------------------ patient area
@app.route("/patient/dashboard")
@patient_required
def patient_dashboard():
    pid = session["user_id"]
    patient = query("SELECT * FROM patients WHERE id=%s", (pid,), one=True)
    if not patient:
        session.clear()
        return redirect(url_for("login"))
    admissions = query("""SELECT a.*, d.full_name AS doctor_name, d.specialization
                          FROM admissions a JOIN doctors d ON d.id=a.doctor_id
                          WHERE a.patient_id=%s ORDER BY a.admitted_on DESC""", (pid,))
    payments = query("""SELECT id, receipt_no, description, amount_due, paid_at
                        FROM payments WHERE patient_id=%s ORDER BY paid_at DESC""", (pid,))
    total_paid = sum((p["amount_due"] for p in payments), Decimal("0"))
    current = next((a for a in admissions if a["status"] == "Admitted"), None)
    return render_template("patient/dashboard.html", patient=patient, admissions=admissions,
                           payments=payments, total_paid=total_paid, current=current)


def load_receipt(payment_id, patient_id=None):
    row = query("""SELECT p.*, pt.full_name AS patient_name, pt.phone AS patient_phone,
                          a.reason AS admission_reason, a.ward, ad.full_name AS cashier
                   FROM payments p
                   JOIN patients pt ON pt.id=p.patient_id
                   LEFT JOIN admissions a ON a.id=p.admission_id
                   LEFT JOIN admins ad ON ad.id=p.received_by
                   WHERE p.id=%s""", (payment_id,), one=True)
    if not row or (patient_id is not None and row["patient_id"] != patient_id):
        abort(404, "Receipt not found.")
    return row


@app.route("/patient/receipt/<int:payment_id>")
@patient_required
def patient_receipt(payment_id):
    return render_template("receipt.html", p=load_receipt(payment_id, session["user_id"]),
                           back=url_for("patient_dashboard"))


# --------------------------------------------------------------- admin area
@app.route("/admin/dashboard")
@admin_required
def admin_dashboard():
    count = lambda sql: query(sql, one=True)["c"]
    stats = {
        "patients": count("SELECT COUNT(*) AS c FROM patients"),
        "doctors": count("SELECT COUNT(*) AS c FROM doctors"),
        "appointments": count("SELECT COUNT(*) AS c FROM appointments WHERE status='Pending'"),
        "messages": count("SELECT COUNT(*) AS c FROM contact_messages WHERE is_read=0"),
        "admitted": count("SELECT COUNT(*) AS c FROM admissions WHERE status='Admitted'"),
        "today": query("""SELECT COALESCE(SUM(amount_due),0) AS c FROM payments
                          WHERE DATE(paid_at)=CURDATE()""", one=True)["c"],
        "total": query("SELECT COALESCE(SUM(amount_due),0) AS c FROM payments", one=True)["c"],
    }
    admissions = query("""SELECT a.id, a.ward, a.status, a.admitted_on, p.full_name AS patient_name,
                                 d.full_name AS doctor_name
                          FROM admissions a JOIN patients p ON p.id=a.patient_id
                          JOIN doctors d ON d.id=a.doctor_id
                          ORDER BY a.admitted_on DESC LIMIT 5""")
    payments = query("""SELECT pay.id, pay.receipt_no, pay.amount_due, pay.paid_at, p.full_name AS patient_name
                        FROM payments pay JOIN patients p ON p.id=pay.patient_id
                        ORDER BY pay.paid_at DESC LIMIT 5""")
    return render_template("admin/dashboard.html", stats=stats, admissions=admissions, payments=payments)


@app.route("/admin/patients")
@admin_required
def admin_patients():
    q = request.args.get("q", "").strip()
    like = f"%{q}%"
    rows = query("""SELECT * FROM patients WHERE %s='' OR full_name LIKE %s OR email LIKE %s OR phone LIKE %s
                    ORDER BY created_at DESC LIMIT 300""", (q, like, like, like))
    return render_template("admin/patients.html", patients=rows, q=q)


@app.route("/admin/patients/new", methods=["GET", "POST"])
@admin_required
def admin_patient_new():
    return create_patient_view(admin_mode=True)


@app.route("/admin/admissions", methods=["GET", "POST"])
@admin_required
def admin_admissions():
    selected = request.args.get("patient_id", type=int)
    if request.method == "POST":
        patient_id = request.form.get("patient_id", type=int)
        doctor_id = request.form.get("doctor_id", type=int)
        ward = request.form.get("ward", "").strip()
        reason = request.form.get("reason", "").strip()
        selected = patient_id
        errors = []
        if not query("SELECT id FROM patients WHERE id=%s", (patient_id,), one=True):
            errors.append("Select a registered patient.")
        if not query("SELECT id FROM doctors WHERE id=%s AND available=1", (doctor_id,), one=True):
            errors.append("Select an available doctor.")
        if not 1 <= len(ward) <= 50:
            errors.append("Enter a ward or room (up to 50 characters).")
        if not 3 <= len(reason) <= 255:
            errors.append("Enter the reason for admission (3–255 characters).")
        if not errors and query("SELECT id FROM admissions WHERE patient_id=%s AND status='Admitted'",
                                (patient_id,), one=True):
            errors.append("This patient is already admitted. Discharge them first.")
        if errors:
            flash_all(errors)
        else:
            execute("""INSERT INTO admissions (patient_id,doctor_id,ward,reason,admitted_by)
                       VALUES (%s,%s,%s,%s,%s)""",
                    (patient_id, doctor_id, ward, reason, session["user_id"]))
            flash("Patient admitted.", "success")
            return redirect(url_for("admin_admissions"))
    return render_template(
        "admin/admissions.html", selected=selected, form=request.form,
        patients=query("SELECT id, full_name, phone FROM patients ORDER BY full_name"),
        doctors=query("SELECT id, full_name, specialization FROM doctors WHERE available=1 ORDER BY full_name"),
        admissions=query("""SELECT a.*, p.full_name AS patient_name, d.full_name AS doctor_name
                            FROM admissions a JOIN patients p ON p.id=a.patient_id
                            JOIN doctors d ON d.id=a.doctor_id
                            ORDER BY a.status ASC, a.admitted_on DESC LIMIT 200"""))


@app.route("/admin/admissions/<int:admission_id>/discharge", methods=["POST"])
@admin_required
def admin_discharge(admission_id):
    execute("""UPDATE admissions SET status='Discharged', discharged_on=NOW()
               WHERE id=%s AND status='Admitted'""", (admission_id,))
    flash("Patient discharged.", "success")
    return redirect(url_for("admin_admissions"))


def read_doctor_form():
    f = request.form
    data = {"full_name": f.get("full_name", "").strip(),
            "specialization": f.get("specialization", "").strip(),
            "phone": f.get("phone", "").strip(),
            "email": f.get("email", "").strip().lower(),
            "available": 1 if f.get("available") else 0}
    errors = []
    if not 2 <= len(data["full_name"]) <= 100:
        errors.append("Enter the doctor's name (2–100 characters).")
    if not 2 <= len(data["specialization"]) <= 100:
        errors.append("Enter a specialization.")
    if not PHONE_RE.match(data["phone"]):
        errors.append("Enter a valid phone number.")
    if data["email"] and not EMAIL_RE.match(data["email"]):
        errors.append("Enter a valid email address or leave it blank.")
    return data, errors


@app.route("/admin/doctors", methods=["GET", "POST"])
@admin_required
def admin_doctors():
    form = {}
    if request.method == "POST":
        data, errors = read_doctor_form()
        if errors:
            flash_all(errors)
            form = data
        else:
            execute("""INSERT INTO doctors (full_name,specialization,phone,email,available)
                       VALUES (%s,%s,%s,%s,%s)""",
                    (data["full_name"], data["specialization"], data["phone"],
                     data["email"] or None, data["available"]))
            flash("Doctor added.", "success")
            return redirect(url_for("admin_doctors"))
    doctors = query("SELECT * FROM doctors ORDER BY full_name")
    return render_template("admin/doctors.html", doctors=doctors, form=form, editing=None)


@app.route("/admin/doctors/<int:doctor_id>/edit", methods=["GET", "POST"])
@admin_required
def admin_doctor_edit(doctor_id):
    doctor = query("SELECT * FROM doctors WHERE id=%s", (doctor_id,), one=True)
    if not doctor:
        abort(404, "Doctor not found.")
    form = doctor
    if request.method == "POST":
        data, errors = read_doctor_form()
        if errors:
            flash_all(errors)
            form = data
        else:
            execute("""UPDATE doctors SET full_name=%s, specialization=%s, phone=%s, email=%s, available=%s
                       WHERE id=%s""",
                    (data["full_name"], data["specialization"], data["phone"],
                     data["email"] or None, data["available"], doctor_id))
            flash("Doctor updated.", "success")
            return redirect(url_for("admin_doctors"))
    doctors = query("SELECT * FROM doctors ORDER BY full_name")
    return render_template("admin/doctors.html", doctors=doctors, form=form, editing=doctor)


@app.route("/admin/doctors/<int:doctor_id>/delete", methods=["POST"])
@admin_required
def admin_doctor_delete(doctor_id):
    try:
        execute("DELETE FROM doctors WHERE id=%s", (doctor_id,))
        flash("Doctor removed.", "success")
    except pymysql.err.IntegrityError:
        flash("This doctor has admission records. Mark them as unavailable instead.", "error")
    return redirect(url_for("admin_doctors"))


@app.route("/admin/payments")
@admin_required
def admin_payments():
    rows = query("""SELECT pay.*, p.full_name AS patient_name FROM payments pay
                    JOIN patients p ON p.id=pay.patient_id ORDER BY pay.paid_at DESC LIMIT 300""")
    total = sum((r["amount_due"] for r in rows), Decimal("0"))
    return render_template("admin/payments.html", payments=rows, total=total)


@app.route("/admin/payments/new", methods=["GET", "POST"])
@admin_required
def admin_payment_new():
    patients = query("SELECT id, full_name, phone FROM patients ORDER BY full_name")
    form = request.args
    if request.method == "POST":
        form = request.form
        patient_id = form.get("patient_id", type=int)
        admission_id = form.get("admission_id", type=int)
        description = form.get("description", "").strip()
        amount = parse_money(form.get("amount_due", ""))
        cash = parse_money(form.get("cash_received", ""))
        errors = []
        if not query("SELECT id FROM patients WHERE id=%s", (patient_id,), one=True):
            errors.append("Select a patient.")
        elif admission_id and not query("SELECT id FROM admissions WHERE id=%s AND patient_id=%s",
                                        (admission_id, patient_id), one=True):
            errors.append("That admission does not belong to the selected patient.")
        if not 3 <= len(description) <= 255:
            errors.append("Describe the treatment (3–255 characters).")
        if amount is None:
            errors.append("Enter a valid treatment cost between 0.01 and 9,999,999.99.")
        if cash is None:
            errors.append("Enter a valid cash amount received.")
        if amount and cash and cash < amount:
            errors.append(f"Cash received ({CURRENCY}{cash:,.2f}) is less than the amount due "
                          f"({CURRENCY}{amount:,.2f}).")
        if errors:
            flash_all(errors)
        else:
            change = cash - amount
            receipt_no = f"RCP-{datetime.now():%Y%m%d}-{secrets.token_hex(3).upper()}"
            pid = execute("""INSERT INTO payments (receipt_no,patient_id,admission_id,description,
                             amount_due,cash_received,change_returned,received_by)
                             VALUES (%s,%s,%s,%s,%s,%s,%s,%s)""",
                          (receipt_no, patient_id, admission_id or None, description,
                           amount, cash, change, session["user_id"]))
            flash(f"Payment recorded. Give the patient {CURRENCY}{change:,.2f} in change.", "success")
            return redirect(url_for("admin_receipt", payment_id=pid))
    return render_template("admin/payment_new.html", patients=patients, form=form)


@app.route("/admin/receipt/<int:payment_id>")
@admin_required
def admin_receipt(payment_id):
    return render_template("receipt.html", p=load_receipt(payment_id), back=url_for("admin_payments"))


@app.route("/admin/api/patients/<int:patient_id>/admissions")
@admin_required
def admin_api_admissions(patient_id):
    rows = query("""SELECT id, reason, status, admitted_on FROM admissions
                    WHERE patient_id=%s ORDER BY admitted_on DESC""", (patient_id,))
    return jsonify([{"id": r["id"],
                     "label": f"#{r['id']} · {r['reason'][:40]} ({r['status']}, {r['admitted_on']:%d %b %Y})"}
                    for r in rows])


# ------------------------------------------------- patient: home, profile, visits
@app.route("/home")
@patient_required
def patient_home():
    patient = load_patient()
    if not patient:
        session.clear()
        return redirect(url_for("login"))
    pid = patient["id"]
    upcoming = query("""SELECT ap.*, d.full_name AS doctor_name, d.specialization
                        FROM appointments ap JOIN doctors d ON d.id=ap.doctor_id
                        WHERE ap.patient_id=%s AND ap.status IN ('Pending','Confirmed')
                          AND ap.appt_date >= CURDATE()
                        ORDER BY ap.appt_date, ap.slot LIMIT 3""", (pid,))
    current = query("""SELECT a.*, d.full_name AS doctor_name FROM admissions a
                       JOIN doctors d ON d.id=a.doctor_id
                       WHERE a.patient_id=%s AND a.status='Admitted' LIMIT 1""", (pid,), one=True)
    last_payment = query("""SELECT id, receipt_no, amount_due, paid_at FROM payments
                            WHERE patient_id=%s ORDER BY paid_at DESC LIMIT 1""", (pid,), one=True)
    return render_template("patient/home.html", patient=patient, upcoming=upcoming,
                           current=current, last_payment=last_payment, today=date.today())


def profile_view(patient, admin_mode):
    """Shared by the patient's own profile page and the admin's patient editor."""
    if request.method == "POST":
        if request.form.get("action") == "remove_photo":
            delete_photo(patient["photo"])
            execute("UPDATE patients SET photo=NULL WHERE id=%s", (patient["id"],))
            flash("Photo removed.", "success")
            return redirect(request.path)
        data, errors = validate_profile(request.form, full=admin_mode)
        photo = None
        try:
            photo = read_photo(request.files.get("photo"))
        except ValueError as exc:
            errors.append(str(exc))
        if errors:
            flash_all(errors)
            patient = {**patient, **data}
        else:
            if admin_mode:
                execute("""UPDATE patients SET full_name=%s, phone=%s, address=%s, dob=%s, gender=%s
                           WHERE id=%s""", (data["full_name"], data["phone"], data["address"],
                                            data["dob"], data["gender"], patient["id"]))
            else:
                execute("UPDATE patients SET full_name=%s, phone=%s, address=%s WHERE id=%s",
                        (data["full_name"], data["phone"], data["address"], patient["id"]))
                session["name"] = data["full_name"]
            if photo:
                store_photo(photo, patient["id"], old=patient["photo"])
            flash("Details saved.", "success")
            return redirect(request.path)
    return render_template("profile.html", patient=patient, admin_mode=admin_mode)


@app.route("/patient/profile", methods=["GET", "POST"])
@patient_required
def patient_profile():
    patient = load_patient()
    if not patient:
        session.clear()
        return redirect(url_for("login"))
    return profile_view(patient, admin_mode=False)


@app.route("/admin/patients/<int:patient_id>/edit", methods=["GET", "POST"])
@admin_required
def admin_patient_edit(patient_id):
    patient = query("SELECT * FROM patients WHERE id=%s", (patient_id,), one=True)
    if not patient:
        abort(404, "Patient not found.")
    return profile_view(patient, admin_mode=True)


@app.route("/patient/appointments", methods=["GET", "POST"])
@patient_required
def patient_appointments():
    pid = session["user_id"]
    if request.method == "POST":
        doctor_id = request.form.get("doctor_id", type=int)
        slot = request.form.get("slot", "")
        reason = request.form.get("reason", "").strip()
        errors = []
        if not query("SELECT id FROM doctors WHERE id=%s AND available=1", (doctor_id,), one=True):
            errors.append("Select an available doctor.")
        when = None
        try:
            day = date.fromisoformat(request.form.get("appt_date", ""))
            if slot not in SLOTS:
                raise ValueError
            when = datetime.strptime(f"{day} {slot}", "%Y-%m-%d %H:%M")
            if when <= datetime.now() or day > date.today() + timedelta(days=90):
                errors.append("Choose a time in the future, within the next 90 days.")
        except ValueError:
            errors.append("Choose a valid date and time slot.")
        if not 3 <= len(reason) <= 255:
            errors.append("Tell us the reason for your visit (3–255 characters).")
        if not errors and query("""SELECT id FROM appointments WHERE doctor_id=%s AND appt_date=%s
                                   AND slot=%s AND status IN ('Pending','Confirmed')""",
                                (doctor_id, day, slot), one=True):
            errors.append("That slot is already booked. Please choose another time.")
        if errors:
            flash_all(errors)
        else:
            execute("""INSERT INTO appointments (patient_id,doctor_id,appt_date,slot,reason)
                       VALUES (%s,%s,%s,%s,%s)""", (pid, doctor_id, day, slot, reason))
            flash("Appointment requested. The front desk will confirm it shortly.", "success")
            return redirect(url_for("patient_appointments"))
    appointments = query("""SELECT ap.*, d.full_name AS doctor_name, d.specialization
                            FROM appointments ap JOIN doctors d ON d.id=ap.doctor_id
                            WHERE ap.patient_id=%s ORDER BY ap.appt_date DESC, ap.slot DESC""", (pid,))
    doctors = query("SELECT id, full_name, specialization FROM doctors WHERE available=1 ORDER BY full_name")
    today = date.today()
    return render_template("patient/appointments.html", appointments=appointments, doctors=doctors,
                           form=request.form if request.method == "POST" else request.args,
                           min_date=today.isoformat(),
                           max_date=(today + timedelta(days=90)).isoformat(), today=today)


@app.route("/patient/appointments/<int:appointment_id>/cancel", methods=["POST"])
@patient_required
def patient_cancel_appointment(appointment_id):
    execute("""UPDATE appointments SET status='Cancelled' WHERE id=%s AND patient_id=%s
               AND status IN ('Pending','Confirmed')""", (appointment_id, session["user_id"]))
    flash("Appointment cancelled.", "success")
    return redirect(url_for("patient_appointments"))


# ------------------------------------------------- admin: appointments, messages
APPT_STATUSES = ("Pending", "Confirmed", "Completed", "Cancelled")
APPT_TRANSITIONS = {"Pending": ("Confirmed", "Cancelled"), "Confirmed": ("Completed", "Cancelled")}


@app.route("/admin/appointments")
@admin_required
def admin_appointments():
    status = request.args.get("status", "")
    where, args = ("WHERE ap.status=%s", (status,)) if status in APPT_STATUSES else ("", ())
    rows = query(f"""SELECT ap.*, p.full_name AS patient_name, p.phone AS patient_phone,
                            d.full_name AS doctor_name
                     FROM appointments ap JOIN patients p ON p.id=ap.patient_id
                     JOIN doctors d ON d.id=ap.doctor_id {where}
                     ORDER BY ap.appt_date DESC, ap.slot DESC LIMIT 300""", args)
    return render_template("admin/appointments.html", appointments=rows, status=status,
                           statuses=APPT_STATUSES, transitions=APPT_TRANSITIONS)


@app.route("/admin/appointments/<int:appointment_id>/status", methods=["POST"])
@admin_required
def admin_appointment_status(appointment_id):
    new = request.form.get("status", "")
    current = query("SELECT status FROM appointments WHERE id=%s", (appointment_id,), one=True)
    if not current or new not in APPT_TRANSITIONS.get(current["status"], ()):
        flash("That change isn't allowed for this appointment.", "error")
    else:
        execute("UPDATE appointments SET status=%s WHERE id=%s", (new, appointment_id))
        flash(f"Appointment marked {new.lower()}.", "success")
    return redirect(request.referrer or url_for("admin_appointments"))


@app.route("/admin/messages")
@admin_required
def admin_messages():
    rows = query("SELECT * FROM contact_messages ORDER BY is_read ASC, created_at DESC LIMIT 200")
    return render_template("admin/messages.html", messages=rows)


@app.route("/admin/messages/<int:message_id>/read", methods=["POST"])
@admin_required
def admin_message_read(message_id):
    execute("UPDATE contact_messages SET is_read=1 WHERE id=%s", (message_id,))
    return redirect(url_for("admin_messages"))


@app.route("/admin/messages/<int:message_id>/delete", methods=["POST"])
@admin_required
def admin_message_delete(message_id):
    execute("DELETE FROM contact_messages WHERE id=%s", (message_id,))
    flash("Message deleted.", "success")
    return redirect(url_for("admin_messages"))


# ------------------------------------------------------------------- errors
def handle_error(err):
    code = getattr(err, "code", 500) or 500
    message = getattr(err, "description", None) if code != 500 else "Something went wrong on our side."
    if code == 413:
        message = "That file is too large. Photos must be 2 MB or smaller."
    return render_template("error.html", code=code, message=message), code


for _code in (400, 403, 404, 405, 413, 500):
    app.register_error_handler(_code, handle_error)

bootstrap()

if __name__ == "__main__":
    app.run(debug=os.environ.get("FLASK_DEBUG") == "1")
