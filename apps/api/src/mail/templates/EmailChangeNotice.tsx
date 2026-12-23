import { CallToAction, Fine, Layout, LinkFallback, Paragraph, Title } from './Layout';
import { fill, type MailTexts } from './texts';

/**
 * To the OLD address, when a change is asked for: where the account is moving, and where to stop it
 * (Settings → Account) if it was not them. No token: the link only opens the settings page.
 */
export function EmailChangeNotice({
  t,
  lang,
  name,
  newEmail,
  link,
}: {
  t: MailTexts;
  lang: string;
  name: string;
  newEmail: string;
  link: string;
}) {
  return (
    <Layout lang={lang} preview={t.emailChangeNotice.preview} footer={t.common.footer}>
      <Title>{t.emailChangeNotice.heading}</Title>
      <Paragraph>{fill(t.common.greeting, { name })}</Paragraph>
      <Paragraph>{fill(t.emailChangeNotice.body, { newEmail })}</Paragraph>
      <CallToAction href={link}>{t.emailChangeNotice.button}</CallToAction>
      <LinkFallback label={t.common.linkFallback} href={link} />
      <Fine>{t.emailChangeNotice.ignore}</Fine>
    </Layout>
  );
}
