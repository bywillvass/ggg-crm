-- Tours: a parent tour event with squad sub-events (eg Elite Neon Cup Athens 2027 -> U14, U16, TBC).
-- Budget, invoices, staff, travellers, rooming and plan live on the parent event.
-- Players live in their squad event. Every new table is admin only.

-- ── Squads ──────────────────────────────────────────────────────────────────
ALTER TABLE events ADD COLUMN IF NOT EXISTS squad_code text;  -- 'U14', 'U16', 'TBC' on squad sub-events
ALTER TABLE events ADD COLUMN IF NOT EXISTS supplier text;    -- eg 'YellowFields - Giannis Sotiropoulos'
ALTER TABLE events ADD COLUMN IF NOT EXISTS tournament_start date;
ALTER TABLE events ADD COLUMN IF NOT EXISTS tournament_end date;

-- The app already offers 'parent' as a relationship, but the original check rejected it
ALTER TABLE player_contacts DROP CONSTRAINT IF EXISTS player_contacts_relationship_check;
ALTER TABLE player_contacts ADD CONSTRAINT player_contacts_relationship_check
  CHECK (relationship IN ('parent', 'mother', 'father', 'guardian', 'self', 'other'));

-- Tour-specific details per player in a squad. Kept out of event_participants because
-- coaches can read that table and these rows include money.
CREATE TABLE tour_entries (
  participant_id uuid PRIMARY KEY REFERENCES event_participants(id) ON DELETE CASCADE,
  tour_status text CHECK (tour_status IN (
    'Invited to trial', 'Trialled', 'Offered', 'Selected', 'Deposit invoiced',
    'Deposit paid', 'Waitlist', 'Declined', 'Withdrawn')),
  travelling_parent_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  extra_parent_id uuid REFERENCES contacts(id) ON DELETE SET NULL,
  siblings_travelling int NOT NULL DEFAULT 0 CHECK (siblings_travelling >= 0),
  fee_override_cents int,
  discount_cents int NOT NULL DEFAULT 0,
  jersey_no text,
  flights text CHECK (flights IN ('Own arrangements', 'Group booking', 'To confirm')),
  passports_received text CHECK (passports_received IN ('All received', 'Some received', 'Not received')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz
);
CREATE TRIGGER tour_entries_updated_at BEFORE UPDATE ON tour_entries
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── Budget ──────────────────────────────────────────────────────────────────
CREATE TABLE tour_settings (
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  key text NOT NULL,
  value text,
  label text NOT NULL,
  section text NOT NULL CHECK (section IN ('tour_dates', 'group', 'costs', 'revenue')),
  is_estimate bool NOT NULL DEFAULT false,
  note text,
  sort_order int NOT NULL DEFAULT 0,
  updated_at timestamptz,
  PRIMARY KEY (event_id, key)
);
CREATE TRIGGER tour_settings_updated_at BEFORE UPDATE ON tour_settings
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

CREATE TABLE tour_cost_lines (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  section text NOT NULL CHECK (section IN ('players', 'parents', 'staff', 'one_off')),
  label text NOT NULL DEFAULT 'New cost',
  per_person_aud numeric NOT NULL DEFAULT 0,
  people_basis text NOT NULL DEFAULT 'fixed' CHECK (people_basis IN ('players', 'parents', 'staff', 'travellers', 'fixed')),
  people_fixed numeric NOT NULL DEFAULT 1,
  note text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── Invoices (reuse the existing table) ─────────────────────────────────────
ALTER TYPE invoice_status ADD VALUE IF NOT EXISTS 'check_xero';
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS invoice_type text
  CHECK (invoice_type IN ('Deposit', 'Instalment', 'Balance', 'Other'));
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS traveller text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS xero_description text;
ALTER TABLE invoices ADD COLUMN IF NOT EXISTS paid_on date;
CREATE INDEX IF NOT EXISTS invoices_player_idx ON invoices(player_id);
CREATE INDEX IF NOT EXISTS invoices_event_idx ON invoices(event_id);

-- ── Plan (reuse tasks) ──────────────────────────────────────────────────────
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS ref text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS phase text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS due_label text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS owner text;
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS status text
  CHECK (status IN ('Pending', 'In progress', 'Booked', 'Ongoing', 'Done'));
ALTER TABLE tasks ADD COLUMN IF NOT EXISTS priority text CHECK (priority IN ('HIGH', 'MED', 'LOW'));

-- ── Staff ───────────────────────────────────────────────────────────────────
CREATE TABLE tour_staff (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  role text NOT NULL DEFAULT 'Head coach',
  name text,
  status text NOT NULL DEFAULT 'To find' CHECK (status IN ('Confirmed', 'Invited', 'To find')),
  squad text,
  email text,
  phone text,
  notes text,
  sort_order int NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ── Travellers (manifest) ───────────────────────────────────────────────────
-- Rows are derived from the squads and staff; this table only holds the details typed in.
-- kind: player | parent | extra_parent | sibling | staff. idx numbers siblings (1, 2, ...).
CREATE TABLE tour_travellers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  participant_id uuid REFERENCES event_participants(id) ON DELETE CASCADE,
  staff_id uuid REFERENCES tour_staff(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('player', 'parent', 'extra_parent', 'sibling', 'staff')),
  idx int NOT NULL DEFAULT 1,
  name text,
  dob date,
  passport_number text,
  passport_expiry date,
  nationality text,
  booking_ref text,
  outbound_flight text,
  outbound_date date,
  return_flight text,
  return_date date,
  notes text,
  updated_at timestamptz,
  CHECK (participant_id IS NOT NULL OR staff_id IS NOT NULL)
);
CREATE UNIQUE INDEX tour_travellers_participant_uniq ON tour_travellers(participant_id, kind, idx) WHERE participant_id IS NOT NULL;
CREATE UNIQUE INDEX tour_travellers_staff_uniq ON tour_travellers(staff_id) WHERE staff_id IS NOT NULL;
CREATE TRIGGER tour_travellers_updated_at BEFORE UPDATE ON tour_travellers
  FOR EACH ROW EXECUTE FUNCTION set_updated_at();

-- ── Rooming ─────────────────────────────────────────────────────────────────
CREATE TABLE tour_rooms (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id uuid NOT NULL REFERENCES events(id) ON DELETE CASCADE,
  participant_id uuid UNIQUE REFERENCES event_participants(id) ON DELETE CASCADE,
  staff_id uuid UNIQUE REFERENCES tour_staff(id) ON DELETE CASCADE,
  room_requested text CHECK (room_requested IN ('Player room (shared)', 'Twin', 'Triple', 'Quad', 'Two rooms', 'Single')),
  special_requests text,
  CHECK (participant_id IS NOT NULL OR staff_id IS NOT NULL)
);

-- ── RLS: admin only ─────────────────────────────────────────────────────────
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['tour_entries', 'tour_settings', 'tour_cost_lines', 'tour_staff', 'tour_travellers', 'tour_rooms'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('CREATE POLICY "admin_all" ON %I FOR ALL TO authenticated USING (public.current_role() = ''admin'') WITH CHECK (public.current_role() = ''admin'')', t);
  END LOOP;
END $$;
