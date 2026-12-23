import { CallToAction, Fine, Layout, LinkFallback, Paragraph, Title } from './Layout';
import { fill, type MailTexts } from './texts';

/** To the NEW address: the link that makes it the account's email. */
export function ConfirmEmailChange({
  t,
  lang,
  name,
  link,
}: {
  t: MailTexts;
  lang: string;
  name: string;
  link: string;
}) {
  return (
    <Layout lang={lang} preview={t.confirmEmailChange.preview} footer={t.common.footer}>
      <Title>{t.confirmEmailChange.heading}</Title>
      <Paragraph>{fill(t.common.greeting, { name })}</Paragraph>
      <Paragraph>{t.confirmEmailChange.body}</Paragraph>
      <CallToAction href={link}>{t.confirmEmailChange.button}</CallToAction>
      <Fine>{t.confirmEmailChange.expiry}</Fine>
      <LinkFallback label={t.common.linkFallback} href={link} />
      <Fine>{t.confirmEmailChange.ignore}</Fine>
    </Layout>
  );
}
