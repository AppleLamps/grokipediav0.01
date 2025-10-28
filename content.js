// Content script that runs on Grokipedia article pages
// Adds a "Get AI Summary" button to the page

function addSummaryButton() {
  // Check if button already exists
  if (document.getElementById('grok-summary-btn')) {
    return;
  }

  // Function to insert the button
  const insertButton = () => {
    // Try multiple selectors to find the header controls
    const selectors = [
      '.flex.items-center.gap-2.justify-self-end',
      'header .flex.items-center.gap-2',
      '[class*="flex"][class*="items-center"][class*="gap"]'
    ];

    let headerControls = null;
    for (const selector of selectors) {
      headerControls = document.querySelector(selector);
      if (headerControls) break;
    }

    if (headerControls && !document.getElementById('grok-summary-btn')) {
      // Create the summary button
      const summaryButton = document.createElement('button');
      summaryButton.id = 'grok-summary-btn';
      summaryButton.className = 'grok-summary-button';
      summaryButton.innerHTML = `
        <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 20h9"></path>
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
          <path d="m15 5 3 3"></path>
        </svg>
        <span class="button-text">Grok</span>
      `;

      // Insert button as the first child (to the left of dark mode button)
      headerControls.insertBefore(summaryButton, headerControls.firstChild);

      // Add click handler
      summaryButton.addEventListener('click', handleSummaryClick);

      // Create bookmark page button
      const bookmarkPageButton = document.createElement('button');
      bookmarkPageButton.id = 'grok-bookmark-page-btn';
      bookmarkPageButton.className = 'grok-summary-button';
      bookmarkPageButton.setAttribute('aria-label', 'Bookmark this page');
      bookmarkPageButton.innerHTML = `
        <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
        </svg>
      `;

      // Insert bookmark button after the Grok button
      headerControls.insertBefore(bookmarkPageButton, summaryButton.nextSibling);

      // Add click handler for bookmark button
      bookmarkPageButton.addEventListener('click', handleBookmarkPageClick);

      // Check if current page is already bookmarked
      updateBookmarkButtonState(bookmarkPageButton);

      // Create the Review button
      const reviewButton = document.createElement('button');
      reviewButton.id = 'grok-review-btn';
      reviewButton.className = 'grok-summary-button';
      reviewButton.innerHTML = `
        <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 11l3 3L22 4"></path>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>
        <span class="button-text">Review</span>
      `;

      // Insert review button after bookmark button
      headerControls.insertBefore(reviewButton, bookmarkPageButton.nextSibling);

      // Add click handler for review button
      reviewButton.addEventListener('click', handleReviewClick);

      return true;
    }
    return false;
  };

  // Try immediately (3 times with delays)
  const tryInsertWithDelay = (attempts = 0) => {
    if (insertButton()) {
      return true;
    }
    
    if (attempts < 5) {
      setTimeout(() => tryInsertWithDelay(attempts + 1), 100 * (attempts + 1));
    }
    return false;
  };

  tryInsertWithDelay();

  // Use MutationObserver to detect when the header is added
  const observer = new MutationObserver((mutations) => {
    if (insertButton()) {
      observer.disconnect();
      clearInterval(checkInterval);
    }
  });

  // Start observing as early as possible
  if (document.body) {
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: false
    });
  } else {
    // If body doesn't exist yet, wait for it
    const bodyObserver = new MutationObserver(() => {
      if (document.body) {
        bodyObserver.disconnect();
        observer.observe(document.body, {
          childList: true,
          subtree: true,
          attributes: false
        });
      }
    });
    bodyObserver.observe(document.documentElement, { childList: true });
  }

  // Fallback: aggressive polling
  const checkInterval = setInterval(() => {
    if (insertButton()) {
      clearInterval(checkInterval);
      observer.disconnect();
    }
  }, 100);

  // Stop checking after 15 seconds
  setTimeout(() => {
    clearInterval(checkInterval);
    observer.disconnect();
  }, 15000);
}

// Re-run button insertion on URL changes (for SPA navigation)
let lastUrl = location.href;
new MutationObserver(() => {
  const url = location.href;
  if (url !== lastUrl) {
    lastUrl = url;
    // Wait a bit for the new page to render
    setTimeout(() => {
      addSummaryButton();
      // Recreate sidebar elements if they were removed
      createSidebar();
      createSidebarToggle();
    }, 500);
  }
}).observe(document, { subtree: true, childList: true });

// Update bookmark button state based on whether page is bookmarked
function updateBookmarkButtonState(button) {
  if (!button) {
    button = document.getElementById('grok-bookmark-page-btn');
  }
  if (!button) return;

  const titleElement = document.querySelector('h1');
  const title = titleElement ? titleElement.textContent.trim() : document.title;
  const currentUrl = window.location.href;
  
  const bookmarks = getBookmarks();
  const isBookmarked = bookmarks.some(b => b.url === currentUrl || b.title === title);
  
  if (isBookmarked) {
    button.classList.add('bookmarked');
    button.setAttribute('title', 'Already bookmarked');
  } else {
    button.classList.remove('bookmarked');
    button.setAttribute('title', 'Bookmark this page');
  }
}

// Handle bookmarking the current page directly
async function handleBookmarkPageClick(e) {
  const button = e.currentTarget;
  const originalHTML = button.innerHTML;
  
  // Get page title
  const titleElement = document.querySelector('h1');
  const title = titleElement ? titleElement.textContent.trim() : document.title;
  
  // Show loading state
  button.disabled = true;
  button.innerHTML = `
    <svg class="button-icon spinning" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
    </svg>
  `;
  
  try {
    // Generate AI summary
    const summary = await generateShortSummary(title);
    
    // Add bookmark with AI summary
    const success = addBookmark(title, summary, []);
    
    if (success) {
      button.innerHTML = `
        <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
        </svg>
      `;
      button.style.color = '#10b981';
      
      setTimeout(() => {
        button.innerHTML = originalHTML;
        button.style.color = '';
        button.disabled = false;
        updateBookmarkButtonState(button);
      }, 2000);
    } else {
      // Already bookmarked
      button.innerHTML = originalHTML;
      button.style.color = '#ef4444';
      button.disabled = false;
      setTimeout(() => {
        button.style.color = '';
      }, 1000);
    }
  } catch (error) {
    console.error('Error generating summary for bookmark:', error);
    
    // Fallback to first paragraph if API fails
    const articleElement = document.querySelector('article, main, [role="main"]');
    let summary = 'No summary available';
    
    if (articleElement) {
      const firstParagraph = articleElement.querySelector('p');
      if (firstParagraph) {
        const text = firstParagraph.textContent.trim();
        summary = text.length > 150 ? text.substring(0, 150) + '...' : text;
      }
    }
    
    const success = addBookmark(title, summary, []);
    
    button.innerHTML = originalHTML;
    button.disabled = false;
    
    if (success) {
      button.style.color = '#10b981';
      setTimeout(() => {
        button.style.color = '';
        updateBookmarkButtonState(button);
      }, 2000);
    } else {
      button.style.color = '#ef4444';
      setTimeout(() => {
        button.style.color = '';
      }, 1000);
    }
  }
}

// Generate a short AI summary for bookmarks (150 characters)
async function generateShortSummary(title) {
  // Get API key from Chrome storage
  const { openrouterApiKey } = await chrome.storage.local.get('openrouterApiKey');

  if (!openrouterApiKey) {
    throw new Error('OpenRouter API key not configured');
  }

  // Extract article content
  const articleElement = document.querySelector('article, main, [role="main"]');
  if (!articleElement) {
    throw new Error('Could not find article content');
  }

  const clone = articleElement.cloneNode(true);
  const unwanted = clone.querySelectorAll('script, style, nav, header, footer, aside, .navigation');
  unwanted.forEach(el => el.remove());
  
  let content = clone.textContent || clone.innerText || '';
  content = content.replace(/\s+/g, ' ').trim();
  content = content.substring(0, 3000); // Limit for short summary

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${openrouterApiKey}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Grokipedia AI Summary Extension'
    },
    body: JSON.stringify({
      model: 'x-ai/grok-4-fast',
      messages: [
        {
          role: 'system',
          content: 'You are a concise summarization assistant. Create a single sentence summary of exactly 150 characters or less. Be clear and informative.'
        },
        {
          role: 'user',
          content: `Summarize this article about "${title}" in exactly 150 characters or less:\n\n${content}`
        }
      ],
      max_tokens: 100,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`API request failed: ${response.status}`);
  }

  const data = await response.json();
  const summary = data.choices[0]?.message?.content;

  if (!summary) {
    throw new Error('No summary generated');
  }

  // Ensure it's 150 characters or less
  return summary.length > 150 ? summary.substring(0, 147) + '...' : summary;
}

async function handleSummaryClick(e) {
  const button = e.currentTarget;
  const originalHTML = button.innerHTML;

  // Show loading state
  button.disabled = true;
  button.innerHTML = `
    <svg class="button-icon spinning" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
    </svg>
    <span class="button-text">Generating...</span>
  `;

  try {
    // Extract article content
    const articleContent = extractArticleContent();

    // Check if summary already exists
    let summaryContainer = document.getElementById('grok-summary-container');

    if (summaryContainer) {
      // Toggle visibility if already exists
      summaryContainer.style.display = summaryContainer.style.display === 'none' ? 'block' : 'none';
      button.disabled = false;
      button.innerHTML = originalHTML;
      return;
    }

    // Generate summary
    const summary = await generateSummary(articleContent);

    // Create and display summary container
    displaySummary(summary, button);

    // Reset button
    button.disabled = false;
    button.innerHTML = `
      <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 6 6 18"></path>
        <path d="m6 6 12 12"></path>
      </svg>
      <span class="button-text">Hide</span>
    `;

  } catch (error) {
    console.error('Summary error:', error);
    button.disabled = false;
    button.innerHTML = `
      <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"></circle>
        <path d="m15 9-6 6"></path>
        <path d="m9 9 6 6"></path>
      </svg>
      <span class="button-text">Error - Try Again</span>
    `;

    setTimeout(() => {
      button.innerHTML = originalHTML;
    }, 3000);
  }
}

function extractArticleContent() {
  // Get the article title
  const titleElement = document.querySelector('h1');
  const title = titleElement ? titleElement.textContent.trim() : '';

  // Get the main article content
  const articleElement = document.querySelector('article, main, [role="main"]');

  if (!articleElement) {
    throw new Error('Could not find article content');
  }

  // Clone and clean the content
  const clone = articleElement.cloneNode(true);

  // Remove unwanted elements
  const unwanted = clone.querySelectorAll('script, style, nav, header, footer, aside, .navigation, #grok-summary-btn, #grok-summary-container');
  unwanted.forEach(el => el.remove());

  // Get text content
  let content = clone.textContent || clone.innerText || '';

  // Clean up whitespace
  content = content.replace(/\s+/g, ' ').trim();

  return {
    title,
    content: content.substring(0, 50000), // Limit content length - grok-4-fast can handle 2M tokens
    url: window.location.href
  };
}

async function generateSummary(articleContent) {
  // Get API key from Chrome storage
  const { openrouterApiKey } = await chrome.storage.local.get('openrouterApiKey');

  if (!openrouterApiKey) {
    throw new Error('OpenRouter API key not configured. Please set your API key in the extension options.');
  }

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${openrouterApiKey}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Grokipedia AI Summary Extension'
    },
    body: JSON.stringify({
      model: 'x-ai/grok-4-fast',
      messages: [
        {
          role: 'system',
          content: 'You are a professional summarization assistant. Create concise TL;DR summaries of encyclopedia articles. Be factual, clear, and brief. Focus on the most important information only.'
        },
        {
          role: 'user',
          content: `Create a TL;DR summary of this article about "${articleContent.title}":\n\n${articleContent.content}\n\nFormat:\n\nOverview: [2-3 sentence overview of the main topic]\n\nKey Points:\n- [First key point]\n- [Second key point]\n- [Third key point]\n- [Fourth key point]\n- [Fifth key point]`
        }
      ],
      max_tokens: 1750000,
      temperature: 0.7
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`API request failed: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
  }

  const data = await response.json();
  const summaryText = data.choices[0]?.message?.content;

  if (!summaryText) {
    throw new Error('No summary generated');
  }

  // Parse the response to extract overview and key points
  const parsed = parseSummaryResponse(summaryText);

  return {
    title: articleContent.title,
    summary: parsed.overview,
    keyPoints: parsed.keyPoints
  };
}

function parseSummaryResponse(text) {
  // Clean up markdown formatting
  text = text.replace(/###\s*/g, '').replace(/\*\*/g, '');

  // Try to split the response into overview and key points
  const lines = text.split('\n').filter(line => line.trim());

  let overview = '';
  const keyPoints = [];
  let inKeyPoints = false;

  for (const line of lines) {
    const trimmed = line.trim();

    // Skip empty lines
    if (!trimmed) continue;

    // Check if this line starts a key points section
    if (trimmed.match(/^(key points?|main points?|highlights?):/i)) {
      inKeyPoints = true;
      continue;
    }

    // Check if it's an overview label
    if (trimmed.match(/^overview:/i)) {
      const match = trimmed.match(/^overview:\s*(.+)/i);
      if (match && match[1]) {
        overview = match[1];
      }
      continue;
    }

    // Check if this is a bullet point
    if (trimmed.match(/^[-•*]\s+/) || trimmed.match(/^\d+\.\s+/)) {
      inKeyPoints = true;
      const point = trimmed.replace(/^[-•*]\s+/, '').replace(/^\d+\.\s+/, '').trim();
      if (point) {
        keyPoints.push(point);
      }
    } else if (!inKeyPoints && trimmed) {
      // Add to overview if we haven't started key points yet
      overview += (overview ? ' ' : '') + trimmed;
    }
  }

  // If no key points were found, try to extract them from the text
  if (keyPoints.length === 0) {
    const sentences = text.match(/[^.!?]+[.!?]+/g) || [];
    if (sentences.length > 3) {
      overview = sentences.slice(0, 2).join(' ').trim();
      keyPoints.push(...sentences.slice(2, 5).map(s => s.trim()));
    } else {
      overview = text;
    }
  }

  return {
    overview: overview || text,
    keyPoints: keyPoints.slice(0, 5) // Limit to 5 key points
  };
}



function displaySummary(summaryData, button) {
  // Remove existing summary if any
  const existing = document.getElementById('grok-summary-container');
  if (existing) {
    existing.remove();
  }

  // Create summary container
  const container = document.createElement('div');
  container.id = 'grok-summary-container';
  container.className = 'grok-summary-container';

  container.innerHTML = `
    <div class="summary-header">
      <h3>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 20h9"></path>
          <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
          <path d="m15 5 3 3"></path>
        </svg>
        Grok
      </h3>
      <div class="header-buttons">
        <button class="bookmark-btn" aria-label="Bookmark this summary" title="Bookmark">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
          </svg>
        </button>
        <button class="copy-btn" aria-label="Copy summary" title="Copy summary">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>
        <button class="close-btn" aria-label="Close summary" title="Close">✕</button>
      </div>
    </div>
    <div class="summary-content">
      <div class="summary-section">
        <h4>Overview</h4>
        <p>${summaryData.summary}</p>
      </div>
      ${summaryData.keyPoints && summaryData.keyPoints.length > 0 ? `
        <div class="summary-section">
          <h4>Key Points</h4>
          <ul>
            ${summaryData.keyPoints.map(point => `<li>${point}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
    </div>
    <div class="summary-footer">
      <small>
        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2v4"></path>
          <path d="m16.2 7.8 2.9-2.9"></path>
          <path d="M18 12h4"></path>
          <path d="m16.2 16.2 2.9 2.9"></path>
          <path d="M12 18v4"></path>
          <path d="m4.9 19.1 2.9-2.9"></path>
          <path d="M2 12h4"></path>
          <path d="m4.9 4.9 2.9 2.9"></path>
        </svg>
        Powered by xAI Grok-4-Fast
      </small>
    </div>
  `;

  // Add bookmark button handler
  const bookmarkBtn = container.querySelector('.bookmark-btn');
  bookmarkBtn.addEventListener('click', () => {
    const success = addBookmark(summaryData.title, summaryData.summary, summaryData.keyPoints);
    
    if (success) {
      // Show success feedback
      const originalHTML = bookmarkBtn.innerHTML;
      bookmarkBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="currentColor" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
        </svg>
      `;
      bookmarkBtn.style.color = '#10b981';
      
      setTimeout(() => {
        bookmarkBtn.innerHTML = originalHTML;
        bookmarkBtn.style.color = '';
      }, 2000);
      
      // Update the page bookmark button state
      updateBookmarkButtonState();
    } else {
      // Show already bookmarked feedback
      bookmarkBtn.style.color = '#ef4444';
      setTimeout(() => {
        bookmarkBtn.style.color = '';
      }, 1000);
    }
  });

  // Add copy button handler
  const copyBtn = container.querySelector('.copy-btn');
  copyBtn.addEventListener('click', async () => {
    try {
      // Format the summary text for copying
      let copyText = `OVERVIEW\n${summaryData.summary}\n`;

      if (summaryData.keyPoints && summaryData.keyPoints.length > 0) {
        copyText += `\nKEY POINTS\n`;
        summaryData.keyPoints.forEach((point, index) => {
          copyText += `${index + 1}. ${point}\n`;
        });
      }

      // Copy to clipboard
      await navigator.clipboard.writeText(copyText);

      // Show feedback
      const originalHTML = copyBtn.innerHTML;
      copyBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      `;
      copyBtn.style.color = '#10b981';

      setTimeout(() => {
        copyBtn.innerHTML = originalHTML;
        copyBtn.style.color = '';
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  });

  // Add close button handler
  const closeBtn = container.querySelector('.close-btn');
  closeBtn.addEventListener('click', () => {
    container.remove();
    // Reset button to original state
    button.innerHTML = `
      <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M12 20h9"></path>
        <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"></path>
        <path d="m15 5 3 3"></path>
      </svg>
      <span class="button-text">Grok</span>
    `;
    button.disabled = false;
  });

  // Append to body for fixed positioning
  document.body.appendChild(container);
}

// ==================== REVIEW FUNCTIONALITY ====================

async function handleReviewClick(e) {
  const button = e.currentTarget;
  const originalHTML = button.innerHTML;

  // Show loading state
  button.disabled = true;
  button.innerHTML = `
    <svg class="button-icon spinning" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M21 12a9 9 0 1 1-6.219-8.56"></path>
    </svg>
    <span class="button-text">Reviewing...</span>
  `;

  try {
    // Extract article content
    const articleContent = extractArticleContent();

    // Check if review already exists
    let reviewContainer = document.getElementById('grok-review-container');

    if (reviewContainer) {
      // Toggle visibility if already exists
      reviewContainer.style.display = reviewContainer.style.display === 'none' ? 'block' : 'none';
      button.disabled = false;
      button.innerHTML = originalHTML;
      return;
    }

    // Generate review
    const review = await generateReview(articleContent);

    // Create and display review container
    displayReview(review, button);

    // Reset button
    button.disabled = false;
    button.innerHTML = `
      <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M18 6 6 18"></path>
        <path d="m6 6 12 12"></path>
      </svg>
      <span class="button-text">Hide Review</span>
    `;

  } catch (error) {
    console.error('Review error:', error);
    button.disabled = false;
    button.innerHTML = `
      <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <circle cx="12" cy="12" r="10"></circle>
        <path d="m15 9-6 6"></path>
        <path d="m9 9 6 6"></path>
      </svg>
      <span class="button-text">Error - Try Again</span>
    `;

    setTimeout(() => {
      button.innerHTML = originalHTML;
    }, 3000);
  }
}

async function generateReview(articleContent) {
  // Get API key from Chrome storage
  const { openrouterApiKey } = await chrome.storage.local.get('openrouterApiKey');

  if (!openrouterApiKey) {
    throw new Error('OpenRouter API key not configured. Please set your API key in the extension options.');
  }

  const grokipediaPrinciples = `
## Grokipedia Core Principles

1. **Truth-Seeking and Bias Elimination**: Articles must prioritize neutrality, nuance, and completeness. Avoid ideological framing, propaganda, or one-sided narratives. Embed critical thinking and cogency.

2. **Comprehensive Context**: Provide detailed context without narrative-driven brevity. Every article should be thorough and give the reader complete understanding of the topic.

3. **Factual Accuracy**: Base all content on verifiable facts. Avoid skewed inputs, misinformation, or unsupported claims.

4. **Neutral Language**: Use objective, unbiased language. Avoid emotional appeals, loaded terms, or language that suggests a particular viewpoint.

5. **Multiple Perspectives**: When covering controversial topics, present all significant viewpoints fairly and without bias.

6. **Source Quality**: Rely on high-quality, credible sources. Avoid activist or highly partisan sources.

7. **Maximum Truth Through First Principles**: Approach topics through first principles thinking and physics-based reasoning where applicable.
`;

  const response = await fetch('https://openrouter.ai/api/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${openrouterApiKey}`,
      'HTTP-Referer': window.location.origin,
      'X-Title': 'Grokipedia Review Extension'
    },
    body: JSON.stringify({
      model: 'x-ai/grok-4-fast',
      plugins: [
        {
          id: 'web',
          max_results: 5
        }
      ],
      messages: [
        {
          role: 'system',
          content: `You are a Grokipedia quality reviewer. Your job is to ensure articles follow truth-seeking principles through factual accuracy and comprehensive context, NOT through artificial "balance."

CURRENT DATE: ${new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' })}

IMPORTANT: When reviewing articles, understand that events up to and including the current date listed above have already occurred and are historical facts, not speculation. Only flag events AFTER this date as speculative or unsupported.

You have access to web search to verify claims. USE IT to fact-check specific claims in the article, especially:
- Recent events and dates
- Statistics and numbers
- Quotes and attributions
- Current status of people, organizations, or situations

${grokipediaPrinciples}

CRITICAL REVIEW PRINCIPLES:
- FACTUAL ACCURACY is paramount. If something is factually correct and well-sourced, it is NOT a violation even if it seems one-sided.
- DO NOT flag content as biased simply because it's positive or negative - flag it only if it's FACTUALLY INACCURATE or UNSUPPORTED by evidence.
- "Multiple perspectives" does NOT mean artificially inserting opposing views when they lack factual merit. It means fairly representing significant viewpoints that have factual support.
- Avoid the trap of "balance bias" - the assumption that truth always lies in the middle or that every claim needs a counterargument.
- DO NOT assume mainstream media narratives are neutral. Question all narratives based on facts and evidence, not popularity or establishment consensus.
- Loaded language violations should focus on INACCURATE emotional appeals, not on descriptions that are factually accurate but sound positive/negative.
- Neutral language means FACTUALLY ACCURATE language, not artificially neutered language that removes legitimate context.
- If someone achieved something significant and it's well-documented, saying so is NOT bias - it's accuracy.
- DO NOT penalize articles for failing to include criticism that is itself propaganda, unsupported, or from partisan sources.

YOUR TASK: Analyze the article for FACTUAL ERRORS, UNSUPPORTED CLAIMS, MISLEADING OMISSIONS, and POOR SOURCE QUALITY - not for lack of "balance" or failure to include establishment counternarratives.`
        },
        {
          role: 'user',
          content: `Review this article titled "${articleContent.title}" against Grokipedia's principles:\n\n${articleContent.content}\n\nProvide a structured analysis with overall assessment, specific violations found, and improvement suggestions.`
        }
      ],
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: 'article_review',
          strict: true,
          schema: {
            type: 'object',
            properties: {
              overall_score: {
                type: 'number',
                description: 'Overall quality score from 0-100'
              },
              overall_assessment: {
                type: 'string',
                description: 'Brief 2-3 sentence overall assessment of the article'
              },
              violations: {
                type: 'array',
                description: 'List of principle violations found',
                items: {
                  type: 'object',
                  properties: {
                    principle: {
                      type: 'string',
                      description: 'Which Grokipedia principle was violated'
                    },
                    severity: {
                      type: 'string',
                      enum: ['high', 'medium', 'low'],
                      description: 'Severity of the violation'
                    },
                    description: {
                      type: 'string',
                      description: 'Description of the violation'
                    },
                    location: {
                      type: 'string',
                      description: 'Where in the article this issue appears'
                    },
                    suggestion: {
                      type: 'string',
                      description: 'Specific suggestion to fix this issue'
                    },
                    rationale: {
                      type: 'string',
                      description: 'Rationale for why this is important'
                    }
                  },
                  required: ['principle', 'severity', 'description', 'location', 'suggestion', 'rationale'],
                  additionalProperties: false
                }
              },
              strengths: {
                type: 'array',
                description: 'Things the article does well',
                items: {
                  type: 'string'
                }
              }
            },
            required: ['overall_score', 'overall_assessment', 'violations', 'strengths'],
            additionalProperties: false
          }
        }
      },
      max_tokens: 30000,
      temperature: 0.5
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    throw new Error(`API request failed: ${response.status} - ${errorData.error?.message || 'Unknown error'}`);
  }

  const data = await response.json();
  const reviewText = data.choices[0]?.message?.content;

  if (!reviewText) {
    throw new Error('No review generated');
  }

  // Parse the JSON response
  const reviewData = JSON.parse(reviewText);

  return {
    title: articleContent.title,
    ...reviewData
  };
}

function displayReview(reviewData, button) {
  // Remove existing review if any
  const existing = document.getElementById('grok-review-container');
  if (existing) {
    existing.remove();
  }

  // Determine score color
  const score = reviewData.overall_score;
  let scoreColor = '#ef4444'; // red
  if (score >= 80) scoreColor = '#10b981'; // green
  else if (score >= 60) scoreColor = '#f59e0b'; // orange

  // Group violations by severity
  const highViolations = reviewData.violations.filter(v => v.severity === 'high');
  const mediumViolations = reviewData.violations.filter(v => v.severity === 'medium');
  const lowViolations = reviewData.violations.filter(v => v.severity === 'low');

  // Create review container
  const container = document.createElement('div');
  container.id = 'grok-review-container';
  container.className = 'grok-summary-container';

  container.innerHTML = `
    <div class="summary-header">
      <h3>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M9 11l3 3L22 4"></path>
          <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
        </svg>
        Grokipedia Review
      </h3>
      <div class="header-buttons">
        <button class="copy-btn" aria-label="Copy review" title="Copy review">
          <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
            <rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect>
            <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path>
          </svg>
        </button>
        <button class="close-btn" aria-label="Close review" title="Close">✕</button>
      </div>
    </div>
    <div class="summary-content">
      <div class="summary-section">
        <div class="review-score" style="color: ${scoreColor}">
          <span class="score-number">${score}</span>
          <span class="score-label">/100</span>
        </div>
        <p style="margin-top: 12px;">${reviewData.overall_assessment}</p>
      </div>
      
      ${reviewData.strengths && reviewData.strengths.length > 0 ? `
        <div class="summary-section">
          <h4>✓ Strengths</h4>
          <ul>
            ${reviewData.strengths.map(strength => `<li>${strength}</li>`).join('')}
          </ul>
        </div>
      ` : ''}
      
      ${highViolations.length > 0 ? `
        <div class="summary-section">
          <h4 style="color: #ef4444;">⚠ High Priority Issues</h4>
          ${highViolations.map(v => `
            <div class="violation-item violation-high">
              <div class="violation-header">
                <strong>${v.principle}</strong>
              </div>
              <p class="violation-description">${v.description}</p>
              <p class="violation-location"><em>Location: ${v.location}</em></p>
              <div class="violation-suggestion">
                <strong>Suggestion:</strong> ${v.suggestion}
              </div>
              <div class="violation-rationale">
                <strong>Rationale:</strong> ${v.rationale}
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
      
      ${mediumViolations.length > 0 ? `
        <div class="summary-section">
          <h4 style="color: #f59e0b;">⚡ Medium Priority Issues</h4>
          ${mediumViolations.map(v => `
            <div class="violation-item violation-medium">
              <div class="violation-header">
                <strong>${v.principle}</strong>
              </div>
              <p class="violation-description">${v.description}</p>
              <p class="violation-location"><em>Location: ${v.location}</em></p>
              <div class="violation-suggestion">
                <strong>Suggestion:</strong> ${v.suggestion}
              </div>
              <div class="violation-rationale">
                <strong>Rationale:</strong> ${v.rationale}
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
      
      ${lowViolations.length > 0 ? `
        <div class="summary-section">
          <h4 style="color: #3b82f6;">ℹ Low Priority Issues</h4>
          ${lowViolations.map(v => `
            <div class="violation-item violation-low">
              <div class="violation-header">
                <strong>${v.principle}</strong>
              </div>
              <p class="violation-description">${v.description}</p>
              <p class="violation-location"><em>Location: ${v.location}</em></p>
              <div class="violation-suggestion">
                <strong>Suggestion:</strong> ${v.suggestion}
              </div>
              <div class="violation-rationale">
                <strong>Rationale:</strong> ${v.rationale}
              </div>
            </div>
          `).join('')}
        </div>
      ` : ''}
      
      ${reviewData.violations.length === 0 ? `
        <div class="summary-section">
          <div style="text-align: center; padding: 20px; color: #10b981;">
            <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" style="margin-bottom: 12px;">
              <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14"></path>
              <polyline points="22 4 12 14.01 9 11.01"></polyline>
            </svg>
            <p><strong>No violations found!</strong></p>
            <p>This article follows Grokipedia's principles well.</p>
          </div>
        </div>
      ` : ''}
    </div>
    <div class="summary-footer">
      <small>
        <svg xmlns="http://www.w3.org/2000/svg" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M12 2v4"></path>
          <path d="m16.2 7.8 2.9-2.9"></path>
          <path d="M18 12h4"></path>
          <path d="m16.2 16.2 2.9 2.9"></path>
          <path d="M12 18v4"></path>
          <path d="m4.9 19.1 2.9-2.9"></path>
          <path d="M2 12h4"></path>
          <path d="m4.9 4.9 2.9 2.9"></path>
        </svg>
        Reviewed by xAI Grok-4-Fast with Web Search
      </small>
    </div>
  `;

  // Add copy button handler
  const copyBtn = container.querySelector('.copy-btn');
  copyBtn.addEventListener('click', async () => {
    try {
      // Format the review text for copying
      let copyText = `GROKIPEDIA REVIEW\n`;
      copyText += `Score: ${reviewData.overall_score}/100\n\n`;
      copyText += `${reviewData.overall_assessment}\n\n`;
      
      if (reviewData.strengths && reviewData.strengths.length > 0) {
        copyText += `STRENGTHS:\n`;
        reviewData.strengths.forEach((strength, index) => {
          copyText += `${index + 1}. ${strength}\n`;
        });
        copyText += `\n`;
      }
      
      if (reviewData.violations && reviewData.violations.length > 0) {
        copyText += `ISSUES FOUND:\n\n`;
        reviewData.violations.forEach((v, index) => {
          copyText += `${index + 1}. [${v.severity.toUpperCase()}] ${v.principle}\n`;
          copyText += `   Description: ${v.description}\n`;
          copyText += `   Location: ${v.location}\n`;
          copyText += `   Suggestion: ${v.suggestion}\n`;
          copyText += `   Rationale: ${v.rationale}\n\n`;
        });
      }

      // Copy to clipboard
      await navigator.clipboard.writeText(copyText);

      // Show feedback
      const originalHTML = copyBtn.innerHTML;
      copyBtn.innerHTML = `
        <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <polyline points="20 6 9 17 4 12"></polyline>
        </svg>
      `;
      copyBtn.style.color = '#10b981';

      setTimeout(() => {
        copyBtn.innerHTML = originalHTML;
        copyBtn.style.color = '';
      }, 2000);
    } catch (err) {
      console.error('Failed to copy:', err);
    }
  });

  // Add close button handler
  const closeBtn = container.querySelector('.close-btn');
  closeBtn.addEventListener('click', () => {
    container.remove();
    // Reset button to original state
    button.innerHTML = `
      <svg class="button-icon" xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
        <path d="M9 11l3 3L22 4"></path>
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11"></path>
      </svg>
      <span class="button-text">Review</span>
    `;
    button.disabled = false;
  });

  // Append to body for fixed positioning
  document.body.appendChild(container);
}

// ==================== SIDEBAR FUNCTIONALITY ====================

// Create and initialize sidebar
function createSidebar() {
  if (document.getElementById('grok-sidebar')) {
    return; // Sidebar already exists
  }

  // Create sidebar container
  const sidebar = document.createElement('div');
  sidebar.id = 'grok-sidebar';
  sidebar.className = 'grok-sidebar';
  sidebar.innerHTML = `
    <div class="sidebar-header">
      <h3>
        <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
        </svg>
        Bookmarks
      </h3>
      <button class="sidebar-close-btn" aria-label="Close sidebar">
        <svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <path d="M18 6 6 18"></path>
          <path d="m6 6 12 12"></path>
        </svg>
      </button>
    </div>
    <div class="sidebar-content">
      <div class="bookmarks-list" id="bookmarks-list">
        <!-- Bookmarks will be inserted here -->
      </div>
      <div class="bookmarks-empty" id="bookmarks-empty">
        <svg xmlns="http://www.w3.org/2000/svg" width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round">
          <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
        </svg>
        <p>No bookmarks yet</p>
        <small>Click the bookmark icon on any summary to save it</small>
      </div>
    </div>
  `;

  document.body.appendChild(sidebar);

  // Add close button handler
  const closeBtn = sidebar.querySelector('.sidebar-close-btn');
  closeBtn.addEventListener('click', toggleSidebar);

  // Load bookmarks
  loadBookmarks();
}

// Create floating sidebar toggle button
function createSidebarToggle() {
  if (document.getElementById('grok-sidebar-toggle')) {
    return; // Toggle already exists
  }

  const toggleBtn = document.createElement('button');
  toggleBtn.id = 'grok-sidebar-toggle';
  toggleBtn.className = 'grok-sidebar-toggle';
  toggleBtn.setAttribute('aria-label', 'Toggle bookmarks sidebar');
  toggleBtn.innerHTML = `
    <svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="m19 21-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z"></path>
    </svg>
    <span class="bookmark-count" id="bookmark-count">0</span>
  `;

  toggleBtn.addEventListener('click', toggleSidebar);
  document.body.appendChild(toggleBtn);

  // Update badge count
  updateBookmarkCount();
}

// Toggle sidebar visibility
function toggleSidebar() {
  const sidebar = document.getElementById('grok-sidebar');
  if (!sidebar) {
    createSidebar();
  }
  
  sidebar.classList.toggle('sidebar-open');
  
  // Update bookmarks when opening
  if (sidebar.classList.contains('sidebar-open')) {
    loadBookmarks();
  }
}

// Get bookmarks from localStorage
function getBookmarks() {
  try {
    const bookmarks = localStorage.getItem('grok-bookmarks');
    return bookmarks ? JSON.parse(bookmarks) : [];
  } catch (error) {
    console.error('Error loading bookmarks:', error);
    return [];
  }
}

// Save bookmarks to localStorage
function saveBookmarks(bookmarks) {
  try {
    localStorage.setItem('grok-bookmarks', JSON.stringify(bookmarks));
    updateBookmarkCount();
  } catch (error) {
    console.error('Error saving bookmarks:', error);
  }
}

// Add bookmark
function addBookmark(title, summary, keyPoints) {
  const bookmarks = getBookmarks();
  
  const bookmark = {
    id: Date.now(),
    title: title,
    summary: summary,
    keyPoints: keyPoints || [],
    url: window.location.href,
    timestamp: new Date().toISOString()
  };

  // Check if already bookmarked
  const exists = bookmarks.some(b => b.url === bookmark.url && b.title === bookmark.title);
  if (exists) {
    return false;
  }

  bookmarks.unshift(bookmark);
  saveBookmarks(bookmarks);
  loadBookmarks();
  return true;
}

// Remove bookmark
function removeBookmark(id) {
  const bookmarks = getBookmarks();
  const filtered = bookmarks.filter(b => b.id !== id);
  saveBookmarks(filtered);
  loadBookmarks();
}

// Load and display bookmarks
function loadBookmarks() {
  const bookmarksList = document.getElementById('bookmarks-list');
  const emptyState = document.getElementById('bookmarks-empty');
  
  if (!bookmarksList || !emptyState) return;

  const bookmarks = getBookmarks();
  
  // Update bookmark button state
  updateBookmarkButtonState();

  if (bookmarks.length === 0) {
    bookmarksList.style.display = 'none';
    emptyState.style.display = 'flex';
  } else {
    bookmarksList.style.display = 'block';
    emptyState.style.display = 'none';
    
    bookmarksList.innerHTML = bookmarks.map(bookmark => `
      <div class="bookmark-item" data-id="${bookmark.id}">
        <div class="bookmark-header">
          <h4>${bookmark.title}</h4>
          <button class="bookmark-remove" data-id="${bookmark.id}" aria-label="Remove bookmark">
            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M18 6 6 18"></path>
              <path d="m6 6 12 12"></path>
            </svg>
          </button>
        </div>
        <p class="bookmark-summary">${bookmark.summary}</p>
        ${bookmark.keyPoints && bookmark.keyPoints.length > 0 ? `
          <ul class="bookmark-key-points">
            ${bookmark.keyPoints.slice(0, 3).map(point => `<li>${point}</li>`).join('')}
          </ul>
        ` : ''}
        <div class="bookmark-footer">
          <small>${new Date(bookmark.timestamp).toLocaleDateString()}</small>
          <a href="${bookmark.url}" target="_blank" class="bookmark-link">View Article →</a>
        </div>
      </div>
    `).join('');

    // Add remove handlers
    bookmarksList.querySelectorAll('.bookmark-remove').forEach(btn => {
      btn.addEventListener('click', (e) => {
        e.stopPropagation();
        const id = parseInt(btn.dataset.id);
        removeBookmark(id);
      });
    });
  }
}

// Update bookmark count badge
function updateBookmarkCount() {
  const badge = document.getElementById('bookmark-count');
  if (badge) {
    const count = getBookmarks().length;
    badge.textContent = count;
    badge.style.display = count > 0 ? 'flex' : 'none';
  }
}

// Initialize when DOM is ready
if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', () => {
    addSummaryButton();
    createSidebar();
    createSidebarToggle();
  });
} else {
  addSummaryButton();
  createSidebar();
  createSidebarToggle();
}

