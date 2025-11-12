-- ============================================================================
-- COMPLETE DATABASE MIGRATION SCRIPT
-- Sertifikat Verification System
-- ============================================================================
-- This file contains the complete database schema for easy migration
-- Compatible with MySQL 5.7+ / 8.0+
-- 
-- Usage:
--   mysql -u root -p < complete_database.sql
-- 
-- Or import via phpMyAdmin/MySQL Workbench
-- ============================================================================

-- Drop database if exists (WARNING: This will delete all data!)
-- Uncomment the line below if you want to start fresh
-- DROP DATABASE IF EXISTS `sertifikat_db`;

-- Create database
CREATE DATABASE IF NOT EXISTS `sertifikat_db` 
  CHARACTER SET utf8mb4 
  COLLATE utf8mb4_unicode_ci;

USE `sertifikat_db`;

-- ============================================================================
-- TABLE: users
-- ============================================================================
-- Stores admin user credentials for authentication
-- Used by: backend/routes/auth.js
-- ============================================================================

CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(255) NOT NULL COMMENT 'User email address (unique)',
  `password` VARCHAR(255) NOT NULL COMMENT 'User password (plain text or hashed)',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Admin users table for authentication';

-- ============================================================================
-- TABLE: categories
-- ============================================================================
-- Stores certificate categories (e.g., K3, Pelatihan, Kompetensi)
-- Used by: backend/routes/certificates.js
-- ============================================================================

CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(128) NOT NULL COMMENT 'Category name (unique)',
  `description` TEXT DEFAULT NULL COMMENT 'Category description',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_categories_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Certificate categories';

-- ============================================================================
-- TABLE: certificate_templates
-- ============================================================================
-- Stores certificate templates uploaded by admin
-- Templates are used to generate certificates with data overlay
-- Used by: backend/routes/templates.js, backend/services/pdfGenerator.js
-- ============================================================================

CREATE TABLE IF NOT EXISTS `certificate_templates` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL COMMENT 'Template name (e.g., "Template Pelatihan K3")',
  `description` TEXT DEFAULT NULL COMMENT 'Template description',
  `file_path` VARCHAR(512) NOT NULL COMMENT 'Path to template file (PDF or image)',
  `file_type` ENUM('pdf', 'image') NOT NULL DEFAULT 'pdf' COMMENT 'Template file type',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Active status (1=active, 0=inactive)',
  `category` VARCHAR(128) DEFAULT NULL COMMENT 'Associated category (optional)',
  `coordinates` JSON DEFAULT NULL COMMENT 'JSON with text field coordinates: {name: {x, y, size, font}, company: {x, y, size, font}, etc}',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_template_category` (`category`),
  KEY `ix_template_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Certificate templates for PDF generation';

-- ============================================================================
-- TABLE: certificates
-- ============================================================================
-- Main table storing all certificate records
-- Used by: backend/routes/certificates.js, backend/server.js (/api/verify)
-- ============================================================================

CREATE TABLE IF NOT EXISTS `certificates` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `certificate_number` VARCHAR(64) NOT NULL COMMENT 'Unique certificate number (format: NNN/COMPANY/MM-YYYY)',
  `name` VARCHAR(255) NOT NULL COMMENT 'Certificate holder name',
  `place_of_birth` VARCHAR(128) DEFAULT NULL COMMENT 'Place of birth',
  `date_of_birth` DATE NOT NULL COMMENT 'Date of birth',
  `certificate_title` VARCHAR(255) NOT NULL COMMENT 'Certificate title/name',
  `category` VARCHAR(128) DEFAULT NULL COMMENT 'Certificate category',
  `competency_field` VARCHAR(255) DEFAULT NULL COMMENT 'Bidang Kompetensi (for competency certificates)',
  `issued_date` DATE NOT NULL COMMENT 'Certificate issue date',
  `place_of_issue` VARCHAR(128) DEFAULT NULL COMMENT 'Place where certificate was issued',
  `pdf_url` VARCHAR(512) DEFAULT NULL COMMENT 'Public URL to certificate PDF (legacy)',
  `verify_code` VARCHAR(16) NOT NULL COMMENT 'Unique verification code for public verification',
  `company_name` VARCHAR(255) DEFAULT NULL COMMENT 'Company/organization name',
  `template_id` INT UNSIGNED DEFAULT NULL COMMENT 'Reference to template used',
  `generated_pdf_path` VARCHAR(512) DEFAULT NULL COMMENT 'Path to generated PDF file',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_certificates_number` (`certificate_number`),
  UNIQUE KEY `uk_certificates_verify_code` (`verify_code`),
  KEY `ix_certificates_certificate_number` (`certificate_number`),
  KEY `ix_certificates_name` (`name`),
  KEY `ix_certificates_date_of_birth` (`date_of_birth`),
  KEY `ix_certificates_issued_date` (`issued_date`),
  KEY `ix_certificates_competency_field` (`competency_field`),
  KEY `ix_certificates_template_id` (`template_id`),
  KEY `ix_certificates_company_name` (`company_name`),
  KEY `ix_certificates_verify_code` (`verify_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
COMMENT='Main certificates table';

-- ============================================================================
-- FOREIGN KEY CONSTRAINTS (Optional)
-- ============================================================================
-- Uncomment if you want referential integrity enforcement
-- Note: This may prevent deletion of templates/categories that are in use

-- ALTER TABLE `certificates`
--   ADD CONSTRAINT `fk_certificates_template` 
--   FOREIGN KEY (`template_id`) REFERENCES `certificate_templates`(`id`) 
--   ON DELETE SET NULL ON UPDATE CASCADE;

-- ============================================================================
-- INITIAL DATA / SEED DATA
-- ============================================================================

-- Seed: Default admin user
-- Password: admin123 (CHANGE THIS IMMEDIATELY IN PRODUCTION!)
INSERT INTO `users` (`email`, `password`)
SELECT 'admin@example.com', 'admin123'
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email` = 'admin@example.com');

-- Seed: Default categories (optional)
INSERT INTO `categories` (`name`, `description`) VALUES
  ('K3', 'Keselamatan dan Kesehatan Kerja'),
  ('Pelatihan', 'Sertifikat Pelatihan Umum'),
  ('Kompetensi', 'Sertifikat Kompetensi Profesi')
ON DUPLICATE KEY UPDATE `name` = VALUES(`name`);

-- ============================================================================
-- EXAMPLE DATA (Optional - Comment out if not needed)
-- ============================================================================

-- Example certificate template
-- INSERT INTO `certificate_templates` (
--   `name`, `description`, `file_path`, `file_type`, `category`, `coordinates`
-- ) VALUES (
--   'Template K3 Standard',
--   'Template standar untuk sertifikat K3',
--   '/uploads/templates/template_k3.pdf',
--   'pdf',
--   'K3',
--   '{"name": {"x": 300, "y": 400, "size": 24, "font": "Helvetica-Bold"}}'
-- );

-- Example certificate record
-- INSERT INTO `certificates` (
--   `certificate_number`, `name`, `place_of_birth`, `date_of_birth`,
--   `certificate_title`, `category`, `competency_field`, `issued_date`, 
--   `place_of_issue`, `verify_code`, `company_name`, `template_id`
-- ) VALUES (
--   '001/PT-EXAMPLE/01-2025', 
--   'John Doe', 
--   'Jakarta', 
--   '1990-01-15',
--   'Sertifikat Pelatihan K3 Umum', 
--   'K3', 
--   NULL,
--   '2025-01-20', 
--   'Jakarta',
--   'ABC123XY', 
--   'PT Example Indonesia',
--   1
-- );

-- ============================================================================
-- DATABASE INFORMATION
-- ============================================================================

SELECT 
  'Database migration completed successfully!' AS status,
  DATABASE() AS current_database,
  VERSION() AS mysql_version,
  NOW() AS migration_time;

-- Show all tables
SHOW TABLES;

-- ============================================================================
-- END OF MIGRATION SCRIPT
-- ============================================================================
