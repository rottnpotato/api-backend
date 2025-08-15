/* eslint-disable @typescript-eslint/no-unsafe-argument */
/* eslint-disable @typescript-eslint/no-unsafe-member-access */
import {
  BadRequestException,
  Body,
  ConflictException,
  Controller,
  HttpException,
  HttpStatus,
  NotFoundException,
  Post,
  Req,
  Request,
  UseGuards,
} from '@nestjs/common';
import { PurchaseSubscriptionDto } from '../license/dto/user-subscription.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StripeService } from './stripe.service';

@Controller('api/stripe')
export class StripeController {
  constructor(private readonly stripeService: StripeService) {}

  @Post('create-checkout')
  @UseGuards(JwtAuthGuard)
  async createCheckoutSession(
    @Body() purchaseDto: PurchaseSubscriptionDto,
    @Request() req,
  ) {
    try {
      const userId = req.user.userId as string;
      return await this.stripeService.createCheckoutSession(
        userId,
        purchaseDto,
      );
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new HttpException(error.message, HttpStatus.NOT_FOUND);
      }
      if (error instanceof ConflictException) {
        throw new HttpException(error.message, HttpStatus.CONFLICT);
      }
      if (error instanceof BadRequestException) {
        throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
      }
      throw new HttpException(`${error}`, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }

  @Post('webhook')
  handleWebhook(@Req() request: Request) {
    try {
      const signature = request.headers['stripe-signature'] as string;
      const payload = Buffer.from(request.body as any);
      console.log('Received Stripe webhook:', {
        headers: request.headers,
        body: request.body,
        signature,
        payload,
      });

      return this.stripeService.handleWebhookEvent(signature, payload);
    } catch (error) {
      if (error instanceof NotFoundException) {
        throw new HttpException(error.message, HttpStatus.NOT_FOUND);
      }
      if (error instanceof ConflictException) {
        throw new HttpException(error.message, HttpStatus.CONFLICT);
      }
      if (error instanceof BadRequestException) {
        throw new HttpException(error.message, HttpStatus.BAD_REQUEST);
      }
      throw new HttpException(`${error}`, HttpStatus.INTERNAL_SERVER_ERROR);
    }
  }
}
