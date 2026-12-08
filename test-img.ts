async function testWiki(query: string) {
  // Wikimedia Commons Search API
  const url = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(query)}&gsrnamespace=6&prop=imageinfo&iiprop=url|dimensions&format=json&gsrlimit=5`;
  try {
    const res = await fetch(url);
    const data = await res.json();
    const pages = data.query?.pages;
    if (pages) {
      for (const k of Object.keys(pages)) {
        const info = pages[k].imageinfo?.[0];
        if (info && info.url && (info.url.endsWith('.jpg') || info.url.endsWith('.png') || info.url.endsWith('.jpeg'))) {
          console.log(`Wiki Commons [${query}]:`, info.url);
          return info.url;
        }
      }
    }
  } catch (e) {
    console.error(e);
  }
  return null;
}

async function testUnsplash(query: string) {
  // Pollinations flux model or turbo model
  const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(query)}?width=400&height=400&nologo=true&model=turbo`;
  const start = Date.now();
  try {
    const res = await fetch(url);
    console.log(`Pollinations Turbo [${query}] status:`, res.status, `Time: ${Date.now() - start}ms`);
  } catch (e) {
    console.error(e);
  }
}

async function run() {
  await testWiki("red apple fruit");
  await testWiki("smiling happy person");
  await testUnsplash("a fresh red apple sitting on a wooden table");
}
run();
