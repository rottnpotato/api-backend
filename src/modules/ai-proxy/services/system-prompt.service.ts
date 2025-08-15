import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { SystemPromptEntity } from '../entities/system-prompt.entity';
import { UpdateSystemPromptDto, SystemPromptResponseDto } from '../dto/system-prompt.dto';

@Injectable()
export class SystemPromptService {
  private readonly logger = new Logger(SystemPromptService.name);
  private readonly DEFAULT_SYSTEM_PROMPT = 'You are a helpful AI assistant.';

  constructor(
    @InjectRepository(SystemPromptEntity)
    private systemPromptRepository: Repository<SystemPromptEntity>,
  ) {
    this.initializeDefaultPrompt();
  }

  private async initializeDefaultPrompt(): Promise<void> {
    try {
      const activePrompts = await this.systemPromptRepository.find({ where: { IsActive: true } });
      
      if (activePrompts.length === 0) {
        this.logger.log('No active system prompt found. Creating default prompt.');
        
        const defaultPrompt = new SystemPromptEntity();
        defaultPrompt.Content = this.DEFAULT_SYSTEM_PROMPT;
        defaultPrompt.IsActive = true;
        
        await this.systemPromptRepository.save(defaultPrompt);
        this.logger.log('Default system prompt created successfully.');
      }
    } catch (error) {
      this.logger.error(`Error initializing default system prompt: ${error.message}`, error.stack);
    }
  }

  async getActiveSystemPrompt(): Promise<SystemPromptResponseDto> {
    const activePrompt = await this.systemPromptRepository.findOne({ 
      where: { IsActive: true },
      order: { UpdatedAt: 'DESC' }
    });

    if (!activePrompt) {
      this.logger.warn('No active system prompt found');
      throw new NotFoundException('No active system prompt found');
    }

    return this.mapEntityToDto(activePrompt);
  }

  async updateSystemPrompt(updateDto: UpdateSystemPromptDto, adminId: string): Promise<SystemPromptResponseDto> {
    this.logger.log(`Updating system prompt by admin ${adminId}`);

    // Deactivate all existing prompts if the new one should be active
    if (updateDto.IsActive !== false) {
      await this.systemPromptRepository.update({}, { IsActive: false });
    }

    // Create a new system prompt entry
    const newPrompt = new SystemPromptEntity();
    newPrompt.Content = updateDto.Content;
    newPrompt.IsActive = updateDto.IsActive !== false; // Default to true if not specified
    newPrompt.UpdatedBy = adminId;

    const savedPrompt = await this.systemPromptRepository.save(newPrompt);
    this.logger.log(`System prompt updated successfully (ID: ${savedPrompt.Id})`);

    return this.mapEntityToDto(savedPrompt);
  }

  private mapEntityToDto(entity: SystemPromptEntity): SystemPromptResponseDto {
    return {
      Id: entity.Id,
      Content: entity.Content,
      IsActive: entity.IsActive,
      CreatedAt: entity.CreatedAt,
      UpdatedAt: entity.UpdatedAt,
      UpdatedBy: entity.UpdatedBy,
    };
  }
} 