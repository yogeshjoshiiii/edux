import { Module } from '@nestjs/common';
import nodemailer from 'nodemailer';
import {
  EMAIL_TRANSPORT_FACTORY,
  EmailService,
} from './email.service.js';

@Module({
  providers: [
    EmailService,
    {
      provide: EMAIL_TRANSPORT_FACTORY,
      useValue: (smtpUrl: string) => nodemailer.createTransport(smtpUrl),
    },
  ],
  exports: [EmailService],
})
export class EmailModule {}
