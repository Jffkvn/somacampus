import React, { useState, useEffect } from 'react';
import { useParams, Link, useLocation } from 'react-router-dom';
import {
  ArrowLeft,
  Clock,
} from 'lucide-react';
import { Card, CardContent } from '@/components/ui/Card';
import { StatusPill } from '@/components/ui/StatusPill';
import { LoadingState } from '@/components/ui/LoadingState';
import { academicPlanningService } from './academicPlanningService';
import { TermPlanFiles } from './TermPlanFiles';
import { PlanUnitsEditor } from './PlanUnitsEditor';
import { PlanCheckPanel } from './PlanCheckPanel';
import { TermProgressPanel } from './TermProgressPanel';
import { termPlanCheckService, type UnitGoalLink } from './termPlanCheckService';
import { useAuth } from '@/lib/authContext';
import { resolveMyEmployeeId } from '../auth/identity';
import type { SchemeOfWork, MediumTermPlan, TeachingSequence, LearningObjective } from '@/types/domain';

export const SchemeDetailPage: React.FC = () => {
  const { schemeId } = useParams<{ schemeId: string }>();
  const { schoolId, role } = useAuth();
  const [myEmployeeId, setMyEmployeeId] = useState<string | null>(null);
  // Photos that "Read my plan" can read (PDFs are kept but cannot be read yet).
  const [photoCount, setPhotoCount] = useState<number | undefined>(undefined);
  // A page that could not be added when the plan was created (from New term plan).
  const notice = (useLocation().state as { notice?: string } | null)?.notice ?? null;
  const [data, setData] = useState<{
    scheme: SchemeOfWork;
    units: Array<MediumTermPlan & { sequences: Array<TeachingSequence & { objectives: LearningObjective[] }> }>;
  } | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [links, setLinks] = useState<UnitGoalLink[]>([]);
  const [linksKey, setLinksKey] = useState(0);
  const [linksError, setLinksError] = useState<string | null>(null);

  useEffect(() => {
    async function loadScheme() {
      if (!schemeId) return;
      try {
        if (reloadKey === 0) setIsLoading(true);
        const result = await academicPlanningService.getSchemeById(schemeId);
        if (!result) throw new Error('Scheme of work not found.');
        setData(result);
      } catch (err: any) {
        setLoadError(err?.message ?? 'Failed to load scheme details.');
      } finally {
        setIsLoading(false);
      }
    }

    loadScheme();
  }, [schemeId, reloadKey]);

  useEffect(() => {
    let cancelled = false;
    setMyEmployeeId(null);
    if (!schoolId) return;
    resolveMyEmployeeId(schoolId).then((id) => { if (!cancelled) setMyEmployeeId(id); }).catch(() => undefined);
    return () => { cancelled = true; };
  }, [schoolId]);

  const unitIds = (data?.units ?? []).map((u) => u.id).join(',');
  useEffect(() => {
    let cancelled = false;
    setLinksError(null);
    termPlanCheckService.listLinks(unitIds ? unitIds.split(',') : [])
      .then((rows) => { if (!cancelled) setLinks(rows); })
      .catch((e) => { if (!cancelled) setLinksError(e instanceof Error ? e.message : 'The linked goals could not be loaded.'); });
    return () => { cancelled = true; };
  }, [unitIds, linksKey]);

  if (isLoading) {
    return <LoadingState label="Loading scheme roadmap..." />;
  }

  if (loadError || !data) {
    return (
      <Card>
        <CardContent className="py-12 text-center text-xs text-slate-500 space-y-3">
          <p>{loadError ?? 'Scheme of work unavailable.'}</p>
          <Link to="/planning/schemes" className="text-primary font-bold hover:underline">
            &larr; Back to Schemes of Work
          </Link>
        </CardContent>
      </Card>
    );
  }

  const { scheme, units } = data;
  const isDraft = scheme.status === 'draft';
  // Shows the controls only; the server decides who may change the plan's files.
  const canEditFiles = role === 'admin' || role === 'principal' || (isDraft && myEmployeeId === scheme.createdByEmployeeId);

  return (
    <div className="space-y-6 animate-in fade-in duration-300">
      {/* Top Back Link */}
      <div>
        <Link
          to="/planning/schemes"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-primary transition-colors mb-2"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to Schemes of Work</span>
        </Link>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="px-2 py-0.5 rounded-md font-bold text-[10px] uppercase tracking-wider bg-surface-tint text-primary border border-primary/20">
                Cambridge Primary
              </span>
              <StatusPill status={isDraft ? 'pending' : scheme.status === 'archived' ? 'neutral' : 'success'} label={isDraft ? 'Draft · awaiting approval' : scheme.status === 'archived' ? 'Archived' : 'Approved'} />
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight mt-1">
              {scheme.title}
            </h1>
            {scheme.overviewText && (
              <p className="text-xs sm:text-sm text-slate-600 mt-1 max-w-3xl leading-relaxed">
                {scheme.overviewText}
              </p>
            )}
          </div>
        </div>
      </div>

      {notice && <p role="alert" className="rounded-lg border border-warning-border bg-warning-tint text-warning-text p-3 text-sm">{notice}</p>}

      {schoolId && scheme.schoolId === schoolId && (
        <TermPlanFiles schoolId={schoolId} schemeId={scheme.id} canEdit={canEditFiles}
          onFilesChanged={(files) => setPhotoCount(files.filter((f) => f.mimeType.startsWith('image/')).length)} />
      )}

      {schoolId && scheme.schoolId === schoolId && canEditFiles && (
        <PlanUnitsEditor schoolId={schoolId} schemeId={scheme.id} photoCount={photoCount} onSaved={() => setReloadKey((k) => k + 1)} />
      )}

      {schoolId && scheme.schoolId === schoolId && (canEditFiles || myEmployeeId === scheme.createdByEmployeeId) && (
        <PlanCheckPanel schoolId={schoolId} schemeId={scheme.id} canEdit={canEditFiles} links={links}
          onLinksChanged={() => setLinksKey((k) => k + 1)}
          units={units.map((u) => ({ id: u.id, unitNumber: u.unitNumber, title: u.title, weekStart: u.weekStart, weekEnd: u.weekEnd, learningFocus: u.learningFocus }))} />
      )}
      {linksError && <p role="alert" className="text-sm text-critical-text">{linksError}</p>}

      {schoolId && scheme.schoolId === schoolId && units.length > 0 && (
        <TermProgressPanel schemeId={scheme.id} refreshKey={linksKey + reloadKey}
          canRecord={role === 'admin' || role === 'principal' || (myEmployeeId !== null && myEmployeeId === scheme.createdByEmployeeId)} />
      )}

      {/* Units & Teaching Sequences Roadmap */}
      <div className="space-y-6">
        {units.length === 0 ? null : (
          units.map((unit) => (
            <Card key={unit.id} className="overflow-hidden border-slate-200 shadow-sm">
              {/* Unit Header */}
              <div className="bg-slate-50/90 px-6 py-4 border-b border-slate-100 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="space-y-0.5">
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wider text-primary bg-surface-tint px-2 py-0.5 rounded-md border border-primary/20">
                      Unit {unit.unitNumber} &bull; Weeks {unit.weekStart}–{unit.weekEnd}
                    </span>
                    <span className="text-xs text-slate-400">
                      {unit.estimatedPeriods ? `${unit.estimatedPeriods} periods` : ''}
                    </span>
                  </div>
                  <h3 className="text-base font-bold text-slate-900">{unit.title}</h3>
                  {unit.learningFocus && (
                    <p className="text-xs text-slate-500 pt-0.5">{unit.learningFocus}</p>
                  )}
                  {links.some((l) => l.unitId === unit.id) && (
                    <p className="text-xs text-slate-600 pt-1">
                      <span className="font-semibold">Official goals: </span>
                      {links.filter((l) => l.unitId === unit.id).map((l) => (
                        <span key={l.objectiveId} title={l.description} className="font-mono font-bold text-primary mr-2">{l.code}</span>
                      ))}
                    </p>
                  )}
                </div>

                {unit.sequences.length > 0 && (
                  <div className="text-xs text-slate-500 font-semibold self-start sm:self-auto">
                    {unit.sequences.length} {unit.sequences.length === 1 ? 'lesson' : 'lessons'}
                  </div>
                )}
              </div>

              {/* Sequences List */}
              <CardContent className="p-0 divide-y divide-slate-100">
                {unit.sequences.map((seq, sIdx) => {
                  const primaryObj = seq.objectives[0];
                  return (
                    <div
                      key={seq.id}
                      className="p-4 sm:px-6 hover:bg-slate-50/50 transition-colors flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                    >
                      <div className="flex items-start gap-3 flex-1">
                        <div className="w-7 h-7 rounded-xl bg-slate-100 text-slate-700 font-bold text-xs flex items-center justify-center shrink-0 border border-slate-200">
                          {seq.sequenceNumber}
                        </div>
                        <div className="space-y-1.5 flex-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <h4 className="text-xs sm:text-sm font-bold text-slate-900">
                              {seq.title}
                            </h4>
                            <span className="text-[11px] text-slate-400 flex items-center gap-1 font-medium">
                              <Clock className="w-3 h-3" /> {seq.recommendedDurationMins}m
                            </span>
                          </div>

                          {seq.suggestedActivities && (
                            <p className="text-xs text-slate-600 leading-relaxed">
                              {seq.suggestedActivities}
                            </p>
                          )}

                          {/* Linked Cambridge Learning Objective */}
                          {primaryObj ? (
                            <div className="pt-2 flex items-start gap-2">
                              <span className="px-2 py-0.5 font-mono text-[11px] font-bold rounded-lg bg-surface-tint text-primary border border-primary/20 shrink-0">
                                {primaryObj.code}
                              </span>
                              <div className="text-xs text-slate-700">
                                <span className="font-semibold">{primaryObj.title}</span> &bull;{' '}
                                <span className="text-slate-500">{primaryObj.description}</span>
                              </div>
                            </div>
                          ) : (
                            <div className="text-[11px] text-slate-400 italic">
                              No learning objective mapped yet.
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0 self-end sm:self-center">
                        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold uppercase tracking-wider bg-slate-100 text-slate-600 border border-slate-200">
                          {sIdx === 0 ? 'Current Planned' : 'Upcoming'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </CardContent>
            </Card>
          ))
        )}
      </div>
    </div>
  );
};
