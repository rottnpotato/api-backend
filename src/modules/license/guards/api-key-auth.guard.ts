import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { ApiKeyService } from '../api-key.service';

@Injectable()
export class ApiKeyAuthGuard implements CanActivate {
  constructor(private readonly apiKeyService: ApiKeyService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest();
    const apiKey = this.extractApiKey(request);

    if (!apiKey) {
      throw new UnauthorizedException('API key is missing');
    }

    const validationResult = await this.apiKeyService.validateApiKey(apiKey);

    if (!validationResult.IsValid) {
      throw new UnauthorizedException(validationResult.Message);
    }

    // Increment API key usage
    await this.apiKeyService.incrementUsage(apiKey);

    // Attach validated API key info to request for further use
    request.apiKeyInfo = validationResult;

    return true;
  }

  private extractApiKey(request: any): string | undefined {
    // First try to get from Authorization header
    const authHeader = request.headers.authorization;
    if (authHeader && authHeader.startsWith('ApiKey ')) {
      return authHeader.substring(7); // Remove 'ApiKey ' prefix
    }

    // Then try to get from x-api-key header
    if (request.headers['x-api-key']) {
      return request.headers['x-api-key'];
    }

    // Finally try to get from query parameter
    if (request.query.apiKey) {
      return request.query.apiKey;
    }

    return undefined;
  }
}
