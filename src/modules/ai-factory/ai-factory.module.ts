import { Module } from '@nestjs/common';
import { AiFactoryService } from './ai-factory.service';
import { GeminiModule } from '../gemini/gemini.module';

@Module({
  imports: [GeminiModule],
  providers: [AiFactoryService],
  exports: [AiFactoryService],
})
export class AiFactoryModule {}
