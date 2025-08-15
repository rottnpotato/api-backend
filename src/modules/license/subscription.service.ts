import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SubscriptionEntity } from './entities/subscription.entity';
import {
  CreateSubscriptionPlanDto,
  UpdateSubscriptionPlanDto,
  SubscriptionPlanResponseDto,
} from './dto/subscription.dto';

@Injectable()
export class SubscriptionPlanService {
  private readonly logger = new Logger(SubscriptionPlanService.name);

  constructor(
    @InjectRepository(SubscriptionEntity)
    private subscriptionRepository: Repository<SubscriptionEntity>,
  ) {}

  async createPlan(
    createSubscriptionPlanDto: CreateSubscriptionPlanDto,
  ): Promise<SubscriptionPlanResponseDto> {
    try {
      const subscriptionPlan = this.subscriptionRepository.create(
        createSubscriptionPlanDto,
      );
      const savedSubscriptionPlan =
        await this.subscriptionRepository.save(subscriptionPlan);

      this.logger.log(
        `Created subscription plan: ${savedSubscriptionPlan.Id} - ${savedSubscriptionPlan.Name}`,
      );

      return savedSubscriptionPlan;
    } catch (error) {
      this.logger.error(
        `Error creating subscription plan: ${error.message}`,
        error.stack,
      );
      throw new BadRequestException('Failed to create subscription plan');
    }
  }

  async findAll(): Promise<SubscriptionPlanResponseDto[]> {
    return this.subscriptionRepository.find({ where: { IsActive: true } });
  }

  async findAllAdmin(): Promise<SubscriptionPlanResponseDto[]> {
    return this.subscriptionRepository.find();
  }

  async findOne(id: number): Promise<SubscriptionPlanResponseDto> {
    const subscriptionPlan = await this.subscriptionRepository.findOne({
      where: { Id: id },
    });

    if (!subscriptionPlan) {
      throw new NotFoundException(`Subscription plan with ID ${id} not found`);
    }

    return subscriptionPlan;
  }

  async updatePlan(
    id: number,
    updateSubscriptionPlanDto: UpdateSubscriptionPlanDto,
  ): Promise<SubscriptionPlanResponseDto> {
    const subscriptionPlan = await this.findOne(id);

    const updatedSubscriptionPlan = this.subscriptionRepository.merge(
      subscriptionPlan,
      updateSubscriptionPlanDto,
    );
    return this.subscriptionRepository.save(updatedSubscriptionPlan);
  }

  async removePlan(id: number): Promise<void> {
    const subscriptionPlan = await this.findOne(id);

    // Instead of deleting, mark as inactive
    subscriptionPlan.IsActive = false;
    await this.subscriptionRepository.save(subscriptionPlan);
  }

  async hardRemovePlan(id: number): Promise<void> {
    const result = await this.subscriptionRepository.delete(id);

    if (result.affected === 0) {
      throw new NotFoundException(`Subscription plan with ID ${id} not found`);
    }
  }
}
