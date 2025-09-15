import { scrapeTrendsWithRetry } from "./scraper.js";
import { GenerateProducts } from "./generate-products.js";
import { ImageDescriptionGenerator } from "./image-description-generator.js";
import { ImageGenerationAgent } from "./image-generator.js";
import { FileOutputManager, formatFileSize } from "./file-output.js";
import { Command } from "commander";
import { config } from "dotenv";
import { getAllModels } from "./model-config.js";
import {
  TrendRow,
  TrendItem,
  Product,
  ProductWithImageDescription,
  ProductWithImage,
  KeywordsFile,
} from "./types.js";

// Load environment variables from .env file
config();

// Setup CLI
const program = new Command();
program
  .name("trend-ai")
  .description("AI-powered trend analysis and product generation")
  .version("1.0.0")
  .option(
    "--save-files",
    "Save generated images and metadata to local files for manual upload"
  )
  .option(
    "--output-products",
    "Stop after generating products and image descriptions, output JSON for manual image generation"
  )
  .option(
    "--keywords-file <path>",
    "Use keywords from JSON file instead of scraping trends"
  )
  .option(
    "--openai-only",
    "Use OpenAI for all text generation (product ideas and image descriptions)"
  )
  .option(
    "--gemini-images",
    "Use Gemini 2.5 Flash for image generation instead of DALLE-3"
  );

try {
  program.parse(process.argv);
} catch (error) {
  console.error("Error parsing command line arguments:", error);
  process.exit(1);
}

function convertTrendRowToTrendItem(trendRow: TrendRow): TrendItem {
  // Convert string values to numbers, handling non-numeric cases
  const parseNumber = (value: string): number => {
    if (value === "--" || value === "") return 0;
    // Remove commas from numbers like "2,240,000"
    const cleanValue = value.replace(/,/g, "");
    const parsed = parseInt(cleanValue, 10);
    return isNaN(parsed) ? 0 : parsed;
  };

  return {
    index: parseNumber(trendRow.index),
    keyword: trendRow.keyword,
    url: trendRow.url,
    avgMonthlySearches: parseNumber(trendRow.avgMonthlySearches),
    result: trendRow.result,
    category: trendRow.category,
    timestamp: trendRow.timestamp,
  };
}

async function loadKeywordsFromFile(filePath: string): Promise<TrendItem[]> {
  try {
    const fs = await import("fs/promises");
    const fileContent = await fs.readFile(filePath, "utf-8");
    const keywordsData: KeywordsFile = JSON.parse(fileContent);

    if (!keywordsData.keywords || !Array.isArray(keywordsData.keywords)) {
      throw new Error("JSON file must contain a 'keywords' array");
    }

    if (keywordsData.keywords.length === 0) {
      throw new Error("Keywords array cannot be empty");
    }

    // Convert keywords to TrendItem format
    const timestamp = new Date().toISOString();
    return keywordsData.keywords.map((keyword, index) => ({
      index: index + 1,
      keyword: keyword.trim(),
      url: "",
      avgMonthlySearches: 0,
      result: "JSON_INPUT",
      category: "USER_PROVIDED",
      timestamp,
    }));
  } catch (error) {
    if (error instanceof Error) {
      throw new Error(`Failed to load keywords from file: ${error.message}`);
    }
    throw new Error("Failed to load keywords from file: Unknown error");
  }
}

async function main() {
  const options = program.opts();
  const saveFiles = Boolean(options.saveFiles);
  const outputProducts = Boolean(options.outputProducts);
  const keywordsFile = options.keywordsFile;
  const openaiOnly = Boolean(options.openaiOnly);
  const geminiImages = Boolean(options.geminiImages);

  // Validate flag combinations
  if (saveFiles && outputProducts) {
    console.error(
      "Error: Cannot use both --save-files and --output-products flags together"
    );
    process.exit(1);
  }

  console.log("Starting trend-ai pipeline...");
  if (saveFiles) {
    console.log(
      "File saving mode enabled - will save images and metadata locally"
    );
  } else if (outputProducts) {
    console.log(
      "Output products mode enabled - will stop after image descriptions"
    );
  }

  if (keywordsFile) {
    console.log(`Using keywords from file: ${keywordsFile}`);
  }

  if (openaiOnly) {
    console.log(
      "OpenAI-only mode enabled - using OpenAI for all text generation"
    );
  }

  if (geminiImages) {
    console.log(
      "Gemini image generation enabled - using Gemini 2.5 Flash for images"
    );
  }

  // Check for API keys and provider settings
  const geminiApiKey = process.env.GEMINI_API_KEY;
  const openaiApiKey = process.env.OPENAI_API_KEY;

  // Validate required API keys
  if (openaiOnly) {
    if (!openaiApiKey) {
      console.error(
        "Error: OPENAI_API_KEY environment variable is required for OpenAI-only mode"
      );
      console.error(
        "Please set it with: export OPENAI_API_KEY=your_api_key_here"
      );
      process.exit(1);
    }
  } else {
    if (!geminiApiKey) {
      console.error(
        "Error: GEMINI_API_KEY environment variable is required for text generation"
      );
      console.error(
        "Please set it with: export GEMINI_API_KEY=your_api_key_here"
      );
      process.exit(1);
    }

    // Check image generation requirements
    if (geminiImages) {
      // Using Gemini for images too, so we only need GEMINI_API_KEY
      console.log("Using Gemini API for both text and image generation");
    } else {
      // Using DALLE for images
      if (!openaiApiKey) {
        console.error(
          "Error: OPENAI_API_KEY environment variable is required for DALLE image generation"
        );
        console.error(
          "Please set it with: export OPENAI_API_KEY=your_api_key_here"
        );
        console.error(
          "Or use --gemini-images to use Gemini for image generation instead"
        );
        process.exit(1);
      }
    }
  }

  // Display model configuration
  const modelConfig = getAllModels();
  console.log("\n=== Model Configuration ===");
  console.log("Text Generation Models:");
  console.log(
    `  Gemini: ${modelConfig.textGeneration.gemini.primary} (fallback: ${modelConfig.textGeneration.gemini.fallback})`
  );
  console.log(
    `  OpenAI: ${modelConfig.textGeneration.openai.primary} (fallback: ${modelConfig.textGeneration.openai.fallback})`
  );
  console.log("Image Generation Models:");
  console.log(
    `  Gemini: ${modelConfig.imageGeneration.gemini.primary}${
      modelConfig.imageGeneration.gemini.fallback
        ? ` (fallback: ${modelConfig.imageGeneration.gemini.fallback})`
        : ""
    }`
  );
  console.log(
    `  OpenAI: ${modelConfig.imageGeneration.openai.primary}${
      modelConfig.imageGeneration.openai.fallback
        ? ` (fallback: ${modelConfig.imageGeneration.openai.fallback})`
        : ""
    }`
  );

  if (openaiOnly) {
    console.log("\nUsing OpenAI for all text generation and image generation");
  } else if (geminiImages) {
    console.log(
      "\nUsing Gemini for all text generation and Gemini 2.5 Flash for image generation"
    );
  } else {
    console.log(
      "\nUsing Gemini for all text generation and DALLE for image generation"
    );
  }

  try {
    let trendItems: TrendItem[] = [];

    if (keywordsFile) {
      // Step 1: Load keywords from file
      console.log("Step 1: Loading keywords from file...");
      trendItems = await loadKeywordsFromFile(keywordsFile);
      console.log(`Loaded ${trendItems.length} keywords from file`);
    } else {
      // Step 1: Scrape trends with retry logic
      console.log("Step 1: Scraping trends...");
      const trendRows = await scrapeTrendsWithRetry();

      if (trendRows.length === 0) {
        console.error("No trends found after all retry attempts. Exiting.");
        process.exit(1);
      }

      console.log(`Found ${trendRows.length} trends`);

      // Step 2: Convert interfaces
      console.log("Step 2: Converting trend data...");
      trendItems = trendRows.map(convertTrendRowToTrendItem);
    }

    // Step 3: Generate products using AI
    console.log("Step 3: Generating product ideas with AI...");
    const productGenerator = new GenerateProducts(
      openaiOnly ? openaiApiKey! : geminiApiKey!,
      openaiOnly
    );
    const productResult = await productGenerator.generateProducts(
      trendItems,
      openaiOnly ? openaiApiKey! : geminiApiKey!
    );

    console.log("\n=== AI Generated Products ===");
    console.log(productResult.response);

    if (productResult.usage) {
      console.log("\n=== Product Generation Token Usage ===");
      console.log(`Prompt tokens: ${productResult.usage.promptTokenCount}`);
      console.log(
        `Response tokens: ${productResult.usage.candidatesTokenCount}`
      );
      console.log(`Total tokens: ${productResult.usage.totalTokenCount}`);
    }

    // Step 4: Parse products and generate image descriptions
    console.log(
      "\nStep 4: Parsing products and generating image descriptions..."
    );

    let products: Product[] = [];
    try {
      // Try to extract JSON from the AI response
      const jsonMatch = productResult.response.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        products = JSON.parse(jsonMatch[0]);
        console.log(`Successfully parsed ${products.length} products`);
      } else {
        console.warn(
          "Could not find JSON array in AI response, attempting full parse..."
        );
        products = JSON.parse(productResult.response);
      }
    } catch (error) {
      console.error("Failed to parse products JSON:", error);
      console.log("AI Response was:", productResult.response);
      throw new Error("Could not parse product data from AI response");
    }

    // Generate image descriptions
    const imageGenerator = new ImageDescriptionGenerator(
      openaiOnly ? openaiApiKey! : geminiApiKey!,
      openaiOnly
    );
    const imageResult = await imageGenerator.generateImageDescriptions(
      products,
      openaiOnly ? openaiApiKey! : geminiApiKey!
    );

    console.log("\n=== AI Generated Image Descriptions ===");
    console.log(imageResult.response);

    // Handle --output-products flag (stop here and output JSON)
    if (outputProducts) {
      console.log("\nStopping after image descriptions as requested...");

      let productsWithDescriptions: ProductWithImageDescription[] = [];
      try {
        // Try to extract JSON from the AI response
        const jsonMatch = imageResult.response.match(/\[[\s\S]*\]/);
        if (jsonMatch) {
          productsWithDescriptions = JSON.parse(jsonMatch[0]);
          console.log(
            `Successfully parsed ${productsWithDescriptions.length} products with image descriptions`
          );
        } else {
          console.warn(
            "Could not find JSON array in image description response, attempting full parse..."
          );
          productsWithDescriptions = JSON.parse(imageResult.response);
        }

        // Output clean JSON
        const outputPath = `products-with-descriptions-${new Date()
          .toISOString()
          .replace(/[:.]/g, "-")
          .slice(0, 19)}.json`;
        const fs = await import("fs/promises");
        await fs.writeFile(
          outputPath,
          JSON.stringify(productsWithDescriptions, null, 2)
        );

        console.log(
          `\nProducts with image descriptions saved to: ${outputPath}`
        );
        console.log(`\nTotal products: ${productsWithDescriptions.length}`);
        console.log("Ready for manual image generation!");
        return;
      } catch (error) {
        console.error(
          "Failed to parse products with image descriptions:",
          error
        );
        console.log("Raw response:", imageResult.response);
        process.exit(1);
      }
    }

    // Step 5: Parse products with image descriptions and generate images
    console.log(
      "\nStep 5: Parsing products with image descriptions and generating images..."
    );

    let productsWithDescriptions: ProductWithImageDescription[] = [];
    try {
      // Try to extract JSON from the AI response
      const jsonMatch = imageResult.response.match(/\[[\s\S]*\]/);
      if (jsonMatch) {
        productsWithDescriptions = JSON.parse(jsonMatch[0]);
        console.log(
          `Successfully parsed ${productsWithDescriptions.length} products with image descriptions`
        );
      } else {
        console.warn(
          "Could not find JSON array in image description response, attempting full parse..."
        );
        productsWithDescriptions = JSON.parse(imageResult.response);
      }
    } catch (error) {
      console.error(
        "Failed to parse products with image descriptions JSON:",
        error
      );
      console.log("Image Description Response was:", imageResult.response);
      throw new Error(
        "Could not parse product data with image descriptions from AI response"
      );
    }

    // Generate images using the selected provider
    let finalProducts: ProductWithImage[] = [];

    if (openaiOnly || !geminiImages) {
      // Use DALLE for image generation
      console.log("Step 5: Generating images with DALLE...");
      const dalleAgent = new ImageGenerationAgent("DALLE", openaiApiKey!);
      const dalleResults = await dalleAgent.processProducts(
        productsWithDescriptions
      );

      console.log("\n=== DALLE Image Generation Results ===");
      console.log(
        `Successfully generated ${dalleResults.products?.length || 0} images`
      );
      if (dalleResults.errors) {
        console.log("DALLE Errors:", dalleResults.errors);
      }

      finalProducts = dalleResults.products || [];
    } else {
      // Use Gemini for image generation
      console.log("Step 5: Generating images with Gemini 2.5 Flash...");
      const geminiAgent = new ImageGenerationAgent("GEMINI", geminiApiKey!);
      const geminiResults = await geminiAgent.processProducts(
        productsWithDescriptions
      );

      console.log("\n=== Gemini Image Generation Results ===");
      console.log(
        `Successfully generated ${geminiResults.products?.length || 0} images`
      );
      if (geminiResults.errors) {
        console.log("Gemini Errors:", geminiResults.errors);
      }

      finalProducts = geminiResults.products || [];
    }

    // Step 6: Save files if requested
    if (saveFiles) {
      console.log("\nStep 6: Saving files for manual upload...");

      const fileManager = new FileOutputManager();
      await fileManager.createDirectoryStructure();

      const downloadStats = await fileManager.downloadAndSaveImages(
        finalProducts
      );
      await fileManager.saveMetadata(finalProducts);
      const batchSummary = await fileManager.generateBatchSummary(
        finalProducts,
        downloadStats
      );

      console.log("\nFiles saved successfully!");
      console.log(`Output directory: ${batchSummary.outputPath}`);
      console.log(`Summary:`);
      console.log(`   - Total products: ${batchSummary.totalProducts}`);
      console.log(`   - Images downloaded: ${batchSummary.imagesDownloaded}`);
      console.log(`   - Failed downloads: ${batchSummary.imagesFailed}`);
      console.log(
        `   - Total file size: ${formatFileSize(batchSummary.totalFileSize)}`
      );
      console.log(`\nNext steps:`);
      console.log(
        `   1. Check the upload checklist: ${fileManager.getMetadataPath()}/upload-checklist.md`
      );
      console.log(
        `   2. Review products.csv for easy copy-paste of titles/descriptions/tags`
      );
      console.log(`   3. Upload images from: ${fileManager.getImagesPath()}`);
      console.log(
        `   4. Use the checklist to ensure proper UGC SITE formatting`
      );
    }

    // Step 7: Processing complete
    console.log(`\n${saveFiles ? "Step 7" : "Step 6"}: Processing complete!`);

    if (imageResult.usage) {
      console.log("\n=== Image Description Token Usage ===");
      console.log(`Prompt tokens: ${imageResult.usage.promptTokenCount}`);
      console.log(`Response tokens: ${imageResult.usage.candidatesTokenCount}`);
      console.log(`Total tokens: ${imageResult.usage.totalTokenCount}`);
    }

    // Calculate total token usage (Note: Image generation APIs use different pricing models)
    const totalUsage = {
      promptTokens:
        (productResult.usage?.promptTokenCount || 0) +
        (imageResult.usage?.promptTokenCount || 0),
      responseTokens:
        (productResult.usage?.candidatesTokenCount || 0) +
        (imageResult.usage?.candidatesTokenCount || 0),
      totalTokens:
        (productResult.usage?.totalTokenCount || 0) +
        (imageResult.usage?.totalTokenCount || 0),
    };

    console.log("\n=== Total Pipeline Token Usage (Text Generation Only) ===");
    console.log(`Total prompt tokens: ${totalUsage.promptTokens}`);
    console.log(`Total response tokens: ${totalUsage.responseTokens}`);
    console.log(`Total tokens: ${totalUsage.totalTokens}`);
    console.log(
      "\nNote: Image generation costs are calculated separately by each provider."
    );
  } catch (error) {
    console.error(
      "Pipeline failed:",
      error instanceof Error ? error.message : String(error)
    );
    process.exit(1);
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((error) => {
    console.error("Unhandled error in main:", error);
    process.exit(1);
  });
}

export { main };
