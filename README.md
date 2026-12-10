# CarePoint Hospital Management System (Flask + MySQL)

A complete hospital website and management system: public landing site, patient portal with
photo profiles and appointment booking, admin back office, and a cash-payment module with
change calculation and printable receipts.

## What's included

**Public website:** landing page, About, Services, Doctors, Contact (form saves to the database).
**Patients:** sign up with optional photo, log in → **Home** page, book/cancel appointments, view admissions and receipts, edit profile and photo.
**Admin:** dashboard, register/search/edit patients (with photo), admit/discharge, manage doctors, confirm/complete/cancel appointments, take cash payments + receipts, read contact messages.
**Accessibility:** skip link, ARIA landmarks/live regions, text-size buttons, high-contrast mode, optional auto-scroll, back-to-top, full keyboard support, reduced-motion support.
**Security:** hashed passwords, session auth, CSRF tokens, parameterised SQL, validated image uploads (type sniffed, max 2 MB).

## Folder structure

```
hospital_management_system/
├── app.py                  # all routes
├── schema.sql              # fresh install (all tables)
├── migration_v2.sql        # upgrade an existing database (photo, appointments, messages)
├── requirements.txt  .env.example  README.md
├── static/
│   ├── css/style.css
│   ├── js/main.js  payment.js
│   ├── img/hero.svg about.svg favicon.svg      # replaceable, see "Images"
│   └── uploads/patients/                        # patient photos are saved here
└── templates/
    ├── base.html  _ui.html  index.html  about.html  services.html
    ├── public_doctors.html  contact.html  login.html  signup.html  profile.html  receipt.html  error.html
    ├── patient/  home, appointments, dashboard
    └── admin/    dashboard, patients, appointments, admissions, doctors, payment_new, payments, messages
```

## Setup

1. **Database.** In MySQL Workbench open `schema.sql` and run it (lightning icon).
   *Already have the first version running?* Run **`migration_v2.sql`** instead; it adds the new
   columns and tables without touching your data.
2. **Python packages**
   ```
   python -m venv venv
   venv\Scripts\activate            # Windows   (macOS/Linux: source venv/bin/activate)
   pip install -r requirements.txt
   ```
3. **Configure.** Copy `.env.example` to **`.env`** (exact name) and set `DB_PASSWORD` and `SECRET_KEY`.
4. **Run** `python app.py` and open http://127.0.0.1:5000

Default staff login: **admin / Admin@123** (created on first start; change it in `.env` first).

## Your hospital's details

The website reads these from `.env`, so no code edits are needed:

| Setting | Shown in |
|---|---|
| `HOSPITAL_NAME` | header, footer, receipts |
| `HOSPITAL_PHONE` (0431-4532718) | top bar, footer, contact page, "Call" buttons |
| `HOSPITAL_MOBILE` | top bar, footer, contact page |
| `HOSPITAL_EMAIL` | top bar, footer, contact page |
| `HOSPITAL_ADDRESS`, `HOSPITAL_HOURS` | footer, contact, About |

**Replace the placeholder mobile number and email** with your real ones, then restart the app.

## Images

The bundled pictures are original illustrations (`static/img/hero.svg`, `about.svg`). To use real
photographs, just drop files named **`hero.jpg`** and **`about.jpg`** (or `.webp` / `.png`) into
`static/img/`. They are picked up automatically, with no code changes. Use photos you own or
that are licensed for your use. Landscape photos around 1200×900 px work best.
The department and doctor cards use icons and initials; patient and doctor photos come from uploads.

## How patients use it

1. **Register** (optionally add a photo) → **Sign in** → lands on **Home**.
2. **Appointments:** pick a doctor, date and time; status starts as *Pending* until the front desk confirms.
3. **My records:** admissions and cash receipts. **My profile:** change details or photo.

## Cash payment

Admin → *Take payment* → choose the patient (optionally link an admission) → enter treatment cost
and cash received. Change is shown live, recalculated on the server with exact decimals, short
payments are refused, and a numbered receipt opens with a Print button.

## Before going live

HTTPS + `COOKIE_SECURE=1`, a dedicated MySQL user, `gunicorn app:app`, login rate-limiting
(e.g. Flask-Limiter), and regular backups of the database and `static/uploads/`.

## Troubleshooting

- **500 error on every page** → check `.env` exists and `DB_PASSWORD` is correct; the terminal shows the real error.
- **"Unknown column 'photo'" / "Table appointments doesn't exist"** → run `migration_v2.sql`.
- **Photo rejected** → must be JPG, PNG or WebP and ≤ 2 MB.
