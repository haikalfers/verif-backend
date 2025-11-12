-- Migration: Add templates table for certificate templates
-- This table stores certificate templates uploaded by admin

USE `sertifikat_db`;

-- Table: certificate_templates
-- Stores templates that will be used to generate certificates
CREATE TABLE IF NOT EXISTS `certificate_templates` (
  `id` INT UNSIGNED NOT NULL AUTO_INCREMENT,
  `name` VARCHAR(255) NOT NULL COMMENT 'Template name (e.g., "Template Pelatihan K3")',
  `description` TEXT DEFAULT NULL COMMENT 'Template description',
  `file_path` VARCHAR(512) NOT NULL COMMENT 'Path to template file (PDF or image)',
  `file_type` ENUM('pdf', 'image') NOT NULL DEFAULT 'pdf' COMMENT 'Template file type',
  `is_active` TINYINT(1) NOT NULL DEFAULT 1 COMMENT 'Active status',
  `category` VARCHAR(128) DEFAULT NULL COMMENT 'Associated category (optional)',
  `coordinates` JSON DEFAULT NULL COMMENT 'JSON with text field coordinates: {name: {x, y, size, font}, company: {x, y, size, font}, etc}',
  `created_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updated_at` TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `ix_template_category` (`category`),
  KEY `ix_template_active` (`is_active`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- Update certificates table to add generated_pdf_path column
ALTER TABLE `certificates`
  ADD COLUMN `template_id` INT UNSIGNED DEFAULT NULL COMMENT 'Reference to template used' AFTER `company_name`,
  ADD COLUMN `generated_pdf_path` VARCHAR(512) DEFAULT NULL COMMENT 'Path to generated PDF file' AFTER `template_id`,
  ADD KEY `ix_certificates_template_id` (`template_id`);

-- Add foreign key constraint (optional, for referential integrity)
-- ALTER TABLE `certificates`
--   ADD CONSTRAINT `fk_certificates_template` 
--   FOREIGN KEY (`template_id`) REFERENCES `certificate_templates`(`id`) 
--   ON DELETE SET NULL;
