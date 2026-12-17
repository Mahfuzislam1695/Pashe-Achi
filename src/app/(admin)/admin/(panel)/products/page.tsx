'use client'

import {
  type AdminProductDto,
  can,
  LIST_SERVICES,
  type ListService,
  MAX_PRODUCT_VARIANTS,
  type MessageCode,
  productSchema,
  SERVICE_LABELS,
  toAmount,
  updateProductSchema,
  validateForm,
} from '@/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUp, Eye, EyeOff, Package, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
import { Suspense, useRef, useState } from 'react'
import { toast } from 'sonner'

import { ClearFilters, FilterTabs, SearchBox } from '@/admin/components/filters'
import { PermissionGate } from '@/admin/components/permission-gate'
import { PicturePicker, Thumb } from '@/admin/components/picture-picker'
import { Pagination } from '@/admin/components/pagination'
import { Badge, Button, Card, Empty, ErrorNote, Field, Input, Loading, PageHeader, Select, Table, Td, Th } from '@/admin/components/ui'
import { api } from '@/admin/lib/api'
import { useLang } from '@/admin/lib/i18n'
import { queryKeys, useCurrentAdmin, useProductCategories, useProducts, useProductStats } from '@/admin/lib/queries'
import { pick, useUrlFilters } from '@/admin/lib/url-state'
import { cn, errorCode } from '@/admin/lib/utils'

/** One variety row of the form; `price` '' leaves that variety for staff to price in each order. */
type VariantDraft = { variety: string; price: string }
const EMPTY_VARIANT: VariantDraft = { variety: '', price: '' }

type Draft = {
  service: ListService
  nameBn: string
  nameEn: string
  quantity: string
  company: string
  category: string
  keywords: string
  /** Bazar: its varieties with their prices for the quantity, the first being the default; at least one row. */
  variants: VariantDraft[]
  /** Bazar: the Home category tile it is listed under; '' for none. */
  homeCategoryId: string
  sortOrder: string
  isActive: boolean
}

const emptyDraft = (service: ListService, homeCategoryId = ''): Draft => ({
  service,
  nameBn: '',
  nameEn: '',
  quantity: '',
  company: '',
  category: '',
  keywords: '',
  variants: [EMPTY_VARIANT],
  homeCategoryId: service === 'bazar' ? homeCategoryId : '',
  sortOrder: '0',
  isActive: true,
})

const draftOf = (product: AdminProductDto): Draft => ({
  service: product.service,
  nameBn: product.nameBn,
  nameEn: product.nameEn ?? '',
  quantity: product.quantity ?? '',
  company: product.company ?? '',
  category: product.category ?? '',
  keywords: product.keywords ?? '',
  variants: product.variants.length ? product.variants.map(variant => ({ variety: variant.variety ?? '', price: variant.price === null ? '' : String(variant.price) })) : [EMPTY_VARIANT],
  homeCategoryId: product.homeCategoryId ?? '',
  sortOrder: String(product.sortOrder),
  isActive: product.isActive,
})

/** The variety rows with something in them; an empty price is null (staff price that variety in each order). */
const variantsOf = (draft: Draft) =>
  draft.variants
    .filter(variant => variant.variety.trim() || variant.price.trim())
    .map(variant => ({ variety: variant.variety, price: variant.price.trim() === '' ? null : toAmount(variant.price) }))

/** The boxes a service's list has: bazar has varieties with prices, medicine a company and a category. */
const bodyOf = (draft: Draft) => ({
  nameBn: draft.nameBn,
  nameEn: draft.nameEn,
  quantity: draft.quantity,
  ...(draft.service === 'bazar' ? { variants: variantsOf(draft), homeCategoryId: draft.homeCategoryId || null } : { company: draft.company, category: draft.category }),
  keywords: draft.keywords,
  sortOrder: draft.sortOrder.trim() === '' ? 0 : toAmount(draft.sortOrder),
  isActive: draft.isActive,
})

/**
 * Products (পণ্য): what the bazar and medicine lists suggest as the customer types an item, and (bazar,
 * with a category) what a Home category's page lists, with an optional picture. A bazar product has
 * varieties, each with an optional price for its quantity: customers pick one, the দর box shows its
 * price times the amount, and the order line starts from it; staff still confirm every line in the
 * quote. Catalog's permissions cover them.
 */
export default function ProductsPage() {
  const { t } = useLang()
  return (
    <PermissionGate permission="catalog.view" title={t('পণ্য', 'Products')}>
      {/* The filters live in the URL (useSearchParams), which needs a Suspense boundary. */}
      <Suspense fallback={<Loading />}>
        <Products />
      </Suspense>
    </PermissionGate>
  )
}

function Products() {
  const { t } = useLang()
  const admin = useCurrentAdmin()
  const editable = can(admin, 'catalog.edit')
  const url = useUrlFilters(25)
  const service = pick(url.get('service'), LIST_SERVICES)
  const category = url.get('category')
  const [editing, setEditing] = useState<AdminProductDto | 'new' | null>(null)
  return (
    <>
      <PageHeader
        title={t('পণ্য', 'Products')}
        subtitle={t(
          'গ্রাহক বাজার বা ঔষুধের লিস্টে লিখতে শুরু করলে এই পণ্যগুলো সাজেস্ট হয়। বাজারের পণ্যকে হোমের একটি ক্যাটাগরি (মাছ, মাংস …) দিলে সেই ক্যাটাগরির পাতায় ছবিসহ দেখা যায়। বাজারের পণ্যের প্রতিটি জাতের দর দেওয়া যায়: গ্রাহক জাত ও পরিমাণ বাছলে দর ঘরে মোট দাম দেখেন (২ কেজি নিলে দ্বিগুণ), আর অর্ডারের দাম সেখান থেকে শুরু হয়; দাম আগের মতো অর্ডারের পাতা থেকে ঠিক করে পাঠানো হয়।',
          'These are suggested as customers type in the bazar and medicine lists. A bazar product given a Home category (fish, meat …) shows on that category’s page, with its picture. Each variety of a bazar product can have a price: when a customer picks the variety and quantity, their price box shows the total (twice for 2 kg), which starts that order’s price; each order is still priced from its page.',
        )}
        actions={
          editable && editing === null ? (
            <Button onClick={() => setEditing('new')}>
              <Plus className="size-4" />
              {t('নতুন পণ্য', 'New product')}
            </Button>
          ) : null
        }
      />
      <div className={cn('grid grid-cols-1 items-start gap-5', editing && 'lg:grid-cols-[3fr_2fr]')}>
        {editing && (
          <ProductForm
            key={editing === 'new' ? 'new' : editing.id}
            product={editing === 'new' ? null : editing}
            service={editing === 'new' ? (service ?? 'bazar') : editing.service}
            homeCategoryId={category && category !== 'none' ? category : ''}
            onDone={() => setEditing(null)}
          />
        )}
        <ProductList editable={editable} onEdit={setEditing} className={editing ? 'lg:order-first' : undefined} />
      </div>
    </>
  )
}

/** Service tabs with counts, the search, on/off and the page, all in the URL. */
function ProductList({ editable, onEdit, className }: { editable: boolean; onEdit: (product: AdminProductDto) => void; className?: string }) {
  const { t, text } = useLang()
  const queryClient = useQueryClient()
  const url = useUrlFilters(25)
  const filters = { q: url.get('q'), active: pick(url.get('active'), ['true', 'false'] as const) }
  const service = pick(url.get('service'), LIST_SERVICES)
  // A category narrows the list to bazar products (the medicine tab has none).
  const category = service === 'medicine' ? undefined : url.get('category')
  const categories = useProductCategories().data ?? []
  const products = useProducts({ ...filters, service, category, page: url.page, limit: url.limit })
  const stats = useProductStats(filters)
  const items = products.data?.items ?? []
  const hasFilters = Object.values(filters).some(Boolean) || !!service || !!category
  const showCategory = service !== 'medicine'
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.products })

  const toggle = useMutation({
    mutationFn: (product: AdminProductDto) => api.products.update(product.id, { isActive: !product.isActive }),
    onSuccess: product => {
      void refresh()
      toast.success(product.isActive ? t('পণ্য চালু হয়েছে', 'Product shown') : t('পণ্য বন্ধ হয়েছে', 'Product hidden'))
    },
  })
  const remove = useMutation({
    mutationFn: api.products.remove,
    onSuccess: () => {
      void refresh()
      toast.success(t('পণ্য মুছে ফেলা হয়েছে', 'Product deleted'))
    },
  })

  /** "1 কেজি · পুকুরের ৳345 · নদীর ৳480", "1 পাতা · Beximco · জ্বর". */
  const details = (product: AdminProductDto) =>
    [
      product.quantity,
      ...(product.service === 'bazar'
        ? product.variants.map(variant => [variant.variety, variant.price === null ? null : `৳${variant.price}`].filter(Boolean).join(' '))
        : [product.company, product.category]),
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <Card title={t('সব পণ্য', 'All products')} className={className}>
      <div className={cn('mb-3 grid gap-2', showCategory ? 'sm:grid-cols-[2fr_1fr_1fr_auto]' : 'sm:grid-cols-[2fr_1fr_auto]')}>
        <SearchBox value={filters.q} onSearch={q => url.set({ q })} placeholder={t('নাম বা অন্য বানান', 'Name or other spelling')} />
        {showCategory && (
          <Select aria-label={t('বাজারের ক্যাটাগরি', 'Bazar category')} value={category ?? ''} onChange={e => url.set({ category: e.target.value || undefined })}>
            <option value="">{t('সব ক্যাটাগরি', 'All categories')}</option>
            {categories.map(row => (
              <option key={row.id} value={row.id}>
                {text(row.name)} ({row.productCount}){row.isActive ? '' : t(' · লুকানো', ' · hidden')}
              </option>
            ))}
            <option value="none">{t('ক্যাটাগরি ছাড়া', 'No category')}</option>
          </Select>
        )}
        <Select aria-label={t('অবস্থা', 'Status')} value={filters.active ?? ''} onChange={e => url.set({ active: e.target.value || undefined })}>
          <option value="">{t('চালু ও বন্ধ', 'Shown and hidden')}</option>
          <option value="true">{t('চালু', 'Shown')}</option>
          <option value="false">{t('বন্ধ', 'Hidden')}</option>
        </Select>
        <ClearFilters disabled={!hasFilters} onClear={() => url.clear()} />
      </div>
      <FilterTabs
        label={t('সেবা', 'Service')}
        value={service}
        onChange={value => url.set({ service: value })}
        items={[
          { value: undefined, label: t('সব', 'All'), count: stats.data?.total },
          ...LIST_SERVICES.map(value => ({ value, label: text(SERVICE_LABELS[value]), count: stats.data?.byService[value] })),
        ]}
      />
      {products.isPending && <Loading />}
      <ErrorNote code={products.isError ? errorCode(products.error) : toggle.isError ? errorCode(toggle.error) : remove.isError ? errorCode(remove.error) : null} />
      {products.isSuccess && !items.length && (
        <Empty>
          {hasFilters
            ? t('এই ফিল্টারে কোনো পণ্য নেই।', 'No products match these filters.')
            : t('এখনো কোনো পণ্য নেই। “নতুন পণ্য” দিয়ে যোগ করুন।', 'No products yet. Add one with “New product”.')}
        </Empty>
      )}
      {items.length > 0 && (
        <Table>
          <thead>
            <tr>
              <Th>
                <span className="sr-only">{t('ছবি', 'Picture')}</span>
              </Th>
              <Th>{t('নাম', 'Name')}</Th>
              {!service && <Th>{t('সেবা', 'Service')}</Th>}
              {showCategory && <Th>{t('ক্যাটাগরি', 'Category')}</Th>}
              <Th>{t('বিবরণ', 'Details')}</Th>
              <Th>{t('ক্রম', 'Order')}</Th>
              <Th>{t('অবস্থা', 'Status')}</Th>
              {editable && <Th />}
            </tr>
          </thead>
          <tbody>
            {items.map(product => (
              <tr key={product.id}>
                <Td className="w-14">
                  <Thumb url={product.imageUrl} aspect="aspect-square" className="w-10" />
                </Td>
                <Td>
                  <span className="font-semibold">{product.nameBn}</span>
                  {product.nameEn && <span className="block text-xs text-muted">{product.nameEn}</span>}
                </Td>
                {!service && <Td>{text(SERVICE_LABELS[product.service])}</Td>}
                {showCategory && <Td>{product.homeCategoryName ? text(product.homeCategoryName) : <span className="text-muted">—</span>}</Td>}
                <Td className="text-muted">{details(product) || '—'}</Td>
                <Td className="tabular-nums">{product.sortOrder}</Td>
                <Td>{product.isActive ? <Badge tone="brand">{t('চালু', 'Shown')}</Badge> : <Badge>{t('বন্ধ', 'Hidden')}</Badge>}</Td>
                {editable && (
                  <Td className="whitespace-nowrap text-right">
                    <Button size="sm" variant="ghost" aria-label={t(`${product.nameBn} এডিট`, `Edit ${product.name.en}`)} onClick={() => onEdit(product)}>
                      <Pencil className="size-3.5" />
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={product.isActive ? t(`${product.nameBn} বন্ধ করুন`, `Hide ${product.name.en}`) : t(`${product.nameBn} চালু করুন`, `Show ${product.name.en}`)}
                      title={product.isActive ? t('বন্ধ করুন', 'Hide') : t('চালু করুন', 'Show')}
                      loading={toggle.isPending && toggle.variables?.id === product.id}
                      onClick={() => toggle.mutate(product)}
                    >
                      {product.isActive ? <EyeOff className="size-3.5" /> : <Eye className="size-3.5" />}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t(`${product.nameBn} মুছুন`, `Delete ${product.name.en}`)}
                      loading={remove.isPending && remove.variables === product.id}
                      onClick={() => {
                        if (window.confirm(t(`"${product.nameBn}" মুছে ফেলবেন?`, `Delete "${product.name.en}"?`))) remove.mutate(product.id)
                      }}
                    >
                      <Trash2 className="size-3.5" />
                    </Button>
                  </Td>
                )}
              </tr>
            ))}
          </tbody>
        </Table>
      )}
      {products.data && (
        <Pagination
          page={products.data.page}
          pageCount={products.data.pageCount}
          total={products.data.total}
          limit={products.data.limit}
          fetching={products.isPlaceholderData}
          onPage={page => url.set({ page })}
          onLimit={limit => url.set({ limit })}
        />
      )}
    </Card>
  )
}

/**
 * জাত ও দর: a bazar product's varieties, each with its price for the product's quantity (রুই মাছ, 1
 * কেজি: পুকুরের 345, নদীর 480). The first is the one a customer's pick starts with; ↑ moves a variety
 * up. An empty price leaves that variety for staff to price in each order.
 */
function VariantRows({ variants, quantity, onChange }: { variants: VariantDraft[]; quantity: string; onChange: (variants: VariantDraft[]) => void }) {
  const { t } = useLang()
  // "প্রতি 1 কেজি" / "per 1 kg": what every price here is for.
  const per = quantity.trim() ? t(`প্রতি ${quantity.trim()}`, `per ${quantity.trim()}`) : t('ওপরের পরিমাণ হিসেবে', 'for the quantity above')
  const set = (index: number, patch: Partial<VariantDraft>) => onChange(variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)))
  const moveUp = (index: number) => onChange(variants.map((variant, i) => (i === index - 1 ? variants[index]! : i === index ? variants[index - 1]! : variant)))
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-xs font-semibold text-muted">{t('জাত ও দর', 'Varieties and prices')}</legend>
      {variants.map((variant, index) => (
        // Rows are edited in place, added at the end and moved by swapping, so the index is a fine key.
        <div key={index} className="grid grid-cols-[minmax(0,1fr)_7.5rem_auto_auto] items-center gap-2">
          <Input
            aria-label={t(`জাত ${index + 1}`, `Variety ${index + 1}`)}
            value={variant.variety}
            maxLength={80}
            onChange={e => set(index, { variety: e.target.value })}
            placeholder={index === 0 ? t('যেমন: পুকুরের', 'e.g. Pond') : t('যেমন: নদীর', 'e.g. River')}
          />
          <div className="relative">
            <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted" aria-hidden="true">
              ৳
            </span>
            <Input
              aria-label={t(`জাত ${index + 1}-এর দর (${per})`, `Variety ${index + 1} price (${per})`)}
              className="pl-7 tabular-nums"
              type="number"
              min={0}
              step={1}
              inputMode="numeric"
              value={variant.price}
              onChange={e => set(index, { price: e.target.value })}
              placeholder={index === 0 ? '345' : t('দর', 'Price')}
            />
          </div>
          <Button size="icon" variant="ghost" aria-label={t(`জাত ${index + 1} ওপরে নিন`, `Move variety ${index + 1} up`)} title={t('ওপরে নিন', 'Move up')} disabled={index === 0} onClick={() => moveUp(index)}>
            <ArrowUp className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t(`জাত ${index + 1} মুছুন`, `Remove variety ${index + 1}`)}
            title={t('মুছুন', 'Remove')}
            disabled={variants.length === 1}
            onClick={() => onChange(variants.filter((_, i) => i !== index))}
          >
            <X className="size-4" />
          </Button>
        </div>
      ))}
      <div>
        <Button size="sm" variant="secondary" disabled={variants.length >= MAX_PRODUCT_VARIANTS} onClick={() => onChange([...variants, EMPTY_VARIANT])}>
          <Plus className="size-3.5" />
          {t('আরেকটি জাত যোগ করুন', 'Add a variety')}
        </Button>
      </div>
      <p className="text-xs text-muted">
        {t(
          `দর ${per}। প্রথম জাতটি আগে বাছাই থাকে, গ্রাহক অন্যটি বেছে নিতে পারেন। দর খালি রাখলে সেই জাতের দাম অর্ডারে ঠিক করে পাঠাবেন।`,
          `Prices are ${per}. The first variety is chosen at first; customers can pick another. Leave a price empty to price that variety in each order.`,
        )}
      </p>
    </fieldset>
  )
}

/**
 * Add or edit a product, with its picture (sent after the product is saved). A new one keeps the form
 * open for the next, in the same service and category.
 */
function ProductForm({ product, service, homeCategoryId, onDone }: { product: AdminProductDto | null; service: ListService; homeCategoryId: string; onDone: () => void }) {
  const { t, text } = useLang()
  const queryClient = useQueryClient()
  const categories = useProductCategories().data ?? []
  const [draft, setDraft] = useState<Draft>(() => (product ? draftOf(product) : emptyDraft(service, homeCategoryId)))
  const [file, setFile] = useState<File | null>(null)
  const [drop, setDrop] = useState(false)
  const [error, setError] = useState<MessageCode | null>(null)
  // A new product that saved but whose picture failed: saving again retries the picture, not a second product.
  const [savedId, setSavedId] = useState(product?.id ?? null)
  const nameRef = useRef<HTMLInputElement>(null)
  const edit = <K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft(current => ({ ...current, [key]: value }))
    setError(null)
  }

  const save = useMutation({
    mutationFn: async () => {
      let saved: AdminProductDto
      if (savedId) {
        const check = validateForm(updateProductSchema, bodyOf(draft), [])
        if (!check.success) throw check.code
        saved = await api.products.update(savedId, check.data)
      } else {
        const check = validateForm(productSchema, { service: draft.service, ...bodyOf(draft) }, [])
        if (!check.success) throw check.code
        saved = await api.products.create(check.data)
        setSavedId(saved.id)
      }
      if (file) saved = await api.products.setImage(saved.id, file)
      else if (drop) saved = await api.products.removeImage(saved.id)
      return saved
    },
    onSuccess: saved => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products })
      if (product) {
        toast.success(t('পণ্য সেভ হয়েছে', 'Product saved'))
        return onDone()
      }
      toast.success(t(`${saved.nameBn} যোগ হয়েছে`, `${saved.name.en} added`))
      // Ready for the next one: the same service, category and order, the boxes and picture empty.
      setDraft(current => ({ ...emptyDraft(current.service, current.homeCategoryId), sortOrder: current.sortOrder }))
      setFile(null)
      setDrop(false)
      setSavedId(null)
      nameRef.current?.focus()
    },
    onError: failure => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.products })
      setError(errorCode(failure))
    },
  })

  const bazar = draft.service === 'bazar'
  return (
    <Card
      title={product ? t('পণ্য এডিট', 'Edit product') : t('নতুন পণ্য', 'New product')}
      actions={
        <Button variant="ghost" size="sm" onClick={onDone}>
          <X className="size-4" />
          {t('বন্ধ', 'Close')}
        </Button>
      }
    >
      <form
        className="grid gap-3"
        onSubmit={event => {
          event.preventDefault()
          save.mutate()
        }}
      >
        <Field label={t('সেবা', 'Service')} hint={product ? t('সেবা বদলানো যায় না।', 'The service cannot change.') : undefined}>
          <Select value={draft.service} disabled={!!product} onChange={e => edit('service', e.target.value as ListService)}>
            {LIST_SERVICES.map(value => (
              <option key={value} value={value}>
                {text(SERVICE_LABELS[value])}
              </option>
            ))}
          </Select>
        </Field>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <Field label={t('নাম (বাংলা) *', 'Name (Bangla) *')}>
            <Input ref={nameRef} value={draft.nameBn} maxLength={120} onChange={e => edit('nameBn', e.target.value)} placeholder={bazar ? 'যেমন: আলু' : 'যেমন: নাপা ৫০০'} />
          </Field>
          <Field label={t('নাম (ইংরেজি)', 'Name (English)')} hint={t('খালি রাখলে বাংলা দেখানো হবে।', 'Left blank, the Bangla is shown.')}>
            <Input value={draft.nameEn} maxLength={120} onChange={e => edit('nameEn', e.target.value)} placeholder={bazar ? 'e.g. Potato' : 'e.g. Napa 500'} />
          </Field>
        </div>
        {bazar ? (
          <Field
            label={t('পরিমাণ (দর এই পরিমাণের)', 'Quantity (the prices are for this much)')}
            hint={t('যেমন ১ কেজি। গ্রাহক ২ কেজি নিলে দর দ্বিগুণ, ৫০০ গ্রাম নিলে অর্ধেক হয়।', 'E.g. 1 kg. A customer taking 2 kg pays twice the price, 500 g half.')}
            className="sm:max-w-xs"
          >
            <Input value={draft.quantity} maxLength={40} onChange={e => edit('quantity', e.target.value)} placeholder="১ কেজি" />
          </Field>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Field label={t('পরিমান', 'Quantity')}>
              <Input value={draft.quantity} maxLength={40} onChange={e => edit('quantity', e.target.value)} placeholder="১ পাতা" />
            </Field>
            <Field label={t('কোম্পানি', 'Company')}>
              <Input value={draft.company} maxLength={80} onChange={e => edit('company', e.target.value)} placeholder="Beximco" />
            </Field>
            <Field label={t('ক্যাটাগরি', 'Category')}>
              <Input value={draft.category} maxLength={80} onChange={e => edit('category', e.target.value)} placeholder={t('জ্বর', 'Fever')} />
            </Field>
          </div>
        )}
        {bazar && <VariantRows variants={draft.variants} quantity={draft.quantity} onChange={variants => edit('variants', variants)} />}
        <p className="-mt-1 text-xs text-muted">
          {t('গ্রাহক পণ্যটি বাছলে এগুলো লিস্টের খালি ঘরে বসে; গ্রাহক বদলাতে পারেন।', 'When a customer picks the product, these fill the empty boxes of the row; the customer can change them.')}
        </p>
        {bazar && (
          <Field
            label={t('হোমের ক্যাটাগরি', 'Home category')}
            hint={t('গ্রাহক হোমে এই ক্যাটাগরিতে চাপলে পণ্যটি ছবিসহ দেখবেন। ক্যাটাগরি হোম পেজ থেকে বানানো হয়।', 'Customers see the product, with its picture, when they tap this category on Home. Categories are made on the Home page.')}
          >
            <Select value={draft.homeCategoryId} onChange={e => edit('homeCategoryId', e.target.value)}>
              <option value="">{t('ক্যাটাগরি ছাড়া (শুধু সাজেশন)', 'No category (suggestions only)')}</option>
              {categories.map(row => (
                <option key={row.id} value={row.id}>
                  {text(row.name)}
                  {row.isActive ? '' : t(' (লুকানো)', ' (hidden)')}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <PicturePicker
          current={product?.imageUrl ?? null}
          uploaded={!!product?.uploaded}
          aspect="aspect-[4/3]"
          hint={t('JPG, PNG বা WebP, ৫ MB পর্যন্ত। ৪:৩ মাপের ছবি সবচেয়ে ভালো দেখায়। ছবি না থাকলে ক্যাটাগরির রঙে একটি টাইল দেখায়।', 'JPG, PNG or WebP, up to 5 MB. A 4:3 picture looks best. Without one, a tile in the category’s colour shows.')}
          file={file}
          drop={drop}
          onFile={chosen => {
            setFile(chosen)
            setDrop(false)
            setError(null)
          }}
          onDrop={() => setDrop(true)}
          onError={setError}
        />
        <Field label={t('অন্য নাম ও বানান', 'Other names and spellings')} hint={t('কমা দিয়ে আলাদা করুন। সার্চে মিলবে, গ্রাহক দেখবেন না।', 'Separate with commas. Search matches them; customers never see them.')}>
          <Input value={draft.keywords} maxLength={300} onChange={e => edit('keywords', e.target.value)} placeholder={bazar ? 'alu, aloo' : 'napa, paracetamol'} />
        </Field>
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
          <Field label={t('ক্রম', 'Order')} hint={t('একই রকম মিললে ছোট ক্রম আগে।', 'Among equal matches, the lower order comes first.')}>
            <Input type="number" min={0} inputMode="numeric" value={draft.sortOrder} onChange={e => edit('sortOrder', e.target.value)} />
          </Field>
          <label className="flex h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-brand-600" checked={draft.isActive} onChange={e => edit('isActive', e.target.checked)} />
            {t('চালু (বন্ধ করলে সাজেস্ট হবে না)', 'Shown (hidden, it is not suggested)')}
          </label>
        </div>
        <ErrorNote code={error} />
        <div className="flex justify-end">
          <Button type="submit" loading={save.isPending}>
            {product ? <Save className="size-4" /> : <Package className="size-4" />}
            {product ? t('সেভ করুন', 'Save') : t('যোগ করুন', 'Add')}
          </Button>
        </div>
      </form>
    </Card>
  )
}
