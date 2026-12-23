import { screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import en from '../../../messages/en.json';
import { fakeApi, meRoute, testUser } from '@/test/fake-api';
import { renderWithSession } from '@/test/render';
import { DataExportLink } from './DataExportLink';

describe('DataExportLink', () => {
  it('offers all my data as one JSON download (GDPR access and portability)', () => {
    const { client } = fakeApi({ ...meRoute(testUser()) });
    renderWithSession(<DataExportLink />, { client });
    const link = screen.getByRole('link', { name: en.settings.security.data.download });
    expect(link).toHaveAttribute('href', '/api/v1/me/export');
    expect(link).toHaveAttribute('download');
  });
});
