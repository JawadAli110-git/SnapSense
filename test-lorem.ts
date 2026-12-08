import { GoogleGenAI } from "@google/genai";
import * as dotenv from "dotenv";
dotenv.config();
const ai = new GoogleGenAI({apiKey: process.env.GEMINI_API_KEY});
async function run() {
  const response = await ai.models.generateContent({
    model: 'gemini-3.1-flash-lite',
    contents: { parts: [{ text: `Extract the single most concrete, highly-visual search keyword (1-2 words max) that best represents this concept for a stock photo search.
    
Concept: "happiness"
Context: "I feel happiness"
Keyword:` }] }
  });
  console.log(response.text);
}
run();
