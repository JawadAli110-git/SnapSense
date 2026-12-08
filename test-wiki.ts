async function run() {
  const searchKeyword = "apple";
  const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=pageimages&format=json&piprop=original&titles=${encodeURIComponent(searchKeyword)}`;
  const res = await fetch(wikiUrl);
  const data = await res.json();
  const pages = data.query?.pages;
  let imageUrl = null;
  if (pages) {
    const pageId = Object.keys(pages)[0];
    if (pageId && pageId !== '-1' && pages[pageId].original) {
      imageUrl = pages[pageId].original.source;
    }
  }
  console.log("Image URL:", imageUrl);
}
run();
