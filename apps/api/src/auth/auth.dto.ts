import {
  EmailChangedSchema,
  EmailCodeRegisterRequestSchema,
  EmailCodeRequestSchema,
  EmailCodeVerifyRequestSchema,
  EmailCodeVerifyResponseSchema,
  EmailTokenRequestSchema,
  ForgotPasswordRequestSchema,
  GoogleCallbackQuerySchema,
  GoogleStartQuerySchema,
  LoginRequestSchema,
  ProvidersResponseSchema,
  RefreshRequestSchema,
  RefreshResponseSchema,
  RegisterRequestSchema,
  ResetPasswordRequestSchema,
  UserResponseSchema,
} from '@yoyo/shared';
import { createZodDto } from 'nestjs-zod';

export class RegisterDto extends createZodDto(RegisterRequestSchema) {}
export class LoginDto extends createZodDto(LoginRequestSchema) {}
export class EmailTokenDto extends createZodDto(EmailTokenRequestSchema) {}
export class EmailChangedDto extends createZodDto(EmailChangedSchema) {}
export class RefreshDto extends createZodDto(RefreshRequestSchema) {}
export class ForgotPasswordDto extends createZodDto(ForgotPasswordRequestSchema) {}
export class ResetPasswordDto extends createZodDto(ResetPasswordRequestSchema) {}
export class ProvidersResponseDto extends createZodDto(ProvidersResponseSchema) {}
export class GoogleStartQueryDto extends createZodDto(GoogleStartQuerySchema) {}
export class GoogleCallbackQueryDto extends createZodDto(GoogleCallbackQuerySchema) {}
export class UserResponseDto extends createZodDto(UserResponseSchema) {}
export class RefreshResponseDto extends createZodDto(RefreshResponseSchema) {}
export class EmailCodeRequestDto extends createZodDto(EmailCodeRequestSchema) {}
export class EmailCodeVerifyRequestDto extends createZodDto(EmailCodeVerifyRequestSchema) {}
export class EmailCodeVerifyResponseDto extends createZodDto(EmailCodeVerifyResponseSchema) {}
export class EmailCodeRegisterRequestDto extends createZodDto(EmailCodeRegisterRequestSchema) {}
