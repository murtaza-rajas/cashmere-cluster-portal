import {
  BadRequestException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { promises as fs } from 'fs';
import { join, extname } from 'path';
import { randomUUID } from 'crypto';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import { MembershipTier, DesignStatus } from '@prisma/client';
import { CreateDesignDto } from './dto/create-design.dto';
import { UpdateDesignDto } from './dto/update-design.dto';

const UPLOAD_DIR = join(process.cwd(), 'uploads', 'designs');
const PUBLIC_PREFIX = '/uploads/designs';

export type DesignImageSlot = 'hero' | 'swatch' | 'sketch';

// Who changed a design: staff (Admin) or the designer (Designer Hub).
export type DesignActor = { staffUserId: string } | { designerId: string };

function actorFields(actor: DesignActor) {
  return 'staffUserId' in actor
    ? { actorStaffUserId: actor.staffUserId, metadata: {} }
    : {
        actorStaffUserId: undefined,
        metadata: { designerId: actor.designerId },
      };
}
const IMAGE_FIELD: Record<
  DesignImageSlot,
  'heroImageUrl' | 'swatchImageUrl' | 'sketchImageUrl'
> = {
  hero: 'heroImageUrl',
  swatch: 'swatchImageUrl',
  sketch: 'sketchImageUrl',
};

// Design Lab tier access, confirmed directly from the three real tier-
// homepage mockups (see schema.prisma's comment on the Design model) — kept
// here, not in web/lib/access.ts, since these gates must hold even if a
// request bypasses the frontend entirely.
function canView(tier: MembershipTier): boolean {
  // SIX_MONTH added 2026-10-07 — same Design Lab access as ANNUAL (preview:
  // view/save, no vote — see canVote below), per schema.prisma's
  // MembershipTier comment.
  return tier === 'FOUNDING' || tier === 'ANNUAL' || tier === 'SIX_MONTH';
}
// Client email 2026-09-17, exact words: voting/saving stays open through
// CURRENT and SELECTED_FOR_DEVELOPMENT ("this will allow us to continue
// measuring member interest while the design is being developed"), and
// "once the design moves to Coming to Production, the voting stage can be
// closed" — so voting closes for every tier, not just non-Founding, once a
// design reaches SELECTED_FOR_PRODUCTION (or is archived to PAST_ROUND).
// Saving/favoriting is never gated by status, only by canView's tier check.
const VOTABLE_STATUSES: DesignStatus[] = [
  DesignStatus.CURRENT,
  DesignStatus.SELECTED_FOR_DEVELOPMENT,
];
// Written feedback follows the same Founding-only rule as voting (client
// approval 2026-12-03: "Give Feedback" for Founding Members), but stays open
// for every status: comments on a design in production are still useful to
// the designer.
function canGiveFeedback(tier: MembershipTier): boolean {
  return tier === 'FOUNDING';
}
// Per member, across all designs — enough for genuine use, stops floods.
const MAX_FEEDBACK_PER_DAY = 10;

function canVote(tier: MembershipTier, status: DesignStatus): boolean {
  return tier === 'FOUNDING' && VOTABLE_STATUSES.includes(status);
}

@Injectable()
export class DesignsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  findAllForStaff() {
    return this.prisma.design.findMany({
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        designer: { select: { id: true, name: true, studioName: true } },
        _count: { select: { feedback: true } },
      },
    });
  }

  // DCC Admin view: every comment on a design, with the member who wrote it
  // (Admin only, never shown to the designer).
  findFeedbackForStaff(designId: string) {
    return this.prisma.designFeedback.findMany({
      where: { designId },
      orderBy: { createdAt: 'desc' },
      include: {
        member: {
          select: { id: true, firstName: true, lastName: true, email: true },
        },
      },
    });
  }

  async setFeedbackHidden(id: string, hidden: boolean, staffUserId: string) {
    const existing = await this.findFeedbackOrThrow(id);
    const updated = await this.prisma.designFeedback.update({
      where: { id },
      data: { hiddenAt: hidden ? (existing.hiddenAt ?? new Date()) : null },
    });
    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: hidden ? 'design_feedback.hidden' : 'design_feedback.shown',
      targetType: 'DesignFeedback',
      targetId: id,
      metadata: { designId: existing.designId },
    });
    return updated;
  }

  async removeFeedbackByStaff(id: string, staffUserId: string) {
    const existing = await this.findFeedbackOrThrow(id);
    await this.prisma.designFeedback.delete({ where: { id } });
    // The text itself is not copied into the audit log (it is the member's
    // personal data and must disappear with it).
    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: 'design_feedback.deleted',
      targetType: 'DesignFeedback',
      targetId: id,
      metadata: { designId: existing.designId },
    });
    return { id };
  }

  // Everything one member has written — shown in Members & Users so staff
  // can answer the member's access request.
  findFeedbackForMember(memberId: string) {
    return this.prisma.designFeedback.findMany({
      where: { memberId },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        body: true,
        hiddenAt: true,
        createdAt: true,
        design: { select: { id: true, title: true } },
      },
    });
  }

  private async findFeedbackOrThrow(id: string) {
    const existing = await this.prisma.designFeedback.findUnique({
      where: { id },
    });
    if (!existing) throw new NotFoundException('Feedback not found');
    return existing;
  }

  // Staff review of a designer's submitted design. Approving publishes it to
  // the CLC Design Lab under the designer's name; asking for changes sends
  // it back to the designer with a note.
  async review(
    id: string,
    decision: 'APPROVE' | 'REQUEST_CHANGES',
    note: string | undefined,
    staffUserId: string,
  ) {
    const existing = await this.prisma.design.findUnique({
      where: { id },
      include: { designer: true },
    });
    if (!existing) throw new NotFoundException('Design not found');
    if (!existing.designer || existing.reviewStatus !== 'SUBMITTED') {
      throw new BadRequestException(
        'Only designs a designer has submitted for review can be reviewed.',
      );
    }

    const approve = decision === 'APPROVE';
    const updated = await this.prisma.design.update({
      where: { id },
      data: approve
        ? {
            reviewStatus: 'APPROVED',
            reviewNote: note?.trim() || null,
            active: true,
            designerName:
              existing.designer.studioName || existing.designer.name,
          }
        : {
            reviewStatus: 'CHANGES_REQUESTED',
            reviewNote: note?.trim() || null,
            active: false,
          },
    });

    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: approve ? 'design.approved' : 'design.changes_requested',
      targetType: 'Design',
      targetId: id,
      metadata: { title: existing.title, designerId: existing.designer.id },
    });
    return updated;
  }

  async create(dto: CreateDesignDto, staffUserId: string) {
    const created = await this.prisma.design.create({
      data: {
        title: dto.title,
        description: dto.description,
        round: dto.round,
        status: dto.status,
        tags: dto.tags ?? [],
        designerName: dto.designerName,
        sortOrder: dto.sortOrder ?? 0,
        active: dto.active ?? true,
        createdById: staffUserId,
      },
    });

    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: 'design.created',
      targetType: 'Design',
      targetId: created.id,
      metadata: { title: created.title },
    });

    return created;
  }

  async update(id: string, dto: UpdateDesignDto, staffUserId: string) {
    const existing = await this.findOrThrow(id);

    const updated = await this.prisma.design.update({
      where: { id },
      data: {
        title: dto.title,
        description: dto.description,
        round: dto.round,
        status: dto.status,
        tags: dto.tags,
        designerName: dto.designerName,
        sortOrder: dto.sortOrder,
        active: dto.active,
      },
    });

    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: 'design.updated',
      targetType: 'Design',
      targetId: updated.id,
      metadata: { before: existing, after: updated },
    });

    return updated;
  }

  async remove(id: string, actor: DesignActor) {
    const existing = await this.findOrThrow(id);

    await this.prisma.design.delete({ where: { id } });
    for (const url of [
      existing.heroImageUrl,
      existing.swatchImageUrl,
      existing.sketchImageUrl,
    ]) {
      if (url) await this.deletePhysicalFile(url);
    }

    const who = actorFields(actor);
    await this.auditLog.log({
      actorStaffUserId: who.actorStaffUserId,
      action: 'design.deleted',
      targetType: 'Design',
      targetId: id,
      metadata: { title: existing.title, ...who.metadata },
    });

    return { id };
  }

  // Same write-new-then-delete-old ordering as Event/SiteImage — a failure
  // partway through never leaves the DB pointing at a deleted file.
  async uploadImage(
    id: string,
    slot: DesignImageSlot,
    file: Express.Multer.File,
    actor: DesignActor,
  ) {
    const existing = await this.findOrThrow(id);
    const field = IMAGE_FIELD[slot];
    const previousUrl = existing[field];

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const filename = `${id}-${slot}-${randomUUID()}${extname(file.originalname)}`;
    await fs.writeFile(join(UPLOAD_DIR, filename), file.buffer);
    const url = `${PUBLIC_PREFIX}/${filename}`;

    const updated = await this.prisma.design.update({
      where: { id },
      data: { [field]: url },
    });

    if (previousUrl) {
      await this.deletePhysicalFile(previousUrl);
    }

    const who = actorFields(actor);
    await this.auditLog.log({
      actorStaffUserId: who.actorStaffUserId,
      action: previousUrl ? 'design.image_replaced' : 'design.image_uploaded',
      targetType: 'Design',
      targetId: id,
      metadata: { slot, ...who.metadata },
    });

    return updated;
  }

  async removeImage(id: string, slot: DesignImageSlot, actor: DesignActor) {
    const existing = await this.findOrThrow(id);
    const field = IMAGE_FIELD[slot];
    const url = existing[field];
    if (!url) return existing;

    const updated = await this.prisma.design.update({
      where: { id },
      data: { [field]: null },
    });
    await this.deletePhysicalFile(url);

    const who = actorFields(actor);
    await this.auditLog.log({
      actorStaffUserId: who.actorStaffUserId,
      action: 'design.image_removed',
      targetType: 'Design',
      targetId: id,
      metadata: { slot, ...who.metadata },
    });

    return updated;
  }

  // Member-facing: every active design (all statuses — the member portal
  // splits Current/Selected for Production/Past Rounds/Your Favourites as
  // tabs over one fetched list, matching the mockup's own tab structure,
  // rather than four separate endpoints), with real favorite/vote counts and
  // whether *this* member has favorited/voted each one. Returns an empty
  // list for a tier with no access — the controller is what actually blocks
  // the request; this stays a pure query.
  async findForMember(memberId: string, tier: MembershipTier) {
    if (!canView(tier)) {
      return [];
    }

    const designs = await this.prisma.design.findMany({
      // Designer Hub designs appear only once staff have approved them.
      where: { active: true, reviewStatus: 'APPROVED' },
      orderBy: [{ sortOrder: 'asc' }, { createdAt: 'desc' }],
      include: {
        _count: { select: { favorites: true, votes: true } },
        favorites: { where: { memberId }, select: { id: true } },
        votes: { where: { memberId }, select: { id: true } },
        // Only to link to the designer's public profile, if approved.
        designer: { select: { id: true, status: true, publicProfile: true } },
        // Only the member's own feedback — never anyone else's.
        feedback: {
          where: { memberId },
          orderBy: { createdAt: 'desc' },
          select: { id: true, body: true, createdAt: true },
        },
      },
    });

    return designs.map((d) => ({
      id: d.id,
      title: d.title,
      description: d.description,
      round: d.round,
      status: d.status,
      tags: d.tags,
      designerName: d.designerName,
      heroImageUrl: d.heroImageUrl,
      swatchImageUrl: d.swatchImageUrl,
      sketchImageUrl: d.sketchImageUrl,
      favoriteCount: d._count.favorites,
      voteCount: d._count.votes,
      isFavorited: d.favorites.length > 0,
      isVoted: d.votes.length > 0,
      canVote: canVote(tier, d.status),
      canGiveFeedback: canGiveFeedback(tier),
      myFeedback: d.feedback,
      // Set only when the designer has a DCC-approved public profile.
      designerProfileId:
        d.designer?.status === 'ACTIVE' && d.designer.publicProfile
          ? d.designer.id
          : null,
    }));
  }

  // A designer's public profile in the Design Lab: only the DCC-approved
  // snapshot (never the designer's private profile or email), plus their
  // designs in the Design Lab. Hidden if not approved or no longer active.
  async findPublicDesigner(
    designerId: string,
    memberId: string,
    tier: MembershipTier,
  ) {
    if (!canView(tier)) {
      throw new ForbiddenException(
        'Design Lab is not available on your membership level',
      );
    }
    const designer = await this.prisma.designer.findUnique({
      where: { id: designerId },
      select: { id: true, status: true, publicProfile: true },
    });
    if (!designer || designer.status !== 'ACTIVE' || !designer.publicProfile) {
      throw new NotFoundException('Designer not found');
    }
    const designs = (await this.findForMember(memberId, tier)).filter(
      (d) => d.designerProfileId === designer.id,
    );
    return { id: designer.id, profile: designer.publicProfile, designs };
  }

  async addFavorite(designId: string, memberId: string, tier: MembershipTier) {
    if (!canView(tier)) {
      throw new ForbiddenException(
        'Design Lab is not available on your membership level',
      );
    }
    await this.findOrThrow(designId);
    await this.prisma.designFavorite.upsert({
      where: { designId_memberId: { designId, memberId } },
      update: {},
      create: { designId, memberId },
    });
    return { designId, favorited: true };
  }

  async removeFavorite(designId: string, memberId: string) {
    await this.prisma.designFavorite.deleteMany({
      where: { designId, memberId },
    });
    return { designId, favorited: false };
  }

  async addVote(designId: string, memberId: string, tier: MembershipTier) {
    const design = await this.findOrThrow(designId);
    if (!canVote(tier, design.status)) {
      throw new ForbiddenException(
        design.status === DesignStatus.CURRENT ||
          design.status === DesignStatus.SELECTED_FOR_DEVELOPMENT
          ? 'Voting is available to Founding Members only'
          : 'Voting has closed for this design',
      );
    }
    await this.prisma.designVote.upsert({
      where: { designId_memberId: { designId, memberId } },
      update: {},
      create: { designId, memberId },
    });
    return { designId, voted: true };
  }

  // Same closed-round reasoning as addVote — a member shouldn't be able to
  // change their vote after voting has closed either, even though removing
  // one is less consequential than adding one. Tier isn't checked here
  // (unlike addVote): if a vote somehow exists, whoever cast it should
  // always be able to retract it while voting is still open, regardless of
  // how the tier rule might read for a fresh vote.
  async removeVote(designId: string, memberId: string) {
    const design = await this.findOrThrow(designId);
    if (
      design.status !== DesignStatus.CURRENT &&
      design.status !== DesignStatus.SELECTED_FOR_DEVELOPMENT
    ) {
      throw new ForbiddenException('Voting has closed for this design');
    }
    await this.prisma.designVote.deleteMany({ where: { designId, memberId } });
    return { designId, voted: false };
  }

  async addFeedback(
    designId: string,
    memberId: string,
    tier: MembershipTier,
    body: string,
  ) {
    if (!canGiveFeedback(tier)) {
      throw new ForbiddenException(
        'Giving feedback is available to Founding Members only',
      );
    }
    const design = await this.prisma.design.findUnique({
      where: { id: designId },
    });
    if (!design || !design.active || design.reviewStatus !== 'APPROVED') {
      throw new NotFoundException('Design not found');
    }
    const text = body.trim();
    if (text.length < 2) {
      throw new BadRequestException('Please write a little more.');
    }
    const recent = await this.prisma.designFeedback.count({
      where: {
        memberId,
        createdAt: { gte: new Date(Date.now() - 24 * 60 * 60 * 1000) },
      },
    });
    if (recent >= MAX_FEEDBACK_PER_DAY) {
      throw new HttpException(
        'You have sent a lot of feedback today. Please try again tomorrow.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    return this.prisma.designFeedback.create({
      data: { designId, memberId, body: text },
      select: { id: true, body: true, createdAt: true },
    });
  }

  // A member can always delete their own feedback (GDPR: deletion).
  async removeOwnFeedback(designId: string, id: string, memberId: string) {
    const { count } = await this.prisma.designFeedback.deleteMany({
      where: { id, designId, memberId },
    });
    if (count === 0) throw new NotFoundException('Feedback not found');
    return { id };
  }

  private async findOrThrow(id: string) {
    const existing = await this.prisma.design.findUnique({ where: { id } });
    if (!existing) {
      throw new NotFoundException('Design not found');
    }
    return existing;
  }

  private async deletePhysicalFile(url: string): Promise<void> {
    const relative = url.startsWith('/') ? url.slice(1) : url;
    await fs.unlink(join(process.cwd(), relative)).catch(() => undefined);
  }
}
