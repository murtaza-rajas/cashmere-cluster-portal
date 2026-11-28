import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request } from 'express';
import { StaffAuthGuard } from '../staff/guards/staff-auth.guard';
import { RolesGuard } from '../staff/guards/roles.guard';
import { Roles } from '../staff/decorators/roles.decorator';
import { imageOnlyFileFilter } from '../common/image-upload.util';
import { DesignImageSlot } from '../designs/designs.service';
import { DesignersService } from './designers.service';
import { DesignerAuthGuard } from './guards/designer-auth.guard';
import {
  DesignerDesignDto,
  InviteDesignerDto,
  UpdateDesignerDto,
  UpdateDesignerProfileDto,
} from './dto/designer.dto';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;
const VALID_SLOTS: DesignImageSlot[] = ['hero', 'swatch', 'sketch'];

function parseSlot(value: string): DesignImageSlot {
  if (!VALID_SLOTS.includes(value as DesignImageSlot)) {
    throw new BadRequestException(`Unknown image slot: ${value}`);
  }
  return value as DesignImageSlot;
}

// Admin → Designers. Content Manager runs the Design Lab, so it also
// manages designers (Super Administrator always passes).
@Controller('designer-catalog')
@UseGuards(StaffAuthGuard, RolesGuard)
@Roles('Content Manager')
export class DesignerCatalogController {
  constructor(private readonly designers: DesignersService) {}

  @Get()
  findAll() {
    return this.designers.findAllForStaff();
  }

  @Post()
  invite(@Body() dto: InviteDesignerDto, @Req() req: Request) {
    return this.designers.invite(dto, req.staffUser!.id);
  }

  @Patch(':id')
  update(
    @Param('id') id: string,
    @Body() dto: UpdateDesignerDto,
    @Req() req: Request,
  ) {
    return this.designers.updateByStaff(id, dto, req.staffUser!.id);
  }
}

// The Designer Hub itself — everything here is the signed-in designer's own
// profile and designs. Not under /designer: that path is the web app's page.
@Controller('designer-portal')
@UseGuards(DesignerAuthGuard)
export class DesignerPortalController {
  constructor(private readonly designers: DesignersService) {}

  @Get('me')
  me(@Req() req: Request) {
    return req.designer;
  }

  @Patch('me')
  updateProfile(@Body() dto: UpdateDesignerProfileDto, @Req() req: Request) {
    return this.designers.updateProfile(req.designer!, dto);
  }

  @Get('designs')
  myDesigns(@Req() req: Request) {
    return this.designers.myDesigns(req.designer!.id);
  }

  @Post('designs')
  createDesign(@Body() dto: DesignerDesignDto, @Req() req: Request) {
    return this.designers.createDesign(req.designer!, dto);
  }

  @Patch('designs/:id')
  updateDesign(
    @Param('id') id: string,
    @Body() dto: DesignerDesignDto,
    @Req() req: Request,
  ) {
    return this.designers.updateDesign(req.designer!, id, dto);
  }

  @Delete('designs/:id')
  deleteDesign(@Param('id') id: string, @Req() req: Request) {
    return this.designers.deleteDesign(req.designer!, id);
  }

  @Post('designs/:id/submit')
  submit(@Param('id') id: string, @Req() req: Request) {
    return this.designers.submitDesign(req.designer!, id);
  }

  @Post('designs/:id/image/:slot')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: imageOnlyFileFilter,
    }),
  )
  uploadImage(
    @Param('id') id: string,
    @Param('slot') slot: string,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.designers.uploadImage(req.designer!, id, parseSlot(slot), file);
  }

  @Delete('designs/:id/image/:slot')
  removeImage(
    @Param('id') id: string,
    @Param('slot') slot: string,
    @Req() req: Request,
  ) {
    return this.designers.removeImage(req.designer!, id, parseSlot(slot));
  }
}
