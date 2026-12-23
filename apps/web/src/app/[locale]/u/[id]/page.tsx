import type { Locale } from '@yoyo/shared';
import type { Metadata } from 'next';
import { notFoundMetadata } from '@/lib/not-found-metadata';
import { notFound } from 'next/navigation';
import { getTranslations, setRequestLocale } from 'next-intl/server';
import { ProfileTabs } from '@/components/profile/ProfileTabs';
import { ProfileHeader } from '@/components/profile/ProfileHeader';
import { RatingCard } from '@/components/reviews/RatingCard';
import { loadProfile, loadUserReviews } from '@/lib/catalog/server-api';
import { profileSeo, seoMetadata } from '@/lib/seo';
import { profileMeta, type Translate } from '@/lib/seo-meta';
import { FirstSteps } from '@/components/onboarding/FirstSteps';

type Props = { params: Promise<{ locale: string; id: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  const loaded = await loadProfile(id);
  if (!loaded.ok) return loaded.status === 404 ? notFoundMetadata(locale) : {};
  const t = await getTranslations({ locale, namespace: 'profile' });
  const { user, listings } = loaded.data;
  // The first name and the handle, what they lend and where; the title names Yoyo.
  const { title, description } = profileMeta(t as unknown as Translate, {
    firstName: user.firstName,
    name: user.name,
    username: user.username,
    city: user.city,
    titles: listings.map((item) => item.title),
  });
  return {
    title,
    description,
    // Under every language the canonical is the English address, and there are no hreflang variants
    // (the proxy drops next-intl's Link header): the page is the same person in any language.
    ...seoMetadata(profileSeo(user.id, listings.length)),
  };
}

/** Someone's public page `/u/{id}`: who they are as everyone may see it, and their items. */
export default async function ProfilePage({ params }: Props) {
  const { locale, id } = (await params) as { locale: Locale; id: string };
  setRequestLocale(locale);
  const loaded = await loadProfile(id);
  if (!loaded.ok) {
    if (loaded.status === 404) notFound();
    throw new Error(`The profile could not be loaded (${loaded.status})`);
  }
  const { user, listings } = loaded.data;
  // The rating card: only for a person with reviews. Without an answer it stands on the profile's own numbers.
  const reviews = user.reviewCount > 0 ? await loadUserReviews(id) : null;
  const page = reviews?.ok && reviews.data.total > 0 ? reviews.data : null;

  return (
    // One structure (owner): the header, First steps, the tabs and every panel start on the page's one
    // left edge, the header and the rest one page interval apart, First steps and the tabs one sheet interval.
    <main className="page page-y stack-page">
      <ProfileHeader user={user} aside={reviews && <RatingCard user={user} reviews={page} />} />
      <div className="stack-sheets min-w-0">
        <FirstSteps forUserId={user.id} />
        <ProfileTabs
          listings={listings}
          name={user.name}
          userId={user.id}
          itemCount={user.listingCount}
          reviewCount={user.reviewCount}
        />
      </div>
    </main>
  );
}
