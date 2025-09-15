export interface TrendRow {
  index: string;
  keyword: string;
  url: string;
  avgMonthlySearches: string;
  result: string;
  category: string;
  timestamp: string;
}

export interface TrendItem {
  index: number;
  keyword: string;
  url: string;
  avgMonthlySearches: number;
  result: string;
  category: string;
  timestamp: string;
}

export interface GenerateProductsResponse {
  prompt: string;
  response: string;
  usage?: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
}

export interface Product {
  index: number;
  keyword: string;
  slogan: string;
  product_title: string;
  product_description: string;
  tags: string;
  timestamp: string;
}

export interface ProductWithImageDescription extends Product {
  image_description: string;
}

export interface ImageDescriptionResponse {
  prompt: string;
  response: string;
  usage?: {
    promptTokenCount: number;
    candidatesTokenCount: number;
    totalTokenCount: number;
  };
}

export interface ProductWithImage extends ProductWithImageDescription {
  image: string;
}

export interface ImageSpecs {
  resolution: string;
  aspect_ratio: string;
  format: string;
  color_space: string;
  dpi: number;
}

export interface DesignConstraints {
  layout: string;
  background_style: string;
  contrast: string;
  exclude_elements: string[];
  style_guide: string;
}

export interface RateLimits {
  per_hour: number;
  per_day: number;
  backoff_strategy: string;
}

export interface ImageGenerationResponse {
  products?: ProductWithImage[];
  prompt?: string;
  provider: string;
  specs: ImageSpecs;
  constraints: DesignConstraints;
  errors?: string[];
}

export interface KeywordsFile {
  keywords: string[];
}