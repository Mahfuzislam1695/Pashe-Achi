'use client'

import {
  can,
  FREE_DELIVERY_SERVICES,
  type FreeDeliveryService,
  type MessageCode,
  QUALIFY_EVENT_LABELS,
  QUALIFY_EVENTS,
  type QualifyEvent,
  REFERRAL_STATUS_LABELS,
  REFERRAL_STATUSES,
  type ReferralPersonDto,
  type ReferralProgram,
  referralProgramSchema,
  SERVICE_LABELS,
  validateForm,
} from '@/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Gift, Save, Ticket, UserCheck, UserPlus, Wallet } from 'lucide-react'
import Link from 'next/link'
import { Suspense, useState } from 'react'
import { toast } from 'sonner'

import { StatGrid, StatTile } from '@/admin/components/charts'
import { ClearFilters, DateRangeFilter, FilterTabs, SearchBox } from '@/admin/components/filters'
import { Pagination } from '@/admin/components/pagination'
import { PermissionGate } from '@/admin/components/permission-gate'
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Loading, PageHeader, Select, Table, Td, Th } from '@/admin/components/ui'
import { api } from '@/admin/lib/api'
import { useLang } from '@/admin/lib/i18n'
import { queryKeys, useCatalog, useCurrentAdmin, useReferrals, useReferralStats } from '@/admin/lib/queries'
import { pick, pickDay, useUrlFilters } from '@/admin/lib/url-state'
import { errorCode } from '@/admin/lib/utils'

/** Refer & share: the rules staff set, what the program has given so far, and who brought whom. */
export default function ReferralsPage() {
  const { t } = useLang()
  return (
    <PermissionGate permission="referrals.view" title={t('রেফার ও শেয়ার', 'Refer & share')}>
      <Referrals />
    </PermissionGate>
  )
}

function Referrals() {
  const { t } = useLang()
  const admin = useCurrentAdmin()
  const catalog = useCatalog()
  return (
    <>
      <PageHeader
        title={t('রেফার ও শেয়ার', 'Refer & share')}
        subtitle={t('গ্রাহক কোড দিয়ে বন্ধু আনেন, আর ফ্রি ডেলিভারি পান। সব নিয়ম এখান থেকে বদলানো যায়।', 'Customers bring friends with their code and earn free deliveries. Every rule is set here.')}
      />
      <div className="grid grid-cols-1 gap-5">
        <ProgramStats />
        <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[2fr_1fr]">
          {catalog.data ? (
            // A new form whenever the saved rules change (here or in another tab).
            <ProgramCard key={JSON.stringify(catalog.data.referral)} program={catalog.data.referral} editable={can(admin, 'referrals.edit')} />
          ) : (
            <Card title={t('নিয়ম', 'Rules')}>{catalog.isError ? <ErrorNote code={errorCode(catalog.error)} /> : <Loading />}</Card>
          )}
          <TopReferrers />
        </div>
        <Suspense fallback={<Loading />}>
          <ReferralList />
        </Suspense>
      </div>
    </>
  )
}

/** The whole program so far. */
function ProgramStats() {
  const { t, digits, taka } = useLang()
  const stats = useReferralStats({})
  if (stats.isError) return <ErrorNote code={errorCode(stats.error)} />
  if (!stats.data) return null
  const { total, byStatus, rewards, freeDeliveries: free, waived } = stats.data
  return (
    <StatGrid>
      <StatTile icon={UserPlus} label={t('কোডে যোগ দিয়েছেন', 'Joined with a code')} value={digits(total)} hint={t(`অপেক্ষায়: ${digits(byStatus.PENDING)}`, `Waiting: ${digits(byStatus.PENDING)}`)} />
      <StatTile icon={UserCheck} tone="success" label={t('গোনা হয়েছে', 'Counted')} value={digits(byStatus.QUALIFIED)} hint={t(`পুরস্কার: ${digits(rewards)}`, `Rewards earned: ${digits(rewards)}`)} />
      <StatTile
        icon={Ticket}
        tone="violet"
        label={t('অব্যবহৃত ফ্রি ডেলিভারি', 'Free deliveries unused')}
        value={digits(free.available)}
        hint={t(`ব্যবহার: ${digits(free.used)} · মেয়াদ শেষ: ${digits(free.expired)}`, `Used: ${digits(free.used)} · Expired: ${digits(free.expired)}`)}
      />
      <StatTile icon={Wallet} tone="warning" label={t('মোট ছাড়', 'Charges waived')} value={taka(waived)} hint={t('বাতিল অর্ডার বাদে', 'Cancelled orders aside')} />
    </StatGrid>
  )
}

type NumberField = 'referralsNeeded' | 'rewardDeliveries' | 'friendDeliveries' | 'maxDiscount' | 'expiryDays'

/** The rules. Blank "most taka" and "days" mean no limit. */
function ProgramCard({ program, editable }: { program: ReferralProgram; editable: boolean }) {
  const { t, text, digits } = useLang()
  const queryClient = useQueryClient()
  const [numbers, setNumbers] = useState<Record<NumberField, string>>({
    referralsNeeded: String(program.referralsNeeded),
    rewardDeliveries: String(program.rewardDeliveries),
    friendDeliveries: String(program.friendDeliveries),
    maxDiscount: program.maxDiscount === null ? '' : String(program.maxDiscount),
    expiryDays: program.expiryDays === null ? '' : String(program.expiryDays),
  })
  const [enabled, setEnabled] = useState(program.enabled)
  const [repeat, setRepeat] = useState(program.repeat)
  const [qualifyOn, setQualifyOn] = useState<QualifyEvent>(program.qualifyOn)
  const [services, setServices] = useState<FreeDeliveryService[]>(program.services)
  const [error, setError] = useState<MessageCode | null>(null)

  const save = useMutation({
    mutationFn: api.referrals.updateSettings,
    onSuccess: () => {
      // The customers' new free deliveries, when fewer friends are needed, show in the numbers too.
      for (const queryKey of [queryKeys.catalog, queryKeys.referrals, queryKeys.customers, queryKeys.audit]) void queryClient.invalidateQueries({ queryKey })
      toast.success(t('রেফারের নিয়ম সেভ হয়েছে', 'Referral rules saved'))
    },
  })

  const submit = (event: React.FormEvent) => {
    event.preventDefault()
    const number = (field: NumberField) => (numbers[field].trim() === '' ? NaN : Number(numbers[field]))
    const orNone = (field: NumberField) => (numbers[field].trim() === '' ? null : Number(numbers[field]))
    const check = validateForm(
      referralProgramSchema,
      {
        enabled,
        repeat,
        qualifyOn,
        services,
        referralsNeeded: number('referralsNeeded'),
        rewardDeliveries: number('rewardDeliveries'),
        friendDeliveries: number('friendDeliveries'),
        maxDiscount: orNone('maxDiscount'),
        expiryDays: orNone('expiryDays'),
      },
      ['referral.services', 'field.invalid'],
    )
    if (!check.success) return setError(check.code)
    setError(null)
    save.mutate(check.data)
  }
  const input = (field: NumberField, min: number, placeholder?: string) => (
    <Input
      type="number"
      min={min}
      step={1}
      inputMode="numeric"
      disabled={!editable}
      placeholder={placeholder}
      value={numbers[field]}
      onChange={event => {
        setNumbers({ ...numbers, [field]: event.target.value })
        setError(null)
      }}
    />
  )
  const easier = numbers.referralsNeeded.trim() !== '' && Number(numbers.referralsNeeded) < program.referralsNeeded

  return (
    <Card
      title={t('নিয়ম', 'Rules')}
      actions={
        <label className="inline-flex items-center gap-2 text-sm font-semibold text-ink">
          <input type="checkbox" className="size-4 accent-brand-600" disabled={!editable} checked={enabled} onChange={event => setEnabled(event.target.checked)} />
          {t('রেফার চালু', 'Refer & share on')}
        </label>
      }
    >
      <form className="grid gap-4" onSubmit={submit}>
        <p className="flex items-center gap-2.5 rounded-xl bg-violet-soft px-3.5 py-3 text-sm font-semibold text-violet-ink">
          <Gift className="size-5 shrink-0" aria-hidden="true" />
          {enabled
            ? t(`${digits(Number(numbers.referralsNeeded) || 0)} জন বন্ধু আনলে ${digits(Number(numbers.rewardDeliveries) || 0)}টি ডেলিভারি ফ্রি`, `${Number(numbers.referralsNeeded) || 0} friends earn ${Number(numbers.rewardDeliveries) || 0} free deliveries`)
            : t('বন্ধ: নতুন রেফার গোনা হবে না, তবে আগে পাওয়া ফ্রি ডেলিভারি চলবে।', 'Off: no new referrals count, but free deliveries already earned still work.')}
        </p>
        <div className="grid items-start gap-3 sm:grid-cols-2">
          <Field label={t('কতজন বন্ধু লাগবে', 'Friends needed')}>{input('referralsNeeded', 1)}</Field>
          <Field label={t('পুরস্কারে ফ্রি ডেলিভারি', 'Free deliveries per reward')}>{input('rewardDeliveries', 1)}</Field>
          <Field
            label={t('বন্ধু কখন গোনা হবে', 'When a friend counts')}
            hint={qualifyOn === 'signup' ? t('সাইন আপে OTP নেই, তাই ভুয়া নম্বরেও গোনা হতে পারে।', 'Sign-up has no OTP, so made-up numbers would count too.') : undefined}
          >
            <Select disabled={!editable} value={qualifyOn} onChange={event => setQualifyOn(pick(event.target.value, QUALIFY_EVENTS) ?? qualifyOn)}>
              {QUALIFY_EVENTS.map(event => (
                <option key={event} value={event}>
                  {text(QUALIFY_EVENT_LABELS[event])}
                </option>
              ))}
            </Select>
          </Field>
          <Field label={t('নতুন বন্ধুর ফ্রি ডেলিভারি', "New friend's free deliveries")} hint={t('কোডে যোগ দিলেই পাবেন; ০ মানে কিছু নয়।', 'Given on joining with a code; 0 for none.')}>
            {input('friendDeliveries', 0)}
          </Field>
          <Field label={t('একটিতে সর্বোচ্চ ছাড় (টাকা)', 'Most taka one waives')} hint={t('খালি রাখলে পুরো ডেলিভারি চার্জ ফ্রি।', 'Blank waives the whole delivery charge.')}>
            {input('maxDiscount', 1, t('সীমা নেই', 'No limit'))}
          </Field>
          <Field label={t('মেয়াদ (দিন)', 'Expires after (days)')} hint={t('খালি রাখলে মেয়াদ শেষ হয় না। আগে দেওয়াগুলো বদলায় না।', 'Blank never expires. Ones already given keep theirs.')}>
            {input('expiryDays', 1, t('মেয়াদ নেই', 'Never'))}
          </Field>
        </div>
        <label className="inline-flex items-center gap-2 text-sm font-medium text-ink">
          <input type="checkbox" className="size-4 accent-brand-600" disabled={!editable} checked={repeat} onChange={event => setRepeat(event.target.checked)} />
          {t('বারবার পাওয়া যায়: প্রতিবার এতজন আনলে আবার পুরস্কার', 'Can be earned again: every set of friends earns another reward')}
        </label>
        <fieldset className="grid gap-2" disabled={!editable}>
          <legend className="mb-2 text-xs font-semibold text-muted">{t('ফ্রি ডেলিভারি যেসব সেবায় চলবে', 'Services a free delivery works on')}</legend>
          <div className="flex flex-wrap gap-x-5 gap-y-2">
            {FREE_DELIVERY_SERVICES.map(service => (
              <label key={service} className="inline-flex items-center gap-2 text-sm font-medium text-ink">
                <input
                  type="checkbox"
                  className="size-4 accent-brand-600"
                  checked={services.includes(service)}
                  onChange={event => {
                    setServices(event.target.checked ? [...services, service] : services.filter(other => other !== service))
                    setError(null)
                  }}
                />
                {text(SERVICE_LABELS[service])}
              </label>
            ))}
          </div>
        </fieldset>
        {easier && enabled && (
          <p className="rounded-xl bg-warning-soft px-3 py-2 text-sm text-warning-ink">
            {t('কম বন্ধু লাগলে, যাদের এতজন আগেই গোনা হয়েছে তারা সেভ করার সাথে সাথেই পুরস্কার পাবেন।', 'With fewer friends needed, customers who already have enough get their reward as soon as you save.')}
          </p>
        )}
        <ErrorNote code={error ?? (save.isError ? errorCode(save.error, ['referral.services']) : null)} />
        {editable && (
          <div>
            <Button type="submit" loading={save.isPending}>
              <Save className="size-4" />
              {t('নিয়ম সেভ করুন', 'Save rules')}
            </Button>
          </div>
        )}
      </form>
    </Card>
  )
}

/** A customer's name and mobile, linked for staff who may open customers. */
function Person({ person }: { person: ReferralPersonDto }) {
  const { t } = useLang()
  const admin = useCurrentAdmin()
  if (person.deleted) return <span className="text-muted">{t('অ্যাকাউন্ট মুছে ফেলা হয়েছে', 'Account deleted')}</span>
  return (
    <span className="grid min-w-0">
      {can(admin, 'customers.view') ? (
        <Link href={`/admin/customers/${person.id}`} className="truncate font-semibold text-brand-700 hover:underline">
          {person.name}
        </Link>
      ) : (
        <span className="truncate font-semibold">{person.name}</span>
      )}
      <span className="text-xs text-muted tabular-nums">{person.mobile}</span>
    </span>
  )
}

function TopReferrers() {
  const { t, digits } = useLang()
  const top = useReferralStats({}).data?.topReferrers
  return (
    <Card title={t('সবচেয়ে বেশি এনেছেন', 'Top referrers')}>
      {top && !top.length && <Empty>{t('এখনো কেউ গোনা হয়নি।', 'Nobody counts yet.')}</Empty>}
      <ol className="divide-y divide-line">
        {top?.map((person, index) => (
          <li key={person.id} className="flex items-center gap-3 py-2.5 text-sm first:pt-0 last:pb-0">
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-violet-soft text-xs font-bold text-violet-ink tabular-nums">{digits(index + 1)}</span>
            <span className="min-w-0 flex-1">
              <Person person={person} />
            </span>
            <strong className="text-navy tabular-nums">{t(`${digits(person.qualified)} জন`, String(person.qualified))}</strong>
          </li>
        ))}
      </ol>
    </Card>
  )
}

/** Who brought whom, newest first: status tabs with counts, search, days and the page, all in the URL. */
function ReferralList() {
  const { t, text, formatDate } = useLang()
  const admin = useCurrentAdmin()
  const url = useUrlFilters()
  const filters = { q: url.get('q'), referrerId: url.get('referrerId'), from: pickDay(url.get('from')), to: pickDay(url.get('to')) }
  const status = pick(url.get('status'), REFERRAL_STATUSES)
  const referrals = useReferrals({ ...filters, status, page: url.page, limit: url.limit })
  const stats = useReferralStats(filters)
  const items = referrals.data?.items ?? []
  const hasFilters = Object.values(filters).some(Boolean) || !!status
  return (
    <Card title={t('কে কাকে এনেছেন', 'Who brought whom')}>
      <div className="mb-3 flex flex-wrap items-end gap-2">
        <SearchBox className="min-w-56 flex-1" value={filters.q} onSearch={q => url.set({ q })} placeholder={t('নাম, মোবাইল বা কোড', 'Name, mobile or code')} />
        <DateRangeFilter from={filters.from} to={filters.to} onChange={range => url.set({ from: range.from, to: range.to })} />
        <ClearFilters disabled={!hasFilters} onClear={() => url.clear()} />
      </div>
      <FilterTabs
        label={t('অবস্থা', 'Status')}
        value={status}
        onChange={value => url.set({ status: value })}
        items={[
          { value: undefined, label: t('সব', 'All'), count: stats.data?.total },
          ...REFERRAL_STATUSES.map(value => ({ value, label: text(REFERRAL_STATUS_LABELS[value]), count: stats.data?.byStatus[value] })),
        ]}
      />
      {referrals.isPending && <Loading />}
      <ErrorNote code={referrals.isError ? errorCode(referrals.error) : null} />
      {referrals.isSuccess && !items.length && <Empty>{hasFilters ? t('এই ফিল্টারে কিছু নেই।', 'No referrals match these filters.') : t('এখনো কেউ কোড দিয়ে যোগ দেননি।', 'Nobody has joined with a code yet.')}</Empty>}
      {items.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>{t('যিনি এনেছেন', 'Referred by')}</Th>
              <Th>{t('বন্ধু', 'Friend')}</Th>
              <Th>{t('যোগ দিয়েছেন', 'Joined')}</Th>
              <Th>{t('অবস্থা', 'Status')}</Th>
              <Th>{t('যে অর্ডারে', 'By order')}</Th>
            </tr>
          </thead>
          <tbody>
            {items.map(referral => (
              <tr key={referral.id}>
                <Td>
                  <Person person={referral.referrer} />
                </Td>
                <Td>
                  <Person person={referral.referee} />
                </Td>
                <Td className="whitespace-nowrap">
                  {formatDate(referral.createdAt)}
                  <span className="block font-mono text-xs text-muted">{referral.code}</span>
                </Td>
                <Td>
                  <Badge tone={referral.status === 'QUALIFIED' ? 'brand' : 'neutral'}>{text(REFERRAL_STATUS_LABELS[referral.status])}</Badge>
                  {referral.qualifiedAt && (
                    <span className="mt-0.5 block text-xs whitespace-nowrap text-muted">
                      {formatDate(referral.qualifiedAt)}
                      {referral.rewarded && ` · ${t('পুরস্কারে ধরা হয়েছে', 'in a reward')}`}
                    </span>
                  )}
                </Td>
                <Td className="whitespace-nowrap">
                  {referral.order ? (
                    can(admin, 'orders.view') ? (
                      <Link href={`/admin/orders/${referral.order.id}`} className="font-semibold text-brand-700 hover:underline">
                        {referral.order.code}
                      </Link>
                    ) : (
                      referral.order.code
                    )
                  ) : (
                    '—'
                  )}
                </Td>
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {referrals.data && (
        <Pagination
          page={referrals.data.page}
          pageCount={referrals.data.pageCount}
          total={referrals.data.total}
          limit={referrals.data.limit}
          fetching={referrals.isPlaceholderData}
          onPage={page => url.set({ page })}
          onLimit={limit => url.set({ limit })}
        />
      )}
    </Card>
  )
}
