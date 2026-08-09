const express = require('express');
const router = express.Router();
const nodemailer = require('nodemailer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;
const multer = require('multer');
const pool = require('./db');

// --- Email Config ---
const transporter = nodemailer.createTransport({
  service: 'gmail',
  auth: {
    user: process.env.GMAIL_USER,
    pass: process.env.GMAIL_PASSWORD,
  },
});

const OWNER_EMAIL = process.env.OWNER_EMAIL;

async function sendEmail(subject, htmlBody) {
  try {
    await transporter.sendMail({
      from: process.env.GMAIL_USER,
      to: OWNER_EMAIL,
      subject: subject,
      html: htmlBody,
    });
    console.log(`✅ Email sent: ${subject}`);
  } catch (error) {
    console.error(`⚠ Email failed:`, error);
  }
}

// Format date helper
function getFormattedDate() {
  const d = new Date();
  return d.toLocaleString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: 'numeric',
    hour12: true
  });
}

function queryEmailHtml(name, phone, product, message) {
  const now = getFormattedDate();
  const productLine = product ? `<tr><td style='padding:8px 0;color:#666;font-size:14px;width:130px'>Product</td><td style='padding:8px 0;font-size:14px;font-weight:600;color:#FF6B2C'>${product}</td></tr>` : '';
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:560px;margin:30px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);">
    <div style="background:#0A1628;padding:28px 32px;text-align:center;">
      <div style="color:#FF6B2C;font-size:11px;letter-spacing:3px;text-transform:uppercase;margin-bottom:4px;">Care By</div>
      <div style="color:#ffffff;font-size:26px;font-weight:700;letter-spacing:4px;">MAYUR</div>
      <div style="color:#ffffff;font-size:13px;margin-top:6px;opacity:0.7;">New Product Query Received</div>
    </div>
    <div style="background:#FF6B2C;padding:12px 32px;text-align:center;">
      <span style="color:#ffffff;font-size:14px;font-weight:600;">🔔 &nbsp;Action Required — Call this customer</span>
    </div>
    <div style="padding:32px;">
      <p style="margin:0 0 20px;color:#333;font-size:15px;">A new query was submitted on your website. Here are the customer details:</p>
      <div style="background:#f8f9fa;border-radius:12px;padding:20px 24px;margin-bottom:24px;">
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:8px 0;color:#666;font-size:14px;width:130px">Customer Name</td><td style="padding:8px 0;font-size:14px;font-weight:700;color:#0A1628">${name}</td></tr>
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;">Phone</td><td style="padding:8px 0;font-size:14px;font-weight:700;color:#0A1628"><a href="tel:${phone}" style="color:#0A1628;text-decoration:none;">${phone}</a></td></tr>
          ${productLine}
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;vertical-align:top;">Message</td><td style="padding:8px 0;font-size:14px;color:#333;">${message}</td></tr>
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;">Received At</td><td style="padding:8px 0;font-size:14px;color:#666;">${now}</td></tr>
        </table>
      </div>
      <div style="text-align:center;margin-bottom:24px;">
        <a href="tel:${phone}" style="display:inline-block;background:#0A1628;color:#ffffff;padding:12px 28px;border-radius:50px;text-decoration:none;font-size:14px;font-weight:600;margin:4px;">📞 Call Now</a>
        &nbsp;
        <a href="https://wa.me/91${phone}?text=Hi%20${encodeURIComponent(name)}%2C%20I%20am%20from%20Care%20By%20Mayur.%20You%20submitted%20a%20query%20on%20our%20website.%20How%20can%20I%20help%20you%3F" style="display:inline-block;background:#25D366;color:#ffffff;padding:12px 28px;border-radius:50px;text-decoration:none;font-size:14px;font-weight:600;margin:4px;">💬 WhatsApp</a>
      </div>
    </div>
    <div style="background:#f8f9fa;padding:16px 32px;text-align:center;border-top:1px solid #e9ecef;">
      <p style="margin:0;font-size:12px;color:#999;">Care By Mayur — Navkar Chemicals</p>
      <p style="margin:4px 0 0;font-size:12px;color:#999;">22-23, Shreji Estate, G.I.D.C Chhatral, Gujarat</p>
    </div>
  </div>
</body></html>`;
}

function contactEmailHtml(name, email, phone, subject, message) {
  const now = getFormattedDate();
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#f4f4f4;font-family:'Segoe UI',Arial,sans-serif;">
  <div style="max-width:560px;margin:30px auto;background:#ffffff;border-radius:16px;overflow:hidden;box-shadow:0 4px 20px rgba(0,0,0,0.08);">
    <div style="background:#0A1628;padding:28px 32px;text-align:center;">
      <div style="color:#FF6B2C;font-size:11px;letter-spacing:3px;text-transform:uppercase;margin-bottom:4px;">Care By</div>
      <div style="color:#ffffff;font-size:26px;font-weight:700;letter-spacing:4px;">MAYUR</div>
      <div style="color:#ffffff;font-size:13px;margin-top:6px;opacity:0.7;">New Contact Message</div>
    </div>
    <div style="background:#334155;padding:12px 32px;text-align:center;">
      <span style="color:#ffffff;font-size:14px;font-weight:600;">📩 &nbsp;New message from your website contact form</span>
    </div>
    <div style="padding:32px;">
      <div style="background:#f8f9fa;border-radius:12px;padding:20px 24px;margin-bottom:24px;">
        <table style="width:100%;border-collapse:collapse;">
          <tr><td style="padding:8px 0;color:#666;font-size:14px;width:130px">Name</td><td style="padding:8px 0;font-size:14px;font-weight:700;color:#0A1628">${name}</td></tr>
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;">Phone</td><td style="padding:8px 0;font-size:14px;font-weight:700;"><a href="tel:${phone}" style="color:#0A1628;text-decoration:none;">${phone}</a></td></tr>
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;">Email</td><td style="padding:8px 0;font-size:14px;"><a href="mailto:${email}" style="color:#FF6B2C;text-decoration:none;">${email}</a></td></tr>
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;">Subject</td><td style="padding:8px 0;font-size:14px;color:#333;">${subject || "General"}</td></tr>
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;vertical-align:top;">Message</td><td style="padding:8px 0;font-size:14px;color:#333;">${message}</td></tr>
          <tr style="border-top:1px solid #e9ecef;"><td style="padding:8px 0;color:#666;font-size:14px;">Received At</td><td style="padding:8px 0;font-size:14px;color:#666;">${now}</td></tr>
        </table>
      </div>
      <div style="text-align:center;margin-bottom:24px;">
        <a href="tel:${phone}" style="display:inline-block;background:#0A1628;color:#ffffff;padding:12px 28px;border-radius:50px;text-decoration:none;font-size:14px;font-weight:600;margin:4px;">📞 Call Now</a>
        &nbsp;
        <a href="mailto:${email}" style="display:inline-block;background:#FF6B2C;color:#ffffff;padding:12px 28px;border-radius:50px;text-decoration:none;font-size:14px;font-weight:600;margin:4px;">📧 Reply Email</a>
      </div>
    </div>
    <div style="background:#f8f9fa;padding:16px 32px;text-align:center;border-top:1px solid #e9ecef;">
      <p style="margin:0;font-size:12px;color:#999;">Care By Mayur — Navkar Chemicals</p>
      <p style="margin:4px 0 0;font-size:12px;color:#999;">22-23, Shreji Estate, G.I.D.C Chhatral, Gujarat</p>
    </div>
  </div>
</body></html>`;
}

// --- Cloudinary Config ---
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'mayur-products',
    allowed_formats: ['jpg', 'jpeg', 'png', 'webp'],
  },
});

const upload = multer({ storage: storage });

const ADMIN_USERNAME = process.env.ADMIN_USERNAME;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const ADMIN_TOKEN = process.env.ADMIN_TOKEN;

function isAdmin(req) {
  const auth = req.headers.authorization;
  return auth === `Bearer ${ADMIN_TOKEN}`;
}

// --- Routes ---

router.get('/health', (req, res) => {
  res.json({ status: 'ok', service: 'Care By Mayur API (Node.js)' });
});

router.post('/queries', async (req, res) => {
  const { name, phone, product_name: product, message } = req.body;
  if (!name || !phone || !message) {
    return res.status(400).json({ error: "Name, phone and message required" });
  }
  if (!/^[6-9]\d{9}$/.test(phone)) {
    return res.status(400).json({ error: "Invalid Indian mobile number" });
  }

  try {
    // Auto-delete queries older than 10 minutes
    await pool.query("DELETE FROM queries WHERE created_at < NOW() - INTERVAL '10 minutes'");

    await pool.query(
      'INSERT INTO queries (name, phone, product_name, message) VALUES ($1, $2, $3, $4)',
      [name, phone, product || null, message]
    );
    const subject = `🔔 New Query — ${product || 'General'} | ${name} | ${phone}`;
    await sendEmail(subject, queryEmailHtml(name, phone, product, message));
    res.status(201).json({ success: true, message: "Query sent! We'll call you soon." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post('/contact', async (req, res) => {
  const { name, email, phone, subject, message } = req.body;
  if (!name || !email || !phone || !message) {
    return res.status(400).json({ error: "All fields are required" });
  }

  try {
    // Auto-delete contact messages older than 10 minutes
    await pool.query("DELETE FROM contact_messages WHERE created_at < NOW() - INTERVAL '10 minutes'");

    await pool.query(
      'INSERT INTO contact_messages (name, email, phone, subject, message) VALUES ($1, $2, $3, $4, $5)',
      [name, email, phone, subject || null, message]
    );
    const subj = `📩 Contact Message — ${subject || 'General'} | ${name}`;
    await sendEmail(subj, contactEmailHtml(name, email, phone, subject, message));
    res.status(201).json({ success: true, message: "Message sent! We'll reply within 24 hours." });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post('/login', (req, res) => {
  const { username, password } = req.body;
  if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
    return res.json({ token: ADMIN_TOKEN });
  }
  return res.status(401).json({ error: "Invalid credentials" });
});

router.get('/verify', (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  res.json({ success: true });
});

router.get('/categories', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM categories ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

router.post('/categories', async (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  const name = (req.body.name || '').trim();
  if (!name) return res.status(400).json({ error: "Name is required" });
  
  try {
    await pool.query('INSERT INTO categories (name) VALUES ($1)', [name]);
    res.status(201).json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.delete('/categories/:cid', async (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const cid = req.params.cid;
    const catResult = await pool.query('SELECT name FROM categories WHERE id = $1', [cid]);
    if (catResult.rows.length > 0) {
      const catName = catResult.rows[0].name;
      await pool.query('DELETE FROM products WHERE category = $1', [catName]);
      await pool.query('DELETE FROM categories WHERE id = $1', [cid]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

router.get('/products', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM products ORDER BY id ASC');
    res.json(result.rows);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Internal server error" });
  }
});

// Using upload.single('imageFile') since we'll send it as multipart/form-data
router.post('/products', upload.single('imageFile'), async (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    const { name, category, gradient, description, features, packs } = req.body;
    let imageUrl = req.body.image; // fallback if they still pass a string
    
    if (req.file) {
      imageUrl = req.file.path; // Cloudinary returns the URL in req.file.path
    }

    const parsedFeatures = typeof features === 'string' ? JSON.parse(features) : (features || []);
    const parsedPacks = typeof packs === 'string' ? JSON.parse(packs) : (packs || []);

    await pool.query(
      `INSERT INTO products (name, category, gradient, image, description, features, packs)
       VALUES ($1, $2, $3, $4, $5, $6, $7)`,
      [name, category, gradient, imageUrl, description, JSON.stringify(parsedFeatures), JSON.stringify(parsedPacks)]
    );
    res.status(201).json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(400).json({ error: err.message });
  }
});

router.delete('/products/:pid', async (req, res) => {
  if (!isAdmin(req)) return res.status(401).json({ error: 'Unauthorized' });
  
  try {
    await pool.query('DELETE FROM products WHERE id = $1', [req.params.pid]);
    res.json({ success: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

module.exports = router;
