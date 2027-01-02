'use client'

import {
  type AdminProductDto,
  can,
  LIST_SERVICES,
  type ListService,
  LPG_KIND_LABELS,
  LPG_KINDS,
  type LpgKind,
  MAX_PRODUCT_VARIANTS,
  type MessageCode,
  productSchema,
  SERVICE_LABELS,
  toAmount,
  updateProductSchema,
  validateForm,
} from '@/shared'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { ArrowUp, Check, Eye, EyeOff, Package, Pencil, Plus, Save, Trash2, X } from 'lucide-react'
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

/** One variety (LPG: size) row of the form; `price` or `wholesalePrice` (পাইকারি) '' leaves a bazar variety for staff to price in each such order, and `cylinderPrice` '' (LPG gas) means no new cylinder of the size is sold. */
type VariantDraft = { variety: string; price: string; wholesalePrice: string; cylinderPrice: string }
const EMPTY_VARIANT: VariantDraft = { variety: '', price: '', wholesalePrice: '', cylinderPrice: '' }

type Draft = {
  service: ListService
  nameBn: string
  nameEn: string
  quantity: string
  company: string
  category: string
  keywords: string
  /** Bazar: its varieties with their prices for the quantity, the first being the default. LPG: its sizes with their exact prices. At least one row. */
  variants: VariantDraft[]
  /** LPG: a gas company (customers search its sizes on the form) or an accessory (a row of its own). */
  lpgKind: LpgKind
  /** Bazar: the Home category tile it is listed under; '' for none. */
  homeCategoryId: string
  /** Bazar: also sold পাইকারি (every bazar product is sold খুচরা). */
  wholesale: boolean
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
  lpgKind: 'GAS',
  homeCategoryId: service === 'bazar' ? homeCategoryId : '',
  wholesale: false,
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
  variants: product.variants.length
    ? product.variants.map(variant => ({ variety: variant.variety ?? '', price: String(variant.price ?? ''), wholesalePrice: String(variant.wholesalePrice ?? ''), cylinderPrice: String(variant.cylinderPrice ?? '') }))
    : [EMPTY_VARIANT],
  lpgKind: product.lpgKind ?? 'GAS',
  homeCategoryId: product.homeCategoryId ?? '',
  wholesale: product.wholesale,
  sortOrder: String(product.sortOrder),
  isActive: product.isActive,
})

const amountOf = (text: string) => (text.trim() === '' ? null : toAmount(text))

/**
 * The variety rows with something in them; an empty price is null (staff price that variety in each order).
 * Only bazar has পাইকারি prices, kept while the product is খুচরা only, and only an LPG gas has new cylinders.
 */
const variantsOf = (draft: Draft) =>
  draft.variants
    .map(variant => ({
      variety: variant.variety,
      price: amountOf(variant.price),
      wholesalePrice: draft.service === 'bazar' ? amountOf(variant.wholesalePrice) : null,
      cylinderPrice: draft.service === 'lpg' && draft.lpgKind === 'GAS' ? amountOf(variant.cylinderPrice) : null,
    }))
    .filter(variant => variant.variety.trim() || variant.price !== null || variant.wholesalePrice !== null || variant.cylinderPrice)

/** The boxes a service's list has: bazar has varieties with prices, LPG a kind and sizes with prices, medicine a company and a category. */
const bodyOf = (draft: Draft) => ({
  nameBn: draft.nameBn,
  nameEn: draft.nameEn,
  ...(draft.service === 'bazar'
    ? { quantity: draft.quantity, variants: variantsOf(draft), homeCategoryId: draft.homeCategoryId || null, wholesale: draft.wholesale }
    : draft.service === 'lpg'
      ? { lpgKind: draft.lpgKind, variants: variantsOf(draft) }
      : { quantity: draft.quantity, company: draft.company, category: draft.category }),
  keywords: draft.keywords,
  sortOrder: draft.sortOrder.trim() === '' ? 0 : toAmount(draft.sortOrder),
  isActive: draft.isActive,
})

/**
 * Products (পণ্য): what the bazar and medicine lists suggest as the customer types an item, and (bazar,
 * with a category) what a Home category's page lists, with an optional picture. A bazar product has
 * varieties, each with an optional price for its quantity (and another পাইকারি, when it is sold so):
 * customers pick one, the দর box shows its price times the amount, and the order line starts from it; staff still confirm every line in the
 * quote. LPG products are what the LPG form sells, billed at exactly these prices with no quote, so one
 * is only on while every size has a price; a gas company's size also has a new cylinder's, when it sells
 * one. Catalog's permissions cover them.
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
          'গ্রাহক বাজার বা ঔষুধের লিস্টে লিখতে শুরু করলে এই পণ্যগুলো সাজেস্ট হয়। বাজারের পণ্যকে হোমের একটি ক্যাটাগরি (মাছ, মাংস …) দিলে সেই ক্যাটাগরির পাতায় ছবিসহ দেখা যায়। বাজারের সব পণ্য খুচরায় বিক্রি হয়; পাইকারিতে শুধু সেগুলো, যেগুলোর “পাইকারি” চালু করবেন। বাজারের পণ্যের প্রতিটি জাতের দর দেওয়া যায়, খুচরার একটি আর পাইকারির আলাদা একটি: গ্রাহক জাত ও পরিমাণ বাছলে দর ঘরে মোট দাম দেখেন (২ কেজি নিলে দ্বিগুণ), আর অর্ডারের দাম সেখান থেকে শুরু হয়; দাম আগের মতো অর্ডারের পাতা থেকে ঠিক করে পাঠানো হয়। LPG-র পণ্যগুলো LPG ফর্মে বিক্রি হয়, আর এখানকার দামই চূড়ান্ত বিল।',
          'These are suggested as customers type in the bazar and medicine lists. A bazar product given a Home category (fish, meat …) shows on that category’s page, with its picture. Every bazar product is sold retail; wholesale sells only the ones you switch “Wholesale” on for. Each variety of a bazar product can have a retail price and a separate wholesale one: when a customer picks the variety and quantity, their price box shows the total (twice for 2 kg), which starts that order’s price; each order is still priced from its page. LPG products are sold on the LPG form, and the prices here are the final bill.',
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
  const service = pick(url.get('service'), LIST_SERVICES)
  // A category and পাইকারি narrow the list to bazar products (the medicine and LPG tabs have neither).
  const showCategory = !service || service === 'bazar'
  const filters = { q: url.get('q'), active: pick(url.get('active'), ['true', 'false'] as const), wholesale: showCategory ? pick(url.get('wholesale'), ['true', 'false'] as const) : undefined }
  const category = showCategory ? url.get('category') : undefined
  const categories = useProductCategories().data ?? []
  const products = useProducts({ ...filters, service, category, page: url.page, limit: url.limit })
  const stats = useProductStats(filters)
  const items = products.data?.items ?? []
  const hasFilters = Object.values(filters).some(Boolean) || !!service || !!category
  const refresh = () => queryClient.invalidateQueries({ queryKey: queryKeys.products })

  const toggle = useMutation({
    mutationFn: (product: AdminProductDto) => api.products.update(product.id, { isActive: !product.isActive }),
    onSuccess: product => {
      void refresh()
      toast.success(product.isActive ? t('পণ্য চালু হয়েছে', 'Product shown') : t('পণ্য বন্ধ হয়েছে', 'Product hidden'))
    },
  })
  const toggleWholesale = useMutation({
    mutationFn: (product: AdminProductDto) => api.products.update(product.id, { wholesale: !product.wholesale }),
    onSuccess: product => {
      void refresh()
      toast.success(product.wholesale ? t(`${product.nameBn} এখন পাইকারিতেও বিক্রি হবে`, `${product.name.en} is now sold wholesale too`) : t(`${product.nameBn} এখন শুধু খুচরায়`, `${product.name.en} is now retail only`))
    },
  })
  const remove = useMutation({
    mutationFn: api.products.remove,
    onSuccess: () => {
      void refresh()
      toast.success(t('পণ্য মুছে ফেলা হয়েছে', 'Product deleted'))
    },
  })

  /** "1 কেজি · পুকুরের ৳345 · নদীর ৳480", "1 পাতা · Beximco · জ্বর", "সরঞ্জাম · 5 ft ৳107 · 10 ft ৳128"; a gas company's sizes are listed under it. */
  const details = (product: AdminProductDto) =>
    [
      product.quantity,
      product.lpgKind && text(LPG_KIND_LABELS[product.lpgKind]),
      ...(product.service === 'medicine'
        ? [product.company, product.category]
        : product.lpgKind === 'GAS' || product.wholesale
          ? []
          : product.variants.map(variant => [variant.variety, variant.price === null ? null : `৳${variant.price}`].filter(Boolean).join(' '))),
      // Off until it has prices: say what is missing.
      product.service === 'lpg' && (!product.variants.length || product.variants.some(variant => !variant.price)) && t('দাম দেওয়া হয়নি', 'no price yet'),
    ]
      .filter(Boolean)
      .join(' · ')

  return (
    <Card title={t('সব পণ্য', 'All products')} className={className}>
      {/* As many to a row as fit: the card is half as wide while the form is open. */}
      <div className="mb-3 grid gap-2 sm:grid-cols-[repeat(auto-fit,minmax(9.5rem,1fr))]">
        <SearchBox className="sm:col-span-2" value={filters.q} onSearch={q => url.set({ q })} placeholder={t('নাম বা অন্য বানান', 'Name or other spelling')} />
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
        {showCategory && (
          <Select aria-label={t('পাইকারি না খুচরা', 'Wholesale or retail')} value={filters.wholesale ?? ''} onChange={e => url.set({ wholesale: e.target.value || undefined })}>
            <option value="">{t('পাইকারি ও খুচরা', 'Wholesale and retail')}</option>
            <option value="true">{t('পাইকারিতেও আছে', 'Also wholesale')}</option>
            <option value="false">{t('শুধু খুচরা', 'Retail only')}</option>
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
      <ErrorNote code={products.isError ? errorCode(products.error) : toggle.isError ? errorCode(toggle.error) : toggleWholesale.isError ? errorCode(toggleWholesale.error) : remove.isError ? errorCode(remove.error) : null} />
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
              {showCategory && <Th>{t('পাইকারি', 'Wholesale')}</Th>}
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
                {showCategory && (
                  <Td>
                    {product.service === 'bazar' ? (
                      <WholesaleToggle product={product} disabled={!editable} loading={toggleWholesale.isPending && toggleWholesale.variables?.id === product.id} onToggle={() => toggleWholesale.mutate(product)} />
                    ) : (
                      <span className="text-muted">—</span>
                    )}
                  </Td>
                )}
                <Td className="text-muted">
                  {details(product) || '—'}
                  {product.lpgKind === 'GAS' && (
                    <ul className="mt-1 grid gap-0.5 text-xs tabular-nums">
                      {product.variants.map((variant, index) => (
                        <li key={index}>
                          <span className="font-semibold text-ink">{variant.variety}</span> {variant.price ? `৳${variant.price}` : '—'}
                          {!!variant.cylinderPrice && ` · ${t('নতুন সিলিন্ডার', 'new cylinder')} ৳${variant.cylinderPrice}`}
                        </li>
                      ))}
                    </ul>
                  )}
                  {product.wholesale && <BothPrices product={product} />}
                </Td>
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

/** A product sold both ways: each variety's খুচরা and পাইকারি price, or that staff have set no পাইকারি one. */
function BothPrices({ product }: { product: AdminProductDto }) {
  const { t } = useLang()
  const noWholesale = <span className="text-warning-ink">{t('পাইকারি দর দেওয়া হয়নি', 'no wholesale price yet')}</span>
  if (!product.variants.length) return <p className="mt-1 text-xs">{noWholesale}</p>
  return (
    <ul className="mt-1 grid gap-0.5 text-xs tabular-nums">
      {product.variants.map((variant, index) => (
        <li key={index}>
          {variant.variety && <span className="font-semibold text-ink">{variant.variety} </span>}
          {t('খুচরা', 'Retail')} {variant.price === null ? '—' : `৳${variant.price}`}
          {' · '}
          {variant.wholesalePrice ? `${t('পাইকারি', 'Wholesale')} ৳${variant.wholesalePrice}` : noWholesale}
        </li>
      ))}
    </ul>
  )
}

/** One tap puts a bazar product on sale পাইকারি too, or takes it off; খুচরা always has it. */
function WholesaleToggle({ product, disabled, loading, onToggle }: { product: AdminProductDto; disabled: boolean; loading: boolean; onToggle: () => void }) {
  const { t } = useLang()
  return (
    <button
      type="button"
      role="switch"
      aria-checked={product.wholesale}
      aria-label={t(`${product.nameBn} পাইকারিতে বিক্রি`, `Sell ${product.name.en} wholesale`)}
      title={product.wholesale ? t('পাইকারিতেও বিক্রি হয়', 'Also sold wholesale') : t('শুধু খুচরা', 'Retail only')}
      disabled={disabled || loading}
      onClick={onToggle}
      className={cn(
        'relative inline-flex h-6 w-11 items-center rounded-full border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-600 disabled:cursor-not-allowed disabled:opacity-60',
        product.wholesale ? 'border-success bg-success' : 'border-field bg-muted/25',
      )}
    >
      <span className={cn('inline-flex size-5 items-center justify-center rounded-full bg-white shadow-card transition-transform', product.wholesale ? 'translate-x-5' : 'translate-x-0.5')}>
        {product.wholesale && <Check className="size-3 text-success-ink" aria-hidden />}
      </span>
    </button>
  )
}

/**
 * জাত ও দর: a bazar product's varieties, each with its price for the product's quantity (রুই মাছ, 1
 * কেজি: পুকুরের 345, নদীর 480). The first is the one a customer's pick starts with; ↑ moves a variety
 * up. An empty price leaves that variety for staff to price in each order. A product also sold পাইকারি
 * (`wholesale`) has two prices a variety, both for the same quantity. LPG has সাইজ ও দাম instead:
 * its sizes (12 kg, 35 kg), each at the exact price of one; a product without sizes has one unnamed row.
 * A gas company's size has two prices, the refill and a new cylinder with its gas.
 */
function VariantRows({ variants, quantity, onChange, lpgKind, wholesale }: { variants: VariantDraft[]; quantity: string; onChange: (variants: VariantDraft[]) => void; lpgKind?: LpgKind | undefined; wholesale: boolean }) {
  const { t } = useLang()
  const gas = lpgKind === 'GAS'
  const twoPrices = gas || wholesale
  // "প্রতি 1 কেজি" / "per 1 kg": what every price here is for.
  const per = lpgKind
    ? t('প্রতি পিস', 'for one')
    : quantity.trim()
      ? t(`প্রতি ${quantity.trim()}`, `per ${quantity.trim()}`)
      : t('ওপরের পরিমাণ হিসেবে', 'for the quantity above')
  const noun = lpgKind ? { bn: 'সাইজ', en: 'Size' } : { bn: 'জাত', en: 'Variety' }
  const example = (index: number) =>
    lpgKind === 'GAS' ? (index === 0 ? t('যেমন: 12 kg', 'e.g. 12 kg') : t('যেমন: 35 kg', 'e.g. 35 kg')) : lpgKind ? t('সাইজ (না থাকলে খালি)', 'Size (blank if none)') : index === 0 ? t('যেমন: পুকুরের', 'e.g. Pond') : t('যেমন: নদীর', 'e.g. River')
  const set = (index: number, patch: Partial<VariantDraft>) => onChange(variants.map((variant, i) => (i === index ? { ...variant, ...patch } : variant)))
  const moveUp = (index: number) => onChange(variants.map((variant, i) => (i === index - 1 ? variants[index]! : i === index ? variants[index - 1]! : variant)))
  return (
    <fieldset className="grid gap-2">
      <legend className="mb-1.5 text-xs font-semibold text-muted">{lpgKind ? t('সাইজ ও দাম *', 'Sizes and prices *') : t('জাত ও দর', 'Varieties and prices')}</legend>
      {variants.map((variant, index) => (
        // Rows are edited in place, added at the end and moved by swapping, so the index is a fine key.
        // Two prices go under the variety or size: the form is a narrow column.
        <div key={index} className={cn('grid items-end gap-2', twoPrices ? 'grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto_auto] not-first-of-type:mt-2' : 'grid-cols-[minmax(0,1fr)_7.5rem_auto_auto]')}>
          <Input
            className={twoPrices ? 'col-span-2' : undefined}
            aria-label={`${t(noun.bn, noun.en)} ${index + 1}`}
            value={variant.variety}
            maxLength={80}
            onChange={e => set(index, { variety: e.target.value })}
            placeholder={example(index)}
          />
          <PriceInput
            caption={gas ? t('রিফিল', 'Refill') : wholesale ? t('খুচরা', 'Retail') : undefined}
            label={gas ? t(`সাইজ ${index + 1}-এর রিফিলের দাম`, `Size ${index + 1} refill price`) : wholesale ? t(`জাত ${index + 1}-এর খুচরা দর (${per})`, `Variety ${index + 1} retail price (${per})`) : t(`${noun.bn} ${index + 1}-এর দর (${per})`, `${noun.en} ${index + 1} price (${per})`)}
            value={variant.price}
            onChange={price => set(index, { price })}
            placeholder={gas ? '2135' : index === 0 && !lpgKind ? '345' : t('দর', 'Price')}
          />
          {gas && (
            <PriceInput
              caption={t('নতুন সিলিন্ডার', 'New cylinder')}
              label={t(`সাইজ ${index + 1}-এর নতুন সিলিন্ডারের দাম`, `Size ${index + 1} new cylinder price`)}
              value={variant.cylinderPrice}
              onChange={cylinderPrice => set(index, { cylinderPrice })}
              placeholder={t('নেই', 'None')}
            />
          )}
          {wholesale && (
            <PriceInput
              caption={t('পাইকারি', 'Wholesale')}
              label={t(`জাত ${index + 1}-এর পাইকারি দর (${per})`, `Variety ${index + 1} wholesale price (${per})`)}
              value={variant.wholesalePrice}
              onChange={wholesalePrice => set(index, { wholesalePrice })}
              placeholder={index === 0 ? '300' : t('দর', 'Price')}
            />
          )}
          <Button size="icon" variant="ghost" aria-label={t(`${noun.bn} ${index + 1} ওপরে নিন`, `Move ${noun.en.toLowerCase()} ${index + 1} up`)} title={t('ওপরে নিন', 'Move up')} disabled={index === 0} onClick={() => moveUp(index)}>
            <ArrowUp className="size-4" />
          </Button>
          <Button
            size="icon"
            variant="ghost"
            aria-label={t(`${noun.bn} ${index + 1} মুছুন`, `Remove ${noun.en.toLowerCase()} ${index + 1}`)}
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
          {lpgKind ? t('আরেকটি সাইজ যোগ করুন', 'Add a size') : t('আরেকটি জাত যোগ করুন', 'Add a variety')}
        </Button>
      </div>
      <p className="text-xs text-muted">
        {lpgKind
          ? [
              t(
                'এটিই গ্রাহকের চূড়ান্ত দাম (একটির), তাই চালু রাখতে হলে প্রতিটি সাইজের দাম দিতে হবে। দাম বদলালে নতুন অর্ডারে নতুন দাম বসে; আগের অর্ডারের বিল বদলায় না।',
                'This is the final price the customer pays for one, so every size needs a price while the product is on. A new price applies to new orders; bills already placed stay as they are.',
              ),
              gas &&
                t(
                  'নতুন সিলিন্ডারের দাম গ্যাসসহ পুরো দাম; ফর্মের "নতুন সিলিন্ডার + গ্যাস" সারিতে বসে। খালি রাখলে সেই সাইজের নতুন সিলিন্ডার বিক্রি হবে না।',
                  'A new cylinder’s price is the whole price, gas included, for the form’s “New cylinder + gas” row. Leave it empty if you do not sell a new cylinder in that size.',
                ),
            ]
              .filter(Boolean)
              .join(' ')
          : [
              t(
                `দর ${per}। প্রথম জাতটি আগে বাছাই থাকে, গ্রাহক অন্যটি বেছে নিতে পারেন। দর খালি রাখলে সেই জাতের দাম অর্ডারে ঠিক করে পাঠাবেন।`,
                `Prices are ${per}. The first variety is chosen at first; customers can pick another. Leave a price empty to price that variety in each order.`,
              ),
              wholesale &&
                t(
                  'পাইকারি লিস্টে শুধু পাইকারি দরই দেখা যায়; সেটি খালি থাকলে খুচরা দর নয়, “দর পরে” দেখায়।',
                  'A wholesale list shows only the wholesale price; while that is empty it says “priced later”, never the retail price.',
                ),
            ]
              .filter(Boolean)
              .join(' ')}
      </p>
    </fieldset>
  )
}

/** A price box with the ৳ sign, and a small name over it when a row has two. */
function PriceInput({ caption, label, value, onChange, placeholder }: { caption?: string | undefined; label: string; value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <div className={cn('grid gap-0.5', caption && 'order-1')}>
      {caption && (
        <span className="text-xs text-muted" aria-hidden="true">
          {caption}
        </span>
      )}
      <div className="relative">
        <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted" aria-hidden="true">
          ৳
        </span>
        <Input aria-label={label} className="pl-7 tabular-nums" type="number" min={0} step={1} inputMode="numeric" value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder} />
      </div>
    </div>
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
      // The LPG form shows no pictures, so one chosen before switching to LPG is left out.
      if (file && !lpg) saved = await api.products.setImage(saved.id, file)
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
      // Ready for the next one: the same service, category, পাইকারি (or LPG type) and order, the boxes and picture empty.
      setDraft(current => ({ ...emptyDraft(current.service, current.homeCategoryId), wholesale: current.wholesale, lpgKind: current.lpgKind, sortOrder: current.sortOrder }))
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
  const lpg = draft.service === 'lpg'
  /** One example per service, for the placeholders. */
  const example = (forBazar: string, forMedicine: string, forLpg: string) => (bazar ? forBazar : lpg ? forLpg : forMedicine)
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
            <Input ref={nameRef} value={draft.nameBn} maxLength={120} onChange={e => edit('nameBn', e.target.value)} placeholder={example('যেমন: আলু', 'যেমন: নাপা ৫০০', draft.lpgKind === 'GAS' ? 'যেমন: বসুন্ধরা' : 'যেমন: রেগুলেটর')} />
          </Field>
          <Field label={t('নাম (ইংরেজি)', 'Name (English)')} hint={t('খালি রাখলে বাংলা দেখানো হবে।', 'Left blank, the Bangla is shown.')}>
            <Input value={draft.nameEn} maxLength={120} onChange={e => edit('nameEn', e.target.value)} placeholder={example('e.g. Potato', 'e.g. Napa 500', draft.lpgKind === 'GAS' ? 'e.g. Bashundhara' : 'e.g. Regulator')} />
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
        ) : lpg ? (
          <Field
            label={t('ধরন', 'Type')}
            hint={t('গ্যাস: একটি কোম্পানি, তার সাইজ ও দামসহ। গ্রাহক ফর্মে নাম বা কেজি লিখে খুঁজে নেন। সরঞ্জাম ফর্মে আলাদা সারিতে থাকে: রেগুলেটর, পাইপ।', 'Gas: a company, with its sizes and prices. Customers find it on the form by name or kg. An accessory has a row of its own there: regulator, pipe.')}
            className="sm:max-w-xs"
          >
            <Select value={draft.lpgKind} onChange={e => edit('lpgKind', e.target.value as LpgKind)}>
              {LPG_KINDS.map(kind => (
                <option key={kind} value={kind}>
                  {text(LPG_KIND_LABELS[kind])}
                </option>
              ))}
            </Select>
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
        {bazar && (
          <label className="flex items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 size-4 accent-brand-600" checked={draft.wholesale} onChange={e => edit('wholesale', e.target.checked)} />
            <span>
              {t('পাইকারিতেও বিক্রি হয়', 'Also sold wholesale')}
              <span className="block text-xs text-muted">
                {t('খুচরায় সব পণ্যই থাকে। টিক দিলে পাইকারির সাজেশন ও ক্যাটাগরিতেও দেখাবে, নিচে দেওয়া পাইকারি দরে।', 'Retail has every product. Tick it to show this one in the wholesale suggestions and categories too, at the wholesale prices you set below.')}
              </span>
            </span>
          </label>
        )}
        {(bazar || lpg) && (
          <VariantRows variants={draft.variants} quantity={draft.quantity} lpgKind={lpg ? draft.lpgKind : undefined} wholesale={bazar && draft.wholesale} onChange={variants => edit('variants', variants)} />
        )}
        {!lpg && (
          <p className="-mt-1 text-xs text-muted">
            {t('গ্রাহক পণ্যটি বাছলে এগুলো লিস্টের খালি ঘরে বসে; গ্রাহক বদলাতে পারেন।', 'When a customer picks the product, these fill the empty boxes of the row; the customer can change them.')}
          </p>
        )}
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
        {!lpg && (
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
        )}
        <Field label={t('অন্য নাম ও বানান', 'Other names and spellings')} hint={t('কমা দিয়ে আলাদা করুন। সার্চে মিলবে, গ্রাহক দেখবেন না।', 'Separate with commas. Search matches them; customers never see them.')}>
          <Input value={draft.keywords} maxLength={300} onChange={e => edit('keywords', e.target.value)} placeholder={example('alu, aloo', 'napa, paracetamol', 'bosundhora, basundhara')} />
        </Field>
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-2">
          <Field label={t('ক্রম', 'Order')} hint={lpg ? t('LPG ফর্মে ছোট ক্রম আগে।', 'On the LPG form, the lower order comes first.') : t('একই রকম মিললে ছোট ক্রম আগে।', 'Among equal matches, the lower order comes first.')}>
            <Input type="number" min={0} inputMode="numeric" value={draft.sortOrder} onChange={e => edit('sortOrder', e.target.value)} />
          </Field>
          <label className="flex h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-brand-600" checked={draft.isActive} onChange={e => edit('isActive', e.target.checked)} />
            {lpg ? t('চালু (বন্ধ করলে LPG ফর্মে থাকবে না)', 'Shown (hidden, it is not on the LPG form)') : t('চালু (বন্ধ করলে সাজেস্ট হবে না)', 'Shown (hidden, it is not suggested)')}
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
