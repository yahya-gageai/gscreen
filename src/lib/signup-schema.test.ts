import { describe, expect, it } from "vitest";
import { signupSchema } from "./signup-schema";

const validSignup = {
  email: "member@example.test",
  password: "correct-horse-battery",
  termsAccepted: "true",
};

describe("signup consent validation", () => {
  it("accepts signup only when the adult and terms checkbox is checked", () => {
    expect(signupSchema.safeParse(validSignup).success).toBe(true);
    expect(signupSchema.safeParse({ ...validSignup, termsAccepted: "on" }).success).toBe(false);
    expect(signupSchema.safeParse({ email: validSignup.email, password: validSignup.password }).success).toBe(false);
  });
});