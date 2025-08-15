import {
  Controller,
  Get,
  Post,
  Body,
  UseGuards,
  Request,
  HttpCode,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../../auth/guards/roles.guard';
import { Roles } from '../../auth/decorators/roles.decorator';
import { SystemPromptService } from '../services/system-prompt.service';
import { 
  UpdateSystemPromptDto, 
  SystemPromptResponseDto 
} from '../dto/system-prompt.dto';

@Controller('api/system-prompts')
export class SystemPromptController {
  private readonly logger = new Logger(SystemPromptController.name);

  constructor(private readonly systemPromptService: SystemPromptService) {}

  @Get('active')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async getActiveSystemPrompt(): Promise<SystemPromptResponseDto> {
    this.logger.log('Admin retrieving active system prompt');
    return this.systemPromptService.getActiveSystemPrompt();
  }

  @Post('admin/update')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async updateSystemPrompt(
    @Body() updateDto: UpdateSystemPromptDto,
    @Request() req,
  ): Promise<SystemPromptResponseDto> {
    const adminId = req.user.userId;
    this.logger.log(`Admin ${adminId} updating system prompt`);
    return this.systemPromptService.updateSystemPrompt(updateDto, adminId);
  }
} 