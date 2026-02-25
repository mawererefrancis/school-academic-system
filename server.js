import express from "express";
import multer from "multer";
import XLSX from "xlsx";
import PDFDocument from "pdfkit";
import fs from "fs";
import archiver from "archiver";
import QRCode from "qrcode";
import { v4 as uuidv4 } from "uuid";
import path from "path";

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.urlencoded({ extended: true }));
app.use(express.json());
app.use(express.static("public"));
app.use("/generated", express.static("generated"));

if (!fs.existsSync("uploads")) fs.mkdirSync("uploads");
if (!fs.existsSync("generated")) fs.mkdirSync("generated");

const upload = multer({ dest: "uploads/" });

let DATABASE = {};

const SETTINGS = {
  schoolName: "RUBONGI ARMY SECONDARY SCHOOL",
  box: "P.O. BOX 698 TORORO",
  tel: "TEL: 0454445148 / 0782651148",
  vision: "To produce a morally upright and self reliant future generation.",
  mission: "To provide affordable quality education to our community",
  footer: "Victory Is Our Challenge"
};

app.get("/", (req, res) => {
  res.send(loginPage());
});

app.post("/login", (req, res) => {
  const { username, password } = req.body;
  if (username === "admin" && password === "admin123") {
    res.send(dashboardPage());
  } else {
    res.send("Invalid Login");
  }
});

app.get("/insight", (req, res) => {
  res.sendFile(process.cwd() + "/public/insight.html");
});

app.post("/generate", upload.single("excel"), async (req, res) => {

  const workbook = XLSX.readFile(req.file.path);
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const students = XLSX.utils.sheet_to_json(sheet, { defval: "" });

  const zipPath = "generated/testimonials.zip";
  const output = fs.createWriteStream(zipPath);
  const archive = archiver("zip");
  archive.pipe(output);

  for (let s of students) {

    const name = s.NAME || s.Name || "UNKNOWN";
    const index = s["INDEX NO"] || s.Index || "";
    const result = s.RESULT || "";
    const project = s.PROJECT || "";

    const id = uuidv4();
    DATABASE[id] = { name, index, result };

    const verifyURL = `${req.protocol}://${req.get('host')}/verify/${id}`;
    const qrImage = await QRCode.toDataURL(verifyURL);

    const safeName = name.replace(/[^a-zA-Z0-9]/g, "_");
    const filePath = `generated/${safeName}.pdf`;

    const doc = new PDFDocument({
      size: "A4",
      margins: { top: 60, bottom: 60, left: 60, right: 60 }
    });

    doc.pipe(fs.createWriteStream(filePath));

    doc.rect(30, 30, 535, 780).lineWidth(2).stroke("#000080");

    doc.font("Times-Roman")
       .fontSize(16)
       .text(SETTINGS.schoolName, { align: "center" });

    doc.fontSize(11)
       .text(SETTINGS.box, { align: "center" })
       .text(SETTINGS.tel, { align: "center" });

    doc.moveDown(0.5);

    doc.fontSize(10)
       .text("SCHOOL VISION: " + SETTINGS.vision, { align: "center" })
       .text("SCHOOL MISSION: " + SETTINGS.mission, { align: "center" });

    doc.moveDown(2);

    doc.fontSize(14)
       .text("UCE TESTIMONIAL 2025", { align: "center", underline: true });

    doc.moveDown(2);

    doc.fontSize(12)
       .text(`NAME: ${name}`)
       .text(`INDEX NO: ${index}`);

    doc.moveDown(1.5);

    let startX = 60;
    let startY = doc.y;
    let rowHeight = 20;
    let col1 = 50;
    let col2 = 250;
    let col3 = 150;

    doc.rect(startX, startY, col1, rowHeight).stroke();
    doc.rect(startX + col1, startY, col2, rowHeight).stroke();
    doc.rect(startX + col1 + col2, startY, col3, rowHeight).stroke();

    doc.text("S/NO", startX + 5, startY + 5);
    doc.text("SUBJECT", startX + col1 + 5, startY + 5);
    doc.text("Achievement", startX + col1 + col2 + 5, startY + 5);

    let y = startY + rowHeight;
    let row = 1;

    for (let key in s) {
      if (!["NAME", "Name", "INDEX NO", "Index", "RESULT", "PROJECT"].includes(key)) {

        doc.rect(startX, y, col1, rowHeight).stroke();
        doc.rect(startX + col1, y, col2, rowHeight).stroke();
        doc.rect(startX + col1 + col2, y, col3, rowHeight).stroke();

        doc.text(row.toString(), startX + 5, y + 5);
        doc.text(key, startX + col1 + 5, y + 5);
        doc.text(String(s[key]), startX + col1 + col2 + 5, y + 5);

        y += rowHeight;
        row++;
      }
    }

    doc.y = y + 20;

    doc.text(`RESULT: ${result}`);
    doc.text(`PROJECT: ${project}`);

    doc.moveDown(2);
    doc.text(SETTINGS.footer, { align: "center" });

    doc.moveDown(3);
    doc.text("_________________________", 350);
    doc.text("Maj. ZAINA .K. NALUKENGE", 350);
    doc.text("HEAD TEACHER", 350);

    doc.image(qrImage, 440, 690, { width: 80 });

    doc.end();

    archive.file(filePath, { name: `${safeName}.pdf` });
  }

  await archive.finalize();

  output.on("close", () => {
    res.download(zipPath);
  });
});

app.get("/verify/:id", (req, res) => {
  const record = DATABASE[req.params.id];
  if (record) {
    res.send(`<h2>Verified Testimonial</h2>
      <p>Name: ${record.name}</p>
      <p>Index: ${record.index}</p>
      <p>Result: ${record.result}</p>`);
  } else {
    res.send("Invalid QR");
  }
});

function loginPage() {
  return `
  <h2>Admin Login</h2>
  <form method="POST" action="/login">
  <input name="username" placeholder="Username"/><br><br>
  <input type="password" name="password" placeholder="Password"/><br><br>
  <button>Login</button>
  </form>`;
}

function dashboardPage() {
  return `
  <h2>School Academic System</h2>
  <form action="/generate" method="POST" enctype="multipart/form-data">
  <input type="file" name="excel" required/><br><br>
  <button>Generate Testimonials</button>
  </form>
  <br>
  <a href="/insight" target="_blank">Open UNEB Insight</a>
  `;
}

app.listen(PORT, () => {
  console.log("Server running on port " + PORT);
});