import { DateTime } from "luxon";
import { SettingsStore, NotificationsStore, FiltersStore } from "./Stores";
import { checkForSearchMatches } from "./Filters/Search";
import { SearchFilter, Badge } from "@sleek-types";

// ─── Store accessors ────────────────────────────────────────────────────────

const getNotificationThreshold = (): number =>
  SettingsStore.get("notificationThreshold");

const getNotifiedHashes = (): string[] =>
  (NotificationsStore.get("notificationHashes") as string[]) || [];

const getSearchFilters = (): SearchFilter[] =>
  (FiltersStore.get("search") as SearchFilter[]) || [];

export const GetToday = (): DateTime => DateTime.now().startOf("day");

const getThresholdDay = (today: DateTime): DateTime =>
  today.plus({ days: getNotificationThreshold() });

// Synchronous, dependency-free string hash (FNV-1a, 32-bit). The data pipeline
// calls HandleNotification synchronously, so the async Web Crypto digest cannot
// be used here. The hash only needs to be stable to de-duplicate notifications.
export function hashString(input: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < input.length; i++) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

export function MustNotify(dueDate: DateTime, thresholdDay: DateTime): boolean {
  return dueDate < thresholdDay;
}

export function CreateTitle(dueDate: DateTime, today: DateTime): string {
  const tomorrow: DateTime = today.plus({ days: 1 });
  const daysUntilDue: number = dueDate.diff(today, "days").toObject().days ?? 0;

  if (dueDate.hasSame(today, "day")) return "Due today";
  if (dueDate.hasSame(tomorrow, "day")) return "Due tomorrow";
  return daysUntilDue > 1 ? `Due in ${daysUntilDue} days` : "";
}

export function SuppressNotification(
  dueDate: DateTime,
  body: string,
  hash: string,
  today: DateTime,
  thresholdDay: DateTime,
): boolean {
  if (getNotifiedHashes().includes(hash)) return true;
  if (dueDate < today || dueDate >= thresholdDay) return true;

  return getSearchFilters().some(
    (filter: SearchFilter) =>
      filter.label &&
      filter.suppress &&
      checkForSearchMatches(body, filter.label),
  );
}

export function CountBadge(
  dueDate: DateTime,
  badge: Badge,
  thresholdDay: DateTime,
): void {
  if (dueDate < thresholdDay) badge.count++;
}

/** Ask the browser for notification permission when notifications are enabled. */
export async function maybeRequestNotificationPermission(): Promise<void> {
  try {
    if (typeof Notification === "undefined") return;
    if (!SettingsStore.get("notificationsAllowed")) return;
    if (Notification.permission === "default") {
      await Notification.requestPermission();
    }
  } catch {
    // ignore — notifications simply stay unavailable
  }
}

function showNotification(title: string, body: string): void {
  try {
    if (typeof Notification === "undefined") return;
    if (Notification.permission !== "granted") return;
    new Notification(title, { body, silent: false });
  } catch (error) {
    console.warn("Could not display notification:", error);
  }
}

export function HandleNotification(
  due: string,
  body: string,
  badge: Badge,
): void {
  if (!due || !body) return;

  const today = GetToday();
  const thresholdDay = getThresholdDay(today);
  const dueDate = DateTime.fromISO(due);
  const hash = hashString(body);

  CountBadge(dueDate, badge, thresholdDay);

  if (SuppressNotification(dueDate, body, hash, today, thresholdDay)) return;

  showNotification(CreateTitle(dueDate, today), body);

  const notificationHashes = getNotifiedHashes();
  notificationHashes.push(hash);
  NotificationsStore.set("notificationHashes", notificationHashes);
}
