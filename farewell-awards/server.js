const http = require('http');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

/* ---------------- CONFIG ---------------- */
const PORT = process.env.PORT || 3000;
const DATA_DIR = process.env.DATA_DIR || path.join(__dirname, 'data');
const DATA_FILE = path.join(DATA_DIR, 'store.json');
const PUBLIC_DIR = path.join(__dirname, 'public');
const PRIVATE_DIR = path.join(__dirname, 'private');
const ADMIN_PATH = process.env.ADMIN_PATH || '/admin-x7k9p2';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'farewell2025';
// 'ip'     -> a voter is identified by IP address only (default)
// 'device' -> a voter is identified by a browser cookie (use this if many people share one Wi-Fi/IP)
const LOCK_MODE = (process.env.LOCK_MODE || 'ip').toLowerCase();

/* ---------------- CATEGORIES ----------------
   pool: 'female' -> only girls can be voted for (voted by boys)
         'male'   -> only boys can be voted for (voted by girls)
         'all'    -> everyone can be voted for, by everyone               */
const CATEGORIES = [
  { id: 'mr_farewell',   title: 'Mr. Farewell',   emoji: '🎩', desc: 'The king of the farewell',      pool: 'male' },
  { id: 'ms_farewell',   title: 'Ms. Farewell',   emoji: '👑', desc: 'The queen of the farewell',     pool: 'female' },
  { id: 'mr_confident',  title: 'Mr. Confident',  emoji: '😎', desc: 'Walks in like he owns the room', pool: 'male' },
  { id: 'ms_confident',  title: 'Ms. Confident',  emoji: '💅', desc: 'Walks in like she owns the room', pool: 'female' },
  { id: 'mr_handsome',   title: 'Mr. Handsome',   emoji: '✨', desc: 'Charm and good looks',          pool: 'male' },
  { id: 'ms_beautiful',  title: 'Ms. Beautiful',  emoji: '🌸', desc: 'Grace and beauty',              pool: 'female' },
  { id: 'friendliest',   title: 'Friendliest',    emoji: '🤝', desc: 'Everyone\'s favourite person to talk to', pool: 'all' },
  { id: 'most_popular',  title: 'Most Popular',   emoji: '🌟', desc: 'Known by everyone',             pool: 'all' },
  { id: 'ms_photogenic', title: 'Ms. Photogenic', emoji: '📸', desc: 'Always camera-ready',           pool: 'female' },
  { id: 'best_car_guy',  title: 'Best Car Guy',   emoji: '🏎️', desc: 'Car knowledge and car love',    pool: 'male' }
];

const SEED_GIRLS = ['Urishita', 'Suhani', 'Satnoor', 'Avika Goyal', 'Kashni', 'Harveen', 'Anshika', 'Falak Bansal',
  'Ashnoor', 'Harsirat', 'Amaira', 'Srishti', 'Manya'];
const SEED_BOYS = ['Vansh Brar', 'Harjot Brar', 'Taksh Bansal', 'Vishwesh Singh', 'Aarav Batra', 'Raghav', 'Akambir',
  'Chirag', 'Anirudh', 'Aditya Chugh', 'Gurnishan Brar', 'Arjun', 'Kunal Bansal', 'Aryan', 'Aarush Watts',
  'Aarav Nagpal', 'Rhythm Kataria', 'Dashnoor', 'Narneer', 'Gurnoor Kamboj'];

/* ---------------- STORE ---------------- */
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function freshStore() {
  const s = { candidates: [], votes: [], voters: {}, nextId: 1, nextVoteId: 1 };
  SEED_GIRLS.forEach(n => s.candidates.push({ id: s.nextId++, name: n, gender: 'female' }));
  SEED_BOYS.forEach(n => s.candidates.push({ id: s.nextId++, name: n, gender: 'male' }));
  return s;
}

let store;
try {
  store = JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
  store.candidates = store.candidates || [];
  store.votes = store.votes || [];
  store.voters = store.voters || {};
  store.nextId = store.nextId || (store.candidates.reduce((m, c) => Math.max(m, c.id), 0) + 1);
  store.nextVoteId = store.nextVoteId || (store.votes.reduce((m, v) => Math.max(m, v.id || 0), 0) + 1);
} catch (e) {
  store = freshStore();
}

function save() {
  const tmp = DATA_FILE + '.tmp';
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2));
  fs.renameSync(tmp, DATA_FILE);
}
save();

/* ---------------- HELPERS ---------------- */
function getIP(req) {
  const h = req.headers;
  const ip = h['cf-connecting-ip'] || h['true-client-ip'] ||
    (h['x-forwarded-for'] || '').split(',')[0].trim() || h['x-real-ip'] ||
    req.socket.remoteAddress || 'unknown';
  return String(ip).replace(/^::ffff:/, '');
}

function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}

function identify(req, res) {
  const ip = getIP(req);
  if (LOCK_MODE === 'device') {
    let id = parseCookies(req).vid;
    if (!id || !/^[a-f0-9]{24}$/.test(id)) {
      id = crypto.randomBytes(12).toString('hex');
      res.setHeader('Set-Cookie', `vid=${id}; Path=/; Max-Age=31536000; HttpOnly; SameSite=Lax`);
    }
    return { ip, key: 'd:' + id };
  }
  return { ip, key: ip };
}

function sendJSON(res, status, data, extraHeaders) {
  res.writeHead(status, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, extraHeaders || {}));
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', c => { body += c; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => { try { resolve(body ? JSON.parse(body) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}

const catById = id => CATEGORIES.find(c => c.id === id);
const opposite = g => (g === 'male' ? 'female' : 'male');
const openTo = (cat, gender) => cat.pool === 'all' || cat.pool === opposite(gender);
const candidateFits = (cat, cand) => cat.pool === 'all' || cand.gender === cat.pool;

function candidatesFor(cat) {
  return store.candidates
    .filter(c => candidateFits(cat, c))
    .sort((a, b) => a.id - b.id)
    .map(c => ({ id: c.id, name: c.name }));
}

/* ---------------- ADMIN AUTH ---------------- */
const sessions = new Map(); // token -> expiry
const attempts = new Map(); // ip -> {n, t}
const sha = s => crypto.createHash('sha256').update(String(s)).digest();

function adminOK(req) {
  const t = req.headers['x-admin-token'];
  const exp = t && sessions.get(t);
  if (!exp) return false;
  if (exp < Date.now()) { sessions.delete(t); return false; }
  return true;
}

/* ---------------- STATIC ---------------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'application/javascript',
  '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon' };

function serveFile(res, filePath) {
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(filePath).toLowerCase()] || 'application/octet-stream' });
    res.end(data);
  });
}

function serveStatic(res, pathname) {
  const filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) { res.writeHead(403); res.end('Forbidden'); return; }
  serveFile(res, filePath);
}

/* ---------------- ROUTES ---------------- */
async function handleApi(req, res, pathname, method) {
  const seg = pathname.split('/').filter(Boolean); // ['api', ...]

  /* ===== PUBLIC ===== */
  if (method === 'GET' && pathname === '/api/ballot') {
    const { ip, key } = identify(req, res);
    const v = store.voters[key];
    if (!v) return sendJSON(res, 200, { gender: null });
    v.ip = ip;
    const cats = CATEGORIES.filter(c => openTo(c, v.gender)).map(c => ({
      id: c.id, title: c.title, emoji: c.emoji, desc: c.desc,
      voted: store.votes.some(x => x.voterKey === key && x.category === c.id),
      candidates: candidatesFor(c)
    }));
    return sendJSON(res, 200, { gender: v.gender, categories: cats });
  }

  if (method === 'POST' && pathname === '/api/gender') {
    const { ip, key } = identify(req, res);
    const body = await parseBody(req);
    const existing = store.voters[key];
    if (existing) {
      return sendJSON(res, 403, { error: 'Your choice is locked. Only the admin can change it.', gender: existing.gender });
    }
    if (!['male', 'female'].includes(body.gender)) return sendJSON(res, 400, { error: 'Invalid gender' });
    store.voters[key] = { key, ip, gender: body.gender, lockedAt: new Date().toISOString() };
    save();
    return sendJSON(res, 200, { success: true, gender: body.gender });
  }

  if (method === 'POST' && pathname === '/api/vote') {
    const { ip, key } = identify(req, res);
    const body = await parseBody(req);
    const voter = store.voters[key];
    if (!voter) return sendJSON(res, 403, { error: 'Please choose your gender first' });
    const cat = catById(body.category);
    if (!cat || !openTo(cat, voter.gender)) return sendJSON(res, 400, { error: 'You cannot vote in this category' });
    const cand = store.candidates.find(c => c.id === Number(body.candidateId));
    if (!cand || !candidateFits(cat, cand)) return sendJSON(res, 400, { error: 'Invalid nominee for this category' });
    if (store.votes.some(v => v.voterKey === key && v.category === cat.id)) {
      return sendJSON(res, 403, { error: 'You have already voted in this category' });
    }
    store.votes.push({ id: store.nextVoteId++, candidateId: cand.id, category: cat.id, voterKey: key, voterIP: ip,
      voterGender: voter.gender, createdAt: new Date().toISOString() });
    voter.ip = ip;
    save();
    return sendJSON(res, 200, { success: true });
  }

  if (method === 'GET' && pathname === '/api/results') {
    const out = CATEGORIES.map(cat => {
      const counts = {};
      store.votes.filter(v => v.category === cat.id).forEach(v => { counts[v.candidateId] = (counts[v.candidateId] || 0) + 1; });
      const items = Object.keys(counts).map(id => {
        const c = store.candidates.find(x => x.id === Number(id));
        return { name: c ? c.name : 'Unknown', votes: counts[id] };
      }).sort((a, b) => b.votes - a.votes || a.name.localeCompare(b.name));
      return { id: cat.id, title: cat.title, emoji: cat.emoji, items };
    });
    return sendJSON(res, 200, { categories: out, totalVotes: store.votes.length });
  }

  /* ===== ADMIN ===== */
  if (method === 'POST' && pathname === '/api/admin/login') {
    const ip = getIP(req);
    const a = attempts.get(ip) || { n: 0, t: Date.now() };
    if (Date.now() - a.t > 10 * 60 * 1000) { a.n = 0; a.t = Date.now(); }
    if (a.n >= 8) return sendJSON(res, 429, { error: 'Too many attempts. Try again in a few minutes.' });
    const body = await parseBody(req);
    if (crypto.timingSafeEqual(sha(body.password || ''), sha(ADMIN_PASSWORD))) {
      const token = crypto.randomBytes(24).toString('hex');
      sessions.set(token, Date.now() + 12 * 3600 * 1000);
      attempts.delete(ip);
      return sendJSON(res, 200, { token });
    }
    a.n++; attempts.set(ip, a);
    return sendJSON(res, 401, { error: 'Wrong password' });
  }

  if (seg[1] === 'admin') {
    if (!adminOK(req)) return sendJSON(res, 401, { error: 'Not logged in' });
    const body = (method === 'GET') ? {} : await parseBody(req);

    // Full data dump for the panel
    if (method === 'GET' && pathname === '/api/admin/data') {
      const votes = store.votes.map(v => {
        const cat = catById(v.category), cand = store.candidates.find(c => c.id === v.candidateId);
        return { id: v.id, category: v.category, categoryTitle: cat ? cat.title : v.category,
          candidateId: v.candidateId, candidateName: cand ? cand.name : 'Unknown',
          ip: v.voterIP, voterKey: v.voterKey, voterGender: v.voterGender, createdAt: v.createdAt };
      }).sort((a, b) => b.id - a.id);
      const voters = Object.values(store.voters).map(v => ({
        key: v.key, ip: v.ip, gender: v.gender, lockedAt: v.lockedAt,
        voteCount: store.votes.filter(x => x.voterKey === v.key).length
      })).sort((a, b) => (a.lockedAt < b.lockedAt ? 1 : -1));
      const candidates = store.candidates.slice().sort((a, b) => a.id - b.id).map(c => ({
        id: c.id, name: c.name, gender: c.gender, voteCount: store.votes.filter(v => v.candidateId === c.id).length
      }));
      const categories = CATEGORIES.map(c => ({ id: c.id, title: c.title, pool: c.pool,
        candidates: candidatesFor(c) }));
      return sendJSON(res, 200, { votes, voters, candidates, categories, lockMode: LOCK_MODE });
    }

    // Backup download
    if (method === 'GET' && pathname === '/api/admin/export') {
      return sendJSON(res, 200, store, { 'Content-Disposition': 'attachment; filename="farewell-backup.json"' });
    }

    // ---- votes
    if (method === 'PATCH' && seg[2] === 'votes' && seg[3]) {
      const vote = store.votes.find(v => v.id === Number(seg[3]));
      if (!vote) return sendJSON(res, 404, { error: 'Vote not found' });
      const cand = store.candidates.find(c => c.id === Number(body.candidateId));
      const cat = catById(vote.category);
      if (!cand || !cat || !candidateFits(cat, cand)) return sendJSON(res, 400, { error: 'That person is not valid for this category' });
      vote.candidateId = cand.id;
      save();
      return sendJSON(res, 200, { success: true });
    }
    if (method === 'DELETE' && seg[2] === 'votes' && seg[3]) {
      const n = store.votes.length;
      store.votes = store.votes.filter(v => v.id !== Number(seg[3]));
      save();
      return sendJSON(res, 200, { success: n !== store.votes.length });
    }
    if (method === 'POST' && pathname === '/api/admin/votes/clear') {
      store.votes = [];
      save();
      return sendJSON(res, 200, { success: true });
    }

    // ---- voters (IP -> gender)
    if (method === 'PATCH' && pathname === '/api/admin/voters') {
      const voter = store.voters[body.key];
      if (!voter) return sendJSON(res, 404, { error: 'Voter not found' });
      if (!['male', 'female'].includes(body.gender)) return sendJSON(res, 400, { error: 'Invalid gender' });
      let removed = 0;
      if (voter.gender !== body.gender) {
        voter.gender = body.gender;
        const before = store.votes.length;
        store.votes = store.votes.filter(v => {
          if (v.voterKey !== body.key) return true;
          const cat = catById(v.category);
          return cat && openTo(cat, body.gender);
        });
        store.votes.forEach(v => { if (v.voterKey === body.key) v.voterGender = body.gender; });
        removed = before - store.votes.length;
      }
      save();
      return sendJSON(res, 200, { success: true, removedVotes: removed });
    }
    if (method === 'POST' && pathname === '/api/admin/voters/reset') {
      const before = store.votes.length;
      delete store.voters[body.key];
      store.votes = store.votes.filter(v => v.voterKey !== body.key);
      save();
      return sendJSON(res, 200, { success: true, removedVotes: before - store.votes.length });
    }

    // ---- candidates
    if (method === 'POST' && pathname === '/api/admin/candidates') {
      const name = String(body.name || '').trim();
      if (!name) return sendJSON(res, 400, { error: 'Name is required' });
      if (!['male', 'female'].includes(body.gender)) return sendJSON(res, 400, { error: 'Pick a gender' });
      if (store.candidates.some(c => c.name.toLowerCase() === name.toLowerCase())) {
        return sendJSON(res, 400, { error: 'That name already exists' });
      }
      store.candidates.push({ id: store.nextId++, name, gender: body.gender });
      save();
      return sendJSON(res, 200, { success: true });
    }
    if (method === 'PATCH' && seg[2] === 'candidates' && seg[3]) {
      const cand = store.candidates.find(c => c.id === Number(seg[3]));
      if (!cand) return sendJSON(res, 404, { error: 'Not found' });
      let removed = 0;
      if (body.name !== undefined) {
        const name = String(body.name).trim();
        if (!name) return sendJSON(res, 400, { error: 'Name is required' });
        if (store.candidates.some(c => c.id !== cand.id && c.name.toLowerCase() === name.toLowerCase())) {
          return sendJSON(res, 400, { error: 'That name already exists' });
        }
        cand.name = name;
      }
      if (body.gender !== undefined) {
        if (!['male', 'female'].includes(body.gender)) return sendJSON(res, 400, { error: 'Invalid gender' });
        if (cand.gender !== body.gender) {
          cand.gender = body.gender;
          const before = store.votes.length;
          store.votes = store.votes.filter(v => {
            if (v.candidateId !== cand.id) return true;
            const cat = catById(v.category);
            return cat && candidateFits(cat, cand);
          });
          removed = before - store.votes.length;
        }
      }
      save();
      return sendJSON(res, 200, { success: true, removedVotes: removed });
    }
    if (method === 'DELETE' && seg[2] === 'candidates' && seg[3]) {
      const id = Number(seg[3]);
      const before = store.votes.length;
      store.candidates = store.candidates.filter(c => c.id !== id);
      store.votes = store.votes.filter(v => v.candidateId !== id);
      save();
      return sendJSON(res, 200, { success: true, removedVotes: before - store.votes.length });
    }
  }

  return sendJSON(res, 404, { error: 'Not found' });
}

const server = http.createServer(async (req, res) => {
  const pathname = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  try {
    if (pathname.startsWith('/api/')) return await handleApi(req, res, pathname, req.method);
    if (pathname === ADMIN_PATH || pathname === ADMIN_PATH + '/') return serveFile(res, path.join(PRIVATE_DIR, 'admin.html'));
    serveStatic(res, pathname);
  } catch (err) {
    console.error(err);
    if (!res.headersSent) sendJSON(res, 500, { error: 'Server error' });
  }
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('The Farewell Awards running on port ' + PORT + ' (lock mode: ' + LOCK_MODE + ')');
});
