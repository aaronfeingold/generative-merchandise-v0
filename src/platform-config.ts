import { config } from "dotenv";

// Load environment variables
config();

export interface PlatformConfig {
  mode: string;
  name: string;
  url: string;
  imageSpecs: {
    resolution: string;
    aspectRatio: string;
    format: string;
    dpi: number;
  };
  constraints: {
    maxTags: number;
    maxTitleLength: number;
    tagSeparator: string;
  };
  rateLimits: {
    dalle: {
      perHour: number;
      perDay: number;
    };
    gemini: {
      perHour: number;
      perDay: number;
    };
  };
}

export interface PlatformPromptConfig {
  designStyle: string;
  targetProduct: string;
  specifications: string[];
  constraints: string[];
}

class PlatformConfigManager {
  private config: PlatformConfig;

  constructor() {
    this.config = this.loadConfig();
  }

  private loadConfig(): PlatformConfig {
    return {
      mode: process.env.PLATFORM_MODE || "redbubble",
      name: process.env.PLATFORM_NAME || "Redbubble",
      url: process.env.PLATFORM_URL || "redbubble.com",
      imageSpecs: {
        resolution: process.env.IMAGE_RESOLUTION || "2875x3900",
        aspectRatio: process.env.IMAGE_ASPECT_RATIO || "3:4",
        format: process.env.IMAGE_FORMAT || "PNG",
        dpi: parseInt(process.env.IMAGE_DPI || "300"),
      },
      constraints: {
        maxTags: parseInt(process.env.MAX_TAGS || "15"),
        maxTitleLength: parseInt(process.env.MAX_TITLE_LENGTH || "60"),
        tagSeparator: process.env.TAG_SEPARATOR || ",",
      },
      rateLimits: {
        dalle: {
          perHour: parseInt(process.env.DALLE_RATE_LIMIT_HOUR || "50"),
          perDay: parseInt(process.env.DALLE_RATE_LIMIT_DAY || "100"),
        },
        gemini: {
          perHour: parseInt(process.env.GEMINI_RATE_LIMIT_HOUR || "60"),
          perDay: parseInt(process.env.GEMINI_RATE_LIMIT_DAY || "1500"),
        },
      },
    };
  }

  public getConfig(): PlatformConfig {
    return this.config;
  }

  public getPlatformName(): string {
    return this.config.name;
  }

  public getPlatformMode(): string {
    return this.config.mode;
  }

  public getImageSpecs() {
    return this.config.imageSpecs;
  }

  public getConstraints() {
    return this.config.constraints;
  }

  public getRateLimits() {
    return this.config.rateLimits;
  }

  public getPromptConfig(): PlatformPromptConfig {
    const platformName = this.config.name.toLowerCase();

    // Configure different platform-specific prompts
    switch (this.config.mode) {
      case "redbubble":
        return {
          designStyle: `Target design style for ${this.config.name} t-shirts`,
          targetProduct: "t-shirt print area",
          specifications: [
            "High contrast for visibility on different shirt colors",
            "No realistic faces or people",
            "Avoid text (we'll add slogan later)",
            "Works well on both black and white shirts",
            `Portrait orientation (${this.config.imageSpecs.aspectRatio} aspect ratio)`,
            "Transparent background when possible",
          ],
          constraints: [
            `Canvas: ${this.config.imageSpecs.resolution} pixels (portrait) - optimized for ${platformName} print area`,
            "Design should be aesthetically bold, stylistically minimal, and nearly fill the canvas area.",
          ],
        };
      case "etsy":
        return {
          designStyle: `Target design style for ${this.config.name} products`,
          targetProduct: "product design area",
          specifications: [
            "Artistic and handmade aesthetic",
            "Rich colors and detailed illustrations",
            "Can include decorative text elements",
            "Vintage or modern artistic styles",
            `Square format (1:1 aspect ratio preferred)`,
            "High detail resolution",
          ],
          constraints: [
            `Canvas: ${this.config.imageSpecs.resolution} pixels - optimized for ${platformName} listings`,
            "Design should be distinctive and artisanal, with attention to craft details.",
          ],
        };
      case "amazon":
        return {
          designStyle: `Target design style for ${this.config.name} merch`,
          targetProduct: "product design area",
          specifications: [
            "Professional and mass-market appeal",
            "Clear, bold designs with broad appeal",
            "Minimal text (subject to content policy)",
            "High contrast and visibility",
            `Standard orientation (${this.config.imageSpecs.aspectRatio} aspect ratio)`,
            "Professional finish",
          ],
          constraints: [
            `Canvas: ${this.config.imageSpecs.resolution} pixels - optimized for ${platformName} print standards`,
            "Design should be commercially viable with broad market appeal.",
          ],
        };
      default:
        return {
          designStyle: `Target design style for ${this.config.name} products`,
          targetProduct: "product design area",
          specifications: [
            "High quality design",
            "Platform-appropriate styling",
            "Optimized for target audience",
            `${this.config.imageSpecs.aspectRatio} aspect ratio`,
            "Professional finish",
          ],
          constraints: [
            `Canvas: ${this.config.imageSpecs.resolution} pixels - optimized for ${platformName}`,
            "Design should meet platform standards and appeal to target market.",
          ],
        };
    }
  }

  public formatTagsForPlatform(tags: string): string {
    return tags
      .split(",")
      .map((tag) => tag.trim().toLowerCase())
      .filter((tag) => tag.length > 0)
      .slice(0, this.config.constraints.maxTags)
      .join(this.config.constraints.tagSeparator + " ");
  }

  public truncateTitle(title: string): string {
    return title.length > this.config.constraints.maxTitleLength
      ? title.substring(0, this.config.constraints.maxTitleLength - 3) + "..."
      : title;
  }

  public generateUploadChecklist(product: any): string {
    const platformName = this.config.name;
    const platformUrl = this.config.url;

    return `# ${platformName} Upload Checklist

## Product: ${product.product_title}

### 1. Pre-Upload Preparation
- [ ] Review design quality and resolution
- [ ] Check file format: ${this.config.imageSpecs.format}
- [ ] Verify image dimensions: ${this.config.imageSpecs.resolution}
- [ ] Open ${platformUrl} and log into your account

### 2. ${platformName} Upload Settings
- [ ] **Title**: ${this.truncateTitle(product.product_title)}
- [ ] **Description**: ${product.product_description}

### Product Details:
- [ ] **Keywords**: ${product.keyword}
- [ ] **Slogan**: ${product.slogan}
- [ ] **Tags**: ${this.formatTagsForPlatform(product.tags)}

### 3. Quality Control
- [ ] Preview design on different product mockups
- [ ] Check design scaling and positioning
- [ ] Verify colors appear correctly
- [ ] Test on light and dark backgrounds (if applicable)

### 4. Publishing
- [ ] Set appropriate pricing
- [ ] Select target products/categories
- [ ] Add to relevant collections
- [ ] Publish listing

## ${platformName} Design Specifications
- **Resolution**: ${this.config.imageSpecs.resolution} pixels
- **Aspect Ratio**: ${this.config.imageSpecs.aspectRatio}
- **Format**: ${this.config.imageSpecs.format}
- **DPI**: ${this.config.imageSpecs.dpi}

### Tips:
1. **Preview before publishing**: Use ${platformName}'s preview feature
2. **Monitor performance**: Check analytics after 24-48 hours
3. **Optimize tags**: Use platform-specific trending keywords

### Troubleshooting:
- **Design too small/large**: Adjust scaling in ${platformName}'s design tool
- **Poor quality**: Re-upload with higher resolution source
- **Color issues**: Check monitor calibration and color profile

---
*Generated on ${new Date().toLocaleDateString()} for ${platformName}*
`;
  }
}

// Export singleton instance
export const platformConfig = new PlatformConfigManager();
