export function DemoLoading({ title }: { title: string }) {
  return (
    <div aria-busy="true">
      <h1>{title}</h1>
      <div role="status" className="mt-6 text-sm text-slate-600">Carregando dados da clínica…</div>
    </div>
  );
}
