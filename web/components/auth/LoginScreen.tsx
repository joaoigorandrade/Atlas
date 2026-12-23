"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { InkDots } from "@/components/Pending";
import Bookplate from "@/components/onboarding/Bookplate";
import Button from "@/components/ui/Button";
import { fieldStyle } from "@/components/ui/field";
import { color, kicker, radius, type } from "@/lib/theme";
import { useT } from "@/lib/i18n";
import { forgetTab } from "@/lib/landing";

const STRINGS = {
  en: {
    kicker: "Atlas · learn anything",
    linkError:
      "That confirmation link expired or was already used — sign in again below.",
    confirmUnavailable:
      "We couldn't check that link just now — nothing is wrong with your account. Try the link again, or sign in below.",
    enterEmail: "Enter the email for your account.",
    passwordMin: "Password must be at least 6 characters.",
    accountExists: "There's already an account with this email — sign in instead.",
    signInTitle: "Open your atlas",
    signUpTitle: "Start your atlas",
    signInSubtitle: "Your maps, your streak and your progress are where you left them.",
    signUpSubtitle: "Your maps, your streak and your progress will live here.",
    badCredentials: "That email and password don't match an account.",
    unconfirmed: "Confirm your email first. The link is in your inbox.",
    tooMany: "Too many tries at once. Wait a minute and try again.",
    email: "Email",
    password: "Password",
    confirmEmailTitle: "Confirm your email",
    confirmEmailBody: (email: string) =>
      `We sent a confirmation link to ${email}. Open it to activate your account, then come back and sign in.`,
    emailPlaceholder: "you@example.com",
    signingIn: "Signing in",
    creatingAccount: "Creating account",
    signIn: "Sign in →",
    createAccount: "Create account →",
    newToAtlas: "New to Atlas?",
    createAnAccount: "Create an account",
    alreadyHaveAccount: "Already have an account?",
    signInLink: "Sign in",
  },
  "pt-BR": {
    kicker: "Atlas · aprenda de tudo",
    linkError:
      "Esse link de confirmação expirou ou já foi usado — entre novamente abaixo.",
    confirmUnavailable:
      "Não conseguimos verificar esse link agora — não há nada de errado com sua conta. Tente o link de novo, ou entre abaixo.",
    enterEmail: "Digite o e-mail da sua conta.",
    passwordMin: "A senha precisa ter pelo menos 6 caracteres.",
    accountExists: "Já existe uma conta com esse e-mail — entre por ela.",
    signInTitle: "Abra seu atlas",
    signUpTitle: "Comece seu atlas",
    signInSubtitle: "Seus mapas, sua sequência e seu progresso estão onde você deixou.",
    signUpSubtitle: "Seus mapas, sua sequência e seu progresso vão morar aqui.",
    badCredentials: "Esse e-mail e senha não correspondem a uma conta.",
    unconfirmed: "Confirme seu e-mail primeiro. O link está na sua caixa de entrada.",
    tooMany: "Tentativas demais de uma vez. Espere um minuto e tente de novo.",
    email: "E-mail",
    password: "Senha",
    confirmEmailTitle: "Confirme seu e-mail",
    confirmEmailBody: (email: string) =>
      `Enviamos um link de confirmação para ${email}. Abra-o para ativar sua conta e depois volte para entrar.`,
    emailPlaceholder: "voce@exemplo.com",
    signingIn: "Entrando",
    creatingAccount: "Criando conta",
    signIn: "Entrar →",
    createAccount: "Criar conta →",
    newToAtlas: "Novo no Atlas?",
    createAnAccount: "Criar uma conta",
    alreadyHaveAccount: "Já tem uma conta?",
    signInLink: "Entrar",
  },
} as const;

interface LoginScreenProps {
  /**
   * The `?error=` /auth/confirm redirected with. `link`/`expired` mean the link
   * itself is spent; `unavailable` means we couldn't check it — which is worth
   * saying differently, because "your link expired" is a lie that makes a
   * learner give up on a link that would work in a minute.
   */
  notice?: string;
}

type Mode = "signin" | "signup";
type Status = "idle" | "working" | "sent" | "error";

export default function LoginScreen({ notice }: LoginScreenProps) {
  const t = useT(STRINGS);
  const noticeText =
    notice === "unavailable"
      ? t.confirmUnavailable
      : notice === "link" || notice === "expired"
        ? t.linkError
        : "";
  const [mode, setMode] = useState<Mode>("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<Status>("idle");
  // Null means "nothing has happened yet, so show the notice we arrived with".
  // Seeding this from `noticeText` instead froze the sentence at the language
  // of the first render — `LanguageProvider` resolves the real language in an
  // effect, so the notice stayed pt-BR on an English browser while every other
  // string on the screen switched.
  const [message, setMessage] = useState<string | null>(null);
  const shownMessage = message ?? noticeText;

  /** GoTrue answers in English whatever the learner reads; the ones a person
   *  meets have a line of their own, by code. */
  const explain = (error: { code?: string; message: string }) =>
    error.code === "invalid_credentials"
      ? t.badCredentials
      : error.code === "email_not_confirmed"
        ? t.unconfirmed
        : error.code?.startsWith("over_")
          ? t.tooMany
          : error.message;

  const submit = () => {
    const address = email.trim();
    if (!address || !address.includes("@")) {
      setStatus("error");
      setMessage(t.enterEmail);
      return;
    }
    if (password.length < 6) {
      setStatus("error");
      setMessage(t.passwordMin);
      return;
    }

    setStatus("working");
    setMessage("");
    const supabase = createClient();

    if (mode === "signin") {
      void supabase.auth
        .signInWithPassword({ email: address, password })
        .then(({ error }) => {
          if (error) {
            setStatus("error");
            setMessage(explain(error));
          } else {
            // Full navigation so middleware sees the fresh session cookies.
            forgetTab();
            window.location.assign("/");
          }
        });
    } else {
      void supabase.auth
        .signUp({
          email: address,
          password,
          options: {
            emailRedirectTo: `${window.location.origin}/auth/confirm`,
          },
        })
        .then(({ data, error }) => {
          if (error) {
            setStatus("error");
            setMessage(explain(error));
          } else if (data.user?.identities?.length === 0) {
            // GoTrue's answer for an address that already has an account: a
            // fake 200 and no email, so "we sent a link" would be a lie.
            setStatus("error");
            setMessage(t.accountExists);
          } else if (data.session) {
            // Email confirmation disabled — signed in immediately.
            forgetTab();
            window.location.assign("/");
          } else {
            // Email confirmation required — user must click the link.
            setStatus("sent");
          }
        });
    }
  };

  const switchMode = (next: Mode) => {
    setMode(next);
    setStatus("idle");
    // "" rather than null: switching modes deliberately clears the arrival
    // notice, where null would bring it back.
    setMessage("");
  };

  const working = status === "working";

  return (
    <Bookplate
      width={480}
      kicker={t.kicker}
      title={mode === "signin" ? t.signInTitle : t.signUpTitle}
    >
      <div
        style={{
          ...type.body,
          textAlign: "center",
          textWrap: "balance",
          color: color.inkMuted,
          margin: "-16px 0 28px",
        }}
      >
        {mode === "signin" ? t.signInSubtitle : t.signUpSubtitle}
      </div>

      {status === "sent" ? (
        <div role="status" style={{ ...noteStyle, ...sentStyle }}>
          <div style={{ ...type.heading, marginBottom: 4 }}>{t.confirmEmailTitle}</div>
          {t.confirmEmailBody(email.trim())}
        </div>
      ) : (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            submit();
          }}
        >
          <label style={labelStyle}>
            {t.email}
            <input
              className="at-field"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={t.emailPlaceholder}
              type="email"
              name="email"
              autoComplete="username"
              autoFocus
              style={inputStyle}
            />
          </label>
          <label style={labelStyle}>
            {t.password}
            <input
              className="at-field"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              type="password"
              name="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              style={inputStyle}
            />
          </label>

          {shownMessage && (
            <div role="alert" style={{ ...noteStyle, marginBottom: 18 }}>
              {shownMessage}
            </div>
          )}

          <Button
            type="submit"
            aria-busy={working}
            onClick={working ? (e) => e.preventDefault() : undefined}
            style={{
              marginTop: 6,
              cursor: working ? "default" : "pointer",
              display: "inline-flex",
              alignItems: "center",
              justifyContent: "center",
              gap: 10,
            }}
          >
            {working ? (
              <>
                {mode === "signin" ? t.signingIn : t.creatingAccount}
                <InkDots size={4} tone={color.accentInk} />
              </>
            ) : mode === "signin" ? (
              t.signIn
            ) : (
              t.createAccount
            )}
          </Button>

          <div
            style={{
              ...type.note,
              marginTop: 20,
              color: color.inkMuted,
              textAlign: "center",
            }}
          >
            {mode === "signin" ? t.newToAtlas : t.alreadyHaveAccount}{" "}
            <button
              className="at-press"
              type="button"
              onClick={() => switchMode(mode === "signin" ? "signup" : "signin")}
              style={linkStyle}
            >
              {mode === "signin" ? t.createAnAccount : t.signInLink}
            </button>
          </div>
        </form>
      )}
    </Bookplate>
  );
}

const labelStyle = {
  ...kicker(12, "0.08em", color.inkMuted),
  display: "block",
  marginBottom: 16,
} as const;

// The label's capitals are inherited; what is typed into it is not.
const inputStyle = {
  ...fieldStyle,
  marginTop: 6,
  letterSpacing: 0,
  textTransform: "none",
} as const;

const noteStyle = {
  ...type.note,
  color: color.amberInk,
  background: color.amberBg,
  border: "1px solid rgba(var(--amber-ink),.2)",
  borderRadius: radius.control,
  padding: "11px 15px",
} as const;

const sentStyle = {
  color: color.accent,
  background: color.successBg,
  border: "1px solid rgba(var(--accent),.22)",
  padding: "18px 20px",
} as const;

const linkStyle = {
  border: "none",
  background: "transparent",
  padding: 0,
  fontSize: "inherit",
  color: color.accent,
  cursor: "pointer",
  textDecoration: "underline",
  textDecorationThickness: 1,
  textUnderlineOffset: 3,
} as const;
