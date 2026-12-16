import { CategoryScreen } from '@/customer/features/category'

export default async function CategoryPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <CategoryScreen id={id} />
}
