import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { ProvidersService } from './providers.service.js';

const getProviderProfile = vi.hoisted(() => vi.fn());
const saveProviderProfile = vi.hoisted(() => vi.fn());
const transitionProviderProfile = vi.hoisted(() => vi.fn());

vi.mock('@blinkera/database/providers', () => ({
  getProviderProfile,
  saveProviderProfile,
  transitionProviderProfile
}));

describe('ProvidersService', () => {
  const database = {
    getDb: vi.fn(() => ({ mocked: true }))
  };
  let service: ProvidersService;

  beforeEach(() => {
    getProviderProfile.mockReset();
    saveProviderProfile.mockReset();
    transitionProviderProfile.mockReset();
    service = new ProvidersService(database as never);
  });

  it('rejects profile reads without an active organization', async () => {
    await expect(service.getProfileForActiveOrganization({
      userId: 'user-1',
      organizationId: null
    })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('maps a saved provider profile', async () => {
    getProviderProfile.mockResolvedValue({
      status: 'ok',
      role: 'owner',
      profile: {
        organizationId: 'org-p',
        status: 'listed',
        summary: 'We print export cartons for manufacturers across Greater Cairo.',
        serviceArea: 'Cairo',
        providerTypeSlug: 'manufacturer',
        legalName: 'Provider Co',
        websiteUrl: 'https://example.test',
        hqCountry: 'EG',
        hqCity: 'Cairo',
        yearEstablished: 2010,
        employeeBand: '11-50',
        verificationStatus: 'unverified',
        profileCompleteness: 80,
        updatedAt: new Date('2026-01-01T00:00:00.000Z')
      },
      providerTypeLabel: 'Manufacturer',
      categorySlugs: ['packaging-and-printing'],
      categories: [{ slug: 'packaging-and-printing', label: 'Packaging' }],
      capabilities: ['Carton printing']
    });

    await expect(service.getProfileForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-p'
    })).resolves.toMatchObject({
      status: 'ok',
      source: 'nest',
      profile: { status: 'listed', serviceArea: 'Cairo' },
      capabilities: ['Carton printing']
    });
  });

  it('saves a valid profile through Nest', async () => {
    saveProviderProfile.mockResolvedValue({
      status: 'saved',
      profileCompleteness: 72,
      verificationStatus: 'unverified'
    });

    await expect(service.saveProfileForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-p',
      body: {
        summary: 'We print export cartons for manufacturers across Greater Cairo.',
        serviceArea: 'Cairo',
        categorySlugs: ['packaging-and-printing'],
        capabilities: ['Carton printing']
      }
    })).resolves.toMatchObject({
      status: 'saved',
      source: 'nest',
      profileCompleteness: 72
    });
  });

  it('rejects invalid save payloads', async () => {
    await expect(service.saveProfileForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-p',
      body: { summary: 'short', serviceArea: 'Cairo', categorySlugs: [], capabilities: [] }
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('transitions directory status and returns delist counts', async () => {
    transitionProviderProfile.mockResolvedValue({
      status: 'updated',
      matchCount: 0,
      withdrawnProposalCount: 2,
      withdrawnMatchCount: 1
    });

    await expect(service.transitionProfileForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-p',
      body: { status: 'draft' }
    })).resolves.toMatchObject({
      status: 'updated',
      source: 'nest',
      nextStatus: 'draft',
      withdrawnProposalCount: 2,
      withdrawnMatchCount: 1
    });
  });

  it('maps incomplete listing to bad request', async () => {
    transitionProviderProfile.mockResolvedValue({ status: 'incomplete' });
    await expect(service.transitionProfileForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-p',
      body: { status: 'listed' }
    })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('maps missing profile on transition to not found', async () => {
    transitionProviderProfile.mockResolvedValue({ status: 'missing' });
    await expect(service.transitionProfileForActiveOrganization({
      userId: 'user-1',
      organizationId: 'org-p',
      body: { status: 'listed' }
    })).rejects.toBeInstanceOf(NotFoundException);
  });
});
