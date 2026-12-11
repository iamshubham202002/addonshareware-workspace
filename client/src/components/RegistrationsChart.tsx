interface DataPoint {
  date: string;
  count: number;
}

export function RegistrationsChart({ data }: { data: DataPoint[] }) {
  if (!data || data.length === 0) {
    return (
      <div className="flex h-48 items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 text-sm text-slate-500">
        No registration timeline data yet.
      </div>
    );
  }

  const maxCount = Math.max(...data.map((d) => d.count), 1);

  return (
    <div className="rounded-xl border border-slate-200 bg-white p-5">
      <div className="mb-4 flex items-center justify-between">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">Registrations Over Time</h3>
          <p className="text-xs text-slate-500">Daily participant sign-ups</p>
        </div>
        <span className="rounded-full bg-indigo-50 px-2.5 py-1 text-xs font-semibold text-indigo-700">
          {data.reduce((sum, d) => sum + d.count, 0)} total
        </span>
      </div>

      <div className="flex h-44 items-end gap-2 pt-4">
        {data.map((point) => {
          const heightPct = Math.max(12, Math.round((point.count / maxCount) * 100));
          const shortDate = point.date.slice(5);
          return (
            <div key={point.date} className="group flex flex-1 flex-col items-center gap-1.5">
              <span className="text-[11px] font-semibold text-slate-700">{point.count}</span>
              <div className="flex w-full flex-1 items-end justify-center">
                <div
                  className="w-full max-w-[36px] rounded-t-lg bg-indigo-500 transition-all duration-300 group-hover:bg-indigo-600"
                  style={{ height: `${heightPct}%` }}
                  title={`${point.date}: ${point.count} registration(s)`}
                />
              </div>
              <span className="text-[11px] text-slate-500">{shortDate}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
