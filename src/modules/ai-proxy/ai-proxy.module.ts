import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AiProxyController } from './ai-proxy.controller';
import { AiProxyService } from './ai-proxy.service';
import { SystemPromptController } from './controllers/system-prompt.controller';
import { SystemPromptService } from './services/system-prompt.service';
import { SystemPromptEntity } from './entities/system-prompt.entity';
import { AiFactoryModule } from '../ai-factory/ai-factory.module';
import { LicenseModule } from '../license/license.module';

@Module({
  imports: [
    TypeOrmModule.forFeature([SystemPromptEntity]),
    AiFactoryModule, 
    LicenseModule
  ],
  controllers: [AiProxyController, SystemPromptController],
  providers: [AiProxyService, SystemPromptService],
  exports: [AiProxyService, SystemPromptService],
})
export class AiProxyModule {}
