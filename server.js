'use strict';

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const PORT = Number(process.env.PORT || 3000);
const DATA_DIR = path.join(__dirname, 'data');
const DB_PATH = path.join(DATA_DIR, 'nagarbook.sqlite');
const PUBLIC_DIR = path.join(__dirname, 'public');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA foreign_keys = ON;');
db.exec('PRAGMA journal_mode = WAL;');

// Schema
db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    phone TEXT DEFAULT '',
    city TEXT DEFAULT 'Jaipur',
    password_hash TEXT NOT NULL,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS cities (
    name TEXT PRIMARY KEY,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    business_name TEXT DEFAULT '',
    category TEXT NOT NULL,
    city TEXT NOT NULL,
    locality TEXT NOT NULL,
    pincode TEXT DEFAULT '',
    address TEXT NOT NULL,
    landmark TEXT DEFAULT '',
    phone TEXT NOT NULL,
    alt_phone TEXT DEFAULT '',
    whatsapp TEXT DEFAULT '',
    email TEXT DEFAULT '',
    hours TEXT DEFAULT '9:00 AM – 8:00 PM',
    experience INTEGER DEFAULT 0,
    visit_fee INTEGER DEFAULT 0,
    availability TEXT DEFAULT 'Available Now',
    verified INTEGER DEFAULT 0,
    languages TEXT DEFAULT '[]',
    skills TEXT DEFAULT '[]',
    about TEXT DEFAULT '',
    added_by TEXT DEFAULT '',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS reviews (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL,
    user_id TEXT DEFAULT '',
    author_name TEXT NOT NULL,
    rating INTEGER NOT NULL CHECK(rating >= 1 AND rating <= 5),
    tag TEXT DEFAULT '',
    comment TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS bookmarks (
    user_id TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    PRIMARY KEY (user_id, provider_id),
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
    FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS reports (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL,
    review_id TEXT DEFAULT '',
    reporter_user_id TEXT DEFAULT '',
    reason TEXT NOT NULL,
    details TEXT DEFAULT '',
    status TEXT DEFAULT 'open',
    created_at TEXT NOT NULL,
    FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE CASCADE
  );
`);

function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

function verifyPassword(password, storedHash) {
  const parts = String(storedHash || '').split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const stored = Buffer.from(keyHex, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function generateId(prefix) {
  return `${prefix}_${crypto.randomBytes(8).toString('hex')}`;
}

function safeJsonArray(val) {
  if (Array.isArray(val)) return val.map((s) => String(s).trim()).filter(Boolean);
  if (typeof val === 'string') {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((s) => String(s).trim()).filter(Boolean);
    } catch {
      return val.split(',').map((s) => s.trim()).filter(Boolean);
    }
  }
  return [];
}

function seedDatabase() {
  const userCount = db.prepare('SELECT COUNT(*) AS count FROM users').get().count;
  const providerCount = db.prepare('SELECT COUNT(*) AS count FROM providers').get().count;
  const now = new Date().toISOString();

  let demoUserId = 'u_demo_nagarbook';
  if (userCount === 0) {
    db.prepare(`
      INSERT INTO users (id, name, email, phone, city, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(demoUserId, 'Aarav Sharma', 'demo@nagarbook.in', '+91 98000 12345', 'Jaipur', hashPassword('demo1234'), now);
  } else {
    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get('demo@nagarbook.in');
    if (existing) demoUserId = existing.id;
  }

  if (providerCount > 0) return;

  const seedProviders = [
    {
      id: 'p1', name: 'Rajesh Sharma', business_name: 'Sharma Pipe & Sanitary Works', category: 'Plumber',
      city: 'Jaipur', locality: 'Malviya Nagar', pincode: '302017',
      address: 'Shop 14, Sector 3 Market, Near Gaurav Tower', landmark: 'Opposite HDFC ATM',
      phone: '+91 98290 11204', alt_phone: '+91 98290 11205', whatsapp: '919829011204',
      email: 'rajesh.plumber@example.com', hours: '8:00 AM – 8:30 PM (Daily)',
      experience: 12, visit_fee: 200, availability: 'Available Now', verified: 1,
      languages: ['Hindi', 'English'],
      skills: ['Leak Repair', 'Bathroom Fitting', 'Water Tank Motor', 'Pipeline Installation'],
      about: 'Experienced residential and commercial plumber covering Malviya Nagar, Jagatpura, and Vaishali Nagar. Carries spare CPVC fittings and valves for same-day fixes.',
      reviews: [
        { author_name: 'Ankit Verma', rating: 5, tag: 'Leak Repair', comment: 'Fixed a concealed bathroom leak neatly without breaking extra tiles. Very punctual and fair charges.', created_at: '2026-12-10' },
        { author_name: 'Meena Agarwal', rating: 5, tag: 'Motor Fitting', comment: 'Replaced our overhead tank float valve and checked water pressure. Explained everything clearly.', created_at: '2026-11-28' },
        { author_name: 'Suresh Meena', rating: 4, tag: 'Tap Replacement', comment: 'Good work and polite behavior. Arrived 20 minutes late due to traffic, otherwise great.', created_at: '2026-11-02' }
      ]
    },
    {
      id: 'p2', name: 'Vikram Patel', business_name: 'Patel Electricals & Inverter Service', category: 'Electrician',
      city: 'Jaipur', locality: 'Vaishali Nagar', pincode: '302021',
      address: 'Plot 28, Amrapali Marg, Near Nursery Circle', landmark: 'Next to Bharat Medical',
      phone: '+91 94140 22318', alt_phone: '', whatsapp: '919414022318',
      email: 'vikram.elec@example.com', hours: '7:30 AM – 9:30 PM (Emergency available)',
      experience: 9, visit_fee: 180, availability: 'Available Now', verified: 1,
      languages: ['Hindi', 'English', 'Marwari'],
      skills: ['MCB & Short Circuit', 'House Wiring', 'Inverter & UPS', 'Ceiling Fan & Geyser'],
      about: 'Licensed wireman specializing in fault finding, MCB tripping, inverter setup, and complete home rewiring.',
      reviews: [
        { author_name: 'Priya Singh', rating: 5, tag: 'Short Circuit', comment: 'Came within 30 minutes at 8 PM when our main MCB tripped. Found the burnt socket quickly and safely.', created_at: '2026-12-18' },
        { author_name: 'Deepak Jain', rating: 4, tag: 'Inverter Setup', comment: 'Clean wiring and neat earthing check. Transparent pricing on materials.', created_at: '2026-10-22' }
      ]
    },
    {
      id: 'p3', name: 'Sandeep Kulkarni', business_name: 'Kulkarni CoolCare Services', category: 'AC & Appliance',
      city: 'Pune', locality: 'Kothrud', pincode: '411038',
      address: 'Lane 4, Paud Road, Near Karve Statue', landmark: 'Behind City Pride Multiplex',
      phone: '+91 98221 44510', alt_phone: '+91 98221 44511', whatsapp: '919822144510',
      email: 'kulkarni.coolcare@example.com', hours: '9:00 AM – 8:00 PM (Mon–Sun)',
      experience: 10, visit_fee: 300, availability: 'Available Now', verified: 1,
      languages: ['Marathi', 'Hindi', 'English'],
      skills: ['Split AC Service', 'Gas Refill', 'Washing Machine', 'Fridge Repair'],
      about: 'Multi-brand AC, refrigerator, and washing machine technician. 30-day warranty provided on service repairs.',
      reviews: [
        { author_name: 'Rohan Deshmukh', rating: 5, tag: 'AC Service', comment: 'Deep jet-cleaned two split ACs with proper drain bags so the wall stayed spotless.', created_at: '2026-12-04' },
        { author_name: 'Neha Joshi', rating: 5, tag: 'Washing Machine', comment: 'Diagnosed a worn belt instead of quoting a costly PCB replacement. Very honest!', created_at: '2026-11-15' }
      ]
    },
    {
      id: 'p4', name: 'Mohan Mistri', business_name: 'Vishwakarma Wood & Furniture', category: 'Carpenter',
      city: 'Indore', locality: 'Vijay Nagar', pincode: '452010',
      address: '72, Scheme No. 54, AB Road', landmark: 'Near Meghdoot Garden Gate 2',
      phone: '+91 98930 55412', alt_phone: '', whatsapp: '919893055412',
      email: '', hours: '9:00 AM – 7:00 PM (Closed Tue)',
      experience: 16, visit_fee: 250, availability: 'By Appointment', verified: 1,
      languages: ['Hindi'],
      skills: ['Modular Kitchen', 'Door & Lock Alignment', 'Cupboard Repair', 'Custom Beds'],
      about: 'Skilled furniture repair and custom carpentry. Handles hinge replacements, sliding wardrobes, and laminate work.',
      reviews: [
        { author_name: 'Kavita Dubey', rating: 5, tag: 'Wardrobe Repair', comment: 'Fixed three jammed sliding cupboard doors smoothly and adjusted our main door lock too.', created_at: '2026-12-01' },
        { author_name: 'Harsh Tiwari', rating: 4, tag: 'Kitchen Cabinet', comment: 'Sturdy finish and reasonable labor rate.', created_at: '2026-10-19' }
      ]
    },
    {
      id: 'p5', name: 'Dr. Ananya Rao', business_name: 'Arogya Family Clinic', category: 'Doctor / Clinic',
      city: 'Pune', locality: 'Baner', pincode: '411045',
      address: 'Office 102, High Street Plaza, Baner Road', landmark: 'Above Wellness Forever Pharmacy',
      phone: '+91 97650 30912', alt_phone: '020-27290044', whatsapp: '919765030912',
      email: 'arogya.clinic@example.com', hours: '9:30 AM – 1:30 PM, 5:30 PM – 9:00 PM',
      experience: 14, visit_fee: 400, availability: 'Available Now', verified: 1,
      languages: ['English', 'Hindi', 'Marathi', 'Kannada'],
      skills: ['General Physician', 'Child Care', 'Diabetes Screening', 'Home Visit (Senior)'],
      about: 'MBBS, DNB Family Medicine. Known for patient listening and clear guidance. Home visits available for seniors in Baner.',
      reviews: [
        { author_name: 'Siddharth Nair', rating: 5, tag: 'Consultation', comment: 'Very calm and thorough doctor. Takes time to explain recovery and diet properly.', created_at: '2026-12-14' },
        { author_name: 'Poonam Kulkarni', rating: 5, tag: 'Senior Visit', comment: 'Visited my father at home within an hour. Truly dependable family physician.', created_at: '2026-11-29' }
      ]
    },
    {
      id: 'p6', name: 'Imran Khan', business_name: 'Imran Auto & Two-Wheeler Care', category: 'Mechanic',
      city: 'Lucknow', locality: 'Gomti Nagar', pincode: '226010',
      address: 'Shop 5, Patrakarpuram Crossing', landmark: 'Near Indian Oil Petrol Pump',
      phone: '+91 94150 66219', alt_phone: '', whatsapp: '919415066219',
      email: '', hours: '8:30 AM – 8:30 PM (Daily)',
      experience: 11, visit_fee: 150, availability: 'Available Now', verified: 1,
      languages: ['Hindi', 'Urdu', 'English'],
      skills: ['Bike & Scooter Service', 'Puncture Assistance', 'Battery Jumpstart', 'Roadside Breakdown'],
      about: 'Quick roadside pickup & on-spot repair for bikes, scooters, and car battery jumpstarts across Gomti Nagar.',
      reviews: [
        { author_name: 'Gaurav Mishra', rating: 5, tag: 'Roadside Help', comment: 'My scooter broke down near Husariya. He reached in 15 mins and changed the spark plug at normal cost.', created_at: '2026-12-08' }
      ]
    },
    {
      id: 'p7', name: 'Ramesh Yadav', business_name: 'Yadav Wall Coatings & Painting', category: 'Painter',
      city: 'Indore', locality: 'Palasia', pincode: '452001',
      address: '19, Old Palasia Main Road', landmark: 'Near Saket Square',
      phone: '+91 98260 77831', alt_phone: '', whatsapp: '919826077831',
      email: 'ramesh.paint@example.com', hours: '8:00 AM – 7:00 PM (Mon–Sat)',
      experience: 15, visit_fee: 0, availability: 'By Appointment', verified: 0,
      languages: ['Hindi'],
      skills: ['Interior Painting', 'Waterproofing', 'Texture Wall', 'Wood Polish'],
      about: 'Free site inspection & estimate. Proper floor masking and post-work cleanup included.',
      reviews: [
        { author_name: 'Shruti Bhandari', rating: 4, tag: '2BHK Painting', comment: 'Finished full flat painting in 5 days with clean edges. Helpful color suggestions.', created_at: '2026-11-12' }
      ]
    },
    {
      id: 'p8', name: 'Prof. Arvind Joshi', business_name: 'Joshi Maths & Science Tuition', category: 'Tutor',
      city: 'Surat', locality: 'Adajan', pincode: '395009',
      address: '304, Shivalik Arcade, Honey Park Road', landmark: 'Opposite LP Savani School',
      phone: '+91 98251 88420', alt_phone: '', whatsapp: '919825188420',
      email: 'arvind.tutor@example.com', hours: '4:00 PM – 8:30 PM (Mon–Sat)',
      experience: 18, visit_fee: 500, availability: 'Busy', verified: 1,
      languages: ['Gujarati', 'Hindi', 'English'],
      skills: ['Class 9–12 Maths', 'Physics', 'Board Exam Prep', 'Home Tuition'],
      about: 'Former senior school teacher offering small-batch and one-on-one tutoring for CBSE, ICSE, and Gujarat Board.',
      reviews: [
        { author_name: 'Bijal Mehta', rating: 5, tag: 'Class 10 Maths', comment: 'My son improved from 68% to 92% in pre-boards. Very patient and structured weekly tests.', created_at: '2026-12-03' }
      ]
    },
    {
      id: 'p9', name: 'Mahendra Singh', business_name: '24x7 Lock & Key Master', category: 'Key Maker',
      city: 'Jaipur', locality: 'C-Scheme', pincode: '302001',
      address: 'Near Ahinsa Circle, Ashok Marg', landmark: 'Beside Chai Point',
      phone: '+91 99280 41109', alt_phone: '', whatsapp: '919928041109',
      email: '', hours: 'Open 24 Hours',
      experience: 20, visit_fee: 250, availability: 'Available Now', verified: 1,
      languages: ['Hindi', 'English'],
      skills: ['Door Unlocking', 'Car Smart Key', 'Duplicate Keys', 'Safe / Godrej Lock'],
      about: 'Emergency lockout service day or night. Brings ID proof and verifies residency before unlocking.',
      reviews: [
        { author_name: 'Nikhil Rathore', rating: 5, tag: 'Emergency Lockout', comment: 'Locked out at 11:30 PM. He arrived in 25 minutes and opened the door without damaging the lock.', created_at: '2026-12-16' }
      ]
    },
    {
      id: 'p10', name: 'City Care Ambulance & Helpline', business_name: 'Jaipur Emergency Support', category: 'Emergency',
      city: 'Jaipur', locality: 'Tonk Road', pincode: '302015',
      address: 'Emergency Desk, Near Rambagh Circle', landmark: 'Next to SMS Hospital Gate 3',
      phone: '+91 108', alt_phone: '+91 94140 00108', whatsapp: '',
      email: '', hours: '24×7 Emergency Service',
      experience: 15, visit_fee: 0, availability: 'Available Now', verified: 1,
      languages: ['Hindi', 'English'],
      skills: ['Ambulance', 'Oxygen Support', 'Hospital Transfer', 'Emergency Dispatch'],
      about: 'Essential 24-hour emergency contact saved for quick town access. Always dial 108 or 112 for critical emergencies.',
      reviews: [
        { author_name: 'Community Admin', rating: 5, tag: 'Verified Contact', comment: 'Tested contact number — essential to keep pinned for every neighborhood.', created_at: '2026-11-01' }
      ]
    }
  ];

  const insertCity = db.prepare('INSERT OR IGNORE INTO cities (name, created_at) VALUES (?, ?)');
  const insertProvider = db.prepare(`
    INSERT INTO providers (
      id, name, business_name, category, city, locality, pincode, address, landmark,
      phone, alt_phone, whatsapp, email, hours, experience, visit_fee, availability,
      verified, languages, skills, about, added_by, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertReview = db.prepare(`
    INSERT INTO reviews (id, provider_id, user_id, author_name, rating, tag, comment, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const p of seedProviders) {
    insertCity.run(p.city, now);
    insertProvider.run(
      p.id, p.name, p.business_name, p.category, p.city, p.locality, p.pincode, p.address, p.landmark,
      p.phone, p.alt_phone, p.whatsapp, p.email, p.hours, p.experience, p.visit_fee, p.availability,
      p.verified, JSON.stringify(p.languages), JSON.stringify(p.skills), p.about, demoUserId, now, now
    );
    for (const r of p.reviews) {
      insertReview.run(generateId('r'), p.id, '', r.author_name, r.rating, r.tag, r.comment, r.created_at);
    }
  }

  db.prepare('INSERT OR IGNORE INTO bookmarks (user_id, provider_id, created_at) VALUES (?, ?, ?)').run(demoUserId, 'p1', now);
  db.prepare('INSERT OR IGNORE INTO bookmarks (user_id, provider_id, created_at) VALUES (?, ?, ?)').run(demoUserId, 'p10', now);
}

seedDatabase();

// Helpers
function sendJson(res, status, data) {
  const payload = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-store'
  });
  res.end(payload);
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      if (!raw) return resolve({});
      try {
        resolve(JSON.parse(raw));
      } catch {
        reject(new Error('Invalid JSON body'));
      }
    });
    req.on('error', reject);
  });
}

function getAuthUser(req) {
  const header = req.headers.authorization || '';
  const match = header.match(/^Bearer\s+([a-f0-9]+)$/i);
  if (!match) return null;
  const token = match[1];
  const row = db.prepare(`
    SELECT u.id, u.name, u.email, u.phone, u.city, s.expires_at
    FROM sessions s
    JOIN users u ON u.id = s.user_id
    WHERE s.token = ?
  `).get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { id: row.id, name: row.name, email: row.email, phone: row.phone, city: row.city, token };
}

function formatProvider(row, includeReviews = false) {
  const stats = db.prepare(`
    SELECT COUNT(*) AS count, AVG(rating) AS avg_rating
    FROM reviews WHERE provider_id = ?
  `).get(row.id);

  const out = {
    id: row.id,
    name: row.name,
    businessName: row.business_name,
    category: row.category,
    city: row.city,
    locality: row.locality,
    pincode: row.pincode,
    address: row.address,
    landmark: row.landmark,
    phone: row.phone,
    altPhone: row.alt_phone,
    whatsapp: row.whatsapp,
    email: row.email,
    hours: row.hours,
    experience: row.experience,
    visitFee: row.visit_fee,
    availability: row.availability,
    verified: Boolean(row.verified),
    languages: safeJsonArray(row.languages),
    skills: safeJsonArray(row.skills),
    about: row.about,
    addedBy: row.added_by,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    reviewCount: stats.count || 0,
    avgRating: stats.avg_rating ? Number(stats.avg_rating.toFixed(2)) : 0
  };

  if (includeReviews) {
    out.reviews = db.prepare(`
      SELECT id, author_name AS author, user_id AS userId, rating, tag, comment, created_at AS date
      FROM reviews
      WHERE provider_id = ?
      ORDER BY created_at DESC, rowid DESC
    `).all(row.id);
  }
  return out;
}

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
  '.apk': 'application/vnd.android.package-archive'
};

function serveStatic(req, res, pathname) {
  let rel = pathname === '/' ? '/index.html' : pathname;
  const safePath = path.normalize(path.join(PUBLIC_DIR, rel));
  if (!safePath.startsWith(PUBLIC_DIR + path.sep) && safePath !== path.join(PUBLIC_DIR, 'index.html')) {
    return sendJson(res, 403, { error: 'Forbidden' });
  }
  fs.stat(safePath, (err, stat) => {
    if (err || !stat.isFile()) {
      const indexFile = path.join(PUBLIC_DIR, 'index.html');
      if (path.extname(rel) === '' && fs.existsSync(indexFile)) {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        return fs.createReadStream(indexFile).pipe(res);
      }
      return sendJson(res, 404, { error: 'Not found' });
    }
    const ext = path.extname(safePath);
    const contentType = path.basename(safePath) === 'manifest.json'
      ? 'application/manifest+json; charset=utf-8'
      : (MIME_TYPES[ext] || 'application/octet-stream');
    res.writeHead(200, {
      'Content-Type': contentType,
      'X-Content-Type-Options': 'nosniff'
    });
    fs.createReadStream(safePath).pipe(res);
  });
}

async function handleApi(req, res, url) {
  const { pathname, searchParams } = url;
  const method = req.method;

  if (pathname === '/api/health' && method === 'GET') {
    return sendJson(res, 200, { ok: true, status: 'healthy' });
  }

  // AUTH
  if (pathname === '/api/auth/register' && method === 'POST') {
    const body = await parseBody(req);
    const name = String(body.name || '').trim();
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const phone = String(body.phone || '').trim();
    const city = String(body.city || 'Jaipur').trim() || 'Jaipur';

    if (!name || !email || !email.includes('@') || password.length < 4) {
      return sendJson(res, 400, { error: 'Name, valid email, and password (min 4 chars) are required.' });
    }
    if (db.prepare('SELECT id FROM users WHERE email = ?').get(email)) {
      return sendJson(res, 409, { error: 'An account with this email already exists.' });
    }

    const userId = generateId('u');
    const now = new Date().toISOString();
    db.prepare(`
      INSERT INTO users (id, name, email, phone, city, password_hash, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run(userId, name, email, phone, city, hashPassword(password), now);
    db.prepare('INSERT OR IGNORE INTO cities (name, created_at) VALUES (?, ?)').run(city, now);

    const token = crypto.randomBytes(32).toString('hex');
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
    db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, userId, now, expiresAt);

    return sendJson(res, 201, { token, user: { id: userId, name, email, phone, city } });
  }

  if (pathname === '/api/auth/login' && method === 'POST') {
    const body = await parseBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);
    if (!user || !verifyPassword(password, user.password_hash)) {
      return sendJson(res, 401, { error: 'Invalid email or password.' });
    }
    const token = crypto.randomBytes(32).toString('hex');
    const now = new Date().toISOString();
    const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 24 * 30).toISOString();
    db.prepare('INSERT INTO sessions (token, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)').run(token, user.id, now, expiresAt);

    return sendJson(res, 200, {
      token,
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, city: user.city }
    });
  }

  if (pathname === '/api/auth/logout' && method === 'POST') {
    const user = getAuthUser(req);
    if (user) db.prepare('DELETE FROM sessions WHERE token = ?').run(user.token);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/auth/me' && method === 'GET') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: 'Not signed in' });
    const bookmarkIds = db.prepare('SELECT provider_id FROM bookmarks WHERE user_id = ?').all(user.id).map((r) => r.provider_id);
    const addedCount = db.prepare('SELECT COUNT(*) AS c FROM providers WHERE added_by = ?').get(user.id).c;
    const reviewCount = db.prepare('SELECT COUNT(*) AS c FROM reviews WHERE user_id = ?').get(user.id).c;
    return sendJson(res, 200, {
      user: { id: user.id, name: user.name, email: user.email, phone: user.phone, city: user.city },
      stats: { saved: bookmarkIds.length, added: addedCount, reviews: reviewCount },
      bookmarks: bookmarkIds
    });
  }

  // CITIES
  if (pathname === '/api/cities' && method === 'GET') {
    const rows = db.prepare(`
      SELECT name FROM cities
      UNION
      SELECT DISTINCT city AS name FROM providers
      ORDER BY name ASC
    `).all();
    const cities = rows.map((r) => {
      const stats = db.prepare(`
        SELECT COUNT(*) AS count FROM providers WHERE city = ?
      `).get(r.name);
      const revStats = db.prepare(`
        SELECT COUNT(*) AS count FROM reviews rev
        JOIN providers p ON p.id = rev.provider_id
        WHERE p.city = ?
      `).get(r.name);
      const categories = db.prepare('SELECT DISTINCT category FROM providers WHERE city = ? ORDER BY category').all(r.name).map((c) => c.category);
      const localities = db.prepare('SELECT DISTINCT locality FROM providers WHERE city = ? ORDER BY locality').all(r.name).map((l) => l.locality);
      return {
        name: r.name,
        providerCount: stats.count || 0,
        reviewCount: revStats.count || 0,
        categories,
        localities
      };
    });
    return sendJson(res, 200, { cities });
  }

  if (pathname === '/api/cities' && method === 'POST') {
    const body = await parseBody(req);
    const name = String(body.name || '').trim();
    if (!name || name.length < 2 || name.length > 60) {
      return sendJson(res, 400, { error: 'Enter a valid city or town name.' });
    }
    const exists = db.prepare('SELECT name FROM cities WHERE LOWER(name) = LOWER(?)').get(name);
    if (exists) return sendJson(res, 200, { name: exists.name, existed: true });
    db.prepare('INSERT INTO cities (name, created_at) VALUES (?, ?)').run(name, new Date().toISOString());
    return sendJson(res, 201, { name });
  }

  // PROVIDERS LIST & CREATE
  if (pathname === '/api/providers' && method === 'GET') {
    const city = searchParams.get('city') || '';
    const category = searchParams.get('category') || '';
    const q = (searchParams.get('q') || '').trim().toLowerCase();
    const availableOnly = searchParams.get('available') === '1';
    const sort = searchParams.get('sort') || 'rating';

    const where = [];
    const params = [];
    if (city && city !== 'All Cities') {
      where.push('city = ?');
      params.push(city);
    }
    if (category && category !== 'All') {
      where.push('category = ?');
      params.push(category);
    }
    if (availableOnly) {
      where.push("availability = 'Available Now'");
    }
    if (q) {
      const like = `%${q}%`;
      where.push(`(
        LOWER(name) LIKE ? OR LOWER(business_name) LIKE ? OR LOWER(category) LIKE ? OR
        LOWER(city) LIKE ? OR LOWER(locality) LIKE ? OR LOWER(pincode) LIKE ? OR
        LOWER(address) LIKE ? OR LOWER(phone) LIKE ? OR LOWER(skills) LIKE ?
      )`);
      for (let i = 0; i < 9; i++) params.push(like);
    }

    const sql = `SELECT * FROM providers ${where.length ? 'WHERE ' + where.join(' AND ') : ''}`;
    let items = db.prepare(sql).all(...params).map((row) => formatProvider(row, false));

    if (sort === 'rating') items.sort((a, b) => b.avgRating - a.avgRating || b.reviewCount - a.reviewCount);
    else if (sort === 'reviews') items.sort((a, b) => b.reviewCount - a.reviewCount);
    else if (sort === 'experience') items.sort((a, b) => b.experience - a.experience);
    else if (sort === 'fee') items.sort((a, b) => a.visitFee - b.visitFee);
    else if (sort === 'newest') items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));

    return sendJson(res, 200, { providers: items });
  }

  if (pathname === '/api/providers' && method === 'POST') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: 'Please sign in to add a local contact.' });
    const body = await parseBody(req);

    const name = String(body.name || '').trim();
    const category = String(body.category || '').trim();
    const city = String(body.city || '').trim();
    const locality = String(body.locality || '').trim();
    const address = String(body.address || '').trim();
    const phone = String(body.phone || '').trim();

    if (!name || !category || !city || !locality || !address || !phone) {
      return sendJson(res, 400, { error: 'Name, category, city, locality, address, and phone are required.' });
    }

    const id = generateId('p');
    const now = new Date().toISOString();
    const whatsapp = String(body.whatsapp || '').replace(/\D/g, '');
    db.prepare('INSERT OR IGNORE INTO cities (name, created_at) VALUES (?, ?)').run(city, now);
    db.prepare(`
      INSERT INTO providers (
        id, name, business_name, category, city, locality, pincode, address, landmark,
        phone, alt_phone, whatsapp, email, hours, experience, visit_fee, availability,
        verified, languages, skills, about, added_by, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      id,
      name,
      String(body.businessName || '').trim(),
      category,
      city,
      locality,
      String(body.pincode || '').trim(),
      address,
      String(body.landmark || '').trim(),
      phone,
      String(body.altPhone || '').trim(),
      whatsapp,
      String(body.email || '').trim(),
      String(body.hours || '9:00 AM – 8:00 PM').trim(),
      Math.max(0, Number(body.experience) || 0),
      Math.max(0, Number(body.visitFee) || 0),
      ['Available Now', 'By Appointment', 'Busy'].includes(body.availability) ? body.availability : 'Available Now',
      0,
      JSON.stringify(safeJsonArray(body.languages)),
      JSON.stringify(safeJsonArray(body.skills)),
      String(body.about || '').trim(),
      user.id,
      now,
      now
    );

    const created = db.prepare('SELECT * FROM providers WHERE id = ?').get(id);
    return sendJson(res, 201, { provider: formatProvider(created, true) });
  }

  // PROVIDER DETAIL / UPDATE / DELETE / REVIEWS
  const reviewMatch = pathname.match(/^\/api\/providers\/([^/]+)\/reviews$/);
  if (reviewMatch && method === 'POST') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: 'Please sign in to post a review.' });
    const providerId = decodeURIComponent(reviewMatch[1]);
    const provider = db.prepare('SELECT id, category FROM providers WHERE id = ?').get(providerId);
    if (!provider) return sendJson(res, 404, { error: 'Provider not found.' });

    const body = await parseBody(req);
    const rating = Math.round(Number(body.rating));
    const comment = String(body.comment || '').trim();
    const tag = String(body.tag || provider.category).trim();
    if (!rating || rating < 1 || rating > 5 || !comment) {
      return sendJson(res, 400, { error: 'Rating (1–5) and review comment are required.' });
    }

    const revId = generateId('r');
    const dateStr = new Date().toISOString().slice(0, 10);
    db.prepare(`
      INSERT INTO reviews (id, provider_id, user_id, author_name, rating, tag, comment, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(revId, providerId, user.id, user.name, rating, tag, comment, dateStr);

    const updated = db.prepare('SELECT * FROM providers WHERE id = ?').get(providerId);
    return sendJson(res, 201, { provider: formatProvider(updated, true) });
  }

  const provMatch = pathname.match(/^\/api\/providers\/([^/]+)$/);
  if (provMatch) {
    const id = decodeURIComponent(provMatch[1]);
    const row = db.prepare('SELECT * FROM providers WHERE id = ?').get(id);
    if (!row) return sendJson(res, 404, { error: 'Provider not found.' });

    if (method === 'GET') {
      return sendJson(res, 200, { provider: formatProvider(row, true) });
    }

    if (method === 'PUT') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      if (row.added_by && row.added_by !== user.id) {
        return sendJson(res, 403, { error: 'Only the person who added this contact can edit it.' });
      }
      const body = await parseBody(req);
      const city = String(body.city || row.city).trim();
      const now = new Date().toISOString();
      db.prepare('INSERT OR IGNORE INTO cities (name, created_at) VALUES (?, ?)').run(city, now);
      db.prepare(`
        UPDATE providers SET
          name = ?, business_name = ?, category = ?, city = ?, locality = ?, pincode = ?,
          address = ?, landmark = ?, phone = ?, alt_phone = ?, whatsapp = ?, email = ?,
          hours = ?, experience = ?, visit_fee = ?, availability = ?, languages = ?,
          skills = ?, about = ?, updated_at = ?
        WHERE id = ?
      `).run(
        String(body.name || row.name).trim(),
        String(body.businessName ?? row.business_name).trim(),
        String(body.category || row.category).trim(),
        city,
        String(body.locality || row.locality).trim(),
        String(body.pincode ?? row.pincode).trim(),
        String(body.address || row.address).trim(),
        String(body.landmark ?? row.landmark).trim(),
        String(body.phone || row.phone).trim(),
        String(body.altPhone ?? row.alt_phone).trim(),
        String(body.whatsapp ?? row.whatsapp).replace(/\D/g, ''),
        String(body.email ?? row.email).trim(),
        String(body.hours ?? row.hours).trim(),
        Math.max(0, Number(body.experience ?? row.experience) || 0),
        Math.max(0, Number(body.visitFee ?? row.visit_fee) || 0),
        ['Available Now', 'By Appointment', 'Busy'].includes(body.availability) ? body.availability : row.availability,
        JSON.stringify(body.languages !== undefined ? safeJsonArray(body.languages) : safeJsonArray(row.languages)),
        JSON.stringify(body.skills !== undefined ? safeJsonArray(body.skills) : safeJsonArray(row.skills)),
        String(body.about ?? row.about).trim(),
        now,
        id
      );
      const updated = db.prepare('SELECT * FROM providers WHERE id = ?').get(id);
      return sendJson(res, 200, { provider: formatProvider(updated, true) });
    }

    if (method === 'DELETE') {
      const user = getAuthUser(req);
      if (!user) return sendJson(res, 401, { error: 'Authentication required.' });
      if (row.added_by && row.added_by !== user.id) {
        return sendJson(res, 403, { error: 'Only the person who added this contact can delete it.' });
      }
      db.prepare('DELETE FROM providers WHERE id = ?').run(id);
      return sendJson(res, 200, { ok: true });
    }
  }

  // BOOKMARKS
  if (pathname === '/api/bookmarks' && method === 'GET') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: 'Sign in to view saved contacts.' });
    const rows = db.prepare(`
      SELECT p.* FROM providers p
      JOIN bookmarks b ON b.provider_id = p.id
      WHERE b.user_id = ?
      ORDER BY b.created_at DESC
    `).all(user.id);
    return sendJson(res, 200, {
      bookmarks: rows.map((r) => r.id),
      providers: rows.map((r) => formatProvider(r, false))
    });
  }

  const bmMatch = pathname.match(/^\/api\/bookmarks\/([^/]+)$/);
  if (bmMatch && method === 'POST') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: 'Sign in to save contacts.' });
    const providerId = decodeURIComponent(bmMatch[1]);
    const existing = db.prepare('SELECT 1 FROM bookmarks WHERE user_id = ? AND provider_id = ?').get(user.id, providerId);
    let saved = false;
    if (existing) {
      db.prepare('DELETE FROM bookmarks WHERE user_id = ? AND provider_id = ?').run(user.id, providerId);
    } else {
      const prov = db.prepare('SELECT id FROM providers WHERE id = ?').get(providerId);
      if (!prov) return sendJson(res, 404, { error: 'Provider not found.' });
      db.prepare('INSERT INTO bookmarks (user_id, provider_id, created_at) VALUES (?, ?, ?)').run(user.id, providerId, new Date().toISOString());
      saved = true;
    }
    const ids = db.prepare('SELECT provider_id FROM bookmarks WHERE user_id = ?').all(user.id).map((r) => r.provider_id);
    return sendJson(res, 200, { saved, bookmarks: ids });
  }

  // ACCOUNT DELETION (Play Store requirement)
  if (pathname === '/api/auth/me' && method === 'DELETE') {
    const user = getAuthUser(req);
    if (!user) return sendJson(res, 401, { error: 'Please sign in to delete your account.' });
    db.prepare('UPDATE reviews SET user_id = \'\', author_name = \'Former Member\' WHERE user_id = ?').run(user.id);
    db.prepare('UPDATE providers SET added_by = \'\' WHERE added_by = ?').run(user.id);
    db.prepare('DELETE FROM users WHERE id = ?').run(user.id); // cascades sessions & bookmarks
    return sendJson(res, 200, { ok: true, deleted: true });
  }

  // REPORTS / MODERATION (Play Store UGC requirement)
  if (pathname === '/api/reports' && method === 'POST') {
    const body = await parseBody(req);
    const providerId = String(body.providerId || '').trim();
    const reviewId = String(body.reviewId || '').trim();
    const reason = String(body.reason || '').trim();
    const details = String(body.details || '').trim().slice(0, 500);
    if (!providerId || !reason) {
      return sendJson(res, 400, { error: 'Provider ID and report reason are required.' });
    }
    const prov = db.prepare('SELECT id FROM providers WHERE id = ?').get(providerId);
    if (!prov) return sendJson(res, 404, { error: 'Provider not found.' });
    const user = getAuthUser(req);
    const reportId = generateId('rep');
    db.prepare(`
      INSERT INTO reports (id, provider_id, review_id, reporter_user_id, reason, details, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'open', ?)
    `).run(reportId, providerId, reviewId, user ? user.id : '', reason, details, new Date().toISOString());
    return sendJson(res, 201, { ok: true, reportId });
  }

  return sendJson(res, 404, { error: 'API route not found' });
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
    if (url.pathname.startsWith('/api/')) {
      return await handleApi(req, res, url);
    }
    if (url.pathname === '/privacy') return serveStatic(req, res, '/privacy.html');
    if (url.pathname === '/delete-account') return serveStatic(req, res, '/delete-account.html');
    return serveStatic(req, res, url.pathname);
  } catch (err) {
    console.error('[server error]', err);
    if (!res.headersSent) {
      sendJson(res, err.message === 'Invalid JSON body' ? 400 : 500, { error: err.message || 'Internal server error' });
    }
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`NagarBook server running at http://localhost:${PORT}`);
  console.log(`SQLite database: ${DB_PATH}`);
});
