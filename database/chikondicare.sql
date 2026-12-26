CREATE DATABASE IF NOT EXISTS `chikondicare` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `chikondicare`;

-- phpMyAdmin SQL Dump
-- version 5.2.1
-- https://www.phpmyadmin.net/
--
-- Host: 127.0.0.1
-- Generation Time: Dec 22, 2026 at 06:44 PM
-- Server version: 10.4.32-MariaDB
-- PHP Version: 8.2.12

SET SQL_MODE = "NO_AUTO_VALUE_ON_ZERO";
START TRANSACTION;
SET time_zone = "+00:00";


/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!40101 SET NAMES utf8mb4 */;

--
-- Database: `chikondicare`
--

-- --------------------------------------------------------

--
-- Table structure for table `appointments`
--

CREATE TABLE `appointments` (
  `appointment_id` int(10) UNSIGNED NOT NULL,
  `patient_id` int(10) UNSIGNED NOT NULL,
  `doctor_id` int(10) UNSIGNED NOT NULL,
  `booked_by` int(10) UNSIGNED NOT NULL,
  `appointment_date` date NOT NULL,
  `start_time` time NOT NULL,
  `status` enum('BOOKED','CHECKED_IN','COMPLETED','CANCELLED') NOT NULL DEFAULT 'BOOKED',
  `checked_in_at` datetime DEFAULT NULL,
  `cancelled_at` datetime DEFAULT NULL,
  `cancellation_reason` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `slot_active` tinyint(4) GENERATED ALWAYS AS (case when `status` = 'CANCELLED' then NULL else 1 end) STORED
) ;


-- --------------------------------------------------------

--
-- Table structure for table `audit_logs`
--

CREATE TABLE `audit_logs` (
  `audit_log_id` bigint(20) UNSIGNED NOT NULL,
  `user_id` int(10) UNSIGNED NOT NULL,
  `action` varchar(50) NOT NULL,
  `target_type` varchar(50) DEFAULT NULL,
  `target_id` bigint(20) UNSIGNED DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `consultations`
--

CREATE TABLE `consultations` (
  `consultation_id` int(10) UNSIGNED NOT NULL,
  `appointment_id` int(10) UNSIGNED NOT NULL,
  `fee_setting_id` int(10) UNSIGNED NOT NULL,
  `diagnosis` text NOT NULL,
  `consultation_notes` text NOT NULL,
  `consulted_at` datetime NOT NULL DEFAULT current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `consultation_fee_settings`
--

CREATE TABLE `consultation_fee_settings` (
  `fee_setting_id` int(10) UNSIGNED NOT NULL,
  `consultation_type_id` int(10) UNSIGNED NOT NULL,
  `fee_amount` decimal(12,2) NOT NULL,
  `effective_from` date NOT NULL,
  `set_by` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ;


-- --------------------------------------------------------

--
-- Table structure for table `consultation_types`
--

CREATE TABLE `consultation_types` (
  `consultation_type_id` int(10) UNSIGNED NOT NULL,
  `type_code` varchar(40) NOT NULL,
  `type_name` varchar(100) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `dispensations`
--

CREATE TABLE `dispensations` (
  `dispensation_id` int(10) UNSIGNED NOT NULL,
  `invoice_item_id` int(10) UNSIGNED NOT NULL,
  `stock_movement_id` bigint(20) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `doctors`
--

CREATE TABLE `doctors` (
  `doctor_id` int(10) UNSIGNED NOT NULL,
  `user_id` int(10) UNSIGNED NOT NULL,
  `doctor_number` varchar(30) NOT NULL,
  `telephone` varchar(30) NOT NULL,
  `consulting_room` varchar(30) NOT NULL,
  `employment_type` enum('FULL_TIME','VISITING') NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `doctor_availabilities`
--

CREATE TABLE `doctor_availabilities` (
  `availability_id` int(10) UNSIGNED NOT NULL,
  `doctor_id` int(10) UNSIGNED NOT NULL,
  `weekday` tinyint(3) UNSIGNED NOT NULL,
  `start_time` time NOT NULL,
  `end_time` time NOT NULL
) ;


-- --------------------------------------------------------

--
-- Table structure for table `invoices`
--

CREATE TABLE `invoices` (
  `invoice_id` int(10) UNSIGNED NOT NULL,
  `consultation_id` int(10) UNSIGNED NOT NULL,
  `invoice_number` varchar(40) NOT NULL,
  `created_by` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `issued_at` datetime DEFAULT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `invoice_items`
--

CREATE TABLE `invoice_items` (
  `invoice_item_id` int(10) UNSIGNED NOT NULL,
  `invoice_id` int(10) UNSIGNED NOT NULL,
  `prescription_id` int(10) UNSIGNED DEFAULT NULL,
  `item_type` enum('CONSULTATION','MEDICINE') NOT NULL,
  `description` varchar(255) NOT NULL,
  `quantity` int(10) UNSIGNED NOT NULL,
  `unit_price` decimal(12,2) NOT NULL
) ;


-- --------------------------------------------------------

--
-- Table structure for table `medicines`
--

CREATE TABLE `medicines` (
  `medicine_id` int(10) UNSIGNED NOT NULL,
  `medicine_code` varchar(40) NOT NULL,
  `medicine_name` varchar(150) NOT NULL,
  `strength` varchar(60) NOT NULL,
  `dosage_form` varchar(60) NOT NULL,
  `dispensing_unit` varchar(30) NOT NULL,
  `unit_price` decimal(12,2) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1
) ;


-- --------------------------------------------------------

--
-- Table structure for table `patients`
--

CREATE TABLE `patients` (
  `patient_id` int(10) UNSIGNED NOT NULL,
  `patient_number` varchar(30) NOT NULL,
  `full_name` varchar(150) NOT NULL,
  `date_of_birth` date NOT NULL,
  `gender` varchar(30) NOT NULL,
  `residential_address` varchar(255) NOT NULL,
  `telephone` varchar(30) NOT NULL,
  `primary_doctor_id` int(10) UNSIGNED NOT NULL,
  `registered_by` int(10) UNSIGNED NOT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `patient_next_of_kin`
--

CREATE TABLE `patient_next_of_kin` (
  `patient_id` int(10) UNSIGNED NOT NULL,
  `full_name` varchar(150) NOT NULL,
  `relationship` varchar(60) NOT NULL,
  `telephone` varchar(30) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `payments`
--

CREATE TABLE `payments` (
  `payment_id` int(10) UNSIGNED NOT NULL,
  `invoice_id` int(10) UNSIGNED NOT NULL,
  `receipt_number` varchar(40) NOT NULL,
  `amount_paid` decimal(12,2) NOT NULL,
  `payment_method` varchar(30) NOT NULL,
  `collected_by` int(10) UNSIGNED NOT NULL,
  `paid_at` datetime NOT NULL DEFAULT current_timestamp()
) ;


-- --------------------------------------------------------

--
-- Table structure for table `payment_reconciliations`
--

CREATE TABLE `payment_reconciliations` (
  `reconciliation_id` int(10) UNSIGNED NOT NULL,
  `business_date` date NOT NULL,
  `payment_method` varchar(30) NOT NULL,
  `expected_amount` decimal(14,2) NOT NULL,
  `actual_amount` decimal(14,2) NOT NULL,
  `reconciled_by` int(10) UNSIGNED NOT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `reconciled_at` datetime NOT NULL DEFAULT current_timestamp()
) ;


-- --------------------------------------------------------

--
-- Table structure for table `permissions`
--

CREATE TABLE `permissions` (
  `permission_id` int(10) UNSIGNED NOT NULL,
  `permission_code` varchar(80) NOT NULL,
  `description` varchar(255) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `prescriptions`
--

CREATE TABLE `prescriptions` (
  `prescription_id` int(10) UNSIGNED NOT NULL,
  `consultation_id` int(10) UNSIGNED NOT NULL,
  `medicine_id` int(10) UNSIGNED NOT NULL,
  `dosage` varchar(100) NOT NULL,
  `frequency` varchar(100) NOT NULL,
  `duration` varchar(60) NOT NULL,
  `quantity_prescribed` int(10) UNSIGNED NOT NULL,
  `instructions` text DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ;


-- --------------------------------------------------------

--
-- Table structure for table `roles`
--

CREATE TABLE `roles` (
  `role_id` int(10) UNSIGNED NOT NULL,
  `role_code` varchar(40) NOT NULL,
  `role_name` varchar(80) NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `role_permissions`
--

CREATE TABLE `role_permissions` (
  `role_id` int(10) UNSIGNED NOT NULL,
  `permission_id` int(10) UNSIGNED NOT NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `stock_movements`
--

CREATE TABLE `stock_movements` (
  `stock_movement_id` bigint(20) UNSIGNED NOT NULL,
  `medicine_id` int(10) UNSIGNED NOT NULL,
  `recorded_by` int(10) UNSIGNED NOT NULL,
  `movement_type` enum('RECEIPT','DISPENSE','ADJUSTMENT') NOT NULL,
  `quantity_change` int(11) NOT NULL,
  `notes` varchar(255) DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp()
) ;


-- --------------------------------------------------------

--
-- Table structure for table `users`
--

CREATE TABLE `users` (
  `user_id` int(10) UNSIGNED NOT NULL,
  `role_id` int(10) UNSIGNED NOT NULL,
  `full_name` varchar(150) NOT NULL,
  `username` varchar(80) NOT NULL,
  `password_hash` varchar(255) NOT NULL,
  `is_active` tinyint(1) NOT NULL DEFAULT 1,
  `must_change_password` tinyint(1) NOT NULL DEFAULT 1,
  `failed_login_attempts` int(10) UNSIGNED NOT NULL DEFAULT 0,
  `locked_until` datetime DEFAULT NULL,
  `created_at` datetime NOT NULL DEFAULT current_timestamp(),
  `updated_at` datetime NOT NULL DEFAULT current_timestamp() ON UPDATE current_timestamp()
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;


-- --------------------------------------------------------

--
-- Table structure for table `visiting_doctor_schedules`
--

CREATE TABLE `visiting_doctor_schedules` (
  `visiting_schedule_id` int(10) UNSIGNED NOT NULL,
  `doctor_id` int(10) UNSIGNED NOT NULL,
  `start_date` date NOT NULL,
  `end_date` date NOT NULL
) ;


-- --------------------------------------------------------

--
-- Stand-in structure for view `v_medicine_stock`
-- (See below for the actual view)
--
CREATE TABLE `v_medicine_stock` (
`medicine_id` int(10) unsigned
,`medicine_code` varchar(40)
,`medicine_name` varchar(150)
,`strength` varchar(60)
,`dosage_form` varchar(60)
,`dispensing_unit` varchar(30)
,`is_active` tinyint(1)
,`quantity_in_stock` decimal(32,0)
);

-- --------------------------------------------------------

--
-- Structure for view `v_medicine_stock`
--
DROP TABLE IF EXISTS `v_medicine_stock`;

CREATE ALGORITHM=UNDEFINED SQL SECURITY DEFINER VIEW `v_medicine_stock`  AS SELECT `m`.`medicine_id` AS `medicine_id`, `m`.`medicine_code` AS `medicine_code`, `m`.`medicine_name` AS `medicine_name`, `m`.`strength` AS `strength`, `m`.`dosage_form` AS `dosage_form`, `m`.`dispensing_unit` AS `dispensing_unit`, `m`.`is_active` AS `is_active`, coalesce(sum(`sm`.`quantity_change`),0) AS `quantity_in_stock` FROM (`medicines` `m` left join `stock_movements` `sm` on(`sm`.`medicine_id` = `m`.`medicine_id`)) GROUP BY `m`.`medicine_id`, `m`.`medicine_code`, `m`.`medicine_name`, `m`.`strength`, `m`.`dosage_form`, `m`.`dispensing_unit`, `m`.`is_active` ;

--
-- Indexes for dumped tables
--

--
-- Indexes for table `appointments`
--
ALTER TABLE `appointments`
  ADD PRIMARY KEY (`appointment_id`),
  ADD UNIQUE KEY `uq_appointments_doctor_slot` (`doctor_id`,`appointment_date`,`start_time`,`slot_active`),
  ADD KEY `fk_appointments_patient` (`patient_id`),
  ADD KEY `fk_appointments_booked_by` (`booked_by`);

--
-- Indexes for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD PRIMARY KEY (`audit_log_id`),
  ADD KEY `idx_audit_logs_user_time` (`user_id`,`created_at`);

--
-- Indexes for table `consultations`
--
ALTER TABLE `consultations`
  ADD PRIMARY KEY (`consultation_id`),
  ADD UNIQUE KEY `appointment_id` (`appointment_id`),
  ADD KEY `fk_consultations_fee_setting` (`fee_setting_id`);

--
-- Indexes for table `consultation_fee_settings`
--
ALTER TABLE `consultation_fee_settings`
  ADD PRIMARY KEY (`fee_setting_id`),
  ADD UNIQUE KEY `uq_consultation_fee_type_date` (`consultation_type_id`,`effective_from`),
  ADD KEY `fk_consultation_fee_set_by` (`set_by`);

--
-- Indexes for table `consultation_types`
--
ALTER TABLE `consultation_types`
  ADD PRIMARY KEY (`consultation_type_id`),
  ADD UNIQUE KEY `type_code` (`type_code`),
  ADD UNIQUE KEY `type_name` (`type_name`);

--
-- Indexes for table `dispensations`
--
ALTER TABLE `dispensations`
  ADD PRIMARY KEY (`dispensation_id`),
  ADD UNIQUE KEY `stock_movement_id` (`stock_movement_id`),
  ADD KEY `fk_dispensations_invoice_item` (`invoice_item_id`);

--
-- Indexes for table `doctors`
--
ALTER TABLE `doctors`
  ADD PRIMARY KEY (`doctor_id`),
  ADD UNIQUE KEY `user_id` (`user_id`),
  ADD UNIQUE KEY `doctor_number` (`doctor_number`);

--
-- Indexes for table `doctor_availabilities`
--
ALTER TABLE `doctor_availabilities`
  ADD PRIMARY KEY (`availability_id`),
  ADD UNIQUE KEY `uq_doctor_availabilities_window` (`doctor_id`,`weekday`,`start_time`,`end_time`);

--
-- Indexes for table `invoices`
--
ALTER TABLE `invoices`
  ADD PRIMARY KEY (`invoice_id`),
  ADD UNIQUE KEY `uq_invoices_consultation` (`consultation_id`),
  ADD UNIQUE KEY `uq_invoices_number` (`invoice_number`),
  ADD KEY `fk_invoices_created_by` (`created_by`);

--
-- Indexes for table `invoice_items`
--
ALTER TABLE `invoice_items`
  ADD PRIMARY KEY (`invoice_item_id`),
  ADD UNIQUE KEY `uq_invoice_items_prescription` (`invoice_id`,`prescription_id`),
  ADD KEY `fk_invoice_items_prescription` (`prescription_id`);

--
-- Indexes for table `medicines`
--
ALTER TABLE `medicines`
  ADD PRIMARY KEY (`medicine_id`),
  ADD UNIQUE KEY `medicine_code` (`medicine_code`);

--
-- Indexes for table `patients`
--
ALTER TABLE `patients`
  ADD PRIMARY KEY (`patient_id`),
  ADD UNIQUE KEY `patient_number` (`patient_number`),
  ADD KEY `idx_patients_name` (`full_name`),
  ADD KEY `idx_patients_birth_date` (`date_of_birth`),
  ADD KEY `fk_patients_primary_doctor` (`primary_doctor_id`),
  ADD KEY `fk_patients_registered_by` (`registered_by`);

--
-- Indexes for table `patient_next_of_kin`
--
ALTER TABLE `patient_next_of_kin`
  ADD PRIMARY KEY (`patient_id`);

--
-- Indexes for table `payments`
--
ALTER TABLE `payments`
  ADD PRIMARY KEY (`payment_id`),
  ADD UNIQUE KEY `uq_payments_invoice` (`invoice_id`),
  ADD UNIQUE KEY `uq_payments_receipt` (`receipt_number`),
  ADD KEY `fk_payments_collected_by` (`collected_by`);

--
-- Indexes for table `payment_reconciliations`
--
ALTER TABLE `payment_reconciliations`
  ADD PRIMARY KEY (`reconciliation_id`),
  ADD UNIQUE KEY `uq_reconciliations_date_method` (`business_date`,`payment_method`),
  ADD KEY `fk_reconciliations_user` (`reconciled_by`);

--
-- Indexes for table `permissions`
--
ALTER TABLE `permissions`
  ADD PRIMARY KEY (`permission_id`),
  ADD UNIQUE KEY `permission_code` (`permission_code`);

--
-- Indexes for table `prescriptions`
--
ALTER TABLE `prescriptions`
  ADD PRIMARY KEY (`prescription_id`),
  ADD KEY `fk_prescriptions_consultation` (`consultation_id`),
  ADD KEY `fk_prescriptions_medicine` (`medicine_id`);

--
-- Indexes for table `roles`
--
ALTER TABLE `roles`
  ADD PRIMARY KEY (`role_id`),
  ADD UNIQUE KEY `role_code` (`role_code`),
  ADD UNIQUE KEY `role_name` (`role_name`);

--
-- Indexes for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD PRIMARY KEY (`role_id`,`permission_id`),
  ADD KEY `permission_id` (`permission_id`);

--
-- Indexes for table `stock_movements`
--
ALTER TABLE `stock_movements`
  ADD PRIMARY KEY (`stock_movement_id`),
  ADD KEY `idx_stock_movements_medicine_time` (`medicine_id`,`created_at`),
  ADD KEY `fk_stock_movements_recorded_by` (`recorded_by`);

--
-- Indexes for table `users`
--
ALTER TABLE `users`
  ADD PRIMARY KEY (`user_id`),
  ADD UNIQUE KEY `username` (`username`),
  ADD KEY `fk_users_role` (`role_id`);

--
-- Indexes for table `visiting_doctor_schedules`
--
ALTER TABLE `visiting_doctor_schedules`
  ADD PRIMARY KEY (`visiting_schedule_id`),
  ADD UNIQUE KEY `uq_visiting_schedules_period` (`doctor_id`,`start_date`,`end_date`);

--
-- AUTO_INCREMENT for dumped tables
--

--
-- AUTO_INCREMENT for table `appointments`
--
ALTER TABLE `appointments`
  MODIFY `appointment_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `audit_logs`
--
ALTER TABLE `audit_logs`
  MODIFY `audit_log_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=399;

--
-- AUTO_INCREMENT for table `consultations`
--
ALTER TABLE `consultations`
  MODIFY `consultation_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `consultation_fee_settings`
--
ALTER TABLE `consultation_fee_settings`
  MODIFY `fee_setting_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `consultation_types`
--
ALTER TABLE `consultation_types`
  MODIFY `consultation_type_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=10;

--
-- AUTO_INCREMENT for table `dispensations`
--
ALTER TABLE `dispensations`
  MODIFY `dispensation_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=6;

--
-- AUTO_INCREMENT for table `doctors`
--
ALTER TABLE `doctors`
  MODIFY `doctor_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=9;

--
-- AUTO_INCREMENT for table `doctor_availabilities`
--
ALTER TABLE `doctor_availabilities`
  MODIFY `availability_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `invoices`
--
ALTER TABLE `invoices`
  MODIFY `invoice_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `invoice_items`
--
ALTER TABLE `invoice_items`
  MODIFY `invoice_item_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `medicines`
--
ALTER TABLE `medicines`
  MODIFY `medicine_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `patients`
--
ALTER TABLE `patients`
  MODIFY `patient_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=8;

--
-- AUTO_INCREMENT for table `payments`
--
ALTER TABLE `payments`
  MODIFY `payment_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `payment_reconciliations`
--
ALTER TABLE `payment_reconciliations`
  MODIFY `reconciliation_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `permissions`
--
ALTER TABLE `permissions`
  MODIFY `permission_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=35;

--
-- AUTO_INCREMENT for table `prescriptions`
--
ALTER TABLE `prescriptions`
  MODIFY `prescription_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `roles`
--
ALTER TABLE `roles`
  MODIFY `role_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=7;

--
-- AUTO_INCREMENT for table `stock_movements`
--
ALTER TABLE `stock_movements`
  MODIFY `stock_movement_id` bigint(20) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- AUTO_INCREMENT for table `users`
--
ALTER TABLE `users`
  MODIFY `user_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT, AUTO_INCREMENT=39;

--
-- AUTO_INCREMENT for table `visiting_doctor_schedules`
--
ALTER TABLE `visiting_doctor_schedules`
  MODIFY `visiting_schedule_id` int(10) UNSIGNED NOT NULL AUTO_INCREMENT;

--
-- Constraints for dumped tables
--

--
-- Constraints for table `appointments`
--
ALTER TABLE `appointments`
  ADD CONSTRAINT `fk_appointments_booked_by` FOREIGN KEY (`booked_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_appointments_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`doctor_id`),
  ADD CONSTRAINT `fk_appointments_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`patient_id`);

--
-- Constraints for table `audit_logs`
--
ALTER TABLE `audit_logs`
  ADD CONSTRAINT `fk_audit_logs_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `consultations`
--
ALTER TABLE `consultations`
  ADD CONSTRAINT `fk_consultations_appointment` FOREIGN KEY (`appointment_id`) REFERENCES `appointments` (`appointment_id`),
  ADD CONSTRAINT `fk_consultations_fee_setting` FOREIGN KEY (`fee_setting_id`) REFERENCES `consultation_fee_settings` (`fee_setting_id`);

--
-- Constraints for table `consultation_fee_settings`
--
ALTER TABLE `consultation_fee_settings`
  ADD CONSTRAINT `fk_consultation_fee_set_by` FOREIGN KEY (`set_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_consultation_fee_type` FOREIGN KEY (`consultation_type_id`) REFERENCES `consultation_types` (`consultation_type_id`);

--
-- Constraints for table `dispensations`
--
ALTER TABLE `dispensations`
  ADD CONSTRAINT `fk_dispensations_invoice_item` FOREIGN KEY (`invoice_item_id`) REFERENCES `invoice_items` (`invoice_item_id`),
  ADD CONSTRAINT `fk_dispensations_stock_movement` FOREIGN KEY (`stock_movement_id`) REFERENCES `stock_movements` (`stock_movement_id`);

--
-- Constraints for table `doctors`
--
ALTER TABLE `doctors`
  ADD CONSTRAINT `fk_doctors_user` FOREIGN KEY (`user_id`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `doctor_availabilities`
--
ALTER TABLE `doctor_availabilities`
  ADD CONSTRAINT `fk_doctor_availabilities_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`doctor_id`);

--
-- Constraints for table `invoices`
--
ALTER TABLE `invoices`
  ADD CONSTRAINT `fk_invoices_consultation` FOREIGN KEY (`consultation_id`) REFERENCES `consultations` (`consultation_id`),
  ADD CONSTRAINT `fk_invoices_created_by` FOREIGN KEY (`created_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `invoice_items`
--
ALTER TABLE `invoice_items`
  ADD CONSTRAINT `fk_invoice_items_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`invoice_id`),
  ADD CONSTRAINT `fk_invoice_items_prescription` FOREIGN KEY (`prescription_id`) REFERENCES `prescriptions` (`prescription_id`);

--
-- Constraints for table `patients`
--
ALTER TABLE `patients`
  ADD CONSTRAINT `fk_patients_primary_doctor` FOREIGN KEY (`primary_doctor_id`) REFERENCES `doctors` (`doctor_id`),
  ADD CONSTRAINT `fk_patients_registered_by` FOREIGN KEY (`registered_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `patient_next_of_kin`
--
ALTER TABLE `patient_next_of_kin`
  ADD CONSTRAINT `fk_patient_next_of_kin_patient` FOREIGN KEY (`patient_id`) REFERENCES `patients` (`patient_id`);

--
-- Constraints for table `payments`
--
ALTER TABLE `payments`
  ADD CONSTRAINT `fk_payments_collected_by` FOREIGN KEY (`collected_by`) REFERENCES `users` (`user_id`),
  ADD CONSTRAINT `fk_payments_invoice` FOREIGN KEY (`invoice_id`) REFERENCES `invoices` (`invoice_id`);

--
-- Constraints for table `payment_reconciliations`
--
ALTER TABLE `payment_reconciliations`
  ADD CONSTRAINT `fk_reconciliations_user` FOREIGN KEY (`reconciled_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `prescriptions`
--
ALTER TABLE `prescriptions`
  ADD CONSTRAINT `fk_prescriptions_consultation` FOREIGN KEY (`consultation_id`) REFERENCES `consultations` (`consultation_id`),
  ADD CONSTRAINT `fk_prescriptions_medicine` FOREIGN KEY (`medicine_id`) REFERENCES `medicines` (`medicine_id`);

--
-- Constraints for table `role_permissions`
--
ALTER TABLE `role_permissions`
  ADD CONSTRAINT `role_permissions_ibfk_1` FOREIGN KEY (`role_id`) REFERENCES `roles` (`role_id`) ON DELETE CASCADE,
  ADD CONSTRAINT `role_permissions_ibfk_2` FOREIGN KEY (`permission_id`) REFERENCES `permissions` (`permission_id`) ON DELETE CASCADE;

--
-- Constraints for table `stock_movements`
--
ALTER TABLE `stock_movements`
  ADD CONSTRAINT `fk_stock_movements_medicine` FOREIGN KEY (`medicine_id`) REFERENCES `medicines` (`medicine_id`),
  ADD CONSTRAINT `fk_stock_movements_recorded_by` FOREIGN KEY (`recorded_by`) REFERENCES `users` (`user_id`);

--
-- Constraints for table `users`
--
ALTER TABLE `users`
  ADD CONSTRAINT `fk_users_role` FOREIGN KEY (`role_id`) REFERENCES `roles` (`role_id`);

--
-- Constraints for table `visiting_doctor_schedules`
--
ALTER TABLE `visiting_doctor_schedules`
  ADD CONSTRAINT `fk_visiting_schedules_doctor` FOREIGN KEY (`doctor_id`) REFERENCES `doctors` (`doctor_id`);
COMMIT;

/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;

-- ---------------- Starting data ----------------
SET NAMES utf8mb4;

INSERT INTO `roles` (role_id, role_code, role_name) VALUES
('1', 'ADMINISTRATOR', 'Administrator'),
('2', 'RECEPTIONIST', 'Receptionist'),
('3', 'HEALTH_CARE_ATTENDANT', 'Health Care Attendant'),
('4', 'DOCTOR', 'Doctor'),
('5', 'PHARMACIST', 'Pharmacist'),
('6', 'ACCOUNTANT', 'Accountant');

INSERT INTO `permissions` (permission_id, permission_code, description) VALUES
('1', 'patients.register', 'Register a new patient'),
('2', 'appointments.book', 'Book an appointment for a patient'),
('3', 'appointments.check_in', 'Check in a patient for an appointment'),
('4', 'consultations.record', 'Record a consultation outcome'),
('5', 'prescriptions.dispense', 'Dispense prescribed medicine'),
('6', 'payments.record', 'Record a full payment'),
('7', 'payments.reconcile', 'Reconcile payment collections'),
('8', 'users.manage', 'Manage staff accounts and assign roles'),
('9', 'doctors.manage', 'Manage doctor profiles and schedules'),
('10', 'medicines.manage', 'Manage the medicine catalogue'),
('11', 'consultation_fees.manage', 'Configure consultation types and fees'),
('12', 'audit_logs.view', 'View staff activity logs'),
('13', 'reports.revenue_attendance.view', 'View and export revenue and attendance summaries'),
('14', 'patients.search', 'Search for patients and view registration details'),
('15', 'patients.update', 'Update patient registration details'),
('16', 'appointments.view', 'View appointments and available booking slots'),
('17', 'appointments.cancel', 'Cancel an appointment and record the reason'),
('18', 'appointments.confirmation.print', 'Generate a printable appointment confirmation'),
('19', 'consultations.view', 'View authorized consultation records'),
('20', 'prescriptions.view', 'View authorized prescription records'),
('21', 'payments.view', 'View authorized payment records'),
('22', 'reports.payment_receipt.export', 'Generate a payment receipt PDF'),
('23', 'reports.prescription_record.export', 'Generate a patient prescription record PDF'),
('24', 'reports.daily_appointments.export', 'Export daily appointments as PDF or Excel'),
('25', 'reports.patients_by_doctor.export', 'Export the patient list per doctor as Excel'),
('26', 'reports.visiting_schedule.export', 'Generate the visiting doctor schedule PDF'),
('27', 'invoices.view', 'View issued invoices and their billing lines'),
('28', 'invoices.manage', 'Create and edit draft invoices and issue finalized invoices'),
('29', 'inventory.view', 'View medicine balances and stock movement history'),
('30', 'inventory.receive', 'Record medicine received into stock'),
('31', 'inventory.adjust', 'Record a stock adjustment with a reason'),
('32', 'reports.financial.view', 'View financial reports and revenue analytics'),
('33', 'reports.financial.export', 'Export financial reports in PDF and CSV formats'),
('34', 'reports.daily_appointments.view', 'View and monitor daily clinic appointments');

INSERT INTO `role_permissions` (role_id, permission_id) VALUES
('1', '8'),
('1', '9'),
('1', '10'),
('1', '11'),
('1', '12'),
('1', '13'),
('1', '20'),
('1', '21'),
('1', '22'),
('1', '23'),
('1', '24'),
('1', '25'),
('1', '26'),
('1', '27'),
('1', '29'),
('1', '34'),
('2', '2'),
('2', '14'),
('2', '16'),
('2', '17'),
('2', '18'),
('2', '24'),
('2', '26'),
('3', '1'),
('3', '3'),
('3', '14'),
('3', '15'),
('3', '16'),
('3', '21'),
('3', '22'),
('3', '27'),
('4', '4'),
('4', '16'),
('4', '19'),
('4', '20'),
('4', '23'),
('4', '24'),
('4', '25'),
('5', '5'),
('5', '10'),
('5', '20'),
('5', '21'),
('5', '27'),
('5', '28'),
('5', '29'),
('5', '30'),
('5', '31'),
('6', '6'),
('6', '7'),
('6', '11'),
('6', '21'),
('6', '22'),
('6', '27'),
('6', '32'),
('6', '33');

-- First Administrator. Temporary password: ChangeMe-Admin-2026 (changed at first sign-in)
INSERT INTO `users` (user_id, role_id, username, full_name, password_hash, is_active, must_change_password) VALUES
(1, 1, 'admin@chikondicare.test', 'System Administrator', '$2y$10$WLkW3/BQb4aQUs8YwppF/Oezk.RaaR0yuwk70kO2WNmnZzG74m0bm', 1, 1);

INSERT INTO `consultation_types` (consultation_type_id, type_code, type_name, is_active) VALUES
(1, 'GENERAL', 'General Consultation', 1),
(2, 'SPECIALIST', 'Specialist Consultation', 1),
(3, 'FOLLOW_UP', 'Follow-up Consultation', 1);

INSERT INTO `consultation_fee_settings` (consultation_type_id, fee_amount, effective_from, set_by) VALUES
(1, 5000.00, '2026-01-01', 1),
(2, 10000.00, '2026-01-01', 1),
(3, 3000.00, '2026-01-01', 1);

-- Sample medicines with example prices
INSERT INTO `medicines` (medicine_code, medicine_name, strength, dosage_form, dispensing_unit, unit_price) VALUES
('PARA-500', 'Paracetamol', '500 mg', 'Tablet', 'tablet', 50.00),
('AMOX-250', 'Amoxicillin', '250 mg', 'Capsule', 'capsule', 150.00);
