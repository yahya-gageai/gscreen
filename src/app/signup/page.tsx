import Link from "next/link";
import { AuthForm } from "@/app/auth-form";

export default function SignupPage() {
  return <main><section className="card"><h1>Create an account</h1><AuthForm mode="signup" /><p>Already registered? <Link href="/login">Sign in</Link></p></section></main>;
}
