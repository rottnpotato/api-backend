import {
  Injectable,
  Logger,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { TransactionEntity, TransactionStatusEnum, TransactionTypeEnum } from './entities/transaction.entity';
import { UserEntity } from '../auth/entities/user.entity';
import { UserSubscriptionEntity } from './entities/user-subscription.entity';
import { 
  CreateTransactionDto, 
  UpdateTransactionDto, 
  TransactionResponseDto 
} from './dto/transaction.dto';

@Injectable()
export class TransactionService {
  private readonly logger = new Logger(TransactionService.name);

  constructor(
    @InjectRepository(TransactionEntity)
    private transactionRepository: Repository<TransactionEntity>,
    
    @InjectRepository(UserEntity)
    private userRepository: Repository<UserEntity>,
    
    @InjectRepository(UserSubscriptionEntity)
    private userSubscriptionRepository: Repository<UserSubscriptionEntity>,
  ) {}

  /**
   * Creates a transaction entity without saving it.
   * This is useful when working with TypeORM transactions.
   */
  async createTransactionEntity(
    createTransactionDto: CreateTransactionDto,
  ): Promise<TransactionEntity> {
    // Generate a unique transaction ID
    const transactionId = `txn_${Date.now()}_${Math.random().toString(36).substring(2, 15)}`;

    // Create transaction entity (but don't save it)
    const transaction = this.transactionRepository.create({
      ...createTransactionDto,
      TransactionId: transactionId,
      Status: TransactionStatusEnum.PENDING,
    });

    return transaction;
  }

  async createTransaction(
    createTransactionDto: CreateTransactionDto,
  ): Promise<TransactionResponseDto> {
    try {
      // Verify user exists
      const user = await this.userRepository.findOne({
        where: { Id: createTransactionDto.UserId },
      });

      if (!user) {
        throw new NotFoundException(`User with ID ${createTransactionDto.UserId} not found`);
      }

      // If UserSubscriptionId is provided, verify it exists
      if (createTransactionDto.UserSubscriptionId) {
        const userSubscription = await this.userSubscriptionRepository.findOne({
          where: { 
            Id: createTransactionDto.UserSubscriptionId,
            UserId: createTransactionDto.UserId,
          },
        });

        if (!userSubscription) {
          throw new NotFoundException(
            `User subscription with ID ${createTransactionDto.UserSubscriptionId} not found for user ${createTransactionDto.UserId}`,
          );
        }
      }

      // Create transaction entity
      const transaction = await this.createTransactionEntity(createTransactionDto);
      const savedTransaction = await this.transactionRepository.save(transaction);

      this.logger.log(
        `Created transaction ${savedTransaction.TransactionId} for user ${savedTransaction.UserId}`,
      );

      return savedTransaction;
    } catch (error) {
      this.logger.error(
        `Error creating transaction: ${error.message}`,
        error.stack,
      );
      
      if (error instanceof NotFoundException) {
        throw error;
      }
      
      throw new BadRequestException('Failed to create transaction');
    }
  }

  async processTransaction(
    transactionId: string,
    paymentProcessorId?: string,
    status: TransactionStatusEnum = TransactionStatusEnum.COMPLETED,
    errorMessage?: string,
  ): Promise<TransactionResponseDto> {
    const transaction = await this.transactionRepository.findOne({
      where: { TransactionId: transactionId },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction with ID ${transactionId} not found`);
    }

    // Update transaction with payment processor response
    transaction.Status = status;
    
    if (paymentProcessorId) {
      transaction.PaymentProcessorId = paymentProcessorId;
    }
    
    if (errorMessage && status === TransactionStatusEnum.FAILED) {
      transaction.ErrorMessage = errorMessage;
    }

    const savedTransaction = await this.transactionRepository.save(transaction);

    this.logger.log(
      `Processed transaction ${transactionId} with status: ${status}`,
    );

    return savedTransaction;
  }

  async getTransactionByTransactionId(
    transactionId: string,
  ): Promise<TransactionEntity> {
    const transaction = await this.transactionRepository.findOne({
      where: { TransactionId: transactionId },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction with ID ${transactionId} not found`);
    }

    return transaction;
  }

  async getTransactionById(
    id: number,
  ): Promise<TransactionResponseDto> {
    const transaction = await this.transactionRepository.findOne({
      where: { Id: id },
    });

    if (!transaction) {
      throw new NotFoundException(`Transaction with ID ${id} not found`);
    }

    return transaction;
  }

  async getUserTransactions(
    userId: string,
  ): Promise<TransactionResponseDto[]> {
    return this.transactionRepository.find({
      where: { UserId: userId },
      order: { CreatedAt: 'DESC' },
    });
  }

  async getSubscriptionTransactions(
    userSubscriptionId: number,
  ): Promise<TransactionResponseDto[]> {
    return this.transactionRepository.find({
      where: { UserSubscriptionId: userSubscriptionId },
      order: { CreatedAt: 'DESC' },
    });
  }

  async updateTransaction(
    transactionId: string,
    updateTransactionDto: UpdateTransactionDto,
  ): Promise<TransactionResponseDto> {
    const transaction = await this.getTransactionByTransactionId(transactionId);
    
    // Apply updates
    const updatedTransaction = this.transactionRepository.merge(
      transaction,
      updateTransactionDto,
    );
    
    const savedTransaction = await this.transactionRepository.save(updatedTransaction);
    
    this.logger.log(
      `Updated transaction ${transactionId}`,
    );
    
    return savedTransaction;
  }

  async simulatePaymentProcessing(
    transactionId: string,
    shouldSucceed: boolean = true,
  ): Promise<TransactionResponseDto> {
    this.logger.log(
      `Simulating payment processing for transaction ${transactionId}`,
    );

    // In a real implementation, this would call a payment gateway
    // For now, we'll simulate processing with a delay
    await new Promise(resolve => setTimeout(resolve, 500));

    // Generate a mock payment processor ID
    const paymentProcessorId = `pp_${Date.now()}_${Math.random().toString(36).substring(2, 10)}`;

    if (shouldSucceed) {
      return this.processTransaction(
        transactionId,
        paymentProcessorId,
        TransactionStatusEnum.COMPLETED,
      );
    } else {
      return this.processTransaction(
        transactionId,
        paymentProcessorId,
        TransactionStatusEnum.FAILED,
        'Simulated payment failure',
      );
    }
  }
} 