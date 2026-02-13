// Content Script - Keyword monitoring in search inputs
// Lightweight implementation with minimal DOM manipulation

(function () {
  'use strict';

  // Get browser API
  const api = typeof chrome !== 'undefined' ? chrome : (typeof browser !== 'undefined' ? browser : null);
  if (!api) return;

  // Debounce helper
  function debounce(fn, delay) {
    let timeout;
    return (...args) => {
      clearTimeout(timeout);
      timeout = setTimeout(() => fn(...args), delay);
    };
  }

  // Check if element is a search input
  function isSearchInput(element) {
    if (!element) return false;

    // Check input type
    if (element.tagName === 'INPUT') {
      const type = element.type?.toLowerCase();
      if (type === 'search') return true;
      if (type === 'text') {
        // Check common search input identifiers
        const attrs = [
          element.name?.toLowerCase(),
          element.id?.toLowerCase(),
          element.placeholder?.toLowerCase(),
          element.className?.toLowerCase(),
          element.getAttribute('aria-label')?.toLowerCase()
        ].filter(Boolean);

        const searchTerms = ['search', 'query', 'q', 'find', 'keyword'];
        return attrs.some(attr => searchTerms.some(term => attr.includes(term)));
      }
    }

    // Check for contenteditable that might be search
    if (element.isContentEditable) {
      const parent = element.closest('form');
      if (parent) {
        const action = parent.action?.toLowerCase() || '';
        return action.includes('search') || action.includes('query');
      }
    }

    return false;
  }

  // Get text from element
  function getInputText(element) {
    if (element.tagName === 'INPUT' || element.tagName === 'TEXTAREA') {
      return element.value || '';
    }
    if (element.isContentEditable) {
      return element.textContent || '';
    }
    return '';
  }

  // Send message to background script
  async function sendMessage(message) {
    return new Promise((resolve) => {
      api.runtime.sendMessage(message, (response) => {
        resolve(response);
      });
    });
  }

  // Navigate to blocked page
  function showBlockedPage(keyword) {
    const blockedUrl = api.runtime.getURL('src/blocked/blocked.html');
    const url = `${blockedUrl}?type=keyword&blocked=${encodeURIComponent(keyword)}`;

    // Redirect current page
    window.location.href = url;
  }

  // Check keywords in text
  async function checkKeywords(text) {
    const response = await sendMessage({
      action: 'getBlockedKeywords'
    });

    if (!response || !response.blockedKeywords) return null;

    const lowerText = text.toLowerCase();
    for (const keyword of response.blockedKeywords) {
      if (lowerText.includes(keyword.toLowerCase())) {
        return keyword;
      }
    }
    return null;
  }

  // Handle input changes
  const handleInput = debounce(async (event) => {
    const element = event.target;
    if (!isSearchInput(element)) return;

    const text = getInputText(element);
    if (text.length < 2) return;

    const keyword = await checkKeywords(text);
    if (keyword) {
      event.preventDefault();
      event.stopPropagation();
      element.value = '';
      showBlockedPage(keyword);
    }
  }, 300);

  // Handle form submissions
  async function handleSubmit(event) {
    const form = event.target;
    if (form.tagName !== 'FORM') return;

    // Check if form looks like a search form
    const action = form.action?.toLowerCase() || '';
    const isSearchForm = action.includes('search') || action.includes('query') || action.includes('find');

    if (!isSearchForm) {
      // Check for search inputs in form
      const searchInput = form.querySelector('input[type="search"], input[name*="search"], input[name*="q"], input[id*="search"]');
      if (!searchInput) return;
    }

    // Get all text inputs
    const inputs = form.querySelectorAll('input[type="text"], input[type="search"], textarea');
    for (const input of inputs) {
      const text = input.value || '';
      if (text.length >= 2) {
        const keyword = await checkKeywords(text);
        if (keyword) {
          event.preventDefault();
          event.stopPropagation();
          showBlockedPage(keyword);
          return;
        }
      }
    }
  }

  // Handle Enter key in search inputs
  async function handleKeydown(event) {
    if (event.key !== 'Enter') return;

    const element = event.target;
    if (!isSearchInput(element)) return;

    const text = getInputText(element);
    if (text.length < 2) return;

    const keyword = await checkKeywords(text);
    if (keyword) {
      event.preventDefault();
      event.stopPropagation();
      showBlockedPage(keyword);
    }
  }

  // Check URL parameters for keywords on page load
  async function checkURLParams() {
    const response = await sendMessage({
      action: 'checkKeywords',
      data: { url: window.location.href }
    });

    if (response && response.blocked) {
      showBlockedPage(response.keyword);
    }
  }

  // ============ Event Listeners ============

  // Use event delegation for efficiency
  document.addEventListener('input', handleInput, true);
  document.addEventListener('submit', handleSubmit, true);
  document.addEventListener('keydown', handleKeydown, true);

  // Check URL on load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', checkURLParams);
  } else {
    checkURLParams();
  }

  // Lightweight URL change detection for SPAs
  window.addEventListener('popstate', checkURLParams);
  window.addEventListener('hashchange', checkURLParams);
})();
