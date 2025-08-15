import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Query,
  UseGuards,
  HttpCode,
  HttpStatus,
  Request,
  ForbiddenException,
  BadRequestException,
} from '@nestjs/common';
import { TransactionService } from './transaction.service';
import { 
  CreateTransactionDto, 
  UpdateTransactionDto, 
  TransactionResponseDto,
} from './dto/transaction.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('api/transactions')
export class TransactionController {
  constructor(private readonly transactionService: TransactionService) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getUserTransactions(
    @Request() req,
  ): Promise<TransactionResponseDto[]> {
    const userId = req.user.id;
    return this.transactionService.getUserTransactions(userId);
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getTransaction(
    @Param('id') id: string,
    @Request() req,
  ): Promise<TransactionResponseDto> {
    // Assume transaction IDs are either numeric (db ID) or string (TransactionId)
    let transaction: TransactionResponseDto;
    
    // If it's a numeric ID, use getTransactionById
    if (!isNaN(+id)) {
      transaction = await this.transactionService.getTransactionById(+id);
    } else {
      // Otherwise, use getTransactionByTransactionId
      transaction = await this.transactionService.getTransactionByTransactionId(id);
    }
    
    // Check if the transaction belongs to the user
    if (transaction.UserId !== req.user.id) {
      throw new ForbiddenException('You do not have permission to access this transaction');
    }
    
    return transaction;
  }

  @Get('subscription/:subscriptionId')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async getSubscriptionTransactions(
    @Param('subscriptionId') subscriptionId: string,
    @Request() req,
  ): Promise<TransactionResponseDto[]> {
    const transactions = await this.transactionService.getSubscriptionTransactions(+subscriptionId);
    
    // Filter out transactions that don't belong to the user
    return transactions.filter(tx => tx.UserId === req.user.id);
  }

  // Admin-only endpoints
  @Post('admin/create')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.CREATED)
  async createTransaction(
    @Body() createTransactionDto: CreateTransactionDto,
  ): Promise<TransactionResponseDto> {
    return this.transactionService.createTransaction(createTransactionDto);
  }

  @Patch('admin/:id')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async updateTransaction(
    @Param('id') id: string,
    @Body() updateTransactionDto: UpdateTransactionDto,
  ): Promise<TransactionResponseDto> {
    return this.transactionService.updateTransaction(id, updateTransactionDto);
  }

  @Post('admin/simulate-payment')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async simulatePayment(
    @Body('transactionId') transactionId: string,
    @Body('shouldSucceed') shouldSucceed: boolean = true,
  ): Promise<TransactionResponseDto> {
    if (!transactionId) {
      throw new BadRequestException('Transaction ID is required');
    }
    
    return this.transactionService.simulatePaymentProcessing(
      transactionId,
      shouldSucceed,
    );
  }

  @Get('admin/user/:userId')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async getUserTransactionsAdmin(
    @Param('userId') userId: string,
  ): Promise<TransactionResponseDto[]> {
    return this.transactionService.getUserTransactions(userId);
  }
} 