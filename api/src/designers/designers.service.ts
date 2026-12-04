import {
  BadRequestException,
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Designer, Prisma } from '@prisma/client';
import { promises as fs } from 'fs';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { DesignsService, DesignImageSlot } from '../designs/designs.service';
import {
  ApplyDesignerDto,
  DesignerDesignDto,
  InviteDesignerDto,
  PUBLIC_PROFILE_FIELDS,
  PublicProfileField,
  UpdateDesignerDto,
  UpdateDesignerProfileDto,
} from './dto/designer.dto';

// A designer may change a design only while it's theirs to work on — not
// while staff are reviewing it, and not once it's published.
const EDITABLE = ['DRAFT', 'CHANGES_REQUESTED'] as const;

const PHOTO_DIR = join(process.cwd(), 'uploads', 'designers');
const PHOTO_PREFIX = '/uploads/designers';
// Extension from the checked MIME type, never from the uploaded file name.
const PHOTO_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'image/gif': '.gif',
};

// What a public profile contains: the name always, plus only the details
// the designer chose. Never email or anything else.
export interface PublicProfile {
  name: string;
  photoUrl?: string;
  studioName?: string;
  bio?: string;
  country?: string;
  website?: string;
  instagram?: string;
  designFocus?: string;
}

function buildPublicProfile(d: Designer): PublicProfile {
  const chosen = new Set(d.publicFields as PublicProfileField[]);
  const profile: PublicProfile = { name: d.name };
  if (chosen.has('photo') && d.photoUrl) profile.photoUrl = d.photoUrl;
  for (const key of [
    'studioName',
    'bio',
    'country',
    'website',
    'instagram',
    'designFocus',
  ] as const) {
    const value = d[key];
    if (chosen.has(key) && value) profile[key] = value;
  }
  return profile;
}

// Postgres JSONB doesn't keep key order, so compare with sorted keys.
const canonical = (p: unknown) =>
  p && typeof p === 'object'
    ? JSON.stringify(Object.entries(p).sort(([a], [b]) => a.localeCompare(b)))
    : 'null';
const sameProfile = (a: unknown, b: unknown) => canonical(a) === canonical(b);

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

  // The signed-in designer, plus whether their profile has changes that
  // aren't yet submitted for the public profile.
  me(designer: Designer) {
    const current = buildPublicProfile(designer);
    const compareTo = designer.pendingProfile ?? designer.publicProfile;
    return {
      ...designer,
      publicPreview: current,
      hasUnsubmittedChanges: compareTo
        ? !sameProfile(current, compareTo)
        : false,
    };
  }

  async updateProfile(designer: Designer, dto: UpdateDesignerProfileDto) {
    const updated = await this.prisma.designer.update({
      where: { id: designer.id },
      data: {
        ...this.profileData(dto),
        publicFields: dto.publicFields
          ? PUBLIC_PROFILE_FIELDS.filter((f) => dto.publicFields!.includes(f))
          : undefined,
      },
    });
    return this.me(updated);
  }

  async uploadPhoto(designer: Designer, file: Express.Multer.File) {
    const ext = PHOTO_EXT[file.mimetype];
    if (!ext) throw new BadRequestException('Unsupported image type');
    await fs.mkdir(PHOTO_DIR, { recursive: true });
    const filename = `${designer.id}-${randomUUID()}${ext}`;
    await fs.writeFile(join(PHOTO_DIR, filename), file.buffer);
    const updated = await this.prisma.designer.update({
      where: { id: designer.id },
      data: { photoUrl: `${PHOTO_PREFIX}/${filename}` },
    });
    await this.deleteUnusedPhoto(designer.photoUrl, updated);
    return this.me(updated);
  }

  async removePhoto(designer: Designer) {
    const updated = await this.prisma.designer.update({
      where: { id: designer.id },
      data: { photoUrl: null },
    });
    await this.deleteUnusedPhoto(designer.photoUrl, updated);
    return this.me(updated);
  }

  // Sends the chosen details to DCC for approval. The live public profile
  // (if any) stays as it is until DCC approves this version.
  async submitProfile(designer: Designer) {
    const snapshot = buildPublicProfile(designer);
    if (
      !designer.pendingProfile &&
      designer.publicProfile &&
      sameProfile(snapshot, designer.publicProfile)
    ) {
      throw new BadRequestException(
        'Your public profile is already up to date. Change something first.',
      );
    }
    const previousPending = designer.pendingProfile as PublicProfile | null;
    const updated = await this.prisma.designer.update({
      where: { id: designer.id },
      data: {
        pendingProfile: snapshot as unknown as Prisma.InputJsonValue,
        profileReviewStatus: 'SUBMITTED',
        profileReviewNote: null,
        profileSubmittedAt: new Date(),
      },
    });
    await this.deleteUnusedPhoto(previousPending?.photoUrl, updated);
    await this.auditLog.log({
      action: 'designer.profile_submitted',
      targetType: 'Designer',
      targetId: designer.id,
      metadata: { designerId: designer.id },
    });
    return this.me(updated);
  }

  // The designer takes their public profile down (and withdraws anything
  // waiting for approval). Their private profile is kept.
  async withdrawPublicProfile(designer: Designer) {
    const updated = await this.prisma.designer.update({
      where: { id: designer.id },
      data: {
        publicProfile: Prisma.DbNull,
        publicProfileApprovedAt: null,
        pendingProfile: Prisma.DbNull,
        profileSubmittedAt: null,
        profileReviewStatus: 'NOT_SUBMITTED',
        profileReviewNote: null,
      },
    });
    for (const p of [designer.publicProfile, designer.pendingProfile]) {
      await this.deleteUnusedPhoto(
        (p as PublicProfile | null)?.photoUrl,
        updated,
      );
    }
    await this.auditLog.log({
      action: 'designer.profile_withdrawn',
      targetType: 'Designer',
      targetId: designer.id,
      metadata: { designerId: designer.id },
    });
    return this.me(updated);
  }

  // DCC Admin approves the submitted profile (it goes live) or sends it back
  // with a note (the live profile, if any, stays as it was).
  async reviewProfile(
    id: string,
    decision: 'APPROVE' | 'REQUEST_CHANGES',
    note: string | undefined,
    staffUserId: string,
  ) {
    const designer = await this.findOrThrow(id);
    if (
      designer.profileReviewStatus !== 'SUBMITTED' ||
      !designer.pendingProfile
    ) {
      throw new BadRequestException(
        'This designer has no profile waiting for approval.',
      );
    }
    const approve = decision === 'APPROVE';
    const previousPublic = designer.publicProfile as PublicProfile | null;
    const previousPending = designer.pendingProfile as unknown as PublicProfile;
    const updated = await this.prisma.designer.update({
      where: { id },
      data: approve
        ? {
            publicProfile: designer.pendingProfile,
            publicProfileApprovedAt: new Date(),
            pendingProfile: Prisma.DbNull,
            profileReviewStatus: 'APPROVED',
            profileReviewNote: note?.trim() || null,
          }
        : {
            pendingProfile: Prisma.DbNull,
            profileReviewStatus: 'CHANGES_REQUESTED',
            profileReviewNote: note?.trim() || null,
          },
    });
    await this.deleteUnusedPhoto(
      approve ? previousPublic?.photoUrl : previousPending.photoUrl,
      updated,
    );
    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: approve
        ? 'designer.profile_approved'
        : 'designer.profile_changes_requested',
      targetType: 'Designer',
      targetId: id,
      metadata: { designerId: id },
    });
    return updated;
  }

  // A photo file is kept while the working copy, the submitted version or
  // the live public profile still uses it.
  private async deleteUnusedPhoto(
    url: string | null | undefined,
    designer: Designer,
  ) {
    if (!url || !url.startsWith(`${PHOTO_PREFIX}/`)) return;
    const inUse = [
      designer.photoUrl,
      (designer.pendingProfile as PublicProfile | null)?.photoUrl,
      (designer.publicProfile as PublicProfile | null)?.photoUrl,
    ];
    if (inUse.includes(url)) return;
    const filename = url.slice(PHOTO_PREFIX.length + 1);
    if (filename.includes('/') || filename.includes('..')) return;
    await fs.unlink(join(PHOTO_DIR, filename)).catch(() => undefined);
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
