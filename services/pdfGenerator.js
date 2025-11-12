const { PDFDocument, rgb, StandardFonts } = require("pdf-lib");
const fontkit = require("@pdf-lib/fontkit");
const fs = require("fs").promises;
const path = require("path");

/**
 * Generate certificate PDF by overlaying data on template
 * @param {Object} templateData - Template information from database
 * @param {Object} certificateData - Certificate data to overlay
 * @param {string} outputPath - Path where generated PDF will be saved
 * @returns {Promise<string>} Path to generated PDF
 */
async function generateCertificatePDF(
  templateData,
  certificateData,
  outputPath
) {
  try {
    // Read template file
    const templatePath = path.join(__dirname, "..", templateData.file_path);
    const templateBytes = await fs.readFile(templatePath);

    // Load PDF document
    let pdfDoc;
    if (templateData.file_type === "pdf") {
      pdfDoc = await PDFDocument.load(templateBytes);
    } else {
      // For images, create new PDF and embed image
      pdfDoc = await PDFDocument.create();
      const page = pdfDoc.addPage([595.28, 841.89]); // A4 size

      let image;
      const ext = path.extname(templatePath).toLowerCase();
      if (ext === ".png") {
        image = await pdfDoc.embedPng(templateBytes);
      } else if (ext === ".jpg" || ext === ".jpeg") {
        image = await pdfDoc.embedJpg(templateBytes);
      } else {
        throw new Error("Unsupported image format");
      }

      const { width, height } = page.getSize();
      page.drawImage(image, {
        x: 0,
        y: 0,
        width,
        height,
      });
    }

    // Get first page
    const pages = pdfDoc.getPages();
    const firstPage = pages[0];
    const { width, height } = firstPage.getSize();

    // Register fontkit for custom fonts
    pdfDoc.registerFontkit(fontkit);

    // Embed standard Arial-like font (Helvetica)
    const arialFont = await pdfDoc.embedFont(StandardFonts.Helvetica);

    // Embed custom font - GeoSlab703 MdCn BT
    const fontPath = path.join(
      __dirname,
      "..",
      "fonts",
      "GeoSlab703-MdCnBT.ttf"
    );
    const fontBytes = await fs.readFile(fontPath);
    const font = await pdfDoc.embedFont(fontBytes);

    // If you have bold version, use it. Otherwise use same font
    const fontBoldPath = path.join(
      __dirname,
      "..",
      "fonts",
      "GeoSlab703-MdCnBT-Bold.ttf"
    );
    let fontBold;
    try {
      const fontBoldBytes = await fs.readFile(fontBoldPath);
      fontBold = await pdfDoc.embedFont(fontBoldBytes);
    } catch (error) {
      // If bold version not found, use regular font
      fontBold = font;
    }

    // Parse coordinates from template
    const coords = templateData.coordinates
      ? JSON.parse(templateData.coordinates)
      : {};

    // Calculate center X position
    const centerX = width / 2;

    // Default coordinates - UPDATED POSITIONS
    const defaultCoords = {
      // Nomor Sertifikat - tengah halaman, 30% dari atas
      certificate_number: {
        x: centerX,
        y: height - height * 0.304,
        size: 15,
        color: { r: 0, g: 0, b: 0 },
        centered: true,
      },

      // Nama - tengah halaman, 42% dari atas
      name: {
        x: centerX,
        y: height - height * 0.42,
        size: 40,
        color: { r: 139 / 255, g: 0, b: 0 },
        bold: true,
        centered: true,
      },

      // Nama Sekolah/Perusahaan - tengah, sedikit dibawah nama (sekitar 50px)
      company_name: {
        x: centerX,
        y: height - height * 0.4 - 50,
        size: 18,
        color: { r: 139 / 255, g: 0, b: 0 },
        centered: true,
      },

      // Bidang Kompetensi - tengah, 55% dari atas
      competency_field: {
        x: centerX,
        y: height - height * 0.555,
        size: 18,
        color: { r: 139 / 255, g: 0, b: 0 },
        centered: true,
      },

      // Topik Kompetensi - sama seperti bidang kompetensi tapi 3cm (85 points) kebawah
      certificate_title: {
        x: centerX,
        y: height - height * 0.55 - 85,
        size: 18,
        color: { r: 139 / 255, g: 0, b: 0 },
        centered: true,
      },

      // Tempat & Tanggal Terbit - tengah, 25% dari bawah
      issued_date: {
        x: centerX,
        y: height * 0.25,
        size: 12,
        color: { r: 0, g: 0, b: 0 },
        centered: true,
      },

      place_of_issue: {
        x: centerX,
        y: height * 0.25,
        size: 12,
        color: { r: 0, g: 0, b: 0 },
        centered: true,
      },

      verify_code: {
        x: 477,
        y: 50,
        size: 10,
        color: { r: 0.3, g: 0.3, b: 0.3 },
      },
    };

    // Helper function to draw text
    const drawText = (text, field, customFont = null) => {
      const coord = coords[field] || defaultCoords[field];
      if (!coord) return;

      // Use custom font if provided, otherwise use bold/regular based on coord.bold
      const textFont = customFont || (coord.bold ? fontBold : font);
      const textColor = coord.color || { r: 0, g: 0, b: 0 };
      const textString = String(text || "");

      // Calculate X position for centered text
      let xPosition = coord.x;
      if (coord.centered) {
        const textWidth = textFont.widthOfTextAtSize(
          textString,
          coord.size || 12
        );
        xPosition = coord.x - textWidth / 2;
      }

      firstPage.drawText(textString, {
        x: xPosition,
        y: coord.y,
        size: coord.size || 12,
        font: textFont,
        color: rgb(textColor.r, textColor.g, textColor.b),
      });
    };

    // Draw certificate fields
    drawText(
      `NO : ${certificateData.certificate_number}`,
      "certificate_number",
      arialFont
    );
    drawText(certificateData.name, "name");
    drawText(certificateData.company_name, "company_name");
    drawText(certificateData.competency_field, "competency_field");
    drawText(certificateData.certificate_title, "certificate_title");

    // Format and combine place & issued date
    if (certificateData.issued_date) {
      const issued = new Date(certificateData.issued_date);
      const issuedFormatted = issued.toLocaleDateString("id-ID", {
        day: "2-digit",
        month: "long",
        year: "numeric",
      });

      const placeAndDate = certificateData.place_of_issue
        ? `${certificateData.place_of_issue}, ${issuedFormatted}`
        : issuedFormatted;

      drawText(placeAndDate, "issued_date", arialFont);
    }

    if (certificateData.verify_code) {
      drawText(`${certificateData.verify_code}`, "verify_code");
    }

    // Save PDF
    const pdfBytes = await pdfDoc.save();

    // Ensure output directory exists
    const outputDir = path.dirname(outputPath);
    await fs.mkdir(outputDir, { recursive: true });

    // Write to file
    await fs.writeFile(outputPath, pdfBytes);

    return outputPath;
  } catch (error) {
    console.error("Error generating PDF:", error);
    throw new Error(`Failed to generate PDF: ${error.message}`);
  }
}

/**
 * Generate filename for certificate PDF
 * @param {Object} certificateData - Certificate data
 * @returns {string} Safe filename
 */
function generatePDFFilename(certificateData) {
  const safeName = certificateData.name
    .replace(/[^a-zA-Z0-9\s]/g, "")
    .replace(/\s+/g, "-")
    .toLowerCase();

  const safeNumber = certificateData.certificate_number.replace(
    /[^a-zA-Z0-9]/g,
    "-"
  );

  const timestamp = Date.now();

  return `cert-${safeNumber}-${safeName}-${timestamp}.pdf`;
}

module.exports = {
  generateCertificatePDF,
  generatePDFFilename,
};
