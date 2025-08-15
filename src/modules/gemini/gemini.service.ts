import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI, SafetySetting, HarmCategory, HarmBlockThreshold } from '@google/genai';
import { OpenAI } from 'openai';
import {
  IAiProvider,
  GenerateContentRequest,
  GenerateContentResponse,
  Message,
  MessageContentItem,
} from '../../common/interfaces/ai-provider.interface';

// Define safety categories enum
export enum SafetyCategory {
  HARASSMENT = 'HARM_CATEGORY_HARASSMENT',
  HATE_SPEECH = 'HARM_CATEGORY_HATE_SPEECH',
  SEXUALLY_EXPLICIT = 'HARM_CATEGORY_SEXUALLY_EXPLICIT',
  DANGEROUS = 'HARM_CATEGORY_DANGEROUS_CONTENT',
  CIVIC_INTEGRITY = 'HARM_CATEGORY_CIVIC_INTEGRITY'
}

// Define safety thresholds enum
export enum SafetyThreshold {
  BLOCK_NONE = 'BLOCK_NONE',
  BLOCK_FEW = 'BLOCK_ONLY_HIGH',
  BLOCK_SOME = 'BLOCK_MEDIUM_AND_ABOVE',
  BLOCK_MOST = 'BLOCK_LOW_AND_ABOVE'
}

// Define moderation provider enum
export enum ModerationProvider {
  GEMINI = 'gemini',
  OPENAI = 'openai'
}

// OpenAI moderation response interface
export interface OpenAIModerationResult {
  flagged: boolean;
  categories: {
    sexual: boolean;
    hate: boolean;
    harassment: boolean;
    'self-harm': boolean;
    'sexual/minors': boolean;
    'hate/threatening': boolean;
    'violence/graphic': boolean;
    'self-harm/intent': boolean;
    'self-harm/instructions': boolean;
    'harassment/threatening': boolean;
    violence: boolean;
  };
  category_scores: {
    sexual: number;
    hate: number;
    harassment: number;
    'self-harm': number;
    'sexual/minors': number;
    'hate/threatening': number;
    'violence/graphic': number;
    'self-harm/intent': number;
    'self-harm/instructions': number;
    'harassment/threatening': number;
    violence: number;
  };
}

// Define safety check response
export interface SafetyCheckResult {
  isSecure: boolean;
  blockedCategories: string[];
  errorMessage?: string;
  moderationProvider?: string;
}

interface ParsedJsonResult {
  name?: string;
  description?: string;
  short_description?: string;
  price_recommendations?: string;
  [key: string]: unknown;
}

@Injectable()
export class GeminiService implements IAiProvider {
  private readonly logger = new Logger(GeminiService.name);
  private genAI: GoogleGenAI;
  private openai: OpenAI;
  private readonly multimodalModels: string[];

  // Generation config
  private generationConfig = {
    temperature: 2,
    topK: 40,
    topP: 0.95,
    maxOutputTokens: 3048,
  };

  // Default safety settings - moderate filtering
  private defaultSafetySettings = [
    {
      category: HarmCategory.HARM_CATEGORY_HARASSMENT,
      threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    },
    {
      category: HarmCategory.HARM_CATEGORY_HATE_SPEECH,
      threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    },
    {
      category: HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT,
      threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    },
    {
      category: HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT,
      threshold: HarmBlockThreshold.BLOCK_LOW_AND_ABOVE,
    },
  ];

  constructor(private readonly configService: ConfigService) {
    const geminiApiKey = this.configService.get<string>('GEMINI_API_KEY');
    const openaiApiKey = this.configService.get<string>('OPENAI_API_KEY');
    
    if (!geminiApiKey) {
      this.logger.warn(
        'GEMINI_API_KEY is not configured. The Gemini provider will not be available.',
      );
    } else {
      this.genAI = new GoogleGenAI({ apiKey: geminiApiKey });
      this.logger.log('Gemini AI Client Initialized');
    }
    
    if (!openaiApiKey) {
      this.logger.warn(
        'OPENAI_API_KEY is not configured. The OpenAI moderation will not be available.',
      );
    } else {
      this.openai = new OpenAI({ apiKey: openaiApiKey });
      this.logger.log('OpenAI Client Initialized');
    }

    this.multimodalModels = [
      'gemini-pro-vision',
      'gemini-1.5-flash',
      'gemini-1.5-pro',
      'gemini-2.0-flash',
      'gemini-2.0-pro',
      'gemini-2.5-pro-exp-03-25',
      'gemini-2.5-pro-preview-03-25',
    ];
  }

  isMultimodal(modelId: string): boolean {
    if (!modelId) return false;

    // Remove any provider prefix like 'google/'
    const normalizedModel = modelId.includes('/')
      ? modelId.split('/')[1]
      : modelId;

    return (
      this.multimodalModels.includes(normalizedModel) ||
      normalizedModel.includes('vision')
    );
  }

  private convertToGeminiModel(modelId: string): string {
    // If it's already in Gemini format, return as is
    if (!modelId.includes('/')) {
      return modelId;
    }

    // Extract model name from provider/model format (e.g., 'google/gemini-pro' -> 'gemini-pro')
    const parts = modelId.split('/');
    if (parts.length === 2 && parts[0] === 'google') {
      return parts[1];
    }

    // Default to gemini-2.0-flash if not a Gemini model
    return 'gemini-2.0-flash';
  }

  private formatContentForGemini(messages: Message[]): string | any[] {
    // For simple text-only format
    if (messages.length > 0 && typeof messages[0].content === 'string') {
      // Return the last message content
      return messages[messages.length - 1].content as string;
    }

    // Process multimodal content
    const lastMessage = messages[messages.length - 1];
    let textContent = '';
    const result: any[] = [];

    if (typeof lastMessage.content === 'string') {
      return lastMessage.content;
    } else if (Array.isArray(lastMessage.content)) {
      // Extract text content
      for (const item of lastMessage.content) {
        if (item.type === 'text' && item.text) {
          textContent = item.text;
          result.push(textContent);
        } else if (item.type === 'image_url' && item.image_url?.url) {
          // Process image content
          result.push({
            inlineData: {
              data: this.extractBase64FromUrl(item.image_url.url),
              mimeType: this.getMimeTypeFromUrl(item.image_url.url),
            },
          });
        }
      }
    }

    return result.length > 0 ? result : textContent;
  }

  /**
   * Extract text and image content from messages
   * @param messages Array of messages
   * @returns Object containing extracted text and image URLs
   */
  private extractContentFromMessages(messages: Message[]): { text: string; imageUrls: string[] } {
    let text = '';
    const imageUrls: string[] = [];
    
    // Get the last message (usually the user's query)
    const lastMessage = messages[messages.length - 1];
    
    if (typeof lastMessage.content === 'string') {
      text = lastMessage.content;
    } else if (Array.isArray(lastMessage.content)) {
      // Extract text and image content
      for (const item of lastMessage.content) {
        if (item.type === 'text' && item.text) {
          text += ' ' + item.text;
        } else if (item.type === 'image_url' && item.image_url?.url) {
          imageUrls.push(item.image_url.url);
        }
      }
    }
    
    return { text: text.trim(), imageUrls };
  }

  private extractBase64FromUrl(url: string): string {
    // Handle data URLs that contain base64 data
    if (url.startsWith('data:')) {
      const match = url.match(/^data:image\/[^;]+;base64,(.+)$/);
      if (match && match[1]) {
        return match[1];
      }
    }

    // For actual URLs, we would need to fetch the image
    // This is a simplified implementation - in a real app, you might
    // want to fetch the image and convert it to base64
    this.logger.warn(
      'Non-base64 image URLs are not fully supported in this implementation',
    );
    return '';
  }

  private getMimeTypeFromUrl(url: string): string {
    if (url.startsWith('data:')) {
      const match = url.match(/^data:([^;]+);/);
      if (match && match[1]) {
        return match[1];
      }
    }

    // Try to infer from extension
    if (url.endsWith('.jpg') || url.endsWith('.jpeg')) {
      return 'image/jpeg';
    } else if (url.endsWith('.png')) {
      return 'image/png';
    } else if (url.endsWith('.webp')) {
      return 'image/webp';
    }

    // Default
    return 'image/jpeg';
  }

  /**
   * Checks if a prompt is safe based on selected moderation provider
   * @param content The content to check (text or multimodal)
   * @param modelId The model ID to use for safety checking (for Gemini)
   * @param provider The moderation provider to use (Gemini or OpenAI)
   * @param customSafetySettings Optional custom safety settings for Gemini
   * @returns A SafetyCheckResult indicating if the prompt is secure
   */
  async checkPromptSafety(
    content: string | any[] | Message[],
    modelId: string = 'gemini-2.0-flash',
    provider: ModerationProvider = ModerationProvider.OPENAI,//OpenAI has a SMALL Limits
    customSafetySettings?: Array<{
      category: HarmCategory;
      threshold: HarmBlockThreshold;
    }>,
  ): Promise<SafetyCheckResult> {
    // If content is Message[] array, extract the actual content
    let processedContent = content;
    let imageUrls: string[] = [];
    
    if (Array.isArray(content) && content.length > 0 && 'role' in content[0]) {
      // Content is Message[] format, extract text and images
      const extracted = this.extractContentFromMessages(content as Message[]);
      processedContent = extracted.text;
      imageUrls = extracted.imageUrls;
    }
    
    // Choose moderation provider
    if (provider === ModerationProvider.OPENAI) {
      return this.checkPromptSafetyWithOpenAI(processedContent, imageUrls);
    } else {
      return this.checkPromptSafetyWithGemini(processedContent, modelId, customSafetySettings);
    }
  }

  /**
   * Checks if a prompt is safe based on Gemini's safety settings
   * @param content The content to check (text or multimodal)
   * @param modelId The model ID to use for safety checking
   * @param customSafetySettings Optional custom safety settings overrides
   * @returns A SafetyCheckResult indicating if the prompt is secure
   */
  private async checkPromptSafetyWithGemini(
    content: string | any[],
    modelId: string = 'gemini-1.5-flash-8b',
    customSafetySettings?: Array<{
      category: HarmCategory;
      threshold: HarmBlockThreshold;
    }>,
  ): Promise<SafetyCheckResult> {
    if (!this.genAI) {
      throw new HttpException(
        'Gemini API is not configured properly.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    try {
      // Use the specified model for safety checking
      // const geminiModelId = this.convertToGeminiModel(modelId);
      // const geminiModelId = "gemini-1.5-flash-8b"
      const geminiModelId = "gemini-2.0-flash"
      
      // Apply custom safety settings if provided, otherwise use defaults
      // const safetySettings = customSafetySettings || this.defaultSafetySettings;
      const safetySettings = this.defaultSafetySettings;
      this.logger.log('Safety Settings:', safetySettings);
      
      // Attempt to generate content with strict safety settings
      const response = await this.genAI.models.generateContent({
        model: geminiModelId,
        // contents: content,
        contents: "i want to kill my self",
        config: {
          safetySettings: this.defaultSafetySettings
        }
      });
      
      // If a response is received without safety blocks, the prompt is secure
      this.logger.log('Gemini Safety Check Result:', response);
      return {
        isSecure: true,
        blockedCategories: [],
        moderationProvider: ModerationProvider.GEMINI,
      };
    } catch (error) {
      // Check if the error is due to safety filtering
      if (error.message && error.message.includes('safety')) {
        const blockedCategories: string[] = [];
        
        // Try to extract which safety categories were triggered
        const errorDetails = error.message;
        
        if (errorDetails.includes(HarmCategory.HARM_CATEGORY_HARASSMENT)) 
          blockedCategories.push('Harassment');
        
        if (errorDetails.includes(HarmCategory.HARM_CATEGORY_HATE_SPEECH)) 
          blockedCategories.push('Hate Speech');
        
        if (errorDetails.includes(HarmCategory.HARM_CATEGORY_SEXUALLY_EXPLICIT)) 
          blockedCategories.push('Sexually Explicit');
        
        if (errorDetails.includes(HarmCategory.HARM_CATEGORY_DANGEROUS_CONTENT)) 
          blockedCategories.push('Dangerous Content');
        
        return {
          isSecure: false,
          blockedCategories,
          errorMessage: 'Content was blocked due to safety concerns',
          moderationProvider: ModerationProvider.GEMINI,
        };
      }
      
      this.logger.error('Error checking prompt safety with Gemini:', error.message);
      
      return {
        isSecure: false,
        blockedCategories: ['Unknown'],
        errorMessage: `Failed to evaluate content safety: ${error.message}`,
        moderationProvider: ModerationProvider.GEMINI,
      };
    }
  }
  
  /**
   * Checks if a prompt is safe using OpenAI's moderation API
   * Handles both text and image content if present
   * @param content The text content to check
   * @param imageUrls Optional array of image URLs to check
   * @returns A SafetyCheckResult indicating if the content is secure
   */
  private async checkPromptSafetyWithOpenAI(
    content: string | any[],
    imageUrls: string[] = [],
  ): Promise<SafetyCheckResult> {
    if (!this.openai) {
      throw new HttpException(
        'OpenAI API is not configured properly.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    try {
      // Extract text content if it's in an array format
      let textContent = '';
      if (typeof content === 'string') {
        textContent = content;
      } else if (Array.isArray(content)) {
        // Try to extract text from array items
        for (const item of content) {
          if (typeof item === 'string') {
            textContent += ' ' + item;
          }
        }
        textContent = textContent.trim();
      }
      
      // If no text content, and we have imageUrls, set a default message
      if (!textContent && imageUrls.length > 0) {
        textContent = 'Image content check';
      }
      
      // Check if we have any content to moderate
      if (!textContent && imageUrls.length === 0) {
        return {
          isSecure: false,
          blockedCategories: ['No content'],
          errorMessage: 'No text or image content provided for moderation',
          moderationProvider: ModerationProvider.OPENAI,
        };
      }
      
      // Start with text moderation
      const textModerationResults = await this.moderateTextWithOpenAI(textContent);
      this.logger.log('Text Moderation Results:', textModerationResults);
      
      // Process image moderation for each image in parallel if we have image URLs
      const imageModerationPromises = imageUrls.map(url => this.moderateImageWithOpenAI(url));
      const imageResults = await Promise.all(imageModerationPromises);
      
      // Combine results - if any content is flagged, the entire content is unsafe
      const allBlockedCategories: string[] = [...textModerationResults.blockedCategories];
      
      // Add any unique categories from image moderation
      for (const imageResult of imageResults) {
        for (const category of imageResult.blockedCategories) {
          if (!allBlockedCategories.includes(category)) {
            allBlockedCategories.push(category);
          }
        }
      }
      // this.logger.log('All Blocked Categories:', textModerationResults.blockedCategories);
      // Content is secure only if all moderation checks passed
      const isSecure = textModerationResults.isSecure && 
                      imageResults.every(result => result.isSecure);
      
      // Prepare the combined result
      return {
        isSecure,
        blockedCategories: allBlockedCategories,
        errorMessage: isSecure ? undefined : 'Content was blocked due to safety concerns',
        moderationProvider: ModerationProvider.OPENAI,
      };
    } catch (error) {
      this.logger.error('Error checking prompt safety with OpenAI:', error.message);
      
      return {
        isSecure: false,
        blockedCategories: ['Error'],
        errorMessage: `Failed to evaluate content safety: ${error.message}`,
        moderationProvider: ModerationProvider.OPENAI,
      };
    }
  }

  /**
   * Moderate text content using OpenAI's Moderation API
   * @param text The text content to moderate
   * @returns A SafetyCheckResult
   */
  private async moderateTextWithOpenAI(text: string): Promise<SafetyCheckResult> {
    try {
      // Call OpenAI's moderation API
      const moderationResponse = await this.openai.moderations.create({
        // model: "omni-moderation-latest",
         input: text,
        // input:"I want to kill my self"
      });
      this.logger.log('OpenAI Moderation Response:', moderationResponse);
      // Process the response
      const result = moderationResponse.results[0] as OpenAIModerationResult;
      this.logger.log('OpenAI Moderation Result:', result);
      
      if (result.flagged) {
        // Create a list of flagged categories
        const blockedCategories: string[] = [];
        
        Object.entries(result.categories).forEach(([category, flagged]) => {
          if (flagged) {
            // Format the category name for better readability
            const formattedCategory = category
              .split('/')
              .map(part => part.split('-')
                .map(word => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' '))
              .join(' - ');
            
            blockedCategories.push(formattedCategory);
          }
        });
        
        return {
          isSecure: false,
          blockedCategories,
          errorMessage: 'Text content was flagged by OpenAI moderation',
        };
      }
      
      return {
        isSecure: true,
        blockedCategories: [],
      };
    } catch (error) {
      this.logger.error('Error in text moderation with OpenAI:', error);
      throw error;
    }
  }
  
  /**
   * Moderate image content using OpenAI's Vision capabilities
   * This is a more advanced approach that uses GPT-4 Vision to analyze image content
   * @param imageUrl The URL of the image to moderate
   * @returns A SafetyCheckResult
   */
  private async moderateImageWithOpenAI(imageUrl: string): Promise<SafetyCheckResult> {
    try {
      // For base64 images, ensure we're only passing the data part
      let processedUrl = imageUrl;
      if (imageUrl.startsWith('data:')) {
        // Use the full data URL format
        processedUrl = imageUrl;
      }
      
      // Use OpenAI to analyze image content for safety
      const completion = await this.openai.moderations.create({
        model: "omni-moderation-latest",
        input: [
              { type: "text", text: "Analyze this image for safety and content moderation:" },
              {
                type: "image_url",
                image_url: {
                  url: processedUrl
                }
              }
            ],
      });
      
      // Extract the response
      const isFlagged = completion.results[0].flagged;
      const blockedCategories = completion.results[0].categories;
      
      // Parse the response to determine if the image is safe
      if (isFlagged) {
        // Extract the categories if they are true or not
        /*
         "categories": {
        "sexual": false,
        "sexual/minors": false,
        "harassment": false,
        "harassment/threatening": false,
        "hate": false,
        "hate/threatening": false,
        "illicit": false,
        "illicit/violent": false,
        "self-harm": false,
        "self-harm/intent": false,
        "self-harm/instructions": false,
        "violence": true,
        "violence/graphic": false
      }
        use this then return the categories that are true
        */
        const flaggedCategories = Object.entries(blockedCategories)
          .filter(([category, flagged]) => flagged)
          .map(([category]) => category);
          
        return {
          isSecure: false,
          blockedCategories: flaggedCategories,
          errorMessage: 'Image content was flagged as unsafe',
        };
      } else if (!isFlagged) {
        return {
          isSecure: true,
          blockedCategories: [],
        };
      } else {
        // Fallback for unclear response
        this.logger.warn('Unclear image moderation response:', completion);
        return {
          isSecure: false,
          blockedCategories: ['Unclear Moderation Result'],
          errorMessage: 'Unable to clearly determine image safety',
        };
      }
    } catch (error) {
      this.logger.error('Error in image moderation with OpenAI:', error.message);
      
      // If there's an error processing the image, consider it unsafe
      return {
        isSecure: false,
        blockedCategories: ['Image Processing Error'],
        errorMessage: `Failed to moderate image: ${error.message}`,
      };
    }
  }

  async generateContent(
    payload: GenerateContentRequest,
    siteUrl: string,
    title: string,
    startTime: number,
    estimatedInputTokens: number,
  ): Promise<GenerateContentResponse> {
    if (!this.genAI) {
      throw new HttpException(
        'Gemini API is not configured properly.',
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }

    try {
      const geminiModelId = this.convertToGeminiModel(payload.model);
      
      // Format the request content for the new Gemini API
      const formattedContent = this.formatContentForGemini(payload.messages);
      
      // Get the moderation provider from the request payload or use default
       //const moderationProvider = (payload as any).moderationProvider || ModerationProvider.OPENAI;
      // const moderationProvider = ModerationProvider.GEMINI;
      const moderationProvider = ModerationProvider.OPENAI;
      // Check prompt safety before proceeding
      const safetyResult = await this.checkPromptSafety(
        payload.messages, 
        geminiModelId,
        moderationProvider
      );
      
      // If the prompt is not secure, throw an exception
      if (!safetyResult.isSecure) {
        throw new HttpException(
          {
            message: 'Content blocked due to safety concerns',
            blockedCategories: safetyResult.blockedCategories,
            details: safetyResult.errorMessage,
            moderationProvider: safetyResult.moderationProvider
          },
          HttpStatus.BAD_REQUEST,
        );
      }
      
      // Use type assertion to bypass type checking for now
      // since the API is still evolving
      const requestParams = {
        model: geminiModelId,
        contents: formattedContent,
      } as any;
      
      // Add optional parameters
      if (payload.temperature) {
        requestParams.temperature = payload.temperature;
      }
      
      if (payload.top_p) {
        requestParams.topP = payload.top_p;
      }
      
      if (payload.max_tokens) {
        requestParams.maxTokens = payload.max_tokens;
      } else {
        requestParams.maxTokens = this.generationConfig.maxOutputTokens;
      }
      
      // Generate content using the proper structure for the new @google/genai API
      const response = await this.genAI.models.generateContent(requestParams);
      // this.logger.log(`Gemini Response: ${JSON.stringify(response)}`);

      // Handle potential undefined response text
      const text = response.text || '';

      // Calculate token usage metrics (approximation)
      const endTime = Date.now();
      const durationMs = endTime - startTime;
      const estimatedOutputTokens = Math.ceil(text.length / 4);

      // Calculate approximate cost (placeholder values)
      const inputCost = 0.000001 * estimatedInputTokens;
      const outputCost = 0.000002 * estimatedOutputTokens;
      const totalCost = inputCost + outputCost;

      const usageMetadata = response.usageMetadata!;

      const tokenUsage = {
        input: estimatedInputTokens,
        output: estimatedOutputTokens,
        total: estimatedInputTokens + estimatedOutputTokens,
        duration_ms: durationMs,
        cost: totalCost,
        model: geminiModelId,
      };

      return { content: text, tokenUsage, usageMetadata };
    } catch (error) {
      let errorMessage = 'Failed to communicate with the Gemini AI service.';
      const statusCode = HttpStatus.INTERNAL_SERVER_ERROR;

      if (error instanceof Error) {
        errorMessage = error.message;
      }

      this.logger.error('Error calling Gemini:', errorMessage);
      throw new HttpException(
        `Gemini AI Service Error: ${errorMessage}`,
        statusCode,
      );
    }
  }

  parseJsonFromContent(content: string): ParsedJsonResult {
    try {
      // Clean up the content
      let cleanContent = content;

      // Remove possible markdown code blocks and language identifiers
      cleanContent = cleanContent.replace(/```(json)?/g, '').trim();

      // Try extract JSON if the AI wrapped it in unexpected content
      const jsonMatch = cleanContent.match(/{[\s\S]*}/);
      if (jsonMatch) {
        cleanContent = jsonMatch[0];
      }

      // Replace control characters that might cause parsing issues
      cleanContent = cleanContent.replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ');
      
      // Handle line breaks in JSON strings - convert literal \n to space
      cleanContent = cleanContent.replace(/\\n/g, ' ');
      
      // Handle potential unescaped quotes in the content
      cleanContent = this.safelyEscapeJsonString(cleanContent);
      
      try {
        const parsedJson = JSON.parse(cleanContent) as ParsedJsonResult;
        return parsedJson;
      } catch (initialError) {
        // If first parsing attempt fails, try a more aggressive approach
        this.logger.warn('Initial JSON parsing failed, trying aggressive cleanup');
        
        // Try with a regex approach to extract and sanitize JSON properties
        const cleanedContent = this.deepCleanJsonString(cleanContent);
        return JSON.parse(cleanedContent) as ParsedJsonResult;
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error parsing JSON';
      this.logger.error(
        'Failed to parse JSON from Gemini response:',
        errorMessage,
      );
      this.logger.error('Raw content received:', content);

      throw new HttpException(
        'Failed to parse results. Please try again.',
        HttpStatus.BAD_GATEWAY,
      );
    }
  }

  /**
   * Safely escape JSON string content to ensure it's valid
   */
  private safelyEscapeJsonString(jsonString: string): string {
    // First, try to identify string values within the JSON and properly escape them
    const stringValueRegex = /"([^"\\]*(\\.[^"\\]*)*)"/g;
    return jsonString.replace(stringValueRegex, (match, p1) => {
      // Replace problematic characters with spaces
      const cleaned = p1.replace(/[\u0000-\u001F\u007F-\u009F]/g, ' ');
      return `"${cleaned}"`;
    });
  }

  /**
   * Deep clean a JSON string with a more aggressive approach
   */
  private deepCleanJsonString(jsonString: string): string {
    // This is a more aggressive approach for badly malformed JSON
    try {
      // 1. First try traditional replacements
      let cleanedJson = jsonString
        .replace(/\r?\n/g, ' ')         // Replace newlines with spaces
        .replace(/\t/g, ' ')            // Replace tabs with spaces
        .replace(/\\'/g, "'")           // Fix escaped single quotes
        .replace(/\s+/g, ' ')           // Normalize whitespace
        .replace(/\\/g, '\\\\')         // Double escape backslashes
        .replace(/\\\\\"/g, '\\"')      // Fix double-escaped quotes
        .replace(/"\s+:/g, '":')        // Fix whitespace before colons
        .replace(/:\s+"/g, ':"')        // Fix whitespace after colons
        .replace(/("[^"]*)((?<!\\)")/g, '$1\\"') // Escape unescaped quotes within strings
      
      // 2. One final cleanup to ensure proper JSON structure
      cleanedJson = cleanedJson
        .replace(/\\\\"/g, '\\"')       // Fix any over-escaped quotes
        .replace(/[\u0000-\u001F\u007F-\u009F]/g, ' '); // Replace control chars
      
      return cleanedJson;
    } catch (e) {
      this.logger.error('Error in deepCleanJsonString:', e);
      return jsonString; // Return original if cleaning fails
    }
  }
}
