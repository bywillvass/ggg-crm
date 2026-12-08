import { notFound } from "next/navigation"
import { requireAdmin } from "@/lib/auth/role"
import { getTour } from "../actions"
import { TourWorkspace } from "@/components/tours/TourWorkspace"

export const dynamic = "force-dynamic"

export default async function TourPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin()
  const { id } = await params
  const data = await getTour(id)
  if (!data) notFound()
  return <TourWorkspace data={data} />
}
