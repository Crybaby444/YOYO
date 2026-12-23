import { AuthCard } from './AuthCard';

/** The moment between opening a link from an email and the API's answer. */
export function CheckingLink({ title, text }: { title: string; text: string }) {
  return (
    <AuthCard title={title}>
      <div role="status" aria-busy="true" className="flex flex-col gap-3">
        <p className="text-base">{text}</p>
        <div aria-hidden="true" className="bg-ink/10 rounded-pill h-3 w-3/4 animate-pulse" />
        <div aria-hidden="true" className="bg-ink/10 rounded-pill h-3 w-1/2 animate-pulse" />
      </div>
    </AuthCard>
  );
}
