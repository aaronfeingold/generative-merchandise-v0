import { GoogleGenerativeAI } from "@google/generative-ai";
import { TrendItem, GenerateProductsResponse } from "./types.js";
import { getTextGenerationModel } from "./model-config.js";

// OpenAI client type (dynamic import)
interface OpenAIClient {
  chat: {
    completions: {
      create(params: any): Promise<any>;
    };
  };
}

export class GenerateProducts {
  private genAI?: GoogleGenerativeAI;
  private openAI?: OpenAIClient;
  private useOpenAI: boolean;

  constructor(apiKey: string, useOpenAI: boolean = false) {
    this.useOpenAI = useOpenAI;

    if (useOpenAI) {
      // OpenAI client will be initialized lazily
      this.openAI = undefined;
    } else {
      this.genAI = new GoogleGenerativeAI(apiKey);
    }
  }

  private async initializeOpenAI(apiKey: string): Promise<void> {
    if (this.openAI) return;

    try {
      const { default: OpenAI } = await import("openai");
      this.openAI = new OpenAI({ apiKey }) as OpenAIClient;
    } catch (error) {
      throw new Error(
        "OpenAI library not available. Install with: npm install openai"
      );
    }
  }

  createPrompt(trendList: TrendItem[]): string {
    const trendJson = JSON.stringify(trendList, null, 2);

    return `You are a digital artist creating artwork concepts from trending keywords.

You are given trending keywords with search volumes: ${trendJson}

These keywords represent popular search terms. For each keyword, create a product concept focused on DIGITAL ART and DESIGN.

For each keyword:
1. Create 3 catchy, Gen Z-oriented slogans that play with the concept
2. Choose the best slogan
3. Generate a product title (under 60 characters) that's catchy and clear
4. Write a product description (1-2 short paragraphs) that's playful, ironic, and appeals to Gen Z aesthetics
5. Create max 15 comma-separated tags that prioritize:
   - The original trending keyword
   - Related artistic/aesthetic concepts (e.g., "minimalist", "grunge", "vaporwave")
   - Style descriptors and visual terms
   - Gen Z cultural references
   - Color and mood descriptors

IMPORTANT - NEVER include these product tags:
- t-shirt, tee, shirt, clothing, apparel
- graphic tee, merchandise, merch
- Any physical product references

Focus tags on: artwork concepts, aesthetics, visual styles, trending topics, cultural references.

Output as JSON array with fields: index, keyword, slogan, product_title, product_description, tags, timestamp.`;
  }

  async generateProducts(
    trendList: TrendItem[],
    apiKey: string,
    model?: string
  ): Promise<GenerateProductsResponse> {
    const prompt = this.createPrompt(trendList);

    if (this.useOpenAI) {
      await this.initializeOpenAI(apiKey);

      if (!this.openAI) {
        throw new Error("OpenAI client not initialized");
      }

      const result = await this.openAI.chat.completions.create({
        model: model || getTextGenerationModel("openai"),
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
        temperature: 0.7,
        max_tokens: 4000,
      });

      return {
        prompt,
        response: result.choices[0].message.content || "",
        usage: result.usage
          ? {
              promptTokenCount: result.usage.prompt_tokens,
              candidatesTokenCount: result.usage.completion_tokens,
              totalTokenCount: result.usage.total_tokens,
            }
          : undefined,
      };
    } else {
      if (!this.genAI) {
        throw new Error("Gemini client not initialized");
      }

      const genModel = this.genAI.getGenerativeModel({
        model: model || getTextGenerationModel("gemini"),
      });

      const result = await genModel.generateContent({
        contents: [{ role: "user", parts: [{ text: prompt }] }],
        generationConfig: {
          temperature: 0.7,
          maxOutputTokens: 8192,
        },
      });

      const response = await result.response;

      return {
        prompt,
        response: response.text(),
        usage: response.usageMetadata
          ? {
              promptTokenCount: response.usageMetadata.promptTokenCount,
              candidatesTokenCount: response.usageMetadata.candidatesTokenCount,
              totalTokenCount: response.usageMetadata.totalTokenCount,
            }
          : undefined,
      };
    }
  }
}
