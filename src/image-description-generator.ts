import { GoogleGenerativeAI } from "@google/generative-ai";
import { Product, ImageDescriptionResponse } from "./types.js";
import { getTextGenerationModel } from "./model-config.js";

// OpenAI client type (dynamic import)
interface OpenAIClient {
  chat: {
    completions: {
      create(params: any): Promise<any>;
    };
  };
}

export function createImageDescriptionPrompt(productList: Product[]): string {
  const productJson = JSON.stringify(productList, null, 2);

  const promptTemplate = `You are an artist creating artwork descriptions for standalone digital art designs that will be printed on products.

CRITICAL: You are describing the DESIGN/ARTWORK itself - imagine you're describing a flat graphic design, pattern, or illustration that exists on its own. DO NOT describe products, clothing, or physical objects.

You are given products with keywords, slogans, titles, and descriptions: ${productJson}

For each product, create a visual description of standalone artwork that captures the concept.

NEVER describe any of these:
- T-shirts, clothing, garments, or apparel of any kind
- People wearing anything
- Physical products or merchandise
- Product photography or mockups
- 3D objects or realistic items that would be "too real" for printing

ALWAYS describe these instead:
- Abstract patterns, shapes, and compositions
- Flat graphic designs and illustrations
- Digital art elements: lines, colors, textures
- Stylized symbols, icons, or artistic representations
- 2D visual concepts that work well as printed designs

Think "What would this look like as a graphic design file?" NOT "What would this look like as a photo?"

Focus on: color palettes, artistic styles (minimalist, abstract, geometric, etc.), visual elements, composition, and mood.

Add the image_description to each product object and output as JSON with fields: index, keyword, slogan, product_title, product_description, tags, image_description, timestamp.`;

  return promptTemplate;
}

export class ImageDescriptionGenerator {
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

  createPrompt(productList: Product[]): string {
    return createImageDescriptionPrompt(productList);
  }

  async generateImageDescriptions(
    productList: Product[],
    apiKey: string,
    model?: string
  ): Promise<ImageDescriptionResponse> {
    const prompt = this.createPrompt(productList);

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
        temperature: 0.8,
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
          temperature: 0.8,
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

// Sample product data for testing
const sampleProductData: Product[] = [
  {
    index: 3,
    keyword: "flowers",
    slogan: "Stop and Smell the Wi-Fi",
    product_title: "Digital Blooms & Wi-Fi Dreams",
    product_description:
      "Ever seen a flower pixelate? Now you have. This design fuses nature with tech irony—perfect for those who love dopamine decor and glitchcore aesthetics. Rock this floral static to signal you're vibing in both digital and natural realms.",
    tags: "flowers,glitchcore,aesthetic blooms,digital garden,pixel flowers,gen z humor,funny floral shirt,alt fashion,dopamine decor,trippy art,botanical chaos,vaporwave floral,net art tee,cottagecore remix,ai art gift",
    timestamp: "2025-08-01T06:28:39.434390+00:00",
  },
  {
    index: 6,
    keyword: "ram",
    slogan: "I Need More RAM... Spiritually",
    product_title: "RAM Is My Spirit Animal",
    product_description:
      "RAM the animal or RAM the tech? Why not both. This ironic masterpiece blends a majestic ram with circuit board halos—perfect for techy spiritualists or anyone running on 3 tabs too many. Embrace your inner beast with byte-sized wisdom.",
    tags: "ram,techcore,fuzzy beast,ai aesthetic,funny spiritual shirt,alt humor tee,circuit chaos,zoom fatigue art,nerdcore fashion,ironic animal shirt,cyber zodiac,digital overload,glitch beast,ram spirit,gen z techwear",
    timestamp: "2025-08-01T06:28:39.434390+00:00",
  },
];

async function main() {
  // Check for API key
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    console.error("Error: GEMINI_API_KEY environment variable is required");
    process.exit(1);
  }

  // Generate the prompt
  const finalPrompt = createImageDescriptionPrompt(sampleProductData);

  // Print prompt
  console.log(finalPrompt);

  // Generate image descriptions using AI
  const generator = new ImageDescriptionGenerator(apiKey);
  const result = await generator.generateImageDescriptions(
    sampleProductData,
    apiKey
  );

  console.log("\n=== AI Generated Image Descriptions ===");
  console.log(result.response);

  if (result.usage) {
    console.log("\n=== Token Usage ===");
    console.log(`Prompt tokens: ${result.usage.promptTokenCount}`);
    console.log(`Response tokens: ${result.usage.candidatesTokenCount}`);
    console.log(`Total tokens: ${result.usage.totalTokenCount}`);
  }

  return result;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { main };
