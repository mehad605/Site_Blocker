// Popup Script
(function () {
  'use strict';

  const api = typeof chrome !== 'undefined' ? chrome : (typeof browser !== 'undefined' ? browser : null);
  if (!api) return;

  // State
  let currentDomain = null;
  let activeProfileId = null;
  let focusEndTime = null;
  let timerInterval = null;
  let selectedProfileId = null;

  // Helpers
  async function sendMessage(message) {
    return new Promise((resolve) => {
      api.runtime.sendMessage(message, (response) => {
        if (api.runtime.lastError) resolve(null);
        else resolve(response);
      });
    });
  }

  function showMessage(text) {
    const el = document.getElementById('message');
    if (!el) return;
    el.textContent = text;
    el.classList.add('show');
    setTimeout(() => el.classList.remove('show'), 2000);
  }

  // Tab Switching
  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
      document.querySelectorAll('.tab-pane').forEach(p => p.classList.remove('active'));
      tab.classList.add('active');
      document.getElementById(tab.dataset.tab).classList.add('active');
    });
  });

  // Render Stats & Quick Block
  async function loadBlockTab() {
    const tabInfo = await sendMessage({ action: 'getCurrentTab' });
    const stats = await Promise.all([
      sendMessage({ action: 'getBlockedUrls' }),
      sendMessage({ action: 'getBlockedKeywords' })
    ]);

    currentDomain = tabInfo?.domain;
    const blockedUrls = stats[0]?.blockedUrls || [];
    const blockedKeywords = stats[1]?.blockedKeywords || [];

    const domainEl = document.getElementById('currentDomain');
    const blockBtn = document.getElementById('btnQuickBlock');
    const statSites = document.getElementById('statSites');
    const statKeywords = document.getElementById('statKeywords');

    statSites.textContent = blockedUrls.length;
    statKeywords.textContent = blockedKeywords.length;

    if (currentDomain && !currentDomain.startsWith('chrome') && !currentDomain.startsWith('about')) {
      domainEl.textContent = currentDomain;
      const isBlocked = blockedUrls.includes(currentDomain);
      blockBtn.disabled = isBlocked;
      blockBtn.textContent = isBlocked ? 'Site Already Blocked' : 'Block This Site';
      if (isBlocked) blockBtn.classList.add('already-blocked');
      else blockBtn.classList.remove('already-blocked');
    } else {
      domainEl.textContent = 'Cannot block this page';
      blockBtn.disabled = true;
      blockBtn.textContent = 'Block This Site';
    }
  }

  // Render Focus Profiles
  async function loadFocusTab() {
    const response = await sendMessage({ action: 'getProfiles' });
    const { profiles = [], activeProfileId: activeId, focusEndTime: endTime } = response || {};

    activeProfileId = activeId;
    focusEndTime = endTime;

    const activeArea = document.getElementById('activeFocusArea');
    const listArea = document.getElementById('profileListArea');
    const profileList = document.getElementById('profileList');
    const statusCard = document.getElementById('focusStatusCard');

    if (activeProfileId) {
      const profile = profiles.find(p => p.id === activeProfileId);
      activeArea.style.display = 'block';
      listArea.style.display = 'none';
      document.getElementById('activeProfileName').textContent = profile ? `FOCUS: ${profile.name}` : 'Focus Mode Active';

      const isAllow = profile?.mode === 'allow';
      statusCard.className = 'active-status' + (isAllow ? ' mode-allow' : '');

      startTimer();
    } else {
      activeArea.style.display = 'none';
      listArea.style.display = 'block';
      stopTimer();

      if (profiles.length === 0) {
        profileList.innerHTML = `<div style="padding: 20px; text-align: center; color: var(--text-muted); font-size: 12px;">No profiles found. Create one in Settings.</div>`;
      } else {
        profileList.innerHTML = '';
        profiles.forEach(p => {
          const item = document.createElement('div');
          const isAllow = p.mode === 'allow';
          item.className = `profile-item ${isAllow ? 'mode-allow' : ''}`;
          item.innerHTML = `
            <div class="profile-info">
              <span class="profile-name" style="${isAllow ? 'color: var(--green-primary)' : 'color: var(--red-primary)'}">${p.name}</span>
              <span class="profile-meta">${isAllow ? 'Whitelist' : 'Blacklist'} • ${p.items.length} items</span>
            </div>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width: 16px; height: 16px; color: var(--text-muted)"><polyline points="9 18 15 12 9 6"></polyline></svg>
          `;
          item.addEventListener('click', () => handleProfileClick(p));
          profileList.appendChild(item);
        });
      }
    }
  }

  function handleProfileClick(profile) {
    if (profile.duration > 0) {
      activateProfile(profile.id, profile.duration);
    } else {
      selectedProfileId = profile.id;
      document.getElementById('durationModal').classList.add('show');
    }
  }

  async function activateProfile(id, duration) {
    const response = await sendMessage({
      action: 'activateProfile',
      data: { id, duration }
    });

    if (response?.success) {
      document.getElementById('durationModal').classList.remove('show');
      document.getElementById('customDurationInput').value = '';
      showMessage('Focus Mode activated!');
      loadFocusTab();
    } else {
      showMessage('Failed to activate');
    }
  }

  async function addFocusTime() {
    const input = document.getElementById('addTimeInput');
    const mins = parseInt(input.value);

    if (isNaN(mins) || mins <= 0) {
      showMessage('Enter valid minutes');
      return;
    }

    const response = await sendMessage({
      action: 'addFocusTime',
      data: { minutes: mins }
    });

    if (response?.success) {
      input.value = '';
      focusEndTime = response.newEndTime;
      showMessage(`Added ${mins} minutes!`);
      updateTimerDisplay();
    } else {
      showMessage('Failed to add time');
    }
  }

  async function stopFocus() {
    const response = await sendMessage({ action: 'deactivateProfile' });
    if (response?.success) {
      showMessage('Focus Mode stopped');
      loadFocusTab();
    }
  }

  function startTimer() {
    if (timerInterval) clearInterval(timerInterval);
    updateTimerDisplay();
    timerInterval = setInterval(updateTimerDisplay, 1000);
  }

  function stopTimer() {
    if (timerInterval) clearInterval(timerInterval);
    timerInterval = null;
  }

  function updateTimerDisplay() {
    const timerEl = document.getElementById('focusTimer');
    if (!focusEndTime) {
      timerEl.textContent = 'Manual Stop';
      return;
    }

    const remaining = focusEndTime - Date.now();
    if (remaining <= 0) {
      timerEl.textContent = '00:00';
      stopTimer();
      loadFocusTab(); // Reload to show profiles again
      return;
    }

    const mins = Math.floor(remaining / 60000);
    const secs = Math.floor((remaining % 60000) / 1000);
    timerEl.textContent = `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  }

  // Quick Block
  async function quickBlock() {
    if (!currentDomain) return;
    const btn = document.getElementById('btnQuickBlock');
    btn.disabled = true;
    btn.innerHTML = `<div class="spinner"></div> Blocking...`;

    const response = await sendMessage({
      action: 'blockWebsite',
      data: { domain: currentDomain }
    });

    if (response?.success) {
      showMessage('Site blocked!');
      loadBlockTab();
    } else {
      showMessage('Failed to block');
      btn.disabled = false;
      btn.textContent = 'Block This Site';
    }
  }

  // Initialize
  async function init() {
    loadBlockTab();
    loadFocusTab();

    document.getElementById('btnQuickBlock')?.addEventListener('click', quickBlock);
    document.getElementById('btnAddFocusTime')?.addEventListener('click', addFocusTime);

    document.getElementById('btnSettings')?.addEventListener('click', (e) => {
      e.preventDefault();
      api.runtime.openOptionsPage();
    });

    // Create/Manage Profiles
    document.getElementById('btnCreateProfilePopup')?.addEventListener('click', () => {
      api.tabs.create({ url: api.runtime.getURL('src/options/options.html#focus') });
    });

    // Duration modal
    document.getElementById('btnCancelDuration')?.addEventListener('click', () => {
      document.getElementById('durationModal').classList.remove('show');
    });

    document.getElementById('btnActivateCustom')?.addEventListener('click', () => {
      const mins = parseInt(document.getElementById('customDurationInput').value);
      if (isNaN(mins) || mins <= 0) return showMessage('Enter valid minutes');
      activateProfile(selectedProfileId, mins);
    });

    document.querySelectorAll('.duration-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const mins = parseInt(btn.dataset.min);
        activateProfile(selectedProfileId, mins);
      });
    });
  }

  init();
})();
