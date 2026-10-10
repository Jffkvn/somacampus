# Future Plan: SomaCampus Agentic AI Roadmap

> Historical assessment/plan from the original local checkout, preserved on 10 October 2026. The current learning implementation and reviewed release supersede its description of missing features. Start with [the project index](../PROJECT-SOURCE-OF-TRUTH.md) before using this document for new work.

> **Target Phase:** Post-Phase 9 / Autonomous Operations & Agentic Intelligence
> **Source Assessment:** [agentic-ai-audit.md](../../agentic-ai-audit.md)
> **Status:** Architecture Blueprint / Future Implementation Plan (Deferred)

---

## 1. Executive Summary

Based on a deep codebase audit of all 25 modules, 85 migrations, 6 AI services, and 1 Edge Function in SomaCampus, this plan outlines the high-ROI, low-risk opportunities where agentic workflows genuinely elevate the product beyond simple text generation.

### Core Architectural Principle
**"Deterministic Shell, Probabilistic Core"**:
- Code handles deterministic workflows, permissions, and identity.
- AI handles judgment, reasoning, and synthesis where variability exists.
- Code validates output against strict schemas (Zod).
- Humans approve all consequential actions before database commitment.

---

## 2. Priority Agentic Opportunities (Scored & Ranked)

### Tier 1 — Immediate Build (High ROI, Low Risk, Zero LLM Token Waste)
1. **Fee Payment Reminder Agent (Score: 28/30 — #1 Priority)**
   - *Nature*: Autonomous monitoring agent (Deterministic SQL + Template Fanout).
   - *Function*: Daily 08:00 EAT scan of `student_fee_accounts` WHERE `balance > 0`. Categorizes by delinquency tier (1–14 days, 15–30 days, 30+ days).
   - *Actions*: Dispatches in-app reminders via `create_event_and_fan_out()`. Escalates chronic non-payment (>60 days) to the Principal's attention queue.
   - *Cost*: \$0 ongoing AI cost (pure SQL + fanout RPC).
2. **Attendance Sentinel Agent (Score: 26/30)**
   - *Nature*: Proactive monitoring agent (Deterministic SQL).
   - *Function*: Daily 11:00 EAT scan of `attendance_sessions`. Detects 3+ consecutive unexcused absences, drops below 80% monthly attendance, or unsubmitted class registers.
   - *Actions*: Alerts Class Teacher and Principal with specific evidence citations.
3. **Payroll Pre-Approval Validation Report (Score: 25/30)**
   - *Nature*: Copilot verification agent (Deterministic Arithmetic).
   - *Function*: Cross-checks PAYE against URA 2026 bands, validates NSSF Cap 222 limits, and flags salary swings >15% vs prior run before the Principal finalizes payroll.

### Tier 2 — Next Build (LLM-Grounded Synthesis with Human Gates)
4. **LLM-Backed Parent Update Composer (Score: 24/30)**
   - *Seam*: Replaces the template engine in `src/modules/communication/aiDraftService.ts` via the existing `AiDraftProvider` interface with a Gemini Flash implementation.
   - *Safety Invariants*: Consumes ONLY `parent_visible` approved observations, redacts currency/amounts, strips diagnostic terms, and enforces `requiresHumanApproval: true`.
5. **End-of-Term Report Card Narrative Drafter (Score: 28/30 Value)**
   - *Function*: Compiles per-student attendance, qualitative observations, intervention outcomes, and assignment evidence to draft narrative progress comments for teacher review and editing.

---

## 3. Governance, Security & Non-Negotiable Invariants

1. **Zero AI Grading Law**: AI is strictly prohibited from assigning numeric marks, scores, percentages, or report card grades. AI may only extract qualitative observations and draft scaffolding strategies.
2. **Human-in-the-Loop Publication Gate**: Enforced by PostgreSQL triggers (`trg_fn_enforce_assignment_ai_publication_gate`) and CHECK constraints. No AI draft may reach `published` or `active` status without a human approver ID.
3. **Server-Side API Boundary**: All model provider keys (Gemini API) reside strictly in Supabase Edge Functions or Vault. Zero client-side API keys in Vite bundles.
4. **Idempotency & Anti-Spam**: Every automated agent must check `reminder_history` / `agent_activity_logs` before firing to eliminate duplicate messages.

---

*Refer to the full audit document for detailed schema DDL, cost breakdowns, and step-by-step agent loop specifications.*
