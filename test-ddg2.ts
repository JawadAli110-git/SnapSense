async function fetchImageForContext(prompt: string, context: string) {
  // Use Gemini to get a concise 2-3 word visual search query based on word + context
  // Then search DDG images
  const searchQuery = `${prompt} ${context}`.slice(0, 50);
  console.log("Searching DDG for:", searchQuery);
  
  try {
    const reqUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchQuery)}&iax=images&ia=images`;
    const res1 = await fetch(reqUrl, { 
      headers: { 
        'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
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
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Referer': 'https://duckduckgo.com/'
        } 
      });
      const data = await res2.json();
      if (data.results && data.results.length > 0) {
        // Pick top valid image
        const img = data.results.find((r: any) => r.image && r.image.startsWith('http'));
        if (img) {
          console.log(`FOUND:`, img.image);
          return img.image;
        }
      }
    }
  } catch (e) {
    console.error("DDG error:", e);
  }
  return null;
}

async function run() {
  await fetchImageForContext("Apple", "I bought a new iPhone from Apple company");
  await fetchImageForContext("Apple", "I ate a fresh red apple for breakfast");
  await fetchImageForContext("Java", "I am writing a Java code backend function");
}
run();
