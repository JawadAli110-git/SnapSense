async function testDDG(query: string) {
  try {
    // DDG image search token fetch
    const reqUrl = `https://duckduckgo.com/?q=${encodeURIComponent(query)}`;
    const res1 = await fetch(reqUrl, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
    const html = await res1.text();
    const vqdMatch = html.match(/vqd=([\d-]+)/);
    if (vqdMatch) {
      const vqd = vqdMatch[1];
      const imgApi = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(query)}&vqd=${vqd}`;
      const res2 = await fetch(imgApi, { headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64)' } });
      const data = await res2.json();
      if (data.results && data.results.length > 0) {
        console.log(`DDG Image [${query}]:`, data.results[0].image);
        return data.results[0].image;
      }
    }
  } catch (e) {
    console.error("DDG error:", e);
  }
  return null;
}

async function run() {
  await testDDG("red apple fruit photo");
  await testDDG("happy person smiling photo");
}
run();
