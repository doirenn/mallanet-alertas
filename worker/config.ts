export const TIMEZONE_DEFAULT = "America/Lima";

export const LATAM_COUNTRY_CODES = [
  "PE",
  "CO",
  "EC",
  "CL",
  "MX",
  "GT",
  "SV",
  "HN",
  "NI",
  "CR",
  "PA",
  "BO",
  "AR",
  "VE",
  "BR",
] as const;

export type LatamCountryCode = (typeof LATAM_COUNTRY_CODES)[number];

export const THRESHOLDS = {
  latamReviewMin: 4.5,
  latamAutoMin: 6.0,
  worldReviewMin: 6.5,
  worldAutoMin: 7.0,
  aftershockSkipMax: 5.0,
  aftershockMaxKm: 100,
  aftershockMaxHours: 6,
} as const;

export const NEVER_AUTO_PAGER = ["orange", "red"] as const;

export const COPY_FORBIDDEN = [
  "victima",
  "víctima",
  "muerto",
  "muertos",
  "fallecid",
  "herido",
  "colapso",
  "derrumbe",
  "evacu",
  "hay tsunami",
];

export const USER_AGENT = "MallanetAlertPublisher/0.1 (+https://mallanet)";
