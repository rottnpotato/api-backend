import { IsNotEmpty, IsString, ValidateIf } from 'class-validator';

export class GoogleLoginDto {
  @IsString()
  @ValidateIf(o => !o.GoogleToken)  // Only validate IdToken if GoogleToken is not provided
  @IsNotEmpty({ message: 'Either IdToken or GoogleToken must be provided' })
  IdToken?: string;

  @IsString()
  @ValidateIf(o => !o.IdToken)  // Only validate GoogleToken if IdToken is not provided
  @IsNotEmpty({ message: 'Either IdToken or GoogleToken must be provided' })
  GoogleToken?: string;
} 