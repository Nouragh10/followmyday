export default function Loading() {
  return (
    <div className="mx-auto max-w-[1400px] space-y-5" aria-busy="true" aria-label="Loading">
      <div className="skeleton h-10 w-72" />
      <div className="grid gap-5 lg:grid-cols-3">{[0, 1, 2].map((i) => <div key={i} className="skeleton h-72" />)}</div>
    </div>
  );
}
