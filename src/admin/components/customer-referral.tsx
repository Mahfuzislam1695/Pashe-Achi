'use client'

import {
  can,
  FREE_DELIVERY_SOURCE_LABELS,
  FREE_DELIVERY_STATE_LABELS,
  type FreeDeliveryDto,
  grantFreeDeliverySchema,
  MAX_FREE_DELIVERIES,
  type MessageCode,
  MESSAGES,
  REFERRAL_STATUS_LABELS,
  validateForm,
} from '@/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Gift, Undo2 } from 'lucide-react'
import Link from 'next/link'
import { useState } from 'react'
import { toast } from 'sonner'

import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Loading } from '@/admin/components/ui'
import { api } from '@/admin/lib/api'
import { useLang } from '@/admin/lib/i18n'
import { queryKeys, useCurrentAdmin, useCustomerReferral } from '@/admin/lib/queries'
import { errorCode } from '@/admin/lib/utils'

/** On a customer's page: their code, who brought them, whom they brought, and their free deliveries, to give or take back. */
export function CustomerReferralCard({ customerId, deleted }: { customerId: string; deleted: boolean }) {
  const { t, text, digits } = useLang()
  const admin = useCurrentAdmin()
  const referral = useCustomerReferral(customerId)
  const canGrant = can(admin, 'referrals.grant') && !deleted
  const data = referral.data
  return (
    <Card
      title={t('রেফার ও ফ্রি ডেলিভারি', 'Referrals and free deliveries')}
      actions={
        can(admin, 'referrals.view') && !!data && data.pending + data.qualified > 0 ? (
          <Link href={`/admin/referrals?referrerId=${encodeURIComponent(customerId)}`} className="text-sm font-semibold text-brand-700 hover:underline">
            {t('বন্ধুদের তালিকা', 'Their friends')}
          </Link>
        ) : null
      }
    >
      {referral.isPending && <Loading />}
      <ErrorNote code={referral.isError ? errorCode(referral.error) : null} />
      {data && (
        <div className="grid gap-4">
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-4 gap-y-1.5 text-sm">
            <dt className="text-muted">{t('কোড', 'Code')}</dt>
            <dd className="font-mono font-semibold tracking-widest">{data.code}</dd>
            <dt className="text-muted">{t('যিনি এনেছেন', 'Referred by')}</dt>
            <dd>
              {!data.referredBy ? (
                '—'
              ) : data.referredBy.deleted ? (
                <span className="text-muted">{t('অ্যাকাউন্ট মুছে ফেলা হয়েছে', 'Account deleted')}</span>
              ) : (
                <>
                  <Link href={`/admin/customers/${data.referredBy.id}`} className="font-semibold text-brand-700 hover:underline">
                    {data.referredBy.name}
                  </Link>{' '}
                  <span className="text-xs text-muted">({text(REFERRAL_STATUS_LABELS[data.referredBy.status])})</span>
                </>
              )}
            </dd>
            <dt className="text-muted">{t('এনেছেন', 'Brought')}</dt>
            <dd>{t(`${digits(data.qualified)} জন গোনা হয়েছে, ${digits(data.pending)} জন অপেক্ষায়`, `${data.qualified} counted, ${data.pending} waiting`)}</dd>
            <dt className="text-muted">{t('পরের পুরস্কার', 'Next reward')}</dt>
            <dd className="tabular-nums">
              {data.progress.open ? `${digits(data.progress.count)}/${digits(data.progress.needed)}` : t('শেষ', 'None')}
              {data.rewards > 0 && ` · ${t(`${digits(data.rewards)}টি পেয়েছেন`, `${data.rewards} earned`)}`}
            </dd>
          </dl>

          <div>
            <p className="mb-2 flex items-baseline justify-between gap-2 border-t border-line pt-3 text-sm">
              <span className="font-semibold text-navy">{t('ফ্রি ডেলিভারি', 'Free deliveries')}</span>
              <span className="text-muted">{t(`${digits(data.available)}টি আছে`, `${data.available} available`)}</span>
            </p>
            {data.freeDeliveries.length ? (
              <ul className="max-h-80 divide-y divide-line overflow-y-auto">
                {data.freeDeliveries.map(free => (
                  <FreeDeliveryRow key={free.id} free={free} customerId={customerId} canGrant={canGrant} />
                ))}
              </ul>
            ) : (
              <Empty>{t('এখনো কোনো ফ্রি ডেলিভারি নেই।', 'No free deliveries yet.')}</Empty>
            )}
          </div>
          {canGrant && <GrantForm customerId={customerId} />}
        </div>
      )}
    </Card>
  )
}

function FreeDeliveryRow({ free, customerId, canGrant }: { free: FreeDeliveryDto; customerId: string; canGrant: boolean }) {
  const { t, text, taka, formatDate } = useLang()
  const admin = useCurrentAdmin()
  const queryClient = useQueryClient()
  const revoke = useMutation({
    mutationFn: () => api.referrals.revoke(free.id),
    onSuccess: () => toast.success(t('ফ্রি ডেলিভারি ফেরত নেওয়া হয়েছে', 'Free delivery taken back')),
    onError: failure => toast.error(t('ফেরত নেওয়া যায়নি', 'Could not take it back'), { description: text(MESSAGES[errorCode(failure)]) }),
    // Also after a refusal: the customer may have just used it.
    onSettled: () => {
      for (const queryKey of [queryKeys.customerReferral(customerId), queryKeys.referrals, queryKeys.audit]) void queryClient.invalidateQueries({ queryKey })
    },
  })
  const facts = [
    formatDate(free.createdAt),
    free.grantedBy,
    free.state !== 'used' && free.expiresAt ? t(`মেয়াদ ${formatDate(free.expiresAt)}`, `expires ${formatDate(free.expiresAt)}`) : null,
  ].filter(Boolean)
  return (
    <li className="flex items-start gap-3 py-2.5 text-sm">
      <div className="min-w-0 flex-1">
        <p className="font-medium">{text(FREE_DELIVERY_SOURCE_LABELS[free.source])}</p>
        <p className="text-xs text-muted">{facts.join(' · ')}</p>
        {free.note && <p className="mt-0.5 text-xs text-ink">{free.note}</p>}
        {free.order && (
          <p className="mt-0.5 text-xs text-muted">
            {can(admin, 'orders.view') ? (
              <Link href={`/admin/orders/${free.order.id}`} className="font-semibold text-brand-700 hover:underline">
                {free.order.code}
              </Link>
            ) : (
              free.order.code
            )}{' '}
            · −{taka(free.order.discount)}
          </p>
        )}
      </div>
      <Badge tone={free.state === 'available' ? 'brand' : 'neutral'}>{text(FREE_DELIVERY_STATE_LABELS[free.state])}</Badge>
      {canGrant && free.state === 'available' && (
        <Button
          size="sm"
          variant="secondary"
          loading={revoke.isPending}
          aria-label={t('ফেরত নিন', 'Take back')}
          title={t('ফেরত নিন', 'Take back')}
          onClick={() => {
            if (window.confirm(t('এই ফ্রি ডেলিভারিটি ফেরত নেবেন?', 'Take this free delivery back?'))) revoke.mutate()
          }}
        >
          <Undo2 className="size-3.5" />
        </Button>
      )}
    </li>
  )
}

/** Staff's own gift: a few free deliveries, with a reason kept for the team. */
function GrantForm({ customerId }: { customerId: string }) {
  const { t, digits } = useLang()
  const queryClient = useQueryClient()
  const [count, setCount] = useState('1')
  const [note, setNote] = useState('')
  const [error, setError] = useState<MessageCode | null>(null)
  const grant = useMutation({
    mutationFn: () => {
      const check = validateForm(grantFreeDeliverySchema, { count: count.trim() === '' ? NaN : Number(count), note }, [])
      if (!check.success) throw check.code
      return api.referrals.grant(customerId, check.data)
    },
    onSuccess: updated => {
      queryClient.setQueryData(queryKeys.customerReferral(customerId), updated)
      for (const queryKey of [queryKeys.referrals, queryKeys.audit]) void queryClient.invalidateQueries({ queryKey })
      toast.success(t(`${digits(Number(count))}টি ফ্রি ডেলিভারি দেওয়া হয়েছে`, `${count} free ${count === '1' ? 'delivery' : 'deliveries'} given`), {
        description: t('গ্রাহক নোটিফিকেশন পেয়েছেন।', 'The customer got a notification.'),
      })
      setCount('1')
      setNote('')
    },
    onError: failure => setError(errorCode(failure)),
  })
  return (
    <form
      className="grid gap-2 rounded-xl border border-line bg-canvas/60 p-3"
      onSubmit={event => {
        event.preventDefault()
        setError(null)
        grant.mutate()
      }}
    >
      <div className="grid grid-cols-[72px_minmax(0,1fr)] gap-2">
        <Field label={t('কয়টি', 'How many')}>
          <Input type="number" min={1} max={MAX_FREE_DELIVERIES} step={1} inputMode="numeric" value={count} onChange={event => setCount(event.target.value)} />
        </Field>
        <Field label={t('কেন (শুধু স্টাফ দেখবে)', 'Why (staff only)')}>
          <Input maxLength={200} value={note} onChange={event => setNote(event.target.value)} placeholder={t('যেমন: দেরিতে ডেলিভারি', 'e.g. Late delivery')} />
        </Field>
      </div>
      <ErrorNote code={error} />
      <div>
        <Button type="submit" variant="secondary" loading={grant.isPending}>
          <Gift className="size-4" />
          {t('ফ্রি ডেলিভারি দিন', 'Give free deliveries')}
        </Button>
      </div>
    </form>
  )
}
