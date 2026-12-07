import { QuoteStudio } from "@/components/panoramica/QuoteStudio";

export default async function QuotePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <QuoteStudio id={id} />;
}
