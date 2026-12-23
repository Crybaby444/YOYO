import { LOCALES, SETTING_DEFAULTS } from '@yoyo/shared';
import { createTranslator } from 'next-intl';
import { describe, expect, it } from 'vitest';
import en from '../../messages/en.json';
import lv from '../../messages/lv.json';
import ru from '../../messages/ru.json';
import { dealSteps, LEND_STEPS, RENT_STEPS, STEP_HOURS } from './deal-steps';
import { SERVICE_FACTS } from './site';

const MESSAGES = { en, lv, ru } as const;

describe('the deadlines the steps quote', () => {
  it('are the booking settings, never typed', () => {
    expect(SERVICE_FACTS.requestHours).toBe(SETTING_DEFAULTS['booking.requestTtlHours']);
    expect(SERVICE_FACTS.paymentHours).toBe(SETTING_DEFAULTS['booking.paymentTtlHours']);
    expect(SERVICE_FACTS.checkHours).toBe(SETTING_DEFAULTS['booking.inspectionHours']);
    expect(STEP_HOURS).toEqual({
      requestHours: SERVICE_FACTS.requestHours,
      paymentHours: SERVICE_FACTS.paymentHours,
      checkHours: SERVICE_FACTS.checkHours,
    });
  });
});

describe('the steps of a deal (A-T-121 §4.1: one text, read by the home, How it works and the listing)', () => {
  it('are today’s flow: four for renting, four for lending', () => {
    expect(RENT_STEPS).toEqual(['request', 'pay', 'handover', 'return']);
    expect(LEND_STEPS).toEqual(['list', 'answer', 'handover', 'return']);
  });

  for (const locale of LOCALES)
    it(`have a title and a body for every step in ${locale}, every deadline filled in`, () => {
      const errors: string[] = [];
      const t = createTranslator({
        locale,
        messages: MESSAGES[locale] as Record<string, unknown>,
        namespace: 'market',
        onError: (error) => errors.push(error.message),
      }) as unknown as Parameters<typeof dealSteps>[0];
      for (const side of ['rent', 'lend'] as const) {
        const steps = dealSteps(t, side);
        expect(steps.map((step) => step.id)).toEqual(side === 'rent' ? [...RENT_STEPS] : [...LEND_STEPS]);
        for (const step of steps) {
          expect(step.title.trim(), `${side}.${step.id}`).not.toBe('');
          expect(step.body, `${side}.${step.id}`).not.toMatch(/[{}]/);
        }
      }
      expect(errors).toEqual([]);
      // The deadlines come from the settings.
      const rent = dealSteps(t, 'rent');
      expect(rent[0]!.body).toContain(String(SERVICE_FACTS.requestHours));
      expect(rent[1]!.body).toContain(String(SERVICE_FACTS.paymentHours));
      expect(dealSteps(t, 'lend')[3]!.body).toContain(String(SERVICE_FACTS.checkHours));
    });
});
