async function getContextualImage(prompt: string, context: string) {
  const searchQuery = `${prompt} ${context}`.trim().slice(0, 60);
  console.log(`[Image Search] Query: "${searchQuery}"`);

  // Tier 1: DuckDuckGo Web Image Search
  try {
    const reqUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchQuery)}&iax=images&ia=images`;
    const res1 = await fetch(reqUrl, { 
      headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
        'Accept-Language': 'en-US,en;q=0.9'
      } 
    });
    const html = await res1.text();
    const vqdMatch = html.match(/vqd=["']?([\d-]+)["']?/i);
    if (vqdMatch) {
      const vqd = vqdMatch[1];
      const imgApi = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(searchQuery)}&vqd=${vqd}`;
      const res2 = await fetch(imgApi, { 
        headers: { 
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
          'Referer': 'https://duckduckgo.com/'
        } 
      });
      if (res2.ok) {
        const data = await res2.json();
        if (data.results && data.results.length > 0) {
          // Find first image with valid extension or domain
          const validImg = data.results.find((r: any) => 
            r.image && 
            r.image.startsWith('http') && 
            !r.image.includes('svg')
          );
          if (validImg) {
            console.log(`-> DDG Success:`, validImg.image);
            return validImg.image;
          }
        }
      }
    }
  } catch (e: any) {
    console.error("DDG search failed:", e?.message);
  }

  // Tier 2: Wikimedia Commons Search
  try {
    const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(prompt)}&gsrnamespace=6&prop=imageinfo&iiprop=url&format=json&gsrlimit=5`;
    const res = await fetch(wikiUrl);
    if (res.ok) {
      const data = await res.json();
      const pages = data.query?.pages;
      if (pages) {
        for (const k of Object.keys(pages)) {
          const info = pages[k].imageinfo?.[0];
          if (info && info.url && (info.url.endsWith('.jpg') || info.url.endsWith('.jpeg') || info.url.endsWith('.png'))) {
            console.log(`-> Wiki Commons Success:`, info.url);
            return info.url;
          }
        }
      }
    }
  } catch (e: any) {
    console.error("Wiki search failed:", e?.message);
  }

  // Tier 3: Loremflickr fallback
  const fallback = `https://loremflickr.com/400/400/${encodeURIComponent(prompt)}?lock=${Math.floor(Math.random() * 10000)}`;
  console.log(`-> Fallback:`, fallback);
  return fallback;
}

async function test() {
  await getContextualImage("apple", "eating a red juicy fruit");
  await getContextualImage("apple", "buying an M3 MacBook Pro laptop");
  await getContextualImage("bark", "the dog started to bark loudly at night");
  await getContextualImage("bark", "the outer layer of the tree tree trunk");
}
test();
