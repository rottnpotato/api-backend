import { Injectable, Logger, HttpException, HttpStatus } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiFactoryService } from '../ai-factory/ai-factory.service';
import { SystemPromptService } from './services/system-prompt.service';
import { AiProviderType } from '../../common/interfaces/ai-provider.enum';
import { GenerateRequestDto } from './dto/generate-request.dto';
import { OptimizeRequestDto } from './dto/optimize-request.dto';
import { EnhanceRequestDto } from './dto/enhance-request.dto';
import { BulkGenerateRequestDto } from './dto/bulk-generate-request.dto';
import { BulkGenerateResponseDto } from './dto/bulk-generate-response.dto';
import {
  GenerateContentRequest,
  Message,
  MessageContentItem,
  TokenUsage,
} from '../../common/interfaces/ai-provider.interface';
import { BaseAiRequest } from '../../common/interfaces/ai-request.interface';
import fetch from 'node-fetch';

// Interface for license check results
interface LicenseCheckResult {
  valid: boolean;
  message: string;
  status: string;
}

// Type for product data
interface ProductData {
  name?: string;
  title?: string;
  description?: string;
  short_description?: string;
  image_url?: string;
  categories?: string[];
  attributes?: Record<string, unknown>;
}

// Interface for standard AI response
interface AiResponse {
  success: boolean;
  data: Record<string, unknown>;
  usageMetadata: {};
  statistics: {
    model: string;
    tokens: {
      input: number;
      output: number;
      total: number;
    };
    duration_ms: number;
    estimated_cost_usd: number;
  };
}

@Injectable()
export class AiProxyService {
  private readonly logger = new Logger(AiProxyService.name);
  private readonly defaultModel: string;

  constructor(
    private readonly configService: ConfigService,
    private readonly aiFactoryService: AiFactoryService,
    private readonly systemPromptService: SystemPromptService,
  ) {
    this.defaultModel = this.configService.get<string>('defaultModel') || '';
  }

  // license check functionality 
  // async validateLicense(
  //   licenseKey: string,
  //   siteUrl: string,
  // ): Promise<LicenseCheckResult> {
  //   this.logger.log(`Validating license for site: ${siteUrl}`);
  //
  //   try {
  //     const licenseCheck = (await this.licenseService.validateLicenseForSite(
  //       licenseKey,
  //       siteUrl,
  //     )) as LicenseCheckResult;
  //
  //     if (!licenseCheck.valid) {
  //       this.logger.warn(
  //         `License validation failed: Key=${licenseKey}, Site=${siteUrl}, Status=${licenseCheck.status}`,
  //       );
  //       throw new HttpException(
  //         {
  //           success: false,
  //           message: licenseCheck.message,
  //           license_status: licenseCheck.status,
  //         },
  //         HttpStatus.FORBIDDEN,
  //       );
  //     }
  //
  //     this.logger.log(`License validated successfully for site: ${siteUrl}`);
  //     return licenseCheck;
  //   } catch (error) {
  //     // If it's already an HttpException, rethrow it
  //     if (error instanceof HttpException) {
  //       throw error;
  //     }
  //     // Handle error with proper type checking
  //     const errorMessage =
  //       error instanceof Error
  //         ? error.message
  //         : 'Unknown license validation error';
  //     const errorStatus = this.getErrorStatus(error);
  //
  //     this.logger.error(
  //       `License validation error: ${errorMessage}`,
  //       error instanceof Error ? error.stack : undefined,
  //     );
  //
  //     throw new HttpException(
  //       {
  //         success: false,
  //         message: errorMessage,
  //         license_status: errorStatus,
  //       },
  //       HttpStatus.FORBIDDEN,
  //     );
  //   }
  // }

  // Helper method to safely extract status from errors
  private getErrorStatus(error: unknown): string {
    if (
      error &&
      typeof error === 'object' &&
      'status' in error &&
      typeof error.status === 'string'
    ) {
      return error.status;
    }
    return 'error';
  }

  // Common method to handle AI requests
  private async processAiRequest(
    request: BaseAiRequest,
    messages: Message[],
    operationType: string,
    inputTokenEstimate: number,
    modelOverride?: string,
  ): Promise<AiResponse> {
    const {site_url, model_preference, provider_preference } =
      request;

    this.logger.log(`Processing ${operationType} request for site ${site_url}`);
    this.logger.debug(
      `Request details: provider=${provider_preference || 'default'}, model=${modelOverride || model_preference || this.defaultModel}`,
    );

    // Get the appropriate AI provider
    const providerType = AiProviderType.GEMINI;

    this.logger.debug(`Selected provider type: ${providerType || 'default'}`);

    const aiProvider = this.aiFactoryService.getProvider(providerType);

    // Check if the provider is available
    if (
      providerType &&
      !this.aiFactoryService.isProviderAvailable(providerType)
    ) {
      const errorMsg = `The requested AI provider '${provider_preference}' is not available or not configured properly.`;
      this.logger.error(errorMsg);
      throw new HttpException(errorMsg, HttpStatus.BAD_REQUEST);
    }

    try {
      // Get the active system prompt
      let systemMessage: Message;
      try {
        const systemPrompt = await this.systemPromptService.getActiveSystemPrompt();
        systemMessage = {
          role: 'system',
          content: systemPrompt.Content,
        };
        this.logger.debug(`Using system prompt ID: ${systemPrompt.Id}`);
      } catch (error) {
        // If no system prompt is found, use a default one
        this.logger.warn(`Could not retrieve system prompt: ${error.message}, using default`);
        systemMessage = {
          role: 'system',
          content: 'You are a helpful AI assistant.',
        };
      }

      // Add system message as the first message if it doesn't already exist
      if (!messages.some(m => m.role === 'system')) {
        messages = [systemMessage, ...messages];
      }

      // Prepare the AI request payload
      const payload: GenerateContentRequest = {
        // model: modelOverride || model_preference || this.defaultModel,
        model: this.defaultModel,
        messages,
        temperature: 2,
        max_tokens: 3000,
      };

      this.logger.debug(
        `Using model: ${payload.model}, with ${messages.length} messages and ${inputTokenEstimate} estimated input tokens`,
      );

      const startTime = Date.now();

      // Call the AI provider
      this.logger.log(
        `Calling ${providerType || 'default'} provider for ${operationType}`,
      );

      const { content, tokenUsage, usageMetadata } = await aiProvider.generateContent(
        payload,
        site_url!,
        `AI ${operationType}`,
        startTime,
        inputTokenEstimate,
      );
      this.logger.log(`Usage Metadata: ${JSON.stringify(usageMetadata)}`);

      this.logger.log(
        `AI provider response received for ${operationType}, content length: ${content.length} chars`,
      );
      this.logger.log(`Content: ${content}`);
      this.logger.debug(
        `Token usage: input=${tokenUsage.input}, output=${tokenUsage.output}, total=${tokenUsage.total}`,
      );

      // Try to parse JSON from the response
      try {
        this.logger.debug('Attempting to parse JSON response');
        
        // Maximum number of retry attempts for JSON parsing
        const maxRetries = 2;
        let parsedContent;
        let lastError;
        
        // Try multiple parsing strategies with decreasing strictness
        for (let attempt = 0; attempt <= maxRetries; attempt++) {
          try {
            if (attempt === 0) {
              // First attempt: regular parsing
              parsedContent = aiProvider.parseJsonFromContent(content);
              break;
            } else if (attempt === 1) {
              // Second attempt: try to extract just the JSON portion with a wider regex
              const jsonRegex = /{[\s\S]*?}(?=\s*$)/;
              const match = content.match(jsonRegex);
              if (match) {
                const jsonPart = match[0];
                this.logger.debug(`Retry attempt ${attempt}: Extracted JSON portion`);
                parsedContent = aiProvider.parseJsonFromContent(jsonPart);
                break;
              }
            } else if (attempt === 2) {
              // Final attempt: manually reconstruct the JSON structure
              this.logger.debug('Final attempt: Manually reconstructing JSON structure');
              
              // Extract key-value pairs with a more flexible regex
              const extractedPairs = {};
              const keyValueRegex = /"([^"]+)"\s*:\s*("(?:\\.|[^"\\])*"|[\d.]+|\[.*?\]|true|false|null)/g;
              let match;
              
              while ((match = keyValueRegex.exec(content)) !== null) {
                try {
                  const key = match[1];
                  let value = match[2];
                  
                  // Try to parse the value properly
                  if (value.startsWith('"') && value.endsWith('"')) {
                    // It's a string, clean it up
                    value = value.slice(1, -1).replace(/\\"/g, '"');
                  } else if (value.startsWith('[') && value.endsWith(']')) {
                    // It's an array, try to parse it
                    try {
                      value = JSON.parse(value);
                    } catch (e) {
                      // If array parsing fails, keep as string
                      value = value.replace(/^\[|\]$/g, '').split(',').map(item => item.trim());
                    }
                  }
                  
                  extractedPairs[key] = value;
                } catch (e) {
                  this.logger.debug(`Error extracting key-value pair: ${e.message}`);
                }
              }
              
              if (Object.keys(extractedPairs).length > 0) {
                this.logger.debug(`Extracted ${Object.keys(extractedPairs).length} key-value pairs`);
                parsedContent = extractedPairs;
                break;
              }
            }
          } catch (e) {
            lastError = e;
            this.logger.debug(`Parsing attempt ${attempt} failed: ${e.message}`);
          }
        }
        
        // If we still couldn't parse, throw the last error
        if (!parsedContent) {
          throw lastError || new Error('Failed to parse content after multiple attempts');
        }

        this.logger.log(
          `Successfully parsed JSON response from ${providerType || 'default'} provider`,
        );

        return {
          success: true,
          data: parsedContent,
          usageMetadata: usageMetadata,
          statistics: {
            model: tokenUsage.model,
            tokens: {
              input: tokenUsage.input,
              output: tokenUsage.output,
              total: tokenUsage.total,
            },
            duration_ms: tokenUsage.duration_ms,
            estimated_cost_usd: tokenUsage.cost,
          },
        };
      } catch (parseError) {
        // Return raw content if JSON parsing fails
        this.logger.error(
          `Failed to parse JSON response: ${parseError.message}`,
        );
        this.logger.debug(
          `Raw content received (first 200 chars): ${content.substring(0, 200)}...`,
        );

        return {
          success: true,
          data: { raw_content: content },
          usageMetadata: usageMetadata,
          statistics: {
            model: tokenUsage.model,
            tokens: {
              input: tokenUsage.input,
              output: tokenUsage.output,
              total: tokenUsage.total,
            },
            duration_ms: tokenUsage.duration_ms,
            estimated_cost_usd: tokenUsage.cost,
          },
        };
      }
    } catch (error) {
      const errorMessage =
        error instanceof Error ? error.message : 'Unknown error';
      this.logger.error(
        `Error calling AI provider for ${operationType}: ${errorMessage}`,
      );

      if (error instanceof HttpException) {
        // If it's already an HTTP exception, just rethrow it
        throw error;
      }

      throw new HttpException(
        `AI Service Error: ${errorMessage}`,
        HttpStatus.INTERNAL_SERVER_ERROR,
      );
    }
  }

  async generateContent(generateRequestDto: GenerateRequestDto) {
  
  
    // Get the appropriate AI provider for multimodal check
    const aiProvider = this.aiFactoryService.getProvider(AiProviderType.GEMINI);
  
    // Handle both single image URL string and array of image URLs
    let imageUrls: string[] = [];
    if (generateRequestDto.productImage) {
      if (typeof generateRequestDto.productImage === 'string') {
        if (generateRequestDto.productImage.trim() !== '') {
          imageUrls = [generateRequestDto.productImage];
        }
      } else if (Array.isArray(generateRequestDto.productImage)) {
        imageUrls = generateRequestDto.productImage.filter((url) => url && url.trim() !== '');
      }
    }
  
    const hasImages = imageUrls.length > 0;
    let modelToUse = this.defaultModel;
    let useImage = false;
  
    if (hasImages) {
      if (aiProvider.isMultimodal(modelToUse)) {
        useImage = true;
        this.logger.log(
          `Using ${imageUrls.length} image(s) with preferred multimodal model: ${modelToUse}`
        );
      } else {
        this.logger.warn(
          `Warning: Image(s) provided, but preferred model '${modelToUse}' is not multimodal. Proceeding with text-only request.`
        );
      }
    }
    
    this.logger.log(`Product Attributes: ${JSON.stringify(generateRequestDto.productAttributes)}`);
  
    // Construct the unified prompt
    const promptText = `
      Persona: ${generateRequestDto.persona ?? 'You are an expert e-commerce SEO content optimizer. Enhance the given content while maintaining proper JSON structure and format.'}
      Language: ${generateRequestDto.language ?? 'English'}
      Analyze and enhance the following WooCommerce product data for maximum SEO impact and customer engagement:
  
      Current Product Data:
      ${JSON.stringify({
        productId: generateRequestDto.productId,
        productTitle: generateRequestDto.productTitle,
        productLongDescription: generateRequestDto.productLongDescription,
        productShortDescription: generateRequestDto.productShortDescription,
        productCategories: generateRequestDto.productCategories,
        productTags: generateRequestDto.productTags,
        productAttributes: generateRequestDto.productAttributes,
        productImage: generateRequestDto.productImage,
        userId: generateRequestDto.userId,
        currentDomain: generateRequestDto.currentDomain,
        model_preference: generateRequestDto.model_preference,
        provider_preference: generateRequestDto.provider_preference
      }, null, 2)}
  
      ${useImage ? `Consider the provided product image(s) in your enhancement.` : ''}
  
      Instructions:
      Enhance all the following elements while maintaining their original format:
  
      1. Product Title (max 60 characters):
      - Create an SEO-optimized, compelling title
      - Include primary keyword naturally
      - Make it click-worthy and descriptive
  
      2. Long Description (300-500 words):
      - Create detailed, SEO-rich content
      - Use headers, bullet points, and short paragraphs
      - Include benefits, features, and technical specs
      - Add social proof and trust signals
  
      3. Short Description (2-3 sentences):
      - Write a compelling summary with primary keyword
      - Highlight key benefits and USPs
      - Keep under 160 characters
  
      4. Categories:
      - Optimize for search relevance
      - Suggest additional relevant categories
      - Use industry-standard terminology
  
      5. Tags:
      - Generate high-search-volume tags
      - Include long-tail variations
      - Add trending and seasonal terms
  
      6. Attributes:
      - Optimize names and values
      - Suggest additional relevant attributes
      - Use standardized terminology
    
      *IMPORTANT*
      do not use markdown formatting for the response.


      Return the enhanced content in the following JSON structure:
      {
        "productTitle": "enhanced title",
        "productLongDescription": "enhanced long description (in html format)",
        "productShortDescription": "enhanced short description",
        "productCategories": ["enhanced", "categories"],
        "productTags": ["enhanced", "tags"],
        "productAttributes": [{"name": "enhanced name", "value": "enhanced value"}]
      }
    `;
  
    const messages: Message[] = [];
    this.logger.log(`Persona: ${generateRequestDto.persona}`);
    this.logger.log(`Prompt Text: ${promptText}`);
  
    if (useImage) {
      const contentItems: MessageContentItem[] = [
        { type: 'text', text: promptText },
      ];
  
      // Set a download timeout - if images aren't processed within the limit, fall back to text-only
      let imageProcessingSuccessful = false;
      try {
        
        let successfulImages = 0;
        
        // Process each image with a reasonable time limit
        const processPromises = imageUrls.map(async (imageUrl) => {
          if (contentItems.length > 5) return false; // Skip if we already have 5 images
          
          try {
            const imageData = await this.extractBase64FromImageUrl(imageUrl);
            if (imageData) {
              contentItems.push({
                type: 'image',
                inlineData: {
                  data: imageData,
                  mimeType: this.getMimeTypeFromUrl(imageUrl),
                },
              });
              successfulImages++;
              return true;
            }
            return false;
          } catch (err) {
            this.logger.warn(`Skipping problem image: ${imageUrl.substring(0, 30)}...`);
            return false;
          }
        });
        
        // Use Promise.all with timeout to process all images concurrently
        await Promise.all(processPromises);
        
        // If at least one image was processed successfully, use multimodal
        imageProcessingSuccessful = successfulImages > 0;
        
        this.logger.log(`Successfully processed ${successfulImages} out of ${imageUrls.length} images`);
      } catch (imageError) {
        this.logger.error(`Error in image processing: ${imageError.message}`);
        imageProcessingSuccessful = false;
      }
      
      // If image processing succeeded, use the multimodal approach, otherwise fall back to text
      if (imageProcessingSuccessful) {
        messages.push({ role: 'user', content: contentItems });
      } else {
        this.logger.warn('No images could be processed successfully. Falling back to text-only request.');
        messages.push({ role: 'user', content: promptText });
      }
    } else {
      messages.push({ role: 'user', content: promptText });
    }
  
    const response = await this.processAiRequest(
      generateRequestDto,
      messages,
      'Enhancing Product Content',
      Math.ceil(promptText.length / 4),
      modelToUse
    );
  
    if (response.success) {
      try {
        const enhancedContent = response.data;
        this.logger.log(`Usage Data: ${JSON.stringify(response.usageMetadata)}`);
        const { persona, ...restOfGenerateRequestDto } = generateRequestDto;
        return {
          ...restOfGenerateRequestDto,
          ...enhancedContent,
          usageMetadata: response.usageMetadata,
        };
      } catch (error) {
        this.logger.error('Failed to parse enhanced content:', error);
        return generateRequestDto;
      }
    }
  
    return generateRequestDto;
  }
  

//not used for now since we are not using contentType specific approach

  // // Renamed method to determine content format based on request context and fields
  // private determineContentFormat(request: GenerateRequestDto): { contentFormat: string, targetField: string } {
  //   // The structure for defining what content format to generate based on fields that are
  //   // empty or need generation
  //   const contentMapping = [
  //     { 
  //       field: 'productTitle', 
  //       contentFormat: 'product_name', 
  //       isEmpty: (request: GenerateRequestDto) => !request.productTitle || request.productTitle === '' || request.productTitle === 'Product Name'
  //     },
  //     { 
  //       field: 'productShortDescription', 
  //       contentFormat: 'short_description', 
  //       isEmpty: (request: GenerateRequestDto) => !request.productShortDescription || request.productShortDescription === '' || request.productShortDescription === 'Brief product description'
  //     },
  //     { 
  //       field: 'productLongDescription', 
  //       contentFormat: 'product_description', 
  //       isEmpty: (request: GenerateRequestDto) => !request.productLongDescription || request.productLongDescription === '' || request.productLongDescription === 'Detailed product description...'
  //     },
  //     { 
  //       field: 'metaDescription', 
  //       contentFormat: 'meta_description', 
  //       isEmpty: (request: GenerateRequestDto) => !request.metaDescription || request.metaDescription === ''
  //     },
  //     { 
  //       field: 'salesCopy', 
  //       contentFormat: 'sales_copy', 
  //       isEmpty: (request: GenerateRequestDto) => !request.salesCopy || request.salesCopy === ''
  //     },
  //     { 
  //       field: 'regularPrice', 
  //       contentFormat: 'pricing_recommendation', 
  //       isEmpty: (request: GenerateRequestDto) => !request.regularPrice || request.regularPrice === ''
  //     }
  //   ];

  //   // First, check for fields that have empty content and need generation
  //   for (const mapping of contentMapping) {
  //     if (mapping.isEmpty(request)) {
  //       return { 
  //         contentFormat: mapping.contentFormat, 
  //         targetField: mapping.field 
  //       };
  //     }
  //   }

  //   // // If explicit productDescriptionType is set to short_description, prioritize that
  //   // if (request.productDescriptionType === 'short_description') {
  //   //   return { 
  //   //     contentFormat: 'short_description', 
  //   //     targetField: 'productShortDescription' 
  //   //   };
  //   // }
    
  //   // Default to product description (long form) as the most common use case
  //   return { 
  //     contentFormat: 'product_description', 
  //     targetField: 'productLongDescription' 
  //   };
  // }

  // Helper method to extract base64 data from image URL
  private async extractBase64FromImageUrl(url: string): Promise<string> {
    try {
      // For data URLs that already contain base64 data
      if (url.startsWith('data:')) {
        const match = url.match(/^data:image\/[^;]+;base64,(.+)$/);
        if (match && match[1]) {
          // Basic validation of base64 data
          const base64Data = match[1];
          if (this.isValidBase64(base64Data)) {
            return base64Data;
          } else {
            this.logger.warn(`Invalid base64 data detected in image URL`);
            return '';
          }
        }
      }

      // For HTTP URLs, download the image and convert to base64
      if (url.startsWith('http://') || url.startsWith('https://')) {
        try {
          this.logger.log(`Downloading image from URL: ${url.substring(0, 30)}...`);
          const base64Data = await this.downloadImageAsBase64(url);
          if (base64Data) {
            return base64Data;
          } else {
            this.logger.warn(`Failed to download or convert image from URL: ${url.substring(0, 30)}...`);
          }
        } catch (downloadError) {
          this.logger.error(
            `Error downloading image from URL: ${url.substring(0, 30)}... - ${downloadError instanceof Error ? downloadError.message : 'Unknown error'}`,
          );
        }
      }

      this.logger.warn(
        `Unsupported image URL format: ${url.substring(0, 30)}...`,
      );
      
      // Return empty string to prevent runtime errors, but this won't display the image
      return '';
    } catch (error) {
      this.logger.error(
        `Error processing image URL: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return '';
    }
  }

  // Helper method to download an image and convert it to base64
  private async downloadImageAsBase64(url: string): Promise<string> {
    try {
      // Set a timeout for the fetch operation to prevent hanging
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 5000); // 5-second timeout
      
      // Fetch the image with timeout
      const response = await fetch(url, { 
        signal: controller.signal,
        timeout: 5000 // Additional timeout setting
      });
      
      clearTimeout(timeoutId); // Clear the timeout if fetch completes normally
      
      if (!response.ok) {
        this.logger.error(`Failed to fetch image: ${response.status} ${response.statusText}`);
        return '';
      }
      
      // Get the image as buffer
      const imageBuffer = await response.buffer();
      
      // Convert buffer to base64
      const base64Data = imageBuffer.toString('base64');
      
      // Validate the base64 data
      if (this.isValidBase64(base64Data)) {
        this.logger.log(`Successfully downloaded and converted image from URL: ${url.substring(0, 30)}...`);
        return base64Data;
      } else {
        this.logger.warn(`Invalid base64 data generated from downloaded image`);
        return '';
      }
    } catch (error) {
      // Check if this was a timeout error
      if (error.name === 'AbortError') {
        this.logger.warn(`Image download timed out after 5 seconds: ${url.substring(0, 30)}...`);
      } else {
        this.logger.error(
          `Error downloading image as base64: ${error instanceof Error ? error.message : 'Unknown error'}`,
        );
      }
      return '';
    }
  }

  // Helper method to determine if a string is valid base64
  private isValidBase64(str: string): boolean {
    if (!str) return false;
    
    try {
      // Check if the string contains only valid base64 characters
      return /^[A-Za-z0-9+/=]+$/.test(str) && str.length % 4 === 0;
    } catch (e) {
      return false;
    }
  }

  // Helper method to determine MIME type from URL
  private getMimeTypeFromUrl(url: string): string {
    try {
      if (url.startsWith('data:')) {
        const match = url.match(/^data:([^;]+);/);
        if (match && match[1]) {
          // Validate that it's an image MIME type
          if (match[1].startsWith('image/')) {
            return match[1];
          } else {
            this.logger.warn(`Non-image MIME type detected: ${match[1]}`);
            return 'image/jpeg'; // Default to a safe image type
          }
        }
      }

      // Try to infer from extension
      const lowerUrl = url.toLowerCase();
      if (lowerUrl.endsWith('.jpg') || lowerUrl.endsWith('.jpeg')) {
        return 'image/jpeg';
      } else if (lowerUrl.endsWith('.png')) {
        return 'image/png';
      } else if (lowerUrl.endsWith('.webp')) {
        return 'image/webp';
      } else if (lowerUrl.endsWith('.gif')) {
        return 'image/gif';
      }

      // Default
      return 'image/jpeg';
    } catch (error) {
      this.logger.error(
        `Error determining MIME type: ${error instanceof Error ? error.message : 'Unknown error'}`,
      );
      return 'image/jpeg';
    }
  }

  async optimizeContent(optimizeRequestDto: OptimizeRequestDto) {
    const { license_key, site_url, content, improvement_type } =
      optimizeRequestDto;

    // Comment out or remove the license check functionality since we're now using API key authentication
    // await this.validateLicense(license_key, site_url);

    // Construct prompt text
    let promptText = `I have the following content that needs to be optimized:\n\n"${content}"\n\n`;

    switch (improvement_type) {
      case 'seo':
        promptText +=
          'Please optimize this content for search engines (SEO):\n- Improve keyword usage naturally\n- Enhance readability and scannability\n- Optimize length and structure';
        break;
      case 'clarity':
        promptText +=
          'Please improve the clarity of this content:\n- Simplify complex sentences\n- Remove jargon or technical terms\n- Make it more accessible to general readers';
        break;
      case 'marketing':
        promptText +=
          'Please enhance the marketing effectiveness of this content:\n- Strengthen the value proposition\n- Add persuasive elements\n- Create a stronger call-to-action';
        break;
      case 'length_reduction':
        promptText +=
          'Please make this content more concise while preserving key information:\n- Remove redundancies\n- Shorten sentences\n- Focus on the most important points';
        break;
      case 'length_expansion':
        promptText +=
          'Please expand this content with additional relevant information:\n- Add more details and examples\n- Elaborate on key points\n- Provide context where helpful';
        break;
      default:
        promptText +=
          'Please improve this content for overall quality and effectiveness.';
    }

    promptText +=
      '\n\nReturn the optimized content as valid JSON in this format: {"optimized_content": "YOUR_CONTENT_HERE"}';

    // Create message array
    const messages: Message[] = [
      {
        role: 'system',
        content:
          'You are an AI assistant specializing in SEO content optimization. Provide helpful, accurate, and well-formatted responses in valid JSON format.',
      },
      {
        role: 'user',
        content: promptText,
      },
    ];

    const estimatedInputTokens = Math.ceil(promptText.length / 4 + 200);

    // Use the common method to process the request
    const response = await this.processAiRequest(
      optimizeRequestDto,
      messages,
      'Content Optimization',
      estimatedInputTokens,
    );

    // Return with the improvement type
    return {
      ...response,
      improvement_type,
    };
  }

  async enhanceContent(enhanceRequestDto: EnhanceRequestDto) {
    const { license_key, site_url, content, enhancement_type } =
      enhanceRequestDto;

    // Comment out or remove the license check functionality since we're now using API key authentication
    // await this.validateLicense(license_key, site_url);

    // Construct prompt text
    let promptText = `I have the following content that needs to be enhanced:\n\n"${content}"\n\n`;

    switch (enhancement_type) {
      case 'tone_professional':
        promptText +=
          'Please adjust the tone to be more professional while maintaining key information.';
        break;
      case 'tone_casual':
        promptText +=
          'Please adjust the tone to be more casual and conversational while maintaining key information.';
        break;
      case 'tone_persuasive':
        promptText +=
          'Please adjust the tone to be more persuasive and sales-oriented while maintaining key information.';
        break;
      case 'add_statistics':
        promptText +=
          'Please enhance this content by suggesting relevant statistical claims that could be included. (Note: Create plausible statistics for demonstration only)';
        break;
      case 'add_examples':
        promptText +=
          'Please enhance this content by adding relevant examples or use cases.';
        break;
      default:
        promptText += 'Please enhance this content for overall effectiveness.';
    }

    promptText +=
      '\n\nReturn the enhanced content as valid JSON in this format: {"enhanced_content": "YOUR_CONTENT_HERE"}';

    // Create message array
    const messages: Message[] = [
      {
        role: 'system',
        content:
          'You are an AI assistant specializing in content enhancement. Provide helpful, accurate, and well-formatted responses in valid JSON format.',
      },
      {
        role: 'user',
        content: promptText,
      },
    ];

    const estimatedInputTokens = Math.ceil(promptText.length / 4 + 200);

    // Use the common method to process the request
    const response = await this.processAiRequest(
      enhanceRequestDto,
      messages,
      'Content Enhancement',
      estimatedInputTokens,
    );

    // Return with the enhancement type
    return {
      ...response,
      enhancement_type,
    };
  }

  async bulkGenerateContent(bulkGenerateRequestDto: BulkGenerateRequestDto): Promise<BulkGenerateResponseDto> {
    this.logger.log(`Processing bulk generate request for ${bulkGenerateRequestDto.Products.length} products`);
    
    const processedProducts: GenerateRequestDto[] = [];
    const failedItems: { index: number; productId: number; error: string }[] = [];
    
    // Process each product sequentially to avoid overwhelming the AI service
    for (let i = 0; i < bulkGenerateRequestDto.Products.length; i++) {
      const product = bulkGenerateRequestDto.Products[i];
      
      try {
        this.logger.log(`Processing product ${i + 1}/${bulkGenerateRequestDto.Products.length}: ${product.productTitle || 'Unnamed'} (ID: ${product.productId})`);
        
        // Call the existing generate content method for each product
        const enhancedProduct = await this.generateContent(product);

        processedProducts.push(enhancedProduct as GenerateRequestDto);
        
        this.logger.log(`Successfully processed product ${i + 1}: ${product.productTitle || 'Unnamed'} (ID: ${product.productId})`);
      } catch (error) {
        this.logger.error(`Failed to process product at index ${i} (ID: ${product.productId}): ${error.message}`);
        
        // Add to failed items but continue processing other products
        failedItems.push({
          index: i,
          productId: product.productId,
          error: error.message || 'Unknown error'
        });
        
        // Still add the original product to maintain order
        processedProducts.push(product);
      }
    }
    
    this.logger.log(`Bulk processing completed. Processed: ${processedProducts.length - failedItems.length}/${bulkGenerateRequestDto.Products.length}, Failed: ${failedItems.length}`);
    
    const response: BulkGenerateResponseDto = {
      Products: processedProducts,
      success: failedItems.length === 0,
      totalProcessed: processedProducts.length,
      failedItems: failedItems.length > 0 ? failedItems : undefined
    };
    
    return response;  
  }
}