-- ============================================================
-- Hospital Management System - MySQL 8.0+ schema
-- Run in MySQL Workbench: File > Open SQL Script > Execute (lightning icon)
-- ============================================================
CREATE DATABASE IF NOT EXISTS hospital_db
  CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE hospital_db;

CREATE TABLE IF NOT EXISTS admins (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  username      VARCHAR(50)  NOT NULL UNIQUE,
  full_name     VARCHAR(100) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS patients (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name     VARCHAR(100) NOT NULL,
  email         VARCHAR(120) NOT NULL UNIQUE,
  phone         VARCHAR(20)  NOT NULL,
  dob           DATE NOT NULL,
  gender        ENUM('Male','Female','Other') NOT NULL,
  address       VARCHAR(255) NOT NULL,
  photo         VARCHAR(255) NULL,
  password_hash VARCHAR(255) NOT NULL,
  created_at    TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_patients_name (full_name)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS doctors (
  id             INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  full_name      VARCHAR(100) NOT NULL,
  specialization VARCHAR(100) NOT NULL,
  phone          VARCHAR(20)  NOT NULL,
  email          VARCHAR(120) NULL,
  available      TINYINT(1) NOT NULL DEFAULT 1,
  created_at     TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS admissions (
  id            INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  patient_id    INT UNSIGNED NOT NULL,
  doctor_id     INT UNSIGNED NOT NULL,
  ward          VARCHAR(50)  NOT NULL,
  reason        VARCHAR(255) NOT NULL,
  status        ENUM('Admitted','Discharged') NOT NULL DEFAULT 'Admitted',
  admitted_on   DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  discharged_on DATETIME NULL,
  admitted_by   INT UNSIGNED NULL,
  CONSTRAINT fk_adm_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE RESTRICT,
  CONSTRAINT fk_adm_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(id)  ON DELETE RESTRICT,
  CONSTRAINT fk_adm_admin   FOREIGN KEY (admitted_by) REFERENCES admins(id)  ON DELETE SET NULL,
  INDEX idx_adm_status (status),
  INDEX idx_adm_patient (patient_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id              INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  receipt_no      VARCHAR(30) NOT NULL UNIQUE,
  patient_id      INT UNSIGNED NOT NULL,
  admission_id    INT UNSIGNED NULL,
  description     VARCHAR(255) NOT NULL,
  amount_due      DECIMAL(10,2) NOT NULL,
  cash_received   DECIMAL(10,2) NOT NULL,
  change_returned DECIMAL(10,2) NOT NULL,
  payment_method  ENUM('Cash') NOT NULL DEFAULT 'Cash',
  paid_at         DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  received_by     INT UNSIGNED NULL,
  CONSTRAINT fk_pay_patient   FOREIGN KEY (patient_id)   REFERENCES patients(id)   ON DELETE RESTRICT,
  CONSTRAINT fk_pay_admission FOREIGN KEY (admission_id) REFERENCES admissions(id) ON DELETE SET NULL,
  CONSTRAINT fk_pay_admin     FOREIGN KEY (received_by)  REFERENCES admins(id)     ON DELETE SET NULL,
  CONSTRAINT chk_amount CHECK (amount_due > 0),
  CONSTRAINT chk_cash   CHECK (cash_received >= amount_due),
  INDEX idx_pay_patient (patient_id),
  INDEX idx_pay_date (paid_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS appointments (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  patient_id INT UNSIGNED NOT NULL,
  doctor_id  INT UNSIGNED NOT NULL,
  appt_date  DATE NOT NULL,
  slot       CHAR(5) NOT NULL,                -- 24h time such as '09:30'
  reason     VARCHAR(255) NOT NULL,
  status     ENUM('Pending','Confirmed','Completed','Cancelled') NOT NULL DEFAULT 'Pending',
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT fk_ap_patient FOREIGN KEY (patient_id) REFERENCES patients(id) ON DELETE RESTRICT,
  CONSTRAINT fk_ap_doctor  FOREIGN KEY (doctor_id)  REFERENCES doctors(id)  ON DELETE RESTRICT,
  INDEX idx_ap_slot (doctor_id, appt_date, slot),
  INDEX idx_ap_patient (patient_id),
  INDEX idx_ap_status (status)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS contact_messages (
  id         INT UNSIGNED AUTO_INCREMENT PRIMARY KEY,
  name       VARCHAR(100) NOT NULL,
  email      VARCHAR(120) NOT NULL,
  phone      VARCHAR(20)  NULL,
  subject    VARCHAR(150) NOT NULL,
  message    TEXT NOT NULL,
  is_read    TINYINT(1) NOT NULL DEFAULT 0,
  created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_msg_read (is_read, created_at)
) ENGINE=InnoDB;

-- Sample doctors (optional)
INSERT INTO doctors (full_name, specialization, phone, email, available) VALUES
 ('Dr. Meera Krishnan', 'General Medicine', '9840011111', 'meera@example.com', 1),
 ('Dr. Arjun Rao',      'Cardiology',       '9840022222', 'arjun@example.com', 1),
 ('Dr. Sana Iqbal',     'Pediatrics',       '9840033333', 'sana@example.com',  1);

-- NOTE: The first admin account is created automatically by app.py on first start
-- (password stored as a salted hash), so no admin row is inserted here.
