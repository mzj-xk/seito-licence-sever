import { Module } from '@nestjs/common';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { MailService } from './mail.service.js';
import { SessionCutoffNotifier } from './session-cutoff.notifier.js';
import { SessionCutoffTask } from './session-cutoff.task.js';
import { SessionEvents } from './session-events.js';

@Module({
  controllers: [AuthController],
  providers: [
    AuthService,
    MailService,
    SessionEvents,
    SessionCutoffTask,
    SessionCutoffNotifier,
  ],
  exports: [SessionEvents],
})
export class AuthModule {}
