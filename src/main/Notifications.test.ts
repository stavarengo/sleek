import { expect, beforeEach, describe, it, vi } from "vitest";
import {
  MustNotify,
  CreateTitle,
  SuppressNotification,
  CountBadge,
  HandleNotification,
  GetToday,
  hashString,
} from "./Notifications";

const today = GetToday();
const tomorrow = today.plus({ days: 1 });
const inOneWeek = today.plus({ weeks: 1 });
const lastWeek = today.minus({ weeks: 1 });
const inFourDays = today.plus({ days: 4 });
const thresholdDay = today.plus({ days: 5 }); // mirrors the notificationThreshold mock value

// Mutable hash list referenced lazily by the NotificationsStore mock.
let notifiedHashes: string[] = ["deadbeef", "cafebabe"];

vi.mock("./Stores", () => {
  return {
    SettingsStore: {
      get: vi.fn((key) => {
        if (key === "notificationThreshold") return 5;
        if (key === "notificationsAllowed") return true;
        return undefined;
      }),
    },
    FiltersStore: {
      get: vi.fn((key) => {
        if (key === "search") {
          return [
            {
              label: `due: > ${today.toISODate()} && due: < ${inFourDays.toISODate()}`,
              suppress: true,
            },
          ];
        }
        return null;
      }),
    },
    NotificationsStore: {
      get: vi.fn(() => notifiedHashes),
      set: vi.fn((_key: string, value: string[]) => {
        notifiedHashes = value;
      }),
    },
  };
});

// Web Notification API stub.
const NotificationMock = vi.fn();

beforeEach(() => {
  vi.clearAllMocks();
  notifiedHashes = ["deadbeef", "cafebabe"];
  vi.stubGlobal(
    "Notification",
    Object.assign(NotificationMock, {
      permission: "granted",
      requestPermission: vi.fn().mockResolvedValue("granted"),
    }),
  );
});

describe("MustNotify", () => {
  it("Successful if date is today", () => {
    expect(MustNotify(today, thresholdDay)).toBe(true);
  });

  it("Successful if date is yesterday (overdue)", () => {
    expect(MustNotify(today.minus({ days: 1 }), thresholdDay)).toBe(true);
  });

  it("Successful if date is on the last day inside the threshold window (day 4)", () => {
    expect(MustNotify(today.plus({ days: 4 }), thresholdDay)).toBe(true);
  });

  it("Fails if date is exactly on the threshold boundary (day 5)", () => {
    expect(MustNotify(today.plus({ days: 5 }), thresholdDay)).toBe(false);
  });

  it("Fails if date is next week", () => {
    expect(MustNotify(inOneWeek, thresholdDay)).toBe(false);
  });
});

describe("CreateTitle", () => {
  it("`Due today` if due date is today", () => {
    expect(CreateTitle(today, today)).toBe("Due today");
  });
  it("`Due tomorrow` if due date is tomorrow", () => {
    expect(CreateTitle(tomorrow, today)).toBe("Due tomorrow");
  });
  it("`Due in 7 days` if due date is in 7 days from today", () => {
    expect(CreateTitle(inOneWeek, today)).toBe("Due in 7 days");
  });
  it("`Due in 4 days` if due date is in 4 days from today", () => {
    expect(CreateTitle(inFourDays, today)).toBe("Due in 4 days");
  });

  it("Empty string if due date is in the past", () => {
    expect(CreateTitle(lastWeek, today)).toBe("");
  });
});

describe("SuppressNotification", () => {
  it("Suppressed when hash is found in hash list", () => {
    expect(
      SuppressNotification(today, "", "cafebabe", today, thresholdDay),
    ).toBe(true);
  });
  it("Not suppressed when hash is not found in hash list", () => {
    expect(
      SuppressNotification(today, "", "00000000", today, thresholdDay),
    ).toBe(false);
  });
  it("Not suppressed when due date is between today and threshold date", () => {
    expect(SuppressNotification(inFourDays, "", "", today, thresholdDay)).toBe(
      false,
    );
  });
  it("Suppressed when due date is after threshold date", () => {
    expect(SuppressNotification(inOneWeek, "", "", today, thresholdDay)).toBe(
      true,
    );
  });
  it("Suppressed when due date is in last week", () => {
    expect(SuppressNotification(lastWeek, "", "", today, thresholdDay)).toBe(
      true,
    );
  });
  it("Suppressed by search filter when due date is matched", () => {
    expect(
      SuppressNotification(
        tomorrow,
        `due:${tomorrow.toISODate()}`,
        "",
        today,
        thresholdDay,
      ),
    ).toBe(true);
  });
  it("Not suppressed by search filter when due date is not matched", () => {
    expect(
      SuppressNotification(
        inFourDays,
        `due:${inFourDays.toISODate()}`,
        "",
        today,
        thresholdDay,
      ),
    ).toBe(false);
  });
});

describe("CountBadge", () => {
  it("Increments badge count when due date is within threshold window", () => {
    const badge = { count: 0 };
    CountBadge(today, badge, thresholdDay);
    expect(badge.count).toBe(1);
  });

  it("Increments badge count when due date is overdue (yesterday)", () => {
    const badge = { count: 0 };
    CountBadge(today.minus({ days: 1 }), badge, thresholdDay);
    expect(badge.count).toBe(1);
  });

  it("Does not increment badge count when due date is at or beyond threshold (day 5)", () => {
    const badge = { count: 0 };
    CountBadge(today.plus({ days: 5 }), badge, thresholdDay);
    expect(badge.count).toBe(0);
  });

  it("Does not increment badge count when due date is next week", () => {
    const badge = { count: 0 };
    CountBadge(inOneWeek, badge, thresholdDay);
    expect(badge.count).toBe(0);
  });

  it("Accumulates correctly across multiple calls", () => {
    const badge = { count: 0 };
    CountBadge(today, badge, thresholdDay);
    CountBadge(today.plus({ days: 2 }), badge, thresholdDay);
    CountBadge(inOneWeek, badge, thresholdDay);
    expect(badge.count).toBe(2);
  });
});

describe("HandleNotification", () => {
  it("Fires notification and persists hash when due date is today and not previously notified", () => {
    const badge = { count: 0 };
    const uniqueBody = "unique-body-never-seen-before-xyz";
    HandleNotification(today.toISODate()!, uniqueBody, badge);

    expect(badge.count).toBe(1);
    expect(NotificationMock).toHaveBeenCalledWith(
      expect.any(String),
      expect.objectContaining({ body: uniqueBody }),
    );
  });

  it("Does not fire notification but increments badge when due date is in the past", () => {
    const badge = { count: 0 };
    HandleNotification(
      lastWeek.toISODate()!,
      `due:${lastWeek.toISODate()!}`,
      badge,
    );

    expect(badge.count).toBe(1);
    expect(NotificationMock).not.toHaveBeenCalled();
  });

  it("Does not fire notification and does not increment badge when due date is next week", () => {
    const badge = { count: 0 };
    HandleNotification(
      inOneWeek.toISODate()!,
      `due:${inOneWeek.toISODate()!}`,
      badge,
    );

    expect(badge.count).toBe(0);
    expect(NotificationMock).not.toHaveBeenCalled();
  });

  it("Does not fire notification and does not increment badge when due date is not set", () => {
    const badge = { count: 0 };
    HandleNotification(
      null as unknown as string,
      `due:${inOneWeek.toISODate()!}`,
      badge,
    );

    expect(badge.count).toBe(0);
    expect(NotificationMock).not.toHaveBeenCalled();
  });

  it("Does not fire notification and does not increment badge when body is empty", () => {
    const badge = { count: 0 };
    HandleNotification(today.toISODate()!, "", badge);

    expect(badge.count).toBe(0);
    expect(NotificationMock).not.toHaveBeenCalled();
  });

  it("Does not fire notification but still increments badge when hash was already notified", () => {
    const badge = { count: 0 };
    const body = "some body";
    // Seed the store with this body's hash so it counts as already notified.
    notifiedHashes = [hashString(body)];
    HandleNotification(today.toISODate()!, body, badge);

    expect(badge.count).toBe(1);
    expect(NotificationMock).not.toHaveBeenCalled();
  });
});
