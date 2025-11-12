// server.js
const express = require("express");
const bodyParser = require("body-parser");
const cors = require("cors");
const db = require("./config/db");
const path = require("path");
const os = require("os");
require("dotenv").config(); // ✅ penting agar .env bisa dibaca di lokal

// ✅ Import routes
const authRoutes = require("./routes/auth");
const certificateRoutes = require("./routes/certificates");
const templateRoutes = require("./routes/templates");

const app = express();

// 🔐 CORS dinamis (gunakan CLIENT_URL dari .env)
const allowedOrigins = (process.env.CLIENT_URLS || "")
  .split(",")
  .map((url) => url.trim())
  .filter(Boolean); // hilangkan string kosong
const defaultOrigins = ["http://localhost:3000", "http://127.0.0.1:3000"];
const whitelist = allowedOrigins.length > 0 ? allowedOrigins : defaultOrigins;

app.use(
  cors({
    origin: function (origin, callback) {
      // jika tidak ada origin (misal Postman) atau termasuk whitelist
      if (!origin || origin === "null" || whitelist.includes(origin)) {
        callback(null, true);
      } else {
        callback(new Error("Not allowed by CORS"));
      }
    },
    methods: ["GET", "POST", "PUT", "DELETE", "PATCH", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization"],
  })
);

app.use(bodyParser.json());

// 📁 Serve static files (uploads, templates, etc)
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

// ✅ Gunakan routes
app.use("/api/admin", authRoutes);
app.use("/api/certificates", certificateRoutes);
app.use("/api/templates", templateRoutes);

// 🔹 Route: Verifikasi Sertifikat
app.post("/api/verify", async (req, res) => {
  let { verify_code, name, date_of_birth } = req.body;

  verify_code = (verify_code || "").trim();
  name = (name || "").trim();
  date_of_birth = (date_of_birth || "").trim();

  if (!verify_code || !name || !date_of_birth) {
    return res.status(400).json({
      message: "verify_code, name, dan date_of_birth wajib diisi",
    });
  }

  try {
    const [rows] = await db.query(
      "SELECT * FROM certificates WHERE verify_code = ? AND LOWER(TRIM(name)) = LOWER(TRIM(?)) AND DATE(date_of_birth) = DATE(?)",
      [verify_code, name, date_of_birth]
    );

    if (rows.length === 0) {
      return res.status(404).json({ message: "Sertifikat tidak ditemukan" });
    }

    res.json({
      message: "Sertifikat valid",
      certificate: rows[0],
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Jalankan server
const PORT = 5000;
app.listen(PORT, "0.0.0.0", () => {
  const nets = os.networkInterfaces();
  const addresses = [];
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net.family === "IPv4" && !net.internal) addresses.push(net.address);
    }
  }
  console.log(`Server berjalan di:`);
  console.log(`- http://localhost:${PORT}`);
  addresses.forEach((addr) => console.log(`- http://${addr}:${PORT}`));
});

