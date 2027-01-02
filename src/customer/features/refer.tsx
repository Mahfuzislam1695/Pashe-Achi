'use client'

import {
  claimReferralSchema,
  FREE_DELIVERY_SERVICES,
  type MessageCode,
  QUALIFY_EVENT_LABELS,
  REFERRAL_STATUS_LABELS,
  referralLink,
  type ReferralProgram,
  referralShareText,
  type ReferralSummaryDto,
  SERVICE_LABELS,
  validateForm,
} from '@/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { Check, ChevronRight, Copy, Gift, Link2, MessageCircle, MessageSquareText, RotateCw, Share2, Ticket, UserPlus, Users } from 'lucide-react'
import Link from 'next/link'
import { useEffect, useState } from 'react'

import { ServiceArt } from '@/customer/components/banner'
import { Field, FormError, LoadingNote, PageCard } from '@/customer/components/ui'
import { api } from '@/customer/lib/api'
import { useLang } from '@/customer/lib/i18n'
import { usePaths } from '@/customer/lib/paths'
import { errorCode, queryKeys, useReferral, useReferralFriends } from '@/customer/lib/queries'

/** Up to this many friends the progress is a stop each; beyond, a bar. */
const MAX_STOPS = 20

/** The program in words, from the numbers staff set. */
export function useReferralWords() {
  const { t, digits } = useLang()
  const freeDeliveries = (count: number) => t(`${digits(count)}টি ফ্রি ডেলিভারি`, `${count} free ${count === 1 ? 'delivery' : 'deliveries'}`)
  return {
    freeDeliveries,
    headline: ({ referralsNeeded: friends, rewardDeliveries: free }: Pick<ReferralProgram, 'referralsNeeded' | 'rewardDeliveries'>) =>
      t(`${digits(friends)} জন বন্ধু আনুন, ${digits(free)}টি ডেলিভারি ফ্রি পান`, `Bring ${friends} ${friends === 1 ? 'friend' : 'friends'}, get ${freeDeliveries(free)}`),
  }
}

/**
 * Refer & share (/refer; owner's request): the customer's code and link to share, how far they are from
 * the next free deliveries, the ones they have, and the friends who joined. Every number is the
 * program staff set on /admin/referrals. With the program off it shows only what was already earned.
 */
export function ReferScreen() {
  const { t } = useLang()
  const referral = useReferral()
  if (referral.data) return <ReferBody summary={referral.data} />
  return (
    <PageCard icon={Gift} title={t('রেফার করুন', 'Refer & share')}>
      {referral.isError ? (
        <div className="confirm">
          <FormError code={errorCode(referral.error)} />
          <button type="button" className="secondary-button" onClick={() => void referral.refetch()}>
            <RotateCw size={16} />
            {t('আবার চেষ্টা করুন', 'Try again')}
          </button>
        </div>
      ) : (
        <LoadingNote />
      )}
    </PageCard>
  )
}

function ReferBody({ summary }: { summary: ReferralSummaryDto }) {
  const { t } = useLang()
  const { enabled } = summary.program
  return (
    <div className="refer-screen tone-violet">
      <div className="refer-main">
        {enabled ? (
          <>
            <Invite summary={summary} />
            <Progress summary={summary} />
          </>
        ) : (
          <PageCard icon={Gift} title={t('রেফার করুন', 'Refer & share')}>
            <p className="empty-note">
              {t('রেফার অফারটি এখন বন্ধ আছে। আগে পাওয়া ফ্রি ডেলিভারি আগের মতোই ব্যবহার করতে পারবেন।', 'The referral offer is off right now. Free deliveries you already have still work.')}
            </p>
          </PageCard>
        )}
      </div>
      <div className="refer-side">
        <Balance summary={summary} />
        {summary.canClaim && <ClaimCode />}
        {enabled && <Steps program={summary.program} />}
      </div>
      <Friends summary={summary} />
    </div>
  )
}

/** The offer, the code on a coupon, and the ways to share it. */
function Invite({ summary: { code, program } }: { summary: ReferralSummaryDto }) {
  const { t, lang } = useLang()
  const words = useReferralWords()
  const [copied, setCopied] = useState<'code' | 'link' | 'failed' | null>(null)
  // The screen shows only once the customer has loaded, so never on the server.
  const link = referralLink(window.location.origin, code)
  const message = referralShareText(code, link, program, lang)
  const canShare = typeof navigator.share === 'function'

  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(null), 2500)
    return () => clearTimeout(timer)
  }, [copied])

  const copy = (what: 'code' | 'link') => {
    // Without HTTPS a browser has no clipboard; the code can still be read out or typed.
    if (!navigator.clipboard) return setCopied('failed')
    navigator.clipboard.writeText(what === 'code' ? code : link).then(
      () => setCopied(what),
      () => setCopied('failed'),
    )
  }
  const share = () =>
    navigator.share({ text: message }).catch((error: unknown) => {
      // Closing the share sheet is not a failure.
      if (!(error instanceof DOMException && error.name === 'AbortError')) setCopied('failed')
    })

  return (
    <section className="refer-hero" aria-labelledby="refer-title">
      <div className="refer-hero-copy">
        <h2 id="refer-title">{words.headline(program)}</h2>
        <p>
          {t('কোডটি বন্ধু, আত্মীয় ও প্রতিবেশীদের পাঠান। তারা এই কোডে সাইন আপ করলে আপনার নামে যোগ হবে।', 'Send your code to friends, family and neighbours. Those who sign up with it are added to your count.')}
          {program.friendDeliveries > 0 && ` ${t(`আপনার বন্ধুও পাবেন ${words.freeDeliveries(program.friendDeliveries)}।`, `Your friend gets ${words.freeDeliveries(program.friendDeliveries)} too.`)}`}
        </p>
      </div>
      <ServiceArt service="parcel" sizes="160px" />
      <div className="refer-coupon">
        <div>
          <small>{t('আপনার রেফার কোড', 'Your referral code')}</small>
          {/* Spelled out letter by letter for a screen reader. */}
          <strong aria-label={code.split('').join(' ')}>{code}</strong>
        </div>
        <button type="button" onClick={() => copy('code')}>
          {copied === 'code' ? <Check size={18} /> : <Copy size={18} />}
          {copied === 'code' ? t('কপি হয়েছে', 'Copied') : t('কপি করুন', 'Copy')}
        </button>
      </div>
      <div className="refer-share">
        {canShare && (
          <button type="button" className="primary-button" onClick={() => void share()}>
            <Share2 size={17} />
            {t('শেয়ার করুন', 'Share')}
          </button>
        )}
        <a className={canShare ? 'secondary-button' : 'primary-button'} href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">
          <MessageCircle size={17} />
          WhatsApp
        </a>
        <a className="secondary-button" href={`https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer">
          <Users size={17} />
          Facebook
        </a>
        <a className="secondary-button refer-sms" href={`sms:?&body=${encodeURIComponent(message)}`}>
          <MessageSquareText size={17} />
          SMS
        </a>
        <button type="button" className="secondary-button" onClick={() => copy('link')}>
          {copied === 'link' ? <Check size={17} /> : <Link2 size={17} />}
          {copied === 'link' ? t('কপি হয়েছে', 'Copied') : t('লিংক কপি', 'Copy link')}
        </button>
      </div>
      {copied === 'failed' && (
        <p className="refer-failed" role="alert">
          {t(`এখান থেকে পাঠানো গেল না। কোডটি লিখে পাঠান: ${code}`, `That didn't work here. Send the code yourself: ${code}`)}
        </p>
      )}
      <p className="sr-only" role="status">
        {copied === 'code' ? t('কোড কপি হয়েছে', 'Code copied') : copied === 'link' ? t('লিংক কপি হয়েছে', 'Link copied') : ''}
      </p>
    </section>
  )
}

/** The road to the next reward: a stop per friend, filled for those who count and ringed for those still to order. */
function Progress({ summary: { program, progress, pending, qualified, rewards } }: { summary: ReferralSummaryDto }) {
  const { t, digits, text } = useLang()
  const words = useReferralWords()
  const { count, needed, left, open } = progress
  const waiting = Math.min(pending, left)
  return (
    <section className="page-card refer-progress" aria-labelledby="refer-progress">
      <div className="refer-progress-head">
        <div>
          <h3 id="refer-progress">{open ? t('পরের পুরস্কার পর্যন্ত', 'To your next reward') : t('পুরস্কার পেয়েছেন', 'Reward earned')}</h3>
          <p>
            <strong>
              {digits(count)}/{digits(needed)}
            </strong>{' '}
            {open ? t(`আর ${digits(left)} জন`, `${left} to go`) : t('সম্পূর্ণ', 'Complete')}
          </p>
        </div>
        <span className="refer-prize">
          <Gift size={18} aria-hidden="true" />
          {words.freeDeliveries(program.rewardDeliveries)}
        </span>
      </div>
      <div
        className="refer-road"
        role="progressbar"
        aria-labelledby="refer-progress"
        aria-valuemin={0}
        aria-valuemax={needed}
        aria-valuenow={count}
        aria-valuetext={t(`${digits(needed)} জনের মধ্যে ${digits(count)} জন গোনা হয়েছে`, `${count} of ${needed} friends count`)}
      >
        {needed <= MAX_STOPS ? (
          <div className="refer-stops" style={{ gridTemplateColumns: `repeat(${Math.min(needed, 10)}, minmax(0, 1fr))` }}>
            {Array.from({ length: needed }, (_, index) => (
              <span key={index} className={index < count ? 'counted' : index < count + waiting ? 'waiting' : undefined}>
                {index < count ? <Check size={14} strokeWidth={3} /> : digits(index + 1)}
              </span>
            ))}
          </div>
        ) : (
          <div className="refer-bar">
            <i style={{ width: `${((count + waiting) / needed) * 100}%` }} />
            <b style={{ width: `${(count / needed) * 100}%` }} />
          </div>
        )}
      </div>
      <p className="refer-legend">
        {pending > 0 && program.qualifyOn !== 'signup'
          ? t(`${digits(pending)} জন যোগ দিয়েছেন, ${text(QUALIFY_EVENT_LABELS[program.qualifyOn])} গোনা হবে।`, `${pending} joined and will count ${text(QUALIFY_EVENT_LABELS[program.qualifyOn]).toLowerCase()}.`)
          : t('কোডটি পাঠান, বন্ধু যোগ দিলেই এখানে দেখবেন।', 'Send your code; friends show here as they join.')}
      </p>
      <dl className="refer-totals">
        <div>
          <dt>{t('মোট যোগ দিয়েছেন', 'Joined')}</dt>
          <dd>{digits(pending + qualified)}</dd>
        </div>
        <div>
          <dt>{t('গোনা হয়েছে', 'Counted')}</dt>
          <dd>{digits(qualified)}</dd>
        </div>
        <div>
          <dt>{t('পুরস্কার', 'Rewards')}</dt>
          <dd>{digits(rewards)}</dd>
        </div>
      </dl>
    </section>
  )
}

/** The free deliveries the customer has, and where and until when they work. */
function Balance({ summary: { freeDeliveries: free, program } }: { summary: ReferralSummaryDto }) {
  const { t, text, taka, digits, formatDate } = useLang()
  const everywhere = program.services.length === FREE_DELIVERY_SERVICES.length
  const services = program.services.map(service => text(SERVICE_LABELS[service])).join(', ')
  return (
    <section className={`page-card refer-balance ${free.available ? 'has-some' : ''}`} aria-labelledby="refer-balance">
      <div className="refer-balance-head">
        <span aria-hidden="true">
          <Ticket size={24} />
        </span>
        <div>
          <h3 id="refer-balance">{t('আপনার ফ্রি ডেলিভারি', 'Your free deliveries')}</h3>
          <strong>{t(`${digits(free.available)}টি`, String(free.available))}</strong>
        </div>
      </div>
      <p>
        {free.available
          ? t('পরের অর্ডারে নিজে থেকেই ব্যবহার হবে, কিছু চাপতে হবে না।', 'Your next order uses one by itself; there is nothing to tap.')
          : t('পুরস্কার পেলে এখানে জমা হবে, আর পরের অর্ডারে নিজে থেকেই ব্যবহার হবে।', 'Rewards collect here, and your next order uses one by itself.')}{' '}
        {!everywhere && t(`চলবে: ${services}।`, `Works on: ${services}.`)}
        {program.maxDiscount !== null && ` ${t(`একটিতে সর্বোচ্চ ${taka(program.maxDiscount)} ছাড়।`, `Each waives up to ${taka(program.maxDiscount)}.`)}`}
      </p>
      {free.nextExpiresAt && <p className="refer-expiry">{t(`${formatDate(free.nextExpiresAt)} এর মধ্যে ব্যবহার করুন।`, `Use the first by ${formatDate(free.nextExpiresAt)}.`)}</p>}
      {free.used > 0 && <small>{t(`এ পর্যন্ত ${digits(free.used)}টি ব্যবহার করেছেন`, `${free.used} used so far`)}</small>}
    </section>
  )
}

/** How it works, in three steps worded by the rules staff set. */
function Steps({ program }: { program: ReferralProgram }) {
  const { t, text, digits } = useLang()
  const words = useReferralWords()
  const steps = [
    t('আপনার কোড বা লিংক বন্ধুকে পাঠান।', 'Send a friend your code or link.'),
    program.qualifyOn === 'signup'
      ? t('বন্ধু কোড দিয়ে সাইন আপ করলেই গোনা হবে।', 'They count as soon as they sign up with it.')
      : t(`বন্ধু কোড দিয়ে সাইন আপ করেন। তার ${text(QUALIFY_EVENT_LABELS[program.qualifyOn])} গোনা হবে।`, `They sign up with it, and count ${text(QUALIFY_EVENT_LABELS[program.qualifyOn]).toLowerCase()}.`),
    t(`${digits(program.referralsNeeded)} জন হলেই ${words.freeDeliveries(program.rewardDeliveries)}।`, `At ${program.referralsNeeded}, you get ${words.freeDeliveries(program.rewardDeliveries)}.`) +
      (program.repeat ? ` ${t(`এরপর প্রতি ${digits(program.referralsNeeded)} জনে আবার।`, `Every ${program.referralsNeeded} after that earn again.`)}` : ''),
  ]
  return (
    <section className="page-card refer-steps" aria-labelledby="refer-steps">
      <h3 id="refer-steps">{t('যেভাবে কাজ করে', 'How it works')}</h3>
      <ol>
        {steps.map(step => (
          <li key={step}>{step}</li>
        ))}
      </ol>
    </section>
  )
}

/** "কোড আছে?": a friend's code after signing up, while the customer has no order yet. A shared link fills it in. */
function ClaimCode() {
  const { t } = useLang()
  const queryClient = useQueryClient()
  const [code, setCode] = useState(() => new URLSearchParams(window.location.search).get('ref') ?? '')
  const [error, setError] = useState<MessageCode | null>(null)
  const claim = useMutation({
    mutationFn: api.referrals.claim,
    onSuccess: summary => queryClient.setQueryData(queryKeys.referralSummary, summary),
    onError: failure => setError(errorCode(failure, ['referral.invalid'])),
  })
  return (
    <form
      className="page-card refer-claim"
      noValidate
      onSubmit={event => {
        event.preventDefault()
        const check = validateForm(claimReferralSchema, { code }, ['referral.invalid'])
        if (!check.success) return setError(check.code)
        claim.mutate(check.data)
      }}
    >
      <h3>{t('বন্ধুর কোড আছে?', "Have a friend's code?")}</h3>
      <p>{t('প্রথম অর্ডারের আগে দিন।', 'Add it before your first order.')}</p>
      <div className="refer-claim-row">
        <Field label={t('রেফার কোড', 'Referral code')}>
          <input
            value={code}
            onChange={event => {
              setCode(event.target.value)
              setError(null)
            }}
            placeholder="K7M2QP"
            autoCapitalize="characters"
            autoComplete="off"
            spellCheck={false}
          />
        </Field>
        <button type="submit" className="secondary-button" disabled={claim.isPending}>
          <UserPlus size={16} />
          {t('যোগ করুন', 'Add')}
        </button>
      </div>
      <FormError code={error} />
    </form>
  )
}

/** The friends who joined with the customer's code, newest first. */
function Friends({ summary }: { summary: ReferralSummaryDto }) {
  const { t, text, formatDate } = useLang()
  const friends = useReferralFriends()
  const items = friends.data?.pages.flatMap(page => page.items) ?? []
  return (
    <section className="page-card refer-friends" aria-labelledby="refer-friends">
      <h3 id="refer-friends">{t('আপনার আনা বন্ধুরা', 'Friends you brought')}</h3>
      {summary.referredBy && <p className="section-note">{t(`আপনাকে এনেছেন ${summary.referredBy}।`, `${summary.referredBy} invited you.`)}</p>}
      {friends.isPending && <LoadingNote />}
      {friends.isError && <FormError code={errorCode(friends.error)} />}
      {friends.isSuccess && !items.length && <p className="empty-note">{t('এখনো কেউ যোগ দেননি। প্রথম বন্ধুকে কোডটি পাঠান।', 'Nobody has joined yet. Send the code to your first friend.')}</p>}
      {items.length > 0 && (
        <ul>
          {items.map(friend => (
            <li key={friend.id}>
              <span className="refer-initial" aria-hidden="true">
                {Array.from(friend.name)[0]}
              </span>
              <span>
                <strong>{friend.name}</strong>
                <small>{t(`যোগ দিয়েছেন ${formatDate(friend.joinedAt)}`, `Joined ${formatDate(friend.joinedAt)}`)}</small>
              </span>
              <em className={friend.status === 'QUALIFIED' ? 'counted' : undefined}>
                {friend.status === 'QUALIFIED' && <Check size={13} strokeWidth={3} aria-hidden="true" />}
                {text(REFERRAL_STATUS_LABELS[friend.status])}
              </em>
            </li>
          ))}
        </ul>
      )}
      {friends.hasNextPage && (
        <button type="button" className="secondary-button load-more" onClick={() => friends.fetchNextPage()} disabled={friends.isFetchingNextPage}>
          {t('আরো দেখুন', 'Show more')}
        </button>
      )}
    </section>
  )
}

/** Home's invitation, while the program is on or the customer still has a free delivery. */
export function InviteCard() {
  const { t, digits } = useLang()
  const paths = usePaths()
  const words = useReferralWords()
  const summary = useReferral().data
  if (!summary) return null
  const { program, progress, freeDeliveries } = summary
  const available = freeDeliveries.available
  if (!program.enabled && !available) return null
  return (
    <Link className="invite-card tone-violet" href={paths.refer}>
      <i className="menu-tile">
        <Gift size={21} aria-hidden="true" />
      </i>
      <span>
        <strong>{available ? t(`আপনার ${words.freeDeliveries(available)} আছে`, `You have ${words.freeDeliveries(available)}`) : words.headline(program)}</strong>
        <small>
          {available
            ? t('পরের অর্ডারে নিজে থেকেই ব্যবহার হবে', 'Your next order uses one by itself')
            : progress.count > 0
              ? t(`${digits(progress.count)}/${digits(progress.needed)} হয়েছে, আর ${digits(progress.left)} জন`, `${progress.count}/${progress.needed} done, ${progress.left} to go`)
              : t('কোড শেয়ার করুন', 'Share your code')}
        </small>
      </span>
      <ChevronRight size={18} aria-hidden="true" />
    </Link>
  )
}
