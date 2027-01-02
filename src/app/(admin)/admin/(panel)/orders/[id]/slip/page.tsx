'use client'

import { isAwaitingPrice, type OrderDetail } from '@/shared'
import { useMutation } from '@tanstack/react-query'
import { ArrowLeft, FileDown, Printer, TriangleAlert } from 'lucide-react'
import Link from 'next/link'
import { use, useRef } from 'react'
import { toast } from 'sonner'

import { OrderSlip } from '@/admin/components/order-slip'
import { PermissionGate } from '@/admin/components/permission-gate'
import { Button, ErrorNote, Loading } from '@/admin/components/ui'
import { useLang } from '@/admin/lib/i18n'
import { useCatalog, useOrder } from '@/admin/lib/queries'
import { downloadSlipPdf } from '@/admin/lib/slip-pdf'
import { errorCode } from '@/admin/lib/utils'

export default function OrderSlipPage({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useLang()
  return (
    <PermissionGate permission="orders.view" title={t('অর্ডার স্লিপ', 'Order slip')}>
      <SlipView params={params} />
    </PermissionGate>
  )
}

function SlipView({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const { t } = useLang()
  const order = useOrder(id)
  return (
    <>
      {/* Only the slip goes on paper; this page's own A5 size leaves printing other pages as it was. The paper stays white even when the browser prints backgrounds (the panel's canvas is cream). */}
      <style>{'@page { size: A5 portrait; margin: 10mm; } @media print { html, body { background: #fff; } }'}</style>
      <Link href={`/admin/orders/${id}`} className="mb-4 inline-flex items-center gap-1.5 text-sm font-semibold text-brand-700 hover:underline print:hidden">
        <ArrowLeft className="size-4" />
        {t('অর্ডারে ফিরুন', 'Back to the order')}
      </Link>
      {order.isPending && <Loading />}
      <ErrorNote code={order.isError ? errorCode(order.error) : null} />
      {order.data && <Slip order={order.data} />}
    </>
  )
}

function Slip({ order }: { order: OrderDetail }) {
  const { t } = useLang()
  const catalog = useCatalog()
  const sheet = useRef<HTMLDivElement>(null)
  const download = useMutation({
    mutationFn: () => downloadSlipPdf(sheet.current!, `${order.code}.pdf`),
    onError: () => toast.error(t('PDF তৈরি করা যায়নি। আবার চেষ্টা করুন, অথবা প্রিন্ট থেকে PDF হিসেবে সেভ করুন।', 'Could not make the PDF. Try again, or Print and save it as a PDF.')),
  })
  // Wait for the help line, so a slip made at once still carries it.
  const ready = !catalog.isPending
  const warning =
    order.status === 'CANCELLED'
      ? t('এই অর্ডার বাতিল হয়েছে।', 'This order is cancelled.')
      : isAwaitingPrice(order.service, order.status)
        ? t('দাম এখনো দেওয়া হয়নি, তাই স্লিপের বিল পূর্ণ নয়।', 'Not priced yet, so the bill on the slip is incomplete.')
        : order.status === 'QUOTED'
          ? t('গ্রাহক এখনো দাম কনফার্ম করেননি; কনফার্মের আগে বিল বদলাতে পারে।', 'The customer has not confirmed the price yet; the bill may still change.')
          : null

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-bold">
            {t('অর্ডার স্লিপ', 'Order slip')} · {order.code}
          </h1>
          <p className="mt-1 text-sm text-muted">{t('A5 কাগজে প্রিন্ট করে ডেলিভারির সময় গ্রাহককে দিন। স্লিপ সবসময় বাংলায়।', 'Print it on A5 paper and hand it to the customer on delivery. The slip is always in Bangla.')}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" disabled={!ready} onClick={() => window.print()}>
            <Printer className="size-4" />
            {t('প্রিন্ট', 'Print')}
          </Button>
          <Button loading={download.isPending} disabled={!ready} onClick={() => download.mutate()}>
            {!download.isPending && <FileDown className="size-4" />}
            {t('PDF ডাউনলোড', 'Download PDF')}
          </Button>
        </div>
      </div>
      {warning && (
        <p role="status" className="flex items-center gap-2 rounded-xl border border-warning/30 bg-warning-soft px-3 py-2 text-sm font-medium text-warning-ink print:hidden">
          <TriangleAlert className="size-4 shrink-0" />
          {warning}
        </p>
      )}
      <div className="overflow-x-auto pb-2 print:overflow-visible print:pb-0">
        <OrderSlip ref={sheet} order={order} supportPhone={catalog.data?.support.phone ?? null} />
      </div>
    </div>
  )
}
