'use client';

import { LISTING_LIMITS, type DatePeriod, type GeoPlace } from '@yoyo/shared';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState } from 'react';
import { Field } from '@/components/ui/Field';
import { INPUT_CLASS } from '@/components/ui/inputs';
import { useToast } from '@/components/ui/Toast';
import { useErrorText } from '@/lib/forms/error-text';
import { todayIn } from '@/lib/listings/calendar';
import { unwrap } from '@/lib/session/api-error';
import { useApiClient } from '@/lib/session/SessionProvider';
import { useBuilder } from '../BuilderContext';
import { AddressSearch } from './AddressSearch';
import { UnavailabilityCalendar } from './UnavailabilityCalendar';

const SAVE_DATES_AFTER_MS = 700;

/**
 * Step 5: the pick-up address and the unavailable days (owner, B2). No map: the city and district come
 * from the address found; only a part the address does not give shows as a field under it. The privacy
 * promise lives under the card preview and on the listing page.
 */
export function PlaceStep() {
  const t = useTranslations('builder.place');
  const tCalendar = useTranslations('builder.calendar');
  const client = useApiClient();
  const toast = useToast();
  const errorText = useErrorText();
  const { draft, errorFor, touch, readOnly } = useBuilder();
  const { values } = draft;
  const listing = draft.listing;
  const hasPoint = values.lat !== null && values.lng !== null;
  /** The parts the address did not give, typed by hand; kept open while typing. */
  const [missing, setMissing] = useState(() => ({
    city: hasPoint && !values.city.trim(),
    district: hasPoint && !values.district.trim(),
  }));
  const [announcement, setAnnouncement] = useState('');
  const [periods, setPeriods] = useState<DatePeriod[]>(listing?.unavailability ?? []);
  const datesTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const today = todayIn(listing?.timeZone ?? 'Europe/Riga');

  /** The date save still waiting, so leaving the step sends it at once instead of dropping it. */
  const pendingSave = useRef<(() => Promise<void>) | null>(null);
  useEffect(
    () => () => {
      clearTimeout(datesTimer.current);
      void pendingSave.current?.();
    },
    [],
  );

  function setPlace(place: GeoPlace) {
    // A new address replaces both parts: a district of the old address would be wrong here.
    draft.change({
      lat: place.lat,
      lng: place.lng,
      city: place.city ?? '',
      district: place.district ?? '',
      ...(place.country ? { country: place.country } : {}),
    });
    setMissing({ city: !place.city, district: !place.district });
    setAnnouncement(
      t('pointSet', { place: [place.city, place.district].filter(Boolean).join(', ') || place.label }),
    );
  }

  const showCity = missing.city || !!errorFor('city');
  const showDistrict = missing.district || !!errorFor('district');

  function changeDates(next: DatePeriod[]) {
    setPeriods(next);
    clearTimeout(datesTimer.current);
    const save = async () => {
      pendingSave.current = null;
      try {
        await draft.withListing(async (current) => {
          const saved = await unwrap(
            client.PUT('/api/v1/listings/{id}/unavailability', {
              params: { path: { id: current.id } },
              body: { periods: next, version: current.version },
            }),
          );
          setPeriods(saved.periods);
          return (latest) => ({ ...latest, unavailability: saved.periods, version: saved.version });
        });
      } catch (error) {
        setPeriods(draft.listing?.unavailability ?? []);
        toast.show(errorText(error));
      }
    };
    pendingSave.current = save;
    datesTimer.current = setTimeout(() => void save(), SAVE_DATES_AFTER_MS);
  }

  return (
    <div className="flex flex-col gap-8">
      <section className="flex flex-col gap-5">
        <AddressSearch
          onSelect={setPlace}
          disabled={readOnly}
          initialText={hasPoint ? [values.district, values.city].filter(Boolean).join(', ') : ''}
        />
        {values.lat !== null && values.country === null && (
          <p
            role="status"
            className="border-ink/25 rounded-media border-[1.5px] border-dashed p-4 text-sm font-bold"
          >
            {t('outside')}
          </p>
        )}
        {errorFor('lat') && <p className="text-sm font-bold">{errorFor('lat')}</p>}
        <p role="status" aria-live="polite" className="sr-only">
          {announcement}
        </p>
        {(showCity || showDistrict) && (
          <div className={`grid gap-5 ${showCity && showDistrict ? '@md:grid-cols-2' : ''}`}>
            {showCity && (
              <Field label={t('city')} hint={t('missingHint')} error={errorFor('city')}>
                <input
                  type="text"
                  autoComplete="address-level2"
                  value={values.city}
                  maxLength={LISTING_LIMITS.place}
                  readOnly={readOnly}
                  onChange={(event) => draft.change({ city: event.target.value })}
                  onBlur={() => touch('city')}
                  className={INPUT_CLASS}
                />
              </Field>
            )}
            {showDistrict && (
              <Field
                label={t('district')}
                hint={showCity ? undefined : t('missingHint')}
                error={errorFor('district')}
              >
                <input
                  type="text"
                  autoComplete="address-level3"
                  value={values.district}
                  maxLength={LISTING_LIMITS.place}
                  readOnly={readOnly}
                  onChange={(event) => draft.change({ district: event.target.value })}
                  onBlur={() => touch('district')}
                  className={INPUT_CLASS}
                />
              </Field>
            )}
          </div>
        )}
      </section>

      <section aria-labelledby="calendar-title" className="border-ink/20 flex flex-col gap-3 border-t pt-6">
        <h3 id="calendar-title" className="text-xl font-bold">
          {tCalendar('title')}
        </h3>
        <p className="text-sm">{tCalendar('hint')}</p>
        <UnavailabilityCalendar periods={periods} today={today} onChange={changeDates} readOnly={readOnly} />
      </section>
    </div>
  );
}
