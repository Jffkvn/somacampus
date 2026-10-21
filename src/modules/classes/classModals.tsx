import React, { useState } from 'react';
import { X } from 'lucide-react';
import { classesService, type EnrolledStudentRosterItem } from './classesService';
import { Button } from '../../components/ui/Button';

// Dialogs used on the Classes pages: new class, new stream, move a pupil to another stream.

interface CreateClassModalProps {
  schoolId: string;
  onClose: () => void;
  onCreated: (newId: string) => void;
}

export const CreateClassModal: React.FC<CreateClassModalProps> = ({ schoolId, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [stageLevel, setStageLevel] = useState('Stage 1');
  const [capacity, setCapacity] = useState('40');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      const newId = await classesService.createClass(schoolId, {
        name: name.trim(),
        stageLevel: stageLevel.trim(),
        capacity: Number(capacity) || 40,
      });
      onCreated(newId);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create class.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-xl animate-in zoom-in-95">
        <div className="flex items-center justify-between">
          <h3 className="text-lg font-extrabold text-slate-900">Create Academic Class</h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        {error && <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="new-cls-name">Class Name</label>
            <input
              id="new-cls-name"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              placeholder="e.g. Primary 5 or Year 5"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="new-cls-stage">Stage / Curriculum Level</label>
            <input
              id="new-cls-stage"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              placeholder="e.g. Stage 5 or Primary 5"
              value={stageLevel}
              onChange={(e) => setStageLevel(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="new-cls-cap">Class Capacity</label>
            <input
              id="new-cls-cap"
              type="number"
              min="1"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" size="sm" type="button" onClick={onClose}>Cancel</Button>
            <Button variant="primary" size="sm" type="submit" isLoading={isSubmitting}>Create Class</Button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface CreateStreamModalProps {
  classId: string;
  className: string;
  onClose: () => void;
  onCreated: () => void;
}

export const CreateStreamModal: React.FC<CreateStreamModalProps> = ({ classId, className, onClose, onCreated }) => {
  const [name, setName] = useState('');
  const [defaultRoom, setDefaultRoom] = useState('');
  const [capacity, setCapacity] = useState('40');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await classesService.createStream(classId, {
        name: name.trim(),
        defaultRoom: defaultRoom.trim() || undefined,
        capacity: Number(capacity) || 40,
      });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create stream.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-xl animate-in zoom-in-95">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">Add Stream</h3>
            <p className="text-xs text-slate-500">For class: {className}</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        {error && <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="new-strm-name">Stream Name</label>
            <input
              id="new-strm-name"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              placeholder="e.g. Blue, Red, Stream A"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="new-strm-room">Default Classroom / Room</label>
            <input
              id="new-strm-room"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              placeholder="e.g. Room 5A"
              value={defaultRoom}
              onChange={(e) => setDefaultRoom(e.target.value)}
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="new-strm-cap">Stream Capacity</label>
            <input
              id="new-strm-cap"
              type="number"
              min="1"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              value={capacity}
              onChange={(e) => setCapacity(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" size="sm" type="button" onClick={onClose}>Cancel</Button>
            <Button variant="primary" size="sm" type="submit" isLoading={isSubmitting}>Add Stream</Button>
          </div>
        </form>
      </div>
    </div>
  );
};

interface TransferStreamModalProps {
  student: EnrolledStudentRosterItem;
  currentClassId: string;
  streams: Array<{ id: string; name: string }>;
  onClose: () => void;
  onTransferred: () => void;
}

export const TransferStreamModal: React.FC<TransferStreamModalProps> = ({
  student,
  currentClassId,
  streams,
  onClose,
  onTransferred,
}) => {
  const [targetStreamId, setTargetStreamId] = useState('');
  const [reason, setReason] = useState('transferred_stream');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const availableTargets = streams.filter((s) => s.id !== student.streamId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!targetStreamId) return;
    setIsSubmitting(true);
    setError(null);
    try {
      await classesService.transferStudentStream(student.studentId, currentClassId, targetStreamId, reason);
      onTransferred();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Stream transfer failed.');
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
      <div className="bg-white rounded-3xl p-6 max-w-md w-full space-y-4 shadow-xl animate-in zoom-in-95">
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-lg font-extrabold text-slate-900">Transfer Student Stream</h3>
            <p className="text-xs text-slate-500">{student.fullName} ({student.admissionNumber})</p>
          </div>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        {error && <p className="text-xs text-red-600 bg-red-50 p-2.5 rounded-xl border border-red-200">{error}</p>}
        <form onSubmit={handleSubmit} className="space-y-3">
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="transfer-target-stream">New Target Stream</label>
            <select
              id="transfer-target-stream"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200 bg-white"
              value={targetStreamId}
              onChange={(e) => setTargetStreamId(e.target.value)}
              required
            >
              <option value="">Select target stream...</option>
              {availableTargets.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-600 mb-1" htmlFor="transfer-stream-reason">Transfer Reason</label>
            <input
              id="transfer-stream-reason"
              className="w-full px-3 py-2 text-sm rounded-xl border border-slate-200"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="e.g. Balanced classroom numbers"
            />
          </div>
          <div className="flex justify-end gap-2 pt-3 border-t border-slate-100">
            <Button variant="secondary" size="sm" type="button" onClick={onClose}>Cancel</Button>
            <Button variant="primary" size="sm" type="submit" isLoading={isSubmitting} disabled={!targetStreamId}>
              Transfer Stream
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};
