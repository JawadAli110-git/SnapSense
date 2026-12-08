// Background service worker for SnapSense extension

chrome.runtime.onInstalled.addListener(() => {
  console.log('SnapSense extension installed successfully.');
  // Set default settings
  chrome.storage.sync.set({
    enabled: true,
    backendUrl: 'https://ais-dev-ryqomgpoxth3gi5f2w76sv-231963254628.asia-southeast1.run.app/api/generate-image'
  });
});

async function getFallbackMeaning(prompt, context) {
  const cleanWord = (prompt || '').trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '');
  const firstWord = cleanWord.split(/\s+/)[0] || 'concept';

  let explanation = '';
  let partOfSpeech = prompt.trim().split(/\s+/).length > 1 ? 'phrase' : 'noun';
  let synonyms = [];
  let imageUrl = null;

  // 1. Fetch from Free Dictionary API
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

  // 2. Ensure explanation and synonyms are clean and meaningful
  if (!explanation) {
    explanation = `Refers to '${prompt}'. ${context ? 'Used in the context of "' + context.slice(0, 60) + '..."' : 'A key term or concept.'}`;
    synonyms = [prompt, "concept", "definition", "term"];
  }

  if (!synonyms || synonyms.length === 0) {
    synonyms = [prompt, "meaning", "term", "concept"];
  }

  // 3. Fetch Image from Wikimedia Commons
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

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'fetchMeaning') {
    const { prompt, context, backendUrl } = request;
    
    const candidates = [
      backendUrl,
      'https://ais-dev-ryqomgpoxth3gi5f2w76sv-231963254628.asia-southeast1.run.app/api/generate-image',
      'https://ais-pre-ryqomgpoxth3gi5f2w76sv-231963254628.asia-southeast1.run.app/api/generate-image',
      'http://localhost:3000/api/generate-image'
    ].filter(Boolean);

    const urls = Array.from(new Set(candidates));

    async function tryFetchSequence(index) {
      if (index >= urls.length) {
        // Server unreachable or sleeping - execute instant dictionary fallback
        const fallbackData = await getFallbackMeaning(prompt, context);
        sendResponse({ success: true, data: fallbackData });
        return;
      }

      const targetUrl = urls[index];
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 3500); // 3.5s timeout for fast response

        const res = await fetch(targetUrl, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ prompt, context }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (!res.ok) {
          throw new Error(`HTTP ${res.status}`);
        }

        const data = await res.json();
        if (data && (data.explanation || data.imageUrl)) {
          sendResponse({ success: true, data, usedUrl: targetUrl });
        } else {
          throw new Error('Empty payload');
        }
      } catch (err) {
        console.warn(`Endpoint attempt ${targetUrl} failed:`, err);
        tryFetchSequence(index + 1);
      }
    }

    tryFetchSequence(0);
    return true; // Keep message channel open
  }
});

