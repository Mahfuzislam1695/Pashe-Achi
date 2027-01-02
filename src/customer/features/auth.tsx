'use client'

import {
  APP_LOGO,
  APP_NAME,
  APP_TAGLINE,
  APP_WELCOME,
  FORM_ERROR_PRIORITY,
  loginSchema,
  type MessageCode,
  MOBILE_PATTERN,
  normalizeMobile,
  normalizeReferralCode,
  SERVICE_IDS,
  SERVICE_LABELS,
  signupSchema,
  validateForm,
} from '@/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowLeft, Eye, EyeOff, Gift, Headset, House, LockKeyhole, LogIn, Phone, UserPlus, UserRound } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useState } from 'react'

import { Scene, ServiceArt } from '@/customer/components/banner'
import { DeveloperCredit } from '@/customer/components/developer-credit'
import { SplitHeadline } from '@/customer/components/showcase'
import { AppName, BrandText, ContactDock, Field, FormError, LangToggle, Logo } from '@/customer/components/ui'
import { api } from '@/customer/lib/api'
import { useLang } from '@/customer/lib/i18n'
import { webPaths as paths } from '@/customer/lib/paths'
import { errorCode, queryKeys, useCatalog, useReferralCheck } from '@/customer/lib/queries'

/**
 * The signed-out frame (/login, /signup): the painting of a delivery at the door, the form and the caption. On a wide
 * screen the painting fills the left side with the caption on a plate over its lower edge; on a phone it is a strip
 * above the form, and the caption's tagline and five services show below it.
 */
function AuthShell({ fontClass, children }: { fontClass: string; children: React.ReactNode }) {
  return (
    <main className={`auth-shell mode-web ${fontClass}`}>
      <div className="auth-scene">
        <Link href={paths.entry} className="auth-scene-brand">
          <Logo />
        </Link>
        <Scene name="door" phone="handover" phoneBelow={1024} className="auth-scene-art" sizes="52vw" priority />
      </div>
      <section className="auth-panel">
        <div className="auth-form">{children}</div>
      </section>
      <AuthCaption />
      <ContactDock />
    </main>
  )
}

/** What the brand stands for, its five services and how to reach it. */
function AuthCaption() {
  const { t, lang, text } = useLang()
  const support = useCatalog().data?.support
  return (
    <aside className="auth-caption">
      <p className="auth-welcome">
        <BrandText text={APP_WELCOME[lang]} />
      </p>
      <SplitHeadline text={APP_TAGLINE[lang]} className="auth-tagline" />
      <p className="auth-line">{t('কাঁচা বাজার, বাসা বদল, জরুরী ঔষুধ, পণ্য আদান প্রদান ও LPG — এক জায়গায়।', 'Fresh market, house shifting, emergency medicine, parcel delivery and LPG, in one place.')}</p>
      <ul className="auth-goods">
        {SERVICE_IDS.map(service => (
          <li key={service}>
            <ServiceArt service={service} sizes="70px" />
            <span>{text(SERVICE_LABELS[service])}</span>
          </li>
        ))}
      </ul>
      <div className="auth-caption-foot">
        {support && (
          <a href={`tel:${support.phone}`}>
            <Phone size={14} />
            {support.phone}
          </a>
        )}
        <small>
          © {new Date().getFullYear()} <AppName />
        </small>
        <DeveloperCredit />
      </div>
    </aside>
  )
}

/** Only same-site paths are allowed as a post-login destination; otherwise the home screen. */
const safeNext = () => {
  const next = new URLSearchParams(window.location.search).get('next')
  return next && next.startsWith('/') && !next.startsWith('//') && next !== paths.login && next !== paths.signup ? next : paths.home
}

/** The optional code of the friend who invited them; a whole code is checked at once and names that friend. */
function ReferralCodeField({ value, onChange, invalid }: { value: string; onChange: (event: React.ChangeEvent<HTMLInputElement>) => void; invalid: boolean }) {
  const { t } = useLang()
  const check = useReferralCheck(value).data
  return (
    <div className="auth-referral">
      <Field label={t('রেফার কোড (থাকলে)', 'Referral code (if you have one)')}>
        <div className="input-wrap">
          <Gift size={17} />
          <input value={value} onChange={onChange} placeholder="K7M2QP" maxLength={120} autoCapitalize="characters" autoComplete="off" spellCheck={false} aria-invalid={invalid || check?.valid === false} />
        </div>
      </Field>
      <p role="status" className={check?.valid ? 'valid' : undefined}>
        {check && (check.valid ? t(`✓ ${check.name}-এর আমন্ত্রণ`, `✓ Invited by ${check.name}`) : t('এই কোডটি কারো নয়। মিলিয়ে দেখুন।', "This code isn't anyone's. Please check it."))}
      </p>
    </div>
  )
}

/** `fontClass` carries the public pages' fonts (src/app/fonts.ts); `referralCode` is the code of the link that opened the page. */
export function AuthScreen({ mode, fontClass = '', referralCode = '' }: { mode: 'login' | 'signup'; fontClass?: string; referralCode?: string }) {
  const { t, lang, setLang } = useLang()
  const router = useRouter()
  const queryClient = useQueryClient()
  const isSignup = mode === 'signup'
  // `address` is the signup's location, typed (signup needs it).
  const [form, setForm] = useState({ name: '', mobile: '', address: '', password: '', referralCode: normalizeReferralCode(referralCode).slice(0, 12) })
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<MessageCode | null>(null)
  const catalog = useCatalog().data
  const support = catalog?.support
  // The super admin's switch: off, the mobile number alone signs up and logs in.
  const passwordOn = catalog?.customerAuth.password ?? false
  // The code box shows only while refer & share is on.
  const referralOn = isSignup && (catalog?.referral.enabled ?? false)
  const priority = isSignup ? FORM_ERROR_PRIORITY.signup : FORM_ERROR_PRIORITY.login

  const submitMutation = useMutation({
    mutationFn: async () => {
      const password = passwordOn ? form.password : undefined
      if (isSignup) {
        const check = validateForm(signupSchema, { name: form.name, mobile: form.mobile, password, location: { address: form.address }, lang, referralCode: referralOn ? form.referralCode : undefined }, priority)
        if (!check.success) throw check.code
        return api.auth.signup(check.data)
      }
      const check = validateForm(loginSchema, { mobile: form.mobile, password }, priority)
      if (!check.success) throw check.code
      return api.auth.login(check.data)
    },
    onSuccess: result => {
      queryClient.setQueryData(queryKeys.me, result.user)
      router.replace(safeNext())
    },
    onError: failure => setError(typeof failure === 'string' ? (failure as MessageCode) : errorCode(failure, priority)),
  })

  const bind = (key: keyof typeof form) => ({
    value: form[key],
    onChange: (e: React.ChangeEvent<HTMLInputElement>) => {
      setForm({ ...form, [key]: e.target.value })
      setError(null)
    },
  })

  return (
    <AuthShell fontClass={fontClass}>
      <form
        noValidate
        onSubmit={event => {
          event.preventDefault()
          submitMutation.mutate()
        }}
      >
        <div className="auth-top">
          <Link className="link-button back" href={paths.entry}>
            <ArrowLeft size={15} />
            {t('ফিরে যান', 'Back')}
          </Link>
          <LangToggle compact lang={lang} onChange={setLang} />
        </div>
        <img className="auth-form-mark" src={APP_LOGO} alt="" />
        <h1>{isSignup ? t('সাইন আপ', 'Sign up') : t('লগইন', 'Login')}</h1>
        <p className="auth-subtitle">
          {isSignup ? t('নতুন অ্যাকাউন্ট খুলুন, সব সেবা এক জায়গায় পান।', 'Create an account to use every service.') : t('আপনার মোবাইল নম্বর দিয়ে লগইন করুন।', 'Log in with your mobile number.')}
        </p>
        {isSignup && (
          <Field label={t('নাম', 'Name')}>
            <div className="input-wrap">
              <UserRound size={17} />
              <input {...bind('name')} placeholder={t('আপনার নাম', 'Your name')} autoComplete="name" />
            </div>
          </Field>
        )}
        <Field label={t('মোবাইল নম্বর', 'Mobile number')}>
          <div className="input-wrap">
            <Phone size={17} />
            <input
              type="tel"
              inputMode="numeric"
              maxLength={16}
              value={form.mobile}
              // Digits (Latin or Bangla), +, spaces and dashes only; the schema normalises +880 and the rest.
              onChange={e => {
                setForm({ ...form, mobile: e.target.value.replace(/[^0-9০-৯+\s-]/g, '') })
                setError(null)
              }}
              onBlur={() => {
                if (form.mobile.trim() && !MOBILE_PATTERN.test(normalizeMobile(form.mobile))) setError('mobile.invalid')
              }}
              aria-invalid={error === 'mobile.invalid'}
              placeholder="01XXXXXXXXX"
              autoComplete="tel"
            />
          </div>
        </Field>
        {isSignup && (
          <Field label={t('লোকেশন', 'Location')}>
            <div className="input-wrap">
              <House size={17} />
              <input {...bind('address')} placeholder={t('যেমন: বাসা ১২, রোড ৫, মিরপুর ১০, ঢাকা', 'e.g. House 12, Road 5, Mirpur 10, Dhaka')} maxLength={300} autoComplete="street-address" />
            </div>
          </Field>
        )}
        {passwordOn && (
          <Field label={t('পাসওয়ার্ড', 'Password')}>
            <div className="input-wrap">
              <LockKeyhole size={17} />
              <input
                type={showPassword ? 'text' : 'password'}
                {...bind('password')}
                placeholder={t('পাসওয়ার্ড দিন', 'Enter password')}
                autoComplete={isSignup ? 'new-password' : 'current-password'}
              />
              <button
                type="button"
                className="password-toggle"
                aria-pressed={showPassword}
                aria-label={showPassword ? t('পাসওয়ার্ড লুকান', 'Hide password') : t('পাসওয়ার্ড দেখুন', 'Show password')}
                onClick={() => setShowPassword(shown => !shown)}
              >
                {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
              </button>
            </div>
          </Field>
        )}
        {referralOn && <ReferralCodeField {...bind('referralCode')} invalid={error === 'referral.invalid'} />}
        <FormError code={error} />
        <button type="submit" className="primary-button wide" disabled={submitMutation.isPending}>
          {isSignup ? <UserPlus size={17} /> : <LogIn size={17} />}
          {isSignup ? t('সাইন আপ', 'Sign up') : t('লগইন', 'Login')}
        </button>
        {isSignup && (
          <p className="auth-consent">
            {t('সাইন আপ করে আপনি আমাদের ', 'By signing up you agree to our ')}
            <Link className="link-button" href={paths.privacy}>
              {t('প্রাইভেসি পলিসি', 'Privacy Policy')}
            </Link>
            {t(' মেনে নিচ্ছেন।', '.')}
          </p>
        )}
        <p className="switch-auth">
          <BrandText text={isSignup ? t('আগে থেকেই অ্যাকাউন্ট আছে?', 'Already have an account?') : t('নতুন গ্রাহক?', `New to ${APP_NAME.en}?`)} />{' '}
          <Link className="link-button" href={`${isSignup ? paths.login : paths.signup}${form.referralCode ? `?ref=${encodeURIComponent(form.referralCode)}` : ''}`}>
            {isSignup ? t('লগইন', 'Login') : t('সাইন আপ', 'Sign up')}
          </Link>
        </p>
        {support && (
          <p className="auth-help">
            <Headset size={15} />
            {isSignup ? t('সাহায্য দরকার?', 'Need help?') : t('লগইনে সমস্যা?', 'Trouble logging in?')} <a href={`tel:${support.phone}`}>{t(`কল করুন ${support.phone}`, `Call ${support.phone}`)}</a>
          </p>
        )}
        {/* The caption carries the credit from 1024px, so this one shows only below it. */}
        <div className="auth-credit">
          <DeveloperCredit />
        </div>
      </form>
    </AuthShell>
  )
}
