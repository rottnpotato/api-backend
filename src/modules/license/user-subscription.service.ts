import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository, Connection } from 'typeorm';
import { UserSubscriptionEntity } from './entities/user-subscription.entity';
import { SubscriptionEntity } from './entities/subscription.entity';
import { UserEntity } from '../auth/entities/user.entity';
import {
  PurchaseSubscriptionDto,
  UpdateUserSubscriptionDto,
  UserSubscriptionResponseDto,
  SubscriptionStatusEnum,
  FreeTrialDto,
} from './dto/user-subscription.dto';
import { BillingCycleEnum } from './dto/subscription.dto';
import { TransactionService } from './transaction.service';
import { 
  TransactionTypeEnum, 
  TransactionStatusEnum,
  PaymentMethodEnum
} from './entities/transaction.entity';
import { ApiKeyService } from './api-key.service';

@Injectable()
export class UserSubscriptionService {
  private readonly logger = new Logger(UserSubscriptionService.name);

  constructor(
    @InjectRepository(UserSubscriptionEntity)
    private userSubscriptionRepository: Repository<UserSubscriptionEntity>,
    
    @InjectRepository(SubscriptionEntity)
    private subscriptionRepository: Repository<SubscriptionEntity>,
    
    @InjectRepository(UserEntity)
    private userRepository: Repository<UserEntity>,

    private transactionService: TransactionService,
    
    private apiKeyService: ApiKeyService,
    
    private connection: Connection,
  ) {}

  async purchase(
    userId: string,
    purchaseDto: PurchaseSubscriptionDto,
  ): Promise<UserSubscriptionResponseDto> {
    try {
      // Verify user exists
      const user = await this.userRepository.findOne({
        where: { Id: userId },
      });

      if (!user) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }

      // Verify subscription plan exists and is active
      const subscriptionPlan = await this.subscriptionRepository.findOne({
        where: { 
          Id: purchaseDto.SubscriptionPlanId,
          IsActive: true,
        },
      });

      if (!subscriptionPlan) {
        throw new NotFoundException(
          `Subscription plan with ID ${purchaseDto.SubscriptionPlanId} not found or inactive`,
        );
      }

      // Check if the new subscription is a free trial
      const isFreeTrial = subscriptionPlan.PlanType === 'trial';

      // If this is a free trial, check if user has already used a free trial
      if (isFreeTrial && user.HasUsedFreeTrial) {
        throw new ConflictException('User has already claimed a free trial subscription');
      }

      // Check if user already has an active subscription for this plan
      const existingSubscription = await this.userSubscriptionRepository.findOne({
        where: {
          UserId: userId,
          SubscriptionPlanId: purchaseDto.SubscriptionPlanId,
          Status: SubscriptionStatusEnum.ACTIVE,
        },
      });

      if (existingSubscription) {
        throw new ConflictException(
          `User already has an active subscription for this plan`,
        );
      }

      // If this is a paid plan (not a free trial), check for and cancel existing paid plans
      if (!isFreeTrial) {
        // Get all active paid subscriptions (not free trials)
        const activeSubscriptions = await this.userSubscriptionRepository.find({
          where: { 
            UserId: userId,
            Status: SubscriptionStatusEnum.ACTIVE,
          },
          relations: ['SubscriptionPlan'],
        });

        // Cancel any active paid subscriptions
        for (const subscription of activeSubscriptions) {
          if (subscription.SubscriptionPlan.PlanType !== 'trial') {
            this.logger.log(
              `Cancelling existing paid subscription ${subscription.Id} for user ${userId} due to new subscription purchase`
            );
            
            // Cancel the subscription
            await this.cancelSubscription(subscription.Id, userId, 'Automatically cancelled due to new subscription purchase');
          }
        }
      }

      // Calculate end date based on billing cycle
      const startDate = new Date();
      let endDate = new Date(startDate); // Default initialization
      
      switch (subscriptionPlan.BillingCycle) {
        case BillingCycleEnum.MONTHLY:
          endDate.setMonth(endDate.getMonth() + 1);
          break;
        case BillingCycleEnum.QUARTERLY:
          endDate.setMonth(endDate.getMonth() + 3);
          break;
        case BillingCycleEnum.ANNUAL:
          endDate.setFullYear(endDate.getFullYear() + 1);
          break;
        case BillingCycleEnum.ONE_TIME:
          // For one-time purchases, set a far future date (100 years)
          endDate.setFullYear(endDate.getFullYear() + 100);
          break;
        default:
          endDate.setMonth(endDate.getMonth() + 1); // Default to monthly
      }

      // Create payment record - simplified mock implementation
      // In a real implementation, you would integrate with a payment processor
      const paymentId = `payment_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      // Create user subscription
      const userSubscription = this.userSubscriptionRepository.create({
        UserId: userId,
        SubscriptionPlanId: subscriptionPlan.Id,
        StartDate: startDate,
        EndDate: endDate,
        TokensUsed: 0,
        TokensRemaining: subscriptionPlan.MaxTokens,
        Status: SubscriptionStatusEnum.ACTIVE,
        PaymentId: paymentId,
        PaymentMethod: purchaseDto.PaymentMethod,
        AutoRenew: purchaseDto.AutoRenew,
      });

      const savedUserSubscription = await this.userSubscriptionRepository.save(userSubscription);

      // If this is a free trial, mark the user as having used their free trial
      if (isFreeTrial) {
        user.HasUsedFreeTrial = true;
        await this.userRepository.save(user);
        this.logger.log(`Updated HasUsedFreeTrial flag to true for user ${userId}`);
      }

      // Create transaction record
      const transaction = await this.transactionService.createTransaction({
        UserId: userId,
        UserSubscriptionId: savedUserSubscription.Id,
        Amount: subscriptionPlan.Price,
        Currency: subscriptionPlan.Currency,
        PaymentMethod: purchaseDto.PaymentMethod || PaymentMethodEnum.CREDIT_CARD,
        Type: TransactionTypeEnum.PURCHASE,
        Description: `Purchase of ${subscriptionPlan.Name} (${subscriptionPlan.BillingCycle})`,
        MetaData: {
          planType: subscriptionPlan.PlanType,
          maxTokens: subscriptionPlan.MaxTokens,
          billingCycle: subscriptionPlan.BillingCycle,
          autoRenew: purchaseDto.AutoRenew,
        },
      });

      // Process the payment - in a real implementation, this would trigger a payment gateway
      // For now, we'll simulate a successful payment
      await this.transactionService.simulatePaymentProcessing(transaction.TransactionId, true);
      
      // Automatically create an API key for the user tied to this subscription
      try {
        const apiKey = await this.apiKeyService.create({
          Name: `${subscriptionPlan.Name} API Key`,
          UserId: userId,
          SubscriptionId: subscriptionPlan.Id,
          MaxUsageLimit: subscriptionPlan.MaxTokens, // Set usage limit to match the subscription's token limit
          ExpiryDate: endDate.toISOString(), // Set expiry date to match subscription end date
        });
        
        this.logger.log(
          `Created API key ${apiKey.Id} for user ${userId} with subscription ${savedUserSubscription.Id}`,
        );
      } catch (error) {
        this.logger.error(
          `Error creating API key for subscription: ${error.message}`,
          error.stack,
        );
        // Don't fail the subscription purchase if API key creation fails
        // The user can create an API key separately
      }

      this.logger.log(
        `User ${userId} purchased subscription plan ${subscriptionPlan.Id} - ${subscriptionPlan.Name}`,
      );

      // Return the response with subscription plan details
      return {
        ...savedUserSubscription,
        SubscriptionPlan: {
          Id: subscriptionPlan.Id,
          Name: subscriptionPlan.Name,
          Description: subscriptionPlan.Description,
          PlanType: subscriptionPlan.PlanType,
          MaxTokens: subscriptionPlan.MaxTokens,
          Price: subscriptionPlan.Price,
          Currency: subscriptionPlan.Currency,
          BillingCycle: subscriptionPlan.BillingCycle,
        },
      };
    } catch (error) {
      this.logger.error(
        `Error purchasing subscription plan: ${error.message}`,
        error.stack,
      );
      
      if (error instanceof NotFoundException || 
          error instanceof ConflictException) {
        throw error;
      }
      
      throw new BadRequestException('Failed to purchase subscription plan');
    }
  }

  async getUserSubscriptions(
    userId: string,
  ): Promise<UserSubscriptionResponseDto[]> {
    const userSubscriptions = await this.userSubscriptionRepository.find({
      where: { UserId: userId },
      relations: ['SubscriptionPlan'],
    });

    return userSubscriptions.map(sub => ({
      ...sub,
      SubscriptionPlan: {
        Id: sub.SubscriptionPlan.Id,
        Name: sub.SubscriptionPlan.Name,
        Description: sub.SubscriptionPlan.Description,
        PlanType: sub.SubscriptionPlan.PlanType,
        MaxTokens: sub.SubscriptionPlan.MaxTokens,
        Price: sub.SubscriptionPlan.Price,
        Currency: sub.SubscriptionPlan.Currency,
        BillingCycle: sub.SubscriptionPlan.BillingCycle,
      },
    }));
  }

  async getUserActiveSubscriptions(
    userId: string,
  ): Promise<UserSubscriptionResponseDto[]> {
    const userSubscriptions = await this.userSubscriptionRepository.find({
      where: { 
        UserId: userId,
        Status: SubscriptionStatusEnum.ACTIVE,
      },
      relations: ['SubscriptionPlan'],
    });

    return userSubscriptions.map(sub => ({
      ...sub,
      SubscriptionPlan: {
        Id: sub.SubscriptionPlan.Id,
        Name: sub.SubscriptionPlan.Name,
        Description: sub.SubscriptionPlan.Description,
        PlanType: sub.SubscriptionPlan.PlanType,
        MaxTokens: sub.SubscriptionPlan.MaxTokens,
        Price: sub.SubscriptionPlan.Price,
        Currency: sub.SubscriptionPlan.Currency,
        BillingCycle: sub.SubscriptionPlan.BillingCycle,
      },
    }));
  }

  async getUserSubscription(
    id: number,
    userId: string,
  ): Promise<UserSubscriptionResponseDto> {
    const userSubscription = await this.userSubscriptionRepository.findOne({
      where: { 
        Id: id,
        UserId: userId,
      },
      relations: ['SubscriptionPlan'],
    });

    if (!userSubscription) {
      throw new NotFoundException(`Subscription with ID ${id} not found for user ${userId}`);
    }

    return {
      ...userSubscription,
      SubscriptionPlan: {
        Id: userSubscription.SubscriptionPlan.Id,
        Name: userSubscription.SubscriptionPlan.Name,
        Description: userSubscription.SubscriptionPlan.Description,
        PlanType: userSubscription.SubscriptionPlan.PlanType,
        MaxTokens: userSubscription.SubscriptionPlan.MaxTokens,
        Price: userSubscription.SubscriptionPlan.Price,
        Currency: userSubscription.SubscriptionPlan.Currency,
        BillingCycle: userSubscription.SubscriptionPlan.BillingCycle,
      },
    };
  }

  async cancelSubscription(
    id: number,
    userId: string,
    reason: string = 'User requested cancellation',
  ): Promise<void> {
    const userSubscription = await this.userSubscriptionRepository.findOne({
      where: { 
        Id: id,
        UserId: userId,
      },
    });

    if (!userSubscription) {
      throw new NotFoundException(`Subscription with ID ${id} not found for user ${userId}`);
    }
    
    userSubscription.Status = SubscriptionStatusEnum.CANCELLED;
    userSubscription.AutoRenew = false;
    
    await this.userSubscriptionRepository.save(userSubscription);
    
    // Create a cancellation transaction
    try {
      await this.transactionService.createTransaction({
        UserId: userId,
        UserSubscriptionId: id,
        Amount: 0, // No charge for cancellation
        PaymentMethod: userSubscription.PaymentMethod || PaymentMethodEnum.CREDIT_CARD,
        Type: TransactionTypeEnum.CANCELLATION,
        Description: reason,
      });
    } catch (error) {
      this.logger.error(
        `Error creating cancellation transaction: ${error.message}`,
        error.stack,
      );
      // We don't want to prevent cancellation if transaction creation fails
    }
    
    this.logger.log(`User ${userId} cancelled subscription ${id}: ${reason}`);
  }

  async updateUserSubscription(
    id: number,
    userId: string,
    updateDto: UpdateUserSubscriptionDto,
  ): Promise<UserSubscriptionResponseDto> {
    const userSubscription = await this.userSubscriptionRepository.findOne({
      where: { 
        Id: id,
        UserId: userId,
      },
    });

    if (!userSubscription) {
      throw new NotFoundException(`Subscription with ID ${id} not found for user ${userId}`);
    }
    
    // Create a copy of the DTO to avoid modifying the original
    const updateData = { ...updateDto };
    
    // Convert string date to Date object if provided
    if (updateData.EndDate) {
      const endDate = new Date(updateData.EndDate);
      userSubscription.EndDate = endDate;
      delete updateData.EndDate; // Remove from the DTO to avoid type issues
    }
    
    // Apply the rest of the updates
    const updatedSubscription = this.userSubscriptionRepository.merge(
      userSubscription,
      updateData,
    );
    
    const savedSubscription = await this.userSubscriptionRepository.save(updatedSubscription);
    
    return this.getUserSubscription(id, userId);
  }

  async trackTokenUsage(subscriptionId: number, userId: string, tokenCount: number): Promise<void> {
    try {
      const userSubscription = await this.userSubscriptionRepository.findOne({
        where: { 
          SubscriptionPlanId: subscriptionId,
          UserId: userId,
          Status: SubscriptionStatusEnum.ACTIVE
        }
      });
      
      if (!userSubscription) {
        this.logger.error(`No active subscription found for user ${userId} and subscription plan ${subscriptionId}`);
        return;
      }
      
      // Update token counts
      userSubscription.TokensUsed += tokenCount;
      userSubscription.TokensRemaining = Math.max(0, userSubscription.TokensRemaining - tokenCount);
      
      this.logger.debug(
        `Tracked ${tokenCount} tokens for user ${userId}, subscription ${subscriptionId}. New usage: ${userSubscription.TokensUsed}, Remaining: ${userSubscription.TokensRemaining}`
      );
      
      await this.userSubscriptionRepository.save(userSubscription);
    } catch (error) {
      this.logger.error(
        `Error tracking token usage for user ${userId}, subscription ${subscriptionId}: ${error.message}`,
        error.stack
      );
      // Don't throw the error, as we don't want to fail the main operation if usage tracking fails
    }
  }

  /**
   * Adds tokens to a user's subscription
   * Admin-only endpoint
   */
  async addTokens(
    subscriptionId: number,
    userId: string,
    tokenCount: number,
    adminId: string,
    note?: string,
  ): Promise<UserSubscriptionResponseDto> {
    if (tokenCount <= 0) {
      throw new BadRequestException('Token count must be greater than zero');
    }

    // Find subscription
    const userSubscription = await this.userSubscriptionRepository.findOne({
      where: { 
        Id: subscriptionId,
        UserId: userId,
        Status: SubscriptionStatusEnum.ACTIVE,
      },
    });

    if (!userSubscription) {
      throw new NotFoundException(
        `Active subscription with ID ${subscriptionId} not found for user ${userId}`,
      );
    }

    // Add tokens to remaining balance
    userSubscription.TokensRemaining += tokenCount;

    // Save updated subscription
    await this.userSubscriptionRepository.save(userSubscription);

    this.logger.log(
      `Admin ${adminId} added ${tokenCount} tokens to subscription ${subscriptionId} for user ${userId}`,
    );

    // Find and update all associated API keys
    try {
      // Get all API keys associated with this subscription
      const apiKeys = await this.apiKeyService.findUserSubscriptionKeys(userId, userSubscription.SubscriptionPlanId);
      
      if (apiKeys && apiKeys.length > 0) {
        // Update each API key's usage limit
        for (const apiKey of apiKeys) {
          // Update the API key by increasing its MaxUsageLimit
          await this.apiKeyService.update(apiKey.Id, {
            MaxUsageLimit: apiKey.MaxUsageLimit + tokenCount
          });
          
          this.logger.log(
            `Added ${tokenCount} tokens to API key ${apiKey.Id} for user ${userId} with subscription ${subscriptionId}`,
          );
        }
      } else {
        this.logger.log(`No API keys found for user ${userId} with subscription plan ${userSubscription.SubscriptionPlanId}`);
      }
    } catch (error) {
      this.logger.error(
        `Error updating API keys for subscription ${subscriptionId}: ${error.message}`,
        error.stack,
      );
      // Don't fail the token addition if API key update fails
    }

    // Record this action in a transaction
    await this.transactionService.createTransaction({
      UserId: userId,
      UserSubscriptionId: subscriptionId,
      Amount: 0, // No charge for admin-added tokens
      Currency: 'USD', // Default currency
      PaymentMethod: PaymentMethodEnum.ADMIN,
      Type: TransactionTypeEnum.PURCHASE,
      Description: `${tokenCount} tokens added by admin${note ? `: ${note}` : ''}`,
      MetaData: {
        adminId,
        tokensAdded: tokenCount,
        note,
      },
    });

    // Return updated subscription details
    return this.getUserSubscription(subscriptionId, userId);
  }

  /**
   * Claims a free trial subscription for a user
   * Each user can only claim a free trial once
   */
  async claimFreeTrial(userId: string, freeTrialDto: FreeTrialDto): Promise<UserSubscriptionResponseDto> {
    try {
      // Verify user exists
      const user = await this.userRepository.findOne({
        where: { Id: userId },
      });

      if (!user) {
        throw new NotFoundException(`User with ID ${userId} not found`);
      }

      // Check if user has already used a free trial
      if (user.HasUsedFreeTrial) {
        throw new ConflictException('User has already claimed a free trial subscription');
      }

      // Find the free trial subscription plan
      const freeTrialPlan = await this.subscriptionRepository.findOne({
        where: { 
          IsActive: true,
          Price: 0, // Free trials have zero price
          PlanType: 'trial',
        },
      });

      if (!freeTrialPlan) {
        throw new NotFoundException('Free trial plan not found or inactive');
      }

      // Check if user already has an active free trial
      const existingFreeTrial = await this.userSubscriptionRepository.findOne({
        where: {
          UserId: userId,
          SubscriptionPlanId: freeTrialPlan.Id,
          Status: SubscriptionStatusEnum.ACTIVE,
        },
      });

      if (existingFreeTrial) {
        throw new ConflictException('User already has an active free trial subscription');
      }

      // Calculate end date (typically 7, 14, or 30 days for trials)
      const startDate = new Date();
      let endDate = new Date(startDate);
      
      // Default to 14 days for trials
      endDate.setDate(endDate.getDate() + 14);

      // Use a transaction to ensure atomicity between subscription creation and user flag update
      return await this.connection.transaction(async transactionalEntityManager => {
        // Create user subscription
        const userSubscription = this.userSubscriptionRepository.create({
          UserId: userId,
          SubscriptionPlanId: freeTrialPlan.Id,
          StartDate: startDate,
          EndDate: endDate,
          TokensUsed: 0,
          TokensRemaining: freeTrialPlan.MaxTokens,
          Status: SubscriptionStatusEnum.ACTIVE,
          PaymentMethod: PaymentMethodEnum.ADMIN, // No payment for free trial
          AutoRenew: freeTrialDto.AutoRenew || false,
        });

        const savedUserSubscription = await transactionalEntityManager.save(userSubscription);
        this.logger.log(`Created free trial subscription ${savedUserSubscription.Id} for user ${userId}`);

        // Mark user as having used their free trial - this will now be in the same transaction
        user.HasUsedFreeTrial = true;
        await transactionalEntityManager.save(user);
        this.logger.log(`Updated HasUsedFreeTrial flag to true for user ${userId}`);

        // Create a $0 transaction record for the free trial
        const transactionEntity = await this.transactionService.createTransactionEntity({
          UserId: userId,
          UserSubscriptionId: savedUserSubscription.Id,
          Amount: 0,
          Currency: freeTrialPlan.Currency,
          PaymentMethod: PaymentMethodEnum.ADMIN,
          Type: TransactionTypeEnum.PURCHASE,
          Description: `Free trial of ${freeTrialPlan.Name}`,
          MetaData: {
            planType: freeTrialPlan.PlanType,
            maxTokens: freeTrialPlan.MaxTokens,
            billingCycle: freeTrialPlan.BillingCycle,
            autoRenew: freeTrialDto.AutoRenew,
            isTrial: true
          },
        });
        
        await transactionalEntityManager.save(transactionEntity);
        this.logger.log(`Created transaction record for free trial subscription ${savedUserSubscription.Id}`);
        
        // Return the response with subscription plan details
        return {
          ...savedUserSubscription,
          SubscriptionPlan: {
            Id: freeTrialPlan.Id,
            Name: freeTrialPlan.Name,
            Description: freeTrialPlan.Description,
            PlanType: freeTrialPlan.PlanType,
            MaxTokens: freeTrialPlan.MaxTokens,
            Price: freeTrialPlan.Price,
            Currency: freeTrialPlan.Currency,
            BillingCycle: freeTrialPlan.BillingCycle,
          },
        };
      }).then(async (result) => {
        // After the transaction is complete, create an API key for the user
        // This is done outside the transaction as it's not critical to the core operation
        try {
          const apiKey = await this.apiKeyService.create({
            Name: `${freeTrialPlan.Name} API Key`,
            UserId: userId,
            SubscriptionId: freeTrialPlan.Id,
            MaxUsageLimit: freeTrialPlan.MaxTokens,
            ExpiryDate: endDate.toISOString(),
          });
          
          this.logger.log(
            `Created API key ${apiKey.Id} for user ${userId} with free trial subscription ${result.Id}`,
          );
        } catch (error) {
          this.logger.error(
            `Error creating API key for free trial subscription: ${error.message}`,
            error.stack,
          );
          // Don't fail the subscription if API key creation fails
        }
        
        this.logger.log(
          `User ${userId} claimed free trial subscription plan ${freeTrialPlan.Id} - ${freeTrialPlan.Name}`,
        );
        
        return result;
      });
    } catch (error) {
      this.logger.error(
        `Error claiming free trial subscription plan: ${error.message}`,
        error.stack,
      );
      
      if (error instanceof NotFoundException || 
          error instanceof ConflictException) {
        throw error;
      }
      
      throw new BadRequestException('Failed to claim free trial subscription plan');
    }
  }

  /**
   * Check if a user has already used their free trial
   * Admin-only endpoint
   */
  async hasUserUsedFreeTrial(userId: string): Promise<{ hasUsedFreeTrial: boolean }> {
    const user = await this.userRepository.findOne({
      where: { Id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    return { hasUsedFreeTrial: user.HasUsedFreeTrial };
  }

  /**
   * Reset a user's free trial flag
   * Admin-only endpoint
   */
  async resetUserFreeTrial(userId: string, adminId: string): Promise<{ success: boolean; message: string }> {
    const user = await this.userRepository.findOne({
      where: { Id: userId },
    });

    if (!user) {
      throw new NotFoundException(`User with ID ${userId} not found`);
    }

    // Only update if the user has actually used their free trial
    if (!user.HasUsedFreeTrial) {
      return { 
        success: false, 
        message: 'User has not yet used their free trial, no reset needed' 
      };
    }

    // Reset the free trial flag
    user.HasUsedFreeTrial = false;
    await this.userRepository.save(user);

    this.logger.log(
      `Admin ${adminId} reset free trial flag for user ${userId}`,
    );

    return { 
      success: true, 
      message: 'User free trial flag has been reset successfully' 
    };
  }
} 