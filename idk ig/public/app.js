// ============ CANDIDATES (Hardcoded) ============
const CANDIDATES = {
  female: [
    { id: 1, name: "Urishita" },
    { id: 2, name: "Suhani" },
    { id: 3, name: "Satnoor" },
    { id: 4, name: "Avika Goyal" },
    { id: 5, name: "Kashni" },
    { id: 6, name: "Harveen" },
    { id: 7, name: "Anshika" },
    { id: 8, name: "Falak Bansal" }
  ],
  male: [
    { id: 101, name: "Vansh Brar" },
    { id: 102, name: "Harjot Brar" },
    { id: 103, name: "Taksh Bansal" },
    { id: 104, name: "Vishwesh Singh" },
    { id: 105, name: "Aarav Batra" },
    { id: 106, name: "Raghav" },
    { id: 107, name: "Akambir" },
    { id: 108, name: "Chirag" },
    { id: 109, name: "Anirudh" },
    { id: 110, name: "Aditya Chugh" },
    { id: 111, name: "Gurnishan Brar" },
    { id: 112, name: "Arjun" },
    { id: 113, name: "Kunal Bansal" },
    { id: 114, name: "Aryan" },
    { id: 115, name: "Aarush Watts" },
    { id: 116, name: "Aarav Nagpal" },
    { id: 117, name: "Rhythm Kataria" },
    { id: 118, name: "Dashnoor" },
    { id: 119, name: "Narneer" },
    { id: 120, name: "Gurnoor Kamboj" }
  ]
};

// Categories
const CATEGORIES = {
  female: [ // Boys vote for these
    { id: 'ms_farewell', title: 'Ms Farewell', emoji: '👑', desc: 'The queen of the farewell' },
    { id: 'ms_beautiful', title: 'Ms Beautiful', emoji: '🌸', desc: 'Radiant beauty' },
    { id: 'mrs_confident', title: 'Mrs Confident', emoji: '💪', desc: 'Bold & fearless' },
    { id: 'ms_photogenic', title: 'Ms Photogenic', emoji: '📸', desc: 'Camera loves her' },
    { id: 'mrs_friendliest', title: 'Mrs Friendliest', emoji: '🤗', desc: 'Everyone\'s favourite' }
  ],
  male: [ // Girls vote for these
    { id: 'mr_farewell', title: 'Mr Farewell', emoji: '🎩', desc: 'The king of the night' },
    { id: 'mr_handsome', title: 'Mr Handsome', emoji: '😎', desc: 'Charming looks' },
    { id: 'mr_confident', title: 'Mr Confident', emoji: '🔥', desc: 'Bold & fearless' },
    { id: 'mr_photogenic', title: 'Mr Photogenic', emoji: '📷', desc: 'Camera loves him' },
    { id: 'mr_friendliest', title: 'Mr Friendliest', emoji: '🤝', desc: 'Everyone\'s favourite' }
  ]
};

let voterGender = null;
let selectedVotes = {};

function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  document.querySelectorAll('.message').forEach(m => {
    m.className = 'message';
    m.textContent = '';
  });
}

async function startVoting(gender) {
  voterGender = gender;
  selectedVotes = {};

  const targetGender = gender === 'male' ? 'female' : 'male';
  const categories = CATEGORIES[targetGender];
  const candidates = CANDIDATES[targetGender];

  document.getElementById('voting-title').textContent =
    gender === 'male' ? 'Vote for the Girls 👩' : 'Vote for the Boys 👨';
  document.getElementById('voting-subtitle').textContent = 'One vote per category • Anonymous';

  const container = document.getElementById('categories-container');
  container.innerHTML = '<div class="loading">Loading...</div>';
  showPage('voting');

  try {
    // Check which categories already voted
    const voteChecks = await Promise.all(
      categories.map(cat =>
        fetch(`/api/check-vote?category=${cat.id}`).then(r => r.json())
      )
    );

    container.innerHTML = '';

    categories.forEach((cat, idx) => {
      const alreadyVoted = voteChecks[idx].hasVoted;
      const block = document.createElement('div');
      block.className = 'category-block';
      block.id = `cat-${cat.id}`;

      if (alreadyVoted) {
        block.innerHTML = `
          <h3>${cat.emoji} ${cat.title}</h3>
          <p class="cat-desc">${cat.desc}</p>
          <div class="already-voted">✓ You already voted in this category</div>
        `;
      } else {
        const optionsHtml = candidates.map(c => `
          <label class="candidate-option" data-id="${c.id}" data-cat="${cat.id}">
            <input type="radio" name="${cat.id}" value="${c.id}">
            <span class="name">${escapeHtml(c.name)}</span>
          </label>
        `).join('');

        block.innerHTML = `
          <h3>${cat.emoji} ${cat.title}</h3>
          <p class="cat-desc">${cat.desc}</p>
          <div class="candidates-list">${optionsHtml}</div>
          <button class="vote-btn" data-category="${cat.id}" disabled onclick="submitVote('${cat.id}')">
            Vote for ${cat.title}
          </button>
        `;

        block.querySelectorAll('.candidate-option').forEach(opt => {
          opt.addEventListener('click', () => {
            block.querySelectorAll('.candidate-option').forEach(o => o.classList.remove('selected'));
            opt.classList.add('selected');
            opt.querySelector('input').checked = true;
            selectedVotes[cat.id] = parseInt(opt.dataset.id);
            block.querySelector('.vote-btn').disabled = false;
          });
        });
      }
      container.appendChild(block);
    });
  } catch (err) {
    container.innerHTML = `<div class="no-candidates">Failed to load. Please try again.</div>`;
  }
}

async function submitVote(categoryId) {
  const candidateId = selectedVotes[categoryId];
  if (!candidateId) return;

  const btn = document.querySelector(`.vote-btn[data-category="${categoryId}"]`);
  const msg = document.getElementById('vote-message');

  btn.disabled = true;
  btn.textContent = 'Submitting...';

  try {
    const res = await fetch('/api/vote', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ candidateId, category: categoryId, voterGender })
    });
    const data = await res.json();

    if (res.ok) {
      const block = document.getElementById(`cat-${categoryId}`);
      const cat = [...CATEGORIES.female, ...CATEGORIES.male].find(c => c.id === categoryId);
      block.innerHTML = `
        <h3>${cat.emoji} ${cat.title}</h3>
        <p class="cat-desc">${cat.desc}</p>
        <div class="already-voted">✓ Vote recorded! Thank you</div>
      `;
      showMessage(msg, 'Vote submitted successfully! 🎉', 'success');
    } else {
      showMessage(msg, data.error || 'Failed to vote', 'error');
      btn.disabled = false;
      btn.textContent = `Vote for ${categoryId.replace(/_/g, ' ')}`;
    }
  } catch (err) {
    showMessage(msg, 'Network error. Please try again.', 'error');
    btn.disabled = false;
  }
}

async function loadResults() {
  const container = document.getElementById('results-container');
  container.innerHTML = '<div class="loading">Loading results...</div>';

  try {
    const res = await fetch('/api/results');
    const results = await res.json();

    if (!results.length) {
      container.innerHTML = `<div class="no-candidates">No votes yet. Be the first!</div>`;
      return;
    }

    const grouped = {};
    results.forEach(r => {
      if (!grouped[r.category]) grouped[r.category] = [];
      grouped[r.category].push(r);
    });

    const categoryMeta = {
      ms_farewell: { title: 'Ms Farewell', emoji: '👑' },
      ms_beautiful: { title: 'Ms Beautiful', emoji: '🌸' },
      mrs_confident: { title: 'Mrs Confident', emoji: '💪' },
      ms_photogenic: { title: 'Ms Photogenic', emoji: '📸' },
      mrs_friendliest: { title: 'Mrs Friendliest', emoji: '🤗' },
      mr_farewell: { title: 'Mr Farewell', emoji: '🎩' },
      mr_handsome: { title: 'Mr Handsome', emoji: '😎' },
      mr_confident: { title: 'Mr Confident', emoji: '🔥' },
      mr_photogenic: { title: 'Mr Photogenic', emoji: '📷' },
      mr_friendliest: { title: 'Mr Friendliest', emoji: '🤝' }
    };

    let html = '';
    Object.keys(categoryMeta).forEach(catId => {
      const items = grouped[catId];
      if (!items || !items.length) return;
      const maxVotes = Math.max(...items.map(i => i.vote_count));
      const meta = categoryMeta[catId];

      html += `
        <div class="result-category">
          <h3>${meta.emoji} ${meta.title}</h3>
          ${items.map((item, idx) => {
            const rankClass = idx === 0 ? 'gold' : idx === 1 ? 'silver' : idx === 2 ? 'bronze' : '';
            const pct = maxVotes > 0 ? (item.vote_count / maxVotes) * 100 : 0;
            return `
              <div class="result-row">
                <span class="result-rank ${rankClass}">#${idx + 1}</span>
                <div style="flex:1">
                  <div style="display:flex;justify-content:space-between;align-items:center">
                    <span class="result-name">${escapeHtml(item.name)}</span>
                    <span class="result-votes">${item.vote_count}</span>
                  </div>
                  <div class="result-bar"><div class="result-bar-fill" style="width:${pct}%"></div></div>
                </div>
              </div>`;
          }).join('')}
        </div>`;
    });

    container.innerHTML = html || `<div class="no-candidates">No votes yet.</div>`;
  } catch (err) {
    container.innerHTML = `<div class="no-candidates">Failed to load results.</div>`;
  }
}

function showMessage(el, text, type) {
  el.textContent = text;
  el.className = `message ${type}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}
