# Generative Merchandise Pipeline

A platform-agnostic AI-powered pipeline that scrapes trends, generates product ideas, creates image descriptions, generates images, and saves everything locally for manual upload to any print-on-demand marketplace.

## Overview

This configurable pipeline automates the creative process for merchandise generation across multiple platforms:

1. **Scrapes trending keywords** using Puppeteer
2. **Generates product ideas** using Google Gemini AI
3. **Creates image descriptions** optimized for AI image generation
4. **Generates images** using DALLE-3 and/or Gemini with platform-specific specifications
5. **Saves everything locally** with organized metadata for manual upload to your chosen marketplace

## Features

- **Platform Agnostic**: Configurable for Redbubble, Etsy, Amazon Merch, or any print-on-demand platform
- **Environment-Based Configuration**: Switch platforms via environment variables
- **Centralized Model Configuration**: All AI model names managed from a single configuration file
- **Multiple AI Provider Support**: Uses DALLE-3, Gemini 2.5 Flash, and other models
- **Flexible Image Generation**: Choose between DALLE-3 or Gemini 2.5 Flash for image generation
- **Platform-Optimized Output**: Images and metadata formatted according to platform requirements
- **Comprehensive Output**: JSON, CSV, and platform-specific upload checklists
- **Error Handling**: Graceful handling of API failures and network issues
- **Progress Tracking**: Clear logging throughout the entire process

## Prerequisites

- **Node.js** (v18 or higher)
- **pnpm** package manager
- **Google Gemini API Key** (required for default mode)
- **OpenAI API Key** (required for OpenAI-only mode, optional for mixed mode)

## Installation

1. **Clone the repository**:

   ```bash
   git clone <repository-url>
   cd n8n-image-generation-flow
   ```

2. **Install dependencies**:

   ```bash
   pnpm install
   ```

3. **Set up platform configuration**:
   Copy the example configuration and customize for your platform:

   ```bash
   cp platform.config.example .env
   ```

   Edit `.env` to configure your target platform:

   ```bash
   # Platform Configuration
   PLATFORM_MODE=redbubble
   PLATFORM_NAME=Redbubble
   PLATFORM_URL=redbubble.com

   # Platform Constraints (adjust per platform)
   MAX_TAGS=15
   MAX_TITLE_LENGTH=60
   IMAGE_RESOLUTION=2875x3900
   IMAGE_ASPECT_RATIO=3:4

   # API Keys
   GEMINI_API_KEY=your_gemini_api_key_here
   OPENAI_API_KEY=your_openai_api_key_here

   # Optional - Use OpenAI for all text generation (better quality)
   USE_OPENAI_ONLY=true

   # URLs - Optional, defaults provided
   TRENDS_URL=https://www.some-trend-site-idk.com
   ```

4. **Platform Examples:**

   **For Redbubble** (default):

   ```bash
   PLATFORM_MODE=redbubble
   PLATFORM_NAME=Redbubble
   MAX_TAGS=15
   MAX_TITLE_LENGTH=60
   IMAGE_RESOLUTION=2875x3900
   IMAGE_ASPECT_RATIO=3:4
   ```

   **For Etsy**:

   ```bash
   PLATFORM_MODE=etsy
   PLATFORM_NAME=Etsy
   MAX_TAGS=13
   MAX_TITLE_LENGTH=140
   IMAGE_RESOLUTION=2000x2000
   IMAGE_ASPECT_RATIO=1:1
   ```

   **For Amazon Merch**:

   ```bash
   PLATFORM_MODE=amazon
   PLATFORM_NAME=Amazon
   MAX_TAGS=10
   MAX_TITLE_LENGTH=50
   IMAGE_RESOLUTION=4500x5400
   IMAGE_ASPECT_RATIO=3:4
   ```

## Environment Variables Reference

You can copy this template to create your `.env` file:

```bash
# AI API Keys
# Required for default mode - Get from https://aistudio.google.com/app/apikey
GEMINI_API_KEY=your_gemini_api_key_here

# Required for OpenAI-only mode - Get from https://platform.openai.com/api-keys
OPENAI_API_KEY=your_openai_api_key_here

# Optional - Use OpenAI for all text generation (better quality, higher cost)
USE_OPENAI_ONLY=true

# URLs (optional - defaults provided if not set)
TRENDS_URL=https://www.toptrendsontiktok.com/genz/lol
```

## API Keys Setup

### Google Gemini API Key

1. Go to [Google AI Studio](https://aistudio.google.com/app/apikey)
2. Sign in with your Google account
3. Click "Create API Key"
4. Copy the key and add it to your `.env` file

### OpenAI API Key

1. Go to [OpenAI Platform](https://platform.openai.com/api-keys)
2. Sign in to your OpenAI account
3. Click "Create new secret key"
4. Copy the key and add it to your `.env` file

### Provider Modes

- **Default Mode**: Uses Gemini for text generation, DALLE-3 for images
- **OpenAI-Only Mode**: Uses OpenAI for all text generation and DALLE-3 for images (higher quality, higher cost)
- **Gemini Images Mode**: Uses Gemini for text generation and Gemini 2.5 Flash for image generation (all-Gemini pipeline)
- **Keywords Mode**: Skip scraping and use custom keywords from JSON file

### Model Configuration

All AI models are centrally configured in `src/model-config.ts`. Current models:

**Text Generation:**

- Gemini: `gemini-1.5-flash` (primary), `gemini-1.5-pro` (fallback)
- OpenAI: `gpt-4o-mini` (primary), `gpt-4o` (fallback)

**Image Generation:**

- Gemini: `gemini-2.5-flash-image-preview` (Nano Banana) - NEW!
- OpenAI: `dall-e-3` (primary), `dall-e-2` (fallback)

To change models, simply update the configuration in `src/model-config.ts`.

## Usage

### Run the Complete Pipeline with Human Oversight

**Save files locally for manual upload** (Recommended):

```bash
npm run dev:save
```

**Use custom keywords instead of scraping** (Skip trend scraping):

```bash
npm run dev:keywords
```

**Use OpenAI for everything** (Higher quality, higher cost):

```bash
npm run dev:openai
```

**Use Gemini 2.5 Flash for image generation** (NEW - Nano Banana model):

```bash
npm run dev:gemini
```

**Use Gemini images with custom keywords**:

```bash
npm run dev:keywords:gemini
```

**Get products + image descriptions only** (for manual image generation):

```bash
npm run dev:products
```

**Run without saving files** (for testing):

```bash
npm run dev
```

**Combine options**:

```bash
npm run dev -- --keywords-file your-keywords.json --save-files
npm run dev -- --keywords-file your-keywords.json --output-products
npm run dev -- --openai-only --keywords-file your-keywords.json --save-files
npm run dev -- --gemini-images --keywords-file your-keywords.json --save-files
npm run dev -- --gemini-images --save-files
```

**Alternative syntax**:

```bash
npm run dev -- --save-files
npm run dev -- --output-products
```

### Keywords Input Mode

**Skip trend scraping** and use your own keywords by creating a JSON file:

```json
{
  "keywords": [
    "cyberpunk aesthetics",
    "vintage synthwave",
    "minimalist nature",
    "abstract geometry"
  ]
}
```

Then run:

```bash
npm run dev -- --keywords-file your-keywords.json --save-files
```

**Example keywords file** is provided as `example-keywords.json`.

### Individual Components

**Test the scraper only**:

```bash
npm run scraper
```

## Output Structure

When using `--save-files`, the pipeline creates:

```
output/
├── batch_2025-01-XX_XX-XX-XX/
│   ├── images/
│   │   ├── product_001_flowers.png
│   │   ├── product_002_ram.png
│   │   └── ...
│   ├── metadata/
│   │   ├── products.json          # Complete structured data
│   │   ├── products.csv           # Spreadsheet format
│   │   └── upload-checklist.md    # Step-by-step upload guide
│   └── summary.json               # Batch statistics
```

## File Descriptions

### `products.json`

Complete product data with all fields:

- Product titles, descriptions, tags
- Image descriptions and file paths
- Timestamps and batch information

### `products.csv`

Spreadsheet-friendly format for easy copy-paste:

- One row per product
- Columns: filename, title, description, tags, etc.
- Perfect for bulk operations

### `upload-checklist.md`

Step-by-step manual upload guide:

- Social media-specific formatting instructions
- Product-by-product checklist
- Design placement guidelines
- Troubleshooting tips

## Pipeline Steps Explained

### Step 1: Scrape Trends (or Load Keywords)

- **Default**: Uses Puppeteer to scrape trending keywords
- **Keywords Mode**: Loads keywords from your JSON file
- Attempts to sort by monthly search volume (scraping only)
- Removes duplicates and processes data
- Retry logic for reliability (scraping only)

### Step 2: Generate Product Ideas

- Sends trending keywords to Google Gemini
- Generates catchy slogans and product concepts
- Creates titles, descriptions, and SEO tags
- Optimized for Gen Z and alt-fashion aesthetics

### Step 3: Create Image Descriptions

- Transforms product concepts into visual descriptions
- Optimized for AI image generation
- Considers colors, objects, and composition
- Hip, Gen Z-oriented aesthetic descriptions

### Step 4: Generate Images

- **DALLE-3**: High-quality image generation (if API key provided)
- **Gemini**: Enhanced prompts for other image services
- Smart load balancing between providers
- Rate limit management with delays

### Step 5: Save Files Locally

- Downloads images from URLs
- Creates organized directory structure
- Generates metadata in multiple formats
- Provides comprehensive upload instructions

## Upload Guidelines

The pipeline optimizes everything for Social Media:

### Image Specifications

- **Resolution**: 2875x3900 pixels (optimal for premium t-shirts)
- **Aspect Ratio**: 3:4 (portrait orientation)
- **Format**: PNG with transparency support
- **DPI**: 300 for print quality

### Content Guidelines

- **Titles**: Under 60 characters (automatically truncated)
- **Tags**: Maximum 15 comma-separated tags
- **Descriptions**: Gen Z and alt-fashion focused
- **Style**: High contrast, no text, no faces

### Recommended Products

- Standard T-shirts
- Premium T-shirts
- Stickers
- Posters
- Hoodies

## Troubleshooting

### Common Issues

**"GEMINI_API_KEY environment variable is required"**

- Make sure your `.env` file exists in the project root
- Verify the API key is correct and active
- Check for typos in the environment variable name

**"No trends found after all retry attempts"**

- The scraper may be blocked or the site structure changed
- Try running again later
- Check your internet connection

**"Failed to download image"**

- DALLE API may be rate limited
- Check your OpenAI API key and billing status
- Some images may fail - this is normal and handled gracefully

**Images are blurry or low quality**

- DALLE-3 generates at 1024x1792 maximum
- Consider using an AI upscaler for higher resolution
- The pipeline optimizes for the best available quality

### Rate Limits

**Google Gemini**:

- 60 requests per minute
- 1500 requests per day
- Pipeline includes automatic delays

**OpenAI DALLE-3**:

- 50 requests per hour
- 100 requests per day
- Pipeline includes automatic delays and error handling

## Development

### Project Structure

```
src/
├── main.ts                    # Main pipeline orchestration
├── scraper.ts                 # trend scraping
├── generate-products.ts       # Product idea generation
├── image-description-generator.ts  # Image description creation
├── image-generator.ts         # Image generation (DALLE/Gemini)
├── file-output.ts            # File saving and organization
└── types.ts                  # TypeScript type definitions
```

### Adding New Features

1. Update types in `types.ts`
2. Implement functionality in appropriate module
3. Update main pipeline in `main.ts`
4. Test with `npm run dev`

## Important Notes

### Terms of Service

This pipeline **does NOT** automate uploads to Social Media. All files are saved locally for manual upload to ensure compliance with Social Media's Terms of Service, which prohibit automation tools.

### API Costs

- **Google Gemini**: Very affordable, typically under $1 for full pipeline runs
- **OpenAI DALLE-3**: $0.04 per image (standard) or $0.08 per image (HD)
- Monitor your usage through respective dashboards

### Image Rights

All generated images are created by AI and are generally considered to be in the public domain or owned by you, but verify the terms of service of your chosen AI providers.

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## License

[Add your license information here]

## Support

For issues and questions:

1. Check the troubleshooting section above
2. Review the generated upload checklist
3. Verify your API keys and environment setup
4. Check the console output for specific error messages

---

_Generated and maintained by the trends-ai pipeline_
