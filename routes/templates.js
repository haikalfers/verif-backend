const express = require("express");
const db = require("../config/db");
const multer = require("multer");
const path = require("path");
const fs = require("fs").promises;

const router = express.Router();

// Setup multer for file uploads
const storage = multer.diskStorage({
  destination: async (req, file, cb) => {
    const uploadDir = path.join(__dirname, "../uploads/templates");
    try {
      await fs.mkdir(uploadDir, { recursive: true });
      cb(null, uploadDir);
    } catch (err) {
      cb(err);
    }
  },
  filename: (req, file, cb) => {
    const uniqueSuffix = Date.now() + "-" + Math.round(Math.random() * 1e9);
    const ext = path.extname(file.originalname);
    cb(null, "template-" + uniqueSuffix + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 }, // 10MB max
  fileFilter: (req, file, cb) => {
    const allowedTypes = /pdf|png|jpg|jpeg/;
    const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
    const mimetype = allowedTypes.test(file.mimetype);
    if (extname && mimetype) {
      return cb(null, true);
    }
    cb(new Error("Only PDF and image files (PNG, JPG, JPEG) are allowed"));
  },
});

// 🔹 GET all templates
router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM certificate_templates ORDER BY created_at DESC"
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 GET active templates
router.get("/active", async (req, res) => {
  try {
    const [rows] = await db.query(
      "SELECT * FROM certificate_templates WHERE is_active = 1 ORDER BY name ASC"
    );
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 GET one template by ID
router.get("/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query(
      "SELECT * FROM certificate_templates WHERE id = ?",
      [id]
    );
    if (rows.length === 0) {
      return res.status(404).json({ message: "Template tidak ditemukan" });
    }
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 CREATE new template
router.post("/", upload.single("template_file"), async (req, res) => {
  try {
    const { name, description, category, coordinates } = req.body;

    if (!req.file) {
      return res.status(400).json({ message: "File template wajib diupload" });
    }

    if (!name || !name.trim()) {
      return res.status(400).json({ message: "Nama template wajib diisi" });
    }

    // Determine file type
    const ext = path.extname(req.file.originalname).toLowerCase();
    const fileType = ext === ".pdf" ? "pdf" : "image";

    // Store relative path
    const filePath = `/uploads/templates/${req.file.filename}`;

    // Parse coordinates if provided
    let coordsJson = null;
    if (coordinates) {
      try {
        coordsJson = typeof coordinates === "string" ? JSON.parse(coordinates) : coordinates;
      } catch (e) {
        return res.status(400).json({ message: "Format coordinates tidak valid" });
      }
    }

    const [result] = await db.query(
      "INSERT INTO certificate_templates (name, description, file_path, file_type, category, coordinates) VALUES (?, ?, ?, ?, ?, ?)",
      [name.trim(), description || null, filePath, fileType, category || null, coordsJson ? JSON.stringify(coordsJson) : null]
    );

    const [rows] = await db.query(
      "SELECT * FROM certificate_templates WHERE id = ?",
      [result.insertId]
    );

    res.json({
      message: "Template berhasil diupload",
      template: rows[0],
    });
  } catch (err) {
    // Clean up uploaded file on error
    if (req.file) {
      try {
        await fs.unlink(req.file.path);
      } catch (unlinkErr) {
        console.error("Failed to delete file:", unlinkErr);
      }
    }
    res.status(500).json({ error: err.message });
  }
});

// 🔹 UPDATE template
router.put("/:id", upload.single("template_file"), async (req, res) => {
  const { id } = req.params;
  try {
    const { name, description, category, coordinates, is_active } = req.body;

    // Get existing template
    const [existing] = await db.query(
      "SELECT * FROM certificate_templates WHERE id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ message: "Template tidak ditemukan" });
    }

    let filePath = existing[0].file_path;
    let fileType = existing[0].file_type;

    // If new file uploaded, replace old one
    if (req.file) {
      const ext = path.extname(req.file.originalname).toLowerCase();
      fileType = ext === ".pdf" ? "pdf" : "image";
      filePath = `/uploads/templates/${req.file.filename}`;

      // Delete old file
      const oldFilePath = path.join(__dirname, "..", existing[0].file_path);
      try {
        await fs.unlink(oldFilePath);
      } catch (unlinkErr) {
        console.error("Failed to delete old file:", unlinkErr);
      }
    }

    // Parse coordinates if provided
    let coordsJson = existing[0].coordinates;
    if (coordinates !== undefined) {
      if (coordinates) {
        try {
          coordsJson = typeof coordinates === "string" ? JSON.parse(coordinates) : coordinates;
        } catch (e) {
          return res.status(400).json({ message: "Format coordinates tidak valid" });
        }
      } else {
        coordsJson = null;
      }
    }

    await db.query(
      "UPDATE certificate_templates SET name=?, description=?, file_path=?, file_type=?, category=?, coordinates=?, is_active=? WHERE id=?",
      [
        name?.trim() || existing[0].name,
        description !== undefined ? description : existing[0].description,
        filePath,
        fileType,
        category !== undefined ? category : existing[0].category,
        coordsJson ? JSON.stringify(coordsJson) : null,
        is_active !== undefined ? is_active : existing[0].is_active,
        id,
      ]
    );

    const [rows] = await db.query(
      "SELECT * FROM certificate_templates WHERE id = ?",
      [id]
    );

    res.json({
      message: "Template berhasil diperbarui",
      template: rows[0],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 DELETE template
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const [existing] = await db.query(
      "SELECT * FROM certificate_templates WHERE id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ message: "Template tidak ditemukan" });
    }

    // Check if template is being used by any certificates
    const [usage] = await db.query(
      "SELECT COUNT(*) as count FROM certificates WHERE template_id = ?",
      [id]
    );

    if (usage[0].count > 0) {
      return res.status(400).json({
        message: `Template tidak dapat dihapus karena sedang digunakan oleh ${usage[0].count} sertifikat`,
      });
    }

    // Delete file
    const filePath = path.join(__dirname, "..", existing[0].file_path);
    try {
      await fs.unlink(filePath);
    } catch (unlinkErr) {
      console.error("Failed to delete file:", unlinkErr);
    }

    // Delete from database
    await db.query("DELETE FROM certificate_templates WHERE id=?", [id]);

    res.json({ message: "Template berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 TOGGLE active status
router.patch("/:id/toggle", async (req, res) => {
  const { id } = req.params;
  try {
    const [existing] = await db.query(
      "SELECT is_active FROM certificate_templates WHERE id = ?",
      [id]
    );

    if (existing.length === 0) {
      return res.status(404).json({ message: "Template tidak ditemukan" });
    }

    const newStatus = existing[0].is_active ? 0 : 1;

    await db.query("UPDATE certificate_templates SET is_active=? WHERE id=?", [
      newStatus,
      id,
    ]);

    res.json({
      message: `Template ${newStatus ? "diaktifkan" : "dinonaktifkan"}`,
      is_active: newStatus,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
