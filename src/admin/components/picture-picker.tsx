'use client'

import type { MessageCode } from '@/shared'
import { ImagePlus } from 'lucide-react'
import { useEffect, useState } from 'react'

import { useLang } from '@/admin/lib/i18n'
import { cn } from '@/admin/lib/utils'

/** What the API takes as a picture (uploads/image-file.ts checks the bytes again). */
export const MAX_IMAGE_BYTES = 5 * 1024 * 1024
export const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

/** A picture, or an empty frame with the add-picture icon. */
export function Thumb({ url, aspect = 'aspect-video', className }: { url: string | null; aspect?: string; className?: string }) {
  return (
    <div className={cn('overflow-hidden rounded-lg border border-line bg-canvas', aspect, className)}>
      {url ? (
        <img src={url} alt="" className="size-full object-cover" />
      ) : (
        <span className="grid size-full place-items-center text-muted">
          <ImagePlus className="size-5" />
        </span>
      )}
    </div>
  )
}

/**
 * Choose or replace a picture, and undo an upload. The file is sent when the form is saved. The home
 * page (banners, categories) and the products page use it.
 */
export function PicturePicker({
  current,
  uploaded,
  hint,
  file,
  drop,
  onFile,
  onDrop,
  onError,
  aspect,
}: {
  current: string | null
  uploaded: boolean
  hint: string
  file: File | null
  drop: boolean
  onFile: (file: File) => void
  onDrop: () => void
  onError: (code: MessageCode) => void
  aspect?: string
}) {
  const { t } = useLang()
  const [preview, setPreview] = useState<string | null>(null)
  useEffect(() => {
    if (!file) return setPreview(null)
    const url = URL.createObjectURL(file)
    setPreview(url)
    return () => URL.revokeObjectURL(url)
  }, [file])
  const shown = preview ?? (drop ? null : current)
  return (
    <div className="grid gap-2">
      <span className="text-sm font-medium">{t('ছবি', 'Picture')}</span>
      <div className="grid grid-cols-[160px_minmax(0,1fr)] items-start gap-3">
        <Thumb url={shown} {...(aspect ? { aspect } : {})} />
        <div className="grid gap-2 text-sm">
          <label className="inline-flex w-fit cursor-pointer items-center gap-1.5 rounded-lg border border-line px-3 py-1.5 font-semibold hover:border-brand-200 hover:bg-brand-50 hover:text-brand-700">
            <ImagePlus className="size-4" />
            {shown ? t('ছবি বদলান', 'Change picture') : t('ছবি বাছুন', 'Choose picture')}
            <input
              type="file"
              accept={IMAGE_TYPES.join(',')}
              className="sr-only"
              onChange={event => {
                const chosen = event.target.files?.[0]
                if (!chosen) return
                if (!IMAGE_TYPES.includes(chosen.type) || chosen.size > MAX_IMAGE_BYTES) return onError('image.invalid')
                onFile(chosen)
              }}
            />
          </label>
          {uploaded && !drop && !file && (
            <button type="button" className="w-fit text-left text-xs font-semibold text-danger-ink hover:underline" onClick={onDrop}>
              {t('আপলোড করা ছবি সরান', 'Remove the uploaded picture')}
            </button>
          )}
          <span className="text-xs text-muted">{hint}</span>
        </div>
      </div>
    </div>
  )
}
