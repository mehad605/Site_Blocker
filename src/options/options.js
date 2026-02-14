// Options Page Script
(function () {
  'use strict';

  const api = typeof chrome !== 'undefined' ? chrome : (typeof browser !== 'undefined' ? browser : null);
  if (!api) return;

  // State
  let hasPassword = false;
  let modalAction = null;
  let editingProfileId = null;

  // Send message to background with error handling
  async function sendMessage(message) {
    try {
      return await new Promise((resolve, reject) => {
        api.runtime.sendMessage(message, (response) => {
          if (api.runtime.lastError) {
            reject(new Error(api.runtime.lastError.message));
          } else {
            resolve(response);
          }
        });
      });
    } catch (e) {
      console.error('SendMessage error:', e);
      return null;
    }
  }

  // Password strength check - Relaxed as per user request
  function isStrongPassword(password) {
    return password && password.length >= 4;
  }

  // Show toast
  function showToast(message, type = 'info') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    toast.textContent = message;
    toast.className = 'toast show ' + type;
    setTimeout(() => {
      toast.classList.remove('show');
    }, 3000);
  }

  // Tab switching
  function switchTab(tabId) {
    document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
    document.querySelectorAll('.tab-content').forEach(c => c.classList.remove('active'));

    const tab = document.querySelector(`.tab[data-tab="${tabId}"]`);
    const content = document.getElementById(tabId);

    if (tab && content) {
      tab.classList.add('active');
      content.classList.add('active');
    }
  }

  document.querySelectorAll('.tab').forEach(tab => {
    tab.addEventListener('click', () => {
      switchTab(tab.dataset.tab);
      window.location.hash = tab.dataset.tab;
    });
  });

  // ============ Websites ============

  async function loadWebsites() {
    const response = await sendMessage({ action: 'getBlockedUrls' });
    const websites = response?.blockedUrls || [];

    const list = document.getElementById('websiteList');
    const count = document.getElementById('websiteCount');

    count.textContent = `${websites.length} site${websites.length !== 1 ? 's' : ''}`;

    if (websites.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="12" cy="12" r="10"></circle>
            <line x1="4.93" y1="4.93" x2="19.07" y2="19.07"></line>
          </svg>
          <p>No websites blocked yet</p>
        </div>
      `;
      return;
    }

    list.innerHTML = '';
    websites.forEach(site => {
      const item = document.createElement('div');
      item.className = 'list-item';
      item.innerHTML = `
        <span class="list-item-text">${site}</span>
        <button class="list-item-btn" title="Remove">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      `;
      item.querySelector('button').addEventListener('click', () => removeWebsite(site));
      list.appendChild(item);
    });
  }

  async function addWebsite() {
    const input = document.getElementById('websiteInput');
    const inputValue = input.value.trim();

    if (!inputValue) {
      showToast('Please enter a website', 'error');
      return;
    }

    const rawItems = inputValue.split(',').map(item => item.trim()).filter(item => item.length > 0);
    const validDomains = [];

    for (let domain of rawItems) {
      // Clean up domain
      try {
        if (!domain.startsWith('http://') && !domain.startsWith('https://')) {
          domain = 'https://' + domain;
        }
        const url = new URL(domain);
        const cleanedDomain = url.hostname.replace(/^www\./, '');
        if (cleanedDomain) {
          validDomains.push(cleanedDomain);
        }
      } catch {
        // Skip invalid formats in bulk, but if it's only one, show error
        if (rawItems.length === 1) {
          showToast('Invalid website format', 'error');
          return;
        }
      }
    }

    if (validDomains.length === 0) {
      if (rawItems.length > 0) showToast('No valid websites found', 'error');
      return;
    }

    const response = await sendMessage({
      action: 'blockWebsite',
      data: { domains: validDomains }
    });

    if (response?.success) {
      input.value = '';
      const count = validDomains.length;
      showToast(count > 1 ? `${count} websites blocked successfully` : 'Website blocked successfully', 'success');
      loadWebsites();
    } else {
      showToast('Failed to block website(s)', 'error');
    }
  }

  async function removeWebsite(domain) {
    if (hasPassword) {
      modalAction = { type: 'website', domain };
      openModal();
    } else {
      const response = await sendMessage({
        action: 'unblockWebsite',
        data: { domain }
      });

      if (response?.success) {
        showToast('Website unblocked', 'success');
        loadWebsites();
      } else {
        showToast(response?.error || 'Failed to unblock', 'error');
      }
    }
  }

  // ============ Keywords ============

  async function loadKeywords() {
    const response = await sendMessage({ action: 'getBlockedKeywords' });
    const keywords = response?.blockedKeywords || [];

    const list = document.getElementById('keywordList');
    const count = document.getElementById('keywordCount');

    count.textContent = `${keywords.length} keyword${keywords.length !== 1 ? 's' : ''}`;

    if (keywords.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <circle cx="11" cy="11" r="8"></circle>
            <line x1="21" y1="21" x2="16.65" y2="16.65"></line>
          </svg>
          <p>No keywords blocked yet</p>
        </div>
      `;
      return;
    }

    list.innerHTML = '';
    keywords.forEach(keyword => {
      const item = document.createElement('div');
      item.className = 'list-item';
      item.innerHTML = `
        <span class="list-item-text">${keyword}</span>
        <button class="list-item-btn" title="Remove">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <polyline points="3 6 5 6 21 6"></polyline>
            <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
          </svg>
        </button>
      `;
      item.querySelector('button').addEventListener('click', () => removeKeyword(keyword));
      list.appendChild(item);
    });
  }

  async function addKeyword() {
    const input = document.getElementById('keywordInput');
    const inputValue = input.value.trim();

    if (!inputValue) {
      showToast('Please enter a keyword', 'error');
      return;
    }

    const keywords = inputValue.split(',')
      .map(k => k.trim().toLowerCase())
      .filter(k => k.length >= 2);

    if (keywords.length === 0) {
      showToast('Keywords must be at least 2 characters', 'error');
      return;
    }

    const response = await sendMessage({
      action: 'addKeyword',
      data: { keywords }
    });

    if (response?.success) {
      input.value = '';
      const count = keywords.length;
      showToast(count > 1 ? `${count} keywords added successfully` : 'Keyword added successfully', 'success');
      loadKeywords();
    } else {
      showToast('Failed to add keyword(s)', 'error');
    }
  }

  async function removeKeyword(keyword) {
    if (hasPassword) {
      modalAction = { type: 'keyword', keyword };
      openModal();
    } else {
      const response = await sendMessage({
        action: 'removeKeyword',
        data: { keyword }
      });

      if (response?.success) {
        showToast('Keyword removed', 'success');
        loadKeywords();
      } else {
        showToast(response?.error || 'Failed to remove', 'error');
      }
    }
  }

  // ============ Focus Mode ============

  async function loadProfiles() {
    const response = await sendMessage({ action: 'getProfiles' });
    const profiles = response?.profiles || [];
    const list = document.getElementById('profileList');

    if (profiles.length === 0) {
      list.innerHTML = `
        <div class="empty-state">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2v20M2 12h20"/></svg>
          <p>No focus profiles created yet</p>
        </div>
      `;
      return;
    }

    list.innerHTML = '';
    profiles.forEach(profile => {
      const item = document.createElement('div');
      item.className = 'list-item';
      const isAllow = profile.mode === 'allow';
      const colorClass = isAllow ? 'color: #166534;' : 'color: #991b1b;';
      const bgClass = isAllow ? 'background: #f0fdf4;' : 'background: #fef2f2;';

      item.style = `${bgClass} border: 1px solid ${isAllow ? '#bbf7d0' : '#fecaca'}; margin-bottom: 8px;`;

      item.innerHTML = `
        <div style="display: flex; flex-direction: column;">
          <span style="font-weight: 600; ${colorClass}">${profile.name}</span>
          <span style="font-size: 11px; color: var(--text-muted);">${isAllow ? 'Whitelist' : 'Blacklist'} • ${profile.items.length} items • ${profile.duration > 0 ? profile.duration + 'm' : 'Ask'}</span>
        </div>
        <div style="display: flex; gap: 4px;">
          <button class="list-item-btn btn-edit" title="Edit">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/></svg>
          </button>
          <button class="list-item-btn btn-delete" title="Delete">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path></svg>
          </button>
        </div>
      `;

      item.querySelector('.btn-edit').addEventListener('click', () => editProfile(profile));
      item.querySelector('.btn-delete').addEventListener('click', () => deleteProfile(profile.id));
      list.appendChild(item);
    });
  }

  function editProfile(profile) {
    editingProfileId = profile.id;
    document.getElementById('editorTitle').textContent = 'Edit Profile';
    document.getElementById('profileName').value = profile.name;
    document.querySelector(`input[name="profileMode"][value="${profile.mode}"]`).checked = true;
    document.getElementById('profileItems').value = profile.items.join('\n');
    document.getElementById('profileDuration').value = profile.duration;
    document.getElementById('profileEditor').style.display = 'block';

    // Switch hint text
    updateModeHint();
  }

  function updateModeHint() {
    const mode = document.querySelector('input[name="profileMode"]:checked').value;
    document.getElementById('modeHint').textContent = mode === 'allow'
      ? 'Whitelist Mode: Specify exactly which URLs are allowed. Everything else will be blocked.'
      : 'Blacklist Mode: Specify specific URLs and keywords to block.';
  }

  async function saveProfile() {
    const name = document.getElementById('profileName').value.trim();
    if (!name) return showToast('Please enter a profile name', 'error');

    const mode = document.querySelector('input[name="profileMode"]:checked').value;
    const itemsText = document.getElementById('profileItems').value.trim();
    const items = itemsText.split('\n').map(i => i.trim()).filter(i => i.length > 0);
    const duration = parseInt(document.getElementById('profileDuration').value) || 0;

    const profile = {
      id: editingProfileId || Date.now().toString(),
      name,
      mode,
      items,
      duration
    };

    const response = await sendMessage({ action: 'saveProfile', data: profile });
    if (response?.success) {
      showToast('Profile saved successfully', 'success');
      cancelProfileEdit();
      loadProfiles();
    } else {
      showToast('Failed to save profile', 'error');
    }
  }

  function cancelProfileEdit() {
    editingProfileId = null;
    document.getElementById('profileEditor').style.display = 'none';
    document.getElementById('profileName').value = '';
    document.getElementById('profileItems').value = '';
    document.getElementById('profileDuration').value = '0';
  }

  async function deleteProfile(id) {
    if (hasPassword) {
      modalAction = { type: 'deleteProfile', profileId: id };
      openModal();
    } else {
      const response = await sendMessage({ action: 'deleteProfile', data: { id } });
      if (response?.success) {
        showToast('Profile deleted', 'success');
        loadProfiles();
      }
    }
  }

  // ============ Import/Export ============

  async function exportData() {
    const response = await sendMessage({ action: 'exportData' });
    if (response) {
      const blob = new Blob([JSON.stringify(response, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `blocker-backup-${new Date().toISOString().split('T')[0]}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      showToast('Data exported successfully', 'success');
    }
  }

  async function importData(event) {
    const file = event.target.files[0];
    if (!file) return;
    try {
      const text = await file.text();
      const data = JSON.parse(text);

      // Basic validation
      if (!data || typeof data !== 'object') throw new Error('Invalid backup file');

      const response = await sendMessage({ action: 'importData', data });
      if (response?.success) {
        showToast('Data imported successfully', 'success');
        // Reload everything
        await loadWebsites();
        await loadKeywords();
        await loadProfiles();
        await loadPasswordStatus();
      } else {
        showToast('Failed to import data', 'error');
      }
    } catch (e) {
      console.error('Import error:', e);
      showToast('Invalid backup file format', 'error');
    }
    event.target.value = '';
  }

  // ============ Password ============

  async function loadPasswordStatus() {
    const response = await sendMessage({ action: 'hasPassword' });
    hasPassword = response?.hasPassword || false;
    const dot = document.getElementById('passwordDot');
    const text = document.getElementById('passwordStatusText');
    const form = document.getElementById('passwordForm');

    dot.className = 'status-dot ' + (hasPassword ? 'active' : 'inactive');
    text.textContent = hasPassword ? 'Password protection enabled' : 'No password set';

    if (hasPassword) {
      form.innerHTML = `
        <div style="margin-bottom: 16px;">
          <input type="password" class="input" id="currentPassword" placeholder="Current password" style="width: 100%; margin-bottom: 12px;">
          <input type="password" class="input" id="newPassword" placeholder="New password (leave blank to remove)" style="width: 100%;">
          <p style="font-size: 11px; color: var(--text-muted); margin-top: 8px;">Minimum 4 characters.</p>
        </div>
        <div class="actions">
          <button class="btn btn-primary" id="btnUpdatePassword">Update Password</button>
          <button class="btn btn-danger" id="btnRemovePassword" style="margin-left: 8px;">Remove Password</button>
        </div>
      `;
      document.getElementById('btnUpdatePassword').addEventListener('click', updatePassword);
      document.getElementById('btnRemovePassword').addEventListener('click', removePassword);
    } else {
      form.innerHTML = `
        <div style="margin-bottom: 16px;">
          <input type="password" class="input" id="setPassword" placeholder="Enter new password" style="width: 100%; margin-bottom: 12px;">
          <input type="password" class="input" id="confirmPassword" placeholder="Confirm password" style="width: 100%;">
          <p style="font-size: 11px; color: var(--text-muted); margin-top: 8px;">Minimum 4 characters.</p>
        </div>
        <button class="btn btn-primary" id="btnSetNewPassword">Set Password</button>
      `;
      document.getElementById('btnSetNewPassword').addEventListener('click', setNewPassword);
    }
  }

  async function setNewPassword() {
    const password = document.getElementById('setPassword').value;
    const confirm = document.getElementById('confirmPassword').value;
    if (!password) return showToast('Please enter a password', 'error');
    if (!isStrongPassword(password)) return showToast('Password is too short (min 4 chars)', 'error');
    if (password !== confirm) return showToast('Passwords do not match', 'error');
    const response = await sendMessage({ action: 'setPassword', data: { password } });
    if (response?.success) {
      showToast('Password set successfully', 'success');
      loadPasswordStatus();
    }
  }

  async function updatePassword() {
    const current = document.getElementById('currentPassword').value;
    const newPass = document.getElementById('newPassword').value;
    if (!current) return showToast('Please enter current password', 'error');
    const verify = await sendMessage({ action: 'verifyPassword', data: { password: current } });
    if (!verify?.valid) return showToast('Current password incorrect', 'error');
    if (newPass) {
      if (!isStrongPassword(newPass)) return showToast('New password too short', 'error');
      await sendMessage({ action: 'setPassword', data: { password: newPass } });
    } else {
      await removePasswordWithCurrent(current);
    }
    loadPasswordStatus();
  }

  async function removePassword() {
    const current = document.getElementById('currentPassword').value;
    if (!current) return showToast('Please enter current password', 'error');
    await removePasswordWithCurrent(current);
  }

  async function removePasswordWithCurrent(current) {
    const response = await sendMessage({ action: 'removePassword', data: { currentPassword: current } });
    if (response?.success) {
      showToast('Password removed', 'success');
      loadPasswordStatus();
    } else {
      showToast(response?.error || 'Failed to remove', 'error');
    }
  }

  // ============ Modal ============

  function openModal() {
    document.getElementById('passwordModal').classList.add('show');
    document.getElementById('modalPassword').value = '';
    document.getElementById('modalPassword').focus();
  }

  function closeModal() {
    document.getElementById('passwordModal').classList.remove('show');
    modalAction = null;
  }

  async function confirmModal() {
    const password = document.getElementById('modalPassword').value;
    const verify = await sendMessage({ action: 'verifyPassword', data: { password } });
    if (!verify?.valid) return showToast('Incorrect password', 'error');

    if (modalAction?.type === 'website') {
      await sendMessage({ action: 'unblockWebsite', data: { domain: modalAction.domain, password } });
      loadWebsites();
    } else if (modalAction?.type === 'keyword') {
      await sendMessage({ action: 'removeKeyword', data: { keyword: modalAction.keyword, password } });
      loadKeywords();
    } else if (modalAction?.type === 'deleteProfile') {
      await sendMessage({ action: 'deleteProfile', data: { id: modalAction.profileId, password } });
      loadProfiles();
    }
    closeModal();
  }

  // ============ Event Listeners ============

  document.getElementById('websiteInput').addEventListener('keypress', (e) => e.key === 'Enter' && addWebsite());
  document.getElementById('keywordInput').addEventListener('keypress', (e) => e.key === 'Enter' && addKeyword());
  document.getElementById('modalPassword').addEventListener('keypress', (e) => e.key === 'Enter' && confirmModal());
  document.getElementById('passwordModal').addEventListener('click', (e) => e.target.id === 'passwordModal' && closeModal());

  // ============ Initialize ============

  async function init() {
    // Buttons
    document.getElementById('btnAddWebsite')?.addEventListener('click', addWebsite);
    document.getElementById('btnAddKeyword')?.addEventListener('click', addKeyword);
    document.getElementById('btnExport')?.addEventListener('click', exportData);
    document.getElementById('btnImport')?.addEventListener('click', () => document.getElementById('importFile').click());
    document.getElementById('importFile')?.addEventListener('change', importData);

    // Focus Mode
    document.getElementById('btnCreateProfile')?.addEventListener('click', () => {
      editingProfileId = null;
      document.getElementById('editorTitle').textContent = 'Create Profile';
      document.getElementById('profileName').value = '';
      document.getElementById('profileItems').value = '';
      document.getElementById('profileDuration').value = '0';
      document.getElementById('profileEditor').style.display = 'block';
    });
    document.getElementById('btnCancelProfile')?.addEventListener('click', cancelProfileEdit);
    document.getElementById('btnSaveProfile')?.addEventListener('click', saveProfile);
    document.querySelectorAll('input[name="profileMode"]').forEach(r => r.addEventListener('change', updateModeHint));

    await loadWebsites();
    await loadKeywords();
    await loadProfiles();
    await loadPasswordStatus();

    // Check for hash to switch tab
    const hash = window.location.hash.substring(1);
    if (hash) {
      switchTab(hash);
    }
  }

  init();
})();
