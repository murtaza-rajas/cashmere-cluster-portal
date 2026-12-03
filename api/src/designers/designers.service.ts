import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Designer } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { DesignsService, DesignImageSlot } from '../designs/designs.service';
import {
  ApplyDesignerDto,
  DesignerDesignDto,
  InviteDesignerDto,
  UpdateDesignerDto,
  UpdateDesignerProfileDto,
} from './dto/designer.dto';

// A designer may change a design only while it's theirs to work on — not
// while staff are reviewing it, and not once it's published.
const EDITABLE = ['DRAFT', 'CHANGES_REQUESTED'] as const;

const emptyToNull = (value: string | undefined) =>
  value === undefined ? undefined : value.trim() || null;

// Per IP, so the public form can't be used to flood the Admin with
// applications.
const MAX_APPLICATIONS_PER_IP_PER_HOUR = 5;

@Injectable()
export class DesignersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
    private readonly designs: DesignsService,
  ) {}

  // ---- Staff (Admin → Designers) ----

  async findAllForStaff() {
    const [designers, signIns] = await Promise.all([
      this.prisma.designer.findMany({
        orderBy: { createdAt: 'desc' },
        include: {
          designs: { select: { reviewStatus: true } },
        },
      }),
      this.prisma.auditLog.groupBy({
        by: ['targetId'],
        where: { action: 'designer.signed_in_email' },
        _max: { createdAt: true },
      }),
    ]);
    const lastSignIn = new Map(
      signIns.map((g) => [g.targetId, g._max.createdAt]),
    );
    return designers.map(({ designs, ...d }) => ({
      ...d,
      lastSignInAt: lastSignIn.get(d.id) ?? null,
      designCount: designs.length,
      submittedCount: designs.filter((x) => x.reviewStatus === 'SUBMITTED')
        .length,
      publishedCount: designs.filter((x) => x.reviewStatus === 'APPROVED')
        .length,
    }));
  }

  async invite(dto: InviteDesignerDto, staffUserId: string) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.designer.findUnique({
      where: { email },
    });
    if (existing) {
      throw new ConflictException('A designer with this email already exists.');
    }
    const designer = await this.prisma.designer.create({
      data: {
        email,
        name: dto.name.trim(),
        studioName: emptyToNull(dto.studioName),
        status: 'ACTIVE',
        invitedById: staffUserId,
      },
    });
    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: 'designer.invited',
      targetType: 'Designer',
      targetId: designer.id,
      metadata: { email },
    });
    return designer;
  }

  async updateByStaff(id: string, dto: UpdateDesignerDto, staffUserId: string) {
    const before = await this.findOrThrow(id);
    const updated = await this.prisma.designer.update({
      where: { id },
      data: {
        name: dto.name?.trim(),
        studioName: emptyToNull(dto.studioName),
        status: dto.status,
      },
    });
    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: 'designer.updated',
      targetType: 'Designer',
      targetId: id,
      metadata: {
        before: { name: before.name, status: before.status },
        after: { name: updated.name, status: updated.status },
      },
    });
    return updated;
  }

  // ---- Level 1: public application ----

  async apply(dto: ApplyDesignerDto, ipAddress: string | null) {
    const email = dto.email.trim().toLowerCase();
    if (ipAddress) {
      const recent = await this.prisma.auditLog.count({
        where: {
          action: 'designer.applied',
          createdAt: { gt: new Date(Date.now() - 60 * 60 * 1000) },
          metadata: { path: ['ip'], equals: ipAddress },
        },
      });
      if (recent >= MAX_APPLICATIONS_PER_IP_PER_HOUR) {
        throw new HttpException(
          'Too many applications from this connection. Please try again later.',
          HttpStatus.TOO_MANY_REQUESTS,
        );
      }
    }
    const existing = await this.prisma.designer.findUnique({
      where: { email },
    });
    if (existing) {
      throw new ConflictException(
        'An application with this email already exists. Sign in to the Designer Hub to see or update it.',
      );
    }
    const designer = await this.prisma.designer.create({
      data: {
        ...this.profileData(dto),
        email,
        name: dto.name.trim(),
        status: 'APPLIED',
      },
    });
    await this.auditLog.log({
      action: 'designer.applied',
      targetType: 'Designer',
      targetId: designer.id,
      metadata: { email, name: designer.name, ip: ipAddress },
    });
    return { email: designer.email, status: designer.status };
  }

  // ---- The designer's own Designer Hub ----

  updateProfile(designer: Designer, dto: UpdateDesignerProfileDto) {
    return this.prisma.designer.update({
      where: { id: designer.id },
      data: this.profileData(dto),
    });
  }

  private profileData(dto: UpdateDesignerProfileDto) {
    return {
      name: dto.name?.trim(),
      studioName: emptyToNull(dto.studioName),
      bio: emptyToNull(dto.bio),
      country: emptyToNull(dto.country),
      website: emptyToNull(dto.website),
      instagram: emptyToNull(dto.instagram),
      designFocus: emptyToNull(dto.designFocus),
    };
  }

  // The designer's designs, with Club members' feedback (votes, saves).
  async myDesigns(designerId: string) {
    const designs = await this.prisma.design.findMany({
      where: { designerId },
      orderBy: { createdAt: 'desc' },
      include: {
        _count: {
          select: {
            votes: true,
            favorites: true,
            feedback: { where: { hiddenAt: null } },
          },
        },
      },
    });
    return designs.map(({ _count, ...d }) => ({
      ...d,
      voteCount: _count.votes,
      favoriteCount: _count.favorites,
      feedbackCount: _count.feedback,
    }));
  }

  // Members' written feedback on one of the designer's own designs. GDPR:
  // only the text and date — no member name, email or id ever leaves here.
  async designFeedback(designerId: string, designId: string) {
    const design = await this.prisma.design.findFirst({
      where: { id: designId, designerId },
      select: { id: true },
    });
    if (!design) throw new NotFoundException('Design not found');
    return this.prisma.designFeedback.findMany({
      where: { designId, hiddenAt: null },
      orderBy: { createdAt: 'desc' },
      select: { id: true, body: true, createdAt: true },
    });
  }

  async createDesign(designer: Designer, dto: DesignerDesignDto) {
    const created = await this.prisma.design.create({
      data: {
        title: dto.title.trim(),
        description: emptyToNull(dto.description),
        tags: cleanTags(dto.tags),
        designerId: designer.id,
        reviewStatus: 'DRAFT',
        // Not visible in the Design Lab until staff approve it.
        active: false,
      },
    });
    await this.auditLog.log({
      action: 'design.created',
      targetType: 'Design',
      targetId: created.id,
      metadata: { title: created.title, designerId: designer.id },
    });
    return created;
  }

  async updateDesign(designer: Designer, id: string, dto: DesignerDesignDto) {
    await this.findEditable(designer, id);
    return this.prisma.design.update({
      where: { id },
      data: {
        title: dto.title.trim(),
        description: emptyToNull(dto.description),
        tags: cleanTags(dto.tags),
      },
    });
  }

  async deleteDesign(designer: Designer, id: string) {
    await this.findEditable(designer, id);
    return this.designs.remove(id, { designerId: designer.id });
  }

  async uploadImage(
    designer: Designer,
    id: string,
    slot: DesignImageSlot,
    file: Express.Multer.File,
  ) {
    await this.findEditable(designer, id);
    return this.designs.uploadImage(id, slot, file, {
      designerId: designer.id,
    });
  }

  async removeImage(designer: Designer, id: string, slot: DesignImageSlot) {
    await this.findEditable(designer, id);
    return this.designs.removeImage(id, slot, { designerId: designer.id });
  }

  // Sends the design to staff for review. A main (worn) image is required,
  // since that's what Club members see first.
  async submitDesign(designer: Designer, id: string) {
    const design = await this.findEditable(designer, id);
    if (!design.heroImageUrl) {
      throw new BadRequestException(
        'Add a main image before submitting the design.',
      );
    }
    const updated = await this.prisma.design.update({
      where: { id },
      data: { reviewStatus: 'SUBMITTED', submittedAt: new Date() },
    });
    await this.auditLog.log({
      action: 'design.submitted',
      targetType: 'Design',
      targetId: id,
      metadata: { title: design.title, designerId: designer.id },
    });
    return updated;
  }

  private async findEditable(designer: Designer, id: string) {
    const design = await this.prisma.design.findFirst({
      where: { id, designerId: designer.id },
    });
    if (!design) throw new NotFoundException('Design not found');
    if (!(EDITABLE as readonly string[]).includes(design.reviewStatus)) {
      throw new BadRequestException(
        design.reviewStatus === 'SUBMITTED'
          ? 'This design is being reviewed and can’t be changed right now.'
          : 'This design is published and can’t be changed. Contact the Club team for changes.',
      );
    }
    return design;
  }

  private async findOrThrow(id: string) {
    const designer = await this.prisma.designer.findUnique({ where: { id } });
    if (!designer) throw new NotFoundException('Designer not found');
    return designer;
  }
}

function cleanTags(tags: string[] | undefined): string[] {
  return [
    ...new Set((tags ?? []).map((t) => t.trim()).filter((t) => t.length > 0)),
  ];
}
