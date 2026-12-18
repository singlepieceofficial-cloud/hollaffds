let pendingGender = null;
const selectedVotes = {}; // categoryId -> candidateId

/* ---------- helpers ---------- */
function esc(s) { const d = document.createElement('div'); d.textContent = s; return d.innerHTML; }
function showMessage(el, text, type) { el.textContent = text; el.className = 'message ' + (type || ''); }
async function api(url, opts) {
  const r = await fetch(url, opts);
  let data = {};
  try { data = await r.json(); } catch (e) {}
  return { ok: r.ok, status: r.status, data };
}
function showPage(id) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(id).classList.add('active');
  document.querySelectorAll('.message').forEach(m => { m.className = 'message'; m.textContent = ''; });
  window.scrollTo(0, 0);
}

/* ---------- enter the voting room ---------- */
async function enterVoting() {
  showPage('voting');
  document.getElementById('categories-container').innerHTML = '<div class="loading">Loading...</div>';
  try {
    const { data } = await api('/api/ballot');
    if (!data.gender) { cancelGender(); showPage('gender'); return; }
    renderBallot(data);
  } catch (e) {
    document.getElementById('categories-container').innerHTML = '<div class="no-candidates">Could not load. Please try again.</div>';
  }
}

/* ---------- gender (locked once confirmed) ---------- */
function pickGender(g) {
  pendingGender = g;
  document.querySelectorAll('.gender-big-btn').forEach((b, i) => b.classList.toggle('sel', (i === 0 && g === 'female') || (i === 1 && g === 'male')));
  document.getElementById('gender-confirm-text').textContent =
    g === 'female' ? "You're a girl, and you'll vote for the boys (plus the shared categories)." : "You're a boy, and you'll vote for the girls (plus the shared categories).";
  document.getElementById('gender-confirm').hidden = false;
}
function cancelGender() {
  pendingGender = null;
  document.getElementById('gender-confirm').hidden = true;
  document.querySelectorAll('.gender-big-btn').forEach(b => b.classList.remove('sel'));
}
async function confirmGender() {
  if (!pendingGender) return;
  const btn = document.getElementById('confirm-yes');
  const msg = document.getElementById('gender-message');
  btn.disabled = true;
  try {
    const { ok, status, data } = await api('/api/gender', {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ gender: pendingGender })
    });
    if (ok || status === 403) { enterVoting(); return; } // 403 = already locked, just load the ballot
    showMessage(msg, data.error || 'Something went wrong', 'error');
  } catch (e) {
    showMessage(msg, 'Network error. Please try again.', 'error');
  } finally { btn.disabled = false; }
}

/* ---------- ballot ---------- */
function renderBallot(ballot) {
  const isBoy = ballot.gender === 'male';
  document.getElementById('voting-title').textContent = 'Cast Your Votes';
  document.getElementById('voting-subtitle').innerHTML =
    'Choose one nominee per category<br><span class="locked-pill">Voting as a ' + (isBoy ? '👨 Boy' : '👩 Girl') + '</span>';
  const container = document.getElementById('categories-container');
  container.innerHTML = '';

  ballot.categories.forEach(cat => {
    const block = document.createElement('div');
    block.className = 'category-block';
    block.id = 'cat-' + cat.id;
    if (cat.voted) {
      block.innerHTML = `<h3>${cat.emoji} ${esc(cat.title)}</h3><p class="cat-desc">${esc(cat.desc)}</p>
        <div class="already-voted">✓ Your vote is in</div>`;
    } else {
      block.innerHTML = `<h3>${cat.emoji} ${esc(cat.title)}</h3><p class="cat-desc">${esc(cat.desc)}</p>
        <div class="candidates-list">${cat.candidates.map(c => `
          <label class="candidate-option" data-id="${c.id}"><input type="radio" name="${cat.id}" value="${c.id}"><span>${esc(c.name)}</span></label>`).join('')}
        </div>
        <button class="vote-btn" disabled>Vote for ${esc(cat.title)}</button>`;
      const btn = block.querySelector('.vote-btn');
      block.querySelectorAll('.candidate-option').forEach(opt => {
        opt.addEventListener('click', () => {
          block.querySelectorAll('.candidate-option').forEach(o => o.classList.remove('selected'));
          opt.classList.add('selected');
          selectedVotes[cat.id] = Number(opt.dataset.id);
          btn.disabled = false;
        });
      });
      btn.addEventListener('click', () => submitVote(cat, block, btn));
    }
    container.appendChild(block);
  });
}

async function submitVote(cat, block, btn) {
  const candidateId = selectedVotes[cat.id];
  if (!candidateId) return;
  const msg = document.getElementById('vote-message');
  btn.disabled = true;
  btn.textContent = 'Submitting...';
  try {
    const { ok, data } = await api('/api/vote', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidateId, category: cat.id })
    });
    if (ok) {
      block.innerHTML = `<h3>${cat.emoji} ${esc(cat.title)}</h3><p class="cat-desc">${esc(cat.desc)}</p>
        <div class="already-voted">✓ Vote recorded, thank you!</div>`;
      showMessage(msg, 'Vote submitted 🎉', 'success');
    } else {
      showMessage(msg, data.error || 'Failed to vote', 'error');
      btn.disabled = false;
      btn.textContent = 'Vote for ' + cat.title;
    }
  } catch (e) {
    showMessage(msg, 'Network error. Please try again.', 'error');
    btn.disabled = false;
    btn.textContent = 'Vote for ' + cat.title;
  }
}

/* ---------- results ---------- */
function openResults() { showPage('results'); loadResults(); }

async function loadResults() {
  const container = document.getElementById('results-container');
  container.innerHTML = '<div class="loading">Loading results...</div>';
  try {
    const { data } = await api('/api/results');
    if (!data.totalVotes) { container.innerHTML = '<div class="no-candidates">No votes yet. Be the first!</div>'; return; }
    container.innerHTML = data.categories.map(cat => {
      if (!cat.items.length) {
        return `<div class="result-category"><h3>${cat.emoji} ${esc(cat.title)}</h3><div class="no-votes">No votes yet</div></div>`;
      }
      const max = Math.max(...cat.items.map(i => i.votes));
      return `<div class="result-category"><h3>${cat.emoji} ${esc(cat.title)}</h3>
        ${cat.items.map((it, idx) => `
          <div class="result-row">
            <span class="result-rank ${['gold', 'silver', 'bronze'][idx] || ''}">#${idx + 1}</span>
            <div style="flex:1">
              <div style="display:flex;justify-content:space-between;align-items:center">
                <span class="result-name">${esc(it.name)}</span><span class="result-votes">${it.votes}</span>
              </div>
              <div class="result-bar"><div class="result-bar-fill" style="width:${(it.votes / max) * 100}%"></div></div>
            </div>
          </div>`).join('')}
      </div>`;
    }).join('');
  } catch (e) {
    container.innerHTML = '<div class="no-candidates">Failed to load results.</div>';
  }
}
