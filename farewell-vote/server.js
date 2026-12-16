const http = require('http');
const fs = require('fs');
const path = require('path');
const url = require('url');

const PORT = process.env.PORT || 3000;
const DATA_FILE = path.join(__dirname, 'data', 'store.json');
const PUBLIC_DIR = path.join(__dirname, 'public');

// Ensure data dir
if (!fs.existsSync(path.join(__dirname, 'data'))) {
  fs.mkdirSync(path.join(__dirname, 'data'), { recursive: true });
}

function loadStore() {
  try {
    if (fs.existsSync(DATA_FILE)) {
      return JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'));
    }
  } catch (e) {}
  return { candidates: [], votes: [], nextId: 1 };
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
    'Access-Control-Allow-Headers': 'Content-Type'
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
  // Security: prevent path traversal
  if (!filePath.startsWith(PUBLIC_DIR)) {
    res.writeHead(403); res.end('Forbidden'); return;
  }
  
  const ext = path.extname(filePath).toLowerCase();
  const mime = {
    '.html': 'text/html',
    '.css': 'text/css',
    '.js': 'application/javascript',
    '.json': 'application/json',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon'
  };
  
  fs.readFile(filePath, (err, data) => {
    if (err) {
      res.writeHead(404); res.end('Not Found');
      return;
    }
    res.writeHead(200, { 'Content-Type': mime[ext] || 'application/octet-stream' });
    res.end(data);
  });
}

const server = http.createServer(async (req, res) => {
  const parsed = url.parse(req.url, true);
  const pathname = parsed.pathname;
  const method = req.method;

  // CORS preflight
  if (method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    res.end();
    return;
  }

  // API routes
  if (pathname.startsWith('/api/')) {
    try {
      // GET /api/candidates
      if (method === 'GET' && pathname === '/api/candidates') {
        const store = loadStore();
        let candidates = store.candidates;
        if (parsed.query.gender) {
          candidates = candidates.filter(c => c.gender === parsed.query.gender);
        }
        candidates = candidates
          .map(c => ({ id: c.id, name: c.name, gender: c.gender }))
          .sort((a, b) => a.name.localeCompare(b.name));
        return sendJSON(res, 200, candidates);
      }

      // POST /api/nominate
      if (method === 'POST' && pathname === '/api/nominate') {
        const body = await parseBody(req);
        const { name, gender } = body;
        
        if (!name || !name.trim()) return sendJSON(res, 400, { error: 'Full name is required' });
        if (!['male', 'female'].includes(gender)) return sendJSON(res, 400, { error: 'Gender must be male or female' });

        const store = loadStore();
        if (store.candidates.some(c => c.name.toLowerCase() === name.trim().toLowerCase())) {
          return sendJSON(res, 400, { error: 'This name is already nominated' });
        }

        const candidate = {
          id: store.nextId++,
          name: name.trim(),
          gender,
          createdAt: new Date().toISOString()
        };
        store.candidates.push(candidate);
        saveStore(store);
        return sendJSON(res, 200, { success: true, id: candidate.id, message: 'Successfully nominated!' });
      }

      // POST /api/vote
      if (method === 'POST' && pathname === '/api/vote') {
        const body = await parseBody(req);
        const { candidateId, category, voterGender } = body;
        const voterIP = getClientIP(req);

        if (!candidateId || !category || !voterGender) {
          return sendJSON(res, 400, { error: 'Missing required fields' });
        }

        const validCategories = ['miss_farewell', 'mrs_farewell', 'mr_farewell', 'best_gentleman'];
        if (!validCategories.includes(category)) {
          return sendJSON(res, 400, { error: 'Invalid category' });
        }

        const store = loadStore();
        const candidate = store.candidates.find(c => c.id === candidateId);
        if (!candidate) return sendJSON(res, 404, { error: 'Candidate not found' });

        if (voterGender === 'male' && candidate.gender !== 'female') {
          return sendJSON(res, 403, { error: 'Boys can only vote for girls' });
        }
        if (voterGender === 'female' && candidate.gender !== 'male') {
          return sendJSON(res, 403, { error: 'Girls can only vote for boys' });
        }

        if (store.votes.some(v => v.voterIP === voterIP && v.category === category)) {
          return sendJSON(res, 403, { error: 'You have already voted in this category' });
        }

        store.votes.push({
          id: store.votes.length + 1,
          candidateId,
          category,
          voterIP,
          voterGender,
          createdAt: new Date().toISOString()
        });
        saveStore(store);
        return sendJSON(res, 200, { success: true, message: 'Vote recorded successfully!' });
      }

      // GET /api/results
      if (method === 'GET' && pathname === '/api/results') {
        const store = loadStore();
        const resultMap = {};
        store.votes.forEach(v => {
          const key = v.candidateId + '::' + v.category;
          if (!resultMap[key]) {
            const cand = store.candidates.find(c => c.id === v.candidateId);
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

      // GET /api/check-vote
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

  // Static files
  serveStatic(req, res, pathname);
});

server.listen(PORT, '0.0.0.0', () => {
  console.log('🎉 Farewell Vote server running on http://0.0.0.0:' + PORT);
  console.log('   Open http://localhost:' + PORT + ' in your browser');
});
