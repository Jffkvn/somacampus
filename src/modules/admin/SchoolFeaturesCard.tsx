import React, { useState } from 'react';
import { Card, CardContent } from '../../components/ui/Card';
import { supabase } from '../../lib/supabase';
import { useSchoolIdentity, type SchoolFeatures } from '../../lib/useSchoolIdentity';

const FEATURES: Array<{ key: keyof SchoolFeatures; title: string; detail: string }> = [
  { key: 'teachesOnline', title: 'This school teaches online', detail: 'Shows online lessons to teachers and the Online Centre to leadership and the bursar.' },
  { key: 'homeworkUploads', title: 'Pupils and parents can upload homework photos', detail: 'When off, homework is handed in on paper and uploads are refused.' },
];

/** Per-school switches. The server checks that the caller is the principal or admin. */
export const SchoolFeaturesCard: React.FC = () => {
  const school = useSchoolIdentity();
  const [overrides, setOverrides] = useState<Partial<SchoolFeatures>>({});
  const [saving, setSaving] = useState<keyof SchoolFeatures | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (school.status !== 'verified' || !school.schoolId) return null;
  const features = { ...school.features, ...overrides };

  const toggle = async (key: keyof SchoolFeatures, enabled: boolean) => {
    setSaving(key); setError(null);
    const { error: rpcError } = await supabase.rpc('set_school_feature', { p_school_id: school.schoolId, p_feature: key, p_enabled: enabled });
    if (rpcError) setError(`The setting could not be saved: ${rpcError.message}`);
    else setOverrides((prev) => ({ ...prev, [key]: enabled }));
    setSaving(null);
  };

  return (
    <Card>
      <CardContent className="p-5 space-y-4">
        <div>
          <h2 className="text-lg font-bold text-ink">School features</h2>
          <p className="text-sm text-text-muted">Switch parts of SomaCampus on or off for {school.name}. Menus update the next time staff open a page.</p>
        </div>
        {FEATURES.map((f) => (
          <label key={f.key} className="flex items-start gap-3 min-h-11 cursor-pointer">
            <input type="checkbox" className="mt-1 w-5 h-5" aria-label={f.title} checked={features[f.key]} disabled={saving !== null}
              onChange={(e) => void toggle(f.key, e.target.checked)} />
            <span><span className="block font-semibold text-ink">{f.title}</span><span className="block text-sm text-text-muted">{f.detail}</span></span>
          </label>
        ))}
        {error && <p role="alert" className="text-sm text-critical-text">{error}</p>}
      </CardContent>
    </Card>
  );
};
