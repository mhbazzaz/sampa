import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { EventWorkerService } from 'src/event-processing/services/event-worker.service';
import { HealthService } from './health.service';

@ApiTags('Health')
@Controller('health')
export class HealthController {
  constructor(
    private readonly healthService: HealthService,
    private readonly eventWorkerService: EventWorkerService,
  ) {}

  @ApiOperation({ summary: 'Health check endpoint' })
  @Get()
  async check() {
    return this.healthService.check();
  }

  @ApiOperation({ summary: 'Readiness check endpoint' })
  @Get('ready')
  async ready() {
    return this.healthService.readiness();
  }

  @ApiOperation({ summary: 'Liveness check endpoint' })
  @Get('live')
  async live() {
    return this.healthService.liveness();
  }

  @ApiOperation({ summary: 'Worker metrics endpoint' })
  @Get('metrics')
  async metrics() {
    return {
      worker: this.eventWorkerService.getMetrics(),
      timestamp: new Date().toISOString(),
    };
  }
}
