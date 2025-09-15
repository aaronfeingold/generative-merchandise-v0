import { GoogleGenerativeAI } from "@google/generative-ai";
import { platformConfig } from "./platform-config.js";
import {
  ProductWithImageDescription,
  ProductWithImage,
  ImageGenerationResponse,
  ImageSpecs,
  DesignConstraints,
  RateLimits,
} from "./types.js";
import { getImageGenerationModel } from "./model-config.js";

// OpenAI types
interface OpenAIClient {
  images: {
    generate(params: {
      model: string;
      prompt: string;
      size: string;
      quality: string;
      n: number;
    }): Promise<{
      data: Array<{ url: string }>;
    }>;
  };
}

export function createImageGenerationPrompt(
  productList: ProductWithImageDescription[]
): string {
  const productJson = JSON.stringify(productList, null, 2);
  const promptConfig = platformConfig.getPromptConfig();
  const imageSpecs = platformConfig.getImageSpecs();

  const promptTemplate = `You are a graphic designer.

You are given a JSON array of a list of product objects with index, keyword, slogan, product_title, product_description, tags, image_description, and timestamp.

${productJson}

For each image description:

{image_description}

**Create image**
Use a centered layout on a square canvas.
Keep the background simple or solid-colored.
${promptConfig.designStyle}:
${promptConfig.specifications.map((spec) => `  - ${spec}`).join("\n")}
${promptConfig.constraints.join("\n")}

Add the image to the trend object and return the object with keys of index, keyword, slogan, product_title, product_description, tags, image_description, image, timestamp.`;

  return promptTemplate;
}

export class ImageGenerationAgent {
  private provider: "DALLE" | "GEMINI";
  private apiKey: string;
  private openaiClient?: OpenAIClient;
  private geminiClient?: GoogleGenerativeAI;
  private imageSpecs: ImageSpecs;
  private designConstraints: DesignConstraints;
  private rateLimits: RateLimits;

  constructor(provider: "DALLE" | "GEMINI", apiKey: string) {
    this.provider = provider;
    this.apiKey = apiKey;

    // Image specifications from platform configuration
    const configSpecs = platformConfig.getImageSpecs();
    this.imageSpecs = {
      resolution: configSpecs.resolution,
      aspect_ratio: configSpecs.aspectRatio,
      format: configSpecs.format,
      color_space: "sRGB", // Upload as RGB, design considerations for CMYK
      dpi: configSpecs.dpi,
    };

    // Design constraints
    this.designConstraints = {
      layout: "centered",
      background_style: "solid",
      contrast: "high",
      exclude_elements: ["realistic_faces", "text", "people"],
      style_guide: "bold_minimal",
    };

    // Rate limits from platform configuration
    const rateLimits = platformConfig.getRateLimits();
    this.rateLimits = {
      per_hour:
        provider === "DALLE"
          ? rateLimits.dalle.perHour
          : rateLimits.gemini.perHour,
      per_day:
        provider === "DALLE"
          ? rateLimits.dalle.perDay
          : rateLimits.gemini.perDay,
      backoff_strategy: "exponential",
    };

    // Initialize the appropriate client
    if (provider === "DALLE") {
      // We'll initialize the OpenAI client when needed to avoid import errors
      this.openaiClient = undefined;
    } else if (provider === "GEMINI") {
      this.geminiClient = new GoogleGenerativeAI(apiKey);
    }
  }

  createPrompt(productList: ProductWithImageDescription[]): string {
    return createImageGenerationPrompt(productList);
  }

  enhanceImageDescription(imageDescription: string): string {
    const promptConfig = platformConfig.getPromptConfig();
    const imageSpecs = platformConfig.getImageSpecs();
    const platformName = platformConfig.getPlatformName();

    const constraints = [
      `Centered composition on ${imageSpecs.resolution} portrait canvas (${imageSpecs.aspectRatio} aspect ratio)`,
      ...promptConfig.specifications,
      ...promptConfig.constraints,
      `Optimized for ${platformName} print quality and visibility`,
    ];

    return `${imageDescription}\n\nSTYLE CONSTRAINTS: ${constraints.join(
      ", "
    )}`;
  }

  private async initializeOpenAIClient(): Promise<void> {
    if (this.openaiClient) return;

    try {
      // Dynamic import to avoid requiring OpenAI if not using DALLE
      const { default: OpenAI } = await import("openai");
      this.openaiClient = new OpenAI({ apiKey: this.apiKey }) as OpenAIClient;
    } catch (error) {
      throw new Error(
        "OpenAI library not available. Install with: npm install openai"
      );
    }
  }

  async generateImagesDALLE(
    productList: ProductWithImageDescription[]
  ): Promise<ProductWithImage[]> {
    await this.initializeOpenAIClient();

    if (!this.openaiClient) {
      throw new Error(
        "OpenAI client not initialized. Please install openai package and provide API key."
      );
    }

    const updatedProducts: ProductWithImage[] = [];

    for (const product of productList) {
      try {
        const enhancedDescription = this.enhanceImageDescription(
          product.image_description
        );

        console.log(
          `Generating DALLE image for product ${product.index}: ${product.keyword}`
        );

        const response = await this.openaiClient.images.generate({
          model: getImageGenerationModel("openai"),
          prompt: enhancedDescription,
          size: "1024x1792", // Closest to 3:4 portrait ratio (DALLE-3 limitation)
          quality: "hd",
          n: 1,
        });

        const productWithImage: ProductWithImage = {
          ...product,
          image: response.data[0].url,
        };

        updatedProducts.push(productWithImage);

        // Add delay to respect rate limits
        await this.sleep(2000); // 2 second delay between requests
      } catch (error) {
        console.error(
          `Error generating DALLE image for product ${product.index}:`,
          error
        );
        const productWithError: ProductWithImage = {
          ...product,
          image: `Error: ${
            error instanceof Error ? error.message : String(error)
          }`,
        };
        updatedProducts.push(productWithError);
      }
    }

    return updatedProducts;
  }

  async generateImagesGemini(
    productList: ProductWithImageDescription[]
  ): Promise<ProductWithImage[]> {
    if (!this.geminiClient) {
      throw new Error("Gemini client not initialized.");
    }

    const updatedProducts: ProductWithImage[] = [];

    for (const product of productList) {
      try {
        const enhancedDescription = this.enhanceImageDescription(
          product.image_description
        );

        console.log(
          `Generating Gemini 2.0 Flash image for product ${product.index}: ${product.keyword}`
        );

        // Use Gemini 2.0 Flash for image generation
        const model = this.geminiClient.getGenerativeModel({
          model: getImageGenerationModel("gemini"),
        });

        const result = await model.generateContent({
          contents: [
            {
              role: "user",
              parts: [
                {
                  text: `Generate an image based on this description: ${enhancedDescription}`,
                },
              ],
            },
          ],
          generationConfig: {
            temperature: 0.8,
            maxOutputTokens: 8192,
          },
        });

        const response = await result.response;

        // Check if the response contains image data
        const candidates = response.candidates;
        if (candidates && candidates.length > 0) {
          const candidate = candidates[0];
          if (candidate.content?.parts) {
            // Look for image parts in the response
            const imagePart = candidate.content.parts.find(
              (part: any) => part.inlineData
            );

            if (imagePart && imagePart.inlineData) {
              // Convert base64 image data to data URL
              const imageUrl = `data:${imagePart.inlineData.mimeType};base64,${imagePart.inlineData.data}`;

              const productWithImage: ProductWithImage = {
                ...product,
                image: imageUrl,
              };

              updatedProducts.push(productWithImage);
            } else {
              // If no image generated, fall back to enhanced prompt
              console.warn(
                `No image generated for product ${product.index}, using enhanced prompt`
              );
              const productWithImage: ProductWithImage = {
                ...product,
                image: `GEMINI_ENHANCED_PROMPT: ${enhancedDescription}`,
              };
              updatedProducts.push(productWithImage);
            }
          }
        } else {
          throw new Error("No response candidates received from Gemini");
        }

        // Add delay to respect rate limits
        await this.sleep(1000);
      } catch (error) {
        console.error(
          `Error generating Gemini image for product ${product.index}:`,
          error
        );

        // Fallback to enhanced prompt on error
        const enhancedDescription = this.enhanceImageDescription(
          product.image_description
        );
        const productWithError: ProductWithImage = {
          ...product,
          image: `GEMINI_FALLBACK_PROMPT: ${enhancedDescription} | Error: ${
            error instanceof Error ? error.message : String(error)
          }`,
        };
        updatedProducts.push(productWithError);
      }
    }

    return updatedProducts;
  }

  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  async processProducts(
    productList: ProductWithImageDescription[]
  ): Promise<ImageGenerationResponse> {
    const errors: string[] = [];

    try {
      let products: ProductWithImage[];

      if (this.provider === "DALLE") {
        products = await this.generateImagesDALLE(productList);
      } else {
        products = await this.generateImagesGemini(productList);
      }

      return {
        products,
        provider: this.provider,
        specs: this.imageSpecs,
        constraints: this.designConstraints,
        errors: errors.length > 0 ? errors : undefined,
      };
    } catch (error) {
      const errorMsg = error instanceof Error ? error.message : String(error);
      errors.push(errorMsg);

      return {
        prompt: this.createPrompt(productList),
        provider: this.provider,
        specs: this.imageSpecs,
        constraints: this.designConstraints,
        errors,
      };
    }
  }
}

// Work distribution function to split products between DALLE and Gemini
export function distributeWork(
  productList: ProductWithImageDescription[],
  dalleRatio: number = 0.5
): {
  dalleProducts: ProductWithImageDescription[];
  geminiProducts: ProductWithImageDescription[];
} {
  const shuffled = [...productList].sort(() => Math.random() - 0.5);
  const dalleCount = Math.floor(shuffled.length * dalleRatio);

  return {
    dalleProducts: shuffled.slice(0, dalleCount),
    geminiProducts: shuffled.slice(dalleCount),
  };
}

// Main processing function that uses both providers
export async function processWithBothProviders(
  productList: ProductWithImageDescription[],
  dalleApiKey: string,
  geminiApiKey: string,
  dalleRatio: number = 0.5
): Promise<{
  dalleResults: ImageGenerationResponse;
  geminiResults: ImageGenerationResponse;
  combinedProducts: ProductWithImage[];
}> {
  const { dalleProducts, geminiProducts } = distributeWork(
    productList,
    dalleRatio
  );

  console.log(
    `Distributing work: ${dalleProducts.length} to DALLE, ${geminiProducts.length} to Gemini`
  );

  // Process with both providers in parallel
  const [dalleResults, geminiResults] = await Promise.all([
    dalleProducts.length > 0
      ? new ImageGenerationAgent("DALLE", dalleApiKey).processProducts(
          dalleProducts
        )
      : Promise.resolve({
          products: [],
          provider: "DALLE",
          specs: {} as ImageSpecs,
          constraints: {} as DesignConstraints,
        }),
    geminiProducts.length > 0
      ? new ImageGenerationAgent("GEMINI", geminiApiKey).processProducts(
          geminiProducts
        )
      : Promise.resolve({
          products: [],
          provider: "GEMINI",
          specs: {} as ImageSpecs,
          constraints: {} as DesignConstraints,
        }),
  ]);

  // Combine results
  const combinedProducts: ProductWithImage[] = [
    ...(dalleResults.products || []),
    ...(geminiResults.products || []),
  ].sort((a, b) => a.index - b.index); // Sort by original index

  return {
    dalleResults,
    geminiResults,
    combinedProducts,
  };
}

// Sample data for testing
const sampleProductData: ProductWithImageDescription[] = [
  {
    index: 3,
    keyword: "flowers",
    slogan: "Stop and Smell the Wi-Fi",
    product_title: "Digital Blooms & Wi-Fi Dreams",
    product_description:
      "Ever seen a flower pixelate? Now you have. This design fuses nature with tech irony—perfect for those who love dopamine decor and glitchcore aesthetics. Rock this floral static to signal you're vibing in both digital and natural realms.",
    tags: "flowers,glitchcore,aesthetic blooms,digital garden,pixel flowers,gen z humor,funny floral shirt,alt fashion,dopamine decor,trippy art,botanical chaos,vaporwave floral,net art tee,cottagecore remix,ai art gift",
    image_description:
      "A surreal flower field where petals are made of circuit boards and pixelated data streams. A soft pink and electric blue palette dominates the scene. Wi-Fi signals gently radiate from blooming flowers, while a soft glitch effect distorts the edges. The sky fades into vaporwave purple, with digital clouds shaped like hearts and emojis. A holographic butterfly flutters nearby, leaving a trail of code.",
    timestamp: "2025-08-01T06:28:39.434390+00:00",
  },
];

async function main() {
  // Check for API keys
  const dalleApiKey = process.env.OPENAI_API_KEY;
  const geminiApiKey = process.env.GEMINI_API_KEY;

  if (!dalleApiKey && !geminiApiKey) {
    console.error(
      "Error: At least one API key (OPENAI_API_KEY or GEMINI_API_KEY) is required"
    );
    process.exit(1);
  }

  console.log("Testing image generation with sample data...");

  if (dalleApiKey && geminiApiKey) {
    // Use both providers
    const results = await processWithBothProviders(
      sampleProductData,
      dalleApiKey,
      geminiApiKey
    );
    console.log("Combined results:", results.combinedProducts);
  } else if (dalleApiKey) {
    // Use only DALLE
    const agent = new ImageGenerationAgent("DALLE", dalleApiKey);
    const result = await agent.processProducts(sampleProductData);
    console.log("DALLE results:", result);
  } else if (geminiApiKey) {
    // Use only Gemini
    const agent = new ImageGenerationAgent("GEMINI", geminiApiKey);
    const result = await agent.processProducts(sampleProductData);
    console.log("Gemini results:", result);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main();
}

export { main };
