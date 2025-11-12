-- Init schema for sertifikat_db
-- Compatible with MySQL 5.7+/8.0+

-- 1) Create database
CREATE DATABASE IF NOT EXISTS `sertifikat_db` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE `sertifikat_db`;

-- 2) Table: users
-- Used by backend/routes/auth.js for simple email/password login
CREATE TABLE IF NOT EXISTS `users` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `email` VARCHAR(255) NOT NULL,
  `password` VARCHAR(255) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Seed: default admin user (change password ASAP)
INSERT INTO `users` (`email`, `password`)
SELECT 'admin@example.com', 'admin123'
WHERE NOT EXISTS (SELECT 1 FROM `users` WHERE `email` = 'admin@example.com');

-- 3) Table: certificates
-- Used throughout backend/routes/certificates.js and server.js (/api/verify)
CREATE TABLE IF NOT EXISTS `certificates` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `certificate_number` VARCHAR(64) NOT NULL,
  `name` VARCHAR(255) NOT NULL,
  `place_of_birth` VARCHAR(128) DEFAULT NULL,
  `date_of_birth` DATE NOT NULL,
  `certificate_title` VARCHAR(255) NOT NULL,
  `category` VARCHAR(128) DEFAULT NULL,
  `issued_date` DATE NOT NULL,
  `pdf_url` VARCHAR(512) DEFAULT NULL,
  `verify_code` VARCHAR(16) NOT NULL,
  `company_name` VARCHAR(255) DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_certificates_number` (`certificate_number`),
  UNIQUE KEY `uk_certificates_verify_code` (`verify_code`),
  KEY `ix_certificates_certificate_number` (`certificate_number`),
  KEY `ix_certificates_name` (`name`),
  KEY `ix_certificates_date_of_birth` (`date_of_birth`),
  KEY `ix_certificates_issued_date` (`issued_date`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Optional: Example row (comment out if not needed)
-- INSERT INTO `certificates` (
--   `certificate_number`, `name`, `place_of_birth`, `date_of_birth`,
--   `certificate_title`, `category`, `issued_date`, `pdf_url`, `verify_code`, `company_name`
-- ) VALUES (
--   '001/PT-ABC/01-2025', 'John Doe', 'Jakarta', '1990-01-01',
--   'Pelatihan K3', 'K3', '2025-01-15', 'https://example.com/cert.pdf', 'AbC123xY', 'PT ABC'
-- );

-- 4) Table: categories (manage certificate categories)
CREATE TABLE IF NOT EXISTS `categories` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(128) NOT NULL,
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `uk_categories_name` (`name`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Ensure unique index exists on certificate_number for existing deployments
ALTER TABLE `certificates`
  ADD UNIQUE KEY `uk_certificates_number` (`certificate_number`);
