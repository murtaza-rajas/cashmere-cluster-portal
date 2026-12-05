import {
  BadRequestException,
  Body,
  Controller,
  Delete,
  ForbiddenException,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { memoryStorage } from 'multer';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { StaffAuthGuard } from '../staff/guards/staff-auth.guard';
import { RolesGuard } from '../staff/guards/roles.guard';
import { Roles } from '../staff/decorators/roles.decorator';
import { MembersService } from './members.service';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { GrantMembershipDto } from './dto/grant-membership.dto';
import { DataSubjectRequestsService } from '../data-subject-requests/data-subject-requests.service';
import { CreateRequestDto } from '../data-subject-requests/dto/create-request.dto';
import { DataSubjectRequestType } from '@prisma/client';
import { WishlistService } from '../wishlist/wishlist.service';
import { AddWishlistItemDto } from '../wishlist/dto/add-wishlist-item.dto';
import { BenefitsService } from '../benefits/benefits.service';
import { SiteImagesService } from '../site-images/site-images.service';
import { EventsService } from '../events/events.service';
import { CareGuidesService } from '../care-guides/care-guides.service';
import { DesignsService } from '../designs/designs.service';
import { MongoliaService } from '../mongolia/mongolia.service';
import { StoriesService } from '../stories/stories.service';
import { ExclusiveCollectionsService } from '../exclusive-collections/exclusive-collections.service';
import { HomepageUpdatesService } from '../homepage-updates/homepage-updates.service';
import { getScopedRegion } from '../staff/region-scope.util';
import { imageOnlyFileFilter } from '../common/image-upload.util';
import { CreateDesignFeedbackDto } from '../designs/dto/design-feedback.dto';
import { SubmitMongoliaPhotoDto } from '../mongolia/dto/submit-mongolia-photo.dto';
import { Member, BenefitType } from '@prisma/client';

const MAX_FILE_SIZE_BYTES = 5 * 1024 * 1024;

@Controller('members')
export class MembersController {
  constructor(
    private readonly members: MembersService,
    private readonly dataSubjectRequests: DataSubjectRequestsService,
    private readonly wishlist: WishlistService,
    private readonly benefits: BenefitsService,
    private readonly siteImages: SiteImagesService,
    private readonly events: EventsService,
    private readonly careGuides: CareGuidesService,
    private readonly designs: DesignsService,
    private readonly mongolia: MongoliaService,
    private readonly stories: StoriesService,
    private readonly homepageUpdates: HomepageUpdatesService,
    private readonly exclusiveCollections: ExclusiveCollectionsService,
  ) {}

  // What the frontend calls on load to check login state — 401 if no/invalid
  // session cookie, otherwise the current member. JwtStrategy.validate() already
  // returns the Member row, which passport attaches to req.user by default.
  @UseGuards(JwtAuthGuard)
  @Get('me')
  me(@Req() req: Request) {
    return req.user;
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/orders')
  orders(@Req() req: Request) {
    return this.members.findOrdersForMember((req.user as Member).id);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/collection')
  collection(@Req() req: Request) {
    return this.members.findCollectionForMember((req.user as Member).id);
  }

  // Self-service profile edit (client requirement, 2026-10-03) — phoneNumber/
  // countryOfResidence/gender only, never the Shopify-synced identity fields
  // (name/email), which stay read-only here same as always.
  @UseGuards(JwtAuthGuard)
  @Patch('me/profile')
  updateProfile(@Body() dto: UpdateProfileDto, @Req() req: Request) {
    return this.members.updateProfile((req.user as Member).id, dto);
  }

  // Self-service GDPR requests — see DataSubjectRequestsService.createFromMember
  // for why only ACCESS/DELETION can be created this way (EXPORT stays
  // staff/webhook-only).
  @UseGuards(JwtAuthGuard)
  @Get('me/data-requests')
  dataRequests(@Req() req: Request) {
    return this.dataSubjectRequests.findForMember((req.user as Member).id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/data-requests')
  createDataRequest(@Body() dto: CreateRequestDto, @Req() req: Request) {
    return this.dataSubjectRequests.createFromMember(
      (req.user as Member).id,
      dto.type === 'DELETION'
        ? DataSubjectRequestType.DELETION
        : DataSubjectRequestType.ACCESS,
    );
  }

  // Self-service Wishlist — see WishlistService for the (memberId, shopifyProductId)
  // idempotency behavior. This POST is what the eventual CashmereHouse.com "Add to
  // Wishlist" integration would call once its own auth design is resolved (see
  // PROJECT_TRACKER.md Section 3c) — not fabricated, just built ahead of that piece.
  @UseGuards(JwtAuthGuard)
  @Get('me/wishlist')
  getWishlist(@Req() req: Request) {
    return this.wishlist.findForMember((req.user as Member).id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/wishlist')
  addWishlistItem(@Req() req: Request, @Body() dto: AddWishlistItemDto) {
    return this.wishlist.addItem((req.user as Member).id, dto);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('me/wishlist/:id')
  removeWishlistItem(@Req() req: Request, @Param('id') id: string) {
    return this.wishlist.removeItem((req.user as Member).id, id);
  }

  // My Benefits / Member Offers — real, staff-curated content (see BenefitsService),
  // replacing what used to be hardcoded copy on both pages. Filtered to the
  // member's own tier and active rows only.
  @UseGuards(JwtAuthGuard)
  @Get('me/benefits')
  myBenefits(@Req() req: Request) {
    const member = req.user as Member;
    return this.benefits.findForMember(
      member.membershipTier,
      member.region,
      BenefitType.BENEFIT,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/offers')
  myOffers(@Req() req: Request) {
    const member = req.user as Member;
    return this.benefits.findForMember(
      member.membershipTier,
      member.region,
      BenefitType.OFFER,
    );
  }

  // Tier-specific hero photos (see SiteImagesService) — a map of slot name to
  // URL for just the slots staff have configured for this member's tier. The
  // frontend falls back to its bundled static default for any slot missing here.
  @UseGuards(JwtAuthGuard)
  @Get('me/site-images')
  mySiteImages(@Req() req: Request) {
    return this.siteImages.findForMember((req.user as Member).membershipTier);
  }

  // Invitations & Events — real, staff-curated events (see EventsService),
  // replacing the two hardcoded dummy events. Filtered to the member's own
  // tier and active rows only.
  @UseGuards(JwtAuthGuard)
  @Get('me/events')
  myEvents(@Req() req: Request) {
    const member = req.user as Member;
    return this.events.findForMember(member.membershipTier, member.region);
  }

  // Exclusive Collections — real, staff-curated collection pitches (see
  // ExclusiveCollectionsService), replacing the honest "coming soon"
  // placeholder (re-scoped 2026-10-07 from "sync real Shopify data" to
  // staff-authored content with a real photo, per the client). No region
  // filter — international-only, no Mongolia equivalent.
  @UseGuards(JwtAuthGuard)
  @Get('me/exclusive-collections')
  myExclusiveCollections(@Req() req: Request) {
    return this.exclusiveCollections.findForMember(
      (req.user as Member).membershipTier,
    );
  }

  // Stories & Knowledge — real, staff-curated content (see StoriesService),
  // replacing the honest "coming soon" placeholder at /news. No region
  // filter (unlike Events/Benefits) — this is the international
  // storiesKnowledge area; Mongolia's own Stories & News is separate.
  @UseGuards(JwtAuthGuard)
  @Get('me/stories')
  myStories(@Req() req: Request) {
    return this.stories.findForMember((req.user as Member).membershipTier);
  }

  // Homepage "Latest News & Updates" curation (client email 2026-09-22) —
  // replaces the dashboard's previous static placeholder text.
  // The "CLC Update" banner for this member's homepage, or null.
  @UseGuards(JwtAuthGuard)
  @Get('me/homepage-update')
  myHomepageUpdate(@Req() req: Request) {
    return this.homepageUpdates.findCurrentForMember(
      (req.user as Member).membershipTier,
    );
  }

  // Every story this member can see or unlock by upgrading — locked ones as
  // teaser only (StoriesService.findPreviewsForMember).
  @UseGuards(JwtAuthGuard)
  @Get('me/stories/previews')
  myStoryPreviews(@Req() req: Request) {
    return this.stories.findPreviewsForMember(
      (req.user as Member).membershipTier,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('me/stories/featured')
  myFeaturedStories(@Req() req: Request) {
    return this.stories.findFeaturedForMember(
      (req.user as Member).membershipTier,
    );
  }

  // Care & Repair guide bodies — not tier-scoped (unlike the above), since
  // the page's existing preview/full split is already handled at the page
  // level via lib/access.ts, not per-guide.
  @UseGuards(JwtAuthGuard)
  @Get('me/care-guides')
  myCareGuides(@Req() req: Request) {
    return this.careGuides.findAllForMember(
      (req.user as Member).membershipTier,
    );
  }

  // Founders' Design Lab — international-only, tier-gated to Founding (full:
  // view/save/vote) and Annual (preview: view/save only). The service itself
  // enforces the real gate (returns [] / throws 403), matching this
  // project's "must be blocked even via direct URL" rule — this controller
  // doesn't duplicate that logic, just passes the member's real tier through.
  @UseGuards(JwtAuthGuard)
  @Get('me/designs')
  myDesigns(@Req() req: Request) {
    const member = req.user as Member;
    return this.designs.findForMember(member.id, member.membershipTier);
  }

  // A designer's DCC-approved public profile and their designs.
  @UseGuards(JwtAuthGuard)
  @Get('me/designers/:id')
  designerProfile(@Param('id') id: string, @Req() req: Request) {
    const member = req.user as Member;
    return this.designs.findPublicDesigner(
      id,
      member.id,
      member.membershipTier,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/designs/:id/favorite')
  favoriteDesign(@Param('id') id: string, @Req() req: Request) {
    const member = req.user as Member;
    return this.designs.addFavorite(id, member.id, member.membershipTier);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('me/designs/:id/favorite')
  unfavoriteDesign(@Param('id') id: string, @Req() req: Request) {
    return this.designs.removeFavorite(id, (req.user as Member).id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('me/designs/:id/vote')
  voteDesign(@Param('id') id: string, @Req() req: Request) {
    const member = req.user as Member;
    return this.designs.addVote(id, member.id, member.membershipTier);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('me/designs/:id/vote')
  unvoteDesign(@Param('id') id: string, @Req() req: Request) {
    return this.designs.removeVote(id, (req.user as Member).id);
  }

  // Written feedback (Founding only) — visible to the designer without the
  // member's name, and to DCC Admin. The member can delete their own.
  @UseGuards(JwtAuthGuard)
  @Post('me/designs/:id/feedback')
  giveDesignFeedback(
    @Param('id') id: string,
    @Body() dto: CreateDesignFeedbackDto,
    @Req() req: Request,
  ) {
    const member = req.user as Member;
    return this.designs.addFeedback(
      id,
      member.id,
      member.membershipTier,
      dto.body,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Delete('me/designs/:id/feedback/:feedbackId')
  deleteDesignFeedback(
    @Param('id') id: string,
    @Param('feedbackId') feedbackId: string,
    @Req() req: Request,
  ) {
    return this.designs.removeOwnFeedback(
      id,
      feedbackId,
      (req.user as Member).id,
    );
  }

  // Cashmere Lovers Club Mongolia — real region gate, not just hidden UI:
  // a non-Mongolia member hitting this directly gets a real 403, same
  // "must be blocked even via direct URL" discipline as every other
  // tier/region-gated route in this app.
  @UseGuards(JwtAuthGuard)
  @Get('me/mongolia/stories')
  myMongoliaStories(@Req() req: Request) {
    const member = req.user as Member;
    if (member.region !== 'MONGOLIA') {
      throw new ForbiddenException(
        'Cashmere Lovers Club Mongolia is only available to Mongolia members',
      );
    }
    return this.mongolia.findStoriesForMember(member.membershipTier);
  }

  // Same region gate as myMongoliaStories, second Mongolia content type.
  @UseGuards(JwtAuthGuard)
  @Get('me/mongolia/producers')
  myMongoliaProducers(@Req() req: Request) {
    const member = req.user as Member;
    if (member.region !== 'MONGOLIA') {
      throw new ForbiddenException(
        'Cashmere Lovers Club Mongolia is only available to Mongolia members',
      );
    }
    return this.mongolia.findProducersForMember(
      member.id,
      member.membershipTier,
    );
  }

  // "Your voice" — voting on producers, Mongolia Founding-only (enforced in
  // MongoliaService.addProducerVote, not just here) — same region gate as
  // every other Mongolia route above.
  @UseGuards(JwtAuthGuard)
  @Post('me/mongolia/producers/:id/vote')
  voteMongoliaProducer(@Param('id') id: string, @Req() req: Request) {
    const member = req.user as Member;
    if (member.region !== 'MONGOLIA') {
      throw new ForbiddenException(
        'Cashmere Lovers Club Mongolia is only available to Mongolia members',
      );
    }
    return this.mongolia.addProducerVote(id, member.id, member.membershipTier);
  }

  @UseGuards(JwtAuthGuard)
  @Delete('me/mongolia/producers/:id/vote')
  unvoteMongoliaProducer(@Param('id') id: string, @Req() req: Request) {
    const member = req.user as Member;
    if (member.region !== 'MONGOLIA') {
      throw new ForbiddenException(
        'Cashmere Lovers Club Mongolia is only available to Mongolia members',
      );
    }
    return this.mongolia.removeProducerVote(id, member.id);
  }

  // Photo Archive — the real, published archive (approved only, split by
  // foundingOnly same as Stories/Producers). Same region gate as every
  // other Mongolia route.
  @UseGuards(JwtAuthGuard)
  @Get('me/mongolia/photos')
  myMongoliaPhotos(@Req() req: Request) {
    const member = req.user as Member;
    if (member.region !== 'MONGOLIA') {
      throw new ForbiddenException(
        'Cashmere Lovers Club Mongolia is only available to Mongolia members',
      );
    }
    return this.mongolia.findApprovedPhotosForMember(member.membershipTier);
  }

  // A member's own submissions, any status, so they can see something
  // they sent in is still pending (or was rejected) rather than it just
  // silently never appearing.
  @UseGuards(JwtAuthGuard)
  @Get('me/mongolia/photos/mine')
  myMongoliaPhotoSubmissions(@Req() req: Request) {
    const member = req.user as Member;
    if (member.region !== 'MONGOLIA') {
      throw new ForbiddenException(
        'Cashmere Lovers Club Mongolia is only available to Mongolia members',
      );
    }
    return this.mongolia.findMySubmissions(member.id);
  }

  // Submitting is Founding-only, enforced in MongoliaService.submitPhoto —
  // real 403 for Mongolia Newsletter, not just a hidden upload button.
  @UseGuards(JwtAuthGuard)
  @Post('me/mongolia/photos')
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MAX_FILE_SIZE_BYTES },
      fileFilter: imageOnlyFileFilter,
    }),
  )
  async submitMongoliaPhoto(
    @Body() dto: SubmitMongoliaPhotoDto,
    @UploadedFile() file: Express.Multer.File,
    @Req() req: Request,
  ) {
    const member = req.user as Member;
    if (member.region !== 'MONGOLIA') {
      throw new ForbiddenException(
        'Cashmere Lovers Club Mongolia is only available to Mongolia members',
      );
    }
    if (!file) {
      throw new BadRequestException('No file uploaded');
    }
    return this.mongolia.submitPhoto(
      dto,
      file,
      member.id,
      member.membershipTier,
    );
  }

  // Members & Users admin (Milestone 5) — staff-facing directory/search.
  // Declared after every /members/me/* route above: both routes below share the
  // same path shape as those (/members/<segment>), and Nest/Express resolve
  // ambiguous routes in registration order, so the literal "me" routes must stay
  // registered first or a request for /members/me would incorrectly match
  // memberDetail's :id param instead.
  // Mongolia Editor (2026-09-11) also reaches these two routes, confined to
  // Mongolia-region members only (see region-scope.util.ts) — same backend,
  // same admin logic as Club Manager/Member Support, just narrower.
  @UseGuards(StaffAuthGuard, RolesGuard)
  @Roles('Club Manager', 'Member Support', 'Mongolia Editor')
  @Get()
  findAllMembers(
    @Query('search') search: string | undefined,
    @Req() req: Request,
  ) {
    return this.members.findAllForStaff(
      search,
      getScopedRegion(req.staffUser!.roles, ['Club Manager', 'Member Support']),
    );
  }

  // Add a member by hand, or change an existing member's level (pilot
  // customers, 2026-10-17). Club Manager only — it grants paid access.
  @UseGuards(StaffAuthGuard, RolesGuard)
  @Roles('Club Manager')
  @Post()
  grantMembership(@Body() dto: GrantMembershipDto, @Req() req: Request) {
    return this.members.grantMembership(dto, req.staffUser!.id);
  }

  // Combined read-only snapshot (profile + orders + collection + wishlist) so
  // Member Support can look someone up in one call instead of four.
  @UseGuards(StaffAuthGuard, RolesGuard)
  @Roles('Club Manager', 'Member Support', 'Mongolia Editor')
  @Get(':id')
  async memberDetail(@Param('id') id: string, @Req() req: Request) {
    const member = await this.members.findByIdForStaff(
      id,
      getScopedRegion(req.staffUser!.roles, ['Club Manager', 'Member Support']),
    );
    const [orders, collection, wishlistItems, designFeedback] =
      await Promise.all([
        this.members.findOrdersForMember(id),
        this.members.findCollectionForMember(id),
        this.wishlist.findForMember(id),
        // Part of the member's data for access requests (GDPR).
        this.designs.findFeedbackForMember(id),
      ]);
    return {
      member,
      orders,
      collection,
      wishlist: wishlistItems,
      designFeedback,
    };
  }
}
