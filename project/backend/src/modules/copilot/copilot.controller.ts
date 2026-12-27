import { BadRequestException, Body, Controller, Get, HttpCode, Inject, Post, Query, Req, UseGuards } from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Request } from 'express';
import { requireJsonMutation } from '../../auth/auth.helpers';
import { AuthService } from '../../auth/auth.service';
import { CopilotService } from './copilot.service';

@Controller('copilot')
export class CopilotController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(CopilotService) private readonly copilot: CopilotService,
  ) {}

  @Get('suggestions')
  async suggestions(@Query('route') route: string | undefined, @Req() req: Request) {
    const actor = await this.auth.optionalActor(req);
    return this.copilot.getSuggestions(actor, typeof route === 'string' ? route : '');
  }

  @Post('chat')
  @HttpCode(200)
  @UseGuards(ThrottlerGuard)
  @Throttle({ default: { limit: 30, ttl: 60_000 } })
  async chat(@Body() body: unknown, @Req() req: Request) {
    requireJsonMutation(req);
    if (!body || typeof body !== 'object' || !('message' in body) || typeof body.message !== 'string') {
      throw new BadRequestException('Vui lòng nhập nội dung câu hỏi.');
    }
    const message = body.message.trim();
    if (!message.length || message.length > 600) {
      throw new BadRequestException('Câu hỏi cần từ 1 đến 600 ký tự.');
    }
    const currentRoute =
      'currentRoute' in body && typeof body.currentRoute === 'string' ? body.currentRoute.slice(0, 200) : '';
    const actor = await this.auth.optionalActor(req);
    return this.copilot.chat(actor, { message, currentRoute });
  }
}
