import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { StaffAuthGuard } from '../staff/guards/staff-auth.guard';
import { RolesGuard } from '../staff/guards/roles.guard';
import { Roles } from '../staff/decorators/roles.decorator';
import { ProducersService } from './producers.service';
import { ProducerAuthGuard } from './guards/producer-auth.guard';
import {
  InviteProducerDto,
  UpdateProducerDto,
  UpdateProducerProfileDto,
} from './dto/producer.dto';

// Admin → Producers. Content Manager, like Designers, for now (Super
// Administrator always passes); a dedicated DCC role comes with the shared
// DCC admin.
@Controller('producer-catalog')
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles('Content Manager')
export class ProducerCatalogController {
  constructor(private readonly producers: ProducersService) {}

  @Get()
  findAll() {
    return this.producers.findAllForStaff();
  }

  @Post()
  invite(@Body() dto: InviteProducerDto, @Req() req: Request) {
    return this.producers.invite(dto, req.staffUser!.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateProducerDto,
    @Req() req: Request,
  ) {
    return this.producers.updateByStaff(id, dto, req.staffUser!.id);
  }
}

// The Producer Portal itself — the signed-in producer's own profile. Not
// under /producer: that path is the web app's page.
@Controller('producer-portal')
@UseGuards(ProducerAuthGuard)
export class ProducerPortalController {
  constructor(private readonly producers: ProducersService) {}

  @Get('me')
  me(@Req() req: Request) {
    return req.producer;
  }

  @Patch('me')
  updateProfile(@Body() dto: UpdateProducerProfileDto, @Req() req: Request) {
    return this.producers.updateProfile(req.producer!, dto);
  }
}
