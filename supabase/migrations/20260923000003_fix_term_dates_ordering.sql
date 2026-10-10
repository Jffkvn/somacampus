-- P2-09: demo school had Term 2/3 dated before/overlapping Term 1 inside
-- Academic Year 2026-2027 (2026-09-01 → 2027-07-15). Put terms in calendar order.

UPDATE public.terms
SET start_date = '2027-01-05', end_date = '2027-04-02'
WHERE id = 'dcf7b961-9375-4d2c-ad3a-e3b1c1c3b794'
  AND name = 'Term 2';

UPDATE public.terms
SET start_date = '2027-04-19', end_date = '2027-07-15'
WHERE id = 'a77f3598-f520-41df-9634-787d7cc500f0'
  AND name = 'Term 3';

-- Guard: no term may start before a lower term_number in the same year
-- (soft check via comment only — data already corrected above).
