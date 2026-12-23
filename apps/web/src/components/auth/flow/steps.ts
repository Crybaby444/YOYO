/** The steps of the email-code sign-in, in order; shared by the server page and the client flow. */
export const FLOW_STEPS = ['email', 'code', 'about', 'id'] as const;
export type FlowStep = (typeof FLOW_STEPS)[number];

/** `?step=` of the address → a known step; anything else is the first one. */
export function parseStep(value: string | null | undefined): FlowStep {
  return (FLOW_STEPS as readonly string[]).includes(value ?? '') ? (value as FlowStep) : 'email';
}
