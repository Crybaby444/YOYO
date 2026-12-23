import { useTranslations } from 'next-intl';
import { Link } from '@/i18n/navigation';
import { HOME_TILES, TRUST_LINK, TRUST_PROMISES, type TrustPromiseId } from './trust';

type Props =
  | {
      /** A list: a tick, a bold line and one quiet line per promise, hairlines between (listing, How it works). */
      variant: 'rows';
      /** Which promises, in this order (default: all of them). */
      promises?: readonly TrustPromiseId[];
      /**
       * A listing's owner whose identity a moderator has confirmed (`identityVerified`), by the name the page
       * shows: a first row says so. Leave it out when it is not true.
       */
      ownerChecked?: string;
      /** Big rows, two columns on a laptop: the promise as a chapter of its own (How it works). */
      big?: boolean;
    }
  | {
      /** Four tiles side by side on a laptop, two by two on a tablet, stacked on a phone (the home). */
      variant: 'tiles';
      promises?: readonly TrustPromiseId[];
      /** Two by two on a laptop too, when the tiles share the row with a heading (the home). */
      columns?: 2 | 4;
    }
  | {
      /** One quiet line with a link (the results' head). */
      variant: 'line';
      /** Where the link goes (default: How it works). */
      href?: string;
    };

/** The ink tick in front of a promise: a drawn line icon, decorative (the words carry the meaning). */
export function Tick({ large = false }: { large?: boolean }) {
  return (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      focusable="false"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinecap="round"
      strokeLinejoin="round"
      className={`shrink-0 ${large ? 'size-6' : 'mt-0.5 size-[18px]'}`}
    >
      <path d="m5 12.5 4.5 4.5L19 7.5" />
    </svg>
  );
}

/**
 * Yoyo's promises, from the one list in `trust.ts` and the texts under `trust.*`. Flat: type on
 * the page's ground, hairlines, no fills and no shadows, in both themes.
 */
export function TrustRows(props: Props) {
  const t = useTranslations('trust');

  if (props.variant === 'line') {
    return (
      <p className="text-ink/70 text-sm leading-relaxed">
        <span>{t('line.text')}</span>{' '}
        {/* The dot travels with the link, so a narrow phone never starts a line with it. */}
        <span className="whitespace-nowrap">
          <span aria-hidden="true">·</span>{' '}
          <Link
            href={props.href ?? TRUST_LINK}
            className="text-ink decoration-ink/40 hover:decoration-ink font-bold underline underline-offset-4 transition-colors"
          >
            {t('line.link')}
          </Link>
        </span>
      </p>
    );
  }

  if (props.variant === 'tiles') {
    const ids = props.promises ?? HOME_TILES;
    return (
      <ul
        aria-label={t('label')}
        className={`grid gap-x-8 sm:grid-cols-2 ${props.columns === 2 ? '' : 'lg:grid-cols-4'}`}
      >
        {ids.map((id) => (
          <li
            key={id}
            data-promise={id}
            className="border-ink/15 flex flex-col gap-3 border-t pt-5 pb-8 sm:pb-10"
          >
            <Tick large />
            <p className="type-block text-balance">{t(`promises.${id}.title`)}</p>
            <p className="text-ink/70 max-w-[32ch] text-base leading-relaxed">{t(`promises.${id}.body`)}</p>
          </li>
        ))}
      </ul>
    );
  }

  const ids = props.promises ?? TRUST_PROMISES;
  const rows = [
    ...(props.ownerChecked !== undefined
      ? [{ id: 'ownerChecked', title: t('owner.title'), body: t('owner.body', { name: props.ownerChecked }) }]
      : []),
    ...ids.map((id) => ({ id, title: t(`promises.${id}.title`), body: t(`promises.${id}.body`) })),
  ];
  if (props.big) {
    return (
      <ul aria-label={t('label')} className="grid gap-x-12 sm:grid-cols-2">
        {rows.map(({ id, title, body }) => (
          <li key={id} data-promise={id} className="border-ink/15 flex gap-4 border-t py-6">
            <Tick large />
            <div className="flex flex-col gap-1.5">
              <p className="text-xl leading-snug font-bold text-balance">{title}</p>
              <p className="text-ink/70 max-w-[44ch] text-base leading-relaxed">{body}</p>
            </div>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul aria-label={t('label')} className="divide-ink/15 divide-y">
      {rows.map(({ id, title, body }) => (
        <li key={id} data-promise={id} className="flex gap-3 py-4 first:pt-0 last:pb-0">
          <Tick />
          <div className="flex flex-col gap-1">
            <p className="leading-snug font-bold">{title}</p>
            <p className="text-ink/70 text-sm leading-relaxed">{body}</p>
          </div>
        </li>
      ))}
    </ul>
  );
}
