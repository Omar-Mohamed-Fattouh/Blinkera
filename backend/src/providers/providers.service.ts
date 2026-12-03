import {
  BadRequestException,
  ForbiddenException,
  Inject,
  Injectable,
  NotFoundException
} from '@nestjs/common';
import { providerProfileInputSchema, providerProfileTransitionSchema } from '@blinkera/contracts/projects';
import {
  getProviderProfile,
  saveProviderProfile,
  transitionProviderProfile
} from '@blinkera/database/providers';
import { DatabaseService } from '../database/database.service.js';

@Injectable()
export class ProvidersService {
  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  async getProfileForActiveOrganization(input: {
    userId: string;
    organizationId: string | null | undefined;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const result = await getProviderProfile(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot read a provider profile.');
    }

    if (result.status === 'missing') {
      return {
        status: 'missing' as const,
        source: 'nest' as const,
        organizationId: input.organizationId,
        role: result.role,
        profile: null
      };
    }

    const { profile } = result;
    return {
      status: 'ok' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      role: result.role,
      profile: {
        organizationId: profile.organizationId,
        status: profile.status,
        summary: profile.summary,
        serviceArea: profile.serviceArea,
        providerTypeSlug: profile.providerTypeSlug,
        legalName: profile.legalName,
        websiteUrl: profile.websiteUrl,
        hqCountry: profile.hqCountry,
        hqCity: profile.hqCity,
        yearEstablished: profile.yearEstablished,
        employeeBand: profile.employeeBand,
        verificationStatus: profile.verificationStatus,
        profileCompleteness: profile.profileCompleteness,
        updatedAt: profile.updatedAt.toISOString()
      },
      providerTypeLabel: result.providerTypeLabel,
      categorySlugs: result.categorySlugs,
      categories: result.categories,
      capabilities: result.capabilities
    };
  }

  async saveProfileForActiveOrganization(input: {
    userId: string;
    organizationId: string | null | undefined;
    body: unknown;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const parsed = providerProfileInputSchema.safeParse(input.body);
    if (!parsed.success) {
      throw new BadRequestException(parsed.error.issues[0]?.message ?? 'Invalid provider profile.');
    }

    const result = await saveProviderProfile(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      summary: parsed.data.summary,
      serviceArea: parsed.data.serviceArea,
      categorySlugs: parsed.data.categorySlugs,
      capabilities: parsed.data.capabilities,
      providerTypeSlug: parsed.data.providerTypeSlug || null,
      legalName: parsed.data.legalName,
      websiteUrl: parsed.data.websiteUrl,
      hqCountry: parsed.data.hqCountry,
      hqCity: parsed.data.hqCity,
      yearEstablished: parsed.data.yearEstablished ?? null,
      employeeBand: parsed.data.employeeBand || '',
      onboardingStep: 'services'
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot update the provider profile.');
    }
    if (result.status === 'invalid') {
      throw new BadRequestException('Provider categories or type are invalid.');
    }

    return {
      status: 'saved' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      profileCompleteness: result.profileCompleteness
    };
  }

  async transitionProfileForActiveOrganization(input: {
    userId: string;
    organizationId: string | null | undefined;
    body: unknown;
  }) {
    if (!input.organizationId) {
      throw new ForbiddenException('Select an active provider organization first.');
    }

    const parsed = providerProfileTransitionSchema.safeParse(input.body);
    if (!parsed.success) {
      throw new BadRequestException('Choose a valid directory status.');
    }

    const result = await transitionProviderProfile(this.database.getDb(), {
      userId: input.userId,
      organizationId: input.organizationId,
      nextStatus: parsed.data.status
    });

    if (result.status === 'forbidden') {
      throw new ForbiddenException('This organization cannot change directory status.');
    }
    if (result.status === 'missing') {
      throw new NotFoundException('Provider profile not found.');
    }
    if (result.status === 'incomplete') {
      throw new BadRequestException('Save a complete profile before listing it.');
    }
    if (result.status === 'invalid_transition') {
      throw new BadRequestException('That directory change is not available.');
    }

    return {
      status: 'updated' as const,
      source: 'nest' as const,
      organizationId: input.organizationId,
      nextStatus: parsed.data.status,
      matchCount: result.matchCount,
      withdrawnProposalCount: result.withdrawnProposalCount ?? 0,
      withdrawnMatchCount: result.withdrawnMatchCount ?? 0
    };
  }
}
