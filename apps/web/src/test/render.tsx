import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, type RenderResult } from '@testing-library/react';
import type { ApiClient } from '@yoyo/api-client';
import type { ThemePreference } from '@yoyo/shared';
import { NextIntlClientProvider } from 'next-intl';
import type { ReactElement } from 'react';
import { ThemeProvider } from '@/components/theme/ThemeProvider';
import { ToastProvider } from '@/components/ui/Toast';
import { SessionProvider } from '@/lib/session/SessionProvider';
import en from '../../messages/en.json';
import lv from '../../messages/lv.json';
import ru from '../../messages/ru.json';
import siteEn from '../../messages/site/en.json';
import siteLv from '../../messages/site/lv.json';
import siteRu from '../../messages/site/ru.json';
import dealsEn from '../../messages/deals/en.json';
import dealsLv from '../../messages/deals/lv.json';
import dealsRu from '../../messages/deals/ru.json';
import adminEn from '../../messages/admin/en.json';
import adminLv from '../../messages/admin/lv.json';
import adminRu from '../../messages/admin/ru.json';

// The same merge as i18n/request.ts: interface texts plus the landing and service page texts.
const messages = {
  en: { ...en, ...siteEn, ...dealsEn, ...adminEn },
  lv: { ...lv, ...siteLv, ...dealsLv, ...adminLv },
  ru: { ...ru, ...siteRu, ...dealsRu, ...adminRu },
} as const;
type TestLocale = keyof typeof messages;

/** Renders a component the way the app does: inside next-intl with real messages. */
export function renderWithIntl(ui: ReactElement, locale: TestLocale = 'en'): RenderResult {
  return render(
    <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="Europe/Riga">
      {ui}
    </NextIntlClientProvider>,
  );
}

/**
 * Like renderWithIntl, plus what the layout provides: a fresh query cache, the session from `client`
 * (see test/fake-api), the theme and toasts.
 */
export function renderWithSession(
  ui: ReactElement,
  {
    client,
    locale = 'en',
    hasSession = true,
    onSessionLost,
    theme = 'system',
    hinted,
  }: {
    client: ApiClient;
    locale?: TestLocale;
    /** Whether the session hint cookie is there. */ hasSession?: boolean;
    /** Stands in for fetchWithRefresh's "the session is over" signal. */
    onSessionLost?: (listener: () => void) => () => void;
    /** The theme this browser has chosen (the yoyo-theme cookie). */
    theme?: ThemePreference;
    /** What the server saw of the session hint when it drew the page (SessionProvider `hinted`). */
    hinted?: boolean;
  },
): RenderResult & { queryClient: QueryClient } {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const result = render(
    <NextIntlClientProvider locale={locale} messages={messages[locale]} timeZone="Europe/Riga">
      <QueryClientProvider client={queryClient}>
        <SessionProvider
          client={client}
          hasSession={() => hasSession}
          {...(onSessionLost && { onSessionLost })}
          {...(hinted !== undefined && { hinted })}
        >
          <ThemeProvider initialPreference={theme}>
            <ToastProvider>{ui}</ToastProvider>
          </ThemeProvider>
        </SessionProvider>
      </QueryClientProvider>
    </NextIntlClientProvider>,
  );
  return { ...result, queryClient };
}
