import { signIn } from "@/app/auth/actions";
import { Boxes, ShieldCheck } from "lucide-react";
type Props = { searchParams: Promise<{ error?: string; next?: string }> };
export default async function LoginPage({ searchParams }: Props) {
  const params = await searchParams;
  const error = params.error === "credentials" ? "البريد الإلكتروني أو كلمة المرور غير صحيحة." : params.error === "missing" ? "أدخل البريد الإلكتروني وكلمة المرور." : params.error === "callback" ? "تعذر إكمال تسجيل الدخول. حاول مرة أخرى." : "";
  return <main className="auth-page"><section className="auth-card">
    <div className="auth-brand"><div className="auth-logo"><Boxes size={27}/></div><span>ERP OPERATIONS</span></div>
    <p className="auth-kicker">بوابة الدخول الآمن</p><h1>مرحباً بعودتك</h1>
    <p className="auth-subtitle">سجّل الدخول للوصول إلى نظام إدارة التشغيل واللوجستيات.</p>
    {error && <div className="auth-error" role="alert">{error}</div>}
    <form action={signIn} className="auth-form">
      <input type="hidden" name="next" value={params.next ?? "/"}/>
      <label htmlFor="email">البريد الإلكتروني</label><input id="email" name="email" type="email" autoComplete="username" required placeholder="name@company.com" dir="ltr"/>
      <label htmlFor="password">كلمة المرور</label><input id="password" name="password" type="password" autoComplete="current-password" required placeholder="أدخل كلمة المرور" dir="ltr"/>
      <button type="submit">تسجيل الدخول</button>
    </form>
    <div className="auth-foot"><ShieldCheck size={16}/> الدخول متاح للمستخدمين الذين تتم دعوتهم بواسطة مسؤول النظام.</div>
  </section></main>;
}