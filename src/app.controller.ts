import { Controller, Get } from '@nestjs/common';
import { Public } from './common/decorators/public.decorator.js';
import { AppService } from './app.service.js';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) {}

  /** Ruta pública: sirve como health check del despliegue. */
  @Public()
  @Get()
  getHello(): string {
    return this.appService.getHello();
  }
}
