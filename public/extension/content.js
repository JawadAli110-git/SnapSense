// SnapSense Chrome Extension Content Script

(function () {
  const hostname = window.location.hostname;
  if (
    hostname === 'localhost' || 
    hostname === '127.0.0.1' || 
    hostname.includes('ais-dev') || 
    hostname.includes('ais-pre') || 
    hostname.includes('run.app') ||
    document.getElementById('root')
  ) {
    return; // Do not run on the native web app to prevent double tooltips
  }

  
  // Inject font
  if (!document.getElementById('snapsense-font')) {
    const link = document.createElement('link');
    link.id = 'snapsense-font';
    link.rel = 'stylesheet';
    link.href = 'https://fonts.googleapis.com/css2?family=Special+Elite&display=swap';
    document.head.appendChild(link);
  }

  let container = null;
  let currentSelectionText = '';
  let currentContext = '';
  let mousePos = { x: 0, y: 0 };
  let selectionPos = { x: 0, y: 0 };
  let uiState = 'IDLE'; // IDLE | SELECTED | GENERATING | DONE
  let pixelInterval = null;
  let defaultBackendUrl = 'https://ais-dev-ryqomgpoxth3gi5f2w76sv-231963254628.asia-southeast1.run.app/api/generate-image';

  function createOrGetContainer() {
    if (!container) {
      container = document.createElement('div');
      container.className = 'paw-floating-container';
      document.body.appendChild(container);
    }
    return container;
  }

  function hideContainer() {
    uiState = 'IDLE';
    stopPixelLoader();
    if (container) {
      container.style.display = 'none';
      container.innerHTML = '';
    }
  }

  function getBackendUrl(callback) {
    if (typeof chrome !== 'undefined' && chrome.storage && chrome.storage.sync) {
      chrome.storage.sync.get(['backendUrl', 'enabled'], (items) => {
        if (items.enabled === false) {
          callback(null);
          return;
        }
        callback(items.backendUrl || defaultBackendUrl);
      });
    } else {
      callback(defaultBackendUrl);
    }
  }

  // Live mouse cursor tracking - move container seamlessly during GENERATING & DONE states
  window.addEventListener('mousemove', (e) => {
    mousePos = { x: e.clientX, y: e.clientY };

    if ((uiState === 'GENERATING' || uiState === 'DONE') && container && container.style.display !== 'none') {
      container.style.left = `${mousePos.x}px`;
      container.style.top = `${mousePos.y}px`;
    }
  });

  // Handle text selection
  document.addEventListener('mouseup', (e) => {
    // Ignore clicks inside our container
    if (container && container.contains(e.target)) return;

    setTimeout(() => {
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        if (uiState === 'SELECTED') {
          hideContainer();
        }
        return;
      }

      const text = selection.toString().trim();
      if (!text || text.length > 100) return;

      currentSelectionText = text;
      
      // Extract surrounding paragraph context
      try {
        const anchorNode = selection.anchorNode;
        if (anchorNode && anchorNode.parentElement) {
          currentContext = anchorNode.parentElement.textContent || '';
        }
      } catch (err) {
        currentContext = '';
      }

      selectionPos = { x: e.clientX, y: e.clientY };
      uiState = 'SELECTED';

      getBackendUrl((backendUrl) => {
        if (!backendUrl) return; // Disabled
        showActionButtons();
      });
    }, 20);
  });

  // Dismiss on click outside or escape key
  document.addEventListener('mousedown', (e) => {
    if (container && container.contains(e.target)) return;
    if (uiState === 'DONE' || uiState === 'SELECTED') {
      hideContainer();
    }
  });

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      hideContainer();
    }
  });

  function showActionButtons() {
    const el = createOrGetContainer();
    // Action bar stays fixed at the text selection position where mouseup happened
    el.style.left = `${selectionPos.x}px`;
    el.style.top = `${selectionPos.y}px`;
    el.style.display = 'block';

    el.innerHTML = `
      <div class="paw-action-bar">
        <button class="paw-btn paw-btn-copy" id="paw-copy-btn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="9" y="9" width="13" height="13" rx="2" ry="2"></rect><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"></path></svg>
          <span id="paw-copy-txt">Copy</span>
        </button>
        <button class="paw-btn paw-btn-meaning" id="paw-meaning-btn">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="11" cy="11" r="8"></circle><line x1="21" y1="21" x2="16.65" y2="16.65"></line></svg>
          Meaning
        </button>
      </div>
    `;

    document.getElementById('paw-copy-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      navigator.clipboard.writeText(currentSelectionText);
      const txt = document.getElementById('paw-copy-txt');
      if (txt) txt.innerText = 'Copied!';
      setTimeout(() => {
        hideContainer();
      }, 700);
    });

    document.getElementById('paw-meaning-btn')?.addEventListener('click', (e) => {
      e.preventDefault();
      e.stopPropagation();
      startGenerating();
    });
  }

  function startGenerating() {
    uiState = 'GENERATING';
    const el = createOrGetContainer();
    el.style.left = `${mousePos.x}px`;
    el.style.top = `${mousePos.y}px`;

    el.innerHTML = `
      <div class="paw-generating-layout">
        <div class="paw-pixel-grid" id="paw-pixel-grid"></div>
        <div class="paw-skeleton-card">
          <div class="paw-skeleton-line paw-skeleton-line-full"></div>
          <div class="paw-skeleton-line paw-skeleton-line-90"></div>
          <div class="paw-skeleton-line paw-skeleton-line-75"></div>
          <div class="paw-skeleton-img"></div>
        </div>
      </div>
    `;

    startPixelLoader();

    getBackendUrl((backendUrl) => {
      if (!backendUrl) backendUrl = defaultBackendUrl;

      if (typeof chrome !== 'undefined' && chrome.runtime && chrome.runtime.sendMessage) {
        
        function sendWithRetry(retries) {
          chrome.runtime.sendMessage(
            {
              action: 'fetchMeaning',
              prompt: currentSelectionText,
              context: currentContext,
              backendUrl: backendUrl
            },
            (response) => {
              if (chrome.runtime.lastError) {
                console.warn("Message error:", chrome.runtime.lastError.message);
                if (retries > 0) {
                  setTimeout(() => sendWithRetry(retries - 1), 1000);
                } else {
                  console.warn("Retries exhausted, using fallback.");
                  directFetchFallback(backendUrl);
                }
                return;
              }

              if (response && response.success && response.data) {
                preloadAndRender(response.data);
              } else {
                directFetchFallback(backendUrl);
              }
            }
          );
        }
        
        sendWithRetry(2); // Try 3 times total
      } else {
        directFetchFallback(backendUrl);
      }
    });
  }

  function startPixelLoader() {
    stopPixelLoader();
    const gridEl = document.getElementById('paw-pixel-grid');
    if (!gridEl) return;

    const COLS = 6;
    const ROWS = 8;
    const TOTAL = COLS * ROWS;

    gridEl.innerHTML = '';
    for (let i = 0; i < TOTAL; i++) {
      const cell = document.createElement('div');
      cell.className = 'paw-pixel-cell';
      gridEl.appendChild(cell);
    }

    const cells = gridEl.children;

    pixelInterval = setInterval(() => {
      for (let r = 0; r < ROWS; r++) {
        for (let c = 0; c < COLS; c++) {
          const idx = r * COLS + c;
          const cell = cells[idx];
          if (!cell) continue;

          const dx = c - COLS / 2;
          const dy = r - ROWS / 2;
          const isActive = Math.random() > 0.1 && (dx * dx * 1.8 + dy * dy < 14);

          if (isActive) {
            const isWhite = Math.random() < 0.25 && c <= COLS / 2;
            const shades = ['#4a4a4a', '#5c5c5c', '#6d6d6d', '#7e7e7e', '#8f8f8f', '#a1a1a1'];
            const color = isWhite ? '#ffffff' : shades[Math.floor(Math.random() * shades.length)];
            const char = isWhite ? Math.floor(Math.random() * 10).toString() : '';

            cell.style.backgroundColor = color;
            cell.style.color = isWhite ? '#000000' : 'transparent';
            cell.innerText = char;
          } else {
            cell.style.backgroundColor = 'transparent';
            cell.innerText = '';
          }
        }
      }
    }, 120);
  }

  function stopPixelLoader() {
    if (pixelInterval) {
      clearInterval(pixelInterval);
      pixelInterval = null;
    }
  }

  async function getFallbackMeaning(prompt, context) {
    const cleanWord = (prompt || '').trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '');
    const firstWord = cleanWord.split(/\s+/)[0] || 'concept';

    let explanation = '';
    let partOfSpeech = prompt.trim().split(/\s+/).length > 1 ? 'phrase' : 'noun';
    let synonyms = [];
    let imageUrl = null;

    try {
      const dictRes = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord || firstWord)}`);
      if (dictRes.ok) {
        const dictData = await dictRes.json();
        if (Array.isArray(dictData) && dictData.length > 0) {
          const entry = dictData[0];
          if (entry.meanings && entry.meanings.length > 0) {
            const m = entry.meanings[0];
            partOfSpeech = m.partOfSpeech || partOfSpeech;
            if (m.definitions && m.definitions.length > 0) {
              explanation = m.definitions[0].definition;
              if (m.definitions[0].synonyms && m.definitions[0].synonyms.length > 0) {
                synonyms = m.definitions[0].synonyms.slice(0, 4);
              }
            }
            if (synonyms.length === 0 && m.synonyms && m.synonyms.length > 0) {
              synonyms = m.synonyms.slice(0, 4);
            }
          }
        }
      }
    } catch (e) {
      console.warn('Free Dictionary API fallback error:', e);
    }

    if (!explanation) {
      explanation = `Refers to '${prompt}'. ${context ? 'Used in context of "' + context.slice(0, 60) + '..."' : 'A key term or concept.'}`;
      synonyms = [prompt, "concept", "definition", "term"];
    }

    if (!synonyms || synonyms.length === 0) {
      synonyms = [prompt, "meaning", "term", "concept"];
    }

    try {
      const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(firstWord)}&gsrnamespace=6&prop=imageinfo&iiprop=url&format=json&gsrlimit=5&origin=*`;
      const imgRes = await fetch(wikiUrl);
      if (imgRes.ok) {
        const data = await imgRes.json();
        const pages = data.query?.pages;
        if (pages) {
          for (const k of Object.keys(pages)) {
            const info = pages[k].imageinfo?.[0];
            if (info && info.url && (info.url.endsWith('.jpg') || info.url.endsWith('.jpeg') || info.url.endsWith('.png'))) {
              imageUrl = info.url;
              break;
            }
          }
        }
      }
    } catch (e) {
      console.warn('Wikimedia fetch failed:', e);
    }

    if (!imageUrl) {
      imageUrl = `https://loremflickr.com/400/400/${encodeURIComponent(firstWord)}?lock=${Math.floor(Math.random() * 1000)}`;
    }

    return {
      explanation,
      partOfSpeech,
      synonyms,
      imageUrl
    };
  }

  function directFetchFallback(backendUrl) {
    const candidates = [
      backendUrl,
      'https://ais-dev-ryqomgpoxth3gi5f2w76sv-231963254628.asia-southeast1.run.app/api/generate-image',
      'https://ais-pre-ryqomgpoxth3gi5f2w76sv-231963254628.asia-southeast1.run.app/api/generate-image'
    ];

    async function tryUrls(idx) {
      if (idx >= candidates.length) {
        const fallbackData = await getFallbackMeaning(currentSelectionText, currentContext);
        preloadAndRender(fallbackData);
        return;
      }

      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500);

        const res = await fetch(candidates[idx], {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt: currentSelectionText, context: currentContext }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const data = await res.json();
          preloadAndRender(data);
        } else {
          tryUrls(idx + 1);
        }
      } catch (err) {
        tryUrls(idx + 1);
      }
    }

    tryUrls(0);
  }

  function preloadAndRender(data) {
    // Keep pixel loader running continuously until renderCard replaces the HTML!
    if (!data.imageUrl) {
      renderCard(data);
      return;
    }

    const img = new Image();
    let renderDone = false;
    const executeRender = () => {
      if (!renderDone) {
        renderDone = true;
        renderCard(data);
      }
    };

    const timer = setTimeout(executeRender, 1500);
    img.onload = executeRender;
    img.onerror = executeRender;
    img.src = data.imageUrl;
  }

  function renderCard(data) {
    stopPixelLoader();
    uiState = 'DONE';

    const el = createOrGetContainer();
    el.style.left = `${mousePos.x}px`;
    el.style.top = `${mousePos.y}px`;

    const explanation = data.explanation || 'No definition found.';
    const synonyms = data.synonyms || [];
    const partOfSpeech = data.partOfSpeech || '';
    const imageUrl = data.imageUrl;

    let synonymsHtml = '';
    if (synonyms.length > 0) {
      synonymsHtml = `<span class="paw-synonyms-label">Synonyms:</span>` +
        synonyms.map(s => `<span class="paw-synonym-pill">${s}</span>`).join('');
    }

    el.innerHTML = `
      <div class="paw-card">
        <div class="paw-card-header">
          <span class="paw-badge">SnapSense</span>
          <button class="paw-close-btn" id="paw-close-card">&times;</button>
        </div>
        <div class="paw-title-row">
          <span class="paw-term-title">${currentSelectionText}</span>
          ${partOfSpeech ? `<span class="paw-pos-tag">${partOfSpeech}</span>` : ''}
        </div>
        <div class="paw-explanation">${explanation}</div>
        ${synonymsHtml ? `<div class="paw-synonyms-box">${synonymsHtml}</div>` : ''}
        ${imageUrl ? `
          <div class="paw-image-box">
            <img src="${imageUrl}" class="paw-image" alt="${currentSelectionText}" onerror="this.src='https://loremflickr.com/400/400/${encodeURIComponent(currentSelectionText)}?lock=1';" />
          </div>
        ` : ''}
      </div>
    `;

    document.getElementById('paw-close-card')?.addEventListener('click', () => hideContainer());
  }
})();
