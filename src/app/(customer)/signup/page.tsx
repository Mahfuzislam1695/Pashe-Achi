import { AuthScreen } from '@/customer/features/auth'
import { publicFontVariables } from '../../fonts'

/** `?ref=` is a friend's referral code, from the link they shared (/r/CODE). */
export default async function SignupPage({ searchParams }: { searchParams: Promise<{ ref?: string | string[] }> }) {
  const { ref } = await searchParams
  return <AuthScreen mode="signup" referralCode={typeof ref === 'string' ? ref : ''} fontClass={publicFontVariables} />
}
