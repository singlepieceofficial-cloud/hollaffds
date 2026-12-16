const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'store.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// ============ ADMIN SETTINGS ============
const ADMIN_PATH = '/admin-x7k9p2';
const ADMIN_PASSWORD = 'farewell2025';
// ========================================

const VALID_CATEGORIES = [
  'ms_farewell', 'ms_beautiful', 'mrs_confident', 'ms_photogenic', 'mrs_friendliest',
  'mr_farewell', 'mr_handsome', 'mr_confident', 'mr_photogenic', 'mr_friendliest'
];

// Hardcoded candidates for name lookup in results & admin
const CANDIDATES_MAP = {
  1: { name: "Urishita", gender: "female" },
  2: { name: "Suhani", gender: "female" },
  3: { name: "Satnoor", gender: "female" },
  4: { name: "Avika Goyal", gender: "female" },
  5: { name: "Kashni", gender: "female" },
  6: { name: "Harveen", gender: "female" },
  7: { name: "Anshika", gender: "female" },
  8: { name: "Falak Bansal", gender: "female" },
  101: { name: "Vansh Brar", gender: "male" },
  102: { name: "Harjot Brar", gender: "male" },
  103: { name: "Taksh Bansal", gender: "male" },
  104: { name: "Vishwesh Singh", gender: "male" },
  105: { name: "Aarav Batra", gender: "male" },
  106: { name: "Raghav", gender: "male" },
  107: { name: "Akambir", gender: "male" },
  108: { name: "Chirag", gender: "male" },
  109: { name: "Anirudh", gender: "male" },
  110: { name: "Aditya Chugh", gender: "male" },
  111: { name: "Gurnishan Brar", gender: "male" },
  112: { name: "Arjun", gender: "male" },
  113: { name: "Kunal Bansal", gender: "male" },
  114: { name: "Aryan", gender: "male" },
  115: { name: "Aarush Watts", gender: "male" },
  116: { name: "Aarav Nagpal", gender: "male" },
  117: { name: "Rhythm Kataria", gender: "male" },
  118: { name: "Dashnoor", gender: "male" },
  119: { name: "Narneer", gender: "male" },
  120: { name: "Gurnoor Kamboj", gender: "male" }
};

if (!fs.existsSync(path.join(__dirname, 'data'))) {
  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
}

function loadStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {}
  return { votes: [] };
}

function saveStore(store) {
  fs.writeFileSync(DATA_FILE, JSON.stringify(store, null, 2));
}

function getClientIP(req) {
  return (req.headers['x-forwarded-for'] || '').split(',')[0].trim()
    || req.headers['x-real-ip']
    || req.socket.remoteAddress
    || 'unknown';
}

function sendJSON(res, status, data) {
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password'
  });
  res.end(JSON.stringify(data));
}

function parseBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 1e6) req.destroy(); });
    req.on('end', () => {
      try { resolve(body ? JSON.parse(body) : {}); }
      catch (e) { reject(e); }
    });
  });
}

function serveStatic(req, res, pathname) {
  let filePath = path.join(PUBLIC_DIR, pathname === '/' ? 'index.html' : pathname);
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  const ext = path.extname(filePath).toLowerCase();
  const mime = {
    '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript',
    '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml', '.ico': 'image/x-icon'
  };
  fs.readFile(filePath, (err, data) => {
    if (err) { res.writeHead(404); res.end('Not Found'); return; }
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

function getAdminHTML() {
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Admin Panel</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body { font-family: system-ui, sans-serif; background: #0f0f13; color: #f1f1f4; padding: 20px; }
    h1 { margin-bottom: 8px; }
    .sub { color: #9ca3af; margin-bottom: 24px; }
    .card { background: #1a1a24; border: 1px solid #2a2a3a; border-radius: 12px; padding: 20px; margin-bottom: 20px; }
    h2 { font-size: 1.1rem; margin-bottom: 14px; }
    table { width: 100%; border-collapse: collapse; font-size: 0.9rem; }
    th, td { text-align: left; padding: 10px 8px; border-bottom: 1px solid #2a2a3a; }
    th { color: #9ca3af; font-weight: 500; }
    .ip { font-family: monospace; color: #a855f7; }
    .btn { background: #ef4444; color: white; border: none; padding: 6px 12px; border-radius: 6px; cursor: pointer; font-size: 0.8rem; }
    .btn:hover { opacity: 0.9; }
    .stats { display: flex; gap: 16px; margin-bottom: 24px; flex-wrap: wrap; }
    .stat { background: #1a1a24; border: 1px solid #2a2a3a; border-radius: 12px; padding: 16px 20px; min-width: 120px; }
    .stat-num { font-size: 1.6rem; font-weight: 700; }
    .stat-label { color: #9ca3af; font-size: 0.85rem; }
    #login-box { max-width: 360px; margin: 80px auto; }
    input { width: 100%; padding: 12px; border-radius: 8px; border: 1px solid #2a2a3a; background: #0f0f13; color: white; margin-bottom: 12px; font-size: 1rem; }
    .login-btn { width: 100%; background: linear-gradient(135deg, #a855f7, #ec4899); border: none; padding: 12px; border-radius: 8px; color: white; font-weight: 600; cursor: pointer; }
    .hidden { display: none; }
    .msg { margin-top: 12px; padding: 10px; border-radius: 8px; text-align: center; }
    .error { background: rgba(239,68,68,0.15); color: #ef4444; }
    .success { background: rgba(34,197,94,0.15); color: #22c55e; }
  </style>
</head>
<body>
  <div id="login-box">
    <div class="card">
      <h2>Admin Login</h2>
      <input type="password" id="password" placeholder="Enter password" />
      <button class="login-btn" onclick="login()">Login</button>
      <div id="login-msg" class="msg hidden"></div>
    </div>
  </div>
  <div id="admin-panel" class="hidden">
    <h1>Admin Panel</h1>
    <p class="sub">Secret panel • Only you can see this</p>
    <div class="stats" id="stats"></div>
    <div class="card">
      <h2>All Votes (with IP)</h2>
      <div style="overflow-x:auto">
        <table>
          <thead><tr><th>#</th><th>Candidate</th><th>Category</th><th>Voter IP</th><th>Gender</th><th>Time</th><th>Action</th></tr></thead>
          <tbody id="votes-body"></tbody>
        </table>
      </div>
    </div>
    <div class="card">
      <h2>Danger Zone</h2>
      <button class="btn" onclick="clearVotes()">Clear All Votes</button>
      <div id="action-msg" class="msg hidden"></div>
    </div>
  </div>
<script>
  const ADMIN_PATH = '${ADMIN_PATH}';
  let password = '';
  const catNames = {
    ms_farewell: 'Ms Farewell', ms_beautiful: 'Ms Beautiful', mrs_confident: 'Mrs Confident',
    ms_photogenic: 'Ms Photogenic', mrs_friendliest: 'Mrs Friendliest',
    mr_farewell: 'Mr Farewell', mr_handsome: 'Mr Handsome', mr_confident: 'Mr Confident',
    mr_photogenic: 'Mr Photogenic', mr_friendliest: 'Mr Friendliest'
  };
  function login() {
    password = document.getElementById('password').value;
    loadData();
  }
  async function loadData() {
    try {
      const res = await fetch(ADMIN_PATH + '/data', { headers: { 'X-Admin-Password': password } });
      const data = await res.json();
      if (!res.ok) { showMsg('login-msg', data.error || 'Wrong password', 'error'); return; }
      document.getElementById('login-box').classList.add('hidden');
      document.getElementById('admin-panel').classList.remove('hidden');
      render(data);
    } catch (e) { showMsg('login-msg', 'Failed to load', 'error'); }
  }
  function render(data) {
    document.getElementById('stats').innerHTML = \`
      <div class="stat"><div class="stat-num">\${data.votes.length}</div><div class="stat-label">Total Votes</div></div>
      <div class="stat"><div class="stat-num">\${new Set(data.votes.map(v => v.voterIP)).size}</div><div class="stat-label">Unique IPs</div></div>
    \`;
    document.getElementById('votes-body').innerHTML = data.votes.map((v, i) => \`
      <tr>
        <td>\${i+1}</td>
        <td>\${v.candidateName || 'Unknown'}</td>
        <td>\${catNames[v.category] || v.category}</td>
        <td class="ip">\${v.voterIP}</td>
        <td>\${v.voterGender}</td>
        <td>\${new Date(v.createdAt).toLocaleString()}</td>
        <td><button class="btn" onclick="deleteVote(\${v.id})">Delete</button></td>
      </tr>
    \`).join('') || '<tr><td colspan="7">No votes yet</td></tr>';
  }
  async function deleteVote(id) {
    if (!confirm('Delete this vote?')) return;
    const res = await fetch(ADMIN_PATH + '/delete-vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Admin-Password': password },
      body: JSON.stringify({ id })
    });
    const data = await res.json();
    showMsg('action-msg', data.message || data.error, res.ok ? 'success' : 'error');
    if (res.ok) loadData();
  }
  async function clearVotes() {
    if (!confirm('Delete ALL votes?')) return;
    const res = await fetch(ADMIN_PATH + '/clear-votes', {
      method: 'POST', headers: { 'X-Admin-Password': password }
    });
    const data = await res.json();
    showMsg('action-msg', data.message || data.error, res.ok ? 'success' : 'error');
    if (res.ok) loadData();
  }
  function showMsg(id, text, type) {
    const el = document.getElementById(id);
    el.textContent = text;
    el.className = 'msg ' + type;
  }
  document.getElementById('password').addEventListener('keydown', e => { if (e.key === 'Enter') login(); });
</script>
</body>
</html>`;
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const method = req.method;

  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, X-Admin-Password'
    });
    res.end();
    return;
  }

  // ADMIN
  if (pathname === ADMIN_PATH) {
    res.writeHead(200, { 'Content-Type': 'text/html' });
    res.end(getAdminHTML());
    return;
  }

  if (pathname.startsWith(ADMIN_PATH + '/')) {
    const adminPass = req.headers['x-admin-password'] || '';
    if (adminPass !== ADMIN_PASSWORD) return sendJSON(res, 401, { error: 'Wrong password' });

    const store = loadStore();

    if (method === 'GET' && pathname === ADMIN_PATH + '/data') {
      // Enrich with names
      const votes = store.votes.map(v => ({
        ...v,
        candidateName: CANDIDATES_MAP[v.candidateId]?.name || 'Unknown'
      }));
      return sendJSON(res, 200, { votes });
    }

    if (method === 'POST' && pathname === ADMIN_PATH + '/delete-vote') {
      const body = await parseBody(req);
      store.votes = store.votes.filter(v => v.id !== body.id);
      saveStore(store);
      return sendJSON(res, 200, { message: 'Vote deleted' });
    }

    if (method === 'POST' && pathname === ADMIN_PATH + '/clear-votes') {
      store.votes = [];
      saveStore(store);
      return sendJSON(res, 200, { message: 'All votes cleared' });
    }

    return sendJSON(res, 404, { error: 'Not found' });
  }

  // PUBLIC API
  if (pathname.startsWith('/api/')) {
    try {
      if (method === 'POST' && pathname === '/api/vote') {
        const body = await parseBody(req);
        const { candidateId, category, voterGender } = body;
        const voterIP = getClientIP(req);

        if (!candidateId || !category || !voterGender) {
          return sendJSON(res, 400, { error: 'Missing required fields' });
        }
        if (!VALID_CATEGORIES.includes(category)) {
          return sendJSON(res, 400, { error: 'Invalid category' });
        }

        const cand = CANDIDATES_MAP[candidateId];
        if (!cand) return sendJSON(res, 404, { error: 'Candidate not found' });

        // Gender restriction
        if (voterGender === 'male' && cand.gender !== 'female') {
          return sendJSON(res, 403, { error: 'Boys can only vote for girls' });
        }
        if (voterGender === 'female' && cand.gender !== 'male') {
          return sendJSON(res, 403, { error: 'Girls can only vote for boys' });
        }

        const store = loadStore();
        if (store.votes.some(v => v.voterIP === voterIP && v.category === category)) {
          return sendJSON(res, 403, { error: 'You have already voted in this category' });
        }

        store.votes.push({
          id: Date.now() + Math.floor(Math.random() * 1000),
          candidateId,
          category,
          voterIP,
          voterGender,
          createdAt: new Date().toISOString()
        });
        saveStore(store);
        return sendJSON(res, 200, { success: true, message: 'Vote recorded successfully!' });
      }

      if (method === 'GET' && pathname === '/api/results') {
        const store = loadStore();
        const resultMap = {};
        store.votes.forEach(v => {
          const key = v.candidateId + '::' + v.category;
          if (!resultMap[key]) {
            const cand = CANDIDATES_MAP[v.candidateId];
            resultMap[key] = {
              name: cand ? cand.name : 'Unknown',
              gender: cand ? cand.gender : '',
              category: v.category,
              vote_count: 0
            };
          }
          resultMap[key].vote_count++;
        });
        const resultsArr = Object.values(resultMap).sort((a, b) => {
          if (a.category !== b.category) return a.category.localeCompare(b.category);
          return b.vote_count - a.vote_count;
        });
        return sendJSON(res, 200, resultsArr);
      }

      if (method === 'GET' && pathname === '/api/check-vote') {
        const category = parsed.query.category;
        if (!category) return sendJSON(res, 400, { error: 'Category required' });
        const store = loadStore();
        const hasVoted = store.votes.some(v => v.voterIP === getClientIP(req) && v.category === category);
        return sendJSON(res, 200, { hasVoted });
      }

      return sendJSON(res, 404, { error: 'API endpoint not found' });
    } catch (err) {
      console.error(err);
      return sendJSON(res, 500, { error: 'Server error' });
    }
  }

  serveStatic(req, res, pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('🎉 Farewell Vote server running on port ' + PORT);
  console.log('🔐 Admin panel: ' + ADMIN_PATH);
});
