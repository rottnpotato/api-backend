import { Controller, Get, HttpCode, HttpStatus, Request } from '@nestjs/common';
import { ApiKeyAuth } from './decorators/api-key-auth.decorator';

@Controller('api-protected')
export class ApiKeyProtectedController {
  @Get()
  @ApiKeyAuth() // API key authentication
  @HttpCode(HttpStatus.OK)
  async protectedEndpoint(@Request() req): Promise<any> {
    // get API key  from request
    const apiKeyInfo = req.apiKeyInfo;

    return {
      Message: 'You have successfully accessed this protected endpoint',
      ApiKeyInfo: {
        Key: apiKeyInfo.Key,
        Status: apiKeyInfo.Status,
        ExpiryDate: apiKeyInfo.ExpiryDate,
        UsageLeft: apiKeyInfo.UsageLeft,
      },
    };
  }
}
