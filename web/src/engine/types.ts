// Shapes of web/public/dark-sky/data/engine.json (written by pipeline/build.py). Field names follow PRD 4.3.

export type Group = "GRU" | "Municipal" | "Utility" | "FDOT" | "Private" | "Sports" | "External";
export type SpdCode = "HPS" | "MH" | "LED4000" | "LED3000" | "LED2700" | "PCA590" | "NBA";
export type Term = "direct" | "reflected";
export type Mode = "V" | "scotopic" | "band_415" | "band_480" | "band_555" | "band_590" | "band_680";

export interface Cohort {
  spd: SpdCode;
  u: number; // TM-15 U-rating 0..5
  frac: number;
  lm: number; // lumens per fixture
}

export interface Stock {
  id: string;
  group: Group;
  county: string; // FIPS or "other"
  n: number;
  public: boolean;
  confidence: number;
  owners: Record<string, number | string>;
  tariff: Record<string, number>;
  cohorts: Cohort[];
  spd_mix_provenance?: string;
  kind?: string;               // county-manifest stock id, e.g. "private_residential", "sports"
  hours?: string | null;       // operating hours "HH:MM-HH:MM"; null = dusk to dawn
  burn_hours?: number | null;  // annual operating hours; null = seed burn_hours_per_year
}

export interface CatalogFixture {
  id: string; name: string; category: string; slot: "street" | "commercial" | "residential" | "sports";
  archetype: string; darksky_category: string; spd: SpdCode; u: number; lumens: number; watts: number;
  unit_cost: { value: number; low: number; high: number; provenance: string; ref: string };
  dimming?: { start: string; end: string; dim_level_pct: number };
  motion_only?: boolean;
  hours?: string;
  note?: string;
}

export interface Component {
  id: string;
  kind: "group" | "ring" | "external";
  group?: Group;
  county?: string;
  site?: string;
  ring?: number;
  r0_mi?: number;
  r1_mi?: number;
  stocks: Stock[];
  baseline_flux_V: Record<Term, number>;
  layers: Record<Term, number>;
}

/** VIIRS step detector settings and results (ml/trends.py step_change / trend_rasters). */
export interface StepsMeta {
  alpha: number; critical_f: number; min_step_pct: number; lit_nw: number; floor_nw: number;
  n_lit: number; n_flagged: number; first_year: number; last_year: number;
  /** Flags expected without any real step: if each year's noise were independent, and with the measured year-to-year carry-over. */
  expected_false: number; expected_false_with_memory: number; carry_over: number;
  common_log: number[] | null; common_mode_pct: number[] | null;
  noise_pct: { p25: number; median: number; p75: number };
  detection_at_median_noise: Record<string, number>;
  events: { rises: number; drops: number };
}

/** A group of neighbouring pixels flagged with a step in the same direction (pipeline/viirs_mode.change_events). */
export interface ChangeEvent {
  year: number; pct: number; pixels: number; change: number; lon: number; lat: number; cell: number; near: string; near_km: number;
}

export interface GridMeta {
  west: number; south: number; east: number; north: number;
  res_deg: number; nx: number; ny: number; dx_km: number; dy_km: number;
}

export interface Site {
  id: string;
  name: string;
  lat: number;
  lon: number;
  county: string;
  seed_mag: number;
  seed_bortle: string;
  seed_range?: [number, number];
  role: string;
  reference?: boolean;
  model_mag: number;
  residual: number;
  model_bortle: number;
  contrib: Record<string, Record<Term, number>>;
  /** Where the coordinates came from (docs/adr/0017); starts with UNCONFIRMED when the point may not be the named place. */
  position?: string;
  /** Range of the modeled sky across the neighboring map cells, in magnitudes. */
  nearby_spread?: number;
  /** Public meter readings near the site; null when there are none, undefined in packages built before this was recorded. */
  sqm_near?: { km: number; n: number; places: number; first: string; last: string; median_obs: number; median_residual: number } | null;
}

export interface Log16Meta { file: string; encoding: "log16"; compression: "gzip"; delta: "grid"; lo: number; hi: number; count: number; shape: [number, number] }
export interface Lin16Meta { file: string; encoding: "lin16"; compression: "gzip"; delta: "grid"; layers: { lo: number; hi: number }[]; shape: [number, number]; names?: string[] }

export interface TariffDef {
  type: "energy" | "deemed" | "deemed_daily";
  usd_per_kwh?: number;
  dimming_savings: boolean;
  rate_date: string;
  ref: string;
}

export interface SeedParam { value: number; min?: number; max?: number; unit?: string; provenance: string; ref: string; display_blocked?: boolean }

export interface EngineData {
  version: string;
  built: string;
  mode: "seed" | "viirs";
  data_status: {
    viirs: { loaded: boolean; note: string };
    fdot_rci341: { status: string };
    cityworks: { loaded: boolean; error: string | null };
    calibration: { sqm_stations: number; rmse_mag: number | null; tier2: null };
  };
  grids: { a15: GridMeta; a30: GridMeta; region: GridMeta; b: GridMeta };
  files: {
    baseline_a15: Log16Meta;
    baseline_evening_a15: Log16Meta;
    basis_a30: Log16Meta;
    growth_a30: Lin16Meta;
    fixtures_cat_a15: Lin16Meta;
    county_a15: { file: string; values: string[]; shape: [number, number] };
    mcda_b: Lin16Meta & { excluded?: { applied: boolean; flood?: boolean; fema_coverage?: number | null; cells: number; of: number; by_rule?: Record<string, number> } };
    mcda_b_county: { file: string; values: string[]; shape: [number, number] };
    stargaze_b: Lin16Meta;
    stargaze_b_codes: { file: string; values: string[]; shape: [number, number, number] };   // county, then ground
    viirs_a15?: Log16Meta;
    viirs_trend_a15?: Lin16Meta;
  };
  viirs: null | {
    years: number[]; background_nw: Record<string, Record<string, number>>; county_pct_change: Record<string, number>;
    steps: StepsMeta; events: ChangeEvent[];
  };
  growth_model: {
    method: string; source?: string; median_ape_pct?: number; nochange_median_ape_pct?: number; naive_median_ape_pct?: number;
    rmse_log?: number; nochange_rmse_log?: number; rate_corr?: number; cv_r2?: number;
    lit_change_pct?: Record<"2012-2018" | "2018-2024", number>; n_cells?: number; note?: string;
    importance?: Record<string, number>; deciles_pct_per_yr?: [number, number][];
  };
  physics: {
    kernel_fits: Record<Term, { coeffs: number[]; d_min_km: number; d_max_km: number; max_rel_error: number }>;
    kernel_profile: Record<string, number[]>;
    atmospheres: { turbidity: number; hg_g: number }[];
    band_scatter_ratios: Record<Term, number[]>;
    spectral_factors: Record<Term, Record<Mode, Record<SpdCode, number>>>;
    ulor: Record<string, number>;
    albedo: number;
    L_nat: number;
  };
  anchor: { alpha: number; rmse_mag: number; n_sites: number; method: string; is_calibration: false };
  public_rates: { urban_per_hu: number; rural_per_hu: number; reference_counties: string[]; method: string };
  land?: {
    source: string; parcels: number; qualified_vacant_sales: number; sale_years: [number, number]; assessment_year: number | null;
    categories: Record<string, string>; public_categories: number[]; parcels_file: string;
    county: Record<string, { n_sales: number; median_usd_acre: number | null; p25: number | null; p75: number | null;
      sale_to_just_value: number | null; median_sale_year: number | null }>;
  };
  osm_roads: { segments: number; lit_yes: number };
  sanity: { globe_at_night: { n: number; n_sqm: number; median_residual: number | null; mad: number | null; median_residual_sqm: number | null; mad_sqm: number | null;
    refused_sqm: Record<string, number>; n_sqm_late: number; median_residual_sqm_late: number | null;
    // Repeat readings at one spot are not independent, hence the per-place figures.
    sqm_places: number; sqm_most_at_one_place: number; median_residual_by_place: number | null; sqm_first: string | null; sqm_last: string | null } };
  components: Component[];
  sites: Site[];
  overlay_sites: string[];
  light_domes: { name: string; lat: number; lon: number; population: number }[];
  inventory: {
    by_group: { county: string; group: Group; n: number; confidence: number }[];
    ingest_report: Record<string, unknown>;
    surveyed_points: number;
  };
  trend_seed: Record<string, null | {
    // ADR 0013: the EPAC figures are screenshot grayscale over a 212 x 131 km view; `measured` is calibrated radiance.
    epac: { region_pct: number; region_lit_area_pct: [number, number]; gainesville_pct: number;
      city_of_alachua_pct: number; paynes_prairie_vicinity_pct: number };
    measured: { county_eog_pct: number; county_black_marble_pct: number; region_eog_pct: number; gainesville_pct: number };
  }>;
  ordinance_seed: Record<string, string>;
  county_names: Record<string, string>;
  region_county_names: Record<string, string>;
  seed: {
    engine: Record<string, number | string>;
    engine_provenance: Record<string, string>;
    econ: { params: Record<string, SeedParam>; tariffs: Record<string, TariffDef> };
    spd: Record<SpdCode, Record<string, string>>;
    bortle: { bortle: string; min_mag: string; max_mag: string; label: string }[];
    certification: { code: string; min_zenith_mag: string; notes: string }[];
    mcda: {
      weights: Record<string, { value: number; label: string }>;
      anchors: Record<string, Record<string, number | string>>;
      urban_core_min_population: { value: number };
      site_min_cells: { value: number };
      top_sites: { value: number };
      exclusions?: { wet_max_frac: { value: number }; coast_buffer_km: { value: number }; min_elev_m?: { value: number };
        coastal_flood_max_m?: { value: number }; river_flood_max_m?: { value: number };
        floodplain_max_frac?: { value: number }; max_drive_min?: { value: number } };
      travel?: { origin: { lon: number; lat: number; label: string } };
      land_pricing?: { target_site_acres: { value: number; options: number[] } };
    };
    overlay: {
      lz0: { default_radius_mi: number; radius_options_mi: number[]; spd: SpdCode; motion_only: boolean };
      lz1: { default_radius_mi: number; radius_options_mi: number[]; cct_cap: SpdCode; lm_per_net_acre_cap: number };
      motion_only_equivalent_dim_pct: { value: number };
      ring_edges_mi: number[];
    };
    presets: Record<string, { label: string; ref: string; notes: string; params: Record<string, unknown> }>;
    catalog?: {
      darksky_search_url: string;
      install_allowance: { value: number };
      categories: Record<string, { label: string; icon: string }>;
      fixtures: CatalogFixture[];
    };
  };
}
