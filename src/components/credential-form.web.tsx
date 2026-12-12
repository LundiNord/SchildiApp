import type { ReactNode } from 'react';

/**
 * Password managers (the browser's own, Bitwarden, 1Password …) only offer to save a login
 * when its fields sit in a <form>. They save it once that form disappears after a successful
 * request, which happens when the login screen closes. There is deliberately no submit button
 * in it: Enter is handled by the fields' onSubmitEditing, so the form never submits by itself.
 * display: contents keeps the layout as if the form weren't there.
 */
export function CredentialForm({ children }: { children: ReactNode }) {
  return (
    <form
      style={{ display: 'contents' }}
      onSubmit={(e) => e.preventDefault()}
      autoComplete="on"
      noValidate>
      {children}
    </form>
  );
}

type PasswordCredentialCtor = new (data: { id: string; password: string; name?: string }) => Credential;

/**
 * Chrome and Edge also offer the explicit Credential Management API: after a successful login
 * it shows the "save password?" prompt right away. Firefox and Safari don't have it; they rely
 * on the form above. Never throws: saving the password is optional.
 */
export async function offerToSavePassword(email: string, password: string, name?: string) {
  const Ctor = (globalThis as { PasswordCredential?: PasswordCredentialCtor }).PasswordCredential;
  if (!Ctor || !navigator.credentials?.store) return;
  try {
    await navigator.credentials.store(new Ctor({ id: email.trim(), password, name: name?.trim() || undefined }));
  } catch {
    // The user declined, or the browser blocks it: nothing to do
  }
}
