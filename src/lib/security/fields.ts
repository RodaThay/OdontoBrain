import { z } from "zod";
import { plainText } from "./plain-text";

export const phoneField = z.string().trim().max(32)
  .refine((value) => !value || (/^\+?[\d\s().-]+$/.test(value) && /^\d{8,15}$/.test(value.replace(/\D/g, ""))));
export const amountField = z.number().finite().nonnegative().max(999_999);
export const quantityField = z.number().int().nonnegative().max(Number.MAX_SAFE_INTEGER);
export const clinicalText = (limit: number) => z.string().max(limit).transform(plainText);
