import { type AdminEditListingRequest } from '@yoyo/shared';
import { Inject, Injectable } from '@nestjs/common';
import {
  ADMIN_LISTINGS_PAGE_SIZE,
  DEFAULT_LOCALE,
  isLocale,
  type AdminListing,
  type ListingStatus,
  type LocalizedText,
  type PublicUser,
} from '@yoyo/shared';
import { CategoriesService } from '../categories/categories.service';
import { keepKnownAttributes } from '../categories/ensure-categories';
import { CLOCK, type Clock } from '../clock/clock';
import { AppError } from '../common/app-error';
import { ENV, type Env } from '../config/env';
import type { Prisma, User } from '../generated/prisma/client';
import { serializeListing, type ListingWithRelations } from '../listings/listing.serializer';
import { invalidStatus, ListingsService } from '../listings/listings.service';
import { MailService } from '../mail/mail.service';
import { NotificationsService, wantsEmail } from '../notifications/notifications.service';
import { PrismaService } from '../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';

/** `https://site` + `/lv` (no prefix for English) + path, the site's URL scheme. */
export function sitePath(origin: string, locale: string, path: string): string {
  const prefix = isLocale(locale) && locale !== DEFAULT_LOCALE ? `/${locale}` : '';
  return `${origin}${prefix}${path}`;
}

@Injectable()
export class ModerationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly listings: ListingsService,
    private readonly categories: CategoriesService,
    private readonly mail: MailService,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
    @Inject(CLOCK) private readonly clock: Clock,
    @Inject(ENV) private readonly env: Pick<Env, 'WEB_ORIGIN'>,
  ) {}

  /**
   * Listings in `status` (published by default: there is no review queue since 2026-12-18), the
   * earliest sent first. With `category` (a
   * category key, such as `other`), the listings filed there, in any status but draft and archived
   * unless `status` names one: the «Other» queue, whose listings moderation moves to better categories.
   */
  async queue(
    status?: ListingStatus,
    page = 1,
    category?: string,
  ): Promise<{ items: AdminListing[]; total: number }> {
    const where: Prisma.ListingWhereInput =
      category === undefined
        ? { status: status ?? 'PUBLISHED' }
        : {
            category: { slug: category },
            status: status ?? { in: ['PENDING_REVIEW', 'PUBLISHED', 'HIDDEN', 'REJECTED'] },
          };
    const [rows, total] = await Promise.all([
      this.prisma.listing.findMany({
        where,
        include: { photos: true, unavailability: true, owner: true },
        orderBy: [{ submittedAt: { sort: 'asc', nulls: 'last' } }, { createdAt: 'asc' }, { id: 'asc' }],
        skip: (page - 1) * ADMIN_LISTINGS_PAGE_SIZE,
        take: ADMIN_LISTINGS_PAGE_SIZE,
      }),
      this.prisma.listing.count({ where }),
    ]);
    return { items: rows.map((row) => this.toAdmin(row, row.owner)), total };
  }

  /**
   * Files a listing under another category (owner's decision 2026-11-06: mostly out of «Other»). Its
   * status stays; attribute values
   * the new category does not know are dropped; the owner is emailed in their language. Only an active
   * category without subcategories takes it; not one's own listing; `version` is the one looked at.
   */
  /**
   * An administrator fixes a listing's words or prices (owner, 2026-11-16). It stays in its status; the
   * change is in the audit log with before and after, and the owner hears about it in the bell.
   */
  async edit(id: string, admin: PublicUser, input: AdminEditListingRequest): Promise<AdminListing> {
    const listing = await this.prisma.listing.findUnique({ where: { id }, include: { owner: true } });
    if (!listing) throw new AppError('NOT_FOUND', 404, 'Listing not found');
    if (listing.ownerId === admin.id)
      throw new AppError('AUTH_FORBIDDEN', 403, 'Another administrator handles your own listings');
    if (listing.status === 'ARCHIVED') throw invalidStatus(listing.status);
    if (input.version !== listing.version) throw this.listings.stale(listing.version);
    const { version, ...changes } = input;
    const edited = await this.prisma.listing.updateMany({
      where: { id, version },
      data: { ...changes, version: { increment: 1 } },
    });
    if (edited.count === 0) throw this.listings.stale(listing.version + 1);
    const before = Object.fromEntries(
      Object.keys(changes).map((key) => [key, listing[key as keyof typeof changes]]),
    );
    await this.audit.record(admin, {
      action: 'LISTING_EDITED',
      targetType: 'LISTING',
      targetId: id,
      summary: changes.title ?? listing.title ?? '',
      before,
      after: changes,
    });
    if (listing.owner.deletedAt === null) {
      await this.notifications.notify([listing.owner.id], {
        kind: 'LISTING',
        event: 'EDITED',
        listingId: id,
        title: changes.title ?? listing.title,
      });
    }
    const fresh = await this.prisma.listing.findUniqueOrThrow({
      where: { id },
      include: { photos: true, unavailability: true, owner: true },
    });
    return this.toAdmin(fresh, fresh.owner);
  }

  async moveCategory(
    id: string,
    admin: PublicUser,
    categoryId: string,
    version: number,
  ): Promise<AdminListing> {
    const listing = await this.prisma.listing.findUnique({ where: { id }, include: { owner: true } });
    if (!listing) throw new AppError('NOT_FOUND', 404, 'Listing not found');
    if (listing.ownerId === admin.id)
      throw new AppError('AUTH_FORBIDDEN', 403, 'Another administrator handles your own listings');
    if (listing.status === 'ARCHIVED') throw invalidStatus(listing.status);
    if (version !== listing.version) throw this.listings.stale(listing.version);
    const target = await this.categories.forListing(categoryId);
    if (!target || !target.leaf)
      throw new AppError('VALIDATION_FAILED', 400, undefined, {
        categoryId: 'Choose a category without subcategories',
      });
    if (target.id === listing.categoryId)
      throw new AppError('VALIDATION_FAILED', 400, undefined, { categoryId: 'Already in this category' });

    const moved = await this.prisma.listing.updateMany({
      where: { id, version },
      data: {
        categoryId: target.id,
        attributes: keepKnownAttributes(listing.attributes, target.attributes),
        version: { increment: 1 },
      },
    });
    if (moved.count === 0) throw this.listings.stale(listing.version + 1);
    const category = await this.prisma.category.findUniqueOrThrow({
      where: { id: target.id },
      select: { names: true },
    });
    await this.audit.record(admin, {
      action: 'LISTING_MOVED',
      targetType: 'LISTING',
      targetId: listing.id,
      summary: listing.title ?? '',
      before: { categoryId: listing.categoryId },
      after: { categoryId: target.id },
    });
    if (listing.owner.deletedAt === null) {
      await this.notifications.notify([listing.owner.id], {
        kind: 'LISTING',
        event: 'MOVED',
        listingId: listing.id,
        title: listing.title,
      });
    }
    if (listing.owner.deletedAt === null && wantsEmail(listing.owner, 'LISTINGS')) {
      void this.mail.sendListingMoved(listing.owner, {
        title: listing.title ?? '',
        category: category.names as LocalizedText,
        link: sitePath(
          this.env.WEB_ORIGIN,
          listing.owner.locale,
          `/listings/${listing.id}/edit?step=attributes`,
        ),
      });
    }
    const fresh = await this.prisma.listing.findUniqueOrThrow({
      where: { id },
      include: { photos: true, unavailability: true, owner: true },
    });
    return this.toAdmin(fresh, fresh.owner);
  }

  private toAdmin(listing: ListingWithRelations, owner: User): AdminListing {
    return {
      ...serializeListing(listing, 'admin', this.listings.urlFor),
      owner: { id: owner.id, name: owner.name, email: owner.email },
    };
  }
}
