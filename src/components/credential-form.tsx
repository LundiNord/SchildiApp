import type { ReactNode } from 'react';

/**
 * Groups the login fields. On the web it is a real <form> (credential-form.web.tsx), so
 * password managers recognise them; native apps use autoComplete and textContentType instead.
 */
export function CredentialForm({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

/** Asks the browser to save the login (web only, see credential-form.web.tsx). */
export async function offerToSavePassword(_email: string, _password: string, _name?: string) {}
