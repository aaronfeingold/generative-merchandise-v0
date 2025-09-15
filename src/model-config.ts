/**
 * Centralized AI Model Configuration
 *
 * This file contains all AI model configurations for the entire application.
 * Update models here to change them across all components.
 */

export interface ModelConfig {
  // Text Generation Models
  textGeneration: {
    gemini: {
      primary: string;
      fallback: string;
    };
    openai: {
      primary: string;
      fallback: string;
    };
  };

  // Image Generation Models
  imageGeneration: {
    gemini: {
      primary: string;
      fallback?: string;
    };
    openai: {
      primary: string;
      fallback?: string;
    };
  };
}

export const MODEL_CONFIG: ModelConfig = {
  textGeneration: {
    gemini: {
      primary: "gemini-1.5-flash",
      fallback: "gemini-1.5-pro",
    },
    openai: {
      primary: "gpt-4o-mini",
      fallback: "gpt-4o",
    },
  },
  imageGeneration: {
    gemini: {
      // Gemini 2.5 Flash Image Preview (Nano Banana) with image generation capability
      primary: "gemini-2.5-flash-image-preview",
      fallback: "gemini-1.5-flash",
    },
    openai: {
      primary: "dall-e-3",
      fallback: "dall-e-2",
    },
  },
};

/**
 * Get the appropriate model name for text generation
 */
export function getTextGenerationModel(
  provider: "gemini" | "openai",
  useFallback: boolean = false
): string {
  const config = MODEL_CONFIG.textGeneration[provider];
  return useFallback ? config.fallback : config.primary;
}

/**
 * Get the appropriate model name for image generation
 */
export function getImageGenerationModel(
  provider: "gemini" | "openai",
  useFallback: boolean = false
): string {
  const config = MODEL_CONFIG.imageGeneration[provider];
  if (useFallback && config.fallback) {
    return config.fallback;
  }
  return config.primary;
}

/**
 * Check if a provider supports image generation
 */
export function supportsImageGeneration(
  provider: "gemini" | "openai"
): boolean {
  return Boolean(MODEL_CONFIG.imageGeneration[provider]);
}

/**
 * Get all available models for debugging/logging
 */
export function getAllModels(): ModelConfig {
  return MODEL_CONFIG;
}
