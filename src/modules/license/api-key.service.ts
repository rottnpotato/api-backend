import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  UnauthorizedException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ApiKeyEntity } from './entities/api-key.entity';
import {
  CreateApiKeyDto,
  UpdateApiKeyDto,
  ApiKeyResponseDto,
  ApiKeyValidationResponseDto,
  ApiKeyStatusEnum,
} from './dto/api-key.dto';
import { v4 as uuidv4 } from 'uuid';
import * as crypto from 'crypto';

@Injectable()
export class ApiKeyService {
  private readonly logger = new Logger(ApiKeyService.name);

  constructor(
    @InjectRepository(ApiKeyEntity)
    private apiKeyRepository: Repository<ApiKeyEntity>,
  ) {}

  private generateApiKey(): string {
    // Generate a unique API key using UUID and hashing
    const uuid = uuidv4();
    const hash = crypto.createHash('sha256').update(uuid).digest('hex');
    return "ai_tool_"+hash.substring(0, 32); // Return first 32 characters
  }

  async create(createApiKeyDto: CreateApiKeyDto): Promise<ApiKeyResponseDto> {
    try {
      const apiKey = this.apiKeyRepository.create({
        ...createApiKeyDto,
        Key: this.generateApiKey(),
        Status: ApiKeyStatusEnum.ACTIVE,
        CurrentUsage: 0,
        // If no expiry date provided, default to 1 year from now
        ExpiryDate: createApiKeyDto.ExpiryDate
          ? new Date(createApiKeyDto.ExpiryDate)
          : new Date(Date.now() + 365 * 24 * 60 * 60 * 1000),
      });

      const savedApiKey = await this.apiKeyRepository.save(apiKey);

      this.logger.log(
        `Created API key: ${savedApiKey.Id} for user: ${savedApiKey.UserId}`,
      );

      return this.mapToResponseDto(savedApiKey);
    } catch (error) {
      this.logger.error(
        `Error creating API key: ${error.message}`,
        error.stack,
      );
      throw new BadRequestException(`Failed to create API key: ${error.message}`);
    }
  }

  
  async findAll(userId?: number): Promise<ApiKeyResponseDto[]> {
    const query = this.apiKeyRepository
      .createQueryBuilder('apiKey')
      .leftJoinAndSelect('apiKey.Subscription', 'subscription');

    if (userId) {
      query.where('apiKey.UserId = :userId', { userId });
    }

    const apiKeys = await query.getMany();
    return apiKeys.map((apiKey) => this.mapToResponseDto(apiKey));
  }

  async findOne(id: number): Promise<ApiKeyResponseDto> {
    const apiKey = await this.apiKeyRepository.findOne({
      where: { Id: id },
      relations: ['Subscription'],
    });

    if (!apiKey) {
      throw new NotFoundException(`API key with ID ${id} not found`);
    }

    return this.mapToResponseDto(apiKey);
  }

  async findByKey(key: string): Promise<ApiKeyEntity> {
    const apiKey = await this.apiKeyRepository.findOne({
      where: { Key: key },
      relations: ['Subscription'],
    });

    if (!apiKey) {
      throw new NotFoundException(`API key not found`);
    }

    return apiKey;
  }

  async findUserSubscriptionKeys(userId: string, subscriptionId: number): Promise<ApiKeyEntity[]> {
    const apiKeys = await this.apiKeyRepository.find({
      where: { 
        UserId: userId,
        SubscriptionId: subscriptionId,
        Status: ApiKeyStatusEnum.ACTIVE
      },
      relations: ['Subscription'],
    });

    this.logger.debug(
      `Found ${apiKeys.length} API keys for user ${userId} and subscription ${subscriptionId}`,
    );

    return apiKeys;
  }

  async update(
    id: number,
    updateApiKeyDto: UpdateApiKeyDto,
  ): Promise<ApiKeyResponseDto> {
    const apiKey = await this.findOne(id);

    // Convert ExpiryDate from string to Date if provided
    if (updateApiKeyDto.ExpiryDate) {
      updateApiKeyDto.ExpiryDate = new Date(
        updateApiKeyDto.ExpiryDate,
      ).toISOString();
    }

    const updatedApiKey = await this.apiKeyRepository.preload({
      Id: id,
      ...updateApiKeyDto,
    });

    if (!updatedApiKey) {
      throw new NotFoundException(`API key with ID ${id} not found`);
    }

    await this.apiKeyRepository.save(updatedApiKey);
    return this.findOne(id);
  }

  async revoke(id: number): Promise<void> {
    const apiKey = await this.findOne(id);

    await this.apiKeyRepository.update(id, {
      Status: ApiKeyStatusEnum.REVOKED,
    });

    this.logger.log(`Revoked API key: ${id}`);
  }

  async regenerate(id: number): Promise<ApiKeyResponseDto> {
    const apiKey = await this.findOne(id);

    const newKey = this.generateApiKey();
    await this.apiKeyRepository.update(id, { Key: newKey });

    this.logger.log(`Regenerated API key: ${id}`);

    return this.findOne(id);
  }

  async incrementUsage(key: string, tokenCount: number = 1): Promise<void> {
    const apiKey = await this.findByKey(key);

    apiKey.CurrentUsage += tokenCount;
    apiKey.LastUsedAt = new Date();

    this.logger.debug(`Incrementing API key ${key.substring(0, 10)}*** usage by ${tokenCount} tokens. New usage: ${apiKey.CurrentUsage}`);

    await this.apiKeyRepository.save(apiKey);
  }

  async validateApiKey(key: string): Promise<ApiKeyValidationResponseDto> {
    try {
      const apiKey = await this.findByKey(key);
      const now = new Date();

      // Check if API key is active
      if (apiKey.Status !== ApiKeyStatusEnum.ACTIVE) {
        return {
          IsValid: false,
          Message: `API key is ${apiKey.Status}`,
          Key: key,
          Status: apiKey.Status,
        };
      }

      // Check if API key has expired
      if (apiKey.ExpiryDate < now) {
        // Update status to expired
        apiKey.Status = ApiKeyStatusEnum.EXPIRED;
        await this.apiKeyRepository.save(apiKey);

        return {
          IsValid: false,
          Message: 'API key has expired',
          ExpiryDate: apiKey.ExpiryDate,
          Key: key,
          Status: ApiKeyStatusEnum.EXPIRED,
        };
      }

      // Check if API key has reached its usage limit
      if (
        apiKey.MaxUsageLimit > 0 &&
        apiKey.CurrentUsage >= apiKey.MaxUsageLimit
      ) {
        return {
          IsValid: false,
          Message: 'API key has reached its usage limit',
          UsageLeft: 0,
          Key: key,
          Status: apiKey.Status,
        };
      }

      // API key is valid
      return {
        IsValid: true,
        Message: 'API key is valid',
        UsageLeft:
          apiKey.MaxUsageLimit > 0
            ? apiKey.MaxUsageLimit - apiKey.CurrentUsage
            : undefined,
        ExpiryDate: apiKey.ExpiryDate,
        Key: key,
        Status: apiKey.Status,
      };
    } catch (error) {
      if (error instanceof NotFoundException) {
        return {
          IsValid: false,
          Message: 'Invalid API key',
        };
      }
      throw error;
    }
  }

  private mapToResponseDto(apiKey: ApiKeyEntity): ApiKeyResponseDto {
    return {
      Id: apiKey.Id,
      Key: apiKey.Key,
      Name: apiKey.Name,
      UserId: apiKey.UserId,
      SubscriptionId: apiKey.SubscriptionId,
      MaxUsageLimit: apiKey.MaxUsageLimit,
      CurrentUsage: apiKey.CurrentUsage,
      ExpiryDate: apiKey.ExpiryDate,
      Status: apiKey.Status,
      LastUsedAt: apiKey.LastUsedAt,
      CreatedAt: apiKey.CreatedAt,
      UpdatedAt: apiKey.UpdatedAt,
      Subscription: apiKey.Subscription
        ? {
            Name: apiKey.Subscription.Name,
            PlanType: apiKey.Subscription.PlanType,
            MaxRequests: apiKey.Subscription.MaxTokens,
          }
        : undefined,
    };
  }
}
