import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { AuthStore } from './auth.store.js';

@Module({
  imports: [MailModule],
  controllers: [AuthController],
  providers: [AuthService, AuthStore],
  exports: [AuthService, AuthStore],
})
export class AuthModule {}
