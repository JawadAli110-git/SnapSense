import { GoogleGenAI } from "@google/genai";
import * as dotenv from "dotenv";
dotenv.config();
const ai = new GoogleGenAI({apiKey: process.env.GEMINI_API_KEY});
async function run() {
  const models = await ai.models.list();
  for (const model of models) {
    if (model.name?.includes('image')) console.log(model.name);
  }
}
run();
