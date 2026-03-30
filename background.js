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
