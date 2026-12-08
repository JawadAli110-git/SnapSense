async function run() {
  const searchKeyword = "apple";
  const wikiUrl = `https://en.wikipedia.org/w/api.php?action=query&prop=pageimages&format=json&piprop=original&titles=${encodeURIComponent(searchKeyword)}`;
  const res = await fetch(wikiUrl);
  const data = await res.json();
  console.log("Data:", JSON.stringify(data, null, 2));
}
run();
