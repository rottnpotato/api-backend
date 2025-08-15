import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { AppModule } from '../app.module';
import { getRepository } from 'typeorm';
import { UserEntity } from '../modules/auth/entities/user.entity';
import { UserSubscriptionEntity } from '../modules/license/entities/user-subscription.entity';
import { SubscriptionEntity } from '../modules/license/entities/subscription.entity';

/**
 * This script verifies and fixes any inconsistencies between user subscriptions
 * and HasUsedFreeTrial flags. It will:
 * 
 * 1. Find all users who have a free trial subscription
 * 2. Check if their HasUsedFreeTrial flag is set correctly
 * 3. Fix any inconsistencies found
 */
async function bootstrap() {
  const logger = new Logger('VerifyFreeTrialFlags');
  logger.log('Starting verification of free trial flags...');
  
  const app = await NestFactory.createApplicationContext(AppModule);
  
  try {
    // Get repositories
    const userRepository = getRepository(UserEntity);
    const userSubscriptionRepository = getRepository(UserSubscriptionEntity);
    const subscriptionRepository = getRepository(SubscriptionEntity);
    
    // Find the free trial subscription plan
    const trialPlans = await subscriptionRepository.find({
      where: { 
        PlanType: 'trial',
        Price: 0,
      },
    });
    
    if (!trialPlans || trialPlans.length === 0) {
      logger.error('No free trial plans found in the database!');
      return;
    }
    
    const trialPlanIds = trialPlans.map(plan => plan.Id);
    logger.log(`Found ${trialPlanIds.length} free trial plans: ${trialPlanIds.join(', ')}`);
    
    // Find all users who have ever had a free trial subscription
    const usersWithTrials = await userSubscriptionRepository
      .createQueryBuilder('us')
      .select('DISTINCT us.UserId', 'userId')
      .where('us.SubscriptionPlanId IN (:...trialPlanIds)', { trialPlanIds })
      .getRawMany();
    
    logger.log(`Found ${usersWithTrials.length} users who have claimed a free trial`);
    
    // Check if their HasUsedFreeTrial flag is set correctly
    let fixedCount = 0;
    
    for (const userWithTrial of usersWithTrials) {
      const userId = userWithTrial.userId;
      const user = await userRepository.findOne({ where: { Id: userId } });
      
      if (!user) {
        logger.warn(`User ${userId} not found in database!`);
        continue;
      }
      
      if (!user.HasUsedFreeTrial) {
        logger.warn(`User ${userId} has claimed a free trial but HasUsedFreeTrial is false!`);
        
        // Fix the inconsistency
        user.HasUsedFreeTrial = true;
        await userRepository.save(user);
        logger.log(`Fixed HasUsedFreeTrial flag for user ${userId}`);
        fixedCount++;
      }
    }
    
    logger.log(`Verification complete! Fixed ${fixedCount} inconsistencies out of ${usersWithTrials.length} users with free trials.`);
  } catch (error) {
    logger.error(`Error during verification: ${error.message}`, error.stack);
  } finally {
    await app.close();
  }
}

bootstrap(); 