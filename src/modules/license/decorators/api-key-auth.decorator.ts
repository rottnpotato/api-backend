import { applyDecorators, SetMetadata, UseGuards } from '@nestjs/common';
import { ApiKeyAuthGuard } from '../guards/api-key-auth.guard';

export const API_KEY_SCOPE = 'api_key_scope';

export function ApiKeyAuth(...scopes: string[]) {
  return applyDecorators(
    SetMetadata(API_KEY_SCOPE, scopes),
    UseGuards(ApiKeyAuthGuard),
  );
}
