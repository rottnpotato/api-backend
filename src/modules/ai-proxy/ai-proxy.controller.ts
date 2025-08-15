import {
  Controller,
  Post,
  Body,
  HttpCode,
  HttpStatus,
  Get,
  Logger,
  BadRequestException,
  UnauthorizedException,
  Headers,
  UseGuards,
  Request,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AiProxyService } from './ai-proxy.service';
import { GenerateRequestDto } from './dto/generate-request.dto';
import { OptimizeRequestDto } from './dto/optimize-request.dto';
import { EnhanceRequestDto } from './dto/enhance-request.dto';
import { BulkGenerateRequestDto } from './dto/bulk-generate-request.dto';
import { AiFactoryService } from '../ai-factory/ai-factory.service';
import { ConfigService } from '@nestjs/config';
import { ApiKeyService } from '../license/api-key.service';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { UserSubscriptionService } from '../license/user-subscription.service';
import { SubscriptionStatusEnum } from '../license/dto/user-subscription.dto';

@Controller('api')
export class AiProxyController {
  private readonly logger = new Logger(AiProxyController.name);

  constructor(
    private readonly aiProxyService: AiProxyService,
    private readonly aiFactoryService: AiFactoryService,
    private readonly configService: ConfigService,
    private readonly apiKeyService: ApiKeyService,
    private readonly userSubscriptionService: UserSubscriptionService,
  ) {}

  // extract API key from headers
  private extractApiKey(headers: any): string | undefined {
    // Then try to get from x-api-key header
    if (headers['x-api-key']) {
      return headers['x-api-key'];
    }

    return undefined;
  }

  //  validate user subscription and API key
  private async validateUserAccess(req: any): Promise<{validApiKey: string, subscriptionId: number}> {
    const userId = req.user.userId;
    
    if (!userId) {
      this.logger.error('User ID is missing from authentication token');
      throw new UnauthorizedException('Authentication required for AI service access');
    }
    
    try {
      // Get user's active subscriptions
      const activeSubscriptions = await this.userSubscriptionService.getUserActiveSubscriptions(userId);
      
      if (!activeSubscriptions || activeSubscriptions.length === 0) {
        this.logger.error(`User ${userId} has no active subscriptions`);
        throw new UnauthorizedException('No active subscription found. Please purchase a subscription to use the AI service.');
      }
      
      // Find any API key associated with the user's subscriptions
      let validApiKey: string | null = null;
      let subscriptionId: number | null = null;
      let remainingTokens = 0;
      
      // Sort subscriptions to prioritize free trial plans
      const sortedSubscriptions = [...activeSubscriptions].sort((a, b) => {
        // Check if a is a free trial plan (PlanType === 'trial')
        const aIsTrial = a.SubscriptionPlan.PlanType === 'trial';
        const bIsTrial = b.SubscriptionPlan.PlanType === 'trial';
        
        if (aIsTrial && !bIsTrial) return -1; // a is trial, b is not trial - prioritize a
        if (!aIsTrial && bIsTrial) return 1;  // a is not trial, b is trial - prioritize b
        return 0; // Both are the same type, no priority change
      });
      
      this.logger.debug(`Prioritized subscriptions for token usage: ${JSON.stringify(
        sortedSubscriptions.map(s => ({
          id: s.Id,
          planType: s.SubscriptionPlan.PlanType,
          planName: s.SubscriptionPlan.Name,
          remaining: s.TokensRemaining
        }))
      )}`);
      
      // Try each subscription plan ID to find a valid API key, prioritizing free trial
      for (const subscription of sortedSubscriptions) {
        try {
          // Find API keys for this user and subscription
          const apiKeys = await this.apiKeyService.findUserSubscriptionKeys(userId, subscription.SubscriptionPlanId);
          
          if (apiKeys && apiKeys.length > 0) {
            // Check each API key until we find a valid one
            for (const key of apiKeys) {
              const validation = await this.apiKeyService.validateApiKey(key.Key);
              if (validation.IsValid) {
                validApiKey = key.Key;
                subscriptionId = subscription.SubscriptionPlanId;
                remainingTokens = subscription.TokensRemaining;
                
                // Log whether we're using a trial subscription
                const isTrial = subscription.SubscriptionPlan.PlanType === 'trial';
                this.logger.log(
                  `Selected ${isTrial ? 'TRIAL' : 'regular'} subscription (ID: ${subscription.Id}) with ${remainingTokens} tokens remaining`
                );
                
                break;
              }
            }
            
            if (validApiKey) {
              break; // We found a valid key, no need to check other subscriptions
            }
          }
        } catch (error) {
          this.logger.error(`Error checking API keys for subscription ${subscription.Id}: ${error.message}`);
          // Continue to next subscription
        }
      }
      
      if (!validApiKey || !subscriptionId) {
        this.logger.error(`No valid API key found for user ${userId}`);
        throw new UnauthorizedException('No valid API key found for your subscription. Please contact support.');
      }
      
      this.logger.log(`User ${userId} authorized with valid subscription and API key, remaining tokens: ${remainingTokens}`);
      
      return { validApiKey, subscriptionId };
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`User access validation error: ${error.message}`, error.stack);
      throw new UnauthorizedException('Error validating user access. Please try again later.');
    }
  }

  // Track token usage after a request completes
  private async trackTokenUsage(
    userId: string, 
    apiKey: string, 
    subscriptionId: number, 
    usageMetadata: any
  ): Promise<void> {
    try {
      if (!usageMetadata || !usageMetadata.totalTokenCount) {
        this.logger.warn(`Missing or invalid usageMetadata for tracking: ${JSON.stringify(usageMetadata)}`);
        return;
      }
      
      const tokenCount = usageMetadata.totalTokenCount;
      this.logger.debug(`Tracking ${tokenCount} tokens for user ${userId}, subscription ${subscriptionId}`);
      
      // Update API key usage count
      await this.apiKeyService.incrementUsage(apiKey, tokenCount);
      
      // Update subscription token usage
      await this.userSubscriptionService.trackTokenUsage(subscriptionId, userId, tokenCount);
    } catch (error) {
      this.logger.error(`Error tracking token usage: ${error.message}`, error.stack);
      // Don't throw errors from here to not impact the user experience
    }
  }

  //method to validate API key (now as a fallback)
  private async validateApiKey(headers: any): Promise<void> {
    const apiKey = this.extractApiKey(headers);
    
    if (!apiKey) {
      this.logger.error('API key is missing');
      throw new UnauthorizedException('API key is required for AI service access');
    }
    
    try {
      const validationResult = await this.apiKeyService.validateApiKey(apiKey);
      
      if (!validationResult.IsValid) {
        this.logger.error(`API key validation failed: ${validationResult.Message}`);
        throw new UnauthorizedException(validationResult.Message);
      }
      
      // Log usage information
      this.logger.log(`Valid API key used: ${apiKey.substring(0, 10)}***, Usage left: ${validationResult.UsageLeft}`);
      
      // We'll increment after the request with actual token count
    } catch (error) {
      if (error instanceof UnauthorizedException) {
        throw error;
      }
      this.logger.error(`API key validation error: ${error.message}`, error.stack);
      throw new UnauthorizedException('Invalid or expired API key');
    }
  }

  @UseGuards(JwtAuthGuard)
  @Get('info')
  @HttpCode(HttpStatus.OK)
  getApiInfo() {
    this.logger.log('API info endpoint called');
    const availableProviders = this.aiFactoryService.getAvailableProviders();
    const defaultProvider = this.configService.get<string>('defaultAiProvider');
    const defaultModel = this.configService.get<string>('defaultModel');

    this.logger.debug(
      `Available providers: ${JSON.stringify(availableProviders)}`,
    );
    this.logger.debug(
      `Default provider: ${defaultProvider}, Default model: ${defaultModel}`,
    );

    return {
      version: '1.0.0',
      available_providers: availableProviders,
      default_provider: defaultProvider,
      default_model: defaultModel,
      multimodal_models: this.configService.get<string[]>('multimodalModels'),
    };
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 20, ttl: 60000 } })
  @Post('generate')
  @HttpCode(HttpStatus.OK)
  async generateContent(@Request() req, @Body() generateRequestDto: GenerateRequestDto) {
    try {
      // Validate user access but don't increment usage yet
      const { validApiKey, subscriptionId } = await this.validateUserAccess(req);
      const userId = req.user.userId;
      
      this.logger.log(
        `Generate content requested for product: ${generateRequestDto.productTitle || 'New Product'} (ID: ${generateRequestDto.productId})`,
      );
      this.logger.debug(
        `Generate request data: ${JSON.stringify({
          site_url: generateRequestDto.site_url,
          product_title: generateRequestDto.productTitle,
          has_product_fields: !!(generateRequestDto.productId),
          description_type: generateRequestDto.productDescriptionType || 'long_description',
        })}`,
      );

      if (!generateRequestDto.productId) {
        this.logger.error('Missing required product ID in generate request');
        throw new BadRequestException(
          'productId is required for generate requests',
        );
      }

      this.logger.log(`Product Attributes: ${(generateRequestDto.productAttributes)}`);
      const result =
        await this.aiProxyService.generateContent(generateRequestDto);
      const { usageMetadata, ...restOfResult } = result;
      this.logger.log(
        `Generate content completed successfully for product: ${generateRequestDto.productTitle || 'New Product'} (ID: ${generateRequestDto.productId})`,
      );
      
      this.logger.log(`Usage Metadata: ${JSON.stringify(usageMetadata)}`);
      // Now track token usage using metadata from the response
      if (result && usageMetadata) {
        await this.trackTokenUsage(userId, validApiKey, subscriptionId, usageMetadata);
      }

      // Response is now the same structure as the request with updated fields
      return restOfResult;
    } catch (error) {
      this.logger.error(
        `Generate content error: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('optimize')
  @HttpCode(HttpStatus.OK)
  async optimizeContent(@Request() req, @Body() optimizeRequestDto: OptimizeRequestDto) {
    try {
      // Validate user access but don't increment usage yet
      const { validApiKey, subscriptionId } = await this.validateUserAccess(req);
      const userId = req.user.userId;
      
      this.logger.log(
        `Optimize content requested: type=${optimizeRequestDto.improvement_type}, provider=${optimizeRequestDto.provider_preference || 'default'}`,
      );
      this.logger.debug(
        `Optimize request data: ${JSON.stringify({
          improvement_type: optimizeRequestDto.improvement_type,
          model_preference: optimizeRequestDto.model_preference,
          provider_preference: optimizeRequestDto.provider_preference,
          site_url: optimizeRequestDto.site_url,
          content_length: optimizeRequestDto.content?.length || 0,
        })}`,
      );

      if (!optimizeRequestDto.content) {
        this.logger.error('Missing content in optimize request');
        throw new BadRequestException(
          'content is required for optimize requests',
        );
      }

      const result =
        await this.aiProxyService.optimizeContent(optimizeRequestDto);

      this.logger.log(
        `Optimize content completed successfully: type=${optimizeRequestDto.improvement_type}`,
      );
      
      // Now track token usage using metadata from the response
      if (result && result['usageMetadata']) {
        await this.trackTokenUsage(userId, validApiKey, subscriptionId, result['usageMetadata']);
      }

      // Add provider information to the response
      return {
        ...result,
        available_providers: this.aiFactoryService.getAvailableProviders(),
      };
    } catch (error) {
      this.logger.error(
        `Optimize content error: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 30, ttl: 60000 } })
  @Post('enhance')
  @HttpCode(HttpStatus.OK)
  async enhanceContent(@Request() req, @Body() enhanceRequestDto: EnhanceRequestDto) {
    try {
      // Validate user access but don't increment usage yet
      const { validApiKey, subscriptionId } = await this.validateUserAccess(req);
      const userId = req.user.userId;
      
      this.logger.log(
        `Enhance content requested: type=${enhanceRequestDto.enhancement_type}, provider=${enhanceRequestDto.provider_preference || 'default'}`,
      );
      this.logger.debug(
        `Enhance request data: ${JSON.stringify({
          enhancement_type: enhanceRequestDto.enhancement_type,
          model_preference: enhanceRequestDto.model_preference,
          provider_preference: enhanceRequestDto.provider_preference,
          site_url: enhanceRequestDto.site_url,
          content_length: enhanceRequestDto.content?.length || 0,
          has_enhancement_prompt: !!enhanceRequestDto.enhancement_prompt,
        })}`,
      );

      if (!enhanceRequestDto.content) {
        this.logger.error('Missing content in enhance request');
        throw new BadRequestException(
          'content is required for enhance requests',
        );
      }

      const result =
        await this.aiProxyService.enhanceContent(enhanceRequestDto);

      this.logger.log(
        `Enhance content completed successfully: type=${enhanceRequestDto.enhancement_type}`,
      );
      
      // Now track token usage using metadata from the response
      if (result && result['usageMetadata']) {
        await this.trackTokenUsage(userId, validApiKey, subscriptionId, result['usageMetadata']);
      }

      // Add provider information to the response
      return {
        ...result,
        available_providers: this.aiFactoryService.getAvailableProviders(),
      };
    } catch (error) {
      this.logger.error(`Enhance content error: ${error.message}`, error.stack);
      throw error;
    }
  }

  @UseGuards(JwtAuthGuard)
  @Throttle({ default: { limit: 10, ttl: 60000 } })
  @Post('bulk-generate')
  @HttpCode(HttpStatus.OK)
  async bulkGenerateContent(@Request() req, @Body() bulkGenerateRequestDto: BulkGenerateRequestDto) {
    try {
      // Validate user access but don't increment usage yet
      const { validApiKey, subscriptionId } = await this.validateUserAccess(req);
      const userId = req.user.userId;
      
      this.logger.log(
        `Bulk generate content requested for ${bulkGenerateRequestDto.Products.length} products`,
      );
      
      // Validate if that we have products in the request
      if (!bulkGenerateRequestDto.Products || bulkGenerateRequestDto.Products.length === 0) {
        this.logger.error('Missing products in bulk generate request');
        throw new BadRequestException(
          'At least one product is required for bulk generate requests',
        );
      }
      
      // Validate if each product has the required fields
      for (let i = 0; i < bulkGenerateRequestDto.Products.length; i++) {
        const product = bulkGenerateRequestDto.Products[i];
        if (!product.productId) {
          throw new BadRequestException(
            `Product at index ${i} is missing required productId field`,
          );
        }
        if (!product.userId) {
          throw new BadRequestException(
            `Product at index ${i} is missing required userId field`,
          );
        }
        if (!product.currentDomain) {
          throw new BadRequestException(
            `Product at index ${i} is missing required currentDomain field`,
          );
        }
      }
      
      const result = await this.aiProxyService.bulkGenerateContent(bulkGenerateRequestDto);
      
      this.logger.log(
        `Bulk generate content completed. Processed: ${result.totalProcessed}, Failed: ${result.failedItems?.length || 0}`,
      );
      
      // For bulk operations, we need to sum up the total token usage from all products
      let totalTokenCount = 0;
      this.logger.log(`Processed Items: ${JSON.stringify(result.Products)}`);
      if (result && result.Products) {
        for (const item of result.Products) {
          
          this.logger.log(`Item: ${JSON.stringify(item['usageMetadata']!['totalTokenCount'])}`);
          if (item['usageMetadata'] && item['usageMetadata']['totalTokenCount']) {
            totalTokenCount += item['usageMetadata']['totalTokenCount'];
          }
        }
        
        // Only track if we have actual token usage
        if (totalTokenCount > 0) {
          this.logger.debug(`Bulk operation total token count: ${totalTokenCount}`);
          await this.trackTokenUsage(userId, validApiKey, subscriptionId, { totalTokenCount });
        }
        
      }


      
      // Remove usageMetadata from each product before returning
      if (result && result.Products) {
        result.Products = result.Products.map(product => {
          const { usageMetadata, ...rest } = product;
          return rest;
        });
      }
      return result;
    } catch (error) {
      this.logger.error(
        `Bulk generate content error: ${error.message}`,
        error.stack,
      );
      throw error;
    }
  }
}
