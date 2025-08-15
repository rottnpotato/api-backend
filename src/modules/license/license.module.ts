import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ApiKeyService } from './api-key.service';
import { ApiKeyController } from './api-key.controller';
import { SubscriptionPlanService } from './subscription.service';
import { SubscriptionPlanController } from './subscription.controller';
import { UserSubscriptionService } from './user-subscription.service';
import { UserSubscriptionController } from './user-subscription.controller';
import { TransactionService } from './transaction.service';
import { TransactionController } from './transaction.controller';
import { ApiKeyEntity } from './entities/api-key.entity';
import { SubscriptionEntity } from './entities/subscription.entity';
import { UserSubscriptionEntity } from './entities/user-subscription.entity';
import { TransactionEntity } from './entities/transaction.entity';
import { ApiKeyProtectedController } from './api-key-protected.controller';
import { UserEntity } from '../auth/entities/user.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      ApiKeyEntity, 
      SubscriptionEntity,
      UserSubscriptionEntity,
      TransactionEntity,
      UserEntity,
    ])
  ],
  controllers: [
    ApiKeyController,
    SubscriptionPlanController,
    UserSubscriptionController,
    TransactionController,
    ApiKeyProtectedController,
  ],
  providers: [
    ApiKeyService, 
    SubscriptionPlanService,
    UserSubscriptionService,
    TransactionService,
  ],
  exports: [ApiKeyService, UserSubscriptionService, TransactionService],
})
export class LicenseModule {}
