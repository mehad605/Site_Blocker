// Cross-browser API wrapper - lightweight polyfill
const api = typeof chrome !== 'undefined' ? chrome : (typeof browser !== 'undefined' ? browser : null);

if (!api) throw new Error('No browser API found');

// Normalize storage API
export const storage = {
  async get(keys) {
    const result = await api.storage.local.get(keys);
    return result;
  },
  async set(data) {
    await api.storage.local.set(data);
  },
  async remove(keys) {
    await api.storage.local.remove(keys);
  },
  async clear() {
    await api.storage.local.clear();
  }
};

// Normalize tabs API
export const tabs = {
  async query(queryInfo) {
    return await api.tabs.query(queryInfo);
  },
  async update(tabId, updateProps) {
    return await api.tabs.update(tabId, updateProps);
  },
  async getCurrent() {
    return await api.tabs.getCurrent();
  },
  onUpdated: api.tabs.onUpdated,
  onCreated: api.tabs.onCreated
};

// Normalize scripting API
export const scripting = api.scripting ? {
  async executeScript(params) {
    return await api.scripting.executeScript(params);
  }
} : null;

// Runtime API
export const runtime = {
  getURL: (path) => api.runtime.getURL(path),
  onMessage: api.runtime.onMessage,
  sendMessage: (message) => {
    return new Promise((resolve) => {
      api.runtime.sendMessage(message, (response) => {
        if (api.runtime.lastError) {
          console.warn('sendMessage error:', api.runtime.lastError.message);
          resolve(null);
        } else {
          resolve(response);
        }
      });
    });
  }
};

// declarativeNetRequest API (primary blocking method)
export const declarativeNetRequest = api.declarativeNetRequest ? {
  async updateDynamicRules(params) {
    return await api.declarativeNetRequest.updateDynamicRules(params);
  },
  async getDynamicRules() {
    return await api.declarativeNetRequest.getDynamicRules();
  },
  DYNAMIC_RULESET_ID: api.declarativeNetRequest.DYNAMIC_RULESET_ID
} : null;

// webRequest API (fallback for Firefox)
export const webRequest = api.webRequest ? {
  onBeforeRequest: api.webRequest.onBeforeRequest
} : null;

// Check if we're on Chrome or Firefox
export const isChrome = typeof chrome !== 'undefined' && typeof browser === 'undefined';
export const isFirefox = typeof browser !== 'undefined';

export default api;
