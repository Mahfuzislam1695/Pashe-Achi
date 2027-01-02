import { AuthScreen } from '@/customer/features/auth'
import { publicFontVariables } from '../../fonts'

export default function SignupPage() {
  return <AuthScreen mode="signup" fontClass={publicFontVariables} />
}
