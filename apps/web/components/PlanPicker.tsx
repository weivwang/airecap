'use client';

/** Monthly subscription in USD. 0 means someone else pays; an amount not in `plans` is typed in. */
export function PlanPicker({ plans, plan, onChange }: { plans: number[]; plan: number; onChange: (plan: number) => void }) {
  const typed = !plans.includes(plan);
  return (
    <div className="seg" role="group" aria-label="每月实付">
      {plans.map((p) => (
        <button key={p} type="button" aria-pressed={p === plan} onClick={() => onChange(p)}>
          {p ? `$${p}` : '公司买单'}
        </button>
      ))}
      <input
        type="number"
        min={1}
        inputMode="numeric"
        placeholder="自己填"
        aria-label="自己填每月实付金额"
        className={typed ? 'on' : undefined}
        value={typed ? plan : ''}
        onChange={(e) => {
          const v = Math.floor(Number(e.target.value));
          if (v > 0) onChange(v);
        }}
      />
    </div>
  );
}
