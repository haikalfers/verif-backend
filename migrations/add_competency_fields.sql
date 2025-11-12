-- Migration: Add competency_field and place_of_issue to certificates table
-- These fields are needed for competency-based certificates

USE `sertifikat_db`;

-- Add competency_field column (Bidang Kompetensi)
ALTER TABLE `certificates`
  ADD COLUMN `competency_field` VARCHAR(255) DEFAULT NULL COMMENT 'Bidang Kompetensi (untuk sertifikat kompetensi)' AFTER `category`;

-- Add place_of_issue column (Tempat Terbit)
ALTER TABLE `certificates`
  ADD COLUMN `place_of_issue` VARCHAR(128) DEFAULT NULL COMMENT 'Tempat Terbit Sertifikat' AFTER `issued_date`;

-- Add index for searching by competency_field
ALTER TABLE `certificates`
  ADD KEY `ix_certificates_competency_field` (`competency_field`);
