document.addEventListener('DOMContentLoaded', () => {
  const toggle = document.getElementById('ext-toggle');
  const apiUrl = document.getElementById('api-url');
  const saveBtn = document.getElementById('save-btn');
  const statusMsg = document.getElementById('status-msg');

  const defaultBackendUrl = 'https://ais-dev-ryqomgpoxth3gi5f2w76sv-231963254628.asia-southeast1.run.app/api/generate-image';

  if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
    chrome.storage.sync.get(['enabled', 'backendUrl'], (items) => {
      toggle.checked = items.enabled !== false;
      apiUrl.value = items.backendUrl || defaultBackendUrl;
    });
  } else {
    apiUrl.value = defaultBackendUrl;
  }

  saveBtn.addEventListener('click', () => {
    const enabled = toggle.checked;
    const backendUrl = apiUrl.value.trim() || defaultBackendUrl;

    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.set({ enabled, backendUrl }, () => {
        statusMsg.style.display = 'block';
        setTimeout(() => { statusMsg.style.display = 'none'; }, 1500);
      });
    } else {
      statusMsg.style.display = 'block';
      setTimeout(() => { statusMsg.style.display = 'none'; }, 1500);
    }
  });
});
