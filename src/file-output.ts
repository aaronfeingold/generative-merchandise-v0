import { promises as fs } from "fs";
import path from "path";
import * as csvWriter from "csv-writer";
const createCsvWriter = csvWriter.createObjectCsvWriter;
import { platformConfig } from "./platform-config.js";
import { ProductWithImage } from "./types.js";

export interface FileOutputConfig {
  outputDir: string;
  batchName: string;
}

export interface BatchSummary {
  batchName: string;
  timestamp: string;
  totalProducts: number;
  imagesDownloaded: number;
  imagesFailed: number;
  totalFileSize: number;
  outputPath: string;
}

export class FileOutputManager {
  private config: FileOutputConfig;
  private batchPath: string;
  private imagesPath: string;
  private metadataPath: string;

  constructor(outputDir: string = "output") {
    const timestamp = new Date()
      .toISOString()
      .replace(/[:.]/g, "-")
      .slice(0, 19);
    this.config = {
      outputDir,
      batchName: `batch_${timestamp}`,
    };

    this.batchPath = path.join(this.config.outputDir, this.config.batchName);
    this.imagesPath = path.join(this.batchPath, "images");
    this.metadataPath = path.join(this.batchPath, "metadata");
  }

  async createDirectoryStructure(): Promise<void> {
    await fs.mkdir(this.batchPath, { recursive: true });
    await fs.mkdir(this.imagesPath, { recursive: true });
    await fs.mkdir(this.metadataPath, { recursive: true });
  }

  async downloadAndSaveImages(products: ProductWithImage[]): Promise<{
    successful: number;
    failed: number;
    totalSize: number;
  }> {
    let successful = 0;
    let failed = 0;
    let totalSize = 0;

    console.log(`Downloading ${products.length} images...`);

    for (const product of products) {
      try {
        // Skip if image is an error message or enhanced prompt
        if (
          product.image.startsWith("Error:") ||
          product.image.startsWith("GEMINI_ENHANCED_PROMPT:")
        ) {
          console.log(
            `WARNING: Skipping product ${product.index}: ${product.keyword} (no valid image URL)`
          );
          failed++;
          continue;
        }

        const filename = this.generateImageFilename(product);
        const filepath = path.join(this.imagesPath, filename);

        console.log(`   Downloading: ${product.keyword} -> ${filename}`);

        const response = await fetch(product.image);
        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const arrayBuffer = await response.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);
        await fs.writeFile(filepath, buffer);

        totalSize += buffer.length;
        successful++;

        // Update the product with the local filename for metadata
        product.image = filename;
      } catch (error) {
        console.error(
          `ERROR: Failed to download image for ${product.keyword}:`,
          error
        );
        product.image = `ERROR: Failed to download - ${
          error instanceof Error ? error.message : String(error)
        }`;
        failed++;
      }
    }

    return { successful, failed, totalSize };
  }

  private generateImageFilename(product: ProductWithImage): string {
    // Sanitize keyword for filename
    const sanitizedKeyword = product.keyword
      .replace(/[^a-zA-Z0-9]/g, "_")
      .replace(/_+/g, "_")
      .toLowerCase();

    return `product_${String(product.index).padStart(
      3,
      "0"
    )}_${sanitizedKeyword}.png`;
  }

  async saveMetadata(products: ProductWithImage[]): Promise<void> {
    console.log("Saving metadata files...");

    // Save complete JSON data
    await this.saveProductsJson(products);

    // Save CSV for spreadsheet use
    await this.saveProductsCsv(products);

    // Generate upload checklist
    await this.generateUploadChecklist(products);
  }

  private async saveProductsJson(products: ProductWithImage[]): Promise<void> {
    const jsonPath = path.join(this.metadataPath, "products.json");
    const jsonData = {
      batchInfo: {
        name: this.config.batchName,
        timestamp: new Date().toISOString(),
        totalProducts: products.length,
      },
      products: products.map((product) => ({
        ...product,
        // Ensure tags are properly formatted for platform
        tags: platformConfig.formatTagsForPlatform(product.tags),
        // Ensure title is under platform limit
        product_title: platformConfig.truncateTitle(product.product_title),
      })),
    };

    await fs.writeFile(jsonPath, JSON.stringify(jsonData, null, 2));
    console.log(`   Saved: products.json`);
  }

  private async saveProductsCsv(products: ProductWithImage[]): Promise<void> {
    const csvPath = path.join(this.metadataPath, "products.csv");

    const csvWriterInstance = createCsvWriter({
      path: csvPath,
      header: [
        { id: "filename", title: "Image File" },
        { id: "index", title: "Index" },
        { id: "keyword", title: "Keyword" },
        { id: "product_title", title: "Title" },
        { id: "product_description", title: "Description" },
        { id: "tags", title: "Tags" },
        { id: "slogan", title: "Slogan" },
        { id: "image_description", title: "Image Description" },
      ],
    });

    const csvData = products.map((product) => ({
      filename: product.image.startsWith("ERROR:") ? "FAILED" : product.image,
      index: product.index,
      keyword: product.keyword,
      product_title: platformConfig.truncateTitle(product.product_title),
      product_description: product.product_description,
      tags: platformConfig.formatTagsForPlatform(product.tags),
      slogan: product.slogan,
      image_description: product.image_description,
    }));

    await csvWriterInstance.writeRecords(csvData);
    console.log(`   Saved: products.csv`);
  }

  private async generateUploadChecklist(
    products: ProductWithImage[]
  ): Promise<void> {
    const checklistPath = path.join(this.metadataPath, "upload-checklist.md");

    const successfulProducts = products.filter(
      (p) =>
        !p.image.startsWith("ERROR:") &&
        !p.image.startsWith("GEMINI_ENHANCED_PROMPT:")
    );
    const failedProducts = products.filter(
      (p) =>
        p.image.startsWith("ERROR:") ||
        p.image.startsWith("GEMINI_ENHANCED_PROMPT:")
    );

    // Generate platform-specific checklist for the first product to use as template
    const sampleProduct = successfulProducts[0] || products[0];
    const platformChecklist = sampleProduct
      ? platformConfig.generateUploadChecklist(sampleProduct)
      : "";

    const checklist = `${platformChecklist}

## Batch Details

Generated: ${new Date().toLocaleString()}
Batch: ${this.config.batchName}

### Batch Summary
- **Total Products**: ${products.length}
- **Ready to Upload**: ${successfulProducts.length}
- **Failed/Skipped**: ${failedProducts.length}
- **Images Location**: \`${path.relative(process.cwd(), this.imagesPath)}\`

### All Products in This Batch:

${successfulProducts
  .map(
    (product, i) => `#### Product ${i + 1}: ${product.keyword}
- [ ] **Image File**: \`${product.image}\`
- [ ] **Title**: ${platformConfig.truncateTitle(product.product_title)} (${
      platformConfig.truncateTitle(product.product_title).length
    }/${platformConfig.getConstraints().maxTitleLength} chars)
- [ ] **Description**: ${product.product_description.slice(0, 100)}${
      product.product_description.length > 100 ? "..." : ""
    }
- [ ] **Tags**: ${platformConfig.formatTagsForPlatform(product.tags)}
`
  )
  .join("\n")}

### Failed/Skipped Products
${
  failedProducts.length > 0
    ? failedProducts
        .map(
          (product) => `- **${product.keyword}**: ${product.image}
`
        )
        .join("")
    : "None - all products ready for upload!"
}

---
*Generated by generative-merchandise-v0 pipeline*
`;

    await fs.writeFile(checklistPath, checklist);
    console.log(`   Saved: upload-checklist.md`);
  }

  // Legacy methods - now use platform config
  private formatTagsForRedbubble(tags: string): string {
    return platformConfig.formatTagsForPlatform(tags);
  }

  private truncateTitle(title: string): string {
    return platformConfig.truncateTitle(title);
  }

  async generateBatchSummary(
    products: ProductWithImage[],
    downloadStats: { successful: number; failed: number; totalSize: number }
  ): Promise<BatchSummary> {
    const summary: BatchSummary = {
      batchName: this.config.batchName,
      timestamp: new Date().toISOString(),
      totalProducts: products.length,
      imagesDownloaded: downloadStats.successful,
      imagesFailed: downloadStats.failed,
      totalFileSize: downloadStats.totalSize,
      outputPath: path.resolve(this.batchPath),
    };

    // Save summary to file
    const summaryPath = path.join(this.batchPath, "summary.json");
    await fs.writeFile(summaryPath, JSON.stringify(summary, null, 2));

    return summary;
  }

  getBatchPath(): string {
    return this.batchPath;
  }

  getImagesPath(): string {
    return this.imagesPath;
  }

  getMetadataPath(): string {
    return this.metadataPath;
  }
}

// Utility function to format file size
export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}
