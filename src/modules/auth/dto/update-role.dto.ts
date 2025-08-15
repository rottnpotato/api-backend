import { IsNotEmpty, IsString, IsIn } from 'class-validator';

export class UpdateRoleDto {
  @IsNotEmpty({ message: 'Role is required' })
  @IsString()
  @IsIn(['user', 'admin'], { message: 'Role must be either "user" or "admin"' })
  Role: string;
} 