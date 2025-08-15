import { StripePaymentMethodEnum, StripePaymentModeEnum } from './stripe.enum';

export class StripeCheckoutDto {
  priceId: string;
  paymentMethodType?: StripePaymentMethodEnum;
  mode?: StripePaymentModeEnum;
  quantity?: number;
  customerEmail: string;
  successUrl?: string;
  cancelUrl?: string;
  trialPeriodDays?: number;
  trialEndDate?: Date;
  metadata?: Record<string, string>;
  planType?: string;
}
