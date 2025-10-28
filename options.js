// Options page script for managing API key

document.addEventListener('DOMContentLoaded', async () => {
  const form = document.getElementById('settingsForm');
  const apiKeyInput = document.getElementById('apiKey');
  const clearBtn = document.getElementById('clearBtn');
  const statusDiv = document.getElementById('status');

  // Load existing API key
  const { openrouterApiKey } = await chrome.storage.local.get('openrouterApiKey');
  if (openrouterApiKey) {
    apiKeyInput.value = openrouterApiKey;
  }

  // Show status message
  function showStatus(message, isError = false) {
    statusDiv.textContent = message;
    statusDiv.className = `status ${isError ? 'error' : 'success'}`;
    
    setTimeout(() => {
      statusDiv.style.display = 'none';
    }, 3000);
  }

  // Save API key
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    
    const apiKey = apiKeyInput.value.trim();
    
    if (!apiKey) {
      showStatus('Please enter an API key', true);
      return;
    }

    if (!apiKey.startsWith('sk-or-')) {
      showStatus('Invalid API key format. OpenRouter keys start with "sk-or-"', true);
      return;
    }

    try {
      await chrome.storage.local.set({ openrouterApiKey: apiKey });
      showStatus('✅ API key saved successfully!');
    } catch (error) {
      showStatus('Failed to save API key: ' + error.message, true);
    }
  });

  // Clear API key
  clearBtn.addEventListener('click', async () => {
    if (confirm('Are you sure you want to clear your API key?')) {
      try {
        await chrome.storage.local.remove('openrouterApiKey');
        apiKeyInput.value = '';
        showStatus('API key cleared');
      } catch (error) {
        showStatus('Failed to clear API key: ' + error.message, true);
      }
    }
  });
});

