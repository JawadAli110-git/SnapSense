import { GoogleGenAI } from "@google/genai";
import * as dotenv from "dotenv";
dotenv.config();
const ai = new GoogleGenAI({apiKey: process.env.GEMINI_API_KEY});
async function run() {
  try {
    const response = await ai.models.generateContent({
      model: 'gemini-3.1-pro-image',
      contents: { parts: [{ text: 'an apple' }] },
      config: { imageConfig: { aspectRatio: '1:1' } }
    });
    console.log("Success!");
  } catch (e) {
    console.error(e.message);
  }
}
run();
