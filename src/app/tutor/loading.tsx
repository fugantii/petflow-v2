export default function TutorLoading() {
  return (
    <div className="min-h-screen bg-[#FAF6F0] p-5 lg:p-8 animate-pulse">
      <div className="mx-auto max-w-5xl space-y-6">
        <div className="h-16 rounded-2xl border border-[#E8DDD0] bg-white" />
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="h-44 rounded-2xl border border-[#E8DDD0] bg-white" />
          <div className="h-44 rounded-2xl border border-[#E8DDD0] bg-white" />
        </div>
        <div className="h-60 rounded-2xl border border-[#E8DDD0] bg-white" />
      </div>
    </div>
  );
}
