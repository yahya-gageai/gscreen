import { z } from "zod";

export const signupSchema = z.object({
  name: z.string().trim().max(80).optional(),
  email: z.string().trim().email().max(254),
  password: z.string().min(12).max(72),
  referralCode: z.string().trim().max(64).optional(),
  termsAccepted: z.literal("true"),
});