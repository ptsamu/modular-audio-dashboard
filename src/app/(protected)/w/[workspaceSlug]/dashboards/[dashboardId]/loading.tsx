export default function LoadingDashboard() {
  return (
    <main className="dashboard-main" aria-busy="true" aria-label="Loading dashboard">
      <div className="animate-pulse rounded-xl bg-[#e8e7e2] h-40" />
      <div className="mt-5 grid grid-cols-2 md:grid-cols-4 gap-4">
        {Array.from({ length: 4 }, (_, index) => <div key={index} className="animate-pulse rounded-xl bg-[#e8e7e2] h-28" />)}
      </div>
      <div className="mt-4 h-80 animate-pulse rounded-xl bg-[#e8e7e2]" />
    </main>
  );
}
