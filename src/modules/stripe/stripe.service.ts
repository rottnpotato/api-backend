/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import {
  BadRequestException,
  ConflictException,
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { DataSource, EntityManager, Repository } from 'typeorm';
import { UserSubscriptionEntity } from '../license/entities/user-subscription.entity';
import { InjectDataSource, InjectRepository } from '@nestjs/typeorm';
import { SubscriptionEntity } from '../license/entities/subscription.entity';
import {
  PurchaseSubscriptionDto,
  SubscriptionStatusEnum,
  UserSubscriptionResponseDto,
} from '../license/dto/user-subscription.dto';
import { UserEntity } from '../auth/entities/user.entity';
import { UserSubscriptionService } from '../license/user-subscription.service';
import { BillingCycleEnum } from '../license/dto/subscription.dto';
import {
  PaymentMethodEnum,
  TransactionEntity,
  TransactionStatusEnum,
  TransactionTypeEnum,
} from '../license/entities/transaction.entity';
import { StripeCheckoutDto } from './stripe.dto';
import Stripe from 'stripe';
import { ConfigService } from '@nestjs/config';
import {
  CreateTransactionDto,
  TransactionResponseDto,
} from '../license/dto/transaction.dto';
import { ApiKeyEntity } from '../license/entities/api-key.entity';

@Injectable()
export class StripeService {
  private readonly logger = new Logger(UserSubscriptionService.name);
  private stripe: Stripe;

  constructor(
    @InjectRepository(UserSubscriptionEntity)
    private userSubscriptionRepository: Repository<UserSubscriptionEntity>,

    @InjectRepository(SubscriptionEntity)
    private subscriptionRepository: Repository<SubscriptionEntity>,

    @InjectRepository(UserEntity)
    private userRepository: Repository<UserEntity>,

    private configService: ConfigService,

    @InjectDataSource() private readonly dataSource: DataSource,
  ) {
    this.stripe = new Stripe(
      this.configService.get<string>(
        'STRIPE_SECRET_KEY',
        'default_stripe_secret_key',
      ),
      {
        apiVersion: '2025-04-30.basil',
      },
    );
  }

  async createCheckoutSession(
    userId: string,
    purchaseDto: PurchaseSubscriptionDto,
  ): Promise<
    | UserSubscriptionResponseDto
    | {
        sessionId: string;
        url: string | null;
      }
  > {
    return this.dataSource.transaction(async (transactionalEntityManager) => {
      const user = await this.validateUser(userId);

      const plan = await this.validateSubscriptionPlanDetails(
        purchaseDto.SubscriptionPlanId,
      );

      await this.ensureEligibility(
        user,
        plan,
        userId,
        purchaseDto.SubscriptionPlanId,
        transactionalEntityManager,
      );

      const endDate = this.calculateEndDate(
        plan.BillingCycle as BillingCycleEnum,
      );

      const planType = plan.PlanType.toLocaleLowerCase();

      const priceId: string = this.planIdType(planType);

      const checkoutSession = await this.handleCheckoutSession(
        {
          customerEmail: user.Email,
          priceId,
          successUrl: 'https://ai-dev-three.vercel.app/subscription',
          cancelUrl: 'https://ai-dev-three.vercel.app/subscription',
          trialEndDate: planType === 'trial' ? endDate : undefined,
          planType: planType,
        },
        userId,
        purchaseDto,
      );

      if (!checkoutSession.url || !checkoutSession.sessionId) {
        throw new BadRequestException('Failed to create checkout session');
      }

      return checkoutSession;
    });
  }

  async handleWebhookEvent(
    signature: string,
    payload: Buffer<ArrayBufferLike>,
  ) {
    const webhookSecret = this.configService.get<string>(
      'STRIPE_WEBHOOK_SECRET',
      'default_webhook_secret',
    );
    if (!webhookSecret) {
      this.logger.error('STRIPE_WEBHOOK_SECRET is not configured');
      throw new InternalServerErrorException('Webhook secret not configured');
    }

    const event = this.stripe.webhooks.constructEvent(
      payload,
      signature,
      webhookSecret,
    );

    switch (event.type) {
      case 'checkout.session.async_payment_failed':
        // Handle failed checkout session
        this.logger.error(
          'Checkout session failed:',
          event.data.object,
          event.type,
        );
        break;
      case 'checkout.session.async_payment_succeeded':
        // Handle successful checkout session
        this.logger.log('Checkout session completed:', event.data.object);
        break;
      case 'checkout.session.completed': {
        // Handle successful checkout session
        this.logger.log('Checkout session completed:', event.data.object);
        const metaData = event.data.object.metadata;
        const userId = metaData?.userId;
        const purchaseDto = {
          SubscriptionPlanId: Number(metaData?.subscriptionPlanId),
          PaymentMethod: metaData?.paymentMethod,
          AutoRenew: Boolean(metaData?.autoRenew),
        } as PurchaseSubscriptionDto;

        console.log('User ID:', userId);
        console.log('Purchase DTO:', purchaseDto);

        await this.handleTrialAndPaidSubscription(userId ?? '', purchaseDto);
        break;
      }
      case 'checkout.session.expired':
        // Handle subscription cancellation
        this.logger.log('Subscription expired:', event.data.object);
        break;
      case 'customer.subscription.trial_will_end':
        // Handle trial ending
        this.logger.log('Trial will end:', event.data.object);
        break;
      default:
        this.logger.warn(`Unhandled event type: ${event.type}`);
    }
  }

  private async cancelSubscription(
    id: number,
    userId: string,
    reason: string = 'User requested cancellation',
    entityManager: EntityManager,
  ): Promise<void> {
    const userSubscription = await this.userSubscriptionRepository.findOne({
      where: {
        Id: id,
        UserId: userId,
      },
    });

    if (!userSubscription) {
      throw new NotFoundException(
        `Subscription with ID ${id} not found for user ${userId}`,
      );
    }

    userSubscription.Status = SubscriptionStatusEnum.CANCELLED;
    userSubscription.AutoRenew = false;

    await entityManager
      .getRepository(UserSubscriptionEntity)
      .save(userSubscription);

    // Create a cancellation transaction
    try {
      await this.createTransactionWithManager(
        {
          UserId: userId,
          UserSubscriptionId: id,
          Amount: 0, // No charge for cancellation
          PaymentMethod:
            userSubscription.PaymentMethod || PaymentMethodEnum.CREDIT_CARD,
          Type: TransactionTypeEnum.CANCELLATION,
          Description: reason,
        },
        entityManager,
      );
    } catch (error) {
      this.logger.error(
        `Error creating cancellation transaction: ${error.message}`,
        error.stack,
      );
      // We don't want to prevent cancellation if transaction creation fails
    }

    this.logger.log(`User ${userId} cancelled subscription ${id}: ${reason}`);
  }

  // This is the priceId of the a plan located in the product catalog of stripe. This is important
  private planIdType(planId: string): string {
    switch (planId) {
      case 'trial':
        return 'price_1RLKYfBUgCK3ggVgKyqwWM99';
      case 'basic':
        return 'price_1RL02nBUgCK3ggVgd3joadLW';
      case 'professional':
      default:
        return 'price_1RL04TBUgCK3ggVgPBOQ5Oa8';
    }
  }

  private async handleCheckoutSession(
    stripeCheckoutDto: StripeCheckoutDto,
    userId: string,
    purchaseDto: PurchaseSubscriptionDto,
  ): Promise<{ sessionId: string; url: string | null }> {
    const session = await this.stripe.checkout.sessions.create({
      payment_method_types: ['card'],
      mode: 'subscription',
      line_items: [
        {
          price: stripeCheckoutDto.priceId,
          quantity: 1,
        },
      ],
      success_url: stripeCheckoutDto.successUrl,
      cancel_url: stripeCheckoutDto.cancelUrl,
      customer_email: stripeCheckoutDto.customerEmail,
      metadata: {
        userId,
        subscriptionPlanId: String(purchaseDto.SubscriptionPlanId),
        paymentMethod: String(purchaseDto.PaymentMethod),
        autoRenew: String(purchaseDto.AutoRenew),
      },
      subscription_data: {
        // trial_end: stripeCheckoutDto.trialEndDate
        //   ? Math.floor(Date.now() / 1000) + 15 * 24 * 60 * 60 // 14 days from now
        //   : undefined,
        description: `You'll get 14 full days free starting when you complete your checkout.`,
        trial_period_days: stripeCheckoutDto.trialEndDate
          ? 14 // 14 days from now
          : undefined,
        metadata: {
          userId,
          SubscriptionPlanId: String(purchaseDto.SubscriptionPlanId),
          paymentMethod: String(purchaseDto.PaymentMethod),
          autoRenew: String(purchaseDto.AutoRenew),
          planType: String(stripeCheckoutDto.planType),
        },
      },
    });

    return { sessionId: session.id, url: session.url };
  }

  private async handleTrialAndPaidSubscription(
    userId: string,
    purchaseDto: PurchaseSubscriptionDto,
  ): Promise<UserSubscriptionResponseDto> {
    return this.dataSource.transaction(async (transactionalEntityManager) => {
      const user = await this.validateUser(userId);

      const plan = await this.validateSubscriptionPlanDetails(
        purchaseDto.SubscriptionPlanId,
      );

      const endDate = this.calculateEndDate(
        plan.BillingCycle as BillingCycleEnum,
      );

      const userSubscription = await this.createUserSubscription(
        userId,
        plan,
        purchaseDto,
        endDate,
        transactionalEntityManager,
      );

      if (plan.PlanType === 'trial') {
        await this.markFreeTrialUsed(user, transactionalEntityManager);
        return await this.handleSubscription(
          user,
          plan,
          userSubscription,
          endDate,
          purchaseDto,
          transactionalEntityManager,
        );
      }

      return await this.handleSubscription(
        user,
        plan,
        userSubscription,
        endDate,
        purchaseDto,
        transactionalEntityManager,
      );
    });
  }

  private async handleSubscription(
    user: UserEntity,
    plan: SubscriptionEntity,
    userSubscription: UserSubscriptionEntity,
    endDate: Date,
    purchaseDto: PurchaseSubscriptionDto,
    entityManager: EntityManager,
  ) {
    const transaction = await this.createPurchaseTransaction(
      user.Id,
      userSubscription.Id,
      plan,
      purchaseDto,
      entityManager,
    );

    await this.simulatePaymentProcessing(
      entityManager,
      transaction.TransactionId,
      true,
    );

    this.tryCreateApiKey(user.Id, plan, endDate, entityManager);

    return {
      ...userSubscription,
      SubscriptionPlan: {
        Id: plan.Id,
        Name: plan.Name,
        Description: plan.Description,
        PlanType: plan.PlanType,
        MaxTokens: plan.MaxTokens,
        Price: plan.Price,
        Currency: plan.Currency,
        BillingCycle: plan.BillingCycle,
      },
    };
  }

  private async simulatePaymentProcessing(
    entityManager: EntityManager,
    transactionId: string,
    shouldSucceed: boolean = true,
  ): Promise<TransactionResponseDto> {
    this.logger.log(
      `Simulating payment processing for transaction ${transactionId}`,
    );

    // Generate a mock payment processor ID
    const paymentProcessorId = `pp_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

    if (shouldSucceed) {
      return this.processTransaction(
        entityManager,
        transactionId,
        paymentProcessorId,
        TransactionStatusEnum.COMPLETED,
      );
    } else {
      return this.processTransaction(
        entityManager,
        transactionId,
        paymentProcessorId,
        TransactionStatusEnum.FAILED,
        'Simulated payment failure',
      );
    }
  }

  async processTransaction(
    entityManager: EntityManager,
    transactionId: string,
    paymentProcessorId?: string,
    status: TransactionStatusEnum = TransactionStatusEnum.COMPLETED,
    errorMessage?: string,
  ): Promise<TransactionResponseDto> {
    const transaction = await entityManager
      .getRepository(TransactionEntity)
      .findOne({
        where: { TransactionId: transactionId },
      });

    if (!transaction) {
      throw new NotFoundException(
        `Transaction with ID ${transactionId} not found`,
      );
    }

    // Update transaction with payment processor response
    transaction.Status = status;

    if (paymentProcessorId) {
      transaction.PaymentProcessorId = paymentProcessorId;
    }

    if (errorMessage && status === TransactionStatusEnum.FAILED) {
      transaction.ErrorMessage = errorMessage;
    }

    const savedTransaction = await entityManager
      .getRepository(TransactionEntity)
      .save(transaction);

    this.logger.log(
      `Processed transaction ${transactionId} with status: ${status}`,
    );

    return savedTransaction;
  }

  private async validateUser(userId: string): Promise<UserEntity> {
    const user = await this.userRepository.findOne({ where: { Id: userId } });
    if (!user) throw new NotFoundException(`User with ID ${userId} not found`);
    return user;
  }

  private async validateSubscriptionPlanDetails(
    planId: number,
  ): Promise<SubscriptionEntity> {
    const plan = await this.subscriptionRepository.findOne({
      where: { Id: planId, IsActive: true },
    });
    if (!plan) {
      throw new NotFoundException(
        `Subscription plan with ID ${planId} not found or inactive`,
      );
    }
    return plan;
  }

  private async ensureEligibility(
    user: UserEntity,
    plan: SubscriptionEntity,
    userId: string,
    planId: number,
    entityManager: EntityManager,
  ): Promise<void> {
    const isFreeTrial = plan.PlanType === 'trial';

    if (isFreeTrial && user.HasUsedFreeTrial) {
      throw new ConflictException(
        'User has already claimed a free trial subscription',
      );
    }

    const existing = await this.userSubscriptionRepository.findOne({
      where: {
        UserId: userId,
        SubscriptionPlanId: planId,
        Status: SubscriptionStatusEnum.ACTIVE,
      },
    });

    if (existing) {
      throw new ConflictException(
        `User already has an active subscription for this plan`,
      );
    }

    if (!isFreeTrial) {
      const activeSubscriptions = await this.userSubscriptionRepository.find({
        where: { UserId: userId, Status: SubscriptionStatusEnum.ACTIVE },
        relations: ['SubscriptionPlan'],
      });

      for (const subscription of activeSubscriptions) {
        if (subscription.SubscriptionPlan.PlanType !== 'trial') {
          this.logger.log(
            `Cancelling paid subscription ${subscription.Id} for user ${userId}`,
          );
          await this.cancelSubscription(
            subscription.Id,
            userId,
            'Automatically cancelled due to new subscription purchase',
            entityManager,
          );
        }
      }
    }
  }

  private calculateEndDate(cycle: BillingCycleEnum): Date {
    const endDate = new Date();
    switch (cycle) {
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
        endDate.setFullYear(endDate.getFullYear() + 100);
        break;
      default:
        endDate.setMonth(endDate.getMonth() + 1);
    }
    return endDate;
  }

  private async createUserSubscription(
    userId: string,
    plan: SubscriptionEntity,
    dto: PurchaseSubscriptionDto,
    endDate: Date,
    entityManager: EntityManager,
  ): Promise<UserSubscriptionEntity> {
    const userSubscriptionRepo = entityManager.getRepository(
      UserSubscriptionEntity,
    );
    const paymentId = `payment_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`;

    const subscription = userSubscriptionRepo.create({
      UserId: userId,
      SubscriptionPlanId: plan.Id,
      StartDate: new Date(),
      EndDate: endDate,
      TokensUsed: 0,
      TokensRemaining: plan.MaxTokens,
      Status: SubscriptionStatusEnum.ACTIVE,
      PaymentId: paymentId,
      PaymentMethod: dto.PaymentMethod,
      AutoRenew: dto.AutoRenew,
    });

    return await userSubscriptionRepo.save(subscription);
  }

  private async markFreeTrialUsed(
    user: UserEntity,
    entityManager: EntityManager,
  ): Promise<void> {
    user.HasUsedFreeTrial = true;
    await entityManager.getRepository(UserEntity).save(user);
    this.logger.log(`Marked free trial as used for user ${user.Id}`);
  }

  private async createPurchaseTransaction(
    userId: string,
    subscriptionId: number,
    plan: SubscriptionEntity,
    dto: PurchaseSubscriptionDto,
    entityManager: EntityManager,
  ) {
    return this.createTransactionWithManager(
      {
        UserId: userId,
        UserSubscriptionId: subscriptionId,
        Amount: plan.Price,
        Currency: plan.Currency,
        PaymentMethod: dto.PaymentMethod || PaymentMethodEnum.CREDIT_CARD,
        Type: TransactionTypeEnum.PURCHASE,
        Description: `Purchase of ${plan.Name} (${plan.BillingCycle})`,
        MetaData: {
          planType: plan.PlanType,
          maxTokens: plan.MaxTokens,
          billingCycle: plan.BillingCycle,
          autoRenew: dto.AutoRenew,
        },
      },
      entityManager,
    );
  }

  private createTransactionEntityWithManager(
    createTransactionDto: CreateTransactionDto,
    entityManager: EntityManager,
  ): TransactionEntity {
    // Generate a unique transaction ID
    const transactionId = `txn_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;

    // Create transaction entity (but don't save it)
    const transaction = entityManager.getRepository(TransactionEntity).create({
      ...createTransactionDto,
      TransactionId: transactionId,
      Status: TransactionStatusEnum.PENDING,
    });

    return transaction;
  }

  async createTransactionWithManager(
    createTransactionDto: CreateTransactionDto,
    entityManager: EntityManager,
  ): Promise<TransactionEntity> {
    // Verify user exists
    const user = await entityManager.findOne(UserEntity, {
      where: { Id: createTransactionDto.UserId },
    });

    if (!user) {
      throw new NotFoundException(
        `User with ID ${createTransactionDto.UserId} not found`,
      );
    }

    // If UserSubscriptionId is provided, verify it exists
    if (createTransactionDto.UserSubscriptionId) {
      const userSubscription = await entityManager.findOne(
        UserSubscriptionEntity,
        {
          where: {
            Id: createTransactionDto.UserSubscriptionId,
            UserId: createTransactionDto.UserId,
          },
        },
      );

      if (!userSubscription) {
        throw new NotFoundException(
          `User subscription with ID ${createTransactionDto.UserSubscriptionId} not found for user ${createTransactionDto.UserId}`,
        );
      }
    }

    // Create and save transaction within transaction scope
    const transaction = this.createTransactionEntityWithManager(
      createTransactionDto,
      entityManager,
    );

    const savedTransaction = await entityManager.save(transaction);

    this.logger.log(
      `Created transaction ${savedTransaction.TransactionId} for user ${savedTransaction.UserId}`,
    );

    return savedTransaction;
  }

  private tryCreateApiKey(
    userId: string,
    plan: SubscriptionEntity,
    endDate: Date,
    entityManager: EntityManager,
  ): void {
    try {
      const apiKey = entityManager.getRepository(ApiKeyEntity).create({
        Name: `${plan.Name} API Key`,
        UserId: userId,
        SubscriptionId: plan.Id,
        MaxUsageLimit: plan.MaxTokens,
        ExpiryDate: endDate.toISOString(),
      });
      this.logger.log(`Created API key ${apiKey.Id} for user ${userId}`);
    } catch (error) {
      this.logger.error(
        `Failed to create API key: ${error.message}`,
        error.stack,
      );
    }
  }
}
