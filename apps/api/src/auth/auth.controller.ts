import { Body, Controller, Param, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { AuthService } from './auth.service.js';
import { LoginDto } from './login.dto.js';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('schools/:schoolSlug/login')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  login(@Param('schoolSlug') schoolSlug: string, @Body() dto: LoginDto) {
    return this.authService.login(schoolSlug, dto);
  }
}
