import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
  Request,
  ForbiddenException,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { UserSubscriptionService } from './user-subscription.service';
import {
  PurchaseSubscriptionDto,
  UpdateUserSubscriptionDto,
  UserSubscriptionResponseDto,
  AddTokensDto,
  RestrictedUserSubscriptionUpdateDto,
  SubscriptionUsageResponseDto,
  BillingHistoryResponseDto,
  FreeTrialDto,
} from './dto/user-subscription.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';
import { TransactionService } from './transaction.service';

@Controller('api/user-subscriptions')
export class UserSubscriptionController {
  constructor(
    private readonly userSubscriptionService: UserSubscriptionService,
    private readonly transactionService: TransactionService,
  ) {}

  @Post('purchase')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async purchaseSubscription(
    @Body() purchaseDto: PurchaseSubscriptionDto,
    @Request() req,
  ): Promise<UserSubscriptionResponseDto> {
    const userId = req.user.userId;
    return this.userSubscriptionService.purchase(userId, purchaseDto);
  }

  @Post('free-trial')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async claimFreeTrial(
    @Body() freeTrialDto: FreeTrialDto,
    @Request() req,
  ): Promise<UserSubscriptionResponseDto> {
    const userId = req.user.userId;
    try {
      return await this.userSubscriptionService.claimFreeTrial(userId, freeTrialDto);
    } catch (error) {
      if (error instanceof ConflictException) {
        throw new ConflictException(error.message);
      }
      if (error instanceof NotFoundException) {
        throw new NotFoundException(error.message);
      }
      throw error;
    }
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async findUserSubscriptions(
    @Request() req,
  ): Promise<UserSubscriptionResponseDto[]> {
    const userId = req.user.userId;
    return this.userSubscriptionService.getUserSubscriptions(userId);
  }

  @Get('active')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async findUserActiveSubscriptions(
    @Request() req,
  ): Promise<UserSubscriptionResponseDto[]> {
    const userId = req.user.userId;
    return this.userSubscriptionService.getUserActiveSubscriptions(userId);
  }

  @Get('current')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getCurrentSubscription(
    @Request() req,
  ): Promise<UserSubscriptionResponseDto | null> {
    const userId = req.user.userId;
    const activeSubscriptions = await this.userSubscriptionService.getUserActiveSubscriptions(userId);
    
    // If user has no active subscriptions, return null
    if (!activeSubscriptions || activeSubscriptions.length === 0) {
      return null;
    }
    
    // Prioritize non-trial subscriptions over trial subscriptions
    const nonTrialSubscriptions = activeSubscriptions.filter(
      subscription => subscription.SubscriptionPlan.PlanType !== 'trial'
    );
    
    // Return the first non-trial subscription if available, otherwise return the first trial subscription
    return nonTrialSubscriptions.length > 0
      ? nonTrialSubscriptions[0]
      : activeSubscriptions[0];
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async findOne(
    @Param('id') id: string,
    @Request() req,
  ): Promise<UserSubscriptionResponseDto> {
    const userId = req.user.userId;
    return this.userSubscriptionService.getUserSubscription(+id, userId);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateDto: RestrictedUserSubscriptionUpdateDto,
    @Request() req,
  ): Promise<UserSubscriptionResponseDto> {
    const userId = req.user.userId;
    // Only allow AutoRenew and PaymentMethod to be updated by users
    return this.userSubscriptionService.updateUserSubscription(+id, userId, updateDto);
  }

  @Delete(':id/cancel')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async cancel(
    @Param('id') id: string,
    @Request() req,
  ): Promise<void> {
    const userId = req.user.userId;
    return this.userSubscriptionService.cancelSubscription(+id, userId);
  }

  @Get(':id/billing-history')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getBillingHistory(
    @Param('id') id: string,
    @Request() req,
  ): Promise<BillingHistoryResponseDto[]> {
    const userId = req.user.userId;
    // First verify the subscription belongs to the user
    await this.userSubscriptionService.getUserSubscription(+id, userId);
    // Then get the transactions
    const transactions = await this.transactionService.getSubscriptionTransactions(+id);
    
    return transactions.map(transaction => {
      // Safely extract planName from metadata if available
      const metadata = transaction.MetaData as { planName?: string } || {};
      
      return {
        TransactionId: transaction.TransactionId,
        Amount: transaction.Amount,
        Currency: transaction.Currency,
        PaymentMethod: transaction.PaymentMethod,
        Status: transaction.Status,
        Type: transaction.Type,
        Description: transaction.Description || "",
        CreatedAt: transaction.CreatedAt,
        UserSubscriptionId: transaction.UserSubscriptionId || 0,
        SubscriptionPlanName: metadata.planName,
      };
    });
  }

  @Get(':id/usage')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getSubscriptionUsage(
    @Param('id') id: string,
    @Request() req,
  ): Promise<SubscriptionUsageResponseDto> {
    const userId = req.user.userId;
    const subscription = await this.userSubscriptionService.getUserSubscription(+id, userId);
    
    const percentageUsed = subscription.SubscriptionPlan.MaxTokens > 0
      ? (subscription.TokensUsed / subscription.SubscriptionPlan.MaxTokens) * 100
      : 0;
      
    return {
      Id: subscription.Id,
      SubscriptionPlanName: subscription.SubscriptionPlan.Name,
      SubscriptionPlanType: subscription.SubscriptionPlan.PlanType,
      MaxTokens: subscription.SubscriptionPlan.MaxTokens,
      TokensUsed: subscription.TokensUsed,
      TokensRemaining: subscription.TokensRemaining,
      PercentageUsed: percentageUsed,
      StartDate: subscription.StartDate,
      EndDate: subscription.EndDate,
      Status: subscription.Status,
    };
  }

  // Admin endpoints
  @Get('admin/users/:userId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async findUserSubscriptionsAdmin(
    @Param('userId') userId: string,
  ): Promise<UserSubscriptionResponseDto[]> {
    return this.userSubscriptionService.getUserSubscriptions(userId);
  }

  @Get('admin/users/:userId/free-trial-status')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async getUserFreeTrialStatus(
    @Param('userId') userId: string,
  ): Promise<{ hasUsedFreeTrial: boolean }> {
    return this.userSubscriptionService.hasUserUsedFreeTrial(userId);
  }

  @Post('admin/users/:userId/reset-free-trial')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async resetUserFreeTrial(
    @Param('userId') userId: string,
    @Request() req,
  ): Promise<{ success: boolean; message: string }> {
    const adminId = req.user.userId;
    return this.userSubscriptionService.resetUserFreeTrial(userId, adminId);
  }

  @Patch('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async updateAdmin(
    @Param('id') id: string,
    @Body() updateUserSubscriptionDto: UpdateUserSubscriptionDto,
    @Body('userId') userId: string,
  ): Promise<UserSubscriptionResponseDto> {
    if (!userId) {
      throw new ForbiddenException('User ID is required');
    }
    return this.userSubscriptionService.updateUserSubscription(+id, userId, updateUserSubscriptionDto);
  }

  @Post('admin/:id/add-tokens')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async addTokens(
    @Param('id') id: string,
    @Body() addTokensDto: AddTokensDto,
    @Request() req,
  ): Promise<UserSubscriptionResponseDto> {
    if (!addTokensDto.UserId) {
      throw new ForbiddenException('User ID is required');
    }
    
    const adminId = req.user.userId;
    
    return this.userSubscriptionService.addTokens(
      +id,
      addTokensDto.UserId,
      addTokensDto.TokenCount,
      adminId,
      addTokensDto.Note
    );
  }
} 