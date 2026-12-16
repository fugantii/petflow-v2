export default function DashboardLoading() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="space-y-2">
          <div className="h-7 w-56 rounded-xl bg-[#E8DDD0]" />
          <div className="h-4 w-80 rounded-lg bg-[#EFE6DA]" />
        </div>
        <div className="h-10 w-36 rounded-xl bg-[#E8DDD0]" />
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((idx) => (
          <div
            key={idx}
            className="h-28 rounded-2xl border border-[#E8DDD0] bg-white p-5"
          >
            <div className="h-3 w-24 rounded bg-[#EFE6DA]" />
            <div className="mt-4 h-7 w-16 rounded bg-[#E8DDD0]" />
          </div>
        ))}
      </div>

      <div className="h-64 rounded-2xl border border-[#E8DDD0] bg-white p-6" />
    </div>
  );
}
