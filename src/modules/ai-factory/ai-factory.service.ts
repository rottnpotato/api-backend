import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { IAiProvider } from '../../common/interfaces/ai-provider.interface';
import { AiProviderType } from '../../common/interfaces/ai-provider.enum';
import { GeminiService } from '../gemini/gemini.service';

@Injectable()
export class AiFactoryService {
  private readonly logger = new Logger(AiFactoryService.name);
  private readonly defaultProvider: AiProviderType = AiProviderType.GEMINI;

  constructor(
    private readonly configService: ConfigService,
    private readonly geminiService: GeminiService,
  ) {
    this.logger.log(`Default AI provider set to: ${this.defaultProvider}`);
  }

  getProvider(providerType?: AiProviderType): IAiProvider {
    this.logger.log('Using Gemini AI provider');
    return this.geminiService;
  }

  isProviderAvailable(providerType: AiProviderType): boolean {
    try {
      // Check if the provider exists and is configured
      switch (providerType) {
        case AiProviderType.GEMINI:
          const geminiApiKey = this.configService.get<string>('GEMINI_API_KEY');
          return !!geminiApiKey;
        default:
          return false;
      }
    } catch (error) {
      this.logger.error(
        `Error checking provider availability: ${error.message}`,
      );
      return false;
    }
  }

  getAvailableProviders(): AiProviderType[] {
    const availableProviders: AiProviderType[] = [];

    if (this.isProviderAvailable(AiProviderType.GEMINI)) {
      availableProviders.push(AiProviderType.GEMINI);
    }

    return availableProviders;
  }
}
