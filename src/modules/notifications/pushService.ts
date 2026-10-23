import { supabase } from '../../lib/supabase';

/** A phone's pop-up address, as the browser gives it (PushSubscription.toJSON()). */
export interface PhoneSubscription {
  endpoint?: string;
  keys?: { p256dh?: string; auth?: string };
}

/**
 * Phone pop-ups (web push): the school's public key, and turning pop-ups on or off for the phone
 * of the person signed in. The database decides who a phone belongs to (save_my_push_subscription).
 */
export const pushService = {
  /** The key phones need to turn pop-ups on. Null when this school has not set pop-ups up yet. */
  async getPublicKey(): Promise<string | null> {
    const { data, error } = await supabase.functions.invoke('send-push', { method: 'GET' });
    if (error) return null;
    return typeof (data as { publicKey?: unknown })?.publicKey === 'string' ? (data as { publicKey: string }).publicKey : null;
  },

  async saveMyPhone(sub: PhoneSubscription, deviceLabel: string | null): Promise<void> {
    if (!sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) throw new Error('This phone did not give a usable notification address.');
    const { error } = await supabase.rpc('save_my_push_subscription', {
      p_endpoint: sub.endpoint,
      p_p256dh: sub.keys.p256dh,
      p_auth: sub.keys.auth,
      p_device_label: deviceLabel,
    });
    if (error) throw new Error(`pushService.saveMyPhone: ${error.message}`);
  },

  async stopMyPhone(endpoint: string, reason: 'turned_off' | 'signed_out'): Promise<void> {
    const { error } = await supabase.rpc('stop_my_push_subscription', { p_endpoint: endpoint, p_reason: reason });
    if (error) throw new Error(`pushService.stopMyPhone: ${error.message}`);
  },

  /** Is this phone saved, and on, for the person signed in? */
  async isOnForMe(endpoint: string): Promise<boolean> {
    const { data, error } = await supabase.from('push_subscriptions').select('id').eq('endpoint', endpoint).eq('is_active', true).maybeSingle();
    if (error) throw new Error(`pushService.isOnForMe: ${error.message}`);
    return Boolean(data);
  },
};
