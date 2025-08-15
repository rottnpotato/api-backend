import { Module } from '@nestjs/common';
import { StripeService } from './stripe.service';
import { StripeController } from './stripe.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { UserSubscriptionEntity } from '../license/entities/user-subscription.entity';
import { SubscriptionEntity } from '../license/entities/subscription.entity';
import { UserEntity } from '../auth/entities/user.entity';
import { TransactionService } from '../license/transaction.service';
import { ApiKeyService } from '../license/api-key.service';
import { TransactionEntity } from '../license/entities/transaction.entity';
import { ApiKeyEntity } from '../license/entities/api-key.entity';

@Module({
  imports: [
    TypeOrmModule.forFeature([
      UserSubscriptionEntity,
      SubscriptionEntity,
      UserEntity,
      TransactionEntity,
      ApiKeyEntity,
    ]),
  ],
  providers: [StripeService, TransactionService, ApiKeyService],
  controllers: [StripeController],
})
export class StripeModule {}
