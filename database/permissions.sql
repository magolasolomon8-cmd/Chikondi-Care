-- Run as root, AFTER chikondicare.sql. The password here must match DB_PASSWORD in backend/.env
CREATE USER IF NOT EXISTS 'chikondicare_backend'@'localhost' IDENTIFIED BY 'change-this-password';

-- ChikondiCare: permissions for the application's database account.
-- Run as root. Safe to run more than once. Changes permissions only, not data.

-- Read all tables and allow row locking
GRANT SELECT, LOCK TABLES ON `chikondicare`.* TO 'chikondicare_backend'@'localhost';

-- Add and change records
GRANT INSERT, UPDATE ON `chikondicare`.`users` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE ON `chikondicare`.`patients` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE ON `chikondicare`.`appointments` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE ON `chikondicare`.`consultation_types` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE ON `chikondicare`.`medicines` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE ON `chikondicare`.`invoices` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE ON `chikondicare`.`invoice_items` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE, DELETE ON `chikondicare`.`doctor_availabilities` TO 'chikondicare_backend'@'localhost';
GRANT INSERT, UPDATE, DELETE ON `chikondicare`.`visiting_doctor_schedules` TO 'chikondicare_backend'@'localhost';

-- Add only
GRANT INSERT ON `chikondicare`.`audit_logs` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`doctors` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`patient_next_of_kin` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`consultations` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`prescriptions` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`consultation_fee_settings` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`payments` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`payment_reconciliations` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`dispensations` TO 'chikondicare_backend'@'localhost';
GRANT INSERT ON `chikondicare`.`stock_movements` TO 'chikondicare_backend'@'localhost';

-- Admin edits doctor details (FR-ADM-010)
GRANT UPDATE (`doctor_number`, `telephone`, `consulting_room`) ON `chikondicare`.`doctors` TO 'chikondicare_backend'@'localhost';

-- Edit next of kin details
GRANT UPDATE ON `chikondicare`.`patient_next_of_kin` TO 'chikondicare_backend'@'localhost';

-- Confirm the result
SHOW GRANTS FOR 'chikondicare_backend'@'localhost';
