import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Producer } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AuditLogService } from '../audit-log/audit-log.service';
import {
  InviteProducerDto,
  UpdateProducerDto,
  UpdateProducerProfileDto,
} from './dto/producer.dto';

const emptyToNull = (value: string | undefined) =>
  value === undefined ? undefined : value.trim() || null;

const PROFILE_FIELDS = [
  'contactName',
  'country',
  'city',
  'website',
  'about',
  'products',
  'materials',
  'minimumOrder',
  'leadTime',
  'monthlyCapacity',
  'certifications',
] as const;

@Injectable()
export class ProducersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly auditLog: AuditLogService,
  ) {}

  // ---- Staff (Admin → Producers) ----

  async findAllForStaff() {
    const [producers, signIns] = await Promise.all([
      this.prisma.producer.findMany({ orderBy: { createdAt: 'desc' } }),
      this.prisma.auditLog.groupBy({
        by: ['targetId'],
        where: { action: 'producer.signed_in_email' },
        _max: { createdAt: true },
      }),
    ]);
    const lastSignIn = new Map(
      signIns.map((g) => [g.targetId, g._max.createdAt]),
    );
    return producers.map((p) => ({
      ...p,
      lastSignInAt: lastSignIn.get(p.id) ?? null,
    }));
  }

  async invite(dto: InviteProducerDto, staffUserId: string) {
    const email = dto.email.trim().toLowerCase();
    const existing = await this.prisma.producer.findUnique({
      where: { email },
    });
    if (existing) {
      throw new ConflictException('A producer with this email already exists.');
    }
    const producer = await this.prisma.producer.create({
      data: {
        email,
        companyName: dto.companyName.trim(),
        contactName: emptyToNull(dto.contactName),
        country: emptyToNull(dto.country),
        status: 'ACTIVE',
        invitedById: staffUserId,
      },
    });
    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: 'producer.invited',
      targetType: 'Producer',
      targetId: producer.id,
      metadata: { email, companyName: producer.companyName },
    });
    return producer;
  }

  async updateByStaff(id: string, dto: UpdateProducerDto, staffUserId: string) {
    const before = await this.prisma.producer.findUnique({ where: { id } });
    if (!before) throw new NotFoundException('Producer not found');
    const updated = await this.prisma.producer.update({
      where: { id },
      data: { status: dto.status },
    });
    await this.auditLog.log({
      actorStaffUserId: staffUserId,
      action: 'producer.updated',
      targetType: 'Producer',
      targetId: id,
      metadata: {
        before: { status: before.status },
        after: { status: updated.status },
      },
    });
    return updated;
  }

  // ---- The producer's own portal ----

  async updateProfile(producer: Producer, dto: UpdateProducerProfileDto) {
    const data: Record<string, string | null | undefined> = {
      companyName: dto.companyName?.trim(),
    };
    for (const key of PROFILE_FIELDS) data[key] = emptyToNull(dto[key]);
    const updated = await this.prisma.producer.update({
      where: { id: producer.id },
      data,
    });
    await this.auditLog.log({
      action: 'producer.profile_updated',
      targetType: 'Producer',
      targetId: producer.id,
    });
    return updated;
  }
}
