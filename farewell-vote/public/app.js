// State
let voterGender = null;
let selectedVotes = {}; // category -> candidateId

const CATEGORIES = {
  female: [
    { id: 'miss_farewell', title: 'Miss Farewell', emoji: '👑', desc: 'The queen of the farewell' },
    { id: 'mrs_farewell', title: 'Mrs Farewell', emoji: '💫', desc: 'Grace & elegance' }
  ],
  male: [
    { id: 'mr_farewell', title: 'Mr Farewell', emoji: '🎩', desc: 'The king of the night' },
    { id: 'best_gentleman', title: 'Best Gentleman', emoji: '✨', desc: 'Charm & class' }
  ]
};

// Page navigation
function showPage(pageId) {
  document.querySelectorAll('.page').forEach(p => p.classList.remove('active'));
  document.getElementById(pageId).classList.add('active');
  
  // Clear messages
  document.querySelectorAll('.message').forEach(m => {
    m.className = 'message';
    m.textContent = '';
  });
}

// Gender selection for nomination
function selectGender(btn, gender) {
  document.querySelectorAll('.gender-btn').forEach(b => b.classList.remove('active'));
  btn.classList.add('active');
  document.getElementById('gender').value = gender;
}

// Nominate form
document.getElementById('nominate-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const name = document.getElementById('name').value.trim();
  const gender = document.getElementById('gender').value;
  const msg = document.getElementById('nominate-message');
  const btn = e.target.querySelector('button[type="submit"]');
  
  if (!gender) {
    showMessage(msg, 'Please select your gender', 'error');
    return;
  }
  
  btn.disabled = true;
  btn.textContent = 'Submitting...';
  
  try {
    const res = await fetch('/api/nominate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name, gender })
    });
    
    const data = await res.json();
    
    if (res.ok) {
      showMessage(msg, data.message || 'Successfully nominated! 🎉', 'success');
      document.getElementById('nominate-form').reset();
      document.querySelectorAll('.gender-btn').forEach(b => b.classList.remove('active'));
      document.getElementById('gender').value = '';
    } else {
      showMessage(msg, data.error || 'Something went wrong', 'error');
    }
  } catch (err) {
    showMessage(msg, 'Network error. Please try again.', 'error');
  } finally {
    btn.disabled = false;
    btn.textContent = 'Submit Nomination';
  }
});

// Start voting
async function startVoting(gender) {
  voterGender = gender;
  selectedVotes = {};
  
  // Opposite gender candidates
  const targetGender = gender === 'male' ? 'female' : 'male';
  const categories = CATEGORIES[targetGender];
  
  document.getElementById('voting-title').textContent = 
    gender === 'male' ? 'Vote for the Girls 👩' : 'Vote for the Boys 👨';
  document.getElementById('voting-subtitle').textContent = 'One vote per category • Anonymous';
  
  const container = document.getElementById('categories-container');
  container.innerHTML = '<div class="loading">Loading candidates...</div>';
  
  showPage('voting');
  
  try {
    const res = await fetch(`/api/candidates?gender=${targetGender}`);
    const candidates = await res.json();
    
    if (!candidates.length) {
      container.innerHTML = `
        <div class="no-candidates">
          <p>No candidates yet in this category.</p>
          <p style="margin-top:8px;font-size:0.85rem;">Ask people to nominate themselves first!</p>
        </div>
      `;
      return;
    }
    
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
        let optionsHtml = candidates.map(c => `
          <label class="candidate-option" data-id="${c.id}" data-cat="${cat.id}">
            <input type="radio" name="${cat.id}" value="${c.id}">
            <span class="name">${escapeHtml(c.name)}</span>
          </label>
        `).join('');
        
        block.innerHTML = `
          <h3>${cat.emoji} ${cat.title}</h3>
          <p class="cat-desc">${cat.desc}</p>
          <div class="candidates-list">
            ${optionsHtml}
          </div>
          <button class="vote-btn" data-category="${cat.id}" disabled onclick="submitVote('${cat.id}')">
            Vote for ${cat.title}
          </button>
        `;
        
        // Add click handlers for selection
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
    container.innerHTML = `<div class="no-candidates">Failed to load candidates. Please try again.</div>`;
  }
}

// Submit a single category vote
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
      body: JSON.stringify({
        candidateId,
        category: categoryId,
        voterGender
      })
    });
    
    const data = await res.json();
    
    if (res.ok) {
      // Replace the block with success state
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

// Load results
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
    
    // Group by category
    const grouped = {};
    results.forEach(r => {
      if (!grouped[r.category]) grouped[r.category] = [];
      grouped[r.category].push(r);
    });
    
    const categoryMeta = {
      miss_farewell: { title: 'Miss Farewell', emoji: '👑' },
      mrs_farewell: { title: 'Mrs Farewell', emoji: '💫' },
      mr_farewell: { title: 'Mr Farewell', emoji: '🎩' },
      best_gentleman: { title: 'Best Gentleman', emoji: '✨' }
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
                  <div class="result-bar">
                    <div class="result-bar-fill" style="width:${pct}%"></div>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>
      `;
    });
    
    container.innerHTML = html || `<div class="no-candidates">No votes yet.</div>`;
    
  } catch (err) {
    container.innerHTML = `<div class="no-candidates">Failed to load results.</div>`;
  }
}

// Helpers
function showMessage(el, text, type) {
  el.textContent = text;
  el.className = `message ${type}`;
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// Auto-load results if on that page (for refresh)
document.addEventListener('DOMContentLoaded', () => {
  // nothing needed yet
});
