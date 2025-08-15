import {
  Controller,
  Get,
  Post,
  Body,
  Patch,
  Param,
  Delete,
  UseGuards,
  HttpCode,
  HttpStatus,
  Query,
  Request,
  ForbiddenException,
} from '@nestjs/common';
import { ApiKeyService } from './api-key.service';
import {
  CreateApiKeyDto,
  UpdateApiKeyDto,
  ApiKeyResponseDto,
  ApiKeyValidationResponseDto,
} from './dto/api-key.dto';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { Roles } from '../auth/decorators/roles.decorator';

@Controller('api/keys')
export class ApiKeyController {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  @Post()
  // Temporarily commented out for testing
  // @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.CREATED)
  async create(
    @Body() createApiKeyDto: CreateApiKeyDto,
    @Request() req,
  ): Promise<ApiKeyResponseDto> {
    
    // If userId is not provided in the DTO, use the authenticated user's ID
    // if (!createApiKeyDto.UserId && req.user) { 
    //   createApiKeyDto.UserId = req.user.userId;
    // }

    // For testing, make sure a UserId is provided in the DTO
    if (!createApiKeyDto.UserId) {
      createApiKeyDto.UserId = req.user.userId; // Fixed test user ID
    }

    return this.apiKeyService.create(createApiKeyDto);
  }

  @Get()
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async findAll(
    @Query('userId') userId: string,
    @Request() req,
  ): Promise<ApiKeyResponseDto[]> {
    // If userId query param is provided and user is admin, get all keys for that user
    // Otherwise, get all keys for the authenticated user
    const queryUserId = userId ? +userId : undefined;

    // Check if user is admin and trying to get keys for another user
    const isAdmin = req.user && req.user.role === 'admin';

    if (queryUserId && queryUserId !== req.user.userId && !isAdmin) {
      return []; // Return empty array if not authorized to see other users' keys
    }

    return this.apiKeyService.findAll(queryUserId || req.user.userId);
  }

  @Get('admin')
  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('admin')
  @HttpCode(HttpStatus.OK)
  async findAllAdmin(): Promise<ApiKeyResponseDto[]> {
    return this.apiKeyService.findAll();
  }

  @Get(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async findOne(
    @Param('id') id: string,
    @Request() req,
  ): Promise<ApiKeyResponseDto> {
    const apiKey = await this.apiKeyService.findOne(+id);

    // Check if user is admin or the owner of the API key
    const isAdmin = req.user && req.user.role === 'admin';
    const isOwner = apiKey.UserId === req.user.userId;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to access this API key',
      );
    }

    return apiKey;
  }

  @Post('validate')
  @HttpCode(HttpStatus.OK)
  async validate(
    @Body('key') key: string,
  ): Promise<ApiKeyValidationResponseDto> {
    return this.apiKeyService.validateApiKey(key);
  }

  @Patch(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async update(
    @Param('id') id: string,
    @Body() updateApiKeyDto: UpdateApiKeyDto,
    @Request() req,
  ): Promise<ApiKeyResponseDto> {
    const apiKey = await this.apiKeyService.findOne(+id);

    // Check if user is admin or the owner of the API key
    const isAdmin = req.user && req.user.role === 'admin';
    const isOwner = apiKey.UserId === req.user.userId;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to update this API key',
      );
    }

    return this.apiKeyService.update(+id, updateApiKeyDto);
  }

  @Post(':id/regenerate')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.OK)
  async regenerate(
    @Param('id') id: string,
    @Request() req,
  ): Promise<ApiKeyResponseDto> {
    const apiKey = await this.apiKeyService.findOne(+id);

    // Check if user is admin or the owner of the API key
    const isAdmin = req.user && req.user.role === 'admin';
    const isOwner = apiKey.UserId === req.user.userId;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to regenerate this API key',
      );
    }

    return this.apiKeyService.regenerate(+id);
  }

  @Delete(':id')
  @UseGuards(JwtAuthGuard)
  @HttpCode(HttpStatus.NO_CONTENT)
  async revoke(@Param('id') id: string, @Request() req): Promise<void> {
    const apiKey = await this.apiKeyService.findOne(+id);

    // Check if user is admin or the owner of the API key
    const isAdmin = req.user && req.user.role === 'admin';
    const isOwner = apiKey.UserId === req.user.userId;

    if (!isAdmin && !isOwner) {
      throw new ForbiddenException(
        'You do not have permission to revoke this API key',
      );
    }

    return this.apiKeyService.revoke(+id);
  }
}
