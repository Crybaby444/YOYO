import { Code, Fine, Layout, Paragraph, Title } from './Layout';
import type { MailTexts } from './texts';

/** The 6-digit sign-in code, big. No greeting: the address may have no account (and no name) yet. */
export function SignInCode({ t, lang, code }: { t: MailTexts; lang: string; code: string }) {
  return (
    <Layout lang={lang} preview={t.signInCode.preview} footer={t.common.footer}>
      <Title>{t.signInCode.heading}</Title>
      <Paragraph>{t.signInCode.body}</Paragraph>
      <Code>{code}</Code>
      <Fine>{t.signInCode.expiry}</Fine>
      <Fine>{t.signInCode.ignore}</Fine>
    </Layout>
  );
}
