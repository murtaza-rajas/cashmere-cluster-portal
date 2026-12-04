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
import { clientIp } from '../common/client-ip';
import { DesignerAuthGuard } from './guards/designer-auth.guard';
import { DesignerApprovedGuard } from './guards/designer-approved.guard';
import {
  ApplyDesignerDto,
  DesignerDesignDto,
  InviteDesignerDto,
  ReviewDesignerProfileDto,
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

  // Approve a designer's submitted public profile, or send it back.
  @Post(':id/profile-review')
  reviewProfile(
    @Param('id') id: string,
    @Body() dto: ReviewDesignerProfileDto,
    @Req() req: Request,
  ) {
    return this.designers.reviewProfile(
      id,
      dto.decision,
      dto.note,
      req.staffUser!.id,
    );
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
    return this.designers.me(req.designer!);
  }

  @Patch('me')
  updateProfile(@Body() dto: UpdateDesignerProfileDto, @Req() req: Request) {
    return this.designers.updateProfile(req.designer!, dto);
  }

  // Profile photo — part of the profile at every level.
  @Post('me/photo')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: imageOnlyFileFilter,
    }),
  )
  uploadPhoto(@UploadedFile() file: Express.Multer.File, @Req() req: Request) {
    if (!file) throw new BadRequestException('No file uploaded');
    return this.designers.uploadPhoto(req.designer!, file);
  }

  @Delete('me/photo')
  removePhoto(@Req() req: Request) {
    return this.designers.removePhoto(req.designer!);
  }

  // Public profile: approved designers only (Level 2).
  @Post('me/public-profile/submit')
  @UseGuards(DesignerApprovedGuard)
  submitProfile(@Req() req: Request) {
    return this.designers.submitProfile(req.designer!);
  }

  // Taking it down is always allowed.
  @Delete('me/public-profile')
  withdrawProfile(@Req() req: Request) {
    return this.designers.withdrawPublicProfile(req.designer!);
  }

  @Get('designs')
  @UseGuards(DesignerApprovedGuard)
  myDesigns(@Req() req: Request) {
    return this.designers.myDesigns(req.designer!.id);
  }

  @Get('designs/:id/feedback')
  @UseGuards(DesignerApprovedGuard)
  designFeedback(@Param('id') id: string, @Req() req: Request) {
    return this.designers.designFeedback(req.designer!.id, id);
  }

  @Post('designs')
  @UseGuards(DesignerApprovedGuard)
  createDesign(@Body() dto: DesignerDesignDto, @Req() req: Request) {
    return this.designers.createDesign(req.designer!, dto);
  }

  @Patch('designs/:id')
  @UseGuards(DesignerApprovedGuard)
  updateDesign(
    @Param('id') id: string,
    @Body() dto: DesignerDesignDto,
    @Req() req: Request,
  ) {
    return this.designers.updateDesign(req.designer!, id, dto);
  }

  @Delete('designs/:id')
  @UseGuards(DesignerApprovedGuard)
  deleteDesign(@Param('id') id: string, @Req() req: Request) {
    return this.designers.deleteDesign(req.designer!, id);
  }

  @Post('designs/:id/submit')
  @UseGuards(DesignerApprovedGuard)
  submit(@Param('id') id: string, @Req() req: Request) {
    return this.designers.submitDesign(req.designer!, id);
  }

  @Post('designs/:id/image/:slot')
  @UseGuards(DesignerApprovedGuard)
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
  @UseGuards(DesignerApprovedGuard)
  removeImage(
    @Param('id') id: string,
    @Param('slot') slot: string,
    @Req() req: Request,
  ) {
    return this.designers.removeImage(req.designer!, id, parseSlot(slot));
  }
}

// Level 1: the public application form. No session — after applying, the
// designer signs in with their email to follow and update the application.
@Controller('designer-application')
export class DesignerApplicationController {
  constructor(private readonly designers: DesignersService) {}

  @Post()
  apply(@Body() dto: ApplyDesignerDto, @Req() req: Request) {
    return this.designers.apply(dto, clientIp(req));
  }
}
