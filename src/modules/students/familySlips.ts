import type { FamilySlip } from './familyAccountService';

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

/** The words on a family's slip, also used for the WhatsApp message. */
export function familySlipText(slip: FamilySlip, schoolName: string, address: string): string {
  const lines = [`${schoolName}: SomaCampus sign-in`, `Web address: ${address}`];
  if (slip.pupil) lines.push('', `${slip.pupilName} (${slip.className})`, `Username: ${slip.pupil.username}`, `Password: ${slip.pupil.password}`);
  for (const p of slip.parents) lines.push('', `Parent: ${p.name}`, `Username: ${p.username}`, `Password: ${p.password}`);
  lines.push('', 'Keep this private. Parents can choose their own password after signing in.');
  return lines.join('\n');
}

/** Opens WhatsApp with the message ready to send to this phone number (sent by hand, free). */
export function whatsAppLink(phone: string, text: string): string | null {
  let d = phone.replace(/\D/g, '');
  if (d.length === 10 && d.startsWith('0')) d = `256${d.slice(1)}`;
  else if (d.length === 9) d = `256${d}`;
  if (d.length < 11) return null;
  return `https://wa.me/${d}?text=${encodeURIComponent(text)}`;
}

/** A printable sheet of cut-out slips, one per family. Parents photograph theirs. */
export function familySlipsHtml(slips: FamilySlip[], schoolName: string, address: string): string {
  const e = escapeHtml;
  const row = (label: string, value: string, mono = false) =>
    `<div class="row"><span>${e(label)}</span><b class="${mono ? 'mono' : ''}">${e(value)}</b></div>`;
  const cards = slips.map((s) => `<div class="slip">
    <div class="school">${e(schoolName)} · SomaCampus</div>
    <div class="addr">${e(address)}</div>
    ${s.pupil ? `<div class="who">${e(s.pupilName)} <small>${e(s.className)}</small></div>${row('Username', s.pupil.username)}${row('Password', s.pupil.password, true)}` : `<div class="who">${e(s.pupilName)} <small>${e(s.className)}</small></div>`}
    ${s.parents.map((p) => `<div class="parent">Parent: ${e(p.name)}</div>${row('Username', p.username)}${row('Password', p.password, true)}`).join('')}
    <div class="note">Parents: take a photo of this slip and keep it private.</div>
  </div>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><title>Sign-in slips</title>
<style>
  body { font-family: -apple-system, Segoe UI, Roboto, sans-serif; color: #0f2a30; margin: 16px; }
  .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 10px; }
  .slip { border: 2px dashed #0f5c5c; border-radius: 10px; padding: 12px 14px; break-inside: avoid; page-break-inside: avoid; }
  .school { font-weight: 700; color: #0f5c5c; font-size: 13px; }
  .addr { font-size: 11px; color: #4b5d61; margin-bottom: 8px; word-break: break-all; }
  .who { font-weight: 700; font-size: 15px; margin: 4px 0; }
  .who small { font-weight: 400; color: #4b5d61; font-size: 12px; }
  .parent { font-weight: 600; font-size: 13px; margin-top: 8px; border-top: 1px dotted #9db5b2; padding-top: 6px; }
  .row { display: flex; justify-content: space-between; gap: 8px; font-size: 13px; }
  .row span { color: #4b5d61; }
  .mono { font-family: ui-monospace, Menlo, Consolas, monospace; font-size: 15px; letter-spacing: .05em; }
  .note { font-size: 10.5px; color: #4b5d61; margin-top: 8px; }
</style></head><body><div class="grid">${cards}</div>
<script>window.onload = function () { window.print(); };</script></body></html>`;
}

export function printFamilySlips(slips: FamilySlip[], schoolName: string, address: string): boolean {
  const w = window.open('', '_blank', 'width=820,height=900');
  if (!w) return false;
  w.document.open();
  w.document.write(familySlipsHtml(slips, schoolName, address));
  w.document.close();
  return true;
}
