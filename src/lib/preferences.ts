import { z } from 'zod';
import { currencyCode, quoteSchema } from './currency';

export const preferencesSchema=z.object({
  baseCurrency:currencyCode.default('INR'),recentCurrencies:z.array(currencyCode).max(12).default([]),
  rates:z.record(z.string().max(40),quoteSchema).refine(r=>Object.keys(r).length<=50000,'Too many saved exchange rates.').default({}),
  budgetQuote:quoteSchema.optional(),displayName:z.string().trim().max(80).optional(),usage:z.enum(['personal','both']).optional(),
  onboarding:z.object({version:z.literal(1),completedAt:z.number().int().positive()}).optional(),
});
export type Preferences=z.infer<typeof preferencesSchema>;
export const defaultPreferences=():Preferences=>({baseCurrency:'INR',recentCurrencies:[],rates:{}});
