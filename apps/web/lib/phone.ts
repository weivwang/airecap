/**
 * Whether a browser with this User-Agent is on a phone or tablet: somewhere the command cannot
 * run, so the page says where to go instead. An iPad that presents itself as a Mac is not caught.
 */
export function isPhone(userAgent: string | null): boolean {
  return /Android|iPhone|iPad|iPod|Mobile|HarmonyOS/i.test(userAgent ?? '');
}
