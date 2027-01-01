import Link from "next/link";
import { AuthForm } from "@/app/auth-form";

export default function LoginPage() {
  return <main><section className="card"><h1>Sign in</h1><AuthForm mode="login" /><p>New here? <Link href="/signup">Create an account</Link></p></section></main>;
}
