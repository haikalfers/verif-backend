const express = require("express");
const db = require("../config/db");
const path = require("path");
const { generateCertificatePDF, generatePDFFilename } = require("../services/pdfGenerator");

const router = express.Router();

// Helper: generate auto certificate number dengan format NNN/{NAMA PERUSAHAAN}/MM-YYYY
// Menggunakan nama perusahaan sesuai input admin (di-trim; karakter '/' dan '\\' diganti '-') untuk mencegah konflik delimiter.
async function generateCertificateNumber(companyName, issuedDate, conn = db) {
  try {
    // Debug: log input
    console.log('[genCert] input', { companyName, issuedDate });
    
    // Ambil tahun dan bulan dari tanggal terbit
    const date = new Date(issuedDate);
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();

    // Normalisasi nama perusahaan: trim + rapikan spasi, lalu siapkan versi aman untuk nomor
    const companyTrim = String(companyName || '')
      .replace(/\s+/g, ' ')
      .trim();
    const companyForNumber = companyTrim.replace(/[\\/]/g, '-');
    
    // normKey: huruf kecil, hapus titik, strip, spasi, slash & backslash
    const normKey = companyTrim.toLowerCase().replace(/[.\-\s\\/]/g, '');
    console.log('[genCert] normalized', { companyTrim, companyForNumber, normKey });

    // Cari nomor urut tertinggi untuk perusahaan yang sama (berdasarkan normalisasi segmen perusahaan di nomor sertifikat)
    // Ekstrak segmen perusahaan dari certificate_number: segmen di antara slash pertama dan kedua
    // Lalu normalisasi: lower + hapus . - spasi / \
    const [maxRows] = await conn.query(`
      SELECT COALESCE(MAX(CAST(SUBSTRING_INDEX(certificate_number, '/', 1) AS UNSIGNED)), 0) AS max_number
      FROM certificates
      WHERE certificate_number REGEXP '^[0-9]{3}/'
        AND REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(LOWER(
          SUBSTRING_INDEX(SUBSTRING_INDEX(certificate_number, '/', 2), '/', -1)
        ), '.', ''), '-', ''), ' ', ''), '/', ''), CHAR(92), '') = ?
    `, [normKey]);
    
    const maxNumber = maxRows && maxRows[0] ? Number(maxRows[0].max_number) : 0;
    console.log('[genCert] maxNumber found:', maxNumber);
    
    // Nomor urut berikutnya (wrap ke 1 jika sudah > 999)
    let nextNumber = maxNumber + 1;
    if (nextNumber > 999) nextNumber = 1;
    
    // Format nomor urut menjadi 3 digit
    const formattedNumber = String(nextNumber).padStart(3, '0');

    // Gabungkan semua komponen: NNN/{NAMA PERUSAHAAN}/MM-YYYY
    const certificateNumber = `${formattedNumber}/${companyForNumber}/${month}-${year}`;
    
    console.log('[genCert] generated:', certificateNumber);
    return certificateNumber;

  } catch (error) {
    console.error('Error generating certificate number:', error);
    // Fallback ke format sederhana jika ada error
    const timestamp = Date.now().toString().slice(-6);
    const m = String(new Date().getMonth() + 1).padStart(2, '0');
    const y = new Date().getFullYear();
    return `${timestamp}/Perusahaan/${m}-${y}`;
  }
}

// 🔹 GET semua sertifikat
router.get("/", async (req, res) => {
  try {
    const [rows] = await db.query("SELECT * FROM certificates ORDER BY id DESC");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 Kategori: GET daftar kategori
router.get("/categories", async (_req, res) => {
  try {
    const [rows] = await db.query("SELECT id, name FROM categories ORDER BY name ASC");
    res.json(rows);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 Kategori: POST buat kategori baru
router.post("/categories", async (req, res) => {
  try {
    const name = String(req.body?.name || "").replace(/\s+/g, " ").trim();
    if (!name) return res.status(400).json({ message: "Nama kategori wajib diisi" });
    // Insert, tangani duplikasi secara ramah
    try {
      const [result] = await db.query("INSERT INTO categories (name) VALUES (?)", [name]);
      const [rows] = await db.query("SELECT id, name FROM categories WHERE id = ?", [result.insertId]);
      return res.json({ message: "Kategori berhasil dibuat", category: rows[0] });
    } catch (e) {
      if (e && (e.code === 'ER_DUP_ENTRY' || String(e.message||'').includes('Duplicate'))) {
        const [rows] = await db.query("SELECT id, name FROM categories WHERE name = ?", [name]);
        return res.status(200).json({ message: "Kategori sudah ada", category: rows[0] });
      }
      throw e;
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Helper: generate random 8-char mixed-case alphanumeric code and ensure uniqueness
async function generateUniqueVerifyCode() {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
  function gen() {
    let s = '';
    for (let i = 0; i < 8; i++) s += alphabet[Math.floor(Math.random() * alphabet.length)];
    return s;
  }
  while (true) {
    const code = gen();
    const [rows] = await db.query('SELECT id FROM certificates WHERE verify_code = ?', [code]);
    if (rows.length === 0) return code;
  }
}

// 🔹 GET satu sertifikat by ID
router.get("/:id", async (req, res) => {
  const { id } = req.params;
  try {
    const [rows] = await db.query("SELECT * FROM certificates WHERE id = ?", [id]);
    if (rows.length === 0) return res.status(404).json({ message: "Sertifikat tidak ditemukan" });
    res.json(rows[0]);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 Tambah sertifikat
router.post("/", async (req, res) => {
  const { name, place_of_birth, date_of_birth, certificate_title, category, competency_field, issued_date, place_of_issue, pdf_url, company_name, template_id } = req.body;
  try {
    // Validasi wajib: company_name harus ada dan tidak kosong setelah trim
    const companyNameTrim = String(company_name || '').replace(/\s+/g, ' ').trim();
    if (!companyNameTrim) {
      return res.status(400).json({ message: "Nama perusahaan wajib diisi" });
    }
    // Generate nomor sertifikat otomatis dengan mekanisme retry anti-duplikasi + locking per perusahaan+periode
    const verify_code = await generateUniqueVerifyCode();

    // Lock per-perusahaan (global, tidak tergantung bulan) agar urutan konsisten lintas bulan
    const issued = new Date(issued_date);
    // Gunakan normKey untuk kunci lock agar variasi penulisan tetap satu antrian
    const companyKey = companyNameTrim.toLowerCase().replace(/[.\-\s\\/]/g, '');
    const lockKey = `cert_seq:${companyKey}`;

    // Ambil koneksi dedikasi dari pool agar GET_LOCK berlaku dalam koneksi yang sama dengan query berikutnya
    const conn = await db.getConnection();
    try {
      // Ambil lock (timeout 5 detik) pada koneksi ini
      const [lockRows] = await conn.query("SELECT GET_LOCK(?, 5) AS got", [lockKey]);
      const got = lockRows && lockRows[0] && Number(lockRows[0].got) === 1;
      if (!got) {
        conn.release();
        return res.status(503).json({ message: "Sistem sibuk, coba lagi" });
      }

      try {
        // Di dalam lock, lakukan retry jika masih terjadi duplikasi (sangat jarang)
        let lastError = null;
        for (let attempt = 0; attempt < 5; attempt++) {
          try {
            const certificate_number = await generateCertificateNumber(companyNameTrim, issued_date, conn);
            const [result] = await conn.query(
              "INSERT INTO certificates (certificate_number, name, place_of_birth, date_of_birth, certificate_title, category, competency_field, issued_date, place_of_issue, pdf_url, verify_code, company_name, template_id) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
              [certificate_number, name, place_of_birth, date_of_birth, certificate_title, category, competency_field || null, issued_date, place_of_issue || null, pdf_url, verify_code, companyNameTrim, template_id || null]
            );
            const insertedId = result.insertId;
            const [rows] = await conn.query("SELECT * FROM certificates WHERE id = ?", [insertedId]);
            
            const certificate = rows[0];
            
            // 🆕 Generate PDF if template_id is provided
            if (template_id) {
              try {
                // Get template data
                const [templateRows] = await conn.query(
                  "SELECT * FROM certificate_templates WHERE id = ? AND is_active = 1",
                  [template_id]
                );
                
                if (templateRows.length > 0) {
                  const template = templateRows[0];
                  
                  // Generate PDF filename
                  const filename = generatePDFFilename(certificate);
                  const outputPath = path.join(__dirname, "../uploads/certificates", filename);
                  
                  // Generate PDF
                  await generateCertificatePDF(template, certificate, outputPath);
                  
                  // Update certificate with generated PDF path
                  const pdfPath = `/uploads/certificates/${filename}`;
                  await conn.query(
                    "UPDATE certificates SET generated_pdf_path = ? WHERE id = ?",
                    [pdfPath, insertedId]
                  );
                  
                  // Update certificate object
                  certificate.generated_pdf_path = pdfPath;
                }
              } catch (pdfError) {
                console.error("Error generating PDF:", pdfError);
                // Don't fail the whole request if PDF generation fails
              }
            }
            
            return res.json({ message: "Sertifikat berhasil ditambahkan", certificate });
          } catch (e) {
            if (e && (e.code === 'ER_DUP_ENTRY' || String(e.message || '').includes('Duplicate entry'))) {
              lastError = e;
              continue;
            }
            throw e;
          }
        }
        if (lastError) throw lastError;
      } finally {
        // Lepaskan lock pada koneksi yang sama
        await conn.query("SELECT RELEASE_LOCK(?)", [lockKey]);
      }
    } finally {
      // Rilis koneksi kembali ke pool
      // Catatan: jika return res.json sudah dieksekusi di atas, block finally tetap dipanggil oleh runtime
      try { conn.release(); } catch (_) {}
    }
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 Update sertifikat
router.put("/:id", async (req, res) => {
  const { id } = req.params;
  const { name, place_of_birth, date_of_birth, certificate_title, category, issued_date, pdf_url, company_name } = req.body;
  try {
    // Jangan mengubah certificate_number pada update untuk menghindari duplikasi tak disengaja
    await db.query(
      "UPDATE certificates SET name=?, place_of_birth=?, date_of_birth=?, certificate_title=?, category=?, issued_date=?, pdf_url=?, company_name=? WHERE id=?",
      [name, place_of_birth, date_of_birth, certificate_title, category, issued_date, pdf_url, company_name, id]
    );
    res.json({ message: "Sertifikat berhasil diperbarui" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// 🔹 Hapus sertifikat
router.delete("/:id", async (req, res) => {
  const { id } = req.params;
  try {
    await db.query("DELETE FROM certificates WHERE id=?", [id]);
    res.json({ message: "Sertifikat berhasil dihapus" });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
