import { siteConfig } from "@/config/site.config";
import { createAnthropic } from "@ai-sdk/anthropic";
import { createGoogleGenerativeAI } from "@ai-sdk/google";
import { createGroq } from "@ai-sdk/groq";
import { createOpenAI } from "@ai-sdk/openai";
import type { LanguageModel } from "ai";

// OpenAI
const openai = createOpenAI({
  apiKey: process.env.OPENAI_API_KEY,
});

// Anthropic
const anthropic = createAnthropic({
  apiKey: process.env.ANTHROPIC_API_KEY,
});

// Google
const google = createGoogleGenerativeAI({
  apiKey: process.env.GOOGLE_AI_API_KEY,
});

// Groq (Llama etc.)
const groq = createGroq({
  apiKey: process.env.GROQ_API_KEY,
});

// DeepSeek (OpenAI-compatible)
const deepseek = createOpenAI({
  apiKey: process.env.DEEPSEEK_API_KEY,
  baseURL: "https://api.deepseek.com/v1",
});

// Together AI (OpenAI-compatible)
const together = createOpenAI({
  apiKey: process.env.TOGETHER_AI_API_KEY,
  baseURL: "https://api.together.xyz/v1",
});

// OpenRouter (OpenAI-compatible, access to many models)
const openrouter = createOpenAI({
  apiKey: process.env.OPENROUTER_API_KEY,
  baseURL: "https://openrouter.ai/api/v1",
});

export interface ModelConfig {
  id: string;
  name: string;
  provider: string;
  creditsPerMessage: number;
  description?: string;
}

export const availableModels: ModelConfig[] = [
  {
    id: "gpt-4o",
    name: "GPT-4o",
    provider: "openai",
    creditsPerMessage: 10,
    description: "Most capable OpenAI model",
  },
  {
    id: "gpt-4o-mini",
    name: "GPT-4o Mini",
    provider: "openai",
    creditsPerMessage: 1,
    description: "Fast and affordable",
  },
  {
    id: "claude-3-5-sonnet-20241022",
    name: "Claude 3.5 Sonnet",
    provider: "anthropic",
    creditsPerMessage: 10,
    description: "Anthropic's best model",
  },
  {
    id: "gemini-1.5-pro",
    name: "Gemini 1.5 Pro",
    provider: "google",
    creditsPerMessage: 5,
    description: "Google's most capable model",
  },
  {
    id: "deepseek-chat",
    name: "DeepSeek Chat",
    provider: "deepseek",
    creditsPerMessage: 1,
    description: "Cost-effective Chinese model",
  },
  {
    id: "llama-3.3-70b-versatile",
    name: "Llama 3.3 70B",
    provider: "groq",
    creditsPerMessage: 2,
    description: "Fast open-source model",
  },
  {
    id: "meta-llama/Llama-3.3-70B-Instruct-Turbo",
    name: "Llama 3.3 70B (Together)",
    provider: "together",
    creditsPerMessage: 2,
    description: "Open-source via Together AI",
  },
];

/**
 * Get the AI SDK model instance for a given model ID.
 */
export function getModel(modelId: string): LanguageModel {
  const config = availableModels.find((m) => m.id === modelId);
  if (!config) throw new Error(`Unknown model: ${modelId}`);

  switch (config.provider) {
    case "openai":
      return openai(modelId);
    case "anthropic":
      return anthropic(modelId);
    case "google":
      return google(modelId);
    case "groq":
      return groq(modelId);
    case "deepseek":
      return deepseek(modelId);
    case "together":
      return together(modelId);
    case "openrouter":
      return openrouter(modelId);
    default:
      throw new Error(`Unknown provider: ${config.provider}`);
  }
}

/**
 * Get credits cost for a model.
 */
export function getModelCredits(modelId: string): number {
  // Check site config override first
  const configCost = (siteConfig.ai.creditsPerMessage as Record<string, number>)[modelId];
  if (configCost !== undefined) return configCost;

  // Fall back to model default
  const config = availableModels.find((m) => m.id === modelId);
  return config?.creditsPerMessage ?? 5;
}

/**
 * Get models enabled for the current site config.
 */
export function getEnabledModels(): ModelConfig[] {
  const enabled = siteConfig.ai.enabledModels as readonly string[];
  return availableModels.filter((m) => enabled.includes(m.id));
}
