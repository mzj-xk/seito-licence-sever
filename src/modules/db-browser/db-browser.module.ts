import { Module } from '@nestjs/common';
import { DbBrowserController } from './db-browser.controller.js';
import { DbBrowserService } from './db-browser.service.js';

@Module({
  controllers: [DbBrowserController],
  providers: [DbBrowserService],
})
export class DbBrowserModule {}
