// Background script for Chrome Extension v3
chrome.action.onClicked.addListener(async (tab) => {
  try {
    const collectorTab = await chrome.tabs.create({
      url: chrome.runtime.getURL('collector.html'),
      active: true
    });

    console.log('Collector page opened in tab:', collectorTab.id);
  } catch (error) {
    console.error('Error opening collector page:', error);
  }
});

// Handle messages from the collector page
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'collectContent') {
    collectContentFromUrls(message.data)
      .then(result => sendResponse({ success: true, data: result }))
      .catch(error => sendResponse({ success: false, error: error.message }));
    return true; // Will respond asynchronously
  }
});

async function collectContentFromUrls(data) {
  const { documentTitle, urls, contentSelector } = data;
  const results = [];

  for (let i = 0; i < urls.length; i++) {
    const url = urls[i];
    if (!url.trim()) continue;

    console.log('Fetching URL:', url);

    try {
      const response = await fetch(url.trim(), {
        method: 'GET',
        mode: 'no-cors',
        credentials: 'omit'
      });

      const html = await response.text();
      const content = extractContentFromHtml(html, contentSelector, url.trim());
      results.push(content);
    } catch (error) {
      console.error(`Error processing ${url}:`, error);
      results.push({
        title: `Error loading ${url}`,
        content: `Failed: ${error.message}`
      });
    }
  }

  return {
    documentTitle,
    results
  };
}

function extractContentFromHtml(html, selector, url) {
  try {
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');

    const title = doc.title || 'Untitled';

    let content = '';
    if (selector) {
      const element = doc.querySelector(selector);
      if (element) {
        content = element.innerHTML || '';
      } else {
        content = tryFallbackSelectors(doc, selector);
      }
    } else {
      content = tryFallbackSelectors(doc, null);
    }

    return {
      title: title.trim(),
      content: cleanHtmlContent(content.trim()),
      url: url
    };
  } catch (error) {
    return {
      title: 'Error',
      content: `Failed to extract content: ${error.message}`,
      url: url
    };
  }
}

function tryFallbackSelectors(doc, userSelector) {
  const fallbackSelectors = [
    'main',
    '[role="main"]',
    '.main-content',
    '.content',
    '.post-content',
    '.article-content',
    'article',
    '.entry-content',
    '#content',
    '.page-content'
  ];

  for (const sel of fallbackSelectors) {
    const element = doc.querySelector(sel);
    if (element) {
      return element.innerHTML || '';
    }
  }

  if (userSelector) {
    return `Content not found for selector: ${userSelector}. Tried fallback selectors but found no suitable content.`;
  }

  return doc.body ? (doc.body.innerHTML || '') : '';
}

function cleanHtmlContent(html) {
  const tempDiv = document.createElement('div');
  tempDiv.innerHTML = html;

  const unwantedSelectors = [
    'script',
    'style',
    'nav',
    'header:not(.post-header):not(.article-header)',
    'footer:not(.post-footer):not(.article-footer)',
    '.advertisement',
    '.ads',
    '.social-sharing',
    '.comments',
    '.sidebar',
    '.navigation',
    '.breadcrumb'
  ];

  unwantedSelectors.forEach(sel => {
    const elements = tempDiv.querySelectorAll(sel);
    elements.forEach(el => el.remove());
  });

  return tempDiv.innerHTML.trim();
}
