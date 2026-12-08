// Every calculated number on the tour page comes from this file.
// Nothing here is stored: the page reads settings, squads and invoices and runs these.

// ─── Dropdowns ───────────────────────────────────────────────────────────────

export const TOUR_STATUSES = [
  "Invited to trial", "Trialled", "Offered", "Selected", "Deposit invoiced",
  "Deposit paid", "Waitlist", "Declined", "Withdrawn",
] as const
export type TourStatus = (typeof TOUR_STATUSES)[number]

// Only these count towards a squad
export const COUNTING_STATUSES: readonly TourStatus[] = ["Selected", "Deposit invoiced", "Deposit paid"]

// Keeps the event's attendance status in line with the tour status
export function attendanceStatusFor(s: TourStatus): "confirmed" | "invited" | "declined" {
  if (COUNTING_STATUSES.includes(s)) return "confirmed"
  if (s === "Declined" || s === "Withdrawn") return "declined"
  return "invited"
}

export const STATES = ["NSW", "VIC", "QLD", "SA", "WA", "ACT", "TAS", "NT"] as const
export const FLIGHTS = ["Own arrangements", "Group booking", "To confirm"] as const
export const PASSPORTS = ["All received", "Some received", "Not received"] as const
export const INVOICE_TYPES = ["Deposit", "Instalment", "Balance", "Other"] as const
export const TASK_STATUSES = ["Pending", "In progress", "Booked", "Ongoing", "Done"] as const
export const PRIORITIES = ["HIGH", "MED", "LOW"] as const
export const STAFF_STATUSES = ["Confirmed", "Invited", "To find"] as const
export const ROOM_TYPES = ["Player room (shared)", "Twin", "Triple", "Quad", "Two rooms", "Single"] as const
export type RoomType = (typeof ROOM_TYPES)[number]

// Tour invoice statuses map onto the CRM's invoice_status enum
export const INVOICE_STATUS_LABELS = {
  paid: "Paid",
  part_paid: "Part paid",
  sent: "Unpaid",
  check_xero: "Check Xero",
} as const
export type TourInvoiceStatus = keyof typeof INVOICE_STATUS_LABELS

// ─── Settings ────────────────────────────────────────────────────────────────

export type Settings = {
  precamp_nights: number
  package_nights: number
  staff_trip_days: number
  u14_squads: number
  u14_players_per_squad: number
  u16_squads: number
  u16_players_per_squad: number
  parents_per_player: number
  head_coaches: number
  technical_directors: number
  managers: number
  social_media_managers: number
  eur_aud_rate: number
  precamp_eur_pppn: number
  package_eur_pppn: number
  parent_package_eur_pppn: number
  free_places_per_squad: number
  precamp_transport_eur: number
  precamp_friendlies_eur: number
  registration_per_squad_aud: number
  player_kit_aud: number
  staff_kit_aud: number
  staff_airfare_aud: number
  staff_insurance_aud: number
  staff_daily_rate_aud: number
  pre_departure_camp_aud: number
  admin_overhead_aud: number
  contingency_pct: number
  player_fee_aud: number
  parent_fee_aud: number
  deposit_per_traveller_aud: number
  sibling_discount_pct: number
  sponsorship_aud: number
  fundraiser_aud: number
  indicative_airfare_aud: number
}

// Settings rows hold text (dates live there too); numbers are parsed here
export function parseSettings(rows: { key: string; value: string | null }[]): Settings {
  const map = Object.fromEntries(rows.map((r) => [r.key, r.value]))
  const num = (k: keyof Settings) => {
    const n = Number(String(map[k] ?? "").replace(/[$,\s]/g, ""))
    return Number.isFinite(n) ? n : 0
  }
  const keys: (keyof Settings)[] = [
    "precamp_nights", "package_nights", "staff_trip_days", "u14_squads", "u14_players_per_squad",
    "u16_squads", "u16_players_per_squad", "parents_per_player", "head_coaches", "technical_directors",
    "managers", "social_media_managers", "eur_aud_rate", "precamp_eur_pppn", "package_eur_pppn",
    "parent_package_eur_pppn", "free_places_per_squad", "precamp_transport_eur", "precamp_friendlies_eur",
    "registration_per_squad_aud", "player_kit_aud", "staff_kit_aud", "staff_airfare_aud",
    "staff_insurance_aud", "staff_daily_rate_aud", "pre_departure_camp_aud", "admin_overhead_aud",
    "contingency_pct", "player_fee_aud", "parent_fee_aud", "deposit_per_traveller_aud",
    "sibling_discount_pct", "sponsorship_aud", "fundraiser_aud", "indicative_airfare_aud",
  ]
  return Object.fromEntries(keys.map((k) => [k, num(k)])) as Settings
}

// ─── Budget (full squads) ────────────────────────────────────────────────────

export type CostSection = "players" | "parents" | "staff" | "one_off"
export const COST_SECTION_LABELS: Record<CostSection, string> = {
  players: "Players",
  parents: "Parents",
  staff: "Staff",
  one_off: "One-off",
}

export type PeopleBasis = "players" | "parents" | "staff" | "travellers" | "fixed"

export type CustomCostLine = {
  id: string
  section: CostSection
  label: string
  per_person_aud: number
  people_basis: PeopleBasis
  people_fixed: number
  note: string | null
}

export type CostLine = {
  id: string
  section: CostSection
  label: string
  perPerson: number
  people: number
  total: number
  custom?: CustomCostLine
}

export function derived(s: Settings) {
  const totalPlayers = s.u14_squads * s.u14_players_per_squad + s.u16_squads * s.u16_players_per_squad
  const totalParents = totalPlayers * s.parents_per_player
  const totalStaff = s.head_coaches + s.technical_directors + s.managers + s.social_media_managers
  const squads = s.u14_squads + s.u16_squads
  const travellers = totalPlayers + totalParents + totalStaff
  return { totalPlayers, totalParents, totalStaff, squads, travellers }
}

export function budget(s: Settings, custom: CustomCostLine[] = []) {
  const d = derived(s)
  const rate = s.eur_aud_rate
  const precamp = s.precamp_eur_pppn * s.precamp_nights * rate
  const pkg = s.package_eur_pppn * s.package_nights * rate
  const parentPkg = s.parent_package_eur_pppn * s.package_nights * rate
  const freePlaces = Math.min(d.totalStaff, s.free_places_per_squad * d.squads)

  const line = (id: string, section: CostSection, label: string, perPerson: number, people: number): CostLine =>
    ({ id, section, label, perPerson, people, total: perPerson * people })

  const builtIn: CostLine[] = [
    line("p_precamp", "players", "Pre-camp accommodation", precamp, d.totalPlayers),
    line("p_package", "players", "Elite Neon Cup package", pkg, d.totalPlayers),
    line("p_kit", "players", "Kit pack", s.player_kit_aud, d.totalPlayers),
    line("pa_precamp", "parents", "Pre-camp accommodation", precamp, d.totalParents),
    line("pa_package", "parents", "Elite Neon Cup parent rate", parentPkg, d.totalParents),
    line("s_precamp", "staff", "Pre-camp accommodation", precamp, d.totalStaff),
    line("s_package", "staff", "Elite Neon Cup package", pkg, d.totalStaff),
    line("s_free", "staff", "Less free places", -pkg, freePlaces),
    line("s_air", "staff", "Airfares", s.staff_airfare_aud, d.totalStaff),
    line("s_ins", "staff", "Travel insurance", s.staff_insurance_aud, d.totalStaff),
    line("s_daily", "staff", "Daily payments", s.staff_daily_rate_aud * s.staff_trip_days, d.totalStaff),
    line("s_kit", "staff", "Kit pack", s.staff_kit_aud, d.totalStaff),
    line("o_reg", "one_off", "Team registration", s.registration_per_squad_aud, d.squads),
    line("o_transport", "one_off", "Pre-camp ground transport", s.precamp_transport_eur * rate, 1),
    line("o_friendlies", "one_off", "Pre-camp friendlies and ground hire", s.precamp_friendlies_eur * rate, 1),
    line("o_camp", "one_off", "Pre-departure training camp", s.pre_departure_camp_aud, 1),
    line("o_admin", "one_off", "Admin and business overhead", s.admin_overhead_aud, 1),
  ]

  const basisPeople = (b: PeopleBasis, fixed: number) =>
    b === "players" ? d.totalPlayers
      : b === "parents" ? d.totalParents
        : b === "staff" ? d.totalStaff
          : b === "travellers" ? d.travellers
            : fixed
  const customLines: CostLine[] = custom.map((c) => ({
    ...line(c.id, c.section, c.label, c.per_person_aud, basisPeople(c.people_basis, c.people_fixed)),
    custom: c,
  }))

  const lines = [...builtIn, ...customLines]
  const subtotal = (sec: CostSection) => lines.filter((l) => l.section === sec).reduce((a, l) => a + l.total, 0)
  const subtotals: Record<CostSection, number> = {
    players: subtotal("players"),
    parents: subtotal("parents"),
    staff: subtotal("staff"),
    one_off: subtotal("one_off"),
  }
  const costBeforeContingency = subtotals.players + subtotals.parents + subtotals.staff + subtotals.one_off
  const contingency = costBeforeContingency * s.contingency_pct
  const totalCost = costBeforeContingency + contingency
  const avgPerTraveller = d.travellers ? totalCost / d.travellers : 0

  return { ...d, lines, subtotals, costBeforeContingency, contingency, totalCost, avgPerTraveller }
}

export type Budget = ReturnType<typeof budget>

// ─── P&L ─────────────────────────────────────────────────────────────────────

export function pnl(s: Settings, b: Budget, fees?: { player: number; parent: number }) {
  const playerFee = fees?.player ?? s.player_fee_aud
  const parentFee = fees?.parent ?? s.parent_fee_aud
  const feeRevenue = b.totalPlayers * playerFee + b.totalParents * parentFee
  const revenue = feeRevenue + s.sponsorship_aud + s.fundraiser_aud
  const grossSurplus = revenue - b.costBeforeContingency
  const netSurplus = grossSurplus - b.contingency
  const payers = b.totalPlayers + b.totalParents
  const breakEven = payers ? (b.costBeforeContingency - s.sponsorship_aud - s.fundraiser_aud) / payers : 0
  const breakEvenWithContingency = payers ? (b.totalCost - s.sponsorship_aud - s.fundraiser_aud) / payers : 0
  const costPerPlayer = b.totalPlayers ? b.subtotals.players / b.totalPlayers : 0
  const costPerParent = b.totalParents ? b.subtotals.parents / b.totalParents : 0
  return {
    playerFee,
    parentFee,
    feeRevenue,
    revenue,
    grossSurplus,
    grossPct: revenue ? grossSurplus / revenue : 0,
    netSurplus,
    netPct: revenue ? netSurplus / revenue : 0,
    breakEven,
    breakEvenWithContingency,
    costPerPlayer,
    costPerParent,
    playerMargin: playerFee - costPerPlayer,
    parentMargin: parentFee - costPerParent,
    familyAllIn: playerFee + s.indicative_airfare_aud,
  }
}

export const SENSITIVITY_FEES = [3500, 4000, 4500, 5000, 5500]

// ─── Live squads ─────────────────────────────────────────────────────────────

export type SquadMember = {
  tourStatus: TourStatus | null
  hasTravellingParent: boolean
  hasExtraParent: boolean
  siblings: number
  feeOverride: number | null // AUD per person
  discount: number // AUD
  invoices: { amount: number; status: string }[]
}

export function counts(m: Pick<SquadMember, "tourStatus">) {
  return m.tourStatus !== null && COUNTING_STATUSES.includes(m.tourStatus)
}

export function memberTotals(m: SquadMember, s: Settings) {
  const travelling = 1 + (m.hasTravellingParent ? 1 : 0) + (m.hasExtraParent ? 1 : 0) + m.siblings
  const agreed = (m.feeOverride != null
    ? m.feeOverride * travelling
    : s.player_fee_aud + (travelling - 1) * s.parent_fee_aud) - m.discount
  const invoiced = m.invoices.reduce((a, i) => a + i.amount, 0)
  const paid = m.invoices.filter((i) => i.status === "paid").reduce((a, i) => a + i.amount, 0)
  return {
    travelling,
    agreed,
    invoiced,
    paid,
    leftToInvoice: agreed - invoiced,
    balanceOwing: agreed - paid,
  }
}

// Totals for a squad (or the whole tour). Only counting players add to players,
// travellers and agreed fees; invoices count whoever they belong to.
export function squadTotals(members: SquadMember[], s: Settings, target: number) {
  const counting = members.filter(counts)
  const per = members.map((m) => ({ m, t: memberTotals(m, s) }))
  const countingTotals = per.filter(({ m }) => counts(m)).map(({ t }) => t)
  const sum = (xs: number[]) => xs.reduce((a, x) => a + x, 0)
  const players = counting.length
  const travellers = sum(countingTotals.map((t) => t.travelling))
  const agreed = sum(countingTotals.map((t) => t.agreed))
  const invoiced = sum(per.map(({ t }) => t.invoiced))
  const paid = sum(per.map(({ t }) => t.paid))
  return {
    target,
    players,
    withInvoice: members.filter((m) => m.invoices.length > 0).length,
    withPayment: members.filter((m) => m.invoices.some((i) => i.status === "paid")).length,
    spotsLeft: target - players,
    travellers,
    budgetedTravellers: target * (1 + s.parents_per_player),
    agreed,
    invoiced,
    paid,
    stillToInvoice: agreed - invoiced,
    stillOwing: agreed - paid,
  }
}

// Squad targets from the settings
export function squadTarget(code: string | null, s: Settings) {
  if (code === "U14") return s.u14_squads * s.u14_players_per_squad
  if (code === "U16") return s.u16_squads * s.u16_players_per_squad
  return 0
}

// Year of birth must fit the squad's birth years (U14 = 2013/2014, U16 = 2011/2012)
export function yobWarning(yob: number | null, birthYears: number[] | null): string | null {
  if (!birthYears?.length) return null
  if (yob == null) return "Year of birth missing"
  return birthYears.includes(yob) ? null : `Born ${yob}, squad is ${birthYears.join("/")}`
}

// ─── Rooming ─────────────────────────────────────────────────────────────────

export function suggestedRoom(guests: number, isStaff = false): RoomType {
  if (isStaff) return "Single"
  if (guests <= 1) return "Player room (shared)"
  if (guests === 2) return "Twin"
  if (guests === 3) return "Triple"
  if (guests === 4) return "Quad"
  return "Two rooms"
}

// ─── Formatting ──────────────────────────────────────────────────────────────

export function aud(n: number, decimals = 0) {
  const sign = n < 0 ? "-" : ""
  return `${sign}$${Math.abs(n).toLocaleString("en-AU", { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}`
}

export function pct(n: number) {
  return `${(n * 100).toFixed(1)}%`
}
