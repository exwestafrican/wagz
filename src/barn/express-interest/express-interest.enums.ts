export enum IncomeSource {
  SALARIED_EMPLOYMENT = 'salaried-employment',
  FREELANCE_CONTRACT = 'freelance-contract',
  BUSINESS_OWNER = 'business-owner',
  MULTIPLE_INCOME_STREAMS = 'multiple-income-streams',
  OTHER = 'other',
}

export enum MonthlyIncomeBand {
  BELOW_200000 = 'below-200000',
  FROM_200000_LESS_THAN_400000 = '200000-less-than-400000',
  FROM_400000_TO_600000 = '400000-600000',
  ABOVE_600000 = 'above-600000',
}

export enum MoveInTiming {
  IMMEDIATELY = 'immediately',
  WITHIN_A_MONTH = 'within-a-month',
  WITHIN_1_3_MONTHS = 'within-1-3-months',
  FLEXIBLE = 'flexible',
}

export enum StayLength {
  LESS_THAN_6_MONTHS = 'less-than-6-months',
  FROM_6_TO_12_MONTHS = '6-12-months',
  FROM_1_TO_2_YEARS = '1-2-years',
  LONG_TERM = 'long-term',
}

export enum LivedWithOthersBefore {
  YES = 'yes',
  NO_FIRST_TIME = 'no-first-time',
}
