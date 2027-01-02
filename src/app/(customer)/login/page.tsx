import { AuthScreen } from '@/customer/features/auth'
import { publicFontVariables } from '../../fonts'

export default function LoginPage() {
  return <AuthScreen mode="login" fontClass={publicFontVariables} />
}
