// Background Script - Core blocking logic
import { storage, tabs, runtime, declarativeNetRequest, webRequest, isChrome, isFirefox } from '../utils/browser.js';

// Rule ID counter for declarativeNetRequest
let ruleIdCounter = 1000;

// Blocked page URL
const BLOCKED_PAGE = runtime.getURL('src/blocked/blocked.html');

// ============ Utility Functions ============

// Extract root domain from any URL
function extractDomain(url) {
  try {
    const urlObj = new URL(url);
    let hostname = urlObj.hostname.toLowerCase();
    // Remove www. prefix
    if (hostname.startsWith('www.')) {
      hostname = hostname.slice(4);
    }
    return hostname;
  } catch {
    return null;
  }
}

// Generate unique rule ID
function generateRuleId() {
  const nextId = ruleIdCounter;
  ruleIdCounter += 2; // Each block uses 2 IDs
  return nextId;
}

// Hash password using SHA-256
async function hashPassword(password) {
  const encoder = new TextEncoder();
  const data = encoder.encode(password);
  const hashBuffer = await crypto.subtle.digest('SHA-256', data);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
}

// ============ Blocking Functions ============

// Block a website using declarativeNetRequest
async function blockWebsite(domain) {
  if (!declarativeNetRequest) {
    console.warn('declarativeNetRequest not available');
    return false;
  }

  const ruleId = generateRuleId();

  try {
    await declarativeNetRequest.updateDynamicRules({
      addRules: [{
        id: ruleId,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
        },
        condition: {
          urlFilter: `*://${domain}/*`,
          resourceTypes: ['main_frame', 'sub_frame']
        }
      },
      // Also block with www prefix
      {
        id: ruleId + 1,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
        },
        condition: {
          urlFilter: `*://www.${domain}/*`,
          resourceTypes: ['main_frame', 'sub_frame']
        }
      }]
    });

    // Store rule IDs for later removal
    const { websiteRules = {} } = await storage.get('websiteRules');
    websiteRules[domain] = [ruleId, ruleId + 1];
    await storage.set({ websiteRules });

    return true;
  } catch (error) {
    console.error('Error blocking website:', error);
    return false;
  }
}

// Unblock a website
async function unblockWebsite(domain) {
  if (!declarativeNetRequest) return false;

  try {
    const { websiteRules = {} } = await storage.get('websiteRules');
    const ruleIds = websiteRules[domain];

    if (ruleIds && ruleIds.length > 0) {
      await declarativeNetRequest.updateDynamicRules({
        removeRuleIds: ruleIds
      });

      delete websiteRules[domain];
      await storage.set({ websiteRules });
    }

    return true;
  } catch (error) {
    console.error('Error unblocking website:', error);
    return false;
  }
}

// Re-apply base blocking rules (non-focus mode)
async function reapplyBaseRules() {
  if (!declarativeNetRequest) return;

  try {
    const existingRules = await declarativeNetRequest.getDynamicRules();
    await declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existingRules.map(r => r.id)
    });

    const { blockedUrls = [] } = await storage.get('blockedUrls');
    const addRules = [];
    let id = 1000;

    blockedUrls.forEach(domain => {
      addRules.push({
        id: id++,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
        },
        condition: { urlFilter: `*://${domain}/*`, resourceTypes: ['main_frame', 'sub_frame'] }
      });
      addRules.push({
        id: id++,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
        },
        condition: { urlFilter: `*://www.${domain}/*`, resourceTypes: ['main_frame', 'sub_frame'] }
      });
    });

    if (addRules.length > 0) {
      await declarativeNetRequest.updateDynamicRules({ addRules });
    }
  } catch (error) {
    console.error('Error reapplying base rules:', error);
  }
}

// Initialize all blocking rules
async function initializeBlocking() {
  const { activeProfileId } = await storage.get('activeProfileId');

  if (activeProfileId) {
    const { profiles = [] } = await storage.get('profiles');
    const profile = profiles.find(p => p.id === activeProfileId);
    if (profile) {
      await applyProfile(profile);
      return;
    }
  }

  await reapplyBaseRules();
}

// Apply a profile
async function applyProfile(profile) {
  if (!declarativeNetRequest) return;

  try {
    // Clear all existing rules
    const existingRules = await declarativeNetRequest.getDynamicRules();
    await declarativeNetRequest.updateDynamicRules({
      removeRuleIds: existingRules.map(r => r.id)
    });

    const addRules = [];
    let id = 5000;

    if (profile.mode === 'allow') {
      // Whitelist Mode: Block everything except specified sites
      // Rule 1: Allow extension resources (important!)
      const extensionId = runtime.id;
      addRules.push({
        id: id++,
        priority: 10,
        action: { type: 'allow' },
        condition: { urlFilter: `chrome-extension://${extensionId}/*` }
      });

      // Rules to allow specific domains
      profile.items.forEach(domain => {
        addRules.push({
          id: id++,
          priority: 5,
          action: { type: 'allow' },
          condition: { urlFilter: `*://${domain}/*`, resourceTypes: ['main_frame', 'sub_frame'] }
        });
        addRules.push({
          id: id++,
          priority: 5,
          action: { type: 'allow' },
          condition: { urlFilter: `*://www.${domain}/*`, resourceTypes: ['main_frame', 'sub_frame'] }
        });
      });

      // Last rule: Block everything else
      addRules.push({
        id: id++,
        priority: 1,
        action: {
          type: 'redirect',
          redirect: { url: `${BLOCKED_PAGE}?type=focus&profile=${encodeURIComponent(profile.name)}` }
        },
        condition: { urlFilter: '*://*/*', resourceTypes: ['main_frame'] }
      });
    } else {
      // Blacklist Mode: Block specific sites and keywords
      profile.items.forEach(domain => {
        addRules.push({
          id: id++,
          priority: 1,
          action: {
            type: 'redirect',
            redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
          },
          condition: { urlFilter: `*://${domain}/*`, resourceTypes: ['main_frame', 'sub_frame'] }
        });
        addRules.push({
          id: id++,
          priority: 1,
          action: {
            type: 'redirect',
            redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
          },
          condition: { urlFilter: `*://www.${domain}/*`, resourceTypes: ['main_frame', 'sub_frame'] }
        });
      });
    }

    await declarativeNetRequest.updateDynamicRules({ addRules });

    // Check if we need to redirect current active tab
    const [tab] = await tabs.query({ active: true, currentWindow: true });
    if (tab && tab.url && !tab.url.startsWith('chrome-extension:')) {
      const isAllowed = profile.mode === 'allow'
        ? profile.items.some(d => tab.url.includes(d))
        : !profile.items.some(d => tab.url.includes(d));

      if (!isAllowed) {
        tabs.update(tab.id, { url: `${BLOCKED_PAGE}?type=focus&profile=${encodeURIComponent(profile.name)}` });
      }
    }
  } catch (error) {
    console.error('Error applying profile:', error);
  }
}

// ============ Keyword Blocking ============

// Check if a URL contains blocked keywords in search query
async function checkForKeywords(url) {
  const { blockedKeywords = [] } = await storage.get('blockedKeywords');
  if (blockedKeywords.length === 0) return null;

  try {
    const urlObj = new URL(url);
    const searchParams = urlObj.searchParams;

    // Common search query parameters
    const searchParams_names = ['q', 'query', 'search', 's', 'term', 'text', 'keywords'];

    for (const param of searchParams_names) {
      const query = searchParams.get(param);
      if (query) {
        const lowerQuery = query.toLowerCase();
        for (const keyword of blockedKeywords) {
          if (lowerQuery.includes(keyword.toLowerCase())) {
            return keyword;
          }
        }
      }
    }
  } catch { }

  return null;
}

// ============ Password Functions ============

async function verifyPassword(password) {
  const { passwordHash } = await storage.get('passwordHash');
  if (!passwordHash) return true; // No password set

  const hashedInput = await hashPassword(password);
  return hashedInput === passwordHash;
}

async function setPassword(password) {
  const hash = await hashPassword(password);
  await storage.set({ passwordHash: hash });
}

async function removePassword() {
  await storage.remove('passwordHash');
}

// Deactivate current profile
async function deactivateProfile() {
  await storage.set({ activeProfileId: null, focusEndTime: null });
  await reapplyBaseRules();
}

// Check for expired focus sessions
async function checkFocusTimer() {
  const { activeProfileId, focusEndTime } = await storage.get(['activeProfileId', 'focusEndTime']);
  if (activeProfileId && focusEndTime && Date.now() > focusEndTime) {
    console.log('Focus session expired');
    await deactivateProfile();
  }
}

// Run timer check every minute
// Run timer check every 5 seconds for better accuracy
setInterval(checkFocusTimer, 5000);

// Block multiple websites
async function blockWebsites(domains) {
  if (!declarativeNetRequest || domains.length === 0) return false;

  const { websiteRules = {} } = await storage.get('websiteRules');
  const addRules = [];

  for (const domain of domains) {
    if (websiteRules[domain]) continue; // Already have rules for this

    const ruleId = generateRuleId();
    addRules.push({
      id: ruleId,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
      },
      condition: {
        urlFilter: `*://${domain}/*`,
        resourceTypes: ['main_frame', 'sub_frame']
      }
    });
    addRules.push({
      id: ruleId + 1,
      priority: 1,
      action: {
        type: 'redirect',
        redirect: { url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(domain)}` }
      },
      condition: {
        urlFilter: `*://www.${domain}/*`,
        resourceTypes: ['main_frame', 'sub_frame']
      }
    });
    websiteRules[domain] = [ruleId, ruleId + 1];
  }

  if (addRules.length === 0) return true;

  try {
    await declarativeNetRequest.updateDynamicRules({ addRules });
    await storage.set({ websiteRules });
    return true;
  } catch (error) {
    console.error('Error blocking websites:', error);
    return false;
  }
}

// ============ Message Handler ============

runtime.onMessage.addListener((message, sender, sendResponse) => {
  const handler = async () => {
    try {
      const { action, data } = message;
      console.log('Background received action:', action);

      switch (action) {
        // Website actions
        case 'blockWebsite': {
          const { blockedUrls = [] } = await storage.get('blockedUrls');
          const domainsToAdd = Array.isArray(data.domains) ? data.domains : (data.domain ? [data.domain] : []);
          const addedDomains = [];

          for (const domain of domainsToAdd) {
            if (!blockedUrls.includes(domain)) {
              blockedUrls.push(domain);
              addedDomains.push(domain);
            }
          }

          if (addedDomains.length > 0) {
            await storage.set({ blockedUrls });
            await blockWebsites(addedDomains);

            // Immediately redirect current tab if it matches any blocked domain
            const [tab] = await tabs.query({ active: true, currentWindow: true });
            if (tab && tab.url) {
              const currentDomain = extractDomain(tab.url);
              if (addedDomains.includes(currentDomain)) {
                tabs.update(tab.id, {
                  url: `${BLOCKED_PAGE}?type=site&blocked=${encodeURIComponent(currentDomain)}`
                });
              }
            }
          }
          return { success: true, blockedUrls };
        }

        case 'unblockWebsite': {
          const { password } = data;
          const { passwordHash } = await storage.get('passwordHash');

          if (passwordHash) {
            const valid = await verifyPassword(password);
            if (!valid) {
              return { success: false, error: 'Invalid password' };
            }
          }

          const { blockedUrls = [] } = await storage.get('blockedUrls');
          const index = blockedUrls.indexOf(data.domain);
          if (index > -1) {
            blockedUrls.splice(index, 1);
            await storage.set({ blockedUrls });
            await unblockWebsite(data.domain);
          }
          return { success: true, blockedUrls };
        }

        case 'getBlockedUrls': {
          const { blockedUrls = [] } = await storage.get('blockedUrls');
          return { blockedUrls };
        }

        // Keyword actions
        case 'addKeyword': {
          const { blockedKeywords = [] } = await storage.get('blockedKeywords');
          const keywordsToAdd = Array.isArray(data.keywords) ? data.keywords : (data.keyword ? [data.keyword] : []);
          let added = false;

          for (const keyword of keywordsToAdd) {
            const lower = keyword.toLowerCase();
            if (!blockedKeywords.includes(lower)) {
              blockedKeywords.push(lower);
              added = true;
            }
          }

          if (added) {
            await storage.set({ blockedKeywords });
          }
          return { success: true, blockedKeywords };
        }

        case 'removeKeyword': {
          const { password } = data;
          const { passwordHash } = await storage.get('passwordHash');

          if (passwordHash) {
            const valid = await verifyPassword(password);
            if (!valid) {
              return { success: false, error: 'Invalid password' };
            }
          }

          const { blockedKeywords = [] } = await storage.get('blockedKeywords');
          const index = blockedKeywords.indexOf(data.keyword);
          if (index > -1) {
            blockedKeywords.splice(index, 1);
            await storage.set({ blockedKeywords });
          }
          return { success: true, blockedKeywords };
        }

        case 'getBlockedKeywords': {
          const { blockedKeywords = [] } = await storage.get('blockedKeywords');
          return { blockedKeywords };
        }

        // Focus Mode actions
        case 'getProfiles': {
          let { activeProfileId, focusEndTime } = await storage.get(['activeProfileId', 'focusEndTime']);
          // Instant check for expiration
          if (activeProfileId && focusEndTime && Date.now() > focusEndTime) {
            await deactivateProfile();
            activeProfileId = null;
            focusEndTime = null;
          }
          const { profiles = [] } = await storage.get('profiles');
          return { profiles, activeProfileId, focusEndTime };
        }

        case 'saveProfile': {
          const { profiles = [] } = await storage.get('profiles');
          const index = profiles.findIndex(p => p.id === data.id);
          if (index > -1) {
            profiles[index] = data;
          } else {
            profiles.push(data);
          }
          await storage.set({ profiles });
          return { success: true, profiles };
        }

        case 'deleteProfile': {
          const { profiles = [] } = await storage.get('profiles');
          const filtered = profiles.filter(p => p.id !== data.id);
          await storage.set({ profiles: filtered });

          const { activeProfileId } = await storage.get('activeProfileId');
          if (activeProfileId === data.id) {
            await deactivateProfile();
          }
          return { success: true, profiles: filtered };
        }

        case 'activateProfile': {
          const { profiles = [] } = await storage.get('profiles');
          const profile = profiles.find(p => p.id === data.id);
          if (!profile) return { success: false, error: 'Profile not found' };

          // CONFLICT CHECK: Focus mode cannot bypass global blocks
          const { blockedUrls = [] } = await storage.get('blockedUrls');
          const { blockedKeywords = [] } = await storage.get('blockedKeywords');

          if (profile.mode === 'allow') {
            // Check if any allowed site is in global block list
            for (const item of profile.items) {
              const domain = extractDomain(item) || item.toLowerCase();
              if (blockedUrls.includes(domain)) {
                return { success: false, error: `Conflict: "${domain}" is in your global block list. Focus Mode cannot unblock sites.` };
              }
              // Check if site name triggers a blocked keyword
              const triggeredKeyword = blockedKeywords.find(kw => domain.includes(kw.toLowerCase()));
              if (triggeredKeyword) {
                return { success: false, error: `Conflict: "${domain}" triggers blocked keyword "${triggeredKeyword}".` };
              }
            }
          }

          const endTime = data.duration > 0 ? Date.now() + (data.duration * 60000) : null;
          await storage.set({ activeProfileId: profile.id, focusEndTime: endTime });
          await applyProfile(profile);
          return { success: true, endTime };
        }

        case 'addFocusTime': {
          const { focusEndTime, activeProfileId } = await storage.get(['focusEndTime', 'activeProfileId']);
          if (!activeProfileId) return { success: false, error: 'No active profile' };

          const additionalMs = data.minutes * 60000;
          const newEndTime = (focusEndTime && focusEndTime > Date.now() ? focusEndTime : Date.now()) + additionalMs;

          await storage.set({ focusEndTime: newEndTime });
          return { success: true, newEndTime };
        }

        case 'deactivateProfile': {
          await deactivateProfile();
          return { success: true };
        }

        // Password actions
        case 'setPassword': {
          await setPassword(data.password);
          return { success: true };
        }

        case 'removePassword': {
          const { currentPassword } = data;
          const valid = await verifyPassword(currentPassword);
          if (!valid) {
            return { success: false, error: 'Invalid password' };
          }
          await removePassword();
          return { success: true };
        }

        case 'verifyPassword': {
          const valid = await verifyPassword(data.password);
          return { valid };
        }

        case 'hasPassword': {
          const { passwordHash } = await storage.get('passwordHash');
          return { hasPassword: !!passwordHash };
        }

        // Import/Export
        case 'exportData': {
          const store = await storage.get(['blockedUrls', 'blockedKeywords', 'profiles']);
          return {
            version: '1.0',
            exportDate: new Date().toISOString(),
            blockedUrls: store.blockedUrls || [],
            blockedKeywords: store.blockedKeywords || [],
            profiles: store.profiles || []
          };
        }

        case 'importData': {
          const { blockedUrls = [], blockedKeywords = [], profiles = [] } = data;
          await storage.set({ blockedUrls, blockedKeywords, profiles });
          await initializeBlocking();
          return { success: true };
        }

        // Current tab
        case 'getCurrentTab': {
          try {
            const [tab] = await tabs.query({ active: true, currentWindow: true });
            if (tab && tab.url) {
              return { url: tab.url, domain: extractDomain(tab.url) };
            }
          } catch (e) {
            console.error('Error getting current tab:', e);
          }
          return { url: null, domain: null };
        }

        // Keyword check from content script
        case 'checkKeywords': {
          const keyword = await checkForKeywords(data.url);
          return { blocked: !!keyword, keyword };
        }

        // Open settings page
        case 'openSettings': {
          if (typeof chrome !== 'undefined' && chrome.runtime.openOptionsPage) {
            chrome.runtime.openOptionsPage();
          }
          return { success: true };
        }

        default:
          return { error: 'Unknown action' };
      }
    } catch (error) {
      console.error('Handler error:', error);
      return { success: false, error: error.message };
    }
  };

  handler().then(sendResponse);
  return true; // Keep channel open for async response
});

// ============ Tab Update Listener ============

// Check for keywords in URL when tab updates
tabs.onUpdated.addListener(async (tabId, changeInfo, tab) => {
  if (changeInfo.url && changeInfo.url.startsWith('http')) {
    const keyword = await checkForKeywords(changeInfo.url);
    if (keyword) {
      tabs.update(tabId, {
        url: `${BLOCKED_PAGE}?type=keyword&blocked=${encodeURIComponent(keyword)}`
      });
    }
  }
});

// ============ Initialization ============

// Initialize on extension load
initializeBlocking();

// Handle installation
if (typeof chrome !== 'undefined' && chrome.runtime.onInstalled) {
  chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === 'install') {
      // Initialize default storage
      storage.set({
        blockedUrls: [],
        blockedKeywords: [],
        profiles: [],
        websiteRules: {},
        activeProfileId: null,
        focusEndTime: null
      });
    } else if (details.reason === 'update') {
      // Re-initialize blocking rules after update
      initializeBlocking();
    }
  });
}
