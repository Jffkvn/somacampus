/** A printable login slip the school office hands to a staff member. */
export interface LoginSlipDetails {
  staffName: string;
  schoolName: string;
  email: string;
  temporaryPassword: string;
  address: string;
}

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export function loginSlipHtml(d: LoginSlipDetails): string {
  const e = (s: string) => escapeHtml(s);
  return `<!doctype html><html><head><meta charset="utf-8"><title>SomaCampus sign-in for ${e(d.staffName)}</title>
<style>
  body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #0f2a30; margin: 24px; }
  .slip { border: 2px dashed #0f5c5c; border-radius: 12px; padding: 20px 24px; max-width: 420px; }
  h1 { font-size: 18px; margin: 0 0 2px; color: #0f5c5c; }
  .school { font-size: 13px; color: #4b5d61; margin-bottom: 16px; }
  dt { font-size: 11px; text-transform: uppercase; letter-spacing: .06em; color: #4b5d61; margin-top: 12px; }
  dd { margin: 2px 0 0; font-size: 15px; font-weight: 600; word-break: break-all; }
  .password { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 20px; letter-spacing: .08em; }
  ol { font-size: 12.5px; line-height: 1.5; padding-left: 18px; margin: 16px 0 0; }
  .note { font-size: 11.5px; color: #4b5d61; margin-top: 12px; }
</style></head><body>
<div class="slip">
  <h1>Your SomaCampus sign-in</h1>
  <div class="school">${e(d.staffName)} · ${e(d.schoolName)}</div>
  <dl>
    <dt>Web address</dt><dd>${e(d.address)}</dd>
    <dt>Username (email)</dt><dd>${e(d.email)}</dd>
    <dt>Temporary password</dt><dd class="password">${e(d.temporaryPassword)}</dd>
  </dl>
  <ol>
    <li>Open the web address on your phone or computer.</li>
    <li>Sign in with your email and the temporary password.</li>
    <li>Choose your own password. The temporary one then stops working.</li>
  </ol>
  <p class="note">Keep this slip private and tear it up once you have chosen your password. Forgot your password? Ask the school office to reset it.</p>
</div>
<script>window.onload = function () { window.print(); };</script>
</body></html>`;
}

/** Opens the slip in a new window and starts printing. Returns false if the browser blocked the window. */
export function printLoginSlip(d: LoginSlipDetails): boolean {
  const w = window.open('', '_blank', 'width=520,height=680');
  if (!w) return false;
  w.document.open();
  w.document.write(loginSlipHtml(d));
  w.document.close();
  return true;
}
