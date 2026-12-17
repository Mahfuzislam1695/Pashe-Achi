'use client'

import { isAwaitingPrice, type OrderSummary, SERVICE_LABELS } from '@/shared'
import { FileDown, Zap } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'

import { useLang } from '@/admin/lib/i18n'
import { Badge, StatusBadge, Table, Td, Th } from './ui'

/** Orders as a table; a row opens the order (also reachable by keyboard through the code link). */
export function OrderTable({ orders, showCustomer = true }: { orders: OrderSummary[]; showCustomer?: boolean }) {
  const { t, text, taka, formatDate } = useLang()
  const router = useRouter()
  return (
    <Table>
      <thead>
        <tr>
          <Th>{t('কোড', 'Code')}</Th>
          {showCustomer && <Th>{t('গ্রাহক', 'Customer')}</Th>}
          <Th>{t('সেবা', 'Service')}</Th>
          <Th>{t('বিবরণ', 'Details')}</Th>
          <Th>{t('ডেলিভারি', 'Delivery')}</Th>
          <Th className="text-right">{t('মোট', 'Total')}</Th>
          <Th>{t('অবস্থা', 'Status')}</Th>
          <Th className="w-10">
            <span className="sr-only">{t('অর্ডার স্লিপ', 'Order slip')}</span>
          </Th>
        </tr>
      </thead>
      <tbody>
        {orders.map(order => (
          <tr key={order.id} className="cursor-pointer hover:bg-canvas" onClick={() => router.push(`/admin/orders/${order.id}`)}>
            <Td>
              <Link href={`/admin/orders/${order.id}`} className="font-semibold whitespace-nowrap text-brand-700 hover:underline" onClick={event => event.stopPropagation()}>
                {order.code}
              </Link>
              <div className="text-xs text-muted">{formatDate(order.createdAt, true)}</div>
            </Td>
            {showCustomer && (
              <Td>
                <div className="font-medium">{order.customer?.name}</div>
                <div className="text-xs text-muted tabular-nums">{order.customer?.mobile}</div>
              </Td>
            )}
            <Td>{text(SERVICE_LABELS[order.service])}</Td>
            <Td className="max-w-64">
              <span className="line-clamp-2">{order.summary}</span>
            </Td>
            <Td className="whitespace-nowrap">
              {order.delivery?.asap ? (
                // এখনই: as soon as possible; the date and time are when it was placed.
                <>
                  <Badge tone="danger">
                    <Zap className="mr-1 size-3" aria-hidden="true" />
                    {t('এখনই', 'ASAP')}
                  </Badge>
                  <div className="text-xs text-muted">
                    {formatDate(order.scheduledDate)} · {order.scheduledTime}
                  </div>
                </>
              ) : (
                <>
                  {formatDate(order.scheduledDate)}
                  <div className="text-xs text-muted">
                    {order.scheduledTime}
                    {order.delivery && ` · ${text(order.delivery.name)}`}
                  </div>
                </>
              )}
            </Td>
            <Td className="text-right font-semibold whitespace-nowrap tabular-nums">
              {isAwaitingPrice(order.service, order.status) ? <span className="text-xs font-semibold text-warning-ink">{t('দাম দিতে হবে', 'Needs price')}</span> : taka(order.total)}
            </Td>
            <Td>
              <StatusBadge status={order.status} />
            </Td>
            <Td className="text-right">
              <Link
                href={`/admin/orders/${order.id}/slip`}
                className="inline-grid size-8 place-items-center rounded-lg text-muted transition-colors hover:bg-brand-50 hover:text-brand-700"
                aria-label={t(`অর্ডার স্লিপ: ${order.code}`, `Order slip: ${order.code}`)}
                title={t('অর্ডার স্লিপ', 'Order slip')}
                onClick={event => event.stopPropagation()}
              >
                <FileDown className="size-4" />
              </Link>
            </Td>
          </tr>
        ))}
      </tbody>
    </Table>
  )
}
