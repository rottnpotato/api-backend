export interface MessageContentItem {
  type: string;
  text?: string;
  image_url?: {
    url: string;
  };
  inlineData?: {
    data: string;
    mimeType: string;
  };
}

export interface Message {
  role: string;
  content: string | MessageContentItem[];
}

export interface TokenUsage {
  input: number;
  output: number;
  total: number;
  duration_ms: number;
  cost: number;
  model: string;
}

export interface GenerateContentRequest {
  model: string;
  messages: Message[];
  temperature?: number;
  max_tokens?: number;
  top_p?: number;
  frequency_penalty?: number;
  presence_penalty?: number;
}

export interface GenerateContentResponse {
  content: string;
  tokenUsage: TokenUsage;
  usageMetadata: {};
}

export interface IAiProvider {
  isMultimodal(modelId: string): boolean;
  generateContent(
    payload: GenerateContentRequest,
    siteUrl: string,
    title: string,
    startTime: number,
    estimatedInputTokens: number,
  ): Promise<GenerateContentResponse>;
  parseJsonFromContent(content: string): Record<string, unknown>;
}
