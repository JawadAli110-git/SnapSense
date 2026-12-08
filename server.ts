import express from 'express';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { GoogleGenAI } from '@google/genai';

async function startServer() {
  const app = express();
  const PORT = 3000;

  app.use(express.json());

  // Serve static extension files directly
  app.use('/extension', express.static(path.join(process.cwd(), 'public', 'extension')));

  // CORS middleware for Chrome Extension cross-origin requests
  app.use((req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    if (req.method === 'OPTIONS') {
      return res.sendStatus(200);
    }
    next();
  });

  const ai = new GoogleGenAI({
    apiKey: process.env.GEMINI_API_KEY,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });

  app.post('/api/generate-image', async (req, res) => {
    try {
      const { prompt } = req.body;
      if (!prompt) {
        return res.status(400).json({ error: 'Prompt is required' });
      }

      console.log('Generating explanation and image prompt for term:', prompt);
      
      let textResponse: any = null;
      let textData: any = {};
      let retries = 3;
      let geminiSuccess = false;

      while (retries > 0 && !geminiSuccess) {
        try {
          textResponse = await ai.models.generateContent({
            model: 'gemini-3.1-flash-lite',
            contents: {
              parts: [
                {
                  text: `Provide a short definition, synonyms, part of speech, and a 'searchKeyword' for the term "${prompt}" based on the following context:\n\nContext: "${req.body.context || ''}"\n\nIf context is empty or unclear, provide the most common usage. The 'searchKeyword' should be a single, highly-visual concrete noun (1-2 words max) that best visually represents this concept for a stock photo search (e.g. if the term is 'happiness', the searchKeyword could be 'smiling'). Return the response as a JSON object with four fields: "explanation" (a short, 1 to 2 line definition), "synonyms" (an array of 3 to 5 string synonyms), "partOfSpeech" (a string indicating the part of speech, e.g. "noun", "verb", "adjective"), and "searchKeyword" (a short string for image search). Do not include any markdown formatting outside the JSON object.`,
                },
              ],
            },
            config: {
              responseMimeType: "application/json",
            }
          });
          geminiSuccess = true;
          
          if (textResponse && textResponse.text) {
            try {
              textData = JSON.parse(textResponse.text);
            } catch (e) {
              textData = { explanation: textResponse.text };
            }
          }
        } catch (geminiError) {
          console.error(`Gemini API call failed (${retries} retries left):`, geminiError);
          retries--;
          if (retries > 0) {
            await new Promise(resolve => setTimeout(resolve, 1000)); // Wait 1s before retry
          } else {
            console.error('All Gemini API retries failed. Using dictionary API fallback.');
            try {
              const cleanWord = (prompt || '').trim().toLowerCase().replace(/[^a-z0-9\s-]/g, '');
              const dictRes = await fetch(`https://api.dictionaryapi.dev/api/v2/entries/en/${encodeURIComponent(cleanWord.split(/\s+/)[0])}`);
              if (dictRes.ok) {
                const dictData = await dictRes.json();
                if (Array.isArray(dictData) && dictData.length > 0 && dictData[0].meanings) {
                  const m = dictData[0].meanings[0];
                  textData = {
                    explanation: m.definitions?.[0]?.definition || `A concept or term referring to '${prompt}'.`,
                    synonyms: m.definitions?.[0]?.synonyms?.slice(0, 4) || m.synonyms?.slice(0, 4) || [prompt, "concept", "meaning"],
                    partOfSpeech: m.partOfSpeech || "noun",
                    searchKeyword: prompt.split(/\s+/)[0]
                  };
                }
              }
            } catch (dictErr) {
              console.error('Dictionary API fallback error:', dictErr);
            }

            if (!textData.explanation) {
              textData = {
                explanation: `Referring to '${prompt}'. ${req.body.context ? 'Used in context of "' + req.body.context.slice(0, 60) + '..."' : 'A key term or concept.'}`,
                synonyms: [prompt, "concept", "term", "meaning"],
                partOfSpeech: prompt.split(' ').length > 1 ? "phrase" : "noun",
                searchKeyword: prompt.split(/\s+/)[0]
              };
            }
          }
        }
      }

      const searchKeyword = textData.searchKeyword || prompt;
      const contextStr = (req.body.context || '').slice(0, 50);
      const searchQuery = `${prompt} ${searchKeyword} ${contextStr}`.trim().slice(0, 60);
      
      let imageUrl = null;

      // Tier 1: Wikimedia Commons Search (Fast & Reliable)
      try {
        const wikiUrl = `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=${encodeURIComponent(searchKeyword)}&gsrnamespace=6&prop=imageinfo&iiprop=url&format=json&gsrlimit=5`;
        const wikiController = new AbortController();
        const wikiTimeout = setTimeout(() => wikiController.abort(), 2000);
        const imgRes = await fetch(wikiUrl, { signal: wikiController.signal });
        clearTimeout(wikiTimeout);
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
      } catch (imgError) {
        console.error("Failed to fetch image from Wikipedia Commons:", imgError);
      }

      // Tier 2: DuckDuckGo Web Image Search (contextual & real web images)
      if (!imageUrl) {
        try {
          const reqUrl = `https://duckduckgo.com/?q=${encodeURIComponent(searchQuery)}&iax=images&ia=images`;
          const ddcController = new AbortController();
          const ddcTimeout = setTimeout(() => ddcController.abort(), 2000);
          const res1 = await fetch(reqUrl, { signal: ddcController.signal, 
            headers: { 
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
              'Accept-Language': 'en-US,en;q=0.9'
            } 
          });
          clearTimeout(ddcTimeout);
          const html = await res1.text();
          const vqdMatch = html.match(/vqd=["']?([\d-]+)["']?/i);
          if (vqdMatch) {
            const vqd = vqdMatch[1];
            const imgApi = `https://duckduckgo.com/i.js?l=us-en&o=json&q=${encodeURIComponent(searchQuery)}&vqd=${vqd}`;
            const ddcImgController = new AbortController();
            const ddcImgTimeout = setTimeout(() => ddcImgController.abort(), 2000);
            const res2 = await fetch(imgApi, { signal: ddcImgController.signal, 
              headers: { 
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
                'Referer': 'https://duckduckgo.com/'
              } 
            });
            clearTimeout(ddcImgTimeout);
            if (res2.ok) {
              const data = await res2.json();
              if (data.results && data.results.length > 0) {
                const validImg = data.results.find((r: any) => 
                  r.image && 
                  r.image.startsWith('http') && 
                  !r.image.includes('.svg')
                );
                if (validImg) {
                  imageUrl = validImg.image;
                }
              }
            }
          }
        } catch (imgError) {
          console.error("Failed to fetch image from DuckDuckGo:", imgError);
        }
      }

      // Tier 3: Loremflickr fallback
      if (!imageUrl) {
        imageUrl = `https://loremflickr.com/400/400/${encodeURIComponent(searchKeyword)},all/all?lock=${Math.floor(Math.random() * 100000)}`;
      }

      try {
        res.json({ 
          imageUrl, 
          explanation: textData.explanation || textResponse.text,
          synonyms: textData.synonyms || [],
          partOfSpeech: textData.partOfSpeech || null
        });
      } catch (e) {
        console.error('Failed to parse text response as JSON:', textResponse.text);
        res.json({ imageUrl, explanation: textResponse.text, synonyms: [], partOfSpeech: null });
      }
    } catch (error: any) {
      console.error('Image generation error:', error);
      res.status(500).json({ error: error.message || 'Failed to generate image' });
    }
  });

  app.post('/api/generate-content', async (req, res) => {
    try {
      const { query } = req.body;
      if (!query) {
        return res.status(400).json({ error: 'Query is required' });
      }

      console.log('Generating content for:', query);
      const response = await ai.models.generateContent({
        model: 'gemini-3.1-flash-lite',
        contents: {
          parts: [
            {
              text: `Write a detailed article about "${query}". Return the response as a JSON object with two fields: "title" (a suitable title) and "paragraphs" (an array of strings, where each string is a paragraph of the article, at least 5 paragraphs). Do not include any markdown formatting outside the JSON object.`,
            },
          ],
        },
        config: {
            responseMimeType: "application/json",
        }
      });

      const text = response.text;
      if (text) {
        try {
          const parsed = JSON.parse(text);
          res.json(parsed);
        } catch (e) {
             res.status(500).json({ error: 'Failed to parse JSON response' });
        }
      } else {
        res.status(500).json({ error: 'No text content found' });
      }
    } catch (error: any) {
      console.error('Content generation error:', error);
      res.status(500).json({ error: error.message || 'Failed to generate content' });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), 'dist');
    app.use(express.static(distPath));
    app.get('*', (req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://localhost:${PORT}`);
  });
}

startServer();
