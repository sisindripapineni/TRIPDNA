function formatPlanCurrency(amount, currency = 'INR') {
  const num = Number(amount);
  if (!Number.isFinite(num)) return 'N/A';
  const code = String(currency || 'INR').toUpperCase();
  const locale = code === 'INR' ? 'en-IN' : 'en-US';
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency: code,
      maximumFractionDigits: 0,
    }).format(num);
  } catch {
    return `${code} ${Math.round(num).toLocaleString()}`;
  }
}

/**
 * Frontend schema guard for structured travel responses.
 * Returns false if invalid so callers cleanly fall back to MarkdownResponse.
 */
export function isValidStructuredPlan(plan) {
  if (!plan || typeof plan !== 'object') return false;
  if (typeof plan.destination !== 'string' || !plan.destination.trim()) return false;
  const hasItinerary =
    Array.isArray(plan.itinerary) &&
    plan.itinerary.length > 0 &&
    plan.itinerary.every(
      (d) => d && Array.isArray(d.activities) && d.activities.length > 0
    );
  const hasBudget =
    plan.budget &&
    typeof plan.budget === 'object' &&
    (Number(plan.budget.total_estimated) > 0 ||
      (Array.isArray(plan.budget.categories) && plan.budget.categories.length > 0));
  return Boolean(hasItinerary || hasBudget);
}

/**
 * Convert structured plan to readable Markdown for clipboard copy or chat history.
 */
export function structuredPlanToMarkdown(plan) {
  if (!isValidStructuredPlan(plan)) return '';
  const lines = [`### ${plan.destination} — AI Travel Plan (Estimated)`];
  if (plan.summary_markdown) lines.push(plan.summary_markdown);
  if (Array.isArray(plan.highlights) && plan.highlights.length) {
    lines.push(`**Highlights:** ${plan.highlights.join(' · ')}`);
  }
  if (plan.budget) {
    const curr = plan.budget.currency || 'INR';
    lines.push(
      `\n**Estimated Budget:** ${formatPlanCurrency(plan.budget.total_estimated, curr)}`
    );
    (plan.budget.categories || []).forEach((c) => {
      lines.push(
        `- **${c.name}:** ${formatPlanCurrency(c.amount, curr)} (${c.percentage ?? 0}%)`
      );
    });
  }
  if (Array.isArray(plan.itinerary) && plan.itinerary.length) {
    lines.push('\n---');
    plan.itinerary.forEach((day) => {
      lines.push(`\n#### Day ${day.day}: ${day.title}`);
      (day.activities || []).forEach((a) => {
        const cost = a.estimated_cost
          ? ` *(est. ${formatPlanCurrency(a.estimated_cost, plan.budget?.currency || 'INR')})*`
          : '';
        const note = a.note ? ` — ${a.note}` : '';
        lines.push(`- **${a.period}:** ${a.title}${cost}${note}`);
      });
    });
  }
  if (plan.tips_markdown) {
    lines.push(`\n---\n**Practical Notes:**\n${plan.tips_markdown}`);
  }
  return lines.join('\n');
}
