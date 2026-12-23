// A small trend line, shared by the Stats and Measures tabs and the Activities table.

/** A sparkline of the period's values, hidden from assistive technology (the row says the value and change). */
export function Sparkline({ values: given, className = 'w-16' }: { values: readonly number[]; className?: string }) {
  if (given.length === 0) return <span className={`${className} shrink-0`} aria-hidden="true" />
  // One value draws flat, so every row keeps its line.
  const values = given.length === 1 ? [given[0], given[0]] : given
  const lo = Math.min(...values)
  const range = Math.max(...values) - lo || 1
  const points = values.map((v, i) => `${(i / (values.length - 1)) * 64},${18 - ((v - lo) / range) * 16}`).join(' ')
  return (
    <svg className={`h-5 ${className} shrink-0 text-muted`} viewBox="0 0 64 20" preserveAspectRatio="none" aria-hidden="true" data-sparkline>
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.5" vectorEffect="non-scaling-stroke" strokeLinejoin="round" />
    </svg>
  )
}
