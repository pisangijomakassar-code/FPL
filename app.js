// ============================================================
// GW Tracker — FPL Dashboard
// Uses official FPL API via CORS proxy
// ============================================================

// Uses own backend proxy at /api/fpl (Vercel serverless)
// No CORS issues, no rate limits, no third-party dependency

// Global state
const state = {
  teamId: null,
  currentGW: null,
  maxGW: null,
  bootstrap: null,
  entry: null,
  history: null,
  picks: null,
  liveData: null,
  leagues: [],
};

// ============================================================
// API Helpers
// ============================================================

async function fpl(path) {
  // Call our own serverless backend — no CORS issues
  const res = await fetch(`/api/fpl?path=${encodeURIComponent(path)}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `Server error ${res.status}`);
  }
  return res.json();
}

// ============================================================
// Main Loaders
// ============================================================

async function loadTeam() {
  const input = document.getElementById('team-id-input');
  const id = parseInt(input.value);
  if (!id || id < 1) {
    alert('Tolong masukkan Team ID yang valid (angka).');
    return;
  }

  state.teamId = id;
  showDashboard();
  showLoading();

  try {
    // Load bootstrap (cached) + entry + history in parallel
    const [bootstrap, entry, history] = await Promise.all([
      state.bootstrap || fpl('bootstrap-static/'),
      fpl(`entry/${id}/`),
      fpl(`entry/${id}/history/`),
    ]);

    state.bootstrap = bootstrap;
    state.entry = entry;
    state.history = history;

    // Determine current gameweek
    const currentEvent = bootstrap.events.find(e => e.is_current) ||
                         bootstrap.events.find(e => e.is_next) ||
                         bootstrap.events[bootstrap.events.length - 1];
    state.currentGW = currentEvent.id;
    state.maxGW = Math.min(
      bootstrap.events.find(e => e.is_current)?.id || bootstrap.events[bootstrap.events.length-1].id,
      entry.current_event || currentEvent.id
    );

    // Update GW pill
    document.getElementById('gw-pill').textContent = `GW ${state.currentGW}`;
    if (currentEvent.is_current && !currentEvent.finished) {
      document.getElementById('live-pill').style.display = 'inline-block';
    }

    await loadGameweek(state.maxGW);
    showContent();
  } catch (err) {
    console.error(err);
    showError(`Gagal memuat data tim. ${err.message}. Coba cek Team ID atau koneksi internet kamu.`);
  }
}

async function loadGameweek(gw) {
  state.currentGW = gw;
  document.getElementById('gw-num').textContent = gw;

  // Fetch picks + live in parallel
  const [picks, liveData] = await Promise.all([
    fpl(`entry/${state.teamId}/event/${gw}/picks/`),
    fpl(`event/${gw}/live/`),
  ]);

  state.picks = picks;
  state.liveData = liveData;

  // Render everything
  renderStats();
  renderSquad();
  renderTransfers();
  renderHistory();
  renderLeaguesList();

  // Update GW button states
  document.getElementById('gw-prev').disabled = gw <= 1;
  document.getElementById('gw-next').disabled = gw >= state.maxGW;
}

async function changeGW(delta) {
  const newGW = state.currentGW + delta;
  if (newGW < 1 || newGW > state.maxGW) return;
  showLoading();
  try {
    await loadGameweek(newGW);
    showContent();
  } catch (err) {
    showError(`Gagal memuat GW ${newGW}: ${err.message}`);
  }
}

// ============================================================
// Renderers
// ============================================================

function renderStats() {
  const { entry, history, picks, liveData, bootstrap, currentGW } = state;

  // GW points (live calculation)
  const livePts = calcLivePoints();
  const officialGwPts = picks.entry_history?.points || 0;
  const gwPts = (currentGW === entry.current_event && !bootstrap.events.find(e => e.id === currentGW).finished)
    ? livePts : officialGwPts;

  document.getElementById('stat-gw').innerHTML = `${gwPts}<span class="unit">pts</span>`;
  const avgGw = bootstrap.events.find(e => e.id === currentGW)?.average_entry_score || 0;
  const diff = gwPts - avgGw;
  document.getElementById('stat-gw-meta').innerHTML =
    `Avg ${avgGw} <span class="delta ${diff >= 0 ? 'up' : 'down'}">${diff >= 0 ? '+' : ''}${diff}</span>`;

  // Total points
  const total = (entry.summary_overall_points || 0);
  document.getElementById('stat-total').textContent = total.toLocaleString();
  const lastGwHist = history.current[history.current.length - 1];
  if (lastGwHist) {
    document.getElementById('stat-total-meta').textContent = `Best GW: ${Math.max(...history.current.map(g=>g.points))} pts`;
  }

  // Overall rank
  const rank = entry.summary_overall_rank;
  document.getElementById('stat-rank').textContent = rank ? formatRank(rank) : '—';
  const totalPlayers = bootstrap.total_players || 11000000;
  const pct = rank ? ((rank / totalPlayers) * 100).toFixed(2) : '—';
  document.getElementById('stat-rank-meta').textContent = `Top ${pct}%`;

  // Team value
  const tv = ((picks.entry_history?.value || 1000) / 10).toFixed(1);
  const bank = ((picks.entry_history?.bank || 0) / 10).toFixed(1);
  document.getElementById('stat-value').innerHTML = `£${tv}<span class="unit">m</span>`;
  document.getElementById('stat-value-meta').textContent = `Bank: £${bank}m`;

  // Header
  document.getElementById('team-name').textContent = entry.name;
  document.getElementById('manager-name').textContent =
    `${entry.player_first_name} ${entry.player_last_name} · ${entry.player_region_name || ''}`;
}

function calcLivePoints() {
  if (!state.picks || !state.liveData) return 0;
  let total = 0;
  state.picks.picks.forEach(pick => {
    if (pick.position > 11) return; // bench
    const live = state.liveData.elements.find(e => e.id === pick.element);
    const pts = live?.stats?.total_points || 0;
    total += pts * pick.multiplier;
  });
  // Subtract transfer cost
  total -= (state.picks.entry_history?.event_transfers_cost || 0);
  return total;
}

function getPlayer(id) {
  return state.bootstrap.elements.find(e => e.id === id);
}

function getTeam(teamId) {
  return state.bootstrap.teams.find(t => t.id === teamId);
}

function getLivePts(elementId) {
  const live = state.liveData.elements.find(e => e.id === elementId);
  return live?.stats?.total_points || 0;
}

function getMinutes(elementId) {
  const live = state.liveData.elements.find(e => e.id === elementId);
  return live?.stats?.minutes || 0;
}

function renderSquad() {
  const positions = { 1: [], 2: [], 3: [], 4: [] }; // GK, DEF, MID, FWD
  const bench = [];

  state.picks.picks.forEach(pick => {
    const player = getPlayer(pick.element);
    if (!player) return;
    const enriched = { ...player, ...pick, livePts: getLivePts(pick.element), minutes: getMinutes(pick.element) };
    if (pick.position <= 11) {
      positions[player.element_type].push(enriched);
    } else {
      bench.push(enriched);
    }
  });

  document.getElementById('pos-gk').innerHTML = positions[1].map(playerCardHTML).join('');
  document.getElementById('pos-def').innerHTML = positions[2].map(playerCardHTML).join('');
  document.getElementById('pos-mid').innerHTML = positions[3].map(playerCardHTML).join('');
  document.getElementById('pos-fwd').innerHTML = positions[4].map(playerCardHTML).join('');
  document.getElementById('pos-bench').innerHTML = bench.map(playerCardHTML).join('');

  // Squad meta
  const captain = state.picks.picks.find(p => p.is_captain);
  const vc = state.picks.picks.find(p => p.is_vice_captain);
  const capPlayer = captain ? getPlayer(captain.element) : null;
  const vcPlayer = vc ? getPlayer(vc.element) : null;
  document.getElementById('meta-cap').textContent = capPlayer ? `${capPlayer.web_name}` : '—';
  document.getElementById('meta-vc').textContent = vcPlayer ? `${vcPlayer.web_name}` : '—';
  const capPts = captain ? getLivePts(captain.element) * captain.multiplier : 0;
  document.getElementById('meta-cap-pts').textContent = `${capPts} pts`;
  document.getElementById('meta-chip').textContent = state.picks.active_chip ?
    chipName(state.picks.active_chip) : 'None';

  // GW summary
  const allPicks = state.picks.picks.filter(p => p.position <= 11);
  const played = allPicks.filter(p => getMinutes(p.element) > 0).length;
  const toplay = 11 - played;
  document.getElementById('meta-played').textContent = `${played}/11`;
  document.getElementById('meta-toplay').textContent = `${toplay}`;
  const benchPts = state.picks.picks.filter(p => p.position > 11).reduce((s, p) => s + getLivePts(p.element), 0);
  document.getElementById('meta-bench').textContent = `${benchPts} pts`;
  const cost = state.picks.entry_history?.event_transfers_cost || 0;
  document.getElementById('meta-cost').textContent = cost > 0 ? `-${cost} pts` : '0 pts';
}

function chipName(chip) {
  const map = { wildcard: 'Wildcard', '3xc': 'Triple Captain', bboost: 'Bench Boost', freehit: 'Free Hit' };
  return map[chip] || chip;
}

function playerCardHTML(p) {
  const team = getTeam(p.team);
  const pts = p.livePts;
  const played = p.minutes > 0;
  const isLive = false; // could enhance later
  const ptsClass = !played ? 'zero' : 'played';
  const cardClass = p.is_captain ? 'captain' : (p.is_vice_captain ? 'vc' : '');
  return `
    <div class="player-card ${cardClass}" title="${p.first_name} ${p.second_name} (${team?.short_name})">
      <div class="player-shirt">${team?.short_name || '—'}</div>
      <div class="player-name">${p.web_name}</div>
      <div class="player-pts ${ptsClass}">${pts * (p.multiplier || 1)}</div>
    </div>
  `;
}

function renderTransfers() {
  const players = state.bootstrap.elements;

  // In-form: highest 'form' score, played enough minutes
  const inForm = [...players]
    .filter(p => parseFloat(p.form) > 0 && p.minutes > 200 && p.status === 'a')
    .sort((a, b) => parseFloat(b.form) - parseFloat(a.form))
    .slice(0, 5);

  // Best value: points_per_million
  const value = [...players]
    .filter(p => p.minutes > 500 && p.status === 'a')
    .map(p => ({ ...p, ppm: p.total_points / (p.now_cost / 10) }))
    .sort((a, b) => b.ppm - a.ppm)
    .slice(0, 5);

  // Differentials: low ownership but good form
  const diff = [...players]
    .filter(p => parseFloat(p.selected_by_percent) < 5 && parseFloat(p.form) > 4 && p.status === 'a')
    .sort((a, b) => parseFloat(b.form) - parseFloat(a.form))
    .slice(0, 5);

  // Sell candidates from user's team
  const myPicks = state.picks.picks.map(p => p.element);
  const sell = players
    .filter(p => myPicks.includes(p.id))
    .map(p => ({ ...p, ppg: parseFloat(p.points_per_game) }))
    .filter(p => parseFloat(p.form) < 3 || (p.minutes > 200 && p.ppg < 3))
    .sort((a, b) => parseFloat(a.form) - parseFloat(b.form))
    .slice(0, 5);

  document.getElementById('rec-form').innerHTML = inForm.map(playerRecHTML).join('') ||
    '<p style="color:var(--text-3); font-size:13px; text-align:center; padding: 20px;">Tidak ada data</p>';
  document.getElementById('rec-value').innerHTML = value.map(p => playerRecHTML(p, 'value')).join('');
  document.getElementById('rec-diff').innerHTML = diff.map(p => playerRecHTML(p, 'diff')).join('') ||
    '<p style="color:var(--text-3); font-size:13px; text-align:center; padding: 20px;">Belum ada differential menonjol</p>';
  document.getElementById('rec-sell').innerHTML = sell.map(p => playerRecHTML(p, 'sell')).join('') ||
    '<p style="color:var(--text-3); font-size:13px; text-align:center; padding: 20px;">Semua pemain kamu performa bagus 🔥</p>';
}

function playerRecHTML(p, mode = 'form') {
  const team = getTeam(p.team);
  const initials = p.web_name.substring(0, 2).toUpperCase();
  const price = (p.now_cost / 10).toFixed(1);
  let primary, primaryLabel;
  if (mode === 'value') {
    primary = ((p.total_points / (p.now_cost / 10)).toFixed(1));
    primaryLabel = `${p.total_points} pts`;
  } else if (mode === 'diff') {
    primary = `${p.selected_by_percent}%`;
    primaryLabel = `Form ${p.form}`;
  } else if (mode === 'sell') {
    primary = p.form;
    primaryLabel = `£${price}m`;
  } else {
    primary = p.form;
    primaryLabel = `£${price}m`;
  }
  return `
    <div class="player-rec">
      <div class="pr-avatar">${initials}</div>
      <div class="pr-info">
        <div class="pr-name">${p.web_name}</div>
        <div class="pr-team">${team?.short_name || '—'} · ${posLabel(p.element_type)}</div>
      </div>
      <div class="pr-stat">
        <div class="pr-form">${primary}</div>
        <div class="pr-price">${primaryLabel}</div>
      </div>
    </div>
  `;
}

function posLabel(type) {
  return { 1: 'GK', 2: 'DEF', 3: 'MID', 4: 'FWD' }[type] || '';
}

function renderHistory() {
  const tbody = document.getElementById('history-body');
  const rows = [...state.history.current].reverse().map(g => {
    const event = state.bootstrap.events.find(e => e.id === g.event);
    const avg = event?.average_entry_score || 0;
    const diff = g.points - avg;
    return `
      <tr style="border-bottom: 1px solid var(--border);">
        <td style="padding: 12px; font-family: var(--mono); color: var(--text-2);">GW ${g.event}</td>
        <td style="padding: 12px; font-family: var(--mono); font-weight: 700; font-size: 15px;">
          ${g.points}
          <span class="delta ${diff >= 0 ? 'up' : 'down'}" style="margin-left: 6px;">
            ${diff >= 0 ? '+' : ''}${diff}
          </span>
        </td>
        <td style="padding: 12px; font-family: var(--mono); color: var(--text-3);">${avg}</td>
        <td style="padding: 12px; text-align: right; font-family: var(--mono);">${formatRank(g.overall_rank)}</td>
        <td style="padding: 12px; text-align: right; font-family: var(--mono); color: var(--text-2);">£${(g.value/10).toFixed(1)}m</td>
      </tr>
    `;
  }).join('');
  tbody.innerHTML = rows;
}

function renderLeaguesList() {
  const classic = state.entry.leagues?.classic || [];
  // Filter out global leagues (very large), keep mini-leagues
  const mini = classic.filter(l => l.league_type !== 's' || l.entry_rank < 1000000).slice(0, 10);

  const html = mini.map(l => `
    <div class="player-rec" style="cursor: pointer;" onclick="loadLeague(${l.id}, '${l.name.replace(/'/g, "\\'")}')">
      <div class="pr-avatar">${l.entry_rank || '?'}</div>
      <div class="pr-info">
        <div class="pr-name">${l.name}</div>
        <div class="pr-team">${l.entry_last_rank ? `Last GW: #${l.entry_last_rank}` : 'New entry'}</div>
      </div>
      <div class="pr-stat">
        <div class="pr-form">→</div>
      </div>
    </div>
  `).join('');

  document.getElementById('my-leagues').innerHTML = html ||
    '<p style="color:var(--text-3); font-size:13px;">Tidak ada mini-league.</p>';
}

async function loadLeague(leagueId, leagueName) {
  const detail = document.getElementById('league-detail');
  detail.innerHTML = '<div class="center-state"><div class="spinner"></div></div>';
  try {
    const data = await fpl(`leagues-classic/${leagueId}/standings/`);
    const standings = data.standings.results.slice(0, 25);
    detail.innerHTML = `
      <h3 style="font-family: var(--display); font-weight:700; font-size: 22px; margin: 32px 0 16px; letter-spacing:-0.01em;">
        ${data.league.name}
      </h3>
      <div class="league-table">
        <div class="league-row head">
          <div>Rank</div>
          <div>Manager / Team</div>
          <div style="text-align:right;">GW</div>
          <div style="text-align:right;">Total</div>
          <div style="text-align:right;">Movement</div>
        </div>
        ${standings.map(s => {
          const isYou = s.entry === state.teamId;
          const move = s.last_rank - s.rank;
          const moveClass = move > 0 ? 'mover-up' : (move < 0 ? 'mover-down' : 'mover-flat');
          const moveSym = move > 0 ? `▲ ${move}` : (move < 0 ? `▼ ${Math.abs(move)}` : '—');
          return `
            <div class="league-row ${isYou ? 'you' : ''}">
              <div class="rank-badge ${s.rank <= 3 ? 'top' : ''}">#${s.rank}</div>
              <div>
                <div style="font-weight:600;">${s.player_name}</div>
                <div style="font-size: 12px; color: var(--text-3); margin-top: 2px;">${s.entry_name}</div>
              </div>
              <div class="league-pts" style="color: var(--text-2);">${s.event_total}</div>
              <div class="league-pts">${s.total}</div>
              <div class="league-mover ${moveClass}">${moveSym}</div>
            </div>
          `;
        }).join('')}
      </div>
    `;
  } catch (err) {
    detail.innerHTML = `<div class="error-box">Gagal memuat league: ${err.message}</div>`;
  }
}

// ============================================================
// UI Helpers
// ============================================================

function formatRank(n) {
  if (!n) return '—';
  if (n >= 1e6) return (n / 1e6).toFixed(2) + 'M';
  if (n >= 1e3) return (n / 1e3).toFixed(0) + 'k';
  return n.toLocaleString();
}

function showDashboard() {
  document.getElementById('landing').classList.add('hidden');
  document.getElementById('dash').classList.add('active');
  document.getElementById('back-btn').style.display = 'inline-flex';
  window.scrollTo(0, 0);
}

function goHome() {
  document.getElementById('landing').classList.remove('hidden');
  document.getElementById('dash').classList.remove('active');
  document.getElementById('back-btn').style.display = 'none';
  document.getElementById('live-pill').style.display = 'none';
  document.getElementById('gw-pill').textContent = 'GW —';
  window.scrollTo(0, 0);
}

function showLoading() {
  document.getElementById('dash-loading').style.display = 'block';
  document.getElementById('dash-error').style.display = 'none';
  document.getElementById('dash-content').style.display = 'none';
}

function showContent() {
  document.getElementById('dash-loading').style.display = 'none';
  document.getElementById('dash-error').style.display = 'none';
  document.getElementById('dash-content').style.display = 'block';
}

function showError(msg) {
  document.getElementById('dash-loading').style.display = 'none';
  document.getElementById('dash-content').style.display = 'none';
  const el = document.getElementById('dash-error');
  el.style.display = 'block';
  el.innerHTML = `
    <div class="error-box">${msg}</div>
    <button class="ghost" onclick="goHome()">← Kembali ke Home</button>
  `;
}

function switchTab(tab) {
  document.querySelectorAll('.tab').forEach(t => t.classList.toggle('active', t.dataset.tab === tab));
  document.querySelectorAll('.tab-content').forEach(c => c.classList.toggle('active', c.id === `tab-${tab}`));
}

// Allow Enter key on input
document.addEventListener('DOMContentLoaded', () => {
  const input = document.getElementById('team-id-input');
  input.addEventListener('keypress', e => {
    if (e.key === 'Enter') loadTeam();
  });
});
